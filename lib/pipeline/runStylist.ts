import { callTextModel, type TokenUsage } from "@/lib/openai/callTextModel";
import { MODELS } from "@/lib/models";
import { buildStylistUser, STYLIST_SYSTEM } from "@/lib/prompts/stylist";
import type { PlannerOutput } from "@/lib/schema/plannerSchema";
import { verifyStylistLayout } from "./verifyStylistLayout";
import type { StylistLayout } from "@/lib/schema/stylistSchema";

export type DiagramStyle = "NeurIPS" | "ICML" | "Clean";

const STYLIST_RETRY_SYSTEM = `${STYLIST_SYSTEM}

CRITICAL: You MUST include every planner component ID and every planner flow. Do not omit any. Do not introduce new IDs. Do not duplicate any flow (from,to) pair. Use ONLY the IDs listed under [ALLOWED IDS].`;

export class StylistValidationError extends Error {
  constructor(
    public code: "STYLIST_INVALID_IDS",
    message: string,
    public details: {
      unknownIds: string[];
      unknownFlows: string[];
      missingIds: string[];
      missingFlows: string[];
      duplicateFlows: string[];
      referencedIds: string[];
      referencedFlows: string[];
      style: DiagramStyle;
    }
  ) {
    super(message);
    this.name = "StylistValidationError";
  }
}

export async function runStylist(
  plannerJson: string,
  planner: PlannerOutput,
  style: DiagramStyle,
  options?: { retryWithStrictMessage?: boolean; labelStrict?: boolean }
): Promise<{ layoutJson: string; layout: StylistLayout; usage?: TokenUsage } | { error: string; code?: string }> {
  const system = options?.retryWithStrictMessage
    ? STYLIST_RETRY_SYSTEM
    : STYLIST_SYSTEM;
  const user = buildStylistUser(plannerJson, style, options?.labelStrict ?? false);
  let rawOutput: string;
  let usage: TokenUsage | undefined;
  try {
    const result = await callTextModel(system, user, {
      model: MODELS.stylist,
      timeoutMs: 60_000,
      returnUsage: true,
    });
    rawOutput = result.content;
    usage = result.usage;
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : String(e),
    };
  }

  // Extract JSON from markdown if present
  let layoutJson = rawOutput.trim();
  const jsonMatch = layoutJson.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    layoutJson = jsonMatch[0];
  }

  // Validate layout JSON against schema and planner
  const verification = verifyStylistLayout(layoutJson, planner);
  if (!verification.valid) {
    const hasIssues =
      verification.unknownIds.length > 0 ||
      verification.unknownFlows.length > 0 ||
      verification.missingIds.length > 0 ||
      verification.missingFlows.length > 0 ||
      verification.duplicateFlows.length > 0;
    if (!options?.retryWithStrictMessage && hasIssues) {
      // Retry once with stricter system message if there are any validation issues
      const retryResult = await runStylist(plannerJson, planner, style, {
        retryWithStrictMessage: true,
      });
      // Preserve usage from retry if available
      if (!("error" in retryResult) && retryResult.usage) {
        usage = retryResult.usage;
      }
      return retryResult;
    }
    // After retry, if still invalid, throw typed error
    throw new StylistValidationError(
      "STYLIST_INVALID_IDS",
      verification.reason || "Layout validation failed",
      {
        unknownIds: verification.unknownIds,
        unknownFlows: verification.unknownFlows,
        missingIds: verification.missingIds,
        missingFlows: verification.missingFlows,
        duplicateFlows: verification.duplicateFlows,
        referencedIds: [],
        referencedFlows: [],
        style,
      }
    );
  }

  // Parse validated layout
  let layout = JSON.parse(layoutJson) as StylistLayout;
  
  // Ensure ALL nodes have positions for visual stability
  const hasAllPositions = layout.nodes.every(
    (n) => n.position || (n.x !== undefined && n.y !== undefined)
  );
  
  if (!hasAllPositions) {
    // Import and compute positions for missing nodes
    const { computeLayeredLayout } = await import("./renderSvgDeterministic");
    const computedLayouts = computeLayeredLayout(layout);
    
    const updatedNodes = layout.nodes.map((node) => {
      if (node.position || (node.x !== undefined && node.y !== undefined)) {
        return node;
      }
      // Get computed position
      const computed = computedLayouts.get(node.id.toLowerCase());
      if (computed) {
        return {
          ...node,
          position: { x: computed.x, y: computed.y },
        };
      }
      return node;
    });
    
    layout = { ...layout, nodes: updatedNodes };
    layoutJson = JSON.stringify(layout, null, 2);
  }
  
  return { layoutJson, layout, usage };
}
