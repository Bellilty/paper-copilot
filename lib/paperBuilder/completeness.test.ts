import { describe, it, expect } from "vitest";
import { extractInfo, scoreCompleteness } from "@/lib/paperBuilder/completeness";

describe("completeness scoring", () => {
  it("forces questions for abstract with missing info", () => {
    const text = "We study a method. No details.";
    const extracted = extractInfo(text, "ml_ai");
    const result = scoreCompleteness(extracted, ["method_overview_diagram"], "abstract", false);
    expect(result.decision).toBe("force_questions");
  });

  it("blocks results_main_table when metrics missing", () => {
    const text = "We output predictions but no evaluation results are specified.";
    const extracted = extractInfo(text, "ml_ai");
    const result = scoreCompleteness(extracted, ["results_main_table"], "results", false);
    const missing = result.missingByArtifact.find((m) => m.artifactType === "results_main_table");
    expect(missing?.missingCritical.length).toBeGreaterThan(0);
  });
});
