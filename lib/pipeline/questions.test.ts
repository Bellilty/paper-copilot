import { describe, it, expect } from "vitest";
import { generateQuestions } from "@/lib/pipeline/questions";
import { questionsSchema } from "@/lib/schema/paperBuilderSchema";

describe("Questions generation", () => {
  it("returns valid questions schema", () => {
    const result = generateQuestions(
      "We describe a method with inputs and outputs.",
      "method",
      "ml_ai",
      ["method_overview_diagram", "variables_endpoints_table"],
      false
    );
    const parsed = questionsSchema.safeParse(result);
    expect(parsed.success).toBe(true);
  });
});
