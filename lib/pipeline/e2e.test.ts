import { describe, it, expect, vi, beforeEach } from "vitest";
import { orchestrate } from "./orchestrator";
import {
  METHOD_TEXT,
  resetCriticCallCount,
  setCriticalRefinement,
  getCriticCallCount,
} from "@/lib/testUtils/mockOpenAI";
import { safeParseStylistLayout } from "@/lib/schema/stylistSchema";

// Mock callTextModel
vi.mock("@/lib/openai/callTextModel", async () => {
  const actual = await vi.importActual("@/lib/openai/callTextModel");
  return {
    ...actual,
    callTextModel: async (
      system: string,
      user: string,
      options?: { model?: string; timeoutMs?: number; returnUsage?: boolean }
    ) => {
      const { mockCallTextModel } = await import("@/lib/testUtils/mockOpenAI");
      return mockCallTextModel(system, user, options);
    },
  };
});

describe("E2E pipeline tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetCriticCallCount();
    setCriticalRefinement(false);
  });

  it("Baseline pipeline returns 3 variants", async () => {
    const result = await orchestrate({
      methodText: METHOD_TEXT,
      caption: "Overview of the RAG method",
      styles: ["NeurIPS", "ICML", "Clean"],
    });

    expect("error" in result).toBe(false);
    if ("error" in result) return;

    // Check planner
    expect(result.planner.components.length).toBeGreaterThanOrEqual(3);
    expect(result.planner.components.length).toBeGreaterThanOrEqual(3);

    // Check variants
    expect(result.variants.length).toBe(3);
    expect(result.variants.map((v) => v.style).sort()).toEqual(["Clean", "ICML", "NeurIPS"]);

    // Check each variant has valid layout JSON
    for (const variant of result.variants) {
      const layoutParse = safeParseStylistLayout(JSON.parse(variant.layoutJson));
      expect(layoutParse.success).toBe(true);
      if (!layoutParse.success) return;

      // Check SVG
      expect(variant.svg).toContain("<svg");
      expect(variant.svg).toContain('width="100%"');
      expect(variant.svg).toContain('height="100%"');
      expect(variant.svg).toMatch(/viewBox="0 0 \d+ \d+"/);

      // Check SVG is valid (no NaN)
      expect(variant.svg).not.toContain("NaN");
    }

    // Check meta
    expect(result.meta.timingsMs).toBeDefined();
    expect(typeof result.meta.timingsMs.planner).toBe("number");
    expect(typeof result.meta.timingsMs.stylist).toBe("number");
    expect(typeof result.meta.timingsMs.critic).toBe("number");
    expect(typeof result.meta.timingsMs.renderSvg).toBe("number");
    expect(typeof result.meta.timingsMs.svgToPng).toBe("number");
    expect(typeof result.meta.timingsMs.variantsTotal).toBe("number");
  });

  it("Critic refinement triggers exactly once", async () => {
    // Enable critical refinement mode
    setCriticalRefinement(true);
    resetCriticCallCount();

    const result = await orchestrate({
      methodText: METHOD_TEXT,
      caption: "Overview",
      styles: ["ICML"],
    });

    expect("error" in result).toBe(false);
    if ("error" in result) return;

    expect(result.meta.refinementUsed).toBe(true);
    // Critic should be called: initial (critical) + re-critic after refinement (none)
    const callCount = getCriticCallCount();
    expect(callCount).toBeGreaterThanOrEqual(1);
    expect(callCount).toBeLessThanOrEqual(2);
  });

  it("Renderer bounds are safe", async () => {
    const { renderSvgDeterministic } = await import("./renderSvgDeterministic");

    // Create a layout with problematic positions
    const problematicLayout = {
      canvas: {
        direction: "LR" as const,
        padding: 50,
        nodeGap: 40,
        rankGap: 80,
      },
      nodes: [
        { id: "c1", label: "Node1", width: 120, height: 60, position: { x: -100, y: -50 } },
        { id: "c2", label: "Node2", width: 120, height: 60, position: { x: 10000, y: 5000 } },
        { id: "c3", label: "Node3", width: 120, height: 60, position: { x: 100, y: 200 } },
      ],
      edges: [
        { from: "c1", to: "c2", style: "solid" as const },
        { from: "c2", to: "c3", style: "solid" as const },
      ],
      theme: {
        fontFamily: "Arial, sans-serif",
        fontSize: 13,
        borderWidth: 2,
        radius: 8,
        palette: {
          nodeFill: "#f8f9fa",
          nodeBorder: "#333",
          edgeColor: "#333",
          textColor: "#333",
        },
      },
    };

    const layoutJson = JSON.stringify(problematicLayout);
    const svg = await renderSvgDeterministic(layoutJson);

    // SVG should be valid
    expect(svg).toContain("<svg");
    expect(svg).toContain('viewBox="0 0');
    expect(svg).toContain('width="100%"');
    expect(svg).toContain('height="100%"');

    // No NaN values
    expect(svg).not.toContain("NaN");
    expect(svg).not.toContain("Infinity");

    // ViewBox should have valid numbers
    const viewBoxMatch = svg.match(/viewBox="0 0 (\d+) (\d+)"/);
    expect(viewBoxMatch).not.toBeNull();
    if (viewBoxMatch) {
      const width = parseInt(viewBoxMatch[1], 10);
      const height = parseInt(viewBoxMatch[2], 10);
      expect(width).toBeGreaterThan(0);
      expect(height).toBeGreaterThan(0);
      expect(Number.isFinite(width)).toBe(true);
      expect(Number.isFinite(height)).toBe(true);
    }
  });
});
