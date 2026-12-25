/**
 * What each person remembers about talking with the farmer, kept on this device: how many times they have
 * talked, the farm day of the last time, and the lines they said lately so they don't repeat themselves.
 * It only shapes what they say. It holds no game truth, so it doesn't need the server.
 */

/** Lines remembered per person. */
const SEEN_MAX = 40;

export interface TalkMemory {
  talks: number;
  lastDay: number | null;
  seen: readonly string[];
}

export const FRESH_MEMORY: TalkMemory = { talks: 0, lastDay: null, seen: [] };

type Store = Record<string, TalkMemory>;

function key(save: string): string {
  return `stackacres-talk-v1:${save}`;
}

function read(save: string): Store {
  try {
    const raw = window.localStorage.getItem(key(save));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? (parsed as Store) : {};
  } catch {
    return {};
  }
}

/** What they remember as of farm day `day`. A memory from a later day belongs to an older save, so it is ignored. */
export function recall(save: string, npc: string, day: number): TalkMemory {
  const found = read(save)[npc];
  if (!found || typeof found.talks !== "number" || !Array.isArray(found.seen)) return FRESH_MEMORY;
  if (found.lastDay !== null && (typeof found.lastDay !== "number" || found.lastDay > day)) return FRESH_MEMORY;
  return found;
}

/**
 * The memory after a conversation that said `said` on farm day `day`. A day counts once however many times they
 * talk, so tapping someone over and over doesn't open up their deeper stories.
 */
export function afterTalk(memory: TalkMemory, said: readonly string[], day: number): TalkMemory {
  const seen = [...memory.seen.filter((line) => !said.includes(line)), ...said].slice(-SEEN_MAX);
  return { talks: memory.talks + (memory.lastDay === day ? 0 : 1), lastDay: day, seen };
}

export function remember(save: string, npc: string, memory: TalkMemory): void {
  try {
    window.localStorage.setItem(key(save), JSON.stringify({ ...read(save), [npc]: memory }));
  } catch {
    // Private mode or a full store: they just won't remember this time.
  }
}
