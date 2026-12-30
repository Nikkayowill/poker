/**
 * What the shop and plant sheets show for one district. Nothing here is authoritative: the server still refuses a
 * stale action. Gold affordability is deliberately left to the server.
 */

import {
  STACKACRES_CATALOGUE,
  STACKACRES_LIVESTOCK,
  STACKACRES_MAX_EXTRA_CAP,
  isLivestock,
  isMarketLivestock,
  stackacresCapacityMaterials,
  stackacresCapacityPrice,
  type StackAcresStock,
} from "./catalogue";
import { animalRoom, barnComfort } from "./barn";
import { stackacresStockOwnableOutright, stackacresStockPrice } from "./market";
import { isActiveStock } from "./scope";
import { baseYieldQuantity, itemLabel, yieldItemOf } from "./items";
import { STRAW_SHORT, mealsLine, requiresBedding, shelfFeedFor } from "./feeding";
import { inventoryQuantity, type StackAcresInventory } from "./inventory";
import type { StackAcresUnitSnapshot } from "./units";
import { isSectorUnlocked, sectorLabel, type SectorId } from "./sectors";
import { isHerdStock } from "./herd";
import { stockZone, stocksInZone } from "./world";
import type { ZoneId } from "./zones";
import { stackacresUpkeepFee } from "./upkeep";

type UnitRowAction =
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
              ? STRAW_SHORT
              : "Hungry, and you have no feed. The General Store sells it.",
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
  /** "Gives 4 Eggs, ready 15 minutes after it moves in." Null for a crop. */
  gives: string | null;
  /** What it eats and how often. Null for a crop. */
  eats: string | null;
  /** What has to be built before one can move in, or null. */
  home: string | null;
  outrightCost: number | null;
  outrightReason: string | null;
  /** `feeRise` is what one more slot adds to the daily land fee, so it is seen before the Gold is spent. */
  expand: { cost: number; timber: { need: number; have: number }; feeRise: number } | null;
}

export function buyOptionsForZone(
  zone: ZoneId,
  context: {
    units: readonly StackAcresUnitSnapshot[];
    gold: number;
    capacity: Readonly<Record<string, number>>;
    inventory?: StackAcresInventory;
    /** `henHomeMissing` for this farm. */
    henHome?: string | null;
    /** Whether the Bigger Barn is built. */
    hasBarn?: boolean;
    /** The plots the land fee counts now (`upkeep.plots`). */
    upkeepPlots?: number;
  },
): BuyOption[] {
  return stocksInZone(zone).filter(isActiveStock).map((stock) => {
    const def = STACKACRES_CATALOGUE[stock];
    const extraSlots = context.capacity[stock] ?? 0;
    const cap = isLivestock(stock) ? animalRoom(extraSlots, context.hasBarn ?? false) : null;
    const owned = occupiedCountFor(context.units, stock);
    const atCap = cap !== null && owned >= cap;
    const outrightCost = stackacresStockOwnableOutright(stock) ? stackacresStockPrice(stock) : null;
    const why = (cost: number) =>
      atCap ? "No room for another" : context.gold < cost ? `Need ${(cost - context.gold).toLocaleString()} more Gold` : null;
    const good = isLivestock(stock) ? yieldItemOf(stock) : null;
    return {
      stock,
      label: def.label,
      owned,
      cap,
      atCap,
      seedCost: def.seedCost,
      seedAfford: why(def.seedCost) === null,
      seedReason: why(def.seedCost),
      gives: good && `Gives ${itemLabel(good, baseYieldQuantity(stock))}, ready ${readyIn(def.durationMs)} after it moves in.`,
      eats: mealsLine(stock, inventoryQuantity(context.inventory ?? {}, "straw"), barnComfort(context.hasBarn ?? false)),
      home: stock === "hen" ? (context.henHome ?? null) : null,
      outrightCost,
      outrightReason: outrightCost === null ? null : why(outrightCost),
      expand:
        isLivestock(stock) && atCap && extraSlots < STACKACRES_MAX_EXTRA_CAP
          ? {
              cost: stackacresCapacityPrice(stock),
              // Herd animals' room is not counted by the land fee (`unlockedPlotCount`).
              feeRise:
                isHerdStock(stock) || context.upkeepPlots === undefined
                  ? 0
                  : stackacresUpkeepFee(context.upkeepPlots + 1) - stackacresUpkeepFee(context.upkeepPlots),
              timber: {
                need: stackacresCapacityMaterials(stock).reduce((total, material) => total + material.quantity, 0),
                have: inventoryQuantity(context.inventory ?? {}, "wood"),
              },
            }
          : null,
    };
  });
}

function readyIn(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  return minutes < 60 ? `${minutes} minutes` : `${Math.round(minutes / 60)} hours`;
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
