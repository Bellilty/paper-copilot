import type { PlannerOutput } from "@/lib/schema/plannerSchema";

export interface VerificationResult {
  valid: boolean;
  unknownIds: string[];
  unknownFlows: string[];
  referencedIds: string[];
  referencedFlows: string[];
  presentIds: string[];
  presentFlows: string[];
  missingIds: string[];
  missingFlows: string[];
  duplicateFlows: string[];
  reason?: string;
}

/**
 * Deterministic verifier: visual spec must reference ONLY planner component IDs
 * and flows. No extras, no missing.
 */
export function verifyStylistSpec(
  visualSpecText: string,
  planner: PlannerOutput
): VerificationResult {
  const componentIds = new Set(planner.components.map((c) => c.id));
  const plannerFlowSet = new Set(
    planner.flows.map((f) => `${f.from}->${f.to}`)
  );

  // Normalize planner IDs/flows to lowercase for comparison
  const plannerIdsLower = new Set(
    Array.from(componentIds).map((id) => id.toLowerCase())
  );
  const plannerFlowSetLower = new Set(
    Array.from(plannerFlowSet).map((k) => k.toLowerCase())
  );

  // Extract component IDs using multiple patterns
  const mentionedIds = extractComponentIds(visualSpecText);
  const mentionedIdsArray = Array.from(mentionedIds);
  const presentIds = mentionedIdsArray.sort();
  const referencedIds = presentIds;
  const unknownIds: string[] = [];
  for (const id of mentionedIdsArray) {
    if (!plannerIdsLower.has(id.toLowerCase())) {
      unknownIds.push(id);
    }
  }

  // Extract flows using multiple patterns (including duplicates)
  const mentionedFlowsAll = extractFlowsAll(visualSpecText);
  const mentionedFlowsArray = Array.from(mentionedFlowsAll);
  const presentFlows = Array.from(new Set(mentionedFlowsArray)).sort();
  const referencedFlows = presentFlows;

  // Detect duplicate flows
  const flowCounts = new Map<string, number>();
  for (const flow of mentionedFlowsArray) {
    flowCounts.set(flow, (flowCounts.get(flow) || 0) + 1);
  }
  const duplicateFlows: string[] = [];
  for (const flow of Array.from(flowCounts.keys())) {
    const count = flowCounts.get(flow);
    if (count && count > 1) {
      duplicateFlows.push(flow);
    }
  }

  const unknownFlows: string[] = [];
  for (const flow of mentionedFlowsArray) {
    if (!plannerFlowSetLower.has(flow.toLowerCase())) {
      unknownFlows.push(flow);
    }
  }

  // Compute missing IDs and flows
  const presentIdsLower = new Set(presentIds.map((id) => id.toLowerCase()));
  const missingIds: string[] = [];
  for (const id of Array.from(componentIds)) {
    if (!presentIdsLower.has(id.toLowerCase())) {
      missingIds.push(id);
    }
  }

  const presentFlowsLower = new Set(presentFlows.map((f) => f.toLowerCase()));
  const missingFlows: string[] = [];
  for (const flow of Array.from(plannerFlowSet)) {
    if (!presentFlowsLower.has(flow.toLowerCase())) {
      missingFlows.push(flow);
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
      referencedIds,
      referencedFlows,
      presentIds,
      presentFlows,
      missingIds,
      missingFlows,
      duplicateFlows,
      reason: `Visual spec has issues: ${issues.join("; ")}.`,
    };
  }

  return {
    valid: true,
    unknownIds: [],
    unknownFlows: [],
    referencedIds,
    referencedFlows,
    presentIds,
    presentFlows,
    missingIds: [],
    missingFlows: [],
    duplicateFlows: [],
  };
}

/**
 * Extract component IDs from visual spec using multiple patterns.
 * Ignores hex colors like #c0ffee.
 */
function extractComponentIds(text: string): Set<string> {
  const ids = new Set<string>();

  // Pattern 1: "id: c1" or "id: c1," or "id=c1"
  const idColonPattern = /\bid\s*[:=]\s*(c\d+)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = idColonPattern.exec(text)) !== null) {
    const id = m[1].toLowerCase();
    if (isValidId(id)) ids.add(id);
  }

  // Pattern 2: "component c1" or "component c1,"
  const componentPattern = /\bcomponent\s+(c\d+)\b/gi;
  while ((m = componentPattern.exec(text)) !== null) {
    const id = m[1].toLowerCase();
    if (isValidId(id)) ids.add(id);
  }

  // Pattern 3: "c1:" (header format)
  const headerPattern = /\b(c\d+)\s*:/g;
  while ((m = headerPattern.exec(text)) !== null) {
    const id = m[1].toLowerCase();
    if (isValidId(id)) ids.add(id);
  }

  // Pattern 4: "(c1)" in zones or parentheses
  const parenPattern = /\((c\d+)\)/g;
  while ((m = parenPattern.exec(text)) !== null) {
    const id = m[1].toLowerCase();
    if (isValidId(id)) ids.add(id);
  }

  // Pattern 5: Generic c\d+ but exclude hex colors and other false positives
  // First, remove hex colors (#c0ffee, #c1c2c3, etc.)
  const textWithoutHex = text.replace(/#[0-9a-f]{6,8}\b/gi, "");
  const genericPattern = /\b(c\d+)\b/gi;
  while ((m = genericPattern.exec(textWithoutHex)) !== null) {
    const id = m[1].toLowerCase();
    if (isValidId(id)) ids.add(id);
  }

  return ids;
}

/**
 * Extract flows from visual spec using multiple patterns.
 * Returns ALL occurrences (including duplicates) for duplicate detection.
 */
function extractFlowsAll(text: string): string[] {
  const flows: string[] = [];

  // Pattern 1: "c1 -> c2" or "c1->c2"
  const arrowPattern = /\b(c\d+)\s*->\s*(c\d+)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = arrowPattern.exec(text)) !== null) {
    const from = m[1].toLowerCase();
    const to = m[2].toLowerCase();
    if (isValidId(from) && isValidId(to)) {
      flows.push(`${from}->${to}`);
    }
  }

  // Pattern 2: "from c1 to c2"
  const fromToPattern = /\bfrom\s+(c\d+)\s+to\s+(c\d+)\b/gi;
  while ((m = fromToPattern.exec(text)) !== null) {
    const from = m[1].toLowerCase();
    const to = m[2].toLowerCase();
    if (isValidId(from) && isValidId(to)) {
      flows.push(`${from}->${to}`);
    }
  }

  // Pattern 3: "c1 to c2" (without "from")
  const toPattern = /\b(c\d+)\s+to\s+(c\d+)\b/gi;
  while ((m = toPattern.exec(text)) !== null) {
    const from = m[1].toLowerCase();
    const to = m[2].toLowerCase();
    if (isValidId(from) && isValidId(to)) {
      flows.push(`${from}->${to}`);
    }
  }

  return flows;
}

/**
 * Validate that a string is a valid component ID (c followed by digits).
 */
function isValidId(id: string): boolean {
  return /^c\d+$/i.test(id);
}
