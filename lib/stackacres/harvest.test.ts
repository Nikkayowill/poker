import { describe, expect, it } from "vitest";
import { harvestTally, settleHarvest, type HarvestCandidate } from "./harvest";
import { STACKACRES_YIELDS, baseYieldQuantity, itemSellPrice, yieldValue } from "./items";
import type { StackAcresStock } from "./catalogue";

let seq = 0;
function unit(stock: StackAcresStock, yieldQuantity?: number): HarvestCandidate {
  seq += 1;
  return {
    unitId: `u${seq}`,
    stock,
    yieldQuantity: yieldQuantity ?? baseYieldQuantity(stock),
  };
}

describe("settleHarvest", () => {
  it("uses the row's snapshotted quantity, not the catalogue's current one", () => {
    const stale = unit("hen", 99);
    const settled = settleHarvest([stale]);
    expect(settled.gross).toBe(itemSellPrice("eggs") * 99);
    expect(settled.lines[0].quantity).toBe(99);
  });

  it("sums a sweep line by line", () => {
    const settled = settleHarvest([unit("carrot"), unit("cattle")]);
    expect(settled.gross).toBe(yieldValue("carrot") + yieldValue("cattle"));
    expect(settled.lines).toHaveLength(2);
    expect(settled.lines.map((line) => line.item)).toEqual(["carrot", "milk"]);
  });

  it("settles an empty sweep at nothing rather than throwing", () => {
    const settled = settleHarvest([]);
    expect(settled).toEqual({ lines: [], gross: 0 });
  });
});

describe("harvestTally", () => {
  it("sums a sweep per item, so five hen coops read as one line", () => {
    const settled = settleHarvest([unit("hen"), unit("hen"), unit("carrot")]);
    expect(harvestTally(settled)).toEqual([
      { item: "eggs", quantity: STACKACRES_YIELDS.hen.quantity * 2 },
      { item: "carrot", quantity: STACKACRES_YIELDS.carrot.quantity },
    ]);
  });
});
