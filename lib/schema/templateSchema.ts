import { z } from "zod";

const slotSchema = z.object({
  slotId: z.string().min(1),
  roleLabel: z.string().min(1),
  expectedType: z.string().optional(),
});

const templateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  canvas: z.object({
    direction: z.enum(["LR", "TB"]),
    padding: z.number().min(0),
    nodeGap: z.number().min(0),
    rankGap: z.number().min(0),
  }),
  slots: z.array(slotSchema).min(1),
  groups: z.array(
    z.object({
      id: z.string().min(1),
      label: z.string().optional(),
      slotIds: z.array(z.string()).min(1),
    })
  ).optional(),
  theme: z.object({
    fontFamily: z.string(),
    fontSize: z.number().positive(),
    borderWidth: z.number().min(0),
    radius: z.number().min(0),
    palette: z.object({
      nodeFill: z.string(),
      nodeBorder: z.string(),
      edgeColor: z.string(),
      textColor: z.string(),
    }),
    zoneTints: z.record(z.string(), z.string()).optional(),
  }),
});

export type Template = z.infer<typeof templateSchema>;
export type Slot = z.infer<typeof slotSchema>;

export const templateSchemaValidator = templateSchema;

export function validateTemplate(raw: unknown): Template {
  return templateSchema.parse(raw);
}

export function safeParseTemplate(
  raw: unknown
): { success: true; data: Template } | { success: false; error: z.ZodError } {
  const result = templateSchema.safeParse(raw);
  if (result.success) return { success: true, data: result.data };
  return { success: false, error: result.error };
}
