import { describe, expect, it } from "vitest";
import { ALL_MACHINE_ITEM_IDS, machineItemSellPrice } from "./machine-items";
import {
  TOWN_BUYER_IDS,
  buyerTakes,
  itemsBoughtBy,
  townBuyerFor,
  whoBuysLine,
} from "./town-buyers";

const KEPT_FOR_BUILDING = ["stone"] as const;
const NOT_GOODS = ["hunting_tag", "straw"] as const;

describe("town buyers", () => {
  it("gives every sellable item exactly one buyer", () => {
    const sellable = [...new Set(ALL_MACHINE_ITEM_IDS)].filter(
      (item) => !(KEPT_FOR_BUILDING as readonly string[]).includes(item) && !(NOT_GOODS as readonly string[]).includes(item),
    );
    for (const item of sellable) {
      const takers = TOWN_BUYER_IDS.filter((buyer) => buyerTakes(buyer, item));
      expect(takers, item).toEqual([townBuyerFor(item)]);
    }
    const listed = TOWN_BUYER_IDS.flatMap((buyer) => itemsBoughtBy(buyer));
    expect(listed.length).toBe(new Set(listed).size);
    expect(new Set(listed)).toEqual(new Set(sellable));
  });

  it("keeps the store buy-only and separates the booth from specialist buyers", () => {
    expect(itemsBoughtBy("general-store")).toEqual([]);
    expect(townBuyerFor("trout")).toBe("market-booth");
    expect(townBuyerFor("wheat")).toBe("grain-elevator");
    expect(townBuyerFor("flour")).toBe("grain-elevator");
  });

  it("never lists something it would pay nothing for", () => {
    for (const buyer of TOWN_BUYER_IDS) {
      for (const item of itemsBoughtBy(buyer)) expect(machineItemSellPrice(item), item).toBeGreaterThan(0);
    }
    expect(whoBuysLine("straw")).toBe("Nobody in town buys this. Keep it for bedding.");
  });

  it("buys no Stone anywhere, so the farm keeps it for building", () => {
    for (const item of KEPT_FOR_BUILDING) {
      expect(townBuyerFor(item), item).toBeNull();
      for (const buyer of TOWN_BUYER_IDS) expect(buyerTakes(buyer, item), `${buyer} ${item}`).toBe(false);
      expect(whoBuysLine(item)).toBe("Nobody in town buys this. Keep it for building.");
    }
    expect(whoBuysLine("wood")).toBe("Sell this from your market booth in Town Square.");
  });
});
