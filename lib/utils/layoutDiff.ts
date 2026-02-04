import type { StylistLayout, LayoutEdge, LayoutGroup } from "@/lib/schema/stylistSchema";

export function normalizeEdge(edge: LayoutEdge): string {
  const label = edge.label ?? "";
  const style = edge.style ?? "solid";
  return `${edge.from}|${edge.to}|${label}|${style}`;
}

function normalizeGroupIds(groups?: LayoutGroup[]): string[] {
  if (!groups || groups.length === 0) return [];
  return groups.map((g) => g.id).sort();
}

function normalizeNodeIds(layout: StylistLayout): string[] {
  return layout.nodes.map((n) => n.id).sort();
}

function normalizeEdges(layout: StylistLayout): string[] {
  return layout.edges.map(normalizeEdge).sort();
}

export function sameTopology(
  current: StylistLayout,
  revised: StylistLayout
): { ok: boolean; reason?: string } {
  const currentNodes = normalizeNodeIds(current);
  const revisedNodes = normalizeNodeIds(revised);
  if (currentNodes.join(",") !== revisedNodes.join(",")) {
    return { ok: false, reason: "Node IDs differ" };
  }

  const currentEdges = normalizeEdges(current);
  const revisedEdges = normalizeEdges(revised);
  if (currentEdges.join(",") !== revisedEdges.join(",")) {
    return { ok: false, reason: "Edge topology differs" };
  }

  const currentGroups = normalizeGroupIds(current.groups);
  const revisedGroups = normalizeGroupIds(revised.groups);
  if (currentGroups.join(",") !== revisedGroups.join(",")) {
    return { ok: false, reason: "Group IDs differ" };
  }

  return { ok: true };
}

export function applyVisualOnlyPatch(
  current: StylistLayout,
  revised: StylistLayout
): StylistLayout {
  const revisedNodeMap = new Map(revised.nodes.map((n) => [n.id, n]));
  const revisedEdgeMap = new Map(
    revised.edges.map((e) => [`${e.from}|${e.to}`, e])
  );

  return {
    ...current,
    canvas: {
      ...current.canvas,
      direction: revised.canvas.direction,
      padding: revised.canvas.padding,
      nodeGap: revised.canvas.nodeGap,
      rankGap: revised.canvas.rankGap,
    },
    theme: revised.theme,
    nodes: current.nodes.map((node) => {
      const revisedNode = revisedNodeMap.get(node.id);
      if (!revisedNode) return node;
      return {
        ...node,
        label: revisedNode.label ?? node.label,
        position: revisedNode.position ?? node.position,
        x: revisedNode.x ?? node.x,
        y: revisedNode.y ?? node.y,
      };
    }),
    edges: current.edges.map((edge) => {
      const revisedEdge = revisedEdgeMap.get(`${edge.from}|${edge.to}`);
      if (!revisedEdge) return edge;
      return {
        ...edge,
        label: revisedEdge.label ?? edge.label,
        style: revisedEdge.style ?? edge.style,
      };
    }),
    groups: current.groups,
  };
}
