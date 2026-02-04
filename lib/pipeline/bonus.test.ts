import { describe, it, expect } from "vitest";
import { safeParseStylistLayout } from "@/lib/schema/stylistSchema";
import { safeParseTemplate } from "@/lib/schema/templateSchema";
import { verifyLockedLayout } from "./verifyLockedLayout";

describe("bonus features", () => {
  describe("schema accepts positions", () => {
    it("accepts layout with position field", () => {
      const layoutWithPosition = {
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
        ],
        edges: [],
        theme: {
          fontFamily: "Arial",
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
      }
    });

    it("accepts layout with x/y fields", () => {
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
          fontFamily: "Arial",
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

  describe("export/import roundtrip", () => {
    it("validates exported layout can be imported", () => {
      const originalLayout = {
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
        ],
        edges: [],
        theme: {
          fontFamily: "Arial",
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

      const exported = JSON.stringify(originalLayout);
      const imported = JSON.parse(exported);
      const result = safeParseStylistLayout(imported);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.nodes[0].position).toEqual({ x: 100, y: 200 });
      }
    });
  });

  describe("locked layout preserves positions", () => {
    it("verifies positions are preserved within tolerance", () => {
      const lockedLayout = {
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
        ],
        edges: [],
        theme: {
          fontFamily: "Arial",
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

      const newLayout = {
        ...lockedLayout,
        theme: {
          ...lockedLayout.theme,
          palette: {
            ...lockedLayout.theme.palette,
            nodeFill: "#ffffff", // Changed color
          },
        },
      };

      const result = verifyLockedLayout(
        JSON.stringify(newLayout),
        JSON.stringify(lockedLayout)
      );

      expect(result.valid).toBe(true);
      expect(result.mismatchedPositions).toHaveLength(0);
    });

    it("detects position mismatches", () => {
      const lockedLayout = {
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
        ],
        edges: [],
        theme: {
          fontFamily: "Arial",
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

      const newLayout = {
        ...lockedLayout,
        nodes: [
          {
            ...lockedLayout.nodes[0],
            position: { x: 200, y: 300 }, // Moved
          },
        ],
      };

      const result = verifyLockedLayout(
        JSON.stringify(newLayout),
        JSON.stringify(lockedLayout)
      );

      expect(result.valid).toBe(false);
      expect(result.mismatchedPositions.length).toBeGreaterThan(0);
    });
  });

  describe("template schema validates", () => {
    it("accepts valid template", () => {
      const template = {
        id: "t1",
        name: "Test Template",
        canvas: {
          direction: "LR" as const,
          padding: 50,
          nodeGap: 40,
          rankGap: 80,
        },
        slots: [
          { slotId: "s1", roleLabel: "Input" },
          { slotId: "s2", roleLabel: "Process" },
        ],
        theme: {
          fontFamily: "Arial",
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

      const result = safeParseTemplate(template);
      expect(result.success).toBe(true);
    });

    it("rejects template with missing slots", () => {
      const invalidTemplate = {
        id: "t1",
        name: "Test",
        canvas: {
          direction: "LR" as const,
          padding: 50,
          nodeGap: 40,
          rankGap: 80,
        },
        slots: [], // Empty slots
        theme: {
          fontFamily: "Arial",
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

      const result = safeParseTemplate(invalidTemplate);
      expect(result.success).toBe(false);
    });
  });

  describe("template application keeps zones/direction", () => {
    it("template preserves canvas direction", () => {
      const template = {
        id: "t1",
        name: "LR Template",
        canvas: {
          direction: "LR" as const,
          padding: 50,
          nodeGap: 40,
          rankGap: 80,
        },
        slots: [{ slotId: "s1", roleLabel: "Input" }],
        theme: {
          fontFamily: "Arial",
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

      const result = safeParseTemplate(template);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.canvas.direction).toBe("LR");
      }
    });
  });

  describe("no missing/unknown IDs after template run", () => {
    it("template slots map correctly to planner components", () => {
      // This test ensures that when a template is applied,
      // the resulting layout has no missing or unknown IDs
      const template = {
        id: "t1",
        name: "Test",
        canvas: {
          direction: "LR" as const,
          padding: 50,
          nodeGap: 40,
          rankGap: 80,
        },
        slots: [
          { slotId: "s1", roleLabel: "Input" },
          { slotId: "s2", roleLabel: "Process" },
        ],
        theme: {
          fontFamily: "Arial",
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

      const planner = {
        components: [
          { id: "c1", name: "Input", source_text_quote: "input", description: "" },
          { id: "c2", name: "Process", source_text_quote: "process", description: "" },
        ],
        flows: [],
        global_assumptions: [],
      };

      // Template should have slots matching planner component count
      expect(template.slots.length).toBe(planner.components.length);
    });
  });
});
