import { renderSvgDeterministic } from "./renderSvgDeterministic";

/**
 * Render SVG deterministically using layout JSON.
 * Replaces LLM-based rendering for consistent, publication-quality diagrams.
 */
export async function renderSvg(
  layoutJson: string,
  options?: { labelStrict?: boolean }
): Promise<string> {
  return renderSvgDeterministic(layoutJson, options);
}
