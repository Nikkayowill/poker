/**
 * The Feed Silo feeds a hungry animal from the barn as of the moment it went hungry, so its clock loses no time.
 * One already hungry when the Silo was built is fed as of the build, and loses the time before it as by hand.
 * The server runs it only inside a write, and off the stored row, not `effectiveStackAcresCycle`.
 */

import { STACKACRES_CATALOGUE, isMarketLivestock, type StackAcresStock } from "./catalogue";
import {
  requiresBedding,
  servingBonusEggs,
  servingBonusWeight,
  shelfFeedLeft,
  shelfFeedOrder,
  type ServingSource,
  type ShelfFeedItem,
} from "./feeding";
import type { StackAcresInventory } from "./inventory";
import { effectiveStackAcresCycle, hungerWindowMs } from "./units";

/** Kept in step by hand with the `homestead_machines_auto_feeds_check` constraint. */
export const FEED_SILO_DAILY_FEEDS = 48;

interface SiloCounter {
  autoFeedDay: string | null;
  autoFeeds: number;
}

export function siloFeedsUsed(counter: SiloCounter, day: string): number {
  return counter.autoFeedDay === day ? counter.autoFeeds : 0;
}

export function siloFeedsLeft(counter: SiloCounter, day: string): number {
  return Math.max(0, FEED_SILO_DAILY_FEEDS - siloFeedsUsed(counter, day));
}

export function siloFeedOrder(stock: StackAcresStock): readonly ShelfFeedItem[] {
  return shelfFeedOrder(stock).filter((item) => servingBonusEggs(item) === 0 && servingBonusWeight(stock, item) === 0);
}

export interface SiloUnit {
  id: string;
  stock: StackAcresStock;
  status: string;
  lastFedAt: string | null;
  startedAt: string;
  readyAt: string;
}

interface SiloFeeding {
  unitId: string;
  sources: ServingSource[];
  fedAts: string[];
  /** Only for an animal hungry before the Silo was built. `startedAt` is null unless spoiled cycles were skipped. */
  clock?: { startedAt: string | null; readyAt: string };
}

interface SiloPlan {
  feedings: SiloFeeding[];
  servings: number;
  shelfUsed: Partial<Record<ShelfFeedItem, number>>;
  feedUsed: number;
}

function nextServingMs(lastFedMs: number, hungerMs: number, readyMs: number, nowMs: number): number | null {
  const hungryMs = lastFedMs + hungerMs;
  if (hungryMs > nowMs) return null;
  if (hungryMs < readyMs) return hungryMs;
  return hungryMs + Math.floor((nowMs - hungryMs) / hungerMs) * hungerMs;
}

interface PlanState {
  unit: SiloUnit;
  hungerMs: number;
  readyMs: number;
  lastFedMs: number;
  sources: ServingSource[];
  fedAts: string[];
  clock?: SiloFeeding["clock"];
  stopped: boolean;
}

export function planSiloFeeding(
  units: readonly SiloUnit[],
  inventory: StackAcresInventory,
  feed: number,
  budget: number,
  now: Date,
  /** When the Silo was built. */
  builtAt: Date,
  comfort = 1,
): SiloPlan {
  const nowMs = now.getTime();
  const builtMs = builtAt.getTime();
  const left = shelfFeedLeft(inventory);
  let beddingLeft = Math.max(0, inventory.straw ?? 0);
  let feedLeft = Math.max(0, feed);
  let budgetLeft = Math.max(0, budget);
  const shelfUsed: Partial<Record<ShelfFeedItem, number>> = {};

  const states: PlanState[] = [];
  for (const unit of units) {
    if (isMarketLivestock(unit.stock)) continue;
    const catalogueHungerMs = STACKACRES_CATALOGUE[unit.stock].hungerMs;
    const hungerMs = catalogueHungerMs === null ? null : hungerWindowMs(catalogueHungerMs, comfort);
    if (unit.status !== "working" || hungerMs === null || hungerMs <= 0 || !unit.lastFedAt) continue;
    const lastFedMs = Date.parse(unit.lastFedAt);
    const readyMs = Date.parse(unit.readyAt);
    if (!Number.isFinite(lastFedMs) || !Number.isFinite(readyMs)) continue;
    const state: PlanState = { unit, hungerMs, readyMs, lastFedMs, sources: [], fedAts: [], stopped: false };
    if (lastFedMs + hungerMs < builtMs) {
      const cycle = effectiveStackAcresCycle(unit, builtAt, comfort);
      const cycleFedMs = Date.parse(cycle.lastFedAt ?? unit.lastFedAt);
      const starvedMs = Math.max(0, builtMs - (cycleFedMs + hungerMs));
      state.lastFedMs = cycleFedMs + starvedMs;
      state.readyMs = Date.parse(cycle.readyAt) + starvedMs;
      state.clock = {
        startedAt: cycle.startedAt === unit.startedAt ? null : cycle.startedAt,
        readyAt: new Date(state.readyMs).toISOString(),
      };
    }
    states.push(state);
  }

  let servings = 0;
  while (budgetLeft > 0) {
    let next: PlanState | null = null;
    let nextMs = Infinity;
    for (const state of states) {
      if (state.stopped) continue;
      const at = nextServingMs(state.lastFedMs, state.hungerMs, state.readyMs, nowMs);
      if (at === null) {
        state.stopped = true;
      } else if (at < nextMs) {
        next = state;
        nextMs = at;
      }
    }
    if (!next) break;
    const needsBedding = requiresBedding(next.unit.stock);
    if (needsBedding && beddingLeft === 0) {
      next.stopped = true;
      continue;
    }

    const shelfItem = siloFeedOrder(next.unit.stock).find((item) => left[item] > 0);
    let source: ServingSource;
    if (shelfItem) {
      left[shelfItem] -= 1;
      shelfUsed[shelfItem] = (shelfUsed[shelfItem] ?? 0) + 1;
      source = shelfItem;
    } else if (feedLeft > 0) {
      feedLeft -= 1;
      source = "feed";
    } else {
      next.stopped = true;
      continue;
    }
    if (needsBedding) beddingLeft -= 1;
    next.sources.push(source);
    next.fedAts.push(new Date(nextMs).toISOString());
    next.lastFedMs = nextMs;
    budgetLeft -= 1;
    servings += 1;
  }

  return {
    feedings: states
      .filter((state) => state.sources.length > 0)
      .map((state) => ({ unitId: state.unit.id, sources: state.sources, fedAts: state.fedAts, ...(state.clock ? { clock: state.clock } : {}) })),
    servings,
    shelfUsed,
    feedUsed: Math.max(0, feed) - feedLeft,
  };
}
