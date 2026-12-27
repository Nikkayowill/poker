import { describe, expect, it } from "vitest";
import { HOMESTEAD_HOEABLE_ROWS, HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "./homestead-ground";
import { isWildMapTile } from "./hoeable";
import {
  herdKey,
  herdPlacementProblem,
  isHerdMapTile,
  isPlaced,
  unplacedHerd,
} from "./herd";

const none = { beds: new Set<string>(), fences: new Set<string>(), animals: new Set<string>() };

function findTile(wild: boolean): { tx: number; ty: number } {
  for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT; ty++) {
    for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH; tx++) {
      if (HOMESTEAD_HOEABLE_ROWS[ty]?.[tx] === "1" && isWildMapTile(tx, ty) === wild) return { tx, ty };
    }
  }
  throw new Error("map has no such tile");
}

describe("herd placement", () => {
  const yard = findTile(false);
  const wild = findTile(true);

  it("allows open yard grass and refuses the overgrown ring", () => {
    expect(isHerdMapTile(yard.tx, yard.ty)).toBe(true);
    expect(isHerdMapTile(wild.tx, wild.ty)).toBe(false);
    expect(herdPlacementProblem(wild.tx, wild.ty, none)).toBe("off_yard");
  });

  it("refuses squares off the map and non-integer squares", () => {
    expect(herdPlacementProblem(-1, 0, none)).toBe("off_yard");
    expect(herdPlacementProblem(HOMESTEAD_MAP_WIDTH, 0, none)).toBe("off_yard");
    expect(herdPlacementProblem(0, HOMESTEAD_MAP_HEIGHT, none)).toBe("off_yard");
    expect(herdPlacementProblem(yard.tx + 0.5, yard.ty, none)).toBe("off_yard");
  });

  it("refuses a bed, a fence and another animal, in that order", () => {
    const key = herdKey(yard.tx, yard.ty);
    expect(herdPlacementProblem(yard.tx, yard.ty, { ...none, beds: new Set([key]) })).toBe("bed");
    expect(herdPlacementProblem(yard.tx, yard.ty, { ...none, fences: new Set([key]) })).toBe("fence");
    expect(herdPlacementProblem(yard.tx, yard.ty, { ...none, animals: new Set([key]) })).toBe("occupied");
    expect(
      herdPlacementProblem(yard.tx, yard.ty, { beds: new Set([key]), fences: new Set([key]), animals: new Set([key]) }),
    ).toBe("bed");
    expect(herdPlacementProblem(yard.tx, yard.ty, none)).toBeNull();
  });

  it("treats a missing position as not placed, so animals bought before placement load as to-place", () => {
    const old = { id: "a", stock: "pig" as const };
    const placed = { id: "b", stock: "cattle" as const, mapTx: yard.tx, mapTy: yard.ty };
    const hen = { id: "c", stock: "hen" as const };
    expect(isPlaced(old)).toBe(false);
    expect(isPlaced(placed)).toBe(true);
    expect(isPlaced(hen)).toBe(false);
    expect(unplacedHerd([placed, old, hen]).map((unit) => unit.id)).toEqual(["a"]);
  });
});
