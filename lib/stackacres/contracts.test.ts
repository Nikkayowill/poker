import { describe, expect, it } from "vitest";
import {
  CONTRACT_RUNGS,
  canFulfillContract,
  contractPassSpent,
  isStackAcresContractStatus,
  contractProgress,
  contractableItems,
  drawContract,
  isPostedRung,
  type StackAcresContractRow,
} from "./contracts";
import { ALL_MACHINE_ITEM_IDS, FRESH_SUPPLY_CROPS, MACHINE_PROCESSED_ITEMS, isMachineProcessedItem } from "./machine-items";

const EVERYTHING = [...ALL_MACHINE_ITEM_IDS];

describe("drawContract", () => {
  it("is deterministic under an injected random source", () => {
    expect(drawContract(EVERYTHING, () => 0)).toEqual(drawContract(EVERYTHING, () => 0));
  });

  it("never draws past the end of the table on a roll near 1", () => {
    expect(drawContract(EVERYTHING, () => 0.999999)).not.toBeNull();
  });

  it("only ever asks for a good the farm can actually make", () => {
    // The whole point of the gate: one open contract at a time, no cancel, so
    // a Flour contract handed to a player with no Mill blocks every future
    // one. Rolled across the table rather than at one point, since a filtered
    // draw that ignored `producible` would still pass a single-point check.
    for (let roll = 0; roll < 1; roll += 0.05) {
      expect(drawContract(["flour"], () => roll)?.item).toBe("flour");
    }
  });

  it("refuses rather than drawing when the farm can make nothing", () => {
    expect(drawContract([], () => 0)).toBeNull();
  });

  it("can reach every rung in the table", () => {
    const seen = new Set(
      CONTRACT_RUNGS.map((_, index) =>
        JSON.stringify(drawContract(EVERYTHING, () => index / CONTRACT_RUNGS.length)),
      ),
    );
    expect(seen.size).toBe(CONTRACT_RUNGS.length);
  });
});

describe("contractableItems", () => {
  it("offers no made good to a farm with no machine, only raw goods like pond fish", () => {
    const items = contractableItems({ machineKinds: [], ownedStocks: ["hen", "cattle", "pig"], inventory: {} });
    expect(items.filter(isMachineProcessedItem)).toEqual([]);
    expect(items).toEqual(expect.arrayContaining(["bluegill", "trout", "catfish"]));
  });

  it("cooks every pond fish at the Stew Pot, once Flour is in reach for the fry", () => {
    expect(contractableItems({ machineKinds: ["stew_pot"], ownedStocks: [], inventory: {} })).toEqual(
      expect.arrayContaining(["fish_chowder", "catfish_stew"]),
    );
    expect(contractableItems({ machineKinds: ["stew_pot"], ownedStocks: [], inventory: {} })).not.toContain("fish_fry");
    expect(contractableItems({ machineKinds: ["stew_pot", "mill"], ownedStocks: [], inventory: {} })).toContain("fish_fry");
  });

  it("offers Flour for a Mill alone, since seed can always be had", () => {
    expect(contractableItems({ machineKinds: ["mill"], ownedStocks: [], inventory: {} })).toContain("flour");
  });

  it("holds Cheese back from a Dairy with no cattle and no milk", () => {
    const items = contractableItems({ machineKinds: ["dairy"], ownedStocks: ["hen"], inventory: {} });
    expect(items).not.toContain("cheese");
  });

  it("offers Cheese once the farm owns cattle, or already holds milk", () => {
    expect(contractableItems({ machineKinds: ["dairy"], ownedStocks: ["cattle"], inventory: {} })).toContain("cheese");
    expect(contractableItems({ machineKinds: ["dairy"], ownedStocks: [], inventory: { milk: 3 } })).toContain("cheese");
  });

  it("holds Cloth back from a Loom with no sheep and no wool", () => {
    expect(contractableItems({ machineKinds: ["loom"], ownedStocks: ["cattle"], inventory: {} })).not.toContain("cloth");
    expect(contractableItems({ machineKinds: ["loom"], ownedStocks: ["pig"], inventory: {} })).toContain("cloth");
  });

  it("follows a chain: Cake is baked in the Oven and needs Flour, so an Oven alone cannot make it, but an Oven and a Mill can", () => {
    const farm = { ownedStocks: ["hen", "cattle"] as const, inventory: {} };
    expect(contractableItems({ ...farm, ownedStocks: [...farm.ownedStocks], machineKinds: ["oven"] })).not.toContain("cake");
    expect(contractableItems({ ...farm, ownedStocks: [...farm.ownedStocks], machineKinds: ["dairy", "mill"] })).not.toContain("cake");
    expect(contractableItems({ ...farm, ownedStocks: [...farm.ownedStocks], machineKinds: ["oven", "mill"] })).toContain("cake");
  });

  it("offers Salad from a Counter alone and Stew from a Stew Pot alone, since their seed comes with the machine", () => {
    const made = (kinds: ("counter" | "stew_pot")[]) =>
      contractableItems({ machineKinds: kinds, ownedStocks: [], inventory: {} }).filter(isMachineProcessedItem);
    expect(made(["counter"])).toEqual(["salad", "coleslaw"]);
    expect(made(["stew_pot"])).toEqual(["stew", "fish_chowder", "catfish_stew"]);
  });
});

describe("canFulfillContract", () => {
  it("requires the contract still open and the full quantity held", () => {
    expect(canFulfillContract(4, { quantity: 4, status: "open" })).toBe(true);
    expect(canFulfillContract(3, { quantity: 4, status: "open" })).toBe(false);
    expect(canFulfillContract(10, { quantity: 4, status: "fulfilled" })).toBe(false);
  });
});

describe("contractProgress", () => {
  it("is the plain fraction between empty and full", () => {
    expect(contractProgress(0, 4)).toBe(0);
    expect(contractProgress(1, 4)).toBe(0.25);
    expect(contractProgress(4, 4)).toBe(1);
  });

  it("clamps a surplus to a full bar rather than an overflowing one", () => {
    expect(contractProgress(9, 4)).toBe(1);
  });

  it("reads a zero requirement as done instead of dividing by nothing", () => {
    expect(contractProgress(0, 0)).toBe(1);
  });
});

describe("isPostedRung", () => {
  const row = (over: Partial<StackAcresContractRow> = {}): StackAcresContractRow => ({
    id: "c1",
    item: "flour",
    quantity: 4,
    goldReward: 300,
    influenceReward: 25,
    status: "open",
    createdAt: "2026-09-04T00:00:00.000Z",
    ...over,
  });

  it("marks exactly one rung of the board as posted", () => {
    const contract = row();
    const posted = CONTRACT_RUNGS.filter((def) => isPostedRung(contract, def));
    expect(posted).toHaveLength(1);
    expect(posted[0].quantity).toBe(4);
  });

  it("marks none when the town has nothing open", () => {
    expect(CONTRACT_RUNGS.some((def) => isPostedRung(null, def))).toBe(false);
  });

  it("does not match a rung on the item alone", () => {
    expect(isPostedRung(row({ quantity: 3 }), CONTRACT_RUNGS[0])).toBe(false);
  });
});

describe("passing on an order", () => {
  it("is spent for the rest of the day once used, and free again tomorrow", () => {
    expect(contractPassSpent(null, "2026-09-21")).toBe(false);
    expect(contractPassSpent("2026-09-21", "2026-09-21")).toBe(true);
    expect(contractPassSpent("2026-09-20", "2026-09-21")).toBe(false);
  });

  it("recognises the three terminal states and nothing else", () => {
    for (const status of ["open", "fulfilled", "passed"]) {
      expect(isStackAcresContractStatus(status)).toBe(true);
    }
    for (const status of ["cancelled", "PASSED", ""]) {
      expect(isStackAcresContractStatus(status)).toBe(false);
    }
  });
});

describe("the Community & Grocery Supply Board", () => {
  it("takes the seven fresh crops, every pond fish and every fish dish", () => {
    const goods = new Set(CONTRACT_RUNGS.map((rung) => rung.item));
    for (const item of [...FRESH_SUPPLY_CROPS, "bluegill", "trout", "catfish", "fish_fry", "fish_chowder", "catfish_stew"] as const) {
      expect(goods.has(item), item).toBe(true);
    }
  });

  it("takes hearty meals and blankets, and no longer only Flour", () => {
    const goods = new Set(CONTRACT_RUNGS.map((rung) => rung.item));
    for (const item of ["stew", "pot_pie", "meat_pie", "venison_stew", "wool_blanket"] as const) expect(goods.has(item), item).toBe(true);
    expect(goods.size).toBeGreaterThan(1);
  });

  it("keeps the old Flour rungs paying exactly what they did", () => {
    expect(CONTRACT_RUNGS.filter((rung) => rung.item === "flour")).toEqual([
      { item: "flour", quantity: 2, goldReward: 52, influenceReward: 10 },
      { item: "flour", quantity: 4, goldReward: 105, influenceReward: 25 },
      { item: "flour", quantity: 8, goldReward: 210, influenceReward: 60 },
    ]);
  });

  it("never has two rungs for the same good and size, since the board matches on both", () => {
    const keys = CONTRACT_RUNGS.map((rung) => `${rung.item}-${rung.quantity}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("only posts goods that are real made goods or raw goods", () => {
    for (const rung of CONTRACT_RUNGS) expect(EVERYTHING).toContain(rung.item);
    expect(MACHINE_PROCESSED_ITEMS.length).toBeGreaterThan(0);
  });
});

describe("orders the farm can refill", () => {
  it("never posts a good the farm only holds a few of and can't make again", () => {
    const items = contractableItems({ machineKinds: [], ownedStocks: [], inventory: { wool_blanket: 1, venison_stew: 2 } });
    expect(items).not.toContain("wool_blanket");
    expect(items).not.toContain("venison_stew");
  });

  it("still counts held goods as recipe inputs", () => {
    expect(contractableItems({ machineKinds: ["dairy"], ownedStocks: [], inventory: { milk: 3 } })).toContain("cheese");
  });
});
