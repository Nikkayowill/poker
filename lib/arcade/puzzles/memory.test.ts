import { describe, expect, it } from "vitest";
import {
  MEMORY_COLUMNS,
  MEMORY_MAX_PAIRS,
  MEMORY_PAIRS,
  MEMORY_RANKS,
  MEMORY_TILES,
  PERFECT_TURNS,
  dealMemoryRound,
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

/** A board laid out in a known order: pairs sit side by side, 0-1, 2-3, and so on. */
function orderedTiles(): Card[] {
  return MEMORY_RANKS.slice(0, MEMORY_PAIRS).flatMap((rank) => [
    { rank, suit: "spades" as const },
    { rank, suit: "hearts" as const },
  ]);
}

function orderedRound(): MemoryRound {
  return startMemoryRound(orderedTiles(), START);
}

/** Turns over both halves of pair `n` on an ordered board. */
function takePair(round: MemoryRound, pair: number, now = START): MemoryRound {
  const first = flipMemoryTile(round, pair * 2, now);
  return flipMemoryTile(first, pair * 2 + 1, now);
}

describe("the board", () => {
  it("is sixteen tiles, eight ranks twice, in a four-wide grid", () => {
    expect(MEMORY_TILES).toBe(16);
    expect(MEMORY_PAIRS).toBe(8);
    expect(MEMORY_COLUMNS).toBe(4);
    expect(MEMORY_RANKS).toHaveLength(13);
    expect(new Set(MEMORY_RANKS).size).toBe(13);
    expect(new Set(dealMemoryTiles(() => 0).map((tile) => tile.rank))).toEqual(
      new Set(MEMORY_RANKS.slice(0, MEMORY_PAIRS)),
    );
  });

  it("deals exactly two of every rank", () => {
    const counts = new Map<string, number>();
    for (const tile of dealMemoryTiles((max) => max - 1)) {
      counts.set(tile.rank, (counts.get(tile.rank) ?? 0) + 1);
    }
    expect(counts.size).toBe(MEMORY_PAIRS);
    for (const count of counts.values()) expect(count).toBe(2);
  });

  it("gives the two copies of a rank different suits, so the grid is not a spot-the-difference", () => {
    const tiles = dealMemoryTiles((max) => max - 1);
    for (const rank of MEMORY_RANKS.slice(0, MEMORY_PAIRS)) {
      const suits = tiles.filter((tile) => tile.rank === rank).map((tile) => tile.suit);
      expect(new Set(suits).size).toBe(2);
    }
  });

  it("actually shuffles", () => {
    const straight = dealMemoryTiles(() => 0);
    const other = dealMemoryTiles((max) => max - 1);
    expect(straight).not.toEqual(other);
  });

  it("refuses a board that is not the right size", () => {
    expect(() => startMemoryRound([], START)).toThrow(/even number of tiles/);
    expect(() => startMemoryRound(orderedTiles().slice(1), START)).toThrow(/even number of tiles/);
  });
});

describe("flipMemoryTile", () => {
  it("turns one card over without ending a turn", () => {
    const round = flipMemoryTile(orderedRound(), 0, START);
    expect(round.revealed).toEqual([0]);
    expect(round.turns).toBe(0);
    expect(round.matched).toEqual([]);
  });

  it("keeps a matching pair up and counts the turn", () => {
    const round = takePair(orderedRound(), 0);
    expect(round.matched).toEqual([0, 1]);
    expect(round.revealed).toEqual([]);
    expect(round.turns).toBe(1);
  });

  it("leaves a non-matching pair face up so the player can see it", () => {
    // Swept by the NEXT flip rather than by a timer -- a timer would race a
    // slow connection and take the cards away before they had been rendered.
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
    // Turning the same card again to "look once more" would cost no turn,
    // which is the one way to cheat a memory game.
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
    expect(memoryFlipProblem(round, MEMORY_TILES)).toBe("out-of-range");
    expect(memoryFlipProblem(round, 1.5)).toBe("out-of-range");
  });

  it("solves the board on the last pair and stamps the clock", () => {
    let round = orderedRound();
    for (let pair = 0; pair < MEMORY_PAIRS; pair += 1) round = takePair(round, pair, LATER);
    expect(round.status).toBe("solved");
    expect(round.matched).toHaveLength(MEMORY_TILES);
    expect(round.turns).toBe(PERFECT_TURNS);
    expect(round.finishedAt).toBe(LATER.toISOString());
  });

  it("is inert once cleared", () => {
    let round = orderedRound();
    for (let pair = 0; pair < MEMORY_PAIRS; pair += 1) round = takePair(round, pair);
    expect(memoryFlipProblem(round, 0)).toBe("finished");
    expect(flipMemoryTile(round, 0, START)).toBe(round);
  });

  it("does not mutate the round it was given", () => {
    const round = orderedRound();
    flipMemoryTile(round, 0, START);
    expect(round.revealed).toEqual([]);
    expect(round.turns).toBe(0);
  });
});

describe("dealMemoryRound", () => {
  it("opens a playable board with the clock running", () => {
    const round = dealMemoryRound((max) => max - 1, START);
    expect(round.tiles).toHaveLength(MEMORY_TILES);
    expect(round.status).toBe("playing");
    expect(round.startedAt).toBe(START.toISOString());
    expect(round.finishedAt).toBeNull();
  });
});

describe("bigger boards", () => {
  it.each([
    [10, 5],
    [12, 6],
    [15, 6],
  ])("deals %i pairs, each exactly twice, %i columns wide", (pairs, columns) => {
    const round = dealMemoryRound((max) => max - 1, START, pairs);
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

  it("keeps a 16-tile board at four columns", () => {
    expect(memoryColumnsFor(MEMORY_PAIRS)).toBe(MEMORY_COLUMNS);
  });

  it("matches colour as well as rank once ranks repeat", () => {
    const blackAce: Card = { rank: "A", suit: "spades" };
    expect(memoryTilesMatch(blackAce, { rank: "A", suit: "clubs" }, MEMORY_MAX_PAIRS)).toBe(true);
    expect(memoryTilesMatch(blackAce, { rank: "A", suit: "hearts" }, MEMORY_MAX_PAIRS)).toBe(false);
    // Standard boards still match by rank alone.
    expect(memoryTilesMatch(blackAce, { rank: "A", suit: "hearts" }, MEMORY_PAIRS)).toBe(true);
  });

  it("clears a 30-tile board and refuses an index past it", () => {
    let round = dealMemoryRound(() => 0, START, MEMORY_MAX_PAIRS);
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

  it("refuses a board size it cannot deal", () => {
    expect(() => dealMemoryTiles(() => 0, 16)).toThrow();
    expect(() => dealMemoryTiles(() => 0, 1)).toThrow();
  });
});
