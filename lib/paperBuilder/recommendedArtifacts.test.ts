import { describe, it, expect } from "vitest";
import { getRecommendedArtifacts } from "@/lib/paperBuilder/recommendedArtifacts";

describe("getRecommendedArtifacts", () => {
  it("returns ML/AI preset list", () => {
    const list = getRecommendedArtifacts("ml_ai", "method", "figure_pack");
    expect(list).toContain("method_overview_diagram");
    expect(list).toContain("architecture_diagram");
  });

  it("returns Bio/Med preset list", () => {
    const list = getRecommendedArtifacts("bio_med", "experimental_setup", "figure_pack");
    expect(list).toContain("cohort_flow_diagram");
    expect(list).toContain("protocol_flow_diagram");
  });
});
