/**
 * The Daily Farm Board: three objectives a day, drawn from work this farm can already do. Rewards stay near the
 * bottom of the earning ladder on purpose.
 */

import type { MachineKind } from "./machines";
import { RECIPE_CATALOGUE, type RecipeId } from "./recipes";
import type { StoryEvent } from "./story/events";
import { objectiveAdvance, objectiveLabel, type StoryObjective } from "./story/quests";

export type FarmBoardSlot = "easy" | "steady" | "long";

export const FARM_BOARD_SLOTS: readonly FarmBoardSlot[] = ["easy", "steady", "long"];

export type FarmBoardPeriodKind = "daily" | "weekly";

export function slotPeriodKind(slot: FarmBoardSlot): FarmBoardPeriodKind {
  return slot === "long" ? "weekly" : "daily";
}

export interface FarmBoardEntry {
  /** Stored, and the reward ledger's key is built from it, so renaming one is a migration, not an edit. */
  readonly code: string;
  readonly slot: FarmBoardSlot;
  readonly objective: StoryObjective;
  readonly goldReward: number;
  readonly influenceReward: number;
  readonly needs: FarmBoardRequirement;
}

export type FarmBoardRequirement =
  | { readonly kind: "none" }
  | { readonly kind: "crops" }
  | { readonly kind: "livestock" }
  | { readonly kind: "machine"; readonly machine: MachineKind }
  | { readonly kind: "recipe"; readonly recipe: RecipeId };

export interface FarmBoardFacts {
  readonly machines: readonly MachineKind[];
  readonly hasCrops: boolean;
  readonly hasLivestock: boolean;
}

const NONE: FarmBoardRequirement = { kind: "none" };
const CROPS: FarmBoardRequirement = { kind: "crops" };
const LIVESTOCK: FarmBoardRequirement = { kind: "livestock" };

function recipe(id: RecipeId): FarmBoardRequirement {
  return { kind: "recipe", recipe: id };
}

const EASY_GOLD = 60;
const EASY_INFLUENCE = 2;
const STEADY_GOLD = 180;
const STEADY_INFLUENCE = 6;
const LONG_GOLD = 900;
const LONG_INFLUENCE = 30;

export const FARM_BOARD_POOL: readonly FarmBoardEntry[] = [
  { code: "easy_chop_3", slot: "easy", objective: { kind: "chop", target: 3 }, goldReward: EASY_GOLD, influenceReward: EASY_INFLUENCE, needs: NONE },
  { code: "easy_mine_3", slot: "easy", objective: { kind: "mine", target: 3 }, goldReward: EASY_GOLD, influenceReward: EASY_INFLUENCE, needs: NONE },
  { code: "easy_forage_2", slot: "easy", objective: { kind: "forage", target: 2 }, goldReward: EASY_GOLD, influenceReward: EASY_INFLUENCE, needs: NONE },
  { code: "easy_fish_1", slot: "easy", objective: { kind: "fish", target: 1 }, goldReward: EASY_GOLD, influenceReward: EASY_INFLUENCE, needs: NONE },
  { code: "easy_visit_ray", slot: "easy", objective: { kind: "reach-place", place: "ray_porch", target: 1 }, goldReward: EASY_GOLD, influenceReward: EASY_INFLUENCE, needs: NONE },
  { code: "easy_harvest_3", slot: "easy", objective: { kind: "harvest-any-crop", target: 3 }, goldReward: EASY_GOLD, influenceReward: EASY_INFLUENCE, needs: CROPS },
  { code: "easy_water_5", slot: "easy", objective: { kind: "water", target: 5 }, goldReward: EASY_GOLD, influenceReward: EASY_INFLUENCE, needs: CROPS },
  { code: "easy_collect_2", slot: "easy", objective: { kind: "collect-livestock", target: 2 }, goldReward: EASY_GOLD, influenceReward: EASY_INFLUENCE, needs: LIVESTOCK },

  { code: "steady_chop_12", slot: "steady", objective: { kind: "chop", target: 12 }, goldReward: STEADY_GOLD, influenceReward: STEADY_INFLUENCE, needs: NONE },
  { code: "steady_mine_10", slot: "steady", objective: { kind: "mine", target: 10 }, goldReward: STEADY_GOLD, influenceReward: STEADY_INFLUENCE, needs: NONE },
  { code: "steady_fish_3", slot: "steady", objective: { kind: "fish", target: 3 }, goldReward: STEADY_GOLD, influenceReward: STEADY_INFLUENCE, needs: NONE },
  { code: "steady_harvest_10", slot: "steady", objective: { kind: "harvest-any-crop", target: 10 }, goldReward: STEADY_GOLD, influenceReward: STEADY_INFLUENCE, needs: CROPS },
  { code: "steady_feed_4", slot: "steady", objective: { kind: "feed", target: 4 }, goldReward: STEADY_GOLD, influenceReward: STEADY_INFLUENCE, needs: LIVESTOCK },
  { code: "steady_flour_2", slot: "steady", objective: { kind: "process", recipe: "flour", target: 2 }, goldReward: STEADY_GOLD, influenceReward: STEADY_INFLUENCE, needs: recipe("flour") },
  { code: "steady_bread_1", slot: "steady", objective: { kind: "process", recipe: "bread", target: 1 }, goldReward: STEADY_GOLD, influenceReward: STEADY_INFLUENCE, needs: recipe("bread") },
  { code: "steady_stew_1", slot: "steady", objective: { kind: "process", recipe: "stew", target: 1 }, goldReward: STEADY_GOLD, influenceReward: STEADY_INFLUENCE, needs: recipe("stew") },

  { code: "long_chop_60", slot: "long", objective: { kind: "chop", target: 60 }, goldReward: LONG_GOLD, influenceReward: LONG_INFLUENCE, needs: NONE },
  { code: "long_fish_15", slot: "long", objective: { kind: "fish", target: 15 }, goldReward: LONG_GOLD, influenceReward: LONG_INFLUENCE, needs: NONE },
  { code: "long_mine_45", slot: "long", objective: { kind: "mine", target: 45 }, goldReward: LONG_GOLD, influenceReward: LONG_INFLUENCE, needs: NONE },
  { code: "long_harvest_60", slot: "long", objective: { kind: "harvest-any-crop", target: 60 }, goldReward: LONG_GOLD, influenceReward: LONG_INFLUENCE, needs: CROPS },
  { code: "long_contracts_3", slot: "long", objective: { kind: "contracts", target: 3 }, goldReward: LONG_GOLD, influenceReward: LONG_INFLUENCE, needs: recipe("flour") },
  { code: "long_flour_12", slot: "long", objective: { kind: "process", recipe: "flour", target: 12 }, goldReward: LONG_GOLD, influenceReward: LONG_INFLUENCE, needs: recipe("flour") },
];

export const FARM_BOARD_MAX_GOLD = EASY_GOLD + STEADY_GOLD + LONG_GOLD;

const BY_CODE: Readonly<Record<string, FarmBoardEntry>> = Object.fromEntries(
  FARM_BOARD_POOL.map((entry) => [entry.code, entry]),
);

export function farmBoardEntry(code: string): FarmBoardEntry | null {
  return BY_CODE[code] ?? null;
}

export function farmBoardRequirementMet(need: FarmBoardRequirement, facts: FarmBoardFacts): boolean {
  switch (need.kind) {
    case "none":
      return true;
    case "crops":
      return facts.hasCrops;
    case "livestock":
      return facts.hasLivestock;
    case "machine":
      return facts.machines.includes(need.machine);
    case "recipe":
      return facts.machines.includes(RECIPE_CATALOGUE[need.recipe].machine);
  }
}

export function eligibleFarmBoardEntries(facts: FarmBoardFacts): readonly FarmBoardEntry[] {
  return FARM_BOARD_POOL.filter((entry) => farmBoardRequirementMet(entry.needs, facts));
}

/** A hash, not a random number generator: the draw must match the stored row for the same (profile, period, slot). */
function hash(seed: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    value ^= seed.charCodeAt(i);
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value >>> 0;
}

export function drawFarmBoardSlot(
  slot: FarmBoardSlot,
  profileId: string,
  periodStart: string,
  facts: FarmBoardFacts,
): FarmBoardEntry | null {
  const candidates = eligibleFarmBoardEntries(facts).filter((entry) => entry.slot === slot);
  if (candidates.length === 0) return null;
  return candidates[hash(`${profileId}:${periodStart}:${slot}`) % candidates.length];
}

export function drawFarmBoardCodes(
  periodKind: FarmBoardPeriodKind,
  profileId: string,
  periodStart: string,
  facts: FarmBoardFacts,
): readonly string[] {
  return FARM_BOARD_SLOTS.filter((slot) => slotPeriodKind(slot) === periodKind)
    .map((slot) => drawFarmBoardSlot(slot, profileId, periodStart, facts))
    .filter((entry): entry is FarmBoardEntry => entry !== null)
    .map((entry) => entry.code);
}

/** One period's row. */
export interface StoredFarmBoard {
  readonly codes: readonly string[];
  readonly counts: readonly number[];
  readonly claimed: readonly string[];
}

export function freshFarmBoard(codes: readonly string[]): StoredFarmBoard {
  return { codes, counts: codes.map(() => 0), claimed: [] };
}

/** How far along one code is against its own target. */
export function farmBoardProgress(entry: FarmBoardEntry, count: number): number {
  return Math.min(entry.objective.target, Math.max(0, count));
}

export function farmBoardComplete(entry: FarmBoardEntry, count: number): boolean {
  return count >= entry.objective.target;
}

export function advanceFarmBoard(
  board: StoredFarmBoard,
  events: readonly StoryEvent[],
): StoredFarmBoard {
  if (events.length === 0) return board;

  let changed = false;
  const counts = board.codes.map((code, i) => {
    const current = board.counts[i] ?? 0;
    const entry = farmBoardEntry(code);
    if (!entry || farmBoardComplete(entry, current)) return current;

    const delta = events.reduce((sum, event) => sum + objectiveAdvance(entry.objective, event), 0);
    if (delta <= 0) return current;

    const next = farmBoardProgress(entry, current + delta);
    if (next === current) return current;
    changed = true;
    return next;
  });

  if (!changed) return board;
  return { ...board, counts };
}

export type FarmBoardClaimRefusal = "unknown" | "unfinished" | "already-claimed";

export type FarmBoardClaim =
  | { readonly ok: true; readonly board: StoredFarmBoard; readonly entry: FarmBoardEntry }
  | { readonly ok: false; readonly refusal: FarmBoardClaimRefusal };

export function claimFarmBoard(board: StoredFarmBoard, code: string): FarmBoardClaim {
  const index = board.codes.indexOf(code);
  const entry = index === -1 ? null : farmBoardEntry(code);
  if (!entry) return { ok: false, refusal: "unknown" };
  if (board.claimed.includes(code)) return { ok: false, refusal: "already-claimed" };
  if (!farmBoardComplete(entry, board.counts[index] ?? 0)) return { ok: false, refusal: "unfinished" };
  return { ok: true, board: { ...board, claimed: [...board.claimed, code] }, entry };
}

export interface FarmBoardLine {
  readonly code: string;
  readonly slot: FarmBoardSlot;
  readonly label: string;
  readonly progress: number;
  readonly target: number;
  readonly goldReward: number;
  readonly influenceReward: number;
  readonly complete: boolean;
  readonly claimed: boolean;
  readonly claimable: boolean;
  readonly periodEnd: string;
}

export interface FarmBoardView {
  readonly lines: readonly FarmBoardLine[];
}

export function farmBoardLines(
  board: StoredFarmBoard,
  periodEnd: string,
): readonly FarmBoardLine[] {
  return board.codes.flatMap((code, i) => {
    const entry = farmBoardEntry(code);
    if (!entry) return [];
    const count = farmBoardProgress(entry, board.counts[i] ?? 0);
    const complete = farmBoardComplete(entry, count);
    const claimed = board.claimed.includes(code);
    return [
      {
        code,
        slot: entry.slot,
        label: objectiveLabel(entry.objective),
        progress: count,
        target: entry.objective.target,
        goldReward: entry.goldReward,
        influenceReward: entry.influenceReward,
        complete,
        claimed,
        claimable: complete && !claimed,
        periodEnd,
      },
    ];
  });
}

export function sortFarmBoardLines(lines: readonly FarmBoardLine[]): readonly FarmBoardLine[] {
  return [...lines].sort((a, b) => FARM_BOARD_SLOTS.indexOf(a.slot) - FARM_BOARD_SLOTS.indexOf(b.slot));
}
