import { describe, it, expect } from "vitest";
import { safeParseStylistLayout, type StylistLayout } from "./stylistSchema";

describe("Edit mode roundtrip tests", () => {
  it("layout schema accepts node.position", () => {
    const layoutWithPosition: StylistLayout = {
      canvas: {
        direction: "LR",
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
      edges: [{ from: "c1", to: "c2", style: "solid" }],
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

    const result = safeParseStylistLayout(layoutWithPosition);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.nodes[0].position).toEqual({ x: 100, y: 200 });
      expect(result.data.nodes[1].position).toEqual({ x: 300, y: 200 });
    }
  });

  it("export/import roundtrip keeps positions", () => {
    const originalLayout: StylistLayout = {
      canvas: {
        direction: "LR",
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
          width: 140,
          height: 70,
          position: { x: 350, y: 250 },
        },
      ],
      edges: [{ from: "c1", to: "c2", style: "solid" }],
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

    // Export: serialize to JSON string
    const exported = JSON.stringify(originalLayout, null, 2);

    // Import: parse back
    const imported = JSON.parse(exported);
    const result = safeParseStylistLayout(imported);

    expect(result.success).toBe(true);
    if (!result.success) return;

    const importedLayout = result.data;

    // Deep compare positions
    expect(importedLayout.nodes.length).toBe(originalLayout.nodes.length);
    for (let i = 0; i < originalLayout.nodes.length; i++) {
      const originalNode = originalLayout.nodes[i];
      const importedNode = importedLayout.nodes[i];

      expect(importedNode.id).toBe(originalNode.id);
      expect(importedNode.position).toBeDefined();
      expect(originalNode.position).toBeDefined();

      if (originalNode.position && importedNode.position) {
        expect(importedNode.position.x).toBe(originalNode.position.x);
        expect(importedNode.position.y).toBe(originalNode.position.y);
      }
    }
  });

  it("layout schema accepts x/y fields (legacy)", () => {
    const layoutWithXY = {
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
          x: 100,
          y: 200,
        },
      ],
      edges: [],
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

    const result = safeParseStylistLayout(layoutWithXY);
    expect(result.success).toBe(true);
  });
});
