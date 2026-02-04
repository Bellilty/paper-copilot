import { describe, it, expect, vi, beforeEach } from "vitest";
import { runStylist } from "./runStylist";
import { createMockPlannerResponse, mockCallTextModel } from "@/lib/testUtils/mockOpenAI";
import * as callTextModelModule from "@/lib/openai/callTextModel";

vi.mock("@/lib/openai/callTextModel", () => ({
  callTextModel: vi.fn(),
}));

describe("runStylist", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Setup mock to use our deterministic mock
    vi.mocked(callTextModelModule.callTextModel).mockImplementation(mockCallTextModel as any);
  });

  it("always returns layout with position for every node", async () => {
    const planner = createMockPlannerResponse();
    const plannerJson = JSON.stringify(planner);

    const result = await runStylist(plannerJson, planner, "NeurIPS");

    if ("error" in result) {
      throw new Error(`runStylist failed: ${result.error}`);
    }

    // Assert: every node must have a position (runStylist guarantees this)
    expect(result.layout.nodes.length).toBeGreaterThan(0);
    
    const nodesWithoutPosition = result.layout.nodes.filter(
      (n) => !n.position && (n.x === undefined || n.y === undefined)
    );
    
    expect(nodesWithoutPosition.length).toBe(0);
    
    // Verify positions are valid numbers
    for (const node of result.layout.nodes) {
      if (node.position) {
        expect(typeof node.position.x).toBe("number");
        expect(typeof node.position.y).toBe("number");
        expect(Number.isFinite(node.position.x)).toBe(true);
        expect(Number.isFinite(node.position.y)).toBe(true);
      } else if (node.x !== undefined && node.y !== undefined) {
        expect(typeof node.x).toBe("number");
        expect(typeof node.y).toBe("number");
        expect(Number.isFinite(node.x)).toBe(true);
        expect(Number.isFinite(node.y)).toBe(true);
      }
    }
  });
});
