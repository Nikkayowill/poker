import { describe, expect, it } from "vitest";
import {
  cropSpot,
  CROP_FIELD_BEDS,
  growAreaInterior,
} from "./world";
import { ZONE_IDS } from "./zones";

describe("cropSpot", () => {
  it("is deterministic per unit id", () => {
    expect(cropSpot("farmstead", "crop-7")).toEqual(cropSpot("farmstead", "crop-7"));
  });

  it("lands inside the zone's own grow-area interior", () => {
    const ids = ["crop-1", "crop-2", "crop-3", "another-id", "yet-another"];
    for (const zone of ZONE_IDS) {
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

