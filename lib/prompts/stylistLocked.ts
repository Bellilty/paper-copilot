import { STYLIST_SYSTEM } from "./stylist";

export const STYLIST_LOCKED_SYSTEM = `${STYLIST_SYSTEM}

LOCKED LAYOUT MODE (CRITICAL):
- Node positions are FIXED. You MUST preserve all node positions exactly as provided in the locked layout.
- You may ONLY modify: theme colors, font sizes, border widths, labels (minor shortening only), arrow styles.
- You MUST NOT: change node positions, add/remove nodes, add/remove edges, change topology.
- The locked layout JSON includes node positions. Your output MUST include the same positions for all nodes.`;

export const STYLIST_LOCKED_USER = `Selected style: {{STYLE}}  (NeurIPS | ICML | Clean)

[ALLOWED IDS — MUST FOLLOW]
Components: {{ALLOWED_COMPONENT_IDS}}
Flows (from->to): {{ALLOWED_FLOWS}}

LOCKED LAYOUT CONSTRAINTS:
- The locked layout below contains node positions. You MUST preserve these positions exactly.
- Only modify theme, labels (minor shortening), and visual styling.
- Do NOT change node positions, topology, or structure.

Planner JSON (semantic source of truth — do not alter):
{{PLANNER_JSON}}

Locked layout JSON (preserve positions):
{{LOCKED_LAYOUT_JSON}}

Generate an updated layout JSON that:
1. Preserves ALL node positions from locked layout
2. Updates theme to match selected style ({{STYLE}})
3. May shorten labels slightly for readability
4. Keeps same canvas, groups, edges structure

Return ONLY valid JSON matching the schema. Include position fields for all nodes.`;

function safeJsonParse(input: string): any | null {
  try {
    return JSON.parse(input);
  } catch {
    return null;
  }
}

export function buildStylistLockedUser(
  plannerJson: string,
  style: string,
  lockedLayoutJson: string
): string {
  const parsed = safeJsonParse(plannerJson);

  const componentIds: string[] =
    parsed?.components?.map((c: any) => String(c.id)).filter(Boolean) ?? [];

  const flows: string[] =
    parsed?.flows
      ?.map((f: any) => `${String(f.from)}->${String(f.to)}`)
      .filter(Boolean) ?? [];

  const allowedComponentIds =
    componentIds.length > 0 ? componentIds.join(", ") : "(none)";
  const allowedFlows = flows.length > 0 ? flows.join(", ") : "(none)";

  return STYLIST_LOCKED_USER.replace("{{PLANNER_JSON}}", plannerJson)
    .replace("{{STYLE}}", style)
    .replace("{{ALLOWED_COMPONENT_IDS}}", allowedComponentIds)
    .replace("{{ALLOWED_FLOWS}}", allowedFlows)
    .replace("{{LOCKED_LAYOUT_JSON}}", lockedLayoutJson);
}
