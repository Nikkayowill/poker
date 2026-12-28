import { describe, expect, it } from "vitest";
import {
  CONTRACT_RUNGS,
  canFulfillContract,
  contractBoardRows,
  contractPassSpent,
  contractableItems,
  drawContract,
  drawFirstContract,
  isPostedRung,
  parseContractPassMark,
  passSpentOnOrder,
  type StackAcresContractRow,
} from "./contracts";
import { ALL_MACHINE_ITEM_IDS } from "./machine-items";

const EVERYTHING = [...ALL_MACHINE_ITEM_IDS];

describe("drawContract", () => {
  it("never draws past the end of the table on a roll near 1", () => {
    expect(drawContract(EVERYTHING, () => 0.999999)).not.toBeNull();
  });

  it("only ever asks for a good the farm can actually make", () => {
    for (let roll = 0; roll < 1; roll += 0.05) {
      expect(drawContract(["flour"], () => roll)?.item).toBe("flour");
    }
  });

  it("refuses rather than drawing when the farm can make nothing", () => {
    expect(drawContract([], () => 0)).toBeNull();
  });
});

describe("contractableItems", () => {
  it("cooks every pond fish at the Stew Pot, once Flour is in reach for the fry", () => {
    expect(contractableItems({ machineKinds: ["stew_pot"], ownedStocks: [], inventory: {} })).toEqual(
      expect.arrayContaining(["fish_chowder", "catfish_stew"]),
    );
    expect(contractableItems({ machineKinds: ["stew_pot"], ownedStocks: [], inventory: {} })).not.toContain("fish_fry");
    expect(contractableItems({ machineKinds: ["stew_pot", "mill"], ownedStocks: [], inventory: {} })).toContain("fish_fry");
  });

  it("holds Cheese back from a Dairy with no cattle and no milk", () => {
    const items = contractableItems({ machineKinds: ["dairy"], ownedStocks: ["hen"], inventory: {} });
    expect(items).not.toContain("cheese");
  });

  it("offers Cheese once the farm owns cattle, or already holds milk", () => {
    expect(contractableItems({ machineKinds: ["dairy"], ownedStocks: ["cattle"], inventory: {} })).toContain("cheese");
    expect(contractableItems({ machineKinds: ["dairy"], ownedStocks: [], inventory: { milk: 3 } })).toContain("cheese");
  });

  it("follows a chain: Cake is baked in the Oven and needs Flour, so an Oven alone cannot make it, but an Oven and a Mill can", () => {
    const farm = { ownedStocks: ["hen", "cattle"] as const, inventory: {} };
    expect(contractableItems({ ...farm, ownedStocks: [...farm.ownedStocks], machineKinds: ["oven"] })).not.toContain("cake");
    expect(contractableItems({ ...farm, ownedStocks: [...farm.ownedStocks], machineKinds: ["dairy", "mill"] })).not.toContain("cake");
    expect(contractableItems({ ...farm, ownedStocks: [...farm.ownedStocks], machineKinds: ["oven", "mill"] })).toContain("cake");
  });
});

describe("canFulfillContract", () => {
  it("requires the contract still open and the full quantity held", () => {
    expect(canFulfillContract(4, { quantity: 4, status: "open" })).toBe(true);
    expect(canFulfillContract(3, { quantity: 4, status: "open" })).toBe(false);
    expect(canFulfillContract(10, { quantity: 4, status: "fulfilled" })).toBe(false);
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

  it("puts the actual post first and keeps its rewards even if the catalogue differs", () => {
    const post = row({ quantity: 2, goldReward: 60, influenceReward: 2 });
    expect(contractBoardRows(post)[0]).toEqual(post);
    expect(contractBoardRows(post).map((offer) => offer.quantity)).toEqual([2, 4, 8]);
    expect(contractBoardRows(row({ quantity: 8 })).map((offer) => offer.quantity)).toEqual([8, 2, 4]);
    expect(contractBoardRows(row({ quantity: 5 })).map((offer) => offer.quantity)).toEqual([5, 2, 4, 8]);
  });

  it("drops a withdrawn or delivered order and all its possible sizes", () => {
    for (const status of ["passed", "fulfilled"] as const) {
      const old = row({ status });
      expect(contractBoardRows(old)).toEqual([]);
      expect(isPostedRung(old, old)).toBe(false);
    }
    expect(contractBoardRows(null)).toEqual([]);
  });

  it("marks exactly one rung of the board as posted", () => {
    const contract = row();
    const posted = CONTRACT_RUNGS.filter((def) => isPostedRung(contract, def));
    expect(posted).toHaveLength(1);
    expect(posted[0].quantity).toBe(4);
  });
});

describe("passing on an order", () => {
  it("is spent for the rest of the day once used, and free again tomorrow", () => {
    expect(contractPassSpent(null, "2026-09-21")).toBe(false);
    expect(contractPassSpent("2026-09-21", "2026-09-21")).toBe(true);
    expect(contractPassSpent("2026-09-20", "2026-09-21")).toBe(false);
  });
});

describe("the Community & Grocery Supply Board", () => {
  it("never has two rungs for the same good and size, since the board matches on both", () => {
    const keys = CONTRACT_RUNGS.map((rung) => `${rung.item}-${rung.quantity}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("orders the farm can refill", () => {
  it("never posts a good the farm only holds a few of and can't make again", () => {
    const items = contractableItems({ machineKinds: [], ownedStocks: [], inventory: { wool_blanket: 1, venison_stew: 2 } });
    expect(items).not.toContain("wool_blanket");
    expect(items).not.toContain("venison_stew");
  });
});

describe("drawFirstContract", () => {
  const newFarm = contractableItems({ machineKinds: [], ownedStocks: [], inventory: {} });
  const rolls = Array.from({ length: 40 }, (_, index) => index / 40);

  it("asks a new farm for a few of the commonest fish, never sixteen of it or a rare one", () => {
    for (const roll of rolls) {
      expect(drawFirstContract(newFarm, { carrot: 3, radish: 4 }, () => roll)).toMatchObject({ item: "bluegill", quantity: 4 });
    }
  });

  it("asks for a crop already in the barn when the town takes it, so it can be handed straight over", () => {
    const withOven = contractableItems({ machineKinds: ["oven"], ownedStocks: [], inventory: {} });
    for (const roll of rolls) {
      expect(drawFirstContract(withOven, { broccoli: 2, wood: 30 }, () => roll)).toMatchObject({ item: "broccoli", quantity: 3 });
    }
  });

  it("asks for the smallest size of a crop the farm can grow before it asks for fish", () => {
    const withOven = contractableItems({ machineKinds: ["oven"], ownedStocks: [], inventory: {} });
    for (const roll of rolls) {
      const order = drawFirstContract(withOven, {}, () => roll)!;
      expect(["broccoli", "eggplant"]).toContain(order.item);
      expect(order.quantity).toBe(3);
    }
  });

  it("falls back to the rarer fish, then to the smallest order there is", () => {
    expect(drawFirstContract(["trout", "catfish"], {}, () => 0.5)).toMatchObject({ item: "trout", quantity: 2 });
    expect(drawFirstContract(["stew", "wool_blanket"], {}, () => 0.5)).toMatchObject({ item: "wool_blanket", quantity: 1 });
  });

  it("brings something else after a pass, still in its smallest size", () => {
    for (const roll of rolls) {
      expect(drawFirstContract(newFarm, {}, () => roll, "bluegill")).toMatchObject({ item: "trout", quantity: 2 });
    }
    // Nothing else to ask for: the same good again, not no order at all.
    expect(drawFirstContract(["bluegill"], {}, () => 0, "bluegill")).toMatchObject({ item: "bluegill", quantity: 4 });
  });

  it("never draws past the end on a roll near 1, and refuses a farm that can make nothing", () => {
    expect(drawFirstContract(newFarm, {}, () => 0.999999)).not.toBeNull();
    expect(drawFirstContract([], {}, () => 0)).toBeNull();
  });

  it("pays what the same order pays anyone else", () => {
    expect(CONTRACT_RUNGS).toContainEqual(drawFirstContract(newFarm, {}, () => 0)!);
  });
});

describe("the pass mark", () => {
  it("reads back what was kept, and nothing from a broken or foreign value", () => {
    expect(parseContractPassMark('{"day":"2026-12-28","order":"abc"}')).toEqual({ day: "2026-12-28", order: "abc" });
    for (const raw of [null, "", "nope", "null", "[]", '{"day":"2026-12-28"}', '{"day":5,"order":"abc"}', '{"day":"","order":"abc"}']) {
      expect(parseContractPassMark(raw)).toBeNull();
    }
  });

  it("counts the pass as spent only for the order it brought in, and only that day", () => {
    const mark = { day: "2026-12-28", order: "abc" };
    expect(passSpentOnOrder(mark, "abc", "2026-12-28")).toBe(true);
    expect(passSpentOnOrder(mark, "abc", "2026-12-29")).toBe(false);
    expect(passSpentOnOrder(mark, "another-farms-order", "2026-12-28")).toBe(false);
    expect(passSpentOnOrder(null, "abc", "2026-12-28")).toBe(false);
  });
});
