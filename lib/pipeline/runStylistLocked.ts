import { callTextModel } from "@/lib/openai/callTextModel";
import { MODELS } from "@/lib/models";
import { buildStylistLockedUser, STYLIST_LOCKED_SYSTEM } from "@/lib/prompts/stylistLocked";
import type { PlannerOutput } from "@/lib/schema/plannerSchema";
import { verifyStylistLayout } from "./verifyStylistLayout";
import { verifyLockedLayout } from "./verifyLockedLayout";
import type { StylistLayout } from "@/lib/schema/stylistSchema";
import type { DiagramStyle } from "./runStylist";

export class LockedLayoutError extends Error {
  constructor(
    message: string,
    public details: {
      mismatchedPositions: Array<{
        nodeId: string;
        expected: { x: number; y: number };
        actual: { x: number; y: number };
      }>;
      missingNodes: string[];
    }
  ) {
    super(message);
    this.name = "LockedLayoutError";
  }
}

export async function runStylistLocked(
  plannerJson: string,
  planner: PlannerOutput,
  style: DiagramStyle,
  lockedLayoutJson: string
): Promise<{ layoutJson: string; layout: StylistLayout } | { error: string; code?: string }> {
  const user = buildStylistLockedUser(plannerJson, style, lockedLayoutJson);
  let rawOutput: string;
  try {
    rawOutput = await callTextModel(STYLIST_LOCKED_SYSTEM, user, {
      model: MODELS.stylist,
      timeoutMs: 60_000,
    });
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
    return {
      error: `Layout validation failed: ${verification.reason}`,
      code: "STYLIST_INVALID_IDS",
    };
  }

  // Verify positions are preserved
  const lockedVerification = verifyLockedLayout(layoutJson, lockedLayoutJson);
  if (!lockedVerification.valid) {
    return {
      error: lockedVerification.reason || "Positions not preserved",
      code: "LOCKED_LAYOUT_MISMATCH",
    };
  }

  // Parse validated layout
  const layout = JSON.parse(layoutJson) as StylistLayout;
  return { layoutJson, layout };
}
