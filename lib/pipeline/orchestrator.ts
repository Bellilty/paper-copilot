import type { CriticOutput } from "@/lib/schema/criticSchema";
import type { PlannerOutput } from "@/lib/schema/plannerSchema";
import { renderSvg } from "./renderSvg";
import { runCritic, type RunCriticResult } from "./runCritic";
import { runPlanner } from "./runPlanner";
import {
  runStylist,
  type DiagramStyle,
  StylistValidationError,
} from "./runStylist";
import { svgToPng } from "./svgToPng";
import type { TokenUsage } from "@/lib/openai/callTextModel";
import { estimateCostUsd } from "@/lib/openai/callTextModel";

const MAX_METHOD_CHARS = 20_000;
export const MAX_REFINEMENT_PASSES = 1;

export interface GenerateInput {
  methodText: string;
  caption?: string;
  styles?: DiagramStyle[];
  templateId?: string;
}

export interface VariantResult {
  style: DiagramStyle;
  layoutJson: string;
  svg: string;
  pngDataUrl: string;
  critique: CriticOutput;
}

export interface GenerateSuccess {
  planner: PlannerOutput;
  variants: VariantResult[];
  meta: {
    refinementUsed: boolean;
    timingsMs: {
      planner: number;
      stylist: number;
      critic: number;
      renderSvg: number;
      svgToPng: number;
      variantsTotal: number;
    };
    tokens: { input: number; output: number };
    costUsdEstimate: number;
    trimmed?: boolean;
  };
}

export interface GenerateError {
  error: string;
  code?: string;
  details?: {
    stage?: string;
    style?: string;
    unknownIds?: string[];
    unknownFlows?: string[];
    missingIds?: string[];
    missingFlows?: string[];
    duplicateFlows?: string[];
    rawSnippet?: string;
  };
}

export async function orchestrate(
  input: GenerateInput
): Promise<GenerateSuccess | GenerateError> {
  const methodText = (input.methodText ?? "").trim();
  if (!methodText) {
    return { error: "methodText is required", code: "VALIDATION" };
  }
  if (methodText.length > MAX_METHOD_CHARS) {
    return {
      error: `methodText exceeds ${MAX_METHOD_CHARS} characters. Please paste only the Method section.`,
      code: "INPUT_TOO_LONG",
    };
  }
  const caption = input.caption ?? "Overview of the proposed method.";
  const styles: DiagramStyle[] =
    input.styles?.length ? input.styles : ["NeurIPS", "ICML", "Clean"];

  const t0 = Date.now();
  const plannerResult = await runPlanner({ methodText, caption });
  const plannerMs = Date.now() - t0;

  if ("error" in plannerResult) {
    return {
      error: plannerResult.error,
      code: plannerResult.code,
    };
  }

  const { planner, trimmed, usage: plannerUsage } = plannerResult;
  const plannerJson = JSON.stringify(planner, null, 2);

  // Aggregate token usage
  let totalInputTokens = plannerUsage?.input_tokens || 0;
  let totalOutputTokens = plannerUsage?.output_tokens || 0;

  let refinementUsed = false;
  const t1 = Date.now();

  // Process styles in parallel
  const variantPromises = styles.map(async (style): Promise<VariantResult | GenerateError> => {
    const variantTimings = {
      stylist: 0,
      critic: 0,
      renderSvg: 0,
      svgToPng: 0,
    };
    const tStyleStart = Date.now();
    let stylistOut: { layoutJson: string; layout: any; usage?: TokenUsage } | { error: string; code?: string };
    try {
      stylistOut = await runStylist(plannerJson, planner, style);
    } catch (e) {
      if (e instanceof StylistValidationError) {
        return {
          error: e.message,
          code: e.code,
          details: {
            stage: "stylist",
            style: e.details.style,
            unknownIds: e.details.unknownIds,
            unknownFlows: e.details.unknownFlows,
            missingIds: e.details.missingIds,
            missingFlows: e.details.missingFlows,
            duplicateFlows: e.details.duplicateFlows,
          },
        };
      }
      return {
        error: `Stylist failed (${style}): ${e instanceof Error ? e.message : String(e)}`,
        code: "STYLIST",
      };
    }
    if ("error" in stylistOut) {
      return {
        error: `Stylist failed (${style}): ${stylistOut.error}`,
        code: stylistOut.code || "STYLIST",
      };
    }
    variantTimings.stylist = Date.now() - tStyleStart;

    // Aggregate stylist usage
    if (!("error" in stylistOut) && stylistOut.usage) {
      totalInputTokens += stylistOut.usage.input_tokens || 0;
      totalOutputTokens += stylistOut.usage.output_tokens || 0;
    }

    let layoutJson = stylistOut.layoutJson;

    // Run critic BEFORE rendering
    const tCriticStart = Date.now();
    let critiqueResult = await runCritic({
      methodText,
      caption,
      plannerJson,
      layoutJson,
    });
    variantTimings.critic = Date.now() - tCriticStart;

    // Aggregate critic usage
    if (!("error" in critiqueResult) && critiqueResult.usage) {
      totalInputTokens += critiqueResult.usage.input_tokens || 0;
      totalOutputTokens += critiqueResult.usage.output_tokens || 0;
    }

    if ("error" in critiqueResult) {
      return {
        error: `Critic failed (${style}): ${critiqueResult.error}`,
        code: "CRITIC",
        details: {
          stage: "critic",
          style,
        },
      };
    }
    let critique: CriticOutput = critiqueResult.critic;

    // ONE-PASS refinement: only if severity === "critical" and we haven't refined yet for this variant
    if (
      critique.severity === "critical" &&
      critique.revised_layout_json &&
      typeof critique.revised_layout_json === "string" &&
      critique.revised_layout_json.trim() &&
      !critique.revised_layout_json.toLowerCase().includes("no changes needed") &&
      MAX_REFINEMENT_PASSES >= 1
    ) {
      // Validate that revised_layout_json is usable
      const revisedLayoutJson = critique.revised_layout_json.trim();
      if (!revisedLayoutJson || revisedLayoutJson.length < 10) {
        return {
          error: `Critic returned critical severity but revised_layout_json is empty or unusable (${style})`,
          code: "CRITIC",
          details: {
            stage: "critic",
            style,
          },
        };
      }
      refinementUsed = true;
      layoutJson = revisedLayoutJson;
      const tCritic2Start = Date.now();
      const reCritique = await runCritic({
        methodText,
        caption,
        plannerJson,
        layoutJson,
      });
      variantTimings.critic += Date.now() - tCritic2Start;
      // Aggregate refinement critic usage
      if (!("error" in reCritique) && reCritique.usage) {
        totalInputTokens += reCritique.usage.input_tokens || 0;
        totalOutputTokens += reCritique.usage.output_tokens || 0;
      }
      if (!("error" in reCritique)) critique = reCritique.critic;
      // STOP after one refinement (no further passes)
    }

    // Render SVG (only after critic approves)
    const tRenderStart = Date.now();
    let svg: string;
    try {
      svg = await renderSvg(layoutJson);
    } catch (e) {
      return {
        error: `Renderer failed (${style}): ${e instanceof Error ? e.message : String(e)}`,
        code: "RENDERER",
      };
    }
    variantTimings.renderSvg = Date.now() - tRenderStart;

    // Convert to PNG
    const tPngStart = Date.now();
    let pngDataUrl: string;
    try {
      pngDataUrl = await svgToPng(svg);
    } catch (e) {
      pngDataUrl = ""; // non-fatal: still return SVG
    }
    variantTimings.svgToPng = Date.now() - tPngStart;

    return {
      style,
      layoutJson,
      svg,
      pngDataUrl,
      critique,
      _timings: variantTimings, // Internal field for aggregation
    } as VariantResult & { _timings: typeof variantTimings };
  });

  const variantResults = await Promise.all(variantPromises);
  const variants: VariantResult[] = [];
  const timings = {
    stylist: 0,
    critic: 0,
    renderSvg: 0,
    svgToPng: 0,
  };
  for (const result of variantResults) {
    if ("error" in result) {
      return result;
    }
    const variant = result as VariantResult & { _timings?: typeof timings };
    if (variant._timings) {
      timings.stylist += variant._timings.stylist;
      timings.critic += variant._timings.critic;
      timings.renderSvg += variant._timings.renderSvg;
      timings.svgToPng += variant._timings.svgToPng;
      delete (variant as { _timings?: typeof timings })._timings;
    }
    variants.push(variant);
  }

  const variantsTotalMs = Date.now() - t1;

  // Aggregate tokens from all calls
  const totalTokens: TokenUsage = {
    input_tokens: totalInputTokens,
    output_tokens: totalOutputTokens,
  };
  const totalCost = estimateCostUsd(totalTokens);

  return {
    planner,
    variants,
    meta: {
      refinementUsed,
      timingsMs: {
        planner: plannerMs,
        stylist: timings.stylist,
        critic: timings.critic,
        renderSvg: timings.renderSvg,
        svgToPng: timings.svgToPng,
        variantsTotal: variantsTotalMs,
      },
      tokens: {
        input: totalTokens.input_tokens,
        output: totalTokens.output_tokens,
      },
      costUsdEstimate: totalCost,
      trimmed,
    },
  };
}
