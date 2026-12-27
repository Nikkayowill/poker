import { describe, expect, it } from "vitest";

import { cropSpot, CROP_FIELD_BEDS, STACKACRES_TILE } from "./world";
import {
  SOIL_TILE,
  createSoilMap,
  hasSoilTile,
  orderedSoilTiles,
  plantSoilTile,
  soilNeighborMask,
  soilSlotForTile,
  soilSlotOnTile,
  soilSlotPoint,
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

/**
 * A populated soil map for tests that just need "a farm with beds already
 * standing" and do not care where. `starterSoilTiles` used to be the obvious
 * source for that shape; it granted free tiles and was removed along with
 * the feature (see ./soil.ts's "starter kit" section). A plain row of beds
 * across the field serves every test below exactly as well -- none of them
 * are asserting anything about WHICH cells a bed lands on, only that a bed
 * is there.
 */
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

/* ------------------------------------------------------------------ */
/* The restated constants                                              */
/* ------------------------------------------------------------------ */

/**
 * `SOIL_TILE` is written as a literal in ./soil.ts because that module cannot
 * value-import ./world.ts without a runtime cycle (see its header). This test
 * makes the restatement safe.
 */
describe("restated constants stay tied to their sources", () => {
  it("a soil tile is one art unit", () => {
    expect(SOIL_TILE).toBe(STACKACRES_TILE);
  });
});

/* ------------------------------------------------------------------ */
/* The coordinate map                                                  */
/* ------------------------------------------------------------------ */

describe("the coordinate map tracks what was placed", () => {
  it("snaps a world point to its tile, flooring through negative space", () => {
    expect(soilTileAt(0, 0)).toEqual({ tx: 0, ty: 0 });
    expect(soilTileAt(SOIL_TILE - 1, SOIL_TILE - 1)).toEqual({ tx: 0, ty: 0 });
    expect(soilTileAt(SOIL_TILE, SOIL_TILE)).toEqual({ tx: 1, ty: 1 });
    // The trap `meadowTileAt` documents: truncation would collapse these two.
    expect(soilTileAt(-1, -1)).toEqual({ tx: -1, ty: -1 });
    expect(soilTileAt(-SOIL_TILE, -SOIL_TILE)).toEqual({ tx: -1, ty: -1 });
  });

  it("orders tiles by placement, not by Map insertion", () => {
    const soil = createSoilMap([
      { tx: 9, ty: 9, order: 2, origin: "purchased" },
      { tx: 0, ty: 0, order: 0, origin: "starter" },
      { tx: 5, ty: 5, order: 1, origin: "starter" },
    ]);
    expect(orderedSoilTiles(soil).map((t) => t.order)).toEqual([0, 1, 2]);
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

/* ------------------------------------------------------------------ */
/* The Homestead starter beds -- reintroduced, small                   */
/* ------------------------------------------------------------------ */

describe("the slot lattice -- one plant per bed", () => {
  const tile = { tx: 4, ty: 9 };

  it("puts a bed's one slot dead centre of its own tile", () => {
    const r = soilTileRect(tile.tx, tile.ty);
    const p = soilSlotPoint(tile);
    expect(p.x).toBeCloseTo(r.x + r.width / 2, 10);
    expect(p.y).toBeCloseTo(r.y + r.height / 2, 10);
  });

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

/* ------------------------------------------------------------------ */
/* Buying a bed -- one tile, one plant                                 */
/* ------------------------------------------------------------------ */

describe("plantSoilTile", () => {
  it("hands out orders in placement sequence across multiple beds", () => {
    const soil = createSoilMap();
    plantSoilTile(soil, { tx: 0, ty: 0 }, "dirt");
    plantSoilTile(soil, { tx: 1, ty: 0 }, "dirt");
    expect(soilSlotTile(soil, 0)).toMatchObject({ tx: 0, ty: 0, order: 0 });
    expect(soilSlotTile(soil, 1)).toMatchObject({ tx: 1, ty: 0, order: 1 });
  });
});

/* ------------------------------------------------------------------ */
/* The SDF                                                             */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* The grass exclusion -- the drift guard                              */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* cropSpot: the crop/animal split                                     */
/* ------------------------------------------------------------------ */

describe("cropSpot", () => {
  const soil = fixtureMap();

  it("scatters when there is no placement -- a mucked animal's fallback", () => {
    const at = cropSpot("farmstead", "unit-a");
    const area = CROP_FIELD_BEDS;
    expect(at.x).toBeGreaterThanOrEqual(area.x);
    expect(at.x).toBeLessThanOrEqual(area.x + area.width);
    // And it is not on the lattice, which is the point of the split.
    expect(at).not.toEqual(soilSlotSpot(soil, 0));
  });

  it("scatters, never guesses a tile, when a placement names no fixed slot", () => {
    // The rank-hash fallback this used to fall through to is gone
    // (2026-09-10): a crop with no slot stands off the lattice entirely
    // rather than wrapping onto a tile it was never actually sown into.
    const at = cropSpot("farmstead", "unit-a", { soil, slot: null });
    expect(at).toEqual(cropSpot("farmstead", "unit-a"));
  });

  it("scatters when a placement points at a farm with no soil", () => {
    const at = cropSpot("farmstead", "unit-a", { soil: createSoilMap(), slot: 0 });
    expect(at).toEqual(cropSpot("farmstead", "unit-a"));
  });

  it("is stable for the same unit and slot", () => {
    expect(cropSpot("farmstead", "unit-a", { soil, slot: 3 })).toEqual(
      cropSpot("farmstead", "unit-a", { soil, slot: 3 }),
    );
  });

  it("gives two crops with different slots different tiles", () => {
    const a = cropSpot("farmstead", "unit-a", { soil, slot: 0 });
    const b = cropSpot("farmstead", "unit-b", { soil, slot: 1 });
    expect(a).not.toEqual(b);
  });
});

/* ------------------------------------------------------------------ */
/* Worker hooks                                                        */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* soilTilesEqual: the client's skip-a-repaint check                  */
/* ------------------------------------------------------------------ */

describe("soilTilesEqual", () => {
  const a: SoilTile = { tx: 0, ty: 0, order: 0, origin: "purchased" };
  const b: SoilTile = { tx: 1, ty: 2, order: 1, origin: "purchased" };

  it("is true for two empty lists", () => {
    expect(soilTilesEqual([], [])).toBe(true);
  });

  it("is true for the same tiles in a different order", () => {
    expect(soilTilesEqual([a, b], [b, a])).toBe(true);
  });

  it("is false when a tile's coordinate differs", () => {
    const moved: SoilTile = { ...b, tx: 99 };
    expect(soilTilesEqual([a, b], [a, moved])).toBe(false);
  });

  it("is false when a tile's order differs", () => {
    const reordered: SoilTile = { ...b, order: 5 };
    expect(soilTilesEqual([a, b], [a, reordered])).toBe(false);
  });

  it("is false when a tile's origin differs", () => {
    const starter: SoilTile = { ...b, origin: "starter" };
    expect(soilTilesEqual([a, b], [a, starter])).toBe(false);
  });

  it("is false when the lengths differ", () => {
    expect(soilTilesEqual([a], [a, b])).toBe(false);
  });

  /* -------------------------------------------------------------- */
  /* Tiers and the fixed slot                                        */
  /* -------------------------------------------------------------- */

  it("reads a missing tier as the plain bed", () => {
    expect(soilTileTier({ tier: undefined })).toBe("dirt");
    // A tier this build no longer knows degrades to the plain bed.
    expect(soilTileTier({ tier: "hydro" as never })).toBe("dirt");
  });

  // A slot naming no bed is nobody's: it does not block a bed that exists.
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

    // A slot no bed carries is null, not a wrap onto some other bed's
    // square. The wrap that used to be here is what made a removal look
    // like a shuffle -- see the regression below.
    expect(soilSlotSpot(soil, 2)).toBeNull();
    expect(soilSlotSpot(createSoilMap([]), 0)).toBeNull();
  });

  // The inverse of soilSlotTile -- what a sow that names the tile the player
  // actually tapped checks its slot against.
  it("finds the slot a specific tile holds, or null off the lattice", () => {
    const soil = createSoilMap([
      { tx: 0, ty: 0, order: 0, origin: "purchased" },
      { tx: 1, ty: 0, order: 1, origin: "purchased" },
    ]);
    expect(soilSlotForTile(soil, 0, 0)).toBe(0);
    expect(soilSlotForTile(soil, 1, 0)).toBe(1);
    expect(soilSlotForTile(soil, 9, 9)).toBeNull();
    expect(soilSlotForTile(createSoilMap(), 0, 0)).toBeNull();
  });

  // What removeStackAcresSoilTile asks before it lifts a bed: is the crop
  // holding this slot actually standing on the tile about to go?
  it("says whether a slot's crop is standing on a specific tile", () => {
    const soil = createSoilMap([
      { tx: 0, ty: 0, order: 0, origin: "purchased" },
      { tx: 1, ty: 0, order: 1, origin: "purchased" },
    ]);
    expect(soilSlotOnTile(soil, 0, 0, 0)).toBe(true);
    expect(soilSlotOnTile(soil, 0, 1, 0)).toBe(false);
    expect(soilSlotOnTile(soil, 1, 1, 0)).toBe(true);
    // No soil at all: nothing can be standing on anything.
    expect(soilSlotOnTile(createSoilMap(), 0, 0, 0)).toBe(false);
  });
});

describe("the Crop Fields can actually hold bought beds", () => {
  // THE BUG THIS EXISTS FOR. A bed is only placeable where it fits ENTIRELY
  // inside the grow area, so the field's origin AND its size both have to be
  // whole multiples of SOIL_TILE. At 160x160 starting at 220 (2.5 beds across,
  // off-lattice) not one cell qualified, so there was nowhere on the whole
  // farm to buy a bed and the "Till a Bed" button never appeared. Any future
  // move of this district has to keep both properties.
  it("is aligned to the bed lattice and a whole number of beds across", () => {
    // `Math.abs` because the field sits at a negative origin since the
    // 2026-09-07 map re-lay, and `-128 % 64` is -0 in JavaScript, which
    // `toBe(0)` rejects under Object.is. The property being asserted is
    // divisibility, which -0 satisfies perfectly well.
    expect(Math.abs(MEADOW.x % SOIL_TILE)).toBe(0);
    expect(Math.abs(MEADOW.y % SOIL_TILE)).toBe(0);
    expect(Math.abs(MEADOW.width % SOIL_TILE)).toBe(0);
    expect(Math.abs(MEADOW.height % SOIL_TILE)).toBe(0);
  });

  it("has a cell to buy for every tile of the field, with none hanging over the fence", () => {
    const placeable: string[] = [];
    const acrossX = MEADOW.width / SOIL_TILE;
    const acrossY = MEADOW.height / SOIL_TILE;
    const origin = soilTileAt(MEADOW.x, MEADOW.y);
    for (let dx = 0; dx < acrossX; dx += 1) {
      for (let dy = 0; dy < acrossY; dy += 1) {
        const r = soilTileRect(origin.tx + dx, origin.ty + dy);
        // The exact containment test placeStackAcresSoilTile applies.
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
  it("is empty when nothing is placed at the seed coordinate", () => {
    const soil = createSoilMap([{ tx: 0, ty: 0, order: 0, origin: "purchased" }]);
    expect(soilTileGroup(soil, 5, 5)).toEqual([]);
  });

  it("is just the one tile when nothing touches it", () => {
    const soil = createSoilMap([
      { tx: 0, ty: 0, order: 0, origin: "purchased" },
      { tx: 5, ty: 5, order: 1, origin: "purchased" },
    ]);
    expect(soilTileGroup(soil, 0, 0)).toEqual([{ tx: 0, ty: 0 }]);
  });

  it("picks up every tile reachable by a chain of 4-neighbour beds", () => {
    // A bent row: (0,0)-(1,0)-(1,1), plus an unrelated bed two tiles away
    // that must not be swept in.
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

  it("plans and executes a single tile's move, preserving order/origin/tier", () => {
    const soil = createSoilMap([
      { tx: 0, ty: 0, order: 3, origin: "purchased", tier: "dirt" },
    ]);
    const plan = planSoilGroupRelocation(soil, 0, 0, 4, 7, alwaysInBounds);
    expect(plan).toEqual({ kind: "ok", moves: [{ from: { tx: 0, ty: 0 }, to: { tx: 4, ty: 7 } }] });
    expect(plan.kind === "ok" && moveSoilTileGroup(soil, plan.moves)).toBe(true);
    expect(hasSoilTile(soil, 0, 0)).toBe(false);
    expect(soil.get(soilTileKey(4, 7))).toEqual({ tx: 4, ty: 7, order: 3, origin: "purchased", tier: "dirt" });
  });

  it("slides a whole contiguous group by the same offset", () => {
    const soil = createSoilMap([
      { tx: 0, ty: 0, order: 0, origin: "purchased" },
      { tx: 1, ty: 0, order: 1, origin: "purchased" },
    ]);
    // The anchor (0,0) moves to (0,5); its neighbour (1,0) must carry the
    // same +0,+5 offset to (1,5), not collapse onto the anchor's new spot.
    const plan = planSoilGroupRelocation(soil, 0, 0, 0, 5, alwaysInBounds);
    expect(plan.kind).toBe("ok");
    expect(plan.kind === "ok" && moveSoilTileGroup(soil, plan.moves)).toBe(true);
    expect(hasSoilTile(soil, 0, 0)).toBe(false);
    expect(hasSoilTile(soil, 1, 0)).toBe(false);
    expect(soilTileGroup(soil, 0, 5).map((t) => `${t.tx},${t.ty}`).sort()).toEqual(["0,5", "1,5"]);
  });

  it("lets a group slide into ground it is itself vacating, with no transient collision", () => {
    // Sliding the pair one step right: (0,0)->(1,0), (1,0)->(2,0). (1,0) is
    // both a destination (for the anchor) and a source (for its neighbour)
    // in the SAME move -- this must not read as blocked.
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
