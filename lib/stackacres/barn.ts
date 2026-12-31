/**
 * The barn routine. Care pays extra produce, never Gold. Offline time is derived from the last tended day plus a
 * count, so nothing runs while the player is away.
 */

import { hashString } from "@/lib/seeded-random";
import { STACKACRES_CATALOGUE, capFor, isLivestock, isMarketLivestock, type StackAcresStock } from "./catalogue";
import { stackacresExchangeDay } from "./exchange";
import type { StackAcresUnitRow } from "./units";

export const CARE_STREAK_CAP = 30;

/** The economic cap: a hard clamp, because a cycle that straddles a UTC rollover could see two tends. */
export const CARE_BONUS_CAP = 2;

export function careYieldBonus(streak: number): number {
  if (streak >= 7) return 2;
  if (streak >= 3) return 1;
  return 0;
}

export const BARN_COMFORT_MULTIPLIER = 1.5;

export const BARN_CAPACITY_BONUS = 2;

/** How many of one kind a farm has room for. The shop and the server must agree. */
export function animalRoom(extraSlots: number, hasBarn: boolean): number {
  return capFor(extraSlots) + (hasBarn ? BARN_CAPACITY_BONUS : 0);
}

export function barnComfort(hasBarn: boolean): number {
  return hasBarn ? BARN_COMFORT_MULTIPLIER : 1;
}

/**
 * How long an animal goes between meals, or null for a crop. Hogs and steers gain weight by the meal, so the Barn
 * leaves their meal times alone: longer gaps would only make them lighter.
 */
export function hungerWindowMs(stock: StackAcresStock, comfort: number): number | null {
  const { hungerMs } = STACKACRES_CATALOGUE[stock];
  if (hungerMs === null || !Number.isFinite(comfort) || comfort <= 1 || isMarketLivestock(stock)) return hungerMs;
  return Math.round(hungerMs * comfort);
}

/** Derived from the unit id so the browser and the server always give the same name. */
const HEN_NAMES = [
  "Clover", "Pip", "Nugget", "Maple", "Biscuit", "Dot", "Poppy", "Sunny",
  "Wren", "Pebble", "Hazel", "Ginger", "Mabel", "Olive", "Juniper", "Fig",
] as const;

const SHEEP_NAMES = [
  "Wooly", "Cloud", "Thistle", "Barnaby", "Marshmallow", "Pudding", "Bramble", "Willow",
  "Tuft", "Snowdrop", "Comet", "Mossy", "Bumble", "Pilgrim", "Shadow", "Fern",
] as const;

const CATTLE_NAMES = [
  "Bessie", "Clementine", "Rosie", "Buttercup", "Daisy", "Nell", "Primrose", "Marigold",
  "Bluebell", "Hattie", "Winnie", "Agnes", "Constance", "Dorothy", "Edith", "Florence",
] as const;

const HOG_NAMES = [
  "Porky", "Truffle", "Hamlet", "Rosie", "Biscuit", "Peanut", "Wilbur", "Clover",
  "Muddy", "Pickles", "Dumpling", "Sprout", "Button", "Taffy", "Spud", "Waddles",
] as const;

const STEER_NAMES = [
  "Duke", "Rusty", "Buck", "Tex", "Boots", "Moose", "Chester", "Rocky",
  "Buster", "Dusty", "Bandit", "Tank", "Ranger", "Copper", "Gus", "Jasper",
] as const;

const NAME_POOLS: Readonly<Record<string, readonly string[]>> = {
  hen: HEN_NAMES,
  pig: SHEEP_NAMES,
  cattle: CATTLE_NAMES,
  hog: HOG_NAMES,
  steer: STEER_NAMES,
};

export function animalNameFor(unitId: string, stock: StackAcresStock): string {
  const pool = NAME_POOLS[stock];
  if (!pool || !isLivestock(stock)) return "";
  return pool[hashString(unitId) % pool.length];
}

/** What to call this animal: the name its player gave it, or the one it came with. */
export function unitName(unit: Pick<StackAcresUnitRow, "id" | "stock" | "life">): string {
  return unit.life?.name ?? animalNameFor(unit.id, unit.stock);
}

/**
 * An id for a new animal whose first name nobody else on the farm has. The name comes from the id, so a taken one
 * means another id. With every name in use, two share one.
 */
export function newAnimalId(stock: StackAcresStock, farm: readonly Pick<StackAcresUnitRow, "id" | "stock" | "life">[], makeId: () => string): string {
  const taken = new Set(farm.filter((unit) => isLivestock(unit.stock)).map(unitName));
  let id = makeId();
  for (let tries = 0; tries < 200 && taken.has(animalNameFor(id, stock)); tries += 1) id = makeId();
  return id;
}

/** One animal's stored care, as it sits on the unit row. */
export interface AnimalCare {
  caredOn: string | null;
  careStreak: number;
  careBonus: number;
}

export function freshAnimalCare(): AnimalCare {
  return { caredOn: null, careStreak: 0, careBonus: 0 };
}

export function hasCaredToday(care: AnimalCare, today: string): boolean {
  return care.caredOn === today;
}

function previousDay(today: string): string {
  const parsed = Date.parse(`${today}T00:00:00.000Z`);
  if (!Number.isFinite(parsed)) return "";
  return stackacresExchangeDay(new Date(parsed - 24 * 60 * 60 * 1000));
}

export function careStreakAfter(care: AnimalCare, today: string): number {
  if (care.caredOn === previousDay(today)) {
    return Math.min(CARE_STREAK_CAP, care.careStreak + 1);
  }
  return 1;
}

export function applyCare(care: AnimalCare, today: string): AnimalCare {
  const careStreak = careStreakAfter(care, today);
  return {
    caredOn: today,
    careStreak,
    careBonus: Math.min(CARE_BONUS_CAP, care.careBonus + careYieldBonus(careStreak)),
  };
}

export function liveCareStreak(care: AnimalCare, today: string): number {
  if (care.caredOn === today || care.caredOn === previousDay(today)) return care.careStreak;
  return 0;
}

export type BarnStatus = "away" | "producing" | "hungry" | "needs-attention" | "content";

const ATTENTION_LEAD_MS = 5 * 60 * 1000;

interface BarnAnimalInput {
  state: "working" | "hungry" | "dry" | "ready" | "mucked";
  hungryAt: string | null;
  care: AnimalCare;
  away?: string | null;
}

export function barnStatusFor(animal: BarnAnimalInput, now: Date, today: string): BarnStatus {
  if (animal.away) return "away";
  if (animal.state === "ready") return "producing";
  if (animal.state === "hungry") return "hungry";
  if (!hasCaredToday(animal.care, today)) return "needs-attention";
  const hungryAt = animal.hungryAt ? Date.parse(animal.hungryAt) : NaN;
  if (Number.isFinite(hungryAt) && hungryAt - now.getTime() <= ATTENTION_LEAD_MS) {
    return "needs-attention";
  }
  return "content";
}

type AnimalMood = "unhappy" | "restless" | "settled" | "happy" | "thriving";

export function animalMoodFor(animal: BarnAnimalInput, today: string): AnimalMood {
  if (animal.state === "hungry") return "unhappy";
  const streak = liveCareStreak(animal.care, today);
  if (!hasCaredToday(animal.care, today)) return streak >= 3 ? "settled" : "restless";
  if (streak >= 7) return "thriving";
  if (streak >= 3) return "happy";
  return "settled";
}

export const MOOD_LABELS: Readonly<Record<AnimalMood, string>> = {
  unhappy: "Unhappy",
  restless: "Restless",
  settled: "Settled",
  happy: "Happy",
  thriving: "Thriving",
};

export const BARN_STATUS_LABELS: Readonly<Record<BarnStatus, string>> = {
  away: "Wandered off",
  producing: "Ready to collect",
  hungry: "Hungry",
  "needs-attention": "Needs attention",
  content: "Content",
};

interface CareGiftRung {
  streak: number;
  servings: number;
  line: string;
}

export const CARE_GIFT_LADDER: readonly CareGiftRung[] = [
  {
    streak: 3,
    servings: 5,
    line: "Three days running you've been out there before I was. Take the sack, I've no use for it.",
  },
  {
    streak: 7,
    servings: 10,
    line: "A week. Your grandmother kept hers like that. Nobody else did.",
  },
  {
    streak: 14,
    servings: 15,
    line: "Fortnight straight. They know your step now. You can hear it when you come up the track.",
  },
];

export function careGiftFor(
  streak: number,
  claimedRungs: readonly number[],
): { index: number; rung: CareGiftRung } | null {
  for (let index = 0; index < CARE_GIFT_LADDER.length; index += 1) {
    const rung = CARE_GIFT_LADDER[index];
    if (streak >= rung.streak && !claimedRungs.includes(index)) return { index, rung };
  }
  return null;
}

export function isTendable(row: Pick<StackAcresUnitRow, "stock" | "status">): boolean {
  return row.status === "working" && isLivestock(row.stock);
}
