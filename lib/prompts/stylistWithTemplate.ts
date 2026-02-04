import { STYLIST_SYSTEM, STYLIST_USER } from "./stylist";

export const STYLIST_WITH_TEMPLATE_USER = `${STYLIST_USER}

TEMPLATE CONSTRAINT:
A layout template is provided below. You MUST follow its structure:
- Use the same canvas direction, padding, nodeGap, rankGap
- Use the same groups/zones arrangement (if template has groups)
- Assign planner components to template slots based on role matching
- Use the template theme as a base, but adapt colors to match selected style ({{STYLE}})

Template JSON:
{{TEMPLATE_JSON}}

CRITICAL: Map planner components to template slots intelligently:
- Match component names/labels to slot roleLabels
- Preserve template group structure
- Keep template spacing and layout direction`;

function safeJsonParse(input: string): any | null {
  try {
    return JSON.parse(input);
  } catch {
    return null;
  }
}

export function buildStylistWithTemplateUser(
  plannerJson: string,
  style: string,
  templateJson: string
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

  let user = STYLIST_USER.replace("{{PLANNER_JSON}}", plannerJson)
    .replace("{{STYLE}}", style)
    .replace("{{ALLOWED_COMPONENT_IDS}}", allowedComponentIds)
    .replace("{{ALLOWED_FLOWS}}", allowedFlows);

  // Append template instructions
  user = `${user}\n\nTEMPLATE CONSTRAINT:\nA layout template is provided below. You MUST follow its structure:\n- Use the same canvas direction, padding, nodeGap, rankGap\n- Use the same groups/zones arrangement (if template has groups)\n- Assign planner components to template slots based on role matching\n- Use the template theme as a base, but adapt colors to match selected style (${style})\n\nTemplate JSON:\n${templateJson}\n\nCRITICAL: Map planner components to template slots intelligently:\n- Match component names/labels to slot roleLabels\n- Preserve template group structure\n- Keep template spacing and layout direction`;

  return user;
}
