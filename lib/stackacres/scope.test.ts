import { describe, expect, it } from "vitest";
import { buyOptionsForZone } from "./district-panel";
import { ZONE_IDS } from "./zones";
import {
  isActiveStock,
} from "./scope";

describe("buyOptionsForZone under the active scope", () => {
  it("never offers a hidden stock kind, in any district", () => {
    for (const zone of ZONE_IDS) {
      for (const option of buyOptionsForZone(zone, { units: [], gold: 1_000_000, capacity: {} })) {
        expect(isActiveStock(option.stock), `${zone}/${option.stock}`).toBe(true);
      }
    }
  });
});
