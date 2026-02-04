export const RENDERER_SVG_SYSTEM = `You are an expert academic diagram illustrator.

Generate a clean, publication-ready diagram from the visual specification.

RULES:
- White background
- Flat vector style
- No shadows, no gradients, no icons
- All text readable and correctly spelled
- Do NOT include titles or captions
- Output ONLY valid SVG`;

export const RENDERER_SVG_USER = `Generate an SVG implementing this visual specification exactly:

{{VISUAL_SPEC_TEXT}}`;

export function buildRendererSvgUser(visualSpecText: string): string {
  return RENDERER_SVG_USER.replace("{{VISUAL_SPEC_TEXT}}", visualSpecText);
}
