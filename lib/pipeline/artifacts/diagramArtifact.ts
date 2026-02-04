import type {
  ArtifactResult,
  ArtifactType,
  InputType,
  PaperDomain,
} from "@/lib/schema/paperBuilderSchema";
import { runPlanner } from "@/lib/pipeline/runPlanner";
import { runStylist } from "@/lib/pipeline/runStylist";
import { runCritic } from "@/lib/pipeline/runCritic";
import { renderSvg } from "@/lib/pipeline/renderSvg";
import { createHash } from "crypto";
import type { StylistLayout } from "@/lib/schema/stylistSchema";

const plannerCache = new Map<string, { plannerJson: string; planner: any }>();
const TEMPLATE_ONLY_DIAGRAMS = new Set<ArtifactType>([
  "reaction_scheme_set_diagram",
  "mechanistic_proposal_diagram",
  "xray_structure_figure_diagram",
]);

function buildTemplateLayout(title: string): StylistLayout {
  return {
    canvas: { direction: "LR", padding: 40, nodeGap: 80, rankGap: 160 },
    nodes: [
      {
        id: "n1",
        label: title,
        width: 260,
        height: 80,
        position: { x: 100, y: 100 },
      },
    ],
    edges: [],
    theme: {
      fontFamily: "Inter, Arial, sans-serif",
      fontSize: 14,
      borderWidth: 1.5,
      radius: 10,
      palette: {
        background: "#ffffff",
        primary: "#0f172a",
        secondary: "#64748b",
        accent: "#2563eb",
      },
      zoneTints: {},
    },
  };
}

export async function generateDiagramArtifact(input: {
  id: string;
  type: ArtifactType;
  title: string;
  text: string;
  domain: PaperDomain;
  inputType: InputType;
  allowInference: boolean;
  clarifications: Record<string, string>;
}): Promise<ArtifactResult> {
  try {
    if (TEMPLATE_ONLY_DIAGRAMS.has(input.type)) {
      const layout = buildTemplateLayout(input.title);
      const layoutJson = JSON.stringify(layout, null, 2);
      const svg = await renderSvg(layoutJson, { labelStrict: true });
      return {
        id: input.id,
        type: input.type,
        title: input.title,
        status: "template_only",
        payload: { layoutJson, svg, critique: { severity: "none", issues: [] } },
        notes: ["Template only; provide grounded diagram details."],
      };
    }
    const cacheKey = createHash("sha256")
      .update(JSON.stringify({ text: input.text, title: input.title }))
      .digest("hex");
    let planner = plannerCache.get(cacheKey);
    if (!planner) {
      const plannerResult = await runPlanner({
        methodText: input.text,
        caption: input.title,
      });
      if ("error" in plannerResult) {
        return {
          id: input.id,
          type: input.type,
          title: input.title,
          status: "error",
          payload: { error: plannerResult.error, code: plannerResult.code },
        };
      }
      planner = {
        plannerJson: JSON.stringify(plannerResult.planner, null, 2),
        planner: plannerResult.planner,
      };
      plannerCache.set(cacheKey, planner);
    }
    const stylist = await runStylist(planner.plannerJson, planner.planner, "Clean", {
      labelStrict: input.inputType !== "method",
    });
    if ("error" in stylist) {
      return {
        id: input.id,
        type: input.type,
        title: input.title,
        status: "error",
        payload: { error: stylist.error, code: stylist.code },
      };
    }
    const critique = await runCritic({
      methodText: input.text,
      caption: input.title,
      plannerJson: planner.plannerJson,
      layoutJson: stylist.layoutJson,
    });
    if ("error" in critique) {
      return {
        id: input.id,
        type: input.type,
        title: input.title,
        status: "error",
        payload: { error: critique.error, code: "CRITIC" },
      };
    }
    const labelStrict = input.inputType !== "method";
    const svg = await renderSvg(stylist.layoutJson, { labelStrict });
    return {
      id: input.id,
      type: input.type,
      title: input.title,
      status: "ok",
      payload: {
        layoutJson: stylist.layoutJson,
        svg,
        critique: critique.critic,
      },
    };
  } catch (e) {
    return {
      id: input.id,
      type: input.type,
      title: input.title,
      status: "error",
      payload: { error: e instanceof Error ? e.message : String(e) },
    };
  }
}
