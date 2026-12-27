import { describe, expect, it } from "vitest";

import {
  FAR_FIELD_HEIGHT,
  FAR_FIELD_MAP_X,
  FAR_FIELD_WIDTH,
  isFarFieldHoeable,
} from "./far-field-ground";
import {
  isHoeableSoilTile,
  mapToSoilTile,
  soilTileArea,
  soilToMapTile,
} from "./hoeable";

function openTile(): { fx: number; fy: number } {
  for (let fy = 1; fy < FAR_FIELD_HEIGHT - 1; fy++) {
    for (let fx = 1; fx < FAR_FIELD_WIDTH - 1; fx++) if (isFarFieldHoeable(fx, fy)) return { fx, fy };
  }
  throw new Error("no open tile");
}

describe("Far Field ground", () => {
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
});
