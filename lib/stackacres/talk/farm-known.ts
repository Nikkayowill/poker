/**
 * What the town knows of the farm: the animals and what they are called, the cat, the dog, the fish landed, and how
 * practised the farmer has become. All of it is read from the save, so nobody asks after an animal that isn't there.
 */

import { animalNameFor } from "../barn";
import type { HerdBook } from "../bloodlines";
import type { StackAcresStock } from "../catalogue";
import type { FishLog } from "../fish-log";
import { machineItemLabel, type MachineItemId } from "../machine-items";
import { levelForXp, NO_SKILL_XP, SKILL_IDS, type SkillId, type SkillXp } from "../skills";

/** The three kinds a farm keeps, by what people call them. The save calls sheep `pig` and cows `cattle`. */
export type AnimalKind = "hen" | "sheep" | "cow";

const KIND_OF: Readonly<Record<string, AnimalKind>> = { hen: "hen", pig: "sheep", cattle: "cow" };
const MANY: Readonly<Record<AnimalKind, string>> = { hen: "hens", sheep: "sheep", cow: "cows" };

interface Named {
  /** What it is called on the farm: the name the farmer gave it, or the one it came with. */
  name: string;
  kind: AnimalKind;
  /** The farmer chose the name. */
  chosen: boolean;
}

export interface FarmKnown {
  animals: Readonly<Record<AnimalKind, number>>;
  /** The animals by name, a few at most, in the herd book's order. Every animal has one. */
  named: readonly Named[];
  /** One that was born on the farm, not bought. */
  bornHere: Named | null;
  /** The most recent one sent up to Ray's high meadow. Nobody dies on the farm: it is retired, and well. */
  lost: Named | null;
  /** Farm fair ribbons for a first, second or third, and the name on the newest. The save keeps the last 24. */
  ribbons: number;
  ribbonFor: string | null;
  cat: boolean;
  dogs: number;
  fishKinds: number;
  longestFish: { fish: string; cm: number } | null;
  level: Readonly<Record<SkillId, number>>;
}

const NO_LEVELS = Object.fromEntries(SKILL_IDS.map((id) => [id, levelForXp(NO_SKILL_XP[id])])) as Record<SkillId, number>;

export const UNKNOWN_FARM: FarmKnown = {
  animals: { hen: 0, sheep: 0, cow: 0 },
  named: [],
  bornHere: null,
  lost: null,
  ribbons: 0,
  ribbonFor: null,
  cat: false,
  dogs: 0,
  fishKinds: 0,
  longestFish: null,
  level: NO_LEVELS,
};

const NAMED_AT_MOST = 6;

export function farmKnown(save: {
  /** Every animal on the farm, by the save's own word for its kind. */
  stock: readonly string[];
  herd: HerdBook | null;
  fishLog: FishLog;
  skills: SkillXp;
  cat: boolean;
  dogs: number;
}): FarmKnown {
  const animals: Record<AnimalKind, number> = { hen: 0, sheep: 0, cow: 0 };
  for (const stock of save.stock) if (KIND_OF[stock]) animals[KIND_OF[stock]] += 1;
  const called = (record: { unitId: string; stock: string; name: string | null }): Named | null =>
    KIND_OF[record.stock] ? { name: record.name ?? animalNameFor(record.unitId, record.stock as StackAcresStock), kind: KIND_OF[record.stock], chosen: record.name !== null } : null;
  const records = save.herd?.animals ?? [];
  const named = records.flatMap((record) => called(record) ?? []).slice(0, NAMED_AT_MOST);
  const born = records.find((record) => record.parents !== null && called(record));
  const gone = (save.herd?.remembered ?? []).find((record) => called(record));
  const ribbons = (save.herd?.ribbons ?? []).filter((ribbon) => ribbon.place <= 3);
  const caught = (Object.entries(save.fishLog) as [MachineItemId, { caught: number; best: number }][]).filter(([, entry]) => entry.caught > 0);
  const longest = [...caught].sort((a, b) => b[1].best - a[1].best)[0];
  return {
    animals,
    named,
    bornHere: born ? called(born) : null,
    lost: gone ? called(gone) : null,
    ribbons: ribbons.length,
    ribbonFor: ribbons[0]?.name ?? null,
    cat: save.cat,
    dogs: save.dogs,
    fishKinds: caught.length,
    longestFish: longest && longest[1].best > 0 ? { fish: machineItemLabel(longest[0], 1).replace(/^1 /, "").toLowerCase(), cm: Math.round(longest[1].best / 10) } : null,
    level: Object.fromEntries(SKILL_IDS.map((id) => [id, levelForXp(save.skills[id])])) as Record<SkillId, number>,
  };
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const count = (n: number) => WORDS[n] ?? String(n);
const some = (n: number, kind: AnimalKind) => `${count(n)} ${n === 1 ? kind : MANY[kind]}`;

/**
 * The words a line can borrow, by the name it puts in braces: `{animal}`, `{hens}` and so on. One that the farm
 * can't supply is left out of the list, and a line that asks for it is never said (see `farmFills`).
 */
export function farmWords(farm: FarmKnown, day: number): Readonly<Record<string, string>> {
  const words: Record<string, string> = {};
  // A different one on different days, so it isn't always the first animal they ask after.
  const turn = <T>(list: readonly T[]): T | undefined => list[((Math.floor(day) % list.length) + list.length) % list.length];
  const one = turn(farm.named);
  if (one) words.animal = one.name;
  // And one whose name was the farmer's own idea.
  const chosen = turn(farm.named.filter((animal) => animal.chosen));
  if (chosen) words.yours = chosen.name;
  if (farm.bornHere) words.born = farm.bornHere.name;
  if (farm.lost) words.lost = farm.lost.name;
  if (farm.ribbonFor) words.ribbon = farm.ribbonFor;
  for (const kind of ["hen", "sheep", "cow"] as const) if (farm.animals[kind] > 0) words[MANY[kind]] = some(farm.animals[kind], kind);
  if (farm.fishKinds > 0) words.kinds = count(farm.fishKinds);
  if (farm.longestFish) {
    words.fish = farm.longestFish.fish;
    words.afish = `${/^[aeiou]/.test(farm.longestFish.fish) ? "an" : "a"} ${farm.longestFish.fish}`;
    words.cm = String(farm.longestFish.cm);
  }
  return words;
}

const BRACES = /\{(\w+)\}/g;

/** The line with the farm's words put in, or null when it asks for one the farm can't supply. */
export function farmFills(line: string, farm: FarmKnown, day: number, sold?: string): string | null {
  if (!line.includes("{")) return line;
  const words = sold ? { ...farmWords(farm, day), sold } : farmWords(farm, day);
  let missing = false;
  const filled = line.replace(BRACES, (_, key: string, at: number) => {
    if (words[key] === undefined) missing = true;
    const word = words[key] ?? "";
    // A count that opens a sentence: "Three cows", not "three cows".
    return at === 0 || /[.!?] $/.test(line.slice(0, at)) ? word.charAt(0).toUpperCase() + word.slice(1) : word;
  });
  return missing ? null : filled;
}
