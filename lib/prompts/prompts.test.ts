import { describe, it, expect } from "vitest";
import {
  PLANNER_SYSTEM,
  PLANNER_USER,
  CRITIC_SYSTEM,
  CRITIC_USER,
} from "./index";

describe("prompts", () => {
  describe("planner", () => {
    it("planner prompt includes EXACT quote", () => {
      expect(PLANNER_SYSTEM).toContain("EXACT quote");
      expect(PLANNER_USER).toContain("EXACT quote");
    });

    it("flows require justification_quote", () => {
      expect(PLANNER_USER).toContain("justification_quote");
      expect(PLANNER_USER).toContain("EXACT quote from method justifying");
    });

    it("placeholders are present", () => {
      expect(PLANNER_USER).toContain("{{METHOD_TEXT}}");
      expect(PLANNER_USER).toContain("{{CAPTION}}");
    });
  });

  describe("critic", () => {
    it("critic prompt includes Only ONE refinement pass allowed", () => {
      expect(CRITIC_SYSTEM).toContain("Only ONE refinement pass allowed");
    });

    it("critic user has required placeholders", () => {
      expect(CRITIC_USER).toContain("{{METHOD_TEXT}}");
      expect(CRITIC_USER).toContain("{{CAPTION}}");
      expect(CRITIC_USER).toContain("{{PLANNER_JSON}}");
      expect(CRITIC_USER).toContain("{{LAYOUT_JSON}}");
    });
  });
});
