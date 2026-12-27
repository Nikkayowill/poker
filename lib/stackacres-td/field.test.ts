import { describe, expect, it } from "vitest";
import { FAR_FIELD_HEIGHT, FAR_FIELD_MAP_X, FAR_FIELD_WIDTH, isFarFieldHoeable } from "@/lib/stackacres/far-field-ground";
import { mapToSoilTile, soilToMapTile } from "@/lib/stackacres/hoeable";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "@/lib/stackacres/homestead-ground";
import { SOIL_TILE } from "@/lib/stackacres/soil";
import {
  mapToSoilWorld,
  soilTileOnArea,
  soilTileToMap,
  soilWorldToMap,
} from "./field";

describe("one soil grid for the whole Homestead", () => {
  it("round-trips every square on the map", () => {
    for (let my = 0; my < HOMESTEAD_MAP_HEIGHT; my++) {
      for (let mx = 0; mx < HOMESTEAD_MAP_WIDTH; mx++) {
        const { tx, ty } = mapToSoilTile(mx, my);
        expect(soilToMapTile(tx, ty)).toEqual({ mx, my });
        expect(soilTileToMap(tx, ty)).toEqual({ x: mx * SOIL_TILE, y: my * SOIL_TILE });
      }
    }
  });
});

describe("beds on the Far Field", () => {
  const open = (() => {
    for (let fy = 1; fy < FAR_FIELD_HEIGHT - 1; fy++) {
      for (let fx = 1; fx < FAR_FIELD_WIDTH - 1; fx++) if (isFarFieldHoeable(fx, fy)) return { fx, fy };
    }
    throw new Error("no open tile");
  })();

  it("draws a Far Field bed at its own tile of the Far Field's map", () => {
    const { tx, ty } = mapToSoilTile(FAR_FIELD_MAP_X + open.fx, open.fy);
    expect(soilTileToMap(tx, ty, "empire")).toEqual({ x: open.fx * SOIL_TILE, y: open.fy * SOIL_TILE });
    expect(soilTileOnArea(tx, ty, "empire")).toBe(true);
    expect(soilTileOnArea(tx, ty, "homestead")).toBe(false);
    expect(soilTileOnArea(tx, ty, "city")).toBe(false);
  });

  it("maps a point of the Far Field to a soil point and back", () => {
    const map = { x: open.fx * SOIL_TILE + 5, y: open.fy * SOIL_TILE + 9 };
    expect(soilWorldToMap(mapToSoilWorld(map, "empire"), "empire")).toEqual(map);
  });
});
