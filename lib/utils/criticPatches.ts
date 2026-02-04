import type { StylistLayout } from "@/lib/schema/stylistSchema";

export type SuggestedFixAction = {
  id: string;
  label: string;
  action_type:
    | "edit_labels"
    | "remove_node"
    | "add_edge"
    | "remove_edge"
    | "mark_inferred"
    | "request_info";
  patch?: any;
  requires_user_input?: boolean;
};

export function applySuggestedFix(
  layout: StylistLayout,
  fix: SuggestedFixAction
): StylistLayout {
  const patch = fix.patch ?? {};
  switch (fix.action_type) {
    case "edit_labels": {
      const { nodeId, newLabel } = patch;
      if (!nodeId || !newLabel) return layout;
      return {
        ...layout,
        nodes: layout.nodes.map((n) =>
          n.id === nodeId ? { ...n, label: newLabel } : n
        ),
      };
    }
    case "remove_node": {
      const { nodeId } = patch;
      if (!nodeId) return layout;
      return {
        ...layout,
        nodes: layout.nodes.filter((n) => n.id !== nodeId),
        edges: layout.edges.filter(
          (e) => e.from !== nodeId && e.to !== nodeId
        ),
      };
    }
    case "add_edge": {
      const { from, to, label } = patch;
      if (!from || !to) return layout;
      if (layout.edges.some((e) => e.from === from && e.to === to)) return layout;
      return {
        ...layout,
        edges: [...layout.edges, { from, to, label, style: "solid" }],
      };
    }
    case "remove_edge": {
      const { from, to } = patch;
      if (!from || !to) return layout;
      return {
        ...layout,
        edges: layout.edges.filter((e) => !(e.from === from && e.to === to)),
      };
    }
    case "mark_inferred": {
      const { nodeId } = patch;
      if (!nodeId) return layout;
      return {
        ...layout,
        nodes: layout.nodes.map((n) =>
          n.id === nodeId ? { ...n, label: `${n.label}*` } : n
        ),
      };
    }
    default:
      return layout;
  }
}
