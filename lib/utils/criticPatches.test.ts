import { describe, it, expect } from "vitest";
import { applySuggestedFix } from "@/lib/utils/criticPatches";
import type { StylistLayout } from "@/lib/schema/stylistSchema";

const base: StylistLayout = {
  canvas: { direction: "LR", padding: 40, nodeGap: 60, rankGap: 120 },
  nodes: [
    { id: "c1", label: "A", width: 120, height: 60 },
    { id: "c2", label: "B", width: 120, height: 60 },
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

describe("applySuggestedFix", () => {
  it("edits labels", () => {
    const next = applySuggestedFix(base, {
      id: "fix1",
      label: "Edit label",
      action_type: "edit_labels",
      patch: { nodeId: "c1", newLabel: "A1" },
    });
    expect(next.nodes.find((n) => n.id === "c1")?.label).toBe("A1");
  });

  it("removes node and incident edges", () => {
    const next = applySuggestedFix(base, {
      id: "fix2",
      label: "Remove node",
      action_type: "remove_node",
      patch: { nodeId: "c2" },
    });
    expect(next.nodes.length).toBe(1);
    expect(next.edges.length).toBe(0);
  });
});
