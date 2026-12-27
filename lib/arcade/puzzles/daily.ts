import { hashString } from "@/lib/seeded-random";

/** Fixed forever: moving it renumbers every past puzzle and changes which one each day gets. */
export const PUZZLE_EPOCH_DAY = "2026-01-01";

const MS_PER_DAY = 86_400_000;

export type PuzzleDay = string;

export function puzzleDay(now: Date): PuzzleDay {
  return now.toISOString().slice(0, 10);
}

function dayStartMs(day: PuzzleDay): number {
  const parsed = Date.parse(`${day}T00:00:00Z`);
  if (Number.isNaN(parsed)) throw new Error(`Not a calendar day: ${day}`);
  return parsed;
}

export function puzzleNumber(day: PuzzleDay): number {
  return Math.round((dayStartMs(day) - dayStartMs(PUZZLE_EPOCH_DAY)) / MS_PER_DAY) + 1;
}

export function previousDay(day: PuzzleDay): PuzzleDay {
  return new Date(dayStartMs(day) - MS_PER_DAY).toISOString().slice(0, 10);
}

export function msUntilNextPuzzle(now: Date): number {
  const next = dayStartMs(puzzleDay(now)) + MS_PER_DAY;
  return Math.max(0, next - now.getTime());
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/**
 * Walks the pool by a stride coprime to its size, so every entry is used once before any repeats.
 * Changing a salt changes today's puzzle for people already playing it.
 */
export function dailyIndex(day: PuzzleDay, poolSize: number, salt: string): number {
  if (!Number.isInteger(poolSize) || poolSize <= 0) {
    throw new Error("A puzzle pool needs at least one entry.");
  }
  if (poolSize === 1) return 0;

  let stride = (hashString(`${salt}:stride`) % (poolSize - 1)) + 1;
  while (gcd(stride, poolSize) !== 1) stride = (stride % (poolSize - 1)) + 1;

  const offset = hashString(`${salt}:offset`) % poolSize;
  const n = puzzleNumber(day);
  return (((n * stride + offset) % poolSize) + poolSize) % poolSize;
}

export function pickDaily<T>(pool: readonly T[], day: PuzzleDay, salt: string): T {
  return pool[dailyIndex(day, pool.length, salt)];
}
