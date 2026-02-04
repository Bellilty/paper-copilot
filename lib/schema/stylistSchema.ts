import { z } from "zod";

const canvasSchema = z.object({
  direction: z.enum(["LR", "TB"]),
  padding: z.number().min(0),
  nodeGap: z.number().min(0),
  rankGap: z.number().min(0),
});

const nodeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  width: z.number().positive(),
  height: z.number().positive(),
  group: z.string().optional(),
  position: z.object({
    x: z.number(),
    y: z.number(),
  }).optional(),
  // Legacy support: x/y directly on node
  x: z.number().optional(),
  y: z.number().optional(),
});

const edgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  label: z.string().optional(),
  style: z.enum(["solid", "dashed"]).default("solid"),
});

const groupSchema = z.object({
  id: z.string().min(1),
  label: z.string().optional(),
  nodeIds: z.array(z.string()).min(1),
});

const paletteSchema = z.object({
  nodeFill: z.string(),
  nodeBorder: z.string(),
  edgeColor: z.string(),
  textColor: z.string(),
});

const zoneTintsSchema = z.record(z.string(), z.string());

const themeSchema = z.object({
  fontFamily: z.string(),
  fontSize: z.number().positive(),
  borderWidth: z.number().min(0),
  radius: z.number().min(0),
  palette: paletteSchema,
  zoneTints: zoneTintsSchema.optional(),
});

export const stylistLayoutSchema = z.object({
  canvas: canvasSchema,
  nodes: z.array(nodeSchema).min(1),
  edges: z.array(edgeSchema),
  groups: z.array(groupSchema).optional(),
  theme: themeSchema,
});

export type StylistLayout = z.infer<typeof stylistLayoutSchema>;
export type CanvasConfig = z.infer<typeof canvasSchema>;
export type LayoutNode = z.infer<typeof nodeSchema>;
export type LayoutEdge = z.infer<typeof edgeSchema>;
export type LayoutGroup = z.infer<typeof groupSchema>;
export type LayoutTheme = z.infer<typeof themeSchema>;

export function validateStylistLayout(raw: unknown): StylistLayout {
  return stylistLayoutSchema.parse(raw);
}

export function safeParseStylistLayout(
  raw: unknown
): { success: true; data: StylistLayout } | { success: false; error: z.ZodError } {
  const result = stylistLayoutSchema.safeParse(raw);
  if (result.success) return { success: true, data: result.data };
  return { success: false, error: result.error };
}
