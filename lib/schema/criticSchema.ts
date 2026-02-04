import { z } from "zod";

const issueSchema = z.object({
  type: z.enum(["logic", "omission", "hallucination", "visual", "ambiguity"]),
  description: z.string(),
});

export const criticOutputSchema = z.object({
  severity: z.enum(["none", "minor", "critical"]),
  issues: z.array(issueSchema),
  suggested_fixes: z.array(z.string()).optional(),
  suggested_fix_actions: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        action_type: z.enum([
          "edit_labels",
          "remove_node",
          "add_edge",
          "remove_edge",
          "mark_inferred",
          "request_info",
        ]),
        patch: z.unknown().optional(),
        requires_user_input: z.boolean().optional(),
      })
    )
    .optional(),
  revised_layout_json: z.string(),
});

export type CriticOutput = z.infer<typeof criticOutputSchema>;

export function validateCriticOutput(raw: unknown): CriticOutput {
  return criticOutputSchema.parse(raw);
}

export function safeParseCriticOutput(
  raw: unknown
): { success: true; data: CriticOutput } | { success: false; error: z.ZodError } {
  const result = criticOutputSchema.safeParse(raw);
  if (result.success) return { success: true, data: result.data };
  return { success: false, error: result.error };
}
