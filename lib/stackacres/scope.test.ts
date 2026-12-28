import { describe, expect, it } from "vitest";
import { buyOptionsForZone } from "./district-panel";
import { ZONE_IDS } from "./zones";
import { RECIPE_CATALOGUE, recipesForMachine } from "./recipes";
import {
  STACKACRES_WORKSHOP_SHELF_ITEMS,
  isActiveMachine,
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

describe("the Workshop's list of goods", () => {
  it("shows everything its machines take in and give back", () => {
    const shown = new Set<string>(STACKACRES_WORKSHOP_SHELF_ITEMS);
    for (const kind of ["mill", "dairy", "loom"] as const) {
      expect(isActiveMachine(kind), kind).toBe(true);
      for (const recipe of recipesForMachine(kind)) {
        const { inputs, output } = RECIPE_CATALOGUE[recipe];
        for (const { item } of [...inputs, output]) expect(shown.has(item), `${recipe}: ${item}`).toBe(true);
      }
    }
  });
});
