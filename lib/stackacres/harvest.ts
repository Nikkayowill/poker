/** One harvest, tallied in one step. */

import { itemSellPrice, yieldItemOf, type StackAcresItem } from "./items";
import type { StackAcresStock } from "./catalogue";

export interface HarvestCandidate {
  unitId: string;
  stock: StackAcresStock;
  /** Never re-read from the catalogue. */
  yieldQuantity: number;
}

export interface HarvestLine {
  unitId: string;
  stock: StackAcresStock;
  item: StackAcresItem;
  quantity: number;
  gold: number;
}

export interface HarvestSettlement {
  lines: HarvestLine[];
  gross: number;
}

export function settleHarvest(units: readonly HarvestCandidate[]): HarvestSettlement {
  const lines: HarvestLine[] = units.flatMap((unit) => {
    const item = yieldItemOf(unit.stock);
    if (item === null) return [];
    return [
      {
        unitId: unit.unitId,
        stock: unit.stock,
        item,
        quantity: unit.yieldQuantity,
        gold: itemSellPrice(item) * unit.yieldQuantity,
      },
    ];
  });

  const gross = lines.reduce((total, line) => total + line.gold, 0);

  return { lines, gross };
}

export function harvestTally(settlement: HarvestSettlement): { item: StackAcresItem; quantity: number }[] {
  const tally = new Map<StackAcresItem, number>();
  for (const line of settlement.lines) {
    tally.set(line.item, (tally.get(line.item) ?? 0) + line.quantity);
  }
  return [...tally].map(([item, quantity]) => ({ item, quantity }));
}
