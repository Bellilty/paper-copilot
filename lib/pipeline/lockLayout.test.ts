import { describe, it, expect } from "vitest";
import { verifyLockedLayout } from "./verifyLockedLayout";

describe("Locked layout verification tests", () => {
  const baseLayout = {
    canvas: {
      direction: "LR" as const,
      padding: 50,
      nodeGap: 40,
      rankGap: 80,
    },
    nodes: [
      {
        id: "c1",
        label: "Node1",
        width: 120,
        height: 60,
        position: { x: 100, y: 200 },
      },
      {
        id: "c2",
        label: "Node2",
        width: 120,
        height: 60,
        position: { x: 300, y: 200 },
      },
    ],
    edges: [{ from: "c1", to: "c2", style: "solid" as const }],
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

  it("verifyLockedLayout passes when positions unchanged", () => {
    const lockedLayout = JSON.stringify(baseLayout);
    const outputLayout = JSON.stringify({
      ...baseLayout,
      theme: {
        ...baseLayout.theme,
        palette: {
          ...baseLayout.theme.palette,
          nodeFill: "#ffffff", // Changed color only
        },
      },
    });

    const result = verifyLockedLayout(outputLayout, lockedLayout);

    expect(result.valid).toBe(true);
    expect(result.mismatchedPositions).toHaveLength(0);
    expect(result.missingNodes).toHaveLength(0);
  });

  it("verifyLockedLayout passes when positions within tolerance", () => {
    const lockedLayout = JSON.stringify(baseLayout);
    const outputLayout = JSON.stringify({
      ...baseLayout,
      nodes: [
        {
          ...baseLayout.nodes[0],
          position: { x: 102, y: 201 }, // Within 5px tolerance
        },
        baseLayout.nodes[1],
      ],
    });

    const result = verifyLockedLayout(outputLayout, lockedLayout);

    expect(result.valid).toBe(true);
    expect(result.mismatchedPositions).toHaveLength(0);
  });

  it("verifyLockedLayout fails when positions moved beyond tolerance", () => {
    const lockedLayout = JSON.stringify(baseLayout);
    const outputLayout = JSON.stringify({
      ...baseLayout,
      nodes: [
        {
          ...baseLayout.nodes[0],
          position: { x: 150, y: 250 }, // Moved beyond 5px tolerance
        },
        baseLayout.nodes[1],
      ],
    });

    const result = verifyLockedLayout(outputLayout, lockedLayout);

    expect(result.valid).toBe(false);
    expect(result.mismatchedPositions.length).toBeGreaterThan(0);
    expect(result.mismatchedPositions[0].nodeId).toBe("c1");
    expect(result.mismatchedPositions[0].expected).toEqual({ x: 100, y: 200 });
    expect(result.mismatchedPositions[0].actual).toEqual({ x: 150, y: 250 });
  });

  it("verifyLockedLayout fails when node is missing", () => {
    const lockedLayout = JSON.stringify(baseLayout);
    const outputLayout = JSON.stringify({
      ...baseLayout,
      nodes: [baseLayout.nodes[0]], // Missing c2
    });

    const result = verifyLockedLayout(outputLayout, lockedLayout);

    expect(result.valid).toBe(false);
    expect(result.missingNodes.length).toBeGreaterThan(0);
    expect(result.missingNodes).toContain("c2");
  });

  it("verifyLockedLayout handles missing position gracefully", () => {
    const lockedLayout = JSON.stringify({
      ...baseLayout,
      nodes: [
        {
          ...baseLayout.nodes[0],
          position: { x: 100, y: 200 },
        },
        {
          ...baseLayout.nodes[1],
          // No position
        },
      ],
    });
    const outputLayout = JSON.stringify({
      ...baseLayout,
      nodes: [
        {
          ...baseLayout.nodes[0],
          position: { x: 100, y: 200 },
        },
        {
          ...baseLayout.nodes[1],
          position: { x: 300, y: 200 },
        },
      ],
    });

    const result = verifyLockedLayout(outputLayout, lockedLayout);

    // Should pass because c2 had no position in locked layout
    expect(result.valid).toBe(true);
  });
});
