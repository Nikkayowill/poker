import { describe, expect, it } from "vitest";
import {
  ANTE_UP_MEMORY_MAX_TURNS,
  LEGACY_MEMORY_RUNGS,
  anteUpMemoryFlipProblem,
  anteUpMemoryPayout,
  flipAnteUpMemoryTile,
  resignAnteUpMemory,
  startAnteUpMemory,
  memoryStakeRules,
  toAnteUpMemorySnapshot,
  type AnteUpMemoryAttempt,
} from "./ante-up-memory";
import {
  MEMORY_PAIRS,
  MEMORY_RANKS,
  startMemoryRound,
  type MemoryRound,
} from "./puzzles/memory";
import type { Card } from "@/lib/game/types";

const START = new Date("2026-08-21T12:00:00Z");

function orderedTiles(): Card[] {
  return MEMORY_RANKS.slice(0, MEMORY_PAIRS).flatMap((rank) => [
    { rank, suit: "spades" as const },
    { rank, suit: "hearts" as const },
  ]);
}

function orderedAttempt(wager: number, now: Date): AnteUpMemoryAttempt {
  return {
    wager,
    board: startMemoryRound(orderedTiles(), now),
    status: "active",
    startedAt: now.toISOString(),
  };
}

function takeMatchedPair(attempt: AnteUpMemoryAttempt, pair: number, now = START): AnteUpMemoryAttempt {
  const first = flipAnteUpMemoryTile(attempt, pair * 2, now);
  return flipAnteUpMemoryTile(first, pair * 2 + 1, now);
}

function clearBoard(attempt: AnteUpMemoryAttempt, now = START): AnteUpMemoryAttempt {
  let current = attempt;
  for (let pair = 0; pair < MEMORY_PAIRS; pair += 1) current = takeMatchedPair(current, pair, now);
  return current;
}

function forceMismatches(attempt: AnteUpMemoryAttempt, targetTurns: number, now = START): AnteUpMemoryAttempt {
  const cycle = [0, 2, 4, 6, 8, 10, 12, 14];
  let current = attempt;
  let step = 0;
  while (current.status === "active" && current.board.turns < targetTurns) {
    current = flipAnteUpMemoryTile(current, cycle[step % cycle.length], now);
    step += 1;
    if (step > 200) throw new Error("stuck forcing mismatches");
  }
  return current;
}

function fakeSolvedBoard(turns: number): MemoryRound {
  return { ...startMemoryRound(orderedTiles(), START), status: "solved", turns, finishedAt: START.toISOString() };
}

describe("flipAnteUpMemoryTile", () => {
  it("wins the moment the board clears, whatever turn it happens on", () => {
    const attempt = orderedAttempt(1000, START);
    const solved = clearBoard(attempt, START);
    expect(solved.status).toBe("won");
    expect(solved.board.status).toBe("solved");
    expect(solved.board.turns).toBe(MEMORY_PAIRS);
  });

  it("refuses a flip once the attempt is over, without touching state", () => {
    const attempt = orderedAttempt(500, START);
    const finished = resignAnteUpMemory(attempt);
    expect(anteUpMemoryFlipProblem(finished, 0)).toBe("finished");
    expect(flipAnteUpMemoryTile(finished, 0, START)).toBe(finished);
  });

  // Lowering the cap must not take the wager of someone already playing under the old one.
  it("judges an attempt by its own stored cap, not the current constant", () => {
    const generous = ANTE_UP_MEMORY_MAX_TURNS + 4;
    const attempt: AnteUpMemoryAttempt = { ...orderedAttempt(500, START), maxTurns: generous };

    expect(forceMismatches(attempt, ANTE_UP_MEMORY_MAX_TURNS + 1, START).status).toBe("active");
    expect(forceMismatches(attempt, generous, START).status).toBe("lost");
  });

  it("falls back to the constant for a row written before the cap was stored", () => {
    const legacy = orderedAttempt(500, START);
    expect(legacy.maxTurns).toBeUndefined();
    expect(forceMismatches(legacy, ANTE_UP_MEMORY_MAX_TURNS - 1, START).status).toBe("active");
    expect(forceMismatches(legacy, ANTE_UP_MEMORY_MAX_TURNS, START).status).toBe("lost");
  });
});

describe("anteUpMemoryPayout", () => {
  it("scales the multiplier down as turns climb toward the cap", () => {
    expect(anteUpMemoryPayout({ wager: 1000, board: fakeSolvedBoard(MEMORY_PAIRS) })).toBe(3000);
    expect(anteUpMemoryPayout({ wager: 1000, board: fakeSolvedBoard(10) })).toBe(2000);
    expect(anteUpMemoryPayout({ wager: 1000, board: fakeSolvedBoard(12) })).toBe(1300);
    expect(anteUpMemoryPayout({ wager: 1000, board: fakeSolvedBoard(14) })).toBe(900);
    expect(anteUpMemoryPayout({ wager: 1000, board: fakeSolvedBoard(16) })).toBe(600);
  });
});

describe("toAnteUpMemorySnapshot", () => {
  it("sends no card for a face-down tile, and reveals only what is face up", () => {
    const flipped = flipAnteUpMemoryTile(orderedAttempt(500, START), 0, START);
    const snap = toAnteUpMemorySnapshot(flipped, { id: "a1", version: 1 });
    expect(snap.board[0]).toEqual(flipped.board.tiles[0]);
    snap.board.forEach((tile, index) => {
      if (index !== 0) expect(tile).toBeNull();
    });
  });
});

describe("stake bands", () => {
  const sequential = (max: number) => max - 1;

  it.each([
    [0, 8, 20, 4],
    [9_999, 8, 20, 4],
    [10_000, 10, 24, 5],
    [100_000, 12, 28, 6],
    [1_000_000, 15, 34, 6],
  ])("a %i wager deals %i pairs with a %i-turn cap, %i columns", (wager, pairs, maxTurns, columns) => {
    const attempt = startAnteUpMemory(sequential, wager, START);
    expect(attempt.board.tiles).toHaveLength(pairs * 2);
    expect(attempt.maxTurns).toBe(maxTurns);
    expect(attempt.rungs).toEqual(memoryStakeRules(wager).rungs);
    const snap = toAnteUpMemorySnapshot(attempt, { id: "a1", version: 1 });
    expect(snap.pairs).toBe(pairs);
    expect(snap.maxTurns).toBe(maxTurns);
    expect(snap.columns).toBe(columns);
    expect(snap.board).toHaveLength(pairs * 2);
    expect(snap.rungs).toEqual(memoryStakeRules(wager).rungs);
  });

  it("pays a new attempt from its own ladder", () => {
    const attempt = startAnteUpMemory(sequential, 1_000_000, START);
    const board = { ...attempt.board, status: "solved" as const, turns: 27 };
    expect(anteUpMemoryPayout({ ...attempt, board })).toBe(1_800_000);
    expect(anteUpMemoryPayout({ ...attempt, board: { ...board, turns: 28 } })).toBe(200_000);
  });

  it("settles an attempt stored before ladders were copied on at the old rates", () => {
    const legacy = orderedAttempt(1000, START);
    expect(legacy.rungs).toBeUndefined();
    expect(toAnteUpMemorySnapshot(legacy, { id: "a1", version: 1 }).rungs).toEqual(LEGACY_MEMORY_RUNGS);
    expect(anteUpMemoryPayout({ ...legacy, board: fakeSolvedBoard(12) })).toBe(1300);
  });
});
