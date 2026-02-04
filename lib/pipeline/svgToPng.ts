import sharp from "sharp";

/**
 * Convert SVG string to PNG base64 data URL (server-side).
 * Uses sharp; SVG is passed as Buffer.
 */
export async function svgToPng(svgString: string): Promise<string> {
  const buffer = Buffer.from(svgString, "utf-8");
  const png = await sharp(buffer)
    .png()
    .toBuffer();
  const base64 = png.toString("base64");
  return `data:image/png;base64,${base64}`;
}
