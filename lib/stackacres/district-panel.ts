/**
 * What the shop and plant sheets show for one district. Nothing here is authoritative: the server still refuses a
 * stale action. Gold affordability is deliberately left to the server.
 */

import {
  STACKACRES_BASE_CAP,
  STACKACRES_CATALOGUE,
  STACKACRES_LIVESTOCK,
  STACKACRES_MAX_EXTRA_CAP,
  isLivestock,
  isMarketLivestock,
  stackacresCapacityMaterials,
  stackacresCapacityPrice,
  type StackAcresStock,
} from "./catalogue";
import { stackacresStockOwnableOutright, stackacresStockPrice } from "./market";
import { isActiveStock } from "./scope";
import { requiresBedding, shelfFeedFor } from "./feeding";
import { inventoryQuantity, type StackAcresInventory } from "./inventory";
import type { StackAcresUnitSnapshot } from "./units";
import { isSectorUnlocked, sectorLabel, type SectorId } from "./sectors";
import { isHerdStock } from "./herd";
import { stockZone, stocksInZone } from "./world";
import type { ZoneId } from "./zones";

export type UnitRowAction =
  | { kind: "collect" }
  | { kind: "feed"; disabled: boolean; reason: string | null }
  | { kind: "water" }
  | { kind: "clear"; fee: number; disabled: boolean; reason: string | null }
  | { kind: "retire" }
  | { kind: "ship" }
  | { kind: "none" };

export function unitRowAction(
  unit: StackAcresUnitSnapshot,
  context: { feed: number; gold: number; shelfFeed?: StackAcresInventory },
): UnitRowAction {
  switch (unit.state) {
    case "ready":
      return isMarketLivestock(unit.stock) ? { kind: "ship" } : { kind: "collect" };
    case "hungry":
      return (context.feed < 1 && shelfFeedFor(unit.stock, context.shelfFeed ?? {}) < 1) ||
        (requiresBedding(unit.stock) && (context.shelfFeed?.straw ?? 0) < 1)
        ? {
            kind: "feed",
            disabled: true,
            reason: requiresBedding(unit.stock) && (context.shelfFeed?.straw ?? 0) < 1
              ? "No Straw bedding in the barn."
              : "No feed left in the barn.",
          }
        : { kind: "feed", disabled: false, reason: null };
    case "dry":
      return { kind: "water" };
    case "mucked": {
      const fee = unit.muckFee ?? 0;
      return context.gold < fee
        ? { kind: "clear", fee, disabled: true, reason: `Clearing costs ${fee.toLocaleString()} Gold.` }
        : { kind: "clear", fee, disabled: false, reason: null };
    }
    case "working":
      return unit.permanent ? { kind: "retire" } : { kind: "none" };
  }
}

export function occupiedCountFor(units: readonly StackAcresUnitSnapshot[], stock: StackAcresStock): number {
  return units.filter((u) => u.stock === stock).length;
}

export interface BuyOption {
  stock: StackAcresStock;
  label: string;
  owned: number;
  cap: number | null;
  atCap: boolean;
  seedCost: number;
  seedAfford: boolean;
  seedReason: string | null;
  outrightCost: number | null;
  expand: { cost: number; timber: { need: number; have: number } } | null;
}

export function buyOptionsForZone(
  zone: ZoneId,
  context: {
    units: readonly StackAcresUnitSnapshot[];
    gold: number;
    capacity: Readonly<Record<string, number>>;
    inventory?: StackAcresInventory;
  },
): BuyOption[] {
  return stocksInZone(zone).filter(isActiveStock).map((stock) => {
    const def = STACKACRES_CATALOGUE[stock];
    const extraSlots = context.capacity[stock] ?? 0;
    const cap = isLivestock(stock)
      ? STACKACRES_BASE_CAP + Math.max(0, Math.min(STACKACRES_MAX_EXTRA_CAP, extraSlots))
      : null;
    const owned = occupiedCountFor(context.units, stock);
    const atCap = cap !== null && owned >= cap;
    return {
      stock,
      label: def.label,
      owned,
      cap,
      atCap,
      seedCost: def.seedCost,
      seedAfford: !atCap && context.gold >= def.seedCost,
      seedReason: atCap
        ? "This pen is already full."
        : context.gold < def.seedCost
          ? `${def.label} seed costs ${def.seedCost.toLocaleString()} Gold.`
          : null,
      outrightCost: stackacresStockOwnableOutright(stock) ? stackacresStockPrice(stock) : null,
      expand:
        isLivestock(stock) && atCap && extraSlots < STACKACRES_MAX_EXTRA_CAP
          ? {
              cost: stackacresCapacityPrice(stock),
              timber: {
                need: stackacresCapacityMaterials(stock).reduce((total, material) => total + material.quantity, 0),
                have: inventoryQuantity(context.inventory ?? {}, "wood"),
              },
            }
          : null,
    };
  });
}

export interface LockedLivestock {
  stock: StackAcresStock;
  label: string;
  sector: SectorId;
  sectorLabel: string;
}

export function lockedLivestock(unlocked: readonly SectorId[]): LockedLivestock[] {
  return STACKACRES_LIVESTOCK.filter(isActiveStock)
    .filter((stock) => !isHerdStock(stock))
    .filter((stock) => !isSectorUnlocked(stockZone(stock), unlocked))
    .map((stock) => ({
      stock,
      label: STACKACRES_CATALOGUE[stock].label,
      sector: stockZone(stock),
      sectorLabel: sectorLabel(stockZone(stock)),
    }));
}
