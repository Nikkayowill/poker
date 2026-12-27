import { describe, expect, it } from "vitest";

import { cropSpot, CROP_FIELD_BEDS, STACKACRES_TILE } from "./world";
import {
  SOIL_TILE,
  createSoilMap,
  hasSoilTile,
  orderedSoilTiles,
  plantSoilTile,
  soilNeighborMask,
  soilSlotOnTile,
  soilSlotSpot,
  soilTileAt,
  soilTileKey,
  soilTileRect,
  soilTileTier,
  nextFreeSoilSlot,
  soilSlotTile,
  soilTileGroup,
  soilTilesEqual,
  moveSoilTileGroup,
  planSoilGroupRelocation,
  type SoilMap,
  type SoilTile,
} from "./soil";

const MEADOW = CROP_FIELD_BEDS;

const FIXTURE_BED_COUNT = 24;
function fixtureMap(count = FIXTURE_BED_COUNT): SoilMap {
  const origin = soilTileAt(MEADOW.x, MEADOW.y);
  const tiles: SoilTile[] = Array.from({ length: count }, (_, i) => ({
    tx: origin.tx + i,
    ty: origin.ty,
    order: i,
    origin: "purchased" as const,
  }));
  return createSoilMap(tiles);
}

/**
 * `SOIL_TILE` is written as a literal in ./soil.ts because that module cannot value-import ./world.ts without a
 * runtime cycle (see its header).
 */
describe("restated constants stay tied to their sources", () => {
  it("a soil tile is one art unit", () => {
    expect(SOIL_TILE).toBe(STACKACRES_TILE);
  });
});

describe("the coordinate map tracks what was placed", () => {
  it("snaps a world point to its tile, flooring through negative space", () => {
    expect(soilTileAt(0, 0)).toEqual({ tx: 0, ty: 0 });
    expect(soilTileAt(SOIL_TILE - 1, SOIL_TILE - 1)).toEqual({ tx: 0, ty: 0 });
    expect(soilTileAt(SOIL_TILE, SOIL_TILE)).toEqual({ tx: 1, ty: 1 });
    expect(soilTileAt(-1, -1)).toEqual({ tx: -1, ty: -1 });
    expect(soilTileAt(-SOIL_TILE, -SOIL_TILE)).toEqual({ tx: -1, ty: -1 });
  });
});

describe("soilNeighborMask", () => {
  const tile = (tx: number, ty: number, order = 0): SoilTile => ({
    tx,
    ty,
    order,
    origin: "purchased",
  });

  it("uses Stardew's cardinal bit order", () => {
    const soil = createSoilMap([
      tile(0, 0),
      tile(0, -1, 1),
      tile(1, 0, 2),
      tile(0, 1, 3),
      tile(-1, 0, 4),
    ]);

    expect(soilNeighborMask(soil, 0, 0)).toBe(15);
  });

  it("ignores diagonal beds", () => {
    const soil = createSoilMap([tile(0, 0), tile(1, 1, 1)]);

    expect(soilNeighborMask(soil, 0, 0)).toBe(0);
  });
});

describe("the slot lattice -- one plant per bed", () => {

  it("fills beds in placement order, one plant each", () => {
    const soil = fixtureMap();
    const tiles = orderedSoilTiles(soil);
    for (let slot = 0; slot < tiles.length; slot += 1) {
      const p = soilSlotSpot(soil, slot);
      expect(p).not.toBeNull();
      expect(soilTileAt(p!.x, p!.y)).toEqual({ tx: tiles[slot].tx, ty: tiles[slot].ty });
    }
  });
});

describe("plantSoilTile", () => {
  it("hands out orders in placement sequence across multiple beds", () => {
    const soil = createSoilMap();
    plantSoilTile(soil, { tx: 0, ty: 0 }, "dirt");
    plantSoilTile(soil, { tx: 1, ty: 0 }, "dirt");
    expect(soilSlotTile(soil, 0)).toMatchObject({ tx: 0, ty: 0, order: 0 });
    expect(soilSlotTile(soil, 1)).toMatchObject({ tx: 1, ty: 0, order: 1 });
  });
});

describe("cropSpot", () => {
  const soil = fixtureMap();

  it("scatters, never guesses a tile, when a placement names no fixed slot", () => {
    const at = cropSpot("farmstead", "unit-a", { soil, slot: null });
    expect(at).toEqual(cropSpot("farmstead", "unit-a"));
  });

  it("gives two crops with different slots different tiles", () => {
    const a = cropSpot("farmstead", "unit-a", { soil, slot: 0 });
    const b = cropSpot("farmstead", "unit-b", { soil, slot: 1 });
    expect(a).not.toEqual(b);
  });
});

describe("soilTilesEqual", () => {
  const a: SoilTile = { tx: 0, ty: 0, order: 0, origin: "purchased" };
  const b: SoilTile = { tx: 1, ty: 2, order: 1, origin: "purchased" };

  it("is true for the same tiles in a different order", () => {
    expect(soilTilesEqual([a, b], [b, a])).toBe(true);
  });

  it("is false when a tile's order differs", () => {
    const reordered: SoilTile = { ...b, order: 5 };
    expect(soilTilesEqual([a, b], [a, reordered])).toBe(false);
  });

  it("reads a missing tier as the plain bed", () => {
    expect(soilTileTier({ tier: undefined })).toBe("dirt");
    expect(soilTileTier({ tier: "hydro" as never })).toBe("dirt");
  });

  it("ignores a taken slot that names no bed", () => {
    const soil = createSoilMap([
      { tx: 0, ty: 0, order: 0, origin: "purchased" },
      { tx: 1, ty: 0, order: 1, origin: "purchased" },
    ]);
    expect(nextFreeSoilSlot(soil, [0, 99])).toBe(1);
  });

  it("puts a fixed slot on the bed whose order it is", () => {
    const soil = createSoilMap([
      { tx: 0, ty: 0, order: 0, origin: "purchased" },
      { tx: 1, ty: 0, order: 1, origin: "purchased" },
    ]);
    expect(soilSlotTile(soil, 0)).toMatchObject({ tx: 0, ty: 0 });
    expect(soilSlotTile(soil, 1)).toMatchObject({ tx: 1, ty: 0 });

    // Regression: wrapping onto another bed's square made removing one bed shuffle the rest.
    expect(soilSlotSpot(soil, 2)).toBeNull();
    expect(soilSlotSpot(createSoilMap([]), 0)).toBeNull();
  });

  it("says whether a slot's crop is standing on a specific tile", () => {
    const soil = createSoilMap([
      { tx: 0, ty: 0, order: 0, origin: "purchased" },
      { tx: 1, ty: 0, order: 1, origin: "purchased" },
    ]);
    expect(soilSlotOnTile(soil, 0, 0, 0)).toBe(true);
    expect(soilSlotOnTile(soil, 0, 1, 0)).toBe(false);
    expect(soilSlotOnTile(soil, 1, 1, 0)).toBe(true);
    expect(soilSlotOnTile(createSoilMap(), 0, 0, 0)).toBe(false);
  });
});

describe("the Crop Fields can actually hold bought beds", () => {
  it("has a cell to buy for every tile of the field, with none hanging over the fence", () => {
    const placeable: string[] = [];
    const acrossX = MEADOW.width / SOIL_TILE;
    const acrossY = MEADOW.height / SOIL_TILE;
    const origin = soilTileAt(MEADOW.x, MEADOW.y);
    for (let dx = 0; dx < acrossX; dx += 1) {
      for (let dy = 0; dy < acrossY; dy += 1) {
        const r = soilTileRect(origin.tx + dx, origin.ty + dy);
        const fits =
          r.x >= MEADOW.x &&
          r.y >= MEADOW.y &&
          r.x + r.width <= MEADOW.x + MEADOW.width &&
          r.y + r.height <= MEADOW.y + MEADOW.height;
        if (fits) placeable.push(soilTileKey(origin.tx + dx, origin.ty + dy));
      }
    }
    expect(placeable).toHaveLength(acrossX * acrossY);
  });
});

describe("hold-tap relocation: soilTileGroup", () => {
  it("picks up every tile reachable by a chain of 4-neighbour beds", () => {
    const soil = createSoilMap([
      { tx: 0, ty: 0, order: 0, origin: "purchased" },
      { tx: 1, ty: 0, order: 1, origin: "purchased" },
      { tx: 1, ty: 1, order: 2, origin: "purchased" },
      { tx: 3, ty: 0, order: 3, origin: "purchased" },
    ]);
    const group = soilTileGroup(soil, 0, 0);
    expect(new Set(group.map((t) => `${t.tx},${t.ty}`))).toEqual(
      new Set(["0,0", "1,0", "1,1"]),
    );
  });

  it("does not cross a diagonal gap -- only 4-neighbours connect", () => {
    const soil = createSoilMap([
      { tx: 0, ty: 0, order: 0, origin: "purchased" },
      { tx: 1, ty: 1, order: 1, origin: "purchased" },
    ]);
    expect(soilTileGroup(soil, 0, 0)).toEqual([{ tx: 0, ty: 0 }]);
  });
});

describe("hold-tap relocation: planSoilGroupRelocation / moveSoilTileGroup", () => {
  const alwaysInBounds = () => true;

  it("refuses a seed coordinate with no bed", () => {
    const soil = createSoilMap([{ tx: 0, ty: 0, order: 0, origin: "purchased" }]);
    expect(planSoilGroupRelocation(soil, 5, 5, 6, 5, alwaysInBounds)).toEqual({ kind: "empty" });
  });

  it("refuses a destination equal to the current spot", () => {
    const soil = createSoilMap([{ tx: 0, ty: 0, order: 0, origin: "purchased" }]);
    expect(planSoilGroupRelocation(soil, 0, 0, 0, 0, alwaysInBounds)).toEqual({ kind: "no-op" });
  });

  it("refuses a destination outside the injected bounds", () => {
    const soil = createSoilMap([{ tx: 0, ty: 0, order: 0, origin: "purchased" }]);
    const plan = planSoilGroupRelocation(soil, 0, 0, 1, 0, () => false);
    expect(plan.kind).toBe("out-of-bounds");
  });

  it("refuses a destination already held by a bed outside the moving group", () => {
    const soil = createSoilMap([
      { tx: 0, ty: 0, order: 0, origin: "purchased" },
      { tx: 5, ty: 0, order: 1, origin: "purchased" },
    ]);
    const plan = planSoilGroupRelocation(soil, 0, 0, 5, 0, alwaysInBounds);
    expect(plan).toEqual({ kind: "blocked", at: { tx: 5, ty: 0 } });
  });

  it("slides a whole contiguous group by the same offset", () => {
    const soil = createSoilMap([
      { tx: 0, ty: 0, order: 0, origin: "purchased" },
      { tx: 1, ty: 0, order: 1, origin: "purchased" },
    ]);
    const plan = planSoilGroupRelocation(soil, 0, 0, 0, 5, alwaysInBounds);
    expect(plan.kind).toBe("ok");
    expect(plan.kind === "ok" && moveSoilTileGroup(soil, plan.moves)).toBe(true);
    expect(hasSoilTile(soil, 0, 0)).toBe(false);
    expect(hasSoilTile(soil, 1, 0)).toBe(false);
    expect(soilTileGroup(soil, 0, 5).map((t) => `${t.tx},${t.ty}`).sort()).toEqual(["0,5", "1,5"]);
  });

  it("lets a group slide into ground it is itself vacating, with no transient collision", () => {
    const soil = createSoilMap([
      { tx: 0, ty: 0, order: 0, origin: "purchased" },
      { tx: 1, ty: 0, order: 1, origin: "purchased" },
    ]);
    const plan = planSoilGroupRelocation(soil, 0, 0, 1, 0, alwaysInBounds);
    expect(plan.kind).toBe("ok");
    expect(plan.kind === "ok" && moveSoilTileGroup(soil, plan.moves)).toBe(true);
    expect(hasSoilTile(soil, 0, 0)).toBe(false);
    expect(soilTileGroup(soil, 1, 0).map((t) => `${t.tx},${t.ty}`).sort()).toEqual(["1,0", "2,0"]);
  });

  it("moveSoilTileGroup refuses and changes nothing when a from-tile is stale", () => {
    const soil = createSoilMap([{ tx: 0, ty: 0, order: 0, origin: "purchased" }]);
    const ok = moveSoilTileGroup(soil, [
      { from: { tx: 9, ty: 9 }, to: { tx: 1, ty: 1 } },
    ]);
    expect(ok).toBe(false);
    expect(hasSoilTile(soil, 0, 0)).toBe(true);
    expect(soil.size).toBe(1);
  });
});
