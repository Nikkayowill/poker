import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SPRITES } from "./hunt-sprites";
import { goingFrame, newHeading, turned, type QuarryView } from "./quarry-view";

const walk = (steps: [number, number][], from: QuarryView = "side") => {
  const heading = { ...newHeading(), view: from };
  return steps.map(([dx, dy]) => turned(heading, dx, dy, 16)).at(-1);
};

describe("which way a woods animal is drawn", () => {
  it("shows its face coming down the map and its tail going up", () => {
    expect(walk([[0, 1]])).toBe("toward");
    expect(walk([[0.1, -1]])).toBe("away");
    expect(walk([[-1, 0.2]])).toBe("side");
  });

  it("holds the last view standing still or going at a slant", () => {
    expect(walk([[0, 0]], "away")).toBe("away");
    expect(walk([[1, 1]], "toward")).toBe("toward");
    expect(walk([[1, 1]])).toBe("side");
  });

  it("does not walk backwards when a slant reverses", () => {
    expect(walk([[1, -1]], "toward")).toBe("side");
  });

  it("does not flicker on one sideways step", () => {
    expect(walk([...Array<[number, number]>(20).fill([0, 1]), [1, 0]])).toBe("toward");
  });

  it("has a map frame for every kind, going either way", () => {
    const atlas = JSON.parse(readFileSync("public/stackacres-td/hunting/quarry-map.json", "utf8")) as { frames: Record<string, unknown> };
    for (const kind of Object.keys(SPRITES)) {
      for (const view of ["toward", "away"] as const) {
        for (let covered = 0; covered < 48; covered += 5) {
          for (const running of [false, true]) expect(atlas.frames).toHaveProperty([`${kind}/${goingFrame(view, running, covered)}`]);
        }
      }
    }
  });
});
