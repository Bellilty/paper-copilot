import type { StylistLayout } from "@/lib/schema/stylistSchema";

const POSITION_TOLERANCE = 5; // pixels

export interface LockedLayoutVerificationResult {
  valid: boolean;
  mismatchedPositions: Array<{
    nodeId: string;
    expected: { x: number; y: number };
    actual: { x: number; y: number };
  }>;
  missingNodes: string[];
  extraNodes: string[];
  reason?: string;
}

/**
 * Verify that a layout preserves positions from a locked layout.
 */
export function verifyLockedLayout(
  newLayoutJson: string,
  lockedLayoutJson: string
): LockedLayoutVerificationResult {
  let newLayout: StylistLayout;
  let lockedLayout: StylistLayout;

  try {
    newLayout = JSON.parse(newLayoutJson) as StylistLayout;
  } catch (e) {
    return {
      valid: false,
      mismatchedPositions: [],
      missingNodes: [],
      extraNodes: [],
      reason: `New layout invalid JSON: ${e instanceof Error ? e.message : String(e)}`,
    };
  }

  try {
    lockedLayout = JSON.parse(lockedLayoutJson) as StylistLayout;
  } catch (e) {
    return {
      valid: false,
      mismatchedPositions: [],
      missingNodes: [],
      extraNodes: [],
      reason: `Locked layout invalid JSON: ${e instanceof Error ? e.message : String(e)}`,
    };
  }

  // Build maps for quick lookup
  const lockedNodeMap = new Map(
    lockedLayout.nodes.map((n) => [
      n.id.toLowerCase(),
      {
        id: n.id,
        position: n.position || (n.x !== undefined && n.y !== undefined ? { x: n.x, y: n.y } : null),
      },
    ])
  );

  const newNodeMap = new Map(
    newLayout.nodes.map((n) => [
      n.id.toLowerCase(),
      {
        id: n.id,
        position: n.position || (n.x !== undefined && n.y !== undefined ? { x: n.x, y: n.y } : null),
      },
    ])
  );

  // Check for missing nodes
  const missingNodes: string[] = [];
  for (const [id] of Array.from(lockedNodeMap.entries())) {
    if (!newNodeMap.has(id)) {
      missingNodes.push(id);
    }
  }

  // Check for extra nodes (allowed, but warn)
  const extraNodes: string[] = [];
  for (const [id] of Array.from(newNodeMap.entries())) {
    if (!lockedNodeMap.has(id)) {
      extraNodes.push(id);
    }
  }

  // Check position matches
  const mismatchedPositions: Array<{
    nodeId: string;
    expected: { x: number; y: number };
    actual: { x: number; y: number };
  }> = [];

  for (const [id, lockedNode] of Array.from(lockedNodeMap.entries())) {
    const newNode = newNodeMap.get(id);
    if (!newNode) continue;

    const lockedPos = lockedNode.position;
    const newPos = newNode.position;

    if (!lockedPos) {
      // No position in locked layout, skip check
      continue;
    }

    if (!newPos) {
      mismatchedPositions.push({
        nodeId: lockedNode.id,
        expected: lockedPos,
        actual: { x: 0, y: 0 }, // Missing position
      });
      continue;
    }

    const dx = Math.abs(lockedPos.x - newPos.x);
    const dy = Math.abs(lockedPos.y - newPos.y);

    if (dx > POSITION_TOLERANCE || dy > POSITION_TOLERANCE) {
      mismatchedPositions.push({
        nodeId: lockedNode.id,
        expected: lockedPos,
        actual: newPos,
      });
    }
  }

  if (missingNodes.length > 0 || mismatchedPositions.length > 0) {
    return {
      valid: false,
      mismatchedPositions,
      missingNodes,
      extraNodes,
      reason: `Position mismatch: ${mismatchedPositions.length} nodes moved, ${missingNodes.length} nodes missing`,
    };
  }

  return {
    valid: true,
    mismatchedPositions: [],
    missingNodes: [],
    extraNodes,
  };
}
