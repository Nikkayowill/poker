import { MACHINE_CATALOGUE, type MachineKind } from "./machines";
import type { StackAcresStock } from "./catalogue";
import { CONTRACT_RUNGS, contractableItems } from "./contracts";
import { describe, expect, it } from "vitest";
import { SUPPLY_GOODS, communitySupplyFrom, supplyInstitutionOf } from "./institutions";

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
});

describe("which orders count for the shelter", () => {
  const asked = (machineKinds: MachineKind[], ownedStocks: StackAcresStock[] = []) =>
    contractableItems({ machineKinds, ownedStocks, inventory: {} })
      .filter((item) => CONTRACT_RUNGS.some((rung) => rung.item === item) && supplyInstitutionOf(item) === "shelter");

  it("needs a Stew Pot for meals, and a Loom with sheep for blankets, as the repair sheet says", () => {
    expect(SUPPLY_GOODS.shelter).toMatch(/once you have a Stew Pot.*once you have a Loom and sheep/);
    const others = (Object.keys(MACHINE_CATALOGUE) as MachineKind[]).filter((kind) => kind !== "stew_pot" && kind !== "loom");
    expect(asked(others, ["hen", "cattle", "pig"])).toEqual([]);
    expect(asked(["loom"])).toEqual([]);
    expect(asked(["loom"], ["pig"])).toEqual(["wool_blanket"]);
    expect(asked(["stew_pot"])).toContain("stew");
  });
});
