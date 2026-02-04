/**
 * Convert client coordinates to SVG viewBox coordinates.
 */
export function clientToSvgCoords(
  clientX: number,
  clientY: number,
  svgElement: SVGSVGElement
): { x: number; y: number } {
  const rect = svgElement.getBoundingClientRect();
  const viewBox = svgElement.viewBox.baseVal;

  // Calculate scale factors
  const scaleX = viewBox.width / rect.width;
  const scaleY = viewBox.height / rect.height;

  // Convert to SVG coordinates
  const x = (clientX - rect.left) * scaleX;
  const y = (clientY - rect.top) * scaleY;

  return { x, y };
}
