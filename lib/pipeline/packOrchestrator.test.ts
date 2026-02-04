import { describe, it, expect } from "vitest";
import { orchestratePack } from "@/lib/pipeline/packOrchestrator";
import { generateTableArtifact } from "@/lib/pipeline/artifacts/tableArtifact";
import { generatePlotSpecArtifact } from "@/lib/pipeline/artifacts/plotSpecArtifact";

describe("Pack orchestrator", () => {
  it("requires questions when info is missing and inference is off", async () => {
    const result = await orchestratePack({
      text: "",
      inputType: "method",
      domain: "auto",
      artifactTypes: ["method_overview_diagram"],
      allowInference: false,
      clarifications: {},
    });
    expect(result.meta.requires_questions).toBe(true);
    expect(result.artifacts.length).toBe(0);
  });
});

describe("No hallucinated numbers in strict mode", () => {
  it("table artifact uses placeholder values", async () => {
    const result = await generateTableArtifact({
      id: "t1",
      type: "results_main_table",
      title: "Results Main Table",
      text: "No numbers provided.",
      domain: "ml_ai",
      inputType: "results",
      allowInference: false,
      clarifications: {},
    });
    expect(JSON.stringify(result.payload)).toContain("<value>");
  });

  it("plot spec does not fabricate numeric series", async () => {
    const result = await generatePlotSpecArtifact({
      id: "p1",
      type: "key_results_plot_spec",
      title: "Key Results Plot",
      text: "No numeric data provided.",
      domain: "ml_ai",
      inputType: "results",
      allowInference: false,
      clarifications: {},
    });
    expect(JSON.stringify(result.payload)).toContain("<no numbers>");
  });
});
