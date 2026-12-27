import { describe, expect, it } from "vitest";
import { ARCADE_GAMES } from "@/lib/arcade/games";
import { FIRST_RUN_STEPS, nextFirstRunStep, shouldShowFirstRun } from "./first-run";

describe("first-run steps", () => {
  it("only links to arcade routes the catalogue says exist", () => {
    const liveHrefs = new Set(
      ARCADE_GAMES.filter((game) => game.status === "live").map((game) => game.href),
    );
    for (const step of FIRST_RUN_STEPS) {
      if (step.action.kind !== "link") continue;
      expect(liveHrefs.has(step.action.href)).toBe(true);
    }
  });
});

describe("shouldShowFirstRun", () => {
  it("does not show onboarding to a registered account", () => {
    expect(shouldShowFirstRun(null, true)).toBe(false);
  });
});

describe("nextFirstRunStep", () => {
  it("walks forward and then finishes", () => {
    expect(nextFirstRunStep(0, 3)).toBe(1);
    expect(nextFirstRunStep(1, 3)).toBe(2);
    expect(nextFirstRunStep(2, 3)).toBeNull();
  });

  it("clamps an index that has fallen off the array", () => {
    expect(nextFirstRunStep(-1, 3)).toBe(0);
    expect(nextFirstRunStep(1.5, 3)).toBe(0);
    expect(nextFirstRunStep(9, 3)).toBeNull();
  });
});
