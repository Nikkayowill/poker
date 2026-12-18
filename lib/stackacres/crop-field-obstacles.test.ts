import { describe, expect, it } from "vitest";
import { cropFieldObstacleOnMapTile, cropFieldObstaclePlacements, kitchenGardenWeedPlacements } from "./crop-field-obstacles";
import { isHoeableMapTile, isHoeableSoilTile, isWildMapTile, mapToSoilTile } from "./hoeable";
import { LAND_OBSTACLES } from "./land-clearing";
import { landArt } from "@/lib/stackacres-td/land-obstacles";

describe("the Crop Fields' overgrowth", () => {
  const placements = cropFieldObstaclePlacements();

  it("seats every obstacle on the list", () => {
    const all = [...placements, ...kitchenGardenWeedPlacements];
    expect(all.map((p) => p.id).sort()).toEqual(LAND_OBSTACLES.cropfields.map((o) => o.id).sort());
  });

  it("stands only on hoeable grass out in the wild land", () => {
    for (const p of placements) {
      expect(isHoeableMapTile(p.tx, p.ty)).toBe(true);
      expect(isWildMapTile(p.tx, p.ty)).toBe(true);
    }
  });

  it("puts no two on one square, and finds each by its square", () => {
    expect(new Set(placements.map((p) => `${p.tx},${p.ty}`)).size).toBe(placements.length);
    for (const p of placements) expect(cropFieldObstacleOnMapTile(p.tx, p.ty)?.id).toBe(p.id);
  });

  it("mixes clearable tall grass, rocks, branches and flowers into the Wild Land", () => {
    const textures = placements.flatMap(({ kind, id }) => kind === "tree" ? [] : [landArt(kind, id).texture]);
    expect(textures).toEqual(expect.arrayContaining(["land-grass", "land-branch", "land-wildflowers"]));
    expect(textures.some((texture) => texture.startsWith("land-boulder-"))).toBe(true);
  });

  it("places the garden weeds on plantable soil outside the Wild Land", () => {
    for (const weed of kitchenGardenWeedPlacements) {
      const { tx, ty } = mapToSoilTile(weed.tx, weed.ty);
      expect(isHoeableSoilTile(tx, ty)).toBe(true);
      expect(isWildMapTile(weed.tx, weed.ty)).toBe(false);
      expect(cropFieldObstacleOnMapTile(weed.tx, weed.ty)).toBe(weed);
    }
  });

  it("deals the same field every time", () => {
    expect(cropFieldObstaclePlacements()).toBe(placements);
  });
});
