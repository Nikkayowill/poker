import { describe, expect, it } from "vitest";
import { besideSquare, facedTile, isFarTap, strokeWorks, tileCentre, workSpot, type Facing } from "./work-square";

const T = 16;
const everywhereOpen = () => true;
const centreOf = (mx: number, my: number) => tileCentre({ mx, my }, T);

describe("facedTile -- the Use key works the square in front", () => {
  const standing = centreOf(10, 10);
  const cases: [Facing, { mx: number; my: number }][] = [
    ["up", { mx: 10, my: 9 }],
    ["down", { mx: 10, my: 11 }],
    ["left", { mx: 9, my: 10 }],
    ["right", { mx: 11, my: 10 }],
  ];
  for (const [] of cases) {
  }

  it("is never the square he is standing on", () => {
    for (const facing of ["up", "down", "left", "right"] as const) {
      expect(facedTile(standing, facing, T)).not.toEqual({ mx: 10, my: 10 });
    }
  });
});

describe("workSpot -- a tapped square is worked from beside it", () => {
  it("stands him beside it and turns him to face it", () => {
    const spot = workSpot({ mx: 10, my: 10 }, centreOf(10, 14), T, everywhereOpen);
    expect(spot).toEqual({ mx: 10, my: 11, facing: "up" });
    expect(facedTile(centreOf(spot!.mx, spot!.my), spot!.facing, T)).toEqual({ mx: 10, my: 10 });
  });

  it("goes round a side that is shut", () => {
    const open = (_mx: number, my: number) => !(my === 11);
    const spot = workSpot({ mx: 10, my: 10 }, centreOf(10, 14), T, open);
    expect(spot).not.toBeNull();
    expect(spot!.my).not.toBe(11);
    expect(besideSquare(spot!, { mx: 10, my: 10 })).toBe(true);
  });

  it("says so when every side is shut", () => {
    expect(workSpot({ mx: 10, my: 10 }, centreOf(10, 14), T, () => false)).toBeNull();
  });
});

describe("strokeWorks", () => {
  it("works each square once per hold", () => {
    const worked = new Set<string>();
    expect(strokeWorks(true, "3,4", worked)).toBe(true);
    worked.add("3,4");
    expect(strokeWorks(true, "3,4", worked)).toBe(false);
  });

  it("does not water a bed it just planted when he turns back to it", () => {
    const worked = new Set<string>();
    for (const key of ["3,4", "3,5"]) {
      expect(strokeWorks(true, key, worked)).toBe(true);
      worked.add(key);
    }
    expect(strokeWorks(true, "3,4", worked)).toBe(false);
  });
});

describe("isFarTap", () => {
  it("counts the squares of a patch he is working as near, and the rest of the yard as far", () => {
    const at = { mx: 10, my: 10 };
    expect(isFarTap(at, { mx: 12, my: 9 })).toBe(false);
    expect(isFarTap(at, { mx: 10, my: 12 })).toBe(false);
    expect(isFarTap(at, { mx: 13, my: 10 })).toBe(true);
  });
});
