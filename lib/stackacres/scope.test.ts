import { FISH_SPECIES } from "./fishing";
import { describe, expect, it } from "vitest";
import { STACKACRES_CROPS, STACKACRES_STOCK } from "./catalogue";
import { MACHINE_KINDS } from "./machines";
import { buyOptionsForZone } from "./district-panel";
import { ZONE_IDS } from "./zones";
import {
  STACKACRES_ACTIVE_LIVESTOCK,
  STACKACRES_WORKSHOP_SHELF_ITEMS,
  isActiveMachine,
  isActiveStock,
} from "./scope";
import { isMachineItem } from "./machine-items";

describe("isActiveStock", () => {
  it("is true for every crop, plus all three livestock kinds", () => {
    expect(STACKACRES_STOCK.filter(isActiveStock).sort()).toEqual(
      [...STACKACRES_CROPS, "cattle", "hen", "pig"].sort(),
    );
    expect([...STACKACRES_ACTIVE_LIVESTOCK].sort()).toEqual(["cattle", "hen", "pig"]);
  });

  it("shows every crop, wheat included, and the sheep pen", () => {
    for (const crop of STACKACRES_CROPS) expect(isActiveStock(crop), crop).toBe(true);
    expect(isActiveStock("pig")).toBe(true);
  });
});

describe("isActiveMachine", () => {
  it("keeps the Mill, the Dairy and the three kitchen machines, collapses the Loom and the Vat", () => {
    expect(MACHINE_KINDS.filter(isActiveMachine)).toEqual(["mill", "dairy", "oven", "stew_pot", "counter", "feed_silo"]);
  });
});

describe("the Workshop shelf", () => {
  it("lists only real inventory items, the ones the active loop makes", () => {
    expect([...STACKACRES_WORKSHOP_SHELF_ITEMS]).toEqual([
      "eggs", "milk", "wheat", "flour", "cake", "bread", "stew", "salad", "biscuits", "pot_pie", "coleslaw",
      "cattle_feed", "meat_pie", "venison_stew", "fish_fry", "fish_chowder", "catfish_stew", ...FISH_SPECIES, "cheese", "cloth", "wool_blanket",
      "meat", "prime_venison", "pelt", "cured_pelt",
    ]);
    for (const item of STACKACRES_WORKSHOP_SHELF_ITEMS) expect(isMachineItem(item)).toBe(true);
  });
});

describe("buyOptionsForZone under the active scope", () => {
  it("never offers a hidden stock kind, in any district", () => {
    for (const zone of ZONE_IDS) {
      for (const option of buyOptionsForZone(zone, { units: [], gold: 1_000_000, capacity: {} })) {
        expect(isActiveStock(option.stock), `${zone}/${option.stock}`).toBe(true);
      }
    }
  });

  it("offers hens at Hen Haven, sheep at the Fold, cattle at the Ox Fields, every shelved crop at the Farmstead", () => {
    const ctx = { units: [], gold: 1_000_000, capacity: {} };
    expect(buyOptionsForZone("henhaven", ctx).map((o) => o.stock)).toEqual(["hen"]);
    expect(buyOptionsForZone("oxfields", ctx).map((o) => o.stock)).toEqual(["cattle"]);
    expect(buyOptionsForZone("farmstead", ctx).map((o) => o.stock).sort()).toEqual(
      [...STACKACRES_CROPS].sort(),
    );
    expect(buyOptionsForZone("wallow", ctx).map((o) => o.stock)).toEqual(["pig"]);
  });
});
