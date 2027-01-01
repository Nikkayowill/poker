/**
 * What each person remembers about talking with the farmer. This device's copy is what a conversation reads, so it
 * is there at once and works offline. Another is kept with the farm (components/arcade/stackacres/use-talk-memory.ts)
 * so a new phone isn't greeted like a stranger. The two are joined, never replaced.
 */

import { hashString } from "@/lib/seeded-random";
import { MATTER_STEPS, type MatterSoFar, NOTHING_YET } from "./matter";
import { pageKey } from "./town-book";

const SEEN_MAX = 40;
/** More than the town will ever hold, and few enough that a full record stays small. */
const PEOPLE_MAX = 64;
const NAME = /^[a-z][a-z0-9-]{0,31}$/;
const KEY = /^[0-9a-z]{7}$/;

export interface TalkMemory {
  /** Farm days on which they have talked. */
  readonly talks: number;
  readonly lastDay: number | null;
  /** The key of each line heard, the newest last. */
  readonly seen: readonly string[];
  readonly matter: MatterSoFar;
}

export type TalkRecord = Readonly<Record<string, TalkMemory>>;

export const FRESH_MEMORY: TalkMemory = { talks: 0, lastDay: null, seen: [], matter: NOTHING_YET };

/** A short stand-in for a line, so neither the phone nor the server stores the words. A key is its own key. */
export function lineKey(line: string): string {
  return KEY.test(line) ? line : hashString(pageKey(line)).toString(36).padStart(7, "0");
}

/** Keep the last occurrence, including when an older device saved both words and keys. */
function recentKeys(lines: readonly string[]): string[] {
  const newest = new Set<string>();
  for (let i = lines.length - 1; i >= 0 && newest.size < SEEN_MAX; i--) newest.add(lineKey(lines[i]));
  return [...newest].reverse();
}

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

/** Missing from memories older than it, which then begin at the beginning. */
function parseMatter(value: unknown): MatterSoFar {
  const { told, advice } = (value ?? {}) as Partial<Record<keyof MatterSoFar, unknown>>;
  if (!isCount(told) || told > MATTER_STEPS) return NOTHING_YET;
  return { told, advice: advice === 0 || advice === 1 ? advice : null };
}

function parseMemory(value: unknown): TalkMemory | null {
  if (!value || typeof value !== "object") return null;
  const { talks, lastDay, seen, matter } = value as Partial<Record<keyof TalkMemory, unknown>>;
  if (!isCount(talks) || !(lastDay === null || isCount(lastDay)) || !Array.isArray(seen)) return null;
  if (!seen.every((line) => typeof line === "string")) return null;
  // Devices used to keep the words themselves, so an older memory is turned into keys as it is read.
  return { talks, lastDay, seen: recentKeys(seen), matter: parseMatter(matter) };
}

/** Null when it isn't a record at all. One person's memory that doesn't fit is left out, and the rest are kept. */
export function parseTalkRecord(value: unknown): TalkRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record: Record<string, TalkMemory> = {};
  for (const [name, entry] of Object.entries(value).slice(0, PEOPLE_MAX)) {
    const memory = NAME.test(name) ? parseMemory(entry) : null;
    if (memory) record[name] = memory;
  }
  return record;
}

/**
 * Joins two memories of the same person. Visits are the larger count, not the sum: both devices started from the
 * same ones. `b` counts as the newer when they last talked on the same day.
 */
function joinMemory(a: TalkMemory, b: TalkMemory): TalkMemory {
  const [older, newer] = (a.lastDay ?? -1) > (b.lastDay ?? -1) ? [b, a] : [a, b];
  const seen = recentKeys([...older.seen, ...newer.seen]);
  const matter = older.matter.told > newer.matter.told ? older.matter : newer.matter;
  return { talks: Math.max(a.talks, b.talks), lastDay: newer.lastDay, seen, matter };
}

export function joinTalkRecords(a: TalkRecord, b: TalkRecord): TalkRecord {
  const joined: Record<string, TalkMemory> = { ...a };
  for (const [name, memory] of Object.entries(b)) joined[name] = joined[name] ? joinMemory(joined[name], memory) : memory;
  return joined;
}

const sameMemory = (a: TalkMemory, b: TalkMemory) =>
  a.talks === b.talks && a.lastDay === b.lastDay && a.matter.told === b.matter.told && a.matter.advice === b.matter.advice &&
  a.seen.length === b.seen.length && a.seen.every((line, i) => line === b.seen[i]);

/** The people in `ours` that `theirs` doesn't already hold exactly. */
export function talkChanges(ours: TalkRecord, theirs: TalkRecord): TalkRecord {
  return Object.fromEntries(Object.entries(ours).filter(([name, memory]) => !theirs[name] || !sameMemory(memory, theirs[name])));
}

const storageKey = (save: string) => `stackacres-talk-v1:${save}`;

export function readTalkRecord(save: string): TalkRecord {
  try {
    return parseTalkRecord(JSON.parse(window.localStorage.getItem(storageKey(save)) ?? "null")) ?? {};
  } catch {
    return {};
  }
}

export function writeTalkRecord(save: string, record: TalkRecord): void {
  try {
    window.localStorage.setItem(storageKey(save), JSON.stringify(record));
  } catch {
    // Storage is full or turned off. They forget, and the talk goes on.
  }
}

/** A memory from a later day belongs to an older save, so it is ignored. */
export function recall(save: string, npc: string, day: number): TalkMemory {
  const found = readTalkRecord(save)[npc];
  return found && (found.lastDay ?? 0) <= day ? found : FRESH_MEMORY;
}

export function afterTalk(memory: TalkMemory, said: readonly string[], day: number, matter = memory.matter): TalkMemory {
  const seen = recentKeys([...memory.seen, ...said]);
  return { talks: memory.talks + (memory.lastDay === day ? 0 : 1), lastDay: day, seen, matter };
}

/** Joined with what is stored, since the farm's own copy may have arrived while they were talking. */
export function remember(save: string, npc: string, memory: TalkMemory): void {
  const record = readTalkRecord(save);
  const stored = record[npc];
  const usable = stored && (stored.lastDay ?? 0) <= (memory.lastDay ?? 0);
  writeTalkRecord(save, { ...record, [npc]: usable ? joinMemory(stored, memory) : memory });
}
