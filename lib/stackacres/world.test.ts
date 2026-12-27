import { describe, expect, it } from "vitest";
import { STACKACRES_STOCK } from "./catalogue";
import {
  HUD_VIEW_EXPANSION,
  cropSpot,
  CROP_FIELD_BEDS,
  growAreaBounds,
  growAreaInterior,
  seedFromId,
  seededRandom,
  stockZone,
  stocksInZone,
} from "./world";
import { PEN_ZONE_IDS, ZONE_IDS } from "./zones";

describe("stock zoning", () => {
  it("gives every kind exactly the district it is kept in", () => {
    // The hens moved out of the Farmstead into Hen Haven in the 2026-09-07 map
    // re-lay. Every crop moved the other way in the 2026-09-08 district
    // merge -- "meadow" stopped being its own zone and every crop kind is
    // zoned to "farmstead" now, which absorbed the Crop Fields outright.
    expect(stockZone("hen")).toBe("henhaven");
    expect(stockZone("carrot")).toBe("farmstead");
    expect(stockZone("corn")).toBe("farmstead");
    expect(stockZone("pig")).toBe("wallow");
    expect(stockZone("cattle")).toBe("oxfields");
  });

  it("names every zone's stock as the exact reverse of stockZone", () => {
    for (const zone of ZONE_IDS) {
      const listed = stocksInZone(zone);
      for (const stock of listed) expect(stockZone(stock)).toBe(zone);
      for (const stock of STACKACRES_STOCK) {
        expect(listed.includes(stock)).toBe(stockZone(stock) === zone);
      }
    }
    // Every stock is accounted for exactly once across all four zones.
    const total = ZONE_IDS.reduce((sum, zone) => sum + stocksInZone(zone).length, 0);
    expect(total).toBe(STACKACRES_STOCK.length);
  });
});

describe("grow areas", () => {
  it("gives every district a sane, non-degenerate rect", () => {
    for (const zone of ZONE_IDS) {
      const bounds = growAreaBounds(zone);
      expect(bounds.width).toBeGreaterThan(0);
      expect(bounds.height).toBeGreaterThan(0);
    }
  });

  it("keeps the walkable interior nested inside the fenced bounds, on every side", () => {
    for (const zone of ZONE_IDS) {
      const bounds = growAreaBounds(zone);
      const interior = growAreaInterior(zone);
      expect(interior.width).toBeGreaterThan(0);
      expect(interior.height).toBeGreaterThan(0);
      expect(interior.x).toBeGreaterThan(bounds.x);
      expect(interior.y).toBeGreaterThan(bounds.y);
      expect(interior.x + interior.width).toBeLessThan(bounds.x + bounds.width);
      expect(interior.y + interior.height).toBeLessThan(bounds.y + bounds.height);
    }
  });

  it("keeps the four grow areas from overlapping each other", () => {
    for (const a of ZONE_IDS) {
      for (const b of ZONE_IDS) {
        if (a === b) continue;
        const one = growAreaBounds(a);
        const two = growAreaBounds(b);
        const apart =
          one.x + one.width < two.x ||
          two.x + two.width < one.x ||
          one.y + one.height < two.y ||
          two.y + two.height < one.y;
        expect(apart).toBe(true);
      }
    }
  });

  // CROP_FIELD_BEDS is a separate rect from every GROW_AREA entry (world.ts's
  // own header), checked by soil placement instead of a district lookup --
  // so nothing above catches it drifting on top of a pen the way it catches
  // two districts overlapping. Pipe/well placement refuses a pen outright
  // (stackacres-scene.ts's `pipeLayableWorldTile`, stackacres-service.ts's
  // `placeStackAcresPipeTile`); soil is safe only because these two rects
  // happen not to overlap, which this test turns into a real guard rather
  // than a one-time hand-check.
  it("never lets the Crop Fields' own beds overlap a pen", () => {
    for (const pen of PEN_ZONE_IDS) {
      const bounds = growAreaBounds(pen);
      const apart =
        CROP_FIELD_BEDS.x + CROP_FIELD_BEDS.width < bounds.x ||
        bounds.x + bounds.width < CROP_FIELD_BEDS.x ||
        CROP_FIELD_BEDS.y + CROP_FIELD_BEDS.height < bounds.y ||
        bounds.y + bounds.height < CROP_FIELD_BEDS.y;
      expect(apart, `${pen} overlaps the Crop Fields' beds`).toBe(true);
    }
  });
});

describe("seeded randomness", () => {
  it("is repeatable and in range", () => {
    const a = seededRandom(5);
    const b = seededRandom(5);
    for (let i = 0; i < 50; i += 1) {
      const value = a();
      expect(value).toBe(b());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe("seedFromId", () => {
  it("is deterministic: the same id always hashes the same", () => {
    expect(seedFromId("unit-42")).toBe(seedFromId("unit-42"));
  });

  it("differs for different ids", () => {
    expect(seedFromId("unit-1")).not.toBe(seedFromId("unit-2"));
  });
});

describe("cropSpot", () => {
  it("is deterministic per unit id", () => {
    expect(cropSpot("farmstead", "crop-7")).toEqual(cropSpot("farmstead", "crop-7"));
  });

  it("lands inside the zone's own grow-area interior", () => {
    const ids = ["crop-1", "crop-2", "crop-3", "another-id", "yet-another"];
    for (const zone of ZONE_IDS) {
      // The Farmstead is special-cased to the Crop Fields' own bed lattice
      // (`CROP_FIELD_BEDS`), not its GROW_AREA entry (the tiny Hen Coop box)
      // -- see cropSpot's own header, since the 2026-09-08 district merge.
      const interior = zone === "farmstead" ? CROP_FIELD_BEDS : growAreaInterior(zone);
      for (const id of ids) {
        const spot = cropSpot(zone, id);
        expect(spot.x).toBeGreaterThanOrEqual(interior.x);
        expect(spot.x).toBeLessThanOrEqual(interior.x + interior.width);
        expect(spot.y).toBeGreaterThanOrEqual(interior.y);
        expect(spot.y).toBeLessThanOrEqual(interior.y + interior.height);
      }
    }
  });
});

describe("view framing", () => {
  it("frames a district a tenth wider once the signpost has collapsed", () => {
    expect(HUD_VIEW_EXPANSION).toBe(1.1);
  });
});
