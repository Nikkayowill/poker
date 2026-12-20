import { describe, expect, it } from "vitest";
import { CONTRACT_RUNGS } from "./contracts";
import { communitySupplyFrom, INSTITUTION_IDS, INSTITUTION_LABELS, supplyInstitutionOf } from "./institutions";
import { FRESH_SUPPLY_CROPS } from "./machine-items";

describe("who a supply order feeds", () => {
  it("sends fresh crops, raw fish and flour to the grocery", () => {
    for (const item of [...FRESH_SUPPLY_CROPS, "bluegill", "trout", "catfish", "flour"] as const) {
      expect(supplyInstitutionOf(item), item).toBe("grocery");
    }
  });

  it("sends cooked meals and blankets to the shelter", () => {
    for (const item of ["fish_fry", "fish_chowder", "catfish_stew", "stew", "pot_pie", "meat_pie", "venison_stew", "wool_blanket"] as const) {
      expect(supplyInstitutionOf(item), item).toBe("shelter");
    }
  });

  it("gives both institutions something on the board", () => {
    const fed = new Set(CONTRACT_RUNGS.map((rung) => supplyInstitutionOf(rung.item)));
    expect(fed).toEqual(new Set(["shelter", "grocery"]));
  });

  it("labels every institution", () => {
    for (const id of INSTITUTION_IDS) expect(INSTITUTION_LABELS[id].length).toBeGreaterThan(0);
  });
});

describe("community totals", () => {
  it("adds up units per institution from filled orders", () => {
    expect(
      communitySupplyFrom([
        { item: "flour", quantity: 4 },
        { item: "stew", quantity: 2 },
        { item: "trout", quantity: 3 },
        { item: "wool_blanket", quantity: 1 },
      ]),
    ).toEqual({ grocery: 7, shelter: 3 });
  });

  it("is zero for a farm that has filled nothing", () => {
    expect(communitySupplyFrom([])).toEqual({ shelter: 0, grocery: 0 });
  });
});
