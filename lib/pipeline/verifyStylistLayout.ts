import type { PlannerOutput } from "@/lib/schema/plannerSchema";
import type { StylistLayout } from "@/lib/schema/stylistSchema";
import { safeParseStylistLayout } from "@/lib/schema/stylistSchema";

export interface LayoutVerificationResult {
  valid: boolean;
  unknownIds: string[];
  unknownFlows: string[];
  missingIds: string[];
  missingFlows: string[];
  duplicateFlows: string[];
  reason?: string;
}

/**
 * Verify that layout JSON matches planner exactly (no unknown/missing/duplicate).
 */
export function verifyStylistLayout(
  layoutJson: string,
  planner: PlannerOutput
): LayoutVerificationResult {
  // Parse JSON
  let layout: StylistLayout;
  try {
    const parsed = JSON.parse(layoutJson);
    const result = safeParseStylistLayout(parsed);
    if (!result.success) {
      return {
        valid: false,
        unknownIds: [],
        unknownFlows: [],
        missingIds: [],
        missingFlows: [],
        duplicateFlows: [],
        reason: `Layout schema validation failed: ${result.error.message}`,
      };
    }
    layout = result.data;
  } catch (e) {
    return {
      valid: false,
      unknownIds: [],
      unknownFlows: [],
      missingIds: [],
      missingFlows: [],
      duplicateFlows: [],
      reason: `Invalid JSON: ${e instanceof Error ? e.message : String(e)}`,
    };
  }

  // Extract planner IDs and flows
  const plannerIds = new Set(planner.components.map((c) => c.id.toLowerCase()));
  const plannerFlows = new Set(
    planner.flows.map((f) => `${f.from.toLowerCase()}->${f.to.toLowerCase()}`)
  );

  // Extract layout IDs and flows
  const layoutIds = new Set(
    layout.nodes.map((n) => n.id.toLowerCase())
  );
  const layoutFlows: string[] = layout.edges.map(
    (e) => `${e.from.toLowerCase()}->${e.to.toLowerCase()}`
  );
  const layoutFlowSet = new Set(layoutFlows);

  // Check for unknown IDs
  const unknownIds: string[] = [];
  for (const id of Array.from(layoutIds)) {
    if (!plannerIds.has(id)) {
      unknownIds.push(id);
    }
  }

  // Check for missing IDs
  const missingIds: string[] = [];
  for (const id of Array.from(plannerIds)) {
    if (!layoutIds.has(id)) {
      missingIds.push(id);
    }
  }

  // Check for unknown flows
  const unknownFlows: string[] = [];
  for (const flow of Array.from(layoutFlowSet)) {
    if (!plannerFlows.has(flow)) {
      unknownFlows.push(flow);
    }
  }

  // Check for missing flows
  const missingFlows: string[] = [];
  for (const flow of Array.from(plannerFlows)) {
    if (!layoutFlowSet.has(flow)) {
      missingFlows.push(flow);
    }
  }

  // Check for duplicate flows
  const flowCounts = new Map<string, number>();
  for (const flow of layoutFlows) {
    flowCounts.set(flow, (flowCounts.get(flow) || 0) + 1);
  }
  const duplicateFlows: string[] = [];
  for (const flow of Array.from(flowCounts.keys())) {
    const count = flowCounts.get(flow);
    if (count && count > 1) {
      duplicateFlows.push(flow);
    }
  }

  // Build reason if invalid
  const issues: string[] = [];
  if (unknownIds.length > 0) {
    issues.push(`unknown component IDs: ${unknownIds.slice(0, 3).join(", ")}${unknownIds.length > 3 ? "..." : ""}`);
  }
  if (unknownFlows.length > 0) {
    issues.push(`unknown flows: ${unknownFlows.slice(0, 3).join(", ")}${unknownFlows.length > 3 ? "..." : ""}`);
  }
  if (missingIds.length > 0) {
    issues.push(`missing component IDs: ${missingIds.slice(0, 3).join(", ")}${missingIds.length > 3 ? "..." : ""}`);
  }
  if (missingFlows.length > 0) {
    issues.push(`missing flows: ${missingFlows.slice(0, 3).join(", ")}${missingFlows.length > 3 ? "..." : ""}`);
  }
  if (duplicateFlows.length > 0) {
    issues.push(`duplicate flows: ${duplicateFlows.slice(0, 3).join(", ")}${duplicateFlows.length > 3 ? "..." : ""}`);
  }

  if (issues.length > 0) {
    return {
      valid: false,
      unknownIds,
      unknownFlows,
      missingIds,
      missingFlows,
      duplicateFlows,
      reason: `Layout has issues: ${issues.join("; ")}.`,
    };
  }

  return {
    valid: true,
    unknownIds: [],
    unknownFlows: [],
    missingIds: [],
    missingFlows: [],
    duplicateFlows: [],
  };
}
