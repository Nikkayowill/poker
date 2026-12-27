import { describe, expect, it } from "vitest";
import {
  MEMORY_MAX_PAIRS,
  MEMORY_PAIRS,
  MEMORY_RANKS,
  dealMemoryTiles,
  flipMemoryTile,
  memoryColumnsFor,
  memoryFlipProblem,
  memoryTilesMatch,
  startMemoryRound,
  type MemoryRound,
} from "./memory";
import type { Card } from "@/lib/game/types";

const START = new Date("2026-08-06T12:00:00Z");
const LATER = new Date("2026-08-06T12:03:44Z");

function orderedTiles(): Card[] {
  return MEMORY_RANKS.slice(0, MEMORY_PAIRS).flatMap((rank) => [
    { rank, suit: "spades" as const },
    { rank, suit: "hearts" as const },
  ]);
}

function orderedRound(): MemoryRound {
  return startMemoryRound(orderedTiles(), START);
}

function takePair(round: MemoryRound, pair: number, now = START): MemoryRound {
  const first = flipMemoryTile(round, pair * 2, now);
  return flipMemoryTile(first, pair * 2 + 1, now);
}

describe("the board", () => {
  it("deals exactly two of every rank", () => {
    const counts = new Map<string, number>();
    for (const tile of dealMemoryTiles((max) => max - 1)) {
      counts.set(tile.rank, (counts.get(tile.rank) ?? 0) + 1);
    }
    expect(counts.size).toBe(MEMORY_PAIRS);
    for (const count of counts.values()) expect(count).toBe(2);
  });
});

describe("flipMemoryTile", () => {
  it("keeps a matching pair up and counts the turn", () => {
    const round = takePair(orderedRound(), 0);
    expect(round.matched).toEqual([0, 1]);
    expect(round.revealed).toEqual([]);
    expect(round.turns).toBe(1);
  });

  it("leaves a non-matching pair face up so the player can see it", () => {
    const first = flipMemoryTile(orderedRound(), 0, START);
    const round = flipMemoryTile(first, 2, START);
    expect(round.revealed).toEqual([0, 2]);
    expect(round.matched).toEqual([]);
    expect(round.turns).toBe(1);
  });

  it("sweeps a standing non-match when the next card is turned", () => {
    const first = flipMemoryTile(orderedRound(), 0, START);
    const missed = flipMemoryTile(first, 2, START);
    const next = flipMemoryTile(missed, 4, START);
    expect(next.revealed).toEqual([4]);
    expect(next.turns).toBe(1);
  });

  it("refuses a free peek at a card already face up", () => {
    const round = flipMemoryTile(orderedRound(), 0, START);
    expect(memoryFlipProblem(round, 0)).toBe("already-up");
    expect(flipMemoryTile(round, 0, START)).toBe(round);
  });

  it("refuses a card already matched", () => {
    const round = takePair(orderedRound(), 0);
    expect(memoryFlipProblem(round, 0)).toBe("already-matched");
    expect(flipMemoryTile(round, 0, START)).toBe(round);
  });

  it("refuses an index off the board", () => {
    const round = orderedRound();
    expect(memoryFlipProblem(round, -1)).toBe("out-of-range");
    expect(memoryFlipProblem(round, MEMORY_PAIRS * 2)).toBe("out-of-range");
    expect(memoryFlipProblem(round, 1.5)).toBe("out-of-range");
  });

  it("solves the board on the last pair and stamps the clock", () => {
    let round = orderedRound();
    for (let pair = 0; pair < MEMORY_PAIRS; pair += 1) round = takePair(round, pair, LATER);
    expect(round.status).toBe("solved");
    expect(round.matched).toHaveLength(MEMORY_PAIRS * 2);
    expect(round.turns).toBe(MEMORY_PAIRS);
    expect(round.finishedAt).toBe(LATER.toISOString());
  });

  it("is inert once cleared", () => {
    let round = orderedRound();
    for (let pair = 0; pair < MEMORY_PAIRS; pair += 1) round = takePair(round, pair);
    expect(memoryFlipProblem(round, 0)).toBe("finished");
    expect(flipMemoryTile(round, 0, START)).toBe(round);
  });
});

describe("bigger boards", () => {
  it.each([
    [10, 5],
    [12, 6],
    [15, 6],
  ])("deals %i pairs, each exactly twice, %i columns wide", (pairs, columns) => {
    const round = startMemoryRound(dealMemoryTiles((max) => max - 1, pairs), START);
    expect(round.tiles).toHaveLength(pairs * 2);
    const counts = new Map<string, number>();
    for (const tile of round.tiles) {
      const key = pairs > 13 ? `${tile.rank}:${tile.suit === "hearts" || tile.suit === "diamonds"}` : tile.rank;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(counts.size).toBe(pairs);
    for (const count of counts.values()) expect(count).toBe(2);
    expect(memoryColumnsFor(pairs)).toBe(columns);
  });

  it("matches colour as well as rank once ranks repeat", () => {
    const blackAce: Card = { rank: "A", suit: "spades" };
    expect(memoryTilesMatch(blackAce, { rank: "A", suit: "clubs" }, MEMORY_MAX_PAIRS)).toBe(true);
    expect(memoryTilesMatch(blackAce, { rank: "A", suit: "hearts" }, MEMORY_MAX_PAIRS)).toBe(false);
    expect(memoryTilesMatch(blackAce, { rank: "A", suit: "hearts" }, MEMORY_PAIRS)).toBe(true);
  });

  it("clears a 30-tile board and refuses an index past it", () => {
    let round = startMemoryRound(dealMemoryTiles(() => 0, MEMORY_MAX_PAIRS), START);
    expect(memoryFlipProblem(round, 29)).toBeNull();
    expect(memoryFlipProblem(round, 30)).toBe("out-of-range");
    const pairs = MEMORY_MAX_PAIRS;
    const byKey = new Map<string, number[]>();
    round.tiles.forEach((tile, index) => {
      const key = `${tile.rank}:${tile.suit === "hearts" || tile.suit === "diamonds"}`;
      byKey.set(key, [...(byKey.get(key) ?? []), index]);
    });
    for (const [a, b] of byKey.values()) {
      round = flipMemoryTile(flipMemoryTile(round, a, START), b, LATER);
    }
    expect(round.status).toBe("solved");
    expect(round.turns).toBe(pairs);
  });
});
