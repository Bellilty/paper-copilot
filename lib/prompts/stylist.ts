export const STYLIST_SYSTEM = `You are the PaperBanana STYLIST agent (academic diagram designer).

Your task is to transform a logically fixed plan into a publication-ready layout specification.

HARD RULES:
- DO NOT change semantics (no adding/removing components or flows).
- DO NOT rename components (minor shortening allowed only for readability).
- Output MUST be valid JSON matching the required schema exactly.
- Flat academic style: no shadows, no gradients, no icons, no clipart.
- The figure must NOT include the caption text inside the image.

ID INTEGRITY (CRITICAL):
- You may ONLY reference component IDs that exist in the Planner JSON (e.g., c1, c2, ...).
- You MUST NOT create new IDs (e.g., c9) or renumber existing IDs.
- Your layout MUST include every planner component exactly once (no missing, no duplicates).
- Your layout MUST include every planner flow exactly once (no missing, no duplicate edges).

OUTPUT FORMAT:
You MUST output valid JSON with this exact structure:
{
  "canvas": {
    "direction": "LR" | "TB",
    "padding": number,
    "nodeGap": number,
    "rankGap": number
  },
  "nodes": [
    {
      "id": "c1",
      "label": "Component Name",
      "width": number,
      "height": number,
      "group": "optional-group-id"
    }
  ],
  "edges": [
    {
      "from": "c1",
      "to": "c2",
      "label": "optional edge label",
      "style": "solid" | "dashed"
    }
  ],
  "groups": [{"id": "g1", "label": "Zone Name", "nodeIds": ["c1", "c2"]}],
  "theme": {
    "fontFamily": "Arial, sans-serif",
    "fontSize": number,
    "borderWidth": number,
    "radius": number,
    "palette": {
      "nodeFill": "#hex",
      "nodeBorder": "#hex",
      "edgeColor": "#hex",
      "textColor": "#hex"
    },
    "zoneTints": {"g1": "#hex"}
  }
}

Style profiles:
- NeurIPS: soft pastel zones, rounded rectangles, subtle borders. direction="LR", padding=50, nodeGap=60, rankGap=120.
- ICML: minimalist, restrained palette, strong black/gray lines. direction="LR", padding=40, nodeGap=60, rankGap=120.
- Clean: grayscale + one accent color, maximum clarity. direction="LR", padding=45, nodeGap=60, rankGap=120.`;

export const STYLIST_USER = `Selected style: {{STYLE}}  (NeurIPS | ICML | Clean)

[ALLOWED IDS — MUST FOLLOW]
Components: {{ALLOWED_COMPONENT_IDS}}
Flows (from->to): {{ALLOWED_FLOWS}}

CRITICAL REQUIREMENTS:
- Include EVERY component ID listed above exactly once in "nodes" array.
- Include EVERY flow listed above exactly once in "edges" array.
- Use ONLY the allowed component IDs. Never introduce new IDs (e.g., c9).
- Copy component IDs EXACTLY as given (case-sensitive).
{{LABEL_STRICTNESS}}

Planner JSON (semantic source of truth — do not alter):
{{PLANNER_JSON}}

Generate a layout JSON specification:

1. "canvas": Set direction to "LR" (left-to-right). Set padding (40-50), nodeGap (60 minimum for readability), rankGap (120 minimum for clear layer separation) based on style profile.

2. "nodes": For EACH component ID in the planner:
   - id: exact component ID (e.g., "c1")
   - label: short readable name (from planner component name)
   - width: 120-180 (based on label length)
   - height: 60-90
   - group: optional zone/group ID if component belongs to a zone

3. "edges": For EACH flow in the planner:
   - from: exact source component ID
   - to: exact target component ID
   - label: optional short label (≤3 words) if needed
   - style: "solid" (default) or "dashed" for alternative paths

4. "groups": Optional zones/groups. If used:
   - id: unique group ID (e.g., "g1")
   - label: zone name
   - nodeIds: array of component IDs in this zone

5. "theme": Style-specific theme:
   - fontFamily: "Arial, sans-serif"
   - fontSize: 12-14
   - borderWidth: 1-2
   - radius: 6-8 (rounded corners)
   - palette: colors matching style profile
   - zoneTints: optional light background tints for groups

Return ONLY valid JSON matching the schema. No markdown, no code fences.`;

function safeJsonParse(input: string): any | null {
  try {
    return JSON.parse(input);
  } catch {
    return null;
  }
}

export function buildStylistUser(
  plannerJson: string,
  style: string,
  labelStrict: boolean = false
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

  const labelRule = labelStrict
    ? "LABEL STRICTNESS: Do NOT abbreviate labels. Use full component names from the planner."
    : "LABELS: minor shortening allowed for readability.";

  return STYLIST_USER.replace("{{PLANNER_JSON}}", plannerJson)
    .replace("{{STYLE}}", style)
    .replace("{{ALLOWED_COMPONENT_IDS}}", allowedComponentIds)
    .replace("{{ALLOWED_FLOWS}}", allowedFlows)
    .replace("{{LABEL_STRICTNESS}}", labelRule);
}
