/**
 * The Daily Farm Board: three objectives a day, drawn from work this farm can already do. Rewards stay near the
 * bottom of the earning ladder on purpose.
 */

import { hashString } from "@/lib/seeded-random";
import type { MachineKind } from "./machines";
import { untilNextExchangeDay } from "./exchange";
import { RECIPE_CATALOGUE, isRecipeId, type RecipeId } from "./recipes";
import type { FarmEvent } from "./farm-events";
import { objectiveAdvance, objectiveLabel, type FarmObjective } from "./farm-objectives";

type FarmBoardSlot = "easy" | "steady" | "long";

export const FARM_BOARD_SLOTS: readonly FarmBoardSlot[] = ["easy", "steady", "long"];

export type FarmBoardPeriodKind = "daily" | "weekly";

export function slotPeriodKind(slot: FarmBoardSlot): FarmBoardPeriodKind {
  return slot === "long" ? "weekly" : "daily";
}

export interface FarmBoardEntry {
  /** Stored, and the reward ledger's key is built from it, so renaming one is a migration, not an edit. */
  readonly code: string;
  readonly slot: FarmBoardSlot;
  readonly objective: FarmObjective;
  readonly goldReward: number;
  readonly influenceReward: number;
  readonly needs: FarmBoardRequirement;
}

type FarmBoardRequirement =
  | { readonly kind: "none" }
  | { readonly kind: "crops" }
  | { readonly kind: "collects" }
  | { readonly kind: "feeds" }
  | { readonly kind: "machine"; readonly machine: MachineKind }
  | { readonly kind: "recipe"; readonly recipe: RecipeId };

export interface FarmBoardFacts {
  readonly machines: readonly MachineKind[];
  readonly hasCrops: boolean;
  /** Keeps an animal that gives something. Hogs and steers are only ever sold. */
  readonly collects: boolean;
  /** Keeps an animal the player feeds. The Feed Silo feeds everything but hogs and steers. */
  readonly feedsByHand: boolean;
}

const NONE: FarmBoardRequirement = { kind: "none" };
const CROPS: FarmBoardRequirement = { kind: "crops" };
const ANIMALS_TO_COLLECT_FROM: FarmBoardRequirement = { kind: "collects" };
const ANIMALS_TO_FEED: FarmBoardRequirement = { kind: "feeds" };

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
  { code: "easy_collect_2", slot: "easy", objective: { kind: "collect-livestock", target: 2 }, goldReward: EASY_GOLD, influenceReward: EASY_INFLUENCE, needs: ANIMALS_TO_COLLECT_FROM },

  { code: "steady_chop_12", slot: "steady", objective: { kind: "chop", target: 12 }, goldReward: STEADY_GOLD, influenceReward: STEADY_INFLUENCE, needs: NONE },
  { code: "steady_mine_10", slot: "steady", objective: { kind: "mine", target: 10 }, goldReward: STEADY_GOLD, influenceReward: STEADY_INFLUENCE, needs: NONE },
  { code: "steady_fish_3", slot: "steady", objective: { kind: "fish", target: 3 }, goldReward: STEADY_GOLD, influenceReward: STEADY_INFLUENCE, needs: NONE },
  { code: "steady_harvest_10", slot: "steady", objective: { kind: "harvest-any-crop", target: 10 }, goldReward: STEADY_GOLD, influenceReward: STEADY_INFLUENCE, needs: CROPS },
  { code: "steady_feed_4", slot: "steady", objective: { kind: "feed", target: 4 }, goldReward: STEADY_GOLD, influenceReward: STEADY_INFLUENCE, needs: ANIMALS_TO_FEED },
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

const BY_CODE: Readonly<Record<string, FarmBoardEntry>> = Object.fromEntries(
  FARM_BOARD_POOL.map((entry) => [entry.code, entry]),
);

export function farmBoardEntry(code: string): FarmBoardEntry | null {
  return BY_CODE[code] ?? null;
}

/** Bread takes an Oven, and the Feed Grinder for its Flour. */
function canMake(id: RecipeId, machines: readonly MachineKind[]): boolean {
  const { machine, inputs } = RECIPE_CATALOGUE[id];
  return machines.includes(machine) && inputs.every(({ item }) => !isRecipeId(item) || canMake(item, machines));
}

function farmBoardRequirementMet(need: FarmBoardRequirement, facts: FarmBoardFacts): boolean {
  switch (need.kind) {
    case "none":
      return true;
    case "crops":
      return facts.hasCrops;
    case "collects":
      return facts.collects;
    case "feeds":
      return facts.feedsByHand;
    case "machine":
      return facts.machines.includes(need.machine);
    case "recipe":
      return canMake(need.recipe, facts.machines);
  }
}

export function eligibleFarmBoardEntries(facts: FarmBoardFacts): readonly FarmBoardEntry[] {
  return FARM_BOARD_POOL.filter((entry) => farmBoardRequirementMet(entry.needs, facts));
}

/** A hash, not a random number generator: the draw must match the stored row for the same (profile, period, slot). */
export function drawFarmBoardSlot(
  slot: FarmBoardSlot,
  profileId: string,
  periodStart: string,
  facts: FarmBoardFacts,
): FarmBoardEntry | null {
  const candidates = eligibleFarmBoardEntries(facts).filter((entry) => entry.slot === slot);
  if (candidates.length === 0) return null;
  return candidates[hashString(`${profileId}:${periodStart}:${slot}`) % candidates.length];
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
function farmBoardProgress(entry: FarmBoardEntry, count: number): number {
  return Math.min(entry.objective.target, Math.max(0, count));
}

function farmBoardComplete(entry: FarmBoardEntry, count: number): boolean {
  return count >= entry.objective.target;
}

export function advanceFarmBoard(
  board: StoredFarmBoard,
  events: readonly FarmEvent[],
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

type FarmBoardClaimRefusal = "unknown" | "unfinished" | "already-claimed";

type FarmBoardClaim =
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

/** A finished job that is not claimed is lost when the board changes, so the board says when that is. */
export function boardChangesLine(lines: readonly Pick<FarmBoardLine, "slot" | "periodEnd">[], now: Date): string | null {
  if (lines.length === 0) return null;
  const weekly = lines.find((line) => line.slot === "long");
  const days = weekly ? Math.ceil((Date.parse(weekly.periodEnd) - now.getTime()) / 86_400_000) : 0;
  const daily = `Today's jobs change in ${untilNextExchangeDay(now)}`;
  const both = days > 1 ? `${daily}, and this week's in ${days} real days` : weekly ? `Every job changes in ${untilNextExchangeDay(now)}` : daily;
  return `${both}. Take your Gold before then, or it's gone.`;
}

export function sortFarmBoardLines(lines: readonly FarmBoardLine[]): readonly FarmBoardLine[] {
  return [...lines].sort((a, b) => FARM_BOARD_SLOTS.indexOf(a.slot) - FARM_BOARD_SLOTS.indexOf(b.slot));
}
