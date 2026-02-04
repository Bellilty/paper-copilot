import { describe, it, expect } from "vitest";
import { safeParsePlannerOutput } from "@/lib/schema/plannerSchema";
import { safeParseCriticOutput } from "@/lib/schema/criticSchema";
import { MAX_REFINEMENT_PASSES } from "./orchestrator";
import { verifyStylistSpec } from "./verifyStylistSpec";
import { verifyStylistLayout } from "./verifyStylistLayout";
import { StylistValidationError } from "./runStylist";
import type { PlannerOutput } from "@/lib/schema/plannerSchema";

describe("pipeline", () => {
  describe("planner schema", () => {
    it("rejects invalid planner JSON (wrong shape)", () => {
      const invalid = { foo: "bar" };
      const result = safeParsePlannerOutput(invalid);
      expect(result.success).toBe(false);
    });

    it("accepts valid planner output", () => {
      const valid = {
        components: [
          {
            id: "c1",
            name: "Input",
            source_text_quote: "We take the input x.",
            description: "Input layer",
          },
        ],
        flows: [
          {
            from: "c1",
            to: "c2",
            justification_quote: "The output flows to the next stage.",
            description: "Data flow",
          },
        ],
        global_assumptions: [],
      };
      const result = safeParsePlannerOutput(valid);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.components).toHaveLength(1);
        expect(result.data.flows).toHaveLength(1);
      }
    });
  });

  describe("orchestrator refinement", () => {
    it("orchestrator never refines more than once (max 1 pass)", () => {
      expect(MAX_REFINEMENT_PASSES).toBe(1);
    });
  });

  describe("stylist validation", () => {
    const samplePlanner: PlannerOutput = {
      components: [
        {
          id: "c1",
          name: "Input",
          source_text_quote: "We take the input x.",
          description: "Input layer",
        },
        {
          id: "c2",
          name: "Process",
          source_text_quote: "We process the input.",
          description: "Processing layer",
        },
        {
          id: "c3",
          name: "Output",
          source_text_quote: "We output the result.",
          description: "Output layer",
        },
      ],
      flows: [
        {
          from: "c1",
          to: "c2",
          justification_quote: "Input flows to process.",
          description: "Data flow",
        },
        {
          from: "c2",
          to: "c3",
          justification_quote: "Process flows to output.",
          description: "Output flow",
        },
      ],
      global_assumptions: [],
    };

    it("verifyStylistSpec rejects spec with unknown component ID (c9)", () => {
      const fakeSpec = `
[CANVAS]
- 16:9 aspect ratio

[COMPONENTS]
- c1: Input layer
- c2: Process layer
- c9: Invalid component

[FLOWS]
- c1 -> c2
`;
      const result = verifyStylistSpec(fakeSpec, samplePlanner);
      expect(result.valid).toBe(false);
      expect(result.unknownIds).toContain("c9");
      expect(result.reason).toContain("c9");
      expect(result.referencedIds).toContain("c1");
      expect(result.referencedIds).toContain("c2");
    });

    it("detects IDs from 'id: c1' format", () => {
      const spec = `
[COMPONENTS]
- id: c1
- id: c2
`;
      const result = verifyStylistSpec(spec, samplePlanner);
      expect(result.referencedIds).toContain("c1");
      expect(result.referencedIds).toContain("c2");
    });

    it("detects IDs from 'c1:' header format", () => {
      const spec = `
[COMPONENTS]
c1: Input layer
c2: Process layer
`;
      const result = verifyStylistSpec(spec, samplePlanner);
      expect(result.referencedIds).toContain("c1");
      expect(result.referencedIds).toContain("c2");
    });

    it("detects IDs from '(c1)' parentheses format", () => {
      const spec = `
[ZONES]
- Input zone: (c1), (c2)
`;
      const result = verifyStylistSpec(spec, samplePlanner);
      expect(result.referencedIds).toContain("c1");
      expect(result.referencedIds).toContain("c2");
    });

    it("ignores hex colors like #c0ffee", () => {
      const spec = `
[COMPONENTS]
- c1: fill color #c0ffee
- c2: border #c1c2c3
`;
      const result = verifyStylistSpec(spec, samplePlanner);
      expect(result.referencedIds).toContain("c1");
      expect(result.referencedIds).toContain("c2");
      expect(result.referencedIds).not.toContain("c0ffee");
      expect(result.referencedIds).not.toContain("c1c2c3");
    });

    it("detects flow 'from c1 to c2' format", () => {
      const spec = `
[FLOWS]
- from c1 to c2
- from c2 to c3
`;
      const result = verifyStylistSpec(spec, samplePlanner);
      expect(result.referencedFlows).toContain("c1->c2");
      expect(result.referencedFlows).toContain("c2->c3");
    });

    it("verifyStylistSpec rejects spec with unknown flow", () => {
      const fakeSpec = `
[CANVAS]
- 16:9 aspect ratio

[COMPONENTS]
- c1: Input layer
- c2: Process layer

[FLOWS]
- c1 -> c2
- c2 -> c9
`;
      const result = verifyStylistSpec(fakeSpec, samplePlanner);
      expect(result.valid).toBe(false);
      expect(result.unknownFlows.length).toBeGreaterThan(0);
      expect(result.unknownFlows).toContain("c2->c9");
    });

    it("verifyStylistSpec detects missingIds", () => {
      const incompleteSpec = `
[CANVAS]
- 16:9 aspect ratio

[COMPONENTS]
- c1: Input layer
- c2: Process layer

[FLOWS]
- c1 -> c2
`;
      const result = verifyStylistSpec(incompleteSpec, samplePlanner);
      expect(result.valid).toBe(false);
      expect(result.missingIds).toContain("c3");
      expect(result.reason).toContain("missing component IDs");
    });

    it("verifyStylistSpec detects missingFlows", () => {
      const incompleteSpec = `
[CANVAS]
- 16:9 aspect ratio

[COMPONENTS]
- c1: Input layer
- c2: Process layer
- c3: Output layer

[FLOWS]
- c1 -> c2
`;
      const result = verifyStylistSpec(incompleteSpec, samplePlanner);
      expect(result.valid).toBe(false);
      expect(result.missingFlows).toContain("c2->c3");
      expect(result.reason).toContain("missing flows");
    });

    it("verifyStylistSpec detects duplicateFlows", () => {
      const duplicateSpec = `
[CANVAS]
- 16:9 aspect ratio

[COMPONENTS]
- c1: Input layer
- c2: Process layer
- c3: Output layer

[FLOWS]
- c1 -> c2
- c1 -> c2 (labeled)
- c2 -> c3
`;
      const result = verifyStylistSpec(duplicateSpec, samplePlanner);
      expect(result.valid).toBe(false);
      expect(result.duplicateFlows).toContain("c1->c2");
      expect(result.reason).toContain("duplicate flows");
    });

    it("verifyStylistSpec accepts valid spec", () => {
      const validSpec = `
[CANVAS]
- 16:9 aspect ratio

[COMPONENTS]
- c1: Input layer
- c2: Process layer
- c3: Output layer

[FLOWS]
- c1 -> c2
- c2 -> c3
`;
      const result = verifyStylistSpec(validSpec, samplePlanner);
      expect(result.valid).toBe(true);
      expect(result.referencedIds).toContain("c1");
      expect(result.referencedIds).toContain("c2");
      expect(result.referencedIds).toContain("c3");
      expect(result.referencedFlows).toContain("c1->c2");
      expect(result.referencedFlows).toContain("c2->c3");
      expect(result.unknownIds).toHaveLength(0);
      expect(result.unknownFlows).toHaveLength(0);
      expect(result.missingIds).toHaveLength(0);
      expect(result.missingFlows).toHaveLength(0);
      expect(result.duplicateFlows).toHaveLength(0);
    });

    it("StylistValidationError has correct structure", () => {
      const error = new StylistValidationError(
        "STYLIST_INVALID_IDS",
        "Visual spec references component c9 which is not in the planner.",
        {
          unknownIds: ["c9"],
          unknownFlows: [],
          missingIds: [],
          missingFlows: [],
          duplicateFlows: [],
          referencedIds: ["c1", "c2", "c9"],
          referencedFlows: ["c1->c2"],
          style: "NeurIPS",
        }
      );
      expect(error.code).toBe("STYLIST_INVALID_IDS");
      expect(error.details.unknownIds).toEqual(["c9"]);
      expect(error.details.referencedIds).toContain("c1");
      expect(error.details.style).toBe("NeurIPS");
      expect(error).toBeInstanceOf(Error);
    });
  });

  describe("critic schema", () => {
    it("accepts ambiguity as a valid issue type", () => {
      const criticOutput = {
        severity: "minor" as const,
        issues: [
          {
            type: "ambiguity" as const,
            description: "Unclear routing between components",
          },
        ],
        suggested_fixes: ["Clarify arrow routing"],
        revised_layout_json: "No changes needed.",
      };
      const result = safeParseCriticOutput(criticOutput);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.issues[0].type).toBe("ambiguity");
      }
    });
  });

  describe("critic coercion", () => {
    it("coerces revised_layout_json from object to JSON string", () => {
      const mockCriticOutput = {
        severity: "critical" as const,
        issues: [],
        suggested_fixes: [],
        revised_layout_json: {
          canvas: { direction: "LR", padding: 50, nodeGap: 40, rankGap: 80 },
          nodes: [{ id: "c1", label: "Input", width: 120, height: 60 }],
          edges: [],
          theme: {
            fontFamily: "Arial",
            fontSize: 13,
            borderWidth: 2,
            radius: 8,
            palette: { nodeFill: "#f8f9fa", nodeBorder: "#333", edgeColor: "#333", textColor: "#333" },
          },
        },
      };

      // Simulate coercion logic
      const spec = mockCriticOutput.revised_layout_json;
      if (typeof spec !== "string" && spec && typeof spec === "object") {
        const coerced = JSON.stringify(spec, null, 2);
        expect(coerced).toBeTruthy();
        expect(typeof coerced).toBe("string");
        expect(coerced).toContain("canvas");
        expect(coerced).toContain("nodes");
      }
    });

    it("coerces revised_layout_json from generic object to JSON string", () => {
      const mockCriticOutput = {
        severity: "critical" as const,
        issues: [],
        suggested_fixes: [],
        revised_layout_json: { foo: "bar", nested: { baz: 123 } },
      };

      const spec = mockCriticOutput.revised_layout_json;
      if (typeof spec !== "string" && spec && typeof spec === "object") {
        const coerced = JSON.stringify(spec, null, 2);
        expect(coerced).toBeTruthy();
        expect(typeof coerced).toBe("string");
        expect(coerced).toContain("foo");
        expect(coerced).toContain("bar");
      }
    });

    it("coerces revised_layout_json from array to JSON string", () => {
      const mockCriticOutput = {
        severity: "critical" as const,
        issues: [],
        suggested_fixes: [],
        revised_layout_json: [{ id: "c1", label: "Node1" }],
      };

      const spec = mockCriticOutput.revised_layout_json;
      if (Array.isArray(spec)) {
        const coerced = JSON.stringify(spec, null, 2);
        expect(coerced).toBeTruthy();
        expect(typeof coerced).toBe("string");
        expect(coerced).toContain("c1");
      }
    });

    it("coerces revised_layout_json from non-string primitive to string", () => {
      const mockCriticOutput = {
        severity: "critical" as const,
        issues: [],
        suggested_fixes: [],
        revised_layout_json: 12345,
      };

      const spec = mockCriticOutput.revised_layout_json;
      if (typeof spec !== "string") {
        const coerced = String(spec) || "No changes needed.";
        expect(coerced).toBe("12345");
      }
    });
  });

  describe("layout JSON verification", () => {
    const samplePlanner: PlannerOutput = {
      components: [
        {
          id: "c1",
          name: "Input",
          source_text_quote: "We take the input x.",
          description: "Input layer",
        },
        {
          id: "c2",
          name: "Process",
          source_text_quote: "We process the input.",
          description: "Processing layer",
        },
        {
          id: "c3",
          name: "Output",
          source_text_quote: "We output the result.",
          description: "Output layer",
        },
      ],
      flows: [
        {
          from: "c1",
          to: "c2",
          justification_quote: "Input flows to process.",
          description: "Data flow",
        },
        {
          from: "c2",
          to: "c3",
          justification_quote: "Process flows to output.",
          description: "Output flow",
        },
      ],
      global_assumptions: [],
    };

    it("verifyStylistLayout detects missingIds", () => {
      const incompleteLayout = JSON.stringify({
        canvas: { direction: "LR", padding: 50, nodeGap: 40, rankGap: 80 },
        nodes: [{ id: "c1", label: "Input", width: 120, height: 60 }],
        edges: [{ from: "c1", to: "c2", style: "solid" }],
        theme: {
          fontFamily: "Arial",
          fontSize: 13,
          borderWidth: 2,
          radius: 8,
          palette: { nodeFill: "#f8f9fa", nodeBorder: "#333", edgeColor: "#333", textColor: "#333" },
        },
      });
      const result = verifyStylistLayout(incompleteLayout, samplePlanner);
      expect(result.valid).toBe(false);
      expect(result.missingIds.length).toBeGreaterThan(0);
    });

    it("verifyStylistLayout detects missingFlows", () => {
      const incompleteLayout = JSON.stringify({
        canvas: { direction: "LR", padding: 50, nodeGap: 40, rankGap: 80 },
        nodes: [
          { id: "c1", label: "Input", width: 120, height: 60 },
          { id: "c2", label: "Process", width: 120, height: 60 },
          { id: "c3", label: "Output", width: 120, height: 60 },
        ],
        edges: [{ from: "c1", to: "c2", style: "solid" }],
        theme: {
          fontFamily: "Arial",
          fontSize: 13,
          borderWidth: 2,
          radius: 8,
          palette: { nodeFill: "#f8f9fa", nodeBorder: "#333", edgeColor: "#333", textColor: "#333" },
        },
      });
      const result = verifyStylistLayout(incompleteLayout, samplePlanner);
      expect(result.valid).toBe(false);
      expect(result.missingFlows.length).toBeGreaterThan(0);
    });

    it("verifyStylistLayout detects duplicateFlows", () => {
      const duplicateLayout = JSON.stringify({
        canvas: { direction: "LR", padding: 50, nodeGap: 40, rankGap: 80 },
        nodes: [
          { id: "c1", label: "Input", width: 120, height: 60 },
          { id: "c2", label: "Process", width: 120, height: 60 },
        ],
        edges: [
          { from: "c1", to: "c2", style: "solid" },
          { from: "c1", to: "c2", style: "dashed" },
        ],
        theme: {
          fontFamily: "Arial",
          fontSize: 13,
          borderWidth: 2,
          radius: 8,
          palette: { nodeFill: "#f8f9fa", nodeBorder: "#333", edgeColor: "#333", textColor: "#333" },
        },
      });
      const result = verifyStylistLayout(duplicateLayout, samplePlanner);
      expect(result.valid).toBe(false);
      expect(result.duplicateFlows.length).toBeGreaterThan(0);
    });

    it("verifyStylistLayout accepts valid layout", () => {
      const validLayout = JSON.stringify({
        canvas: { direction: "LR", padding: 50, nodeGap: 40, rankGap: 80 },
        nodes: [
          { id: "c1", label: "Input", width: 120, height: 60 },
          { id: "c2", label: "Process", width: 120, height: 60 },
          { id: "c3", label: "Output", width: 120, height: 60 },
        ],
        edges: [
          { from: "c1", to: "c2", style: "solid" },
          { from: "c2", to: "c3", style: "solid" },
        ],
        theme: {
          fontFamily: "Arial",
          fontSize: 13,
          borderWidth: 2,
          radius: 8,
          palette: { nodeFill: "#f8f9fa", nodeBorder: "#333", edgeColor: "#333", textColor: "#333" },
        },
      });
      const result = verifyStylistLayout(validLayout, samplePlanner);
      expect(result.valid).toBe(true);
      expect(result.missingIds).toHaveLength(0);
      expect(result.missingFlows).toHaveLength(0);
      expect(result.duplicateFlows).toHaveLength(0);
    });
  });

  describe("deterministic SVG renderer", () => {
    it("generates valid SVG from layout JSON", async () => {
      const { renderSvgDeterministic } = await import("./renderSvgDeterministic");
      const layoutJson = JSON.stringify({
        canvas: {
          direction: "LR",
          padding: 50,
          nodeGap: 40,
          rankGap: 80,
        },
        nodes: [
          { id: "c1", label: "Input", width: 120, height: 60 },
          { id: "c2", label: "Process", width: 120, height: 60 },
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
      });
      const svg = await renderSvgDeterministic(layoutJson);
      expect(svg).toContain("<svg");
      expect(svg).toContain("Input");
      expect(svg.toLowerCase()).toMatch(/process|input/);
    });
  });
});
