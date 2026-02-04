import { describe, it, expect } from "vitest";
import { buildPackPlanner } from "@/lib/pipeline/packPlanner";
import { packPlannerSchema } from "@/lib/schema/paperBuilderSchema";

describe("PackPlanner schema", () => {
  it("builds a valid pack planner output", () => {
    const output = buildPackPlanner({
      text: "We present a pipeline with inputs, steps, and outputs.",
      domain: "ml_ai",
      artifactTypes: ["method_overview_diagram", "data_provenance_table"],
    });
    const parsed = packPlannerSchema.safeParse(output);
    expect(parsed.success).toBe(true);
  });
});
