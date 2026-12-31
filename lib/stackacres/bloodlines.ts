/**
 * Names, ages, breeding seasons and bloodlines: one animal's whole life.
 *
 * An animal arrives or is born, grows up, has its best years, grows old and in
 * the end has earned its rest. Two that are looked after can have young in
 * their season, and the young take after both. So a herd becomes a line: this
 * ewe, out of that one, with her grandmother's coat.
 *
 * A WORKING LIFE IS COUNTED IN BATCHES. Once grown, an animal ages by one with
 * each batch it gives and by nothing else, so a cow is worth the same whether
 * her owner drops in twice a day or sits down for two hours. Counted in days
 * she retired before paying for herself on a farm that was played a lot.
 *
 * GROWING UP AND CARRYING YOUNG COUNT DAYS THE PLAYER WAS THERE. A farm day is
 * fifteen real minutes, so the farm's own clock would run them out overnight.
 * The herd keeps its own count instead (`homestead_herd_clock`), which moves on
 * by one the first time the player does something on a new farm day. Somebody
 * away for a month comes back to animals one day older.
 *
 * NOBODY DIES AND NOBODY IS LOST. At the end of its span an animal stops giving
 * produce and stops needing feed. It stays, by name, until the player says
 * goodbye, and it stays in the herd book after that.
 *
 * Pure, with the RNG handed in. The server decides (lib/server/stackacres-herd-book-service.ts);
 * the browser uses the same functions to show what is coming.
 *
 * ============================================================================
 * KAYO'S NUMBERS. Everything from here to the next line is a proposal, not a
 * decision. docs/stackacres-bloodlines-design.md explains each in a table.
 * ============================================================================
 */

import { cleanDisplayName } from "@/lib/profile/display-name";
import { stackacresStockPrice } from "./market";
import { calendar, seasons } from "./regional";
import type { Ribbon } from "./stud-and-fair";

export type KeptAnimal = "hen" | "pig" | "cattle";

interface Life {
  /** 0 spring, 1 summer, 2 autumn, 3 winter: when a pair can have young. */
  readonly season: 0 | 1 | 2 | 3;
  /** Herd days from pairing to the young one arriving. */
  readonly carryDays: number;
  /** Herd days from birth to grown. */
  readonly growDays: number;
  /** Batches a grown one gives before it has earned its rest. */
  readonly batches: number;
  /** What pairing costs, as a share of buying one outright. */
  readonly priceShare: number;
}

export const LIVES: Readonly<Record<KeptAnimal, Life>> = {
  hen: { season: 0, carryDays: 5, growDays: 14, batches: 140, priceShare: 0.4 },
  pig: { season: 2, carryDays: 14, growDays: 14, batches: 120, priceShare: 0.4 },
  cattle: { season: 1, carryDays: 21, growDays: 28, batches: 96, priceShare: 0.4 },
};

/** The last part of a life is old age: one less in every batch, and no more young. */
const OLD_AGE_SHARE = 0.25;
const OLD_AGE_LESS = 1;
/** What an animal does once its span is over. "rest": no produce and no feed. "keep-giving": it goes on as an old one for good. */
export const AT_THE_END: "rest" | "keep-giving" = "rest";

/** Each point of Hardy is this much more life. */
const HARDY_LIFE = 0.05;
/** The chance a trait comes out a point better than the parent it follows, and a point worse. */
const BETTER = 0.3;
const WORSE = 0.1;
/** Added to BETTER for each point of Gentle in either parent, and when both have been tended a week running. */
const GENTLE_BETTER = 0.02;
const CARED_BETTER = 0.1;

/* ========================================================================= */

export const FARM_YEAR = 56;
export const TRAIT_MAX = 5;
export const NAME_MAX = 16;

export function isKeptAnimal(stock: string): stock is KeptAnimal {
  return stock === "hen" || stock === "pig" || stock === "cattle";
}

/** What it is called when it is young, and what the pair of them are called, in words a player uses. */
export const KIND_WORDS: Readonly<Record<KeptAnimal, { one: string; many: string; young: string }>> = {
  hen: { one: "hen", many: "Hens", young: "chick" },
  pig: { one: "sheep", many: "Sheep", young: "lamb" },
  cattle: { one: "cow", many: "Cows", young: "calf" },
};

/* ------------------------------------------------------------------ */
/* Names                                                               */
/* ------------------------------------------------------------------ */

/** A name to keep, "" to go back to the one it came with, or null when it can't be one. */
export function animalNameFrom(raw: string): string | null {
  // Bounded first: cleaning is linear, but there is no reason to clean a novel.
  const name = cleanDisplayName(raw.slice(0, 80));
  if (name === "") return "";
  if ([...name].length > NAME_MAX || !/[\p{L}\p{N}]/u.test(name)) return null;
  return name;
}

/* ------------------------------------------------------------------ */
/* What runs in the blood                                              */
/* ------------------------------------------------------------------ */

export interface Traits {
  /** More in every batch. */
  readonly giving: number;
  /** A longer life. */
  readonly hardy: number;
  /** Better young. */
  readonly gentle: number;
}

export const TRAITS = ["giving", "hardy", "gentle"] as const satisfies readonly (keyof Traits)[];
export const TRAIT_WORDS: Readonly<Record<keyof Traits, { name: string; does: string }>> = {
  giving: { name: "Giving", does: "More produce in every batch" },
  hardy: { name: "Hardy", does: "A longer life" },
  gentle: { name: "Gentle", does: "Better odds for its young" },
};

/**
 * Coats run in pairs, one from each parent, and the first in this list that an
 * animal has is the one that shows. So two plain ones can have a honey lamb, if
 * both were carrying it.
 */
const COATS = ["plain", "russet", "slate", "honey"] as const;
export type Coat = (typeof COATS)[number];
export const COAT_WORDS: Readonly<Record<Coat, string>> = { plain: "Plain", russet: "Russet", slate: "Slate", honey: "Honey" };
/** Two letters, one from each parent: "pp", "ph". */
export type CoatPair = string;
const LETTERS: Readonly<Record<string, Coat>> = { p: "plain", r: "russet", s: "slate", h: "honey" };

/** The coat that shows. */
export function coatOf(pair: CoatPair): Coat {
  const ranks = [...pair].map((letter) => COATS.indexOf(LETTERS[letter] ?? "plain"));
  return COATS[Math.min(...ranks)] ?? "plain";
}

/** The coat it carries without showing, or null. */
export function carriedCoat(pair: CoatPair): Coat | null {
  const other = [...pair].map((letter) => LETTERS[letter] ?? "plain").find((coat) => coat !== coatOf(pair));
  return other ?? null;
}

function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  // Two ids a letter apart would share their high bits without this.
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  return (h ^ (h >>> 13)) >>> 0;
}

/**
 * What a bought animal is made of, off its id: always plain to look at, nothing
 * above one point, and none of it changes what it gives. The good is all in
 * what it might pass on.
 */
export function boughtBlood(unitId: string): { traits: Traits; coat: CoatPair } {
  const roll = (of: string) => (hash(`${of}:${unitId}`) % 1_000) / 1_000;
  const carried = roll("coat");
  return {
    traits: { giving: roll("giving") < 0.5 ? 1 : 0, hardy: roll("hardy") < 0.5 ? 1 : 0, gentle: roll("gentle") < 0.5 ? 1 : 0 },
    coat: carried < 0.4 ? "pp" : carried < 0.68 ? "pr" : carried < 0.88 ? "ps" : "ph",
  };
}

/** Extra produce in every batch from its blood: one at two points, two at four. */
export function givingBonus(giving: number): number {
  return Math.floor(Math.max(0, Math.min(TRAIT_MAX, giving)) / 2);
}

export function betterChance(a: Traits, b: Traits, wellCared: boolean): number {
  return BETTER + GENTLE_BETTER * (a.gentle + b.gentle) + (wellCared ? CARED_BETTER : 0);
}

/** What a pairing asks for after the Gold, said before it is paid. */
export function pairingTermsLine(stock: KeptAnimal): string {
  const { carryDays, growDays } = LIVES[stock];
  return `Due in ${carryDays} farm days, then ${growDays} more to grow up. Only days you spend on the farm count.`;
}

export const WORSE_PERCENT = Math.round(WORSE * 100);

/** A young one out of two parents. */
export function youngOf(
  a: { traits: Traits; coat: CoatPair },
  b: { traits: Traits; coat: CoatPair },
  wellCared: boolean,
  random: () => number,
): { traits: Traits; coat: CoatPair } {
  const better = betterChance(a.traits, b.traits, wellCared);
  const trait = (key: keyof Traits) => {
    const from = random() < 0.5 ? a.traits[key] : b.traits[key];
    const roll = random();
    return Math.max(0, Math.min(TRAIT_MAX, from + (roll < better ? 1 : roll >= 1 - WORSE ? -1 : 0)));
  };
  const traits = { giving: trait("giving"), hardy: trait("hardy"), gentle: trait("gentle") };
  const one = (pair: CoatPair) => pair[random() < 0.5 ? 0 : 1];
  return { traits, coat: one(a.coat) + one(b.coat) };
}

/* ------------------------------------------------------------------ */
/* A life                                                              */
/* ------------------------------------------------------------------ */

/** One animal in the herd book, as the browser gets it. */
export interface HerdRecord {
  readonly unitId: string;
  readonly stock: string;
  /** What the player called it, or null for the name it came with. */
  readonly name: string | null;
  /** The herd day it was born on. Below zero for one that came grown to a new herd. */
  readonly bornOn: number;
  readonly traits: Traits;
  readonly coat: CoatPair;
  /** Both parents, or null for one that was bought. */
  readonly parents: readonly [string, string] | null;
  /** 1 for a bought one, and one more than the older line for a young one. */
  readonly generation: number;
  /** Set while it is expecting: who with, and the herd day it is due. */
  readonly expecting: { readonly withId: string; readonly dueOn: number } | null;
  /** The last farm year it had young in. */
  readonly bredYear: number | null;
  /** How many young it has had. */
  readonly young: number;
  /** Batches it has given, which is how a grown one ages. */
  readonly batches: number;
}

interface RememberedAnimal {
  readonly unitId: string;
  readonly stock: string;
  readonly name: string | null;
  readonly years: number;
  readonly young: number;
  readonly generation: number;
  readonly parents: readonly [string, string] | null;
}

export interface HerdBook {
  /** Days the player has been here for, the count every age is taken from. */
  readonly days: number;
  readonly animals: readonly HerdRecord[];
  /** The ones that have gone, newest first. */
  readonly remembered: readonly RememberedAnimal[];
  /** Farm fair results, newest first, or null while the stud and the fair are not open. */
  readonly ribbons: readonly Ribbon[] | null;
  /** Every pair of coat letters the farm has had, those long gone included. Null where the book does not keep them. */
  readonly coats: readonly CoatHad[] | null;
}

export interface CoatHad {
  readonly stock: string;
  readonly coat: CoatPair;
}

export interface CoatRow {
  readonly stock: KeptAnimal;
  readonly coats: readonly { readonly coat: Coat; readonly seen: boolean }[];
  /** Animals here known to carry a coat this farm has not shown yet, which is the way to it. */
  readonly carriers: readonly { readonly unitId: string; readonly coat: Coat }[];
}

/** Whether the page may say what this one carries: its young are what give it away. */
export function knownToCarry(record: Pick<HerdRecord, "coat" | "young">): Coat | null {
  return record.young > 0 ? carriedCoat(record.coat) : null;
}

/** The coats each kind has shown on this farm, or null where the book does not keep them. */
export function coatsShown(book: Pick<HerdBook, "animals" | "coats">): CoatRow[] | null {
  if (!book.coats) return null;
  const had = [...book.coats, ...book.animals];
  return (Object.keys(KIND_WORDS) as KeptAnimal[]).map((stock) => {
    const seen = new Set(had.filter((one) => one.stock === stock).map((one) => coatOf(one.coat)));
    return {
      stock,
      coats: COATS.map((coat) => ({ coat, seen: seen.has(coat) })),
      carriers: book.animals.flatMap((animal) => {
        const coat = animal.stock === stock ? knownToCarry(animal) : null;
        return coat && !seen.has(coat) ? [{ unitId: animal.unitId, coat }] : [];
      }),
    };
  });
}

type LifeStage = "young" | "prime" | "old" | "resting";
export const STAGE_WORDS: Readonly<Record<LifeStage, string>> = { young: "Growing up", prime: "In its prime", old: "Getting on", resting: "Earned its rest" };

/** Batches in its whole working life. */
export function lifeBatches(kind: KeptAnimal, hardy: number): number {
  return Math.round(LIVES[kind].batches * (1 + HARDY_LIFE * hardy));
}

export function ageOf(record: Pick<HerdRecord, "bornOn">, days: number): number {
  return Math.max(0, days - record.bornOn);
}

export function stageOf(record: Pick<HerdRecord, "stock" | "bornOn" | "traits" | "batches">, days: number): LifeStage {
  if (!isKeptAnimal(record.stock)) return "prime";
  if (ageOf(record, days) < LIVES[record.stock].growDays) return "young";
  const whole = lifeBatches(record.stock, record.traits.hardy);
  if (record.batches >= whole && AT_THE_END === "rest") return "resting";
  return record.batches >= whole * (1 - OLD_AGE_SHARE) ? "old" : "prime";
}

/** Batches it has still to give before it stops: 0 once it has. */
export function workingBatchesLeft(record: Pick<HerdRecord, "stock" | "traits" | "batches">): number {
  return isKeptAnimal(record.stock) ? Math.max(0, lifeBatches(record.stock, record.traits.hardy) - record.batches) : Infinity;
}

/** How much of its full size it has reached, 0 at birth to 1 grown. */
export function grownShare(record: Pick<HerdRecord, "stock" | "bornOn">, days: number): number {
  return isKeptAnimal(record.stock) ? Math.min(1, ageOf(record, days) / LIVES[record.stock].growDays) : 1;
}

/** What its blood and its age put on every batch. Never enough to take the last one away: see `batchFor`. */
export function lineBonus(record: Pick<HerdRecord, "stock" | "bornOn" | "traits" | "batches">, days: number): number {
  if (!isKeptAnimal(record.stock)) return 0;
  return givingBonus(record.traits.giving) - (stageOf(record, days) === "old" ? OLD_AGE_LESS : 0);
}

/** "3 days old", "2 farm years old". */
export function ageLabel(age: number): string {
  if (age < FARM_YEAR) return age === 1 ? "1 day old" : `${age} days old`;
  const years = Math.floor(age / FARM_YEAR);
  return years === 1 ? "1 farm year old" : `${years} farm years old`;
}

export function yearOf(growDay: number): number {
  return Math.floor(growDay / FARM_YEAR);
}

export function inSeason(kind: KeptAnimal, growDay: number): boolean {
  return calendar(growDay).season === LIVES[kind].season;
}

export function seasonName(kind: KeptAnimal): string {
  return seasons[LIVES[kind].season];
}

/** Farm days until this kind's season opens; 0 while it is on. */
export function daysToSeason(kind: KeptAnimal, growDay: number): number {
  if (inSeason(kind, growDay)) return 0;
  const into = ((growDay % FARM_YEAR) + FARM_YEAR) % FARM_YEAR;
  return (LIVES[kind].season * 14 - into + FARM_YEAR) % FARM_YEAR;
}

/** Batches left before old age, which is also how long it can have young for. */
export function primeBatchesLeft(record: Pick<HerdRecord, "stock" | "traits" | "batches">): number {
  if (!isKeptAnimal(record.stock)) return 0;
  return Math.max(0, Math.ceil(lifeBatches(record.stock, record.traits.hardy) * (1 - OLD_AGE_SHARE)) - record.batches);
}

export function pairingPrice(kind: KeptAnimal): number {
  return Math.round((stackacresStockPrice(kind) * LIVES[kind].priceShare) / 50) * 50;
}

/* ------------------------------------------------------------------ */
/* Making a match                                                      */
/* ------------------------------------------------------------------ */

/** Parent and child, or two with a parent between them. */
export function closeKin(a: HerdRecord, b: HerdRecord): boolean {
  const from = (one: HerdRecord): readonly string[] => one.parents ?? [];
  return from(a).includes(b.unitId) || from(b).includes(a.unitId) || from(a).some((id) => from(b).includes(id));
}

export interface MatchWhen {
  readonly days: number;
  readonly growDay: number;
  /** Whether each has had the player's time today. */
  readonly tended: (unitId: string) => boolean;
  /** Whether it goes back with its batch. A rented one has no life here and no young to leave behind. */
  readonly rented: (unitId: string) => boolean;
  /** For messages: what each is called. */
  readonly nameOf: (record: HerdRecord) => string;
}

/** Why this one can't have young now, whoever with, or null. */
export function soloProblem(a: HerdRecord, when: MatchWhen): string | null {
  if (!isKeptAnimal(a.stock)) return "Hogs and steers are raised for the sale barn.";
  const name = when.nameOf(a);
  if (when.rented(a.unitId)) return `${name} is rented, so it can't have young.`;
  const stage = stageOf(a, when.days);
  if (stage === "young") return `${name} is still growing up.`;
  if (stage !== "prime") return `${name} is past having young.`;
  if (a.expecting) return `${name} is already expecting.`;
  if (a.bredYear === yearOf(when.growDay)) return `${name} has had young this year.`;
  if (!inSeason(a.stock, when.growDay)) {
    const days = daysToSeason(a.stock, when.growDay);
    return `${KIND_WORDS[a.stock].many} pair up in ${seasonName(a.stock).toLowerCase()}. That's in ${days} farm ${days === 1 ? "day" : "days"}.`;
  }
  if (!when.tended(a.unitId)) return `Tend ${name} today first.`;
  return null;
}

/** Why these two can't be paired now, or null when they can. */
export function matchProblem(a: HerdRecord, b: HerdRecord, when: MatchWhen): string | null {
  if (a.unitId === b.unitId || a.stock !== b.stock) return "Pick two of the same kind.";
  if (closeKin(a, b)) return `${when.nameOf(a)} and ${when.nameOf(b)} are close family.`;
  return soloProblem(a, when) ?? soloProblem(b, when);
}
