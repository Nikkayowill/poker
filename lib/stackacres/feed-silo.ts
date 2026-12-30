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
import { stackacresExchangeDay } from "./exchange";
import { effectiveStackAcresCycle, hungerWindowMs, type StackAcresUnitSnapshot } from "./units";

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

/** What keeps the Silo from feeding one of these now, or null when nothing does. */
type SiloShort = "feeds" | "straw" | "feed";

const SHORT_WORDS: Readonly<Record<SiloShort, string>> = {
  feeds: `it only gives ${FEED_SILO_DAILY_FEEDS} feeds a day`,
  straw: "the barn is short of straw",
  feed: "the barn is short of feed",
};

type SiloAnimal = Pick<StackAcresUnitSnapshot, "id" | "stock" | "state" | "startedAt" | "readyAt" | "hungryAt" | "life">;

export interface SiloStores {
  readonly inventory: StackAcresInventory;
  readonly feed: number;
  /** Feeds it has left to give today. */
  readonly feedsLeft: number;
}

function siloFeeds(unit: SiloAnimal): boolean {
  return unit.hungryAt !== null && !unit.life?.idle && !isMarketLivestock(unit.stock);
}

function shortOf(stock: StackAcresStock, { inventory, feed, feedsLeft }: SiloStores): SiloShort | null {
  if (feedsLeft <= 0) return "feeds";
  if (requiresBedding(stock) && (inventory.straw ?? 0) < 1) return "straw";
  return feed < 1 && siloFeedOrder(stock).every((item) => (inventory[item] ?? 0) < 1) ? "feed" : null;
}

const animalCount = (many: number) => `${many} ${many === 1 ? "animal" : "animals"}`;

/** Said as the farm opens: what it fed while the player was out, and who it could not. Null with nothing to say. */
export function siloReport(served: number, units: readonly SiloAnimal[], stores: SiloStores): string | null {
  const hungry = units.filter((unit) => unit.state === "hungry" && siloFeeds(unit));
  const why = hungry.map((unit) => shortOf(unit.stock, stores)).find((short) => short !== null);
  const fed = served > 0 ? `The Feed Silo fed your animals ${served === 1 ? "once" : `${served} times`} while you were out.` : null;
  if (!why) return fed;
  const missed = `couldn't feed ${animalCount(hungry.length)}: ${SHORT_WORDS[why]}.`;
  return fed ? `${fed} It ${missed}` : `The Feed Silo ${missed}`;
}

/**
 * Whether it could see every batch through if the player left now, by the same plan it feeds by. It feeds as they
 * come back, on that day's allowance.
 */
export function siloOutlook(units: readonly SiloAnimal[], stores: SiloStores, now: Date, comfort: number): string | null {
  const nowMs = now.getTime();
  const animals: SiloUnit[] = [];
  let endMs = nowMs;
  for (const unit of units) {
    const catalogueHungerMs = STACKACRES_CATALOGUE[unit.stock].hungerMs;
    if (!siloFeeds(unit) || unit.state === "ready" || catalogueHungerMs === null) continue;
    const hungryMs = Date.parse(unit.hungryAt!);
    // One hungry now is fed as they leave, and its batch waits for the time it lost.
    const lostMs = Math.max(0, nowMs - hungryMs);
    const readyMs = Date.parse(unit.readyAt) + lostMs;
    if (!Number.isFinite(readyMs)) continue;
    animals.push({
      id: unit.id,
      stock: unit.stock,
      status: "working",
      startedAt: unit.startedAt,
      readyAt: new Date(readyMs).toISOString(),
      lastFedAt: new Date(hungryMs + lostMs - hungerWindowMs(catalogueHungerMs, comfort)).toISOString(),
    });
    endMs = Math.max(endMs, readyMs);
  }
  if (animals.length === 0) return null;

  const end = new Date(endMs);
  const sameDay = stackacresExchangeDay(end) === stackacresExchangeDay(now);
  const budget = sameDay ? stores.feedsLeft : FEED_SILO_DAILY_FEEDS;
  const plan = planSiloFeeding(animals, stores.inventory, stores.feed, budget, end, now, comfort);
  const lastFed = new Map(plan.feedings.map((feeding) => [feeding.unitId, Date.parse(feeding.fedAts.at(-1)!)]));
  const short = animals.filter((unit) => {
    const fedMs = Math.max(lastFed.get(unit.id) ?? 0, Date.parse(unit.lastFedAt!));
    return fedMs + hungerWindowMs(STACKACRES_CATALOGUE[unit.stock].hungerMs!, comfort) < Date.parse(unit.readyAt);
  });
  if (short.length === 0) return "If you left now, it could feed everyone until their produce is ready.";
  const beddingUsed = plan.feedings.reduce((used, { unitId, sources }) => {
    const unit = animals.find((animal) => animal.id === unitId);
    return used + (unit && requiresBedding(unit.stock) ? sources.length : 0);
  }, 0);
  const why: SiloShort = plan.servings >= budget ? "feeds"
    : short.some((unit) => requiresBedding(unit.stock)) && beddingUsed >= (stores.inventory.straw ?? 0) ? "straw" : "feed";
  return `If you left now, ${animalCount(short.length)} would go hungry: ${SHORT_WORDS[why]}.`;
}
