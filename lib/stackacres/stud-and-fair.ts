/**
 * The visiting sire and the farm fair, both off the herd book (./bloodlines.ts).
 *
 * THE STUD brings blood that is nobody's relation, so a line can go on without
 * buying another animal. He is different each farm year, stays on no farm and
 * takes no place in a pen. His traits are rolled like a bought animal's, so he
 * is never a short cut to a better batch; what he brings is a coat.
 *
 * THE FAIR takes one animal of each kind a farm season and judges it on facts
 * the farm already holds: the care it has had, its blood and its age. The prize
 * is a ribbon in the herd book. No Gold comes out of it.
 *
 * Both are Gold sinks: nothing here pays anything. Pure, so the browser shows
 * what the server will say (lib/server/stackacres/animals.ts decides).
 *
 * KAYO'S NUMBERS: both prices are confirmed (2026-12-30). The judging points below are proposals.
 */

import {
  FARM_YEAR,
  KIND_WORDS,
  TRAITS,
  TRAIT_MAX,
  closeKin,
  isKeptAnimal,
  soloProblem,
  stageOf,
  yearOf,
  type CoatPair,
  type HerdRecord,
  type KeptAnimal,
  type MatchWhen,
  type Traits,
} from "./bloodlines";
import { stackacresStockPrice } from "./market";
import { calendar } from "./regional";

export const FAIR_ENTRY_FEE = 150;
/** A visit costs what buying a partner would, and leaves no partner behind. */
export function studPrice(kind: KeptAnimal): number {
  return stackacresStockPrice(kind);
}

/* ------------------------------------------------------------------ */
/* The visiting sire                                                   */
/* ------------------------------------------------------------------ */

export const SIRE_WORDS: Readonly<Record<KeptAnimal, string>> = { hen: "rooster", pig: "ram", cattle: "bull" };
const SIRE_NAMES = ["Alder", "Bramble", "Cedar", "Flint", "Hobb", "Juniper", "Orrin", "Rowan", "Sorrel", "Tansy", "Wick", "Yarrow"] as const;
const KINDS = ["hen", "pig", "cattle"] as const satisfies readonly KeptAnimal[];
/** How a sire's id is told from an animal's: no random id is this shape by accident. */
const SIRE_PREFIX = "00000000-57d0-4000-8000-";

export interface Stud {
  readonly unitId: string;
  readonly stock: KeptAnimal;
  readonly name: string;
  readonly traits: Traits;
  readonly coat: CoatPair;
}

function roll(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) % 1_000;
}

function studOf(kind: KeptAnimal, year: number): Stud {
  const of = (what: string) => roll(`${what}:${kind}:${year}`);
  const coat = of("coat");
  return {
    unitId: SIRE_PREFIX + (year * KINDS.length + KINDS.indexOf(kind)).toString(16).padStart(12, "0"),
    stock: kind,
    name: SIRE_NAMES[of("name") % SIRE_NAMES.length],
    traits: { giving: of("giving") < 500 ? 1 : 0, hardy: of("hardy") < 500 ? 1 : 0, gentle: of("gentle") < 500 ? 1 : 0 },
    // He shows the coat he carries twice over, so his young always carry it.
    coat: coat < 500 ? "rr" : coat < 800 ? "ss" : "hh",
  };
}

/** Who is doing the rounds this farm year. */
export function visitingStud(kind: KeptAnimal, growDay: number): Stud {
  return studOf(kind, yearOf(growDay));
}

/** The sire behind an id in somebody's family, or null when it is one of their own animals. */
export function studById(unitId: string): Stud | null {
  if (!unitId.startsWith(SIRE_PREFIX)) return null;
  const n = Number.parseInt(unitId.slice(SIRE_PREFIX.length), 16);
  return Number.isSafeInteger(n) && n >= 0 ? studOf(KINDS[n % KINDS.length], Math.floor(n / KINDS.length)) : null;
}

/** Why the visiting sire can't be had for this one, or null. */
export function studProblem(a: HerdRecord, when: MatchWhen): string | null {
  if (!isKeptAnimal(a.stock)) return soloProblem(a, when);
  const stud = visitingStud(a.stock, when.growDay);
  const asRecord: HerdRecord = { ...stud, name: stud.name, bornOn: 0, parents: null, generation: 1, expecting: null, bredYear: null, young: 0, batches: 0 };
  if (closeKin(a, asRecord)) return `${stud.name} is ${when.nameOf(a)}'s own family.`;
  return soloProblem(a, when);
}

/* ------------------------------------------------------------------ */
/* Condition and the fair                                              */
/* ------------------------------------------------------------------ */

export type Condition = "plain" | "good" | "fine" | "prize";
export const CONDITION_WORDS: Readonly<Record<Condition, string>> = {
  plain: "In fair shape",
  good: "Well kept",
  fine: "In fine condition",
  prize: "In prize condition",
};
/** Days of care running it takes to reach each. */
const CONDITION_DAYS: readonly (readonly [number, Condition])[] = [[14, "prize"], [7, "fine"], [3, "good"], [0, "plain"]];

/** How it looks for the care it has had lately (`liveCareStreak` in ./barn.ts). Nothing is stored for it. */
export function conditionOf(streak: number): Condition {
  return CONDITION_DAYS.find(([days]) => streak >= days)![1];
}

/** Days more care to the next step up, or null at the top. */
export function daysToNextCondition(streak: number): number | null {
  const next = [...CONDITION_DAYS].reverse().find(([days]) => days > streak);
  return next ? next[0] - streak : null;
}

const CONDITION_POINTS: Readonly<Record<Condition, number>> = { plain: 0, good: 12, fine: 24, prize: 36 };
const POINTS_PER_TRAIT = 4;
const PRIME_POINTS = 10;
export const PLACE_WORDS: Readonly<Record<number, string>> = { 1: "First prize", 2: "Second prize", 3: "Third prize", 4: "Commended" };
const PLACE_SCORES = [70, 52, 34] as const;

interface Mark { readonly got: number; readonly of: number }
/** The judges' card. */
export interface FairMarks { readonly care: Mark; readonly blood: Mark; readonly age: Mark }

export function fairMarks(record: HerdRecord, days: number, streak: number): FairMarks {
  const blood = TRAITS.reduce((sum, key) => sum + record.traits[key], 0);
  return {
    care: { got: CONDITION_POINTS[conditionOf(streak)], of: CONDITION_POINTS.prize },
    blood: { got: blood * POINTS_PER_TRAIT, of: TRAITS.length * TRAIT_MAX * POINTS_PER_TRAIT },
    age: { got: stageOf(record, days) === "prime" ? PRIME_POINTS : 0, of: PRIME_POINTS },
  };
}

export function fairScore(record: HerdRecord, days: number, streak: number): number {
  const { care, blood, age } = fairMarks(record, days, streak);
  return care.got + blood.got + age.got;
}

/** What it would take to place higher, or null for one that takes first. */
export function fairAdvice({ care, blood, age }: FairMarks): string | null {
  const score = care.got + blood.got + age.got;
  const place = fairPlace(score);
  if (place === 1) return null;
  const short = PLACE_SCORES[place - 2] - score;
  const next = `${short} more ${short === 1 ? "point" : "points"} for ${PLACE_WORDS[place - 1].toLowerCase()}.`;
  // Care comes first: it is the one the player can change this week.
  if (care.of - care.got >= short) return `${next} More days of your time running would do it.`;
  if (care.got < care.of) return `${next} More care will help, but it needs better blood too.`;
  return `${next} Its care can't be bettered, so look to its young.`;
}

export function fairPlace(score: number): number {
  const place = PLACE_SCORES.findIndex((needed) => score >= needed);
  return place === -1 ? 4 : place + 1;
}

/** The fair comes round with each farm season. */
export function fairSeasonOf(growDay: number): number {
  return Math.floor(growDay / (FARM_YEAR / 4));
}

/** Which fair a ribbon came from, told from now: farm years have no number a player has ever seen. */
export function fairName(season: number, growDay: number): string {
  const { name } = calendar(season * (FARM_YEAR / 4));
  const ago = fairSeasonOf(growDay) - season;
  if (ago <= 0) return `This ${name.toLowerCase()}`;
  if (ago < 4) return `Last ${name.toLowerCase()}`;
  const years = Math.floor(ago / 4);
  return `${name}, ${years} farm ${years === 1 ? "year" : "years"} ago`;
}

export interface Ribbon {
  readonly season: number;
  readonly stock: string;
  readonly unitId: string;
  readonly name: string;
  readonly place: number;
}

/** Why this one can't be entered now, or null. */
export function fairProblem(a: HerdRecord, ribbons: readonly Ribbon[], when: Pick<MatchWhen, "days" | "growDay" | "rented" | "nameOf">): string | null {
  if (!isKeptAnimal(a.stock)) return "The fair takes hens, sheep and cows.";
  const name = when.nameOf(a);
  if (when.rented(a.unitId)) return `${name} is rented, so it can't be shown.`;
  const stage = stageOf(a, when.days);
  if (stage === "young") return `${name} is still growing up.`;
  if (stage === "resting") return `${name} has earned a rest.`;
  const season = fairSeasonOf(when.growDay);
  const entered = ribbons.find((ribbon) => ribbon.season === season && ribbon.stock === a.stock);
  if (entered) return `${entered.name} has already stood for your ${KIND_WORDS[a.stock].many.toLowerCase()} this season.`;
  return null;
}
