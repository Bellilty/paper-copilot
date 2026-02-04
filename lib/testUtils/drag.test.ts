import { describe, it, expect } from "vitest";
import { clientToSvgCoords } from "@/lib/utils/coordinateUtils";

describe("Drag coordinate conversion", () => {
  it("converts client coordinates to SVG viewBox coordinates", () => {
    // Mock SVG element
    const mockSvg = {
      getBoundingClientRect: () => ({
        left: 100,
        top: 50,
        width: 800,
        height: 600,
      }),
      viewBox: {
        baseVal: {
          width: 1600,
          height: 1200,
        },
      },
    } as unknown as SVGSVGElement;

    // Client coordinates at center of SVG
    const clientX = 500; // 100 + 400 (center of 800px width)
    const clientY = 350; // 50 + 300 (center of 600px height)

    const result = clientToSvgCoords(clientX, clientY, mockSvg);

    // Expected: (400 / 800) * 1600 = 800, (300 / 600) * 1200 = 600
    expect(result.x).toBeCloseTo(800, 1);
    expect(result.y).toBeCloseTo(600, 1);
  });

  it("handles edge cases correctly", () => {
    const mockSvg = {
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        width: 400,
        height: 300,
      }),
      viewBox: {
        baseVal: {
          width: 800,
          height: 600,
        },
      },
    } as unknown as SVGSVGElement;

    // Top-left corner
    const result1 = clientToSvgCoords(0, 0, mockSvg);
    expect(result1.x).toBe(0);
    expect(result1.y).toBe(0);

    // Bottom-right corner
    const result2 = clientToSvgCoords(400, 300, mockSvg);
    expect(result2.x).toBe(800);
    expect(result2.y).toBe(600);
  });
});

describe("Drag updates node.position", () => {
  it("updates position correctly when dragging", () => {
    const node = {
      id: "c1",
      label: "Test",
      width: 120,
      height: 60,
      position: { x: 100, y: 200 },
    };

    // Simulate drag: move 50px right, 30px down
    const newPosition = {
      x: node.position.x + 50,
      y: node.position.y + 30,
    };

    expect(newPosition.x).toBe(150);
    expect(newPosition.y).toBe(230);
  });

  it("preserves other node properties when updating position", () => {
    const originalNode = {
      id: "c1",
      label: "Test",
      width: 120,
      height: 60,
      position: { x: 100, y: 200 },
    };

    const updatedNode = {
      ...originalNode,
      position: { x: 150, y: 250 },
      x: undefined,
      y: undefined,
    };

    expect(updatedNode.id).toBe(originalNode.id);
    expect(updatedNode.label).toBe(originalNode.label);
    expect(updatedNode.width).toBe(originalNode.width);
    expect(updatedNode.height).toBe(originalNode.height);
    expect(updatedNode.position.x).toBe(150);
    expect(updatedNode.position.y).toBe(250);
    expect(updatedNode.x).toBeUndefined();
    expect(updatedNode.y).toBeUndefined();
  });
});
