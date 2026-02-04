import { z } from "zod";

const componentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  source_text_quote: z.string().min(1),
  description: z.string(),
});

const flowSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  justification_quote: z.string().min(1),
  description: z.string(),
});

export const plannerOutputSchema = z.object({
  components: z.array(componentSchema),
  flows: z.array(flowSchema),
  global_assumptions: z.array(z.string()),
});

export type PlannerOutput = z.infer<typeof plannerOutputSchema>;
export type PlannerComponent = z.infer<typeof componentSchema>;
export type PlannerFlow = z.infer<typeof flowSchema>;

export function validatePlannerOutput(raw: unknown): PlannerOutput {
  return plannerOutputSchema.parse(raw);
}

export function safeParsePlannerOutput(
  raw: unknown
): { success: true; data: PlannerOutput } | { success: false; error: z.ZodError } {
  const result = plannerOutputSchema.safeParse(raw);
  if (result.success) return { success: true, data: result.data };
  return { success: false, error: result.error };
}
