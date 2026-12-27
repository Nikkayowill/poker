import type { RandomInt } from "@/lib/game/deck";
import type { Card, Rank } from "@/lib/game/types";

export const MEMORY_PAIRS = 8;

export const MEMORY_MAX_PAIRS = 15;
export const MEMORY_MAX_TILES = MEMORY_MAX_PAIRS * 2;

export const MEMORY_RANKS: readonly Rank[] = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"];

export function memoryColumnsFor(pairs: number): number {
  if (pairs <= 8) return 4;
  if (pairs <= 10) return 5;
  return 6;
}

export function memoryPairsOf(round: Pick<MemoryRound, "tiles">): number {
  return round.tiles.length / 2;
}

/** Past thirteen pairs a rank appears four times, so the colour has to match as well. */
export function memoryTilesMatch(a: Card, b: Card, pairs: number): boolean {
  if (a.rank !== b.rank) return false;
  if (pairs <= MEMORY_RANKS.length) return true;
  return isRed(a) === isRed(b);
}

function isRed(card: Card): boolean {
  return card.suit === "hearts" || card.suit === "diamonds";
}

export type MemoryStatus = "playing" | "solved";

export interface MemoryRound {
  tiles: Card[];
  matched: number[];
  revealed: number[];
  turns: number;
  status: MemoryStatus;
  startedAt: string;
  finishedAt: string | null;
}

export function dealMemoryTiles(randomInt: RandomInt, pairs: number = MEMORY_PAIRS): Card[] {
  if (!Number.isInteger(pairs) || pairs < 2 || pairs > MEMORY_MAX_PAIRS) {
    throw new Error(`A memory board is 2 to ${MEMORY_MAX_PAIRS} pairs.`);
  }
  const tiles: Card[] =
    pairs <= MEMORY_RANKS.length
      ? MEMORY_RANKS.slice(0, pairs).flatMap((rank) => [
        { rank, suit: "spades" as const },
        { rank, suit: "hearts" as const },
      ])
      : [
        ...MEMORY_RANKS.flatMap((rank) => [
          { rank, suit: "spades" as const },
          { rank, suit: "clubs" as const },
        ]),
        ...MEMORY_RANKS.slice(0, pairs - MEMORY_RANKS.length).flatMap((rank) => [
          { rank, suit: "hearts" as const },
          { rank, suit: "diamonds" as const },
        ]),
      ];
  for (let index = tiles.length - 1; index > 0; index -= 1) {
    const swapWith = randomInt(index + 1);
    [tiles[index], tiles[swapWith]] = [tiles[swapWith], tiles[index]];
  }
  return tiles;
}

export function startMemoryRound(tiles: Card[], now: Date): MemoryRound {
  if (tiles.length % 2 !== 0 || tiles.length < 4 || tiles.length > MEMORY_MAX_TILES) {
    throw new Error(`A memory board is an even number of tiles, at most ${MEMORY_MAX_TILES}.`);
  }
  return {
    tiles: [...tiles],
    matched: [],
    revealed: [],
    turns: 0,
    status: "playing",
    startedAt: now.toISOString(),
    finishedAt: null,
  };
}

export type MemoryFlipProblem = "finished" | "out-of-range" | "already-matched" | "already-up";

export function memoryFlipProblem(round: MemoryRound, index: number): MemoryFlipProblem | null {
  if (round.status !== "playing") return "finished";
  if (!Number.isInteger(index) || index < 0 || index >= round.tiles.length) return "out-of-range";
  if (round.matched.includes(index)) return "already-matched";
  // Re-flipping a card already up would be a free peek at the next one.
  if (round.revealed.includes(index)) return "already-up";
  return null;
}

export function flipMemoryTile(round: MemoryRound, index: number, now: Date): MemoryRound {
  if (memoryFlipProblem(round, index)) return round;

  const standing = round.revealed.length >= 2 ? [] : round.revealed;
  if (standing.includes(index)) return round;

  const revealed = [...standing, index];
  if (revealed.length < 2) return { ...round, revealed };

  const [first, second] = revealed;
  const turns = round.turns + 1;

  if (!memoryTilesMatch(round.tiles[first], round.tiles[second], memoryPairsOf(round))) {
    return { ...round, revealed, turns };
  }

  const matched = [...round.matched, first, second];
  const solved = matched.length >= round.tiles.length;
  return {
    ...round,
    matched,
    revealed: [],
    turns,
    status: solved ? "solved" : "playing",
    finishedAt: solved ? now.toISOString() : null,
  };
}

