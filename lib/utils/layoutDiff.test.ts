import { describe, it, expect } from "vitest";
import type { StylistLayout } from "@/lib/schema/stylistSchema";
import { sameTopology, applyVisualOnlyPatch } from "./layoutDiff";

const baseLayout: StylistLayout = {
  canvas: { direction: "LR", padding: 40, nodeGap: 60, rankGap: 120 },
  nodes: [
    { id: "c1", label: "A", width: 120, height: 60, position: { x: 100, y: 100 } },
    { id: "c2", label: "B", width: 120, height: 60, position: { x: 300, y: 100 } },
  ],
  edges: [{ from: "c1", to: "c2", style: "solid" }],
  theme: {
    fontFamily: "Arial",
    fontSize: 12,
    borderWidth: 2,
    radius: 6,
    palette: {
      nodeFill: "#fff",
      nodeBorder: "#000",
      edgeColor: "#000",
      textColor: "#000",
    },
  },
};

describe("layoutDiff sameTopology", () => {
  it("returns ok when only positions/theme change", () => {
    const revised: StylistLayout = {
      ...baseLayout,
      canvas: { ...baseLayout.canvas, nodeGap: 80 },
      theme: { ...baseLayout.theme, fontSize: 14 },
      nodes: baseLayout.nodes.map((n) => ({
        ...n,
        position: { x: n.position!.x + 10, y: n.position!.y + 5 },
      })),
    };

    const result = sameTopology(baseLayout, revised);
    expect(result.ok).toBe(true);
  });

  it("returns false when node IDs differ", () => {
    const revised: StylistLayout = {
      ...baseLayout,
      nodes: [...baseLayout.nodes, { id: "c3", label: "C", width: 120, height: 60 }],
    };

    const result = sameTopology(baseLayout, revised);
    expect(result.ok).toBe(false);
  });

  it("returns false when edges differ", () => {
    const revised: StylistLayout = {
      ...baseLayout,
      edges: [{ from: "c2", to: "c1", style: "solid" }],
    };

    const result = sameTopology(baseLayout, revised);
    expect(result.ok).toBe(false);
  });
});

describe("applyVisualOnlyPatch", () => {
  it("applies theme/canvas/labels/positions without changing topology", () => {
    const revised: StylistLayout = {
      ...baseLayout,
      canvas: { ...baseLayout.canvas, nodeGap: 90 },
      theme: { ...baseLayout.theme, fontSize: 16 },
      nodes: baseLayout.nodes.map((n) => ({
        ...n,
        label: `${n.label}-new`,
        position: { x: n.position!.x + 20, y: n.position!.y + 20 },
      })),
      edges: baseLayout.edges.map((e) => ({ ...e, style: "dashed" })),
    };

    const patched = applyVisualOnlyPatch(baseLayout, revised);
    expect(patched.nodes[0].label).toBe("A-new");
    expect(patched.nodes[0].position?.x).toBe(120);
    expect(patched.edges[0].style).toBe("dashed");
    expect(patched.nodes.length).toBe(baseLayout.nodes.length);
    expect(patched.edges.length).toBe(baseLayout.edges.length);
  });
});
