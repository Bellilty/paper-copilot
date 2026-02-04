import type { StylistLayout } from "@/lib/schema/stylistSchema";

/**
 * Generate SVG deterministically using ELK.js layout engine with layout JSON.
 */
export async function renderSvgDeterministic(
  layoutJson: string,
  options?: { labelStrict?: boolean }
): Promise<string> {
  let layout: StylistLayout;
  try {
    layout = JSON.parse(layoutJson) as StylistLayout;
  } catch (e) {
    // Return empty string to trigger error UI
    return "";
  }

  // Sanity check: ensure layout has required fields
  if (!layout.canvas || !layout.nodes || !layout.theme) {
    return "";
  }

  // Use deterministic layered layout (no ELK.js to avoid web worker issues)
  // If nodes have positions, use them; otherwise compute layout
  const layouts = computeLayeredLayout(layout);

  // Compute bounds with margin
  const bounds = computeBounds(layouts, 40);
  
  // Safety check: ensure bounds are valid
  if (!bounds || typeof bounds.width !== "number" || typeof bounds.height !== "number" || !Number.isFinite(bounds.width) || !Number.isFinite(bounds.height)) {
    return "";
  }

  // Generate SVG with width="100%", height="100%", and computed viewBox
  const svgParts: string[] = [];
  svgParts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${bounds.width} ${bounds.height}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">`
  );
  // White background rect sized to viewBox
  svgParts.push(
    `<rect x="0" y="0" width="${bounds.width}" height="${bounds.height}" fill="white" pointer-events="none"/>`
  );

  // Render zone backgrounds if groups exist
  if (layout.groups && layout.groups.length > 0) {
    for (const group of layout.groups) {
      const nodeIds = Array.isArray(group.nodeIds) ? group.nodeIds : [];
      if (nodeIds.length === 0) continue;
      const groupNodes = layout.nodes.filter((n) => nodeIds.includes(n.id));
      if (groupNodes.length === 0) continue;

      let gMinX = Infinity;
      let gMinY = Infinity;
      let gMaxX = -Infinity;
      let gMaxY = -Infinity;

      for (const node of groupNodes) {
        const nodeLayout = layouts.get(node.id);
        if (!nodeLayout) continue;
        gMinX = Math.min(gMinX, nodeLayout.x);
        gMinY = Math.min(gMinY, nodeLayout.y);
        gMaxX = Math.max(gMaxX, nodeLayout.x + nodeLayout.width);
        gMaxY = Math.max(gMaxY, nodeLayout.y + nodeLayout.height);
      }

      if (gMinX !== Infinity) {
        const zoneTint = layout.theme.zoneTints?.[group.id] || "#f8f9fa";
        // Convert to viewBox coordinates (relative to bounds.minX/minY)
        const gx = gMinX - bounds.minX - 10;
        const gy = gMinY - bounds.minY - 10;
        const gw = gMaxX - gMinX + 20;
        const gh = gMaxY - gMinY + 20;
        // Ensure within bounds
        const clampedX = Math.max(0, gx);
        const clampedY = Math.max(0, gy);
        const clampedW = Math.min(gw, bounds.width - clampedX);
        const clampedH = Math.min(gh, bounds.height - clampedY);
        svgParts.push(
          `<rect x="${clampedX}" y="${clampedY}" width="${clampedW}" height="${clampedH}" fill="${zoneTint}" opacity="0.3" rx="4"/>`
        );
      }
    }
  }

  // Render edges first (so they appear behind nodes)
  for (const edge of layout.edges) {
    const fromLayout = layouts.get(edge.from);
    const toLayout = layouts.get(edge.to);
    if (!fromLayout || !toLayout) continue;

    // Convert to viewBox coordinates (relative to bounds.minX/minY)
    const fromX = fromLayout.x + fromLayout.width - bounds.minX;
    const fromY = fromLayout.y + fromLayout.height / 2 - bounds.minY;
    const toX = toLayout.x - bounds.minX;
    const toY = toLayout.y + toLayout.height / 2 - bounds.minY;

    // Clean elbow routing: simple horizontal-vertical path
    const midX = (fromX + toX) / 2;
    const path = `M ${fromX} ${fromY} L ${midX} ${fromY} L ${midX} ${toY} L ${toX} ${toY}`;

    // Arrowhead
    const angle = Math.atan2(toY - fromY, toX - fromX);
    const arrowSize = 8;
    const arrowX1 = toX - arrowSize * Math.cos(angle - Math.PI / 6);
    const arrowY1 = toY - arrowSize * Math.sin(angle - Math.PI / 6);
    const arrowX2 = toX - arrowSize * Math.cos(angle + Math.PI / 6);
    const arrowY2 = toY - arrowSize * Math.sin(angle + Math.PI / 6);

    const strokeStyle = edge.style === "dashed" ? "stroke-dasharray: 5,5;" : "";
    const edgeColor = layout.theme.palette.edgeColor;
    svgParts.push(
      `<path d="${path}" fill="none" stroke="${edgeColor}" stroke-width="2" style="${strokeStyle}"/>`
    );
    svgParts.push(
      `<polygon points="${toX},${toY} ${arrowX1},${arrowY1} ${arrowX2},${arrowY2}" fill="${edgeColor}"/>`
    );

    // Edge label if present
    if (edge.label) {
      const labelX = Math.max(0, Math.min(midX, bounds.width));
      const labelY = Math.max(0, Math.min(Math.min(fromY, toY) - 5, bounds.height));
      svgParts.push(
        `<text x="${labelX}" y="${labelY}" font-family="${layout.theme.fontFamily}" font-size="${layout.theme.fontSize - 1}" text-anchor="middle" fill="${layout.theme.palette.textColor}">${escapeXml(edge.label)}</text>`
      );
    }
  }

  // Render nodes with data-node-id for drag support
  for (const node of layout.nodes) {
    const nodeLayout = layouts.get(node.id);
    if (!nodeLayout) continue;

    // Convert to viewBox coordinates (relative to bounds.minX/minY)
    let x = nodeLayout.x - bounds.minX;
    let y = nodeLayout.y - bounds.minY;

    // Ensure node is within bounds
    const maxX = bounds.width - nodeLayout.width;
    const maxY = bounds.height - nodeLayout.height;
    x = Math.max(0, Math.min(x, maxX));
    y = Math.max(0, Math.min(y, maxY));

    const rx = layout.theme.radius;
    const fill = layout.theme.palette.nodeFill;
    const stroke = layout.theme.palette.nodeBorder;
    const strokeWidth = layout.theme.borderWidth;

    // Wrap node rect + text in a single draggable group
    svgParts.push(`<g data-node-id="${node.id}">`);
    
    // Rect element
    svgParts.push(
      `<rect x="${x}" y="${y}" width="${nodeLayout.width}" height="${nodeLayout.height}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/>`
    );

    // Text - ensure within bounds and handle overflow
    const textX = Math.max(0, Math.min(x + nodeLayout.width / 2, bounds.width));
    const textY = Math.max(0, Math.min(y + nodeLayout.height / 2, bounds.height));
    
    // Truncate label if too long (rough estimate: ~10 chars per 100px width)
    const maxLabelLength = Math.max(8, Math.floor((nodeLayout.width / 100) * 10));
    const labelStrict = options?.labelStrict ?? false;
    const displayLabel = labelStrict
      ? node.label
      : node.label.length > maxLabelLength
        ? node.label.slice(0, maxLabelLength - 3) + "..."
        : node.label;
    
    svgParts.push(
      `<text x="${textX}" y="${textY}" font-family="${layout.theme.fontFamily}" font-size="${layout.theme.fontSize}" text-anchor="middle" dominant-baseline="central" fill="${layout.theme.palette.textColor}">${escapeXml(displayLabel)}</text>`
    );
    
    // Close group
    svgParts.push("</g>");
  }

  svgParts.push("</svg>");
  const svgString = svgParts.join("\n");

  // Safety check: ensure svgString is valid
  if (!svgString || typeof svgString !== "string") {
    return "";
  }

  // Final sanity check: ensure SVG has required attributes
  if (!svgString || typeof svgString !== "string" || !svgString.includes('viewBox=') || !svgString.includes('width="100%"') || !svgString.includes('height="100%"')) {
    // Fix if missing - replace width/height with 100% and ensure viewBox
    const svgMatch = svgString.match(/<svg([^>]*)>/);
    if (!svgMatch) {
      // If no SVG tag found, return empty string to trigger error UI
      return "";
    }
    
    const fixedSvg = svgString.replace(
      /<svg([^>]*)>/,
      (match, attrs) => {
        if (!attrs || typeof attrs !== "string") {
          return match; // Return original if attrs is invalid
        }
        // Remove any existing width/height attributes
        let cleaned = attrs.replace(/\s+width="[^"]*"/g, '').replace(/\s+height="[^"]*"/g, '');
        // Ensure viewBox exists
        if (!cleaned.includes('viewBox=')) {
          cleaned += ` viewBox="0 0 ${bounds.width} ${bounds.height}"`;
        }
        return `<svg${cleaned} width="100%" height="100%">`;
      }
    );
    return fixedSvg || "";
  }

  return svgString;
}

interface NodeLayout {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  layer: number;
}

interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

/**
 * Compute bounds from node positions and expand by margin.
 * @param layouts Map of node layouts
 * @param margin Margin to add around bounds (default: 40)
 * @returns Bounds object with minX, minY, maxX, maxY, width, height
 */
function computeBounds(
  layouts: Map<string, NodeLayout>,
  margin: number = 40
): Bounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const nodeLayout of Array.from(layouts.values())) {
    minX = Math.min(minX, nodeLayout.x);
    minY = Math.min(minY, nodeLayout.y);
    maxX = Math.max(maxX, nodeLayout.x + nodeLayout.width);
    maxY = Math.max(maxY, nodeLayout.y + nodeLayout.height);
  }

  // If no nodes, return default bounds
  if (minX === Infinity) {
    return {
      minX: 0,
      minY: 0,
      maxX: 800,
      maxY: 600,
      width: 800,
      height: 600,
    };
  }

  // Expand by margin
  minX -= margin;
  minY -= margin;
  maxX += margin;
  maxY += margin;

  const width = maxX - minX;
  const height = maxY - minY;

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(width, 100), // Ensure minimum width
    height: Math.max(height, 100), // Ensure minimum height
  };
}

/**
 * Compute layered layout using topological sort.
 * If nodes have positions, use them; otherwise compute automatically.
 * Returns a map of node ID -> layout with computed positions.
 */
export function computeLayeredLayout(layout: StylistLayout): Map<string, NodeLayout> {
  const nodeMap = new Map(layout.nodes.map((n) => [n.id.toLowerCase(), n]));
  const layouts = new Map<string, NodeLayout>();

  // Check if any nodes have provided positions
  const hasProvidedPositions = layout.nodes.some(
    (n) => n.position || (n.x !== undefined && n.y !== undefined)
  );

  if (hasProvidedPositions) {
    // Use provided positions
    for (const node of layout.nodes) {
      const id = node.id.toLowerCase();
      let x: number, y: number;
      if (node.position) {
        x = node.position.x;
        y = node.position.y;
      } else if (node.x !== undefined && node.y !== undefined) {
        x = node.x;
        y = node.y;
      } else {
        // Fallback: compute position
        continue;
      }
      layouts.set(id, {
        id,
        x,
        y,
        width: node.width,
        height: node.height,
        layer: 0, // Not used when positions are provided
      });
    }
    // Fill in any missing positions with computed layout
    const computed = computeAutoLayout(layout);
    for (const [id, computedLayout] of Array.from(computed.entries())) {
      if (!layouts.has(id)) {
        layouts.set(id, computedLayout);
      }
    }
    return layouts;
  }

  // No provided positions, compute automatically
  return computeAutoLayout(layout);
}

/**
 * Compute automatic layout using topological sort.
 */
function computeAutoLayout(layout: StylistLayout): Map<string, NodeLayout> {
  const nodeMap = new Map(layout.nodes.map((n) => [n.id.toLowerCase(), n]));
  const layouts = new Map<string, NodeLayout>();

  // Build adjacency list
  const incoming = new Map<string, Set<string>>();
  const outgoing = new Map<string, Set<string>>();
  for (const node of layout.nodes) {
    const id = node.id.toLowerCase();
    incoming.set(id, new Set());
    outgoing.set(id, new Set());
  }

  for (const edge of layout.edges) {
    const from = edge.from.toLowerCase();
    const to = edge.to.toLowerCase();
    if (nodeMap.has(from) && nodeMap.has(to)) {
      outgoing.get(from)!.add(to);
      incoming.get(to)!.add(from);
    }
  }

  // Assign layers using topological sort (BFS from sources)
  const layers = new Map<string, number>();
  const queue: string[] = [];
  const inDegree = new Map<string, number>();

  for (const id of Array.from(nodeMap.keys())) {
    const deg = incoming.get(id)!.size;
    inDegree.set(id, deg);
    if (deg === 0) {
      queue.push(id);
      layers.set(id, 0);
    }
  }

  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentLayer = layers.get(current)!;

    for (const neighbor of Array.from(outgoing.get(current)!)) {
      const neighborLayer = Math.max(layers.get(neighbor) || -1, currentLayer + 1);
      layers.set(neighbor, neighborLayer);
      const deg = inDegree.get(neighbor)! - 1;
      inDegree.set(neighbor, deg);
      if (deg === 0) {
        queue.push(neighbor);
      }
    }
  }

  // Assign layer 0 to any unassigned nodes
  for (const id of Array.from(nodeMap.keys())) {
    if (!layers.has(id)) {
      layers.set(id, 0);
    }
  }

  // Group by layer and compute positions
  const layerGroups = new Map<number, string[]>();
  for (const [id, layer] of Array.from(layers.entries())) {
    if (!layerGroups.has(layer)) {
      layerGroups.set(layer, []);
    }
    layerGroups.get(layer)!.push(id);
  }

  const maxLayer = Math.max(...Array.from(layerGroups.keys()));
  const direction = layout.canvas.direction;
  const nodeGap = layout.canvas.nodeGap;
  const rankGap = layout.canvas.rankGap;

  for (const [layer, ids] of Array.from(layerGroups.entries())) {
    const isLR = direction === "LR";
    // Use rankGap for vertical spacing (between layers), nodeGap for horizontal (within layer)
    const y = layout.canvas.padding + layer * rankGap;
    const startX = layout.canvas.padding;

    ids.forEach((id, idx) => {
      const node = nodeMap.get(id)!;
      // Calculate x position with proper spacing
      let x = startX;
      if (idx > 0) {
        // Sum widths of previous nodes plus gaps
        for (let i = 0; i < idx; i++) {
          const prevNode = nodeMap.get(ids[i])!;
          x += prevNode.width + nodeGap;
        }
      }

      layouts.set(id, {
        id,
        x: isLR ? x : y,
        y: isLR ? y : x,
        width: node.width,
        height: node.height,
        layer,
      });
    });
  }

  return layouts;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
