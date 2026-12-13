import { describe, expect, it } from "vitest";

import { EMPIRE_MAP } from "./empire-buildings";
import {
  FAR_FIELD_HEIGHT,
  FAR_FIELD_MAP_X,
  FAR_FIELD_WIDTH,
  isFarFieldHoeable,
  isFarFieldPlaneTile,
} from "./far-field-ground";
import {
  farFieldBedKeys,
  isHoeableMapTile,
  isHoeableSoilTile,
  isHomesteadHoeableMapTile,
  mapToSoilTile,
  soilTileArea,
  soilToMapTile,
} from "./hoeable";

/** Some open Far Field tile: inside the treeline, off the bridge and clear of anything standing. */
function openTile(): { fx: number; fy: number } {
  for (let fy = 1; fy < FAR_FIELD_HEIGHT - 1; fy++) {
    for (let fx = 1; fx < FAR_FIELD_WIDTH - 1; fx++) if (isFarFieldHoeable(fx, fy)) return { fx, fy };
  }
  throw new Error("no open tile");
}

describe("Far Field ground", () => {
  it("has open grass inside the treeline", () => {
    const { fx, fy } = openTile();
    expect(isFarFieldHoeable(fx, fy)).toBe(true);
  });

  it("never lets a bed on the treeline, the map's own walls, or the way in from the bridge", () => {
    expect(isFarFieldHoeable(0, 10)).toBe(false);
    expect(isFarFieldHoeable(FAR_FIELD_WIDTH - 1, 10)).toBe(false);
    expect(isFarFieldHoeable(10, 0)).toBe(false);
    expect(isFarFieldHoeable(-1, 5)).toBe(false);
    expect(isFarFieldHoeable(FAR_FIELD_WIDTH, 5)).toBe(false);
    for (const key of EMPIRE_MAP.blocked) {
      const [fx, fy] = key.split(",").map(Number);
      expect(isFarFieldHoeable(fx, fy)).toBe(false);
    }
    for (const key of EMPIRE_MAP.keepClear) {
      const [fx, fy] = key.split(",").map(Number);
      expect(isFarFieldHoeable(fx, fy)).toBe(false);
    }
  });

  it("is a stretch of the shared plane well clear of the Homestead", () => {
    const { fx, fy } = openTile();
    expect(isFarFieldPlaneTile(FAR_FIELD_MAP_X + fx, fy)).toBe(true);
    expect(isFarFieldPlaneTile(FAR_FIELD_MAP_X - 1, fy)).toBe(false);
    expect(isHoeableMapTile(FAR_FIELD_MAP_X + fx, fy)).toBe(true);
    // Fences, animals and the greenhouse stay Homestead things.
    expect(isHomesteadHoeableMapTile(FAR_FIELD_MAP_X + fx, fy)).toBe(false);
  });

  it("names a bed on the Far Field by its own soil tile, and back", () => {
    const { fx, fy } = openTile();
    const soil = mapToSoilTile(FAR_FIELD_MAP_X + fx, fy);
    expect(soilTileArea(soil.tx, soil.ty)).toBe("empire");
    expect(isHoeableSoilTile(soil.tx, soil.ty)).toBe(true);
    expect(soilToMapTile(soil.tx, soil.ty)).toEqual({ mx: FAR_FIELD_MAP_X + fx, my: fy });
  });

  it("keeps Homestead beds on the Homestead", () => {
    const soil = mapToSoilTile(10, 10);
    expect(soilTileArea(soil.tx, soil.ty)).toBe("homestead");
  });

  it("reads which Far Field tiles carry beds", () => {
    const { fx, fy } = openTile();
    const far = mapToSoilTile(FAR_FIELD_MAP_X + fx, fy);
    const home = mapToSoilTile(10, 10);
    expect(farFieldBedKeys([far, home])).toEqual(new Set([`${fx},${fy}`]));
  });
});
