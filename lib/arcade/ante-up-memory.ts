import {
  dealMemoryTiles,
  flipMemoryTile,
  memoryColumnsFor,
  memoryFlipProblem,
  memoryPairsOf,
  startMemoryRound,
  MEMORY_PAIRS,
  type MemoryFlipProblem,
  type MemoryRound,
} from "./puzzles/memory";
import { stakePressure, type StakePressure } from "./stake-pressure";
import type { RandomInt } from "@/lib/game/deck";
import type { Card } from "@/lib/game/types";

/** This cap and LEGACY_MEMORY_RUNGS are only for attempts stored before the rules were copied onto them. */
export const ANTE_UP_MEMORY_MAX_TURNS = 16;

export function wagerMultiplierForTurns(
  turns: number,
  rungs: readonly MemoryPayoutRung[] = LEGACY_MEMORY_RUNGS,
): number {
  const rung = rungs.find((candidate) => turns <= candidate.upTo) ?? rungs[rungs.length - 1];
  return rung.multiplier;
}

export interface MemoryPayoutRung {
  upTo: number;
  multiplier: number;
}

export const LEGACY_MEMORY_RUNGS: readonly MemoryPayoutRung[] = [
  { upTo: MEMORY_PAIRS, multiplier: 3 },
  { upTo: 10, multiplier: 2 },
  { upTo: 12, multiplier: 1.3 },
  { upTo: 14, multiplier: 0.9 },
  { upTo: 16, multiplier: 0.6 },
];

export interface MemoryStakeRules {
  pairs: number;
  maxTurns: number;
  rungs: readonly MemoryPayoutRung[];
}

export const MEMORY_RULES_BY_PRESSURE: Readonly<Record<StakePressure, MemoryStakeRules>> = {
  0: {
    pairs: 8,
    maxTurns: 20,
    rungs: [
      { upTo: 12, multiplier: 2 },
      { upTo: 14, multiplier: 1.5 },
      { upTo: 17, multiplier: 1.2 },
      { upTo: 20, multiplier: 0.5 },
    ],
  },
  1: {
    pairs: 10,
    maxTurns: 24,
    rungs: [
      { upTo: 15, multiplier: 3 },
      { upTo: 17, multiplier: 2 },
      { upTo: 19, multiplier: 1.5 },
      { upTo: 24, multiplier: 0.4 },
    ],
  },
  2: {
    pairs: 12,
    maxTurns: 28,
    rungs: [
      { upTo: 18, multiplier: 3 },
      { upTo: 20, multiplier: 2.2 },
      { upTo: 22, multiplier: 1.6 },
      { upTo: 28, multiplier: 0.3 },
    ],
  },
  3: {
    pairs: 15,
    maxTurns: 34,
    rungs: [
      { upTo: 22, multiplier: 3.5 },
      { upTo: 24, multiplier: 2.5 },
      { upTo: 27, multiplier: 1.8 },
      { upTo: 34, multiplier: 0.2 },
    ],
  },
};

export function memoryStakeRules(wager: number): MemoryStakeRules {
  return MEMORY_RULES_BY_PRESSURE[stakePressure(wager)];
}

export const MEMORY_PRESSURE_RULES = {
  1: ["10 pairs on a 5 by 4 board, 24 turns to clear it.", "Profit needs 19 turns or fewer."],
  2: ["12 pairs on a 6 by 4 board, 28 turns to clear it.", "Profit needs 22 turns or fewer."],
  3: [
    "15 pairs on a 6 by 5 board, 34 turns to clear it.",
    "Aces and kings come as a black pair and a red pair, so colour has to match too.",
    "Profit needs 27 turns or fewer.",
  ],
} as const;

export type AnteUpMemoryStatus = "active" | "won" | "lost";

export interface AnteUpMemoryAttempt {
  wager: number;
  board: MemoryRound;
  status: AnteUpMemoryStatus;
  startedAt: string;
  maxTurns?: number;
  rungs?: readonly MemoryPayoutRung[];
}

function attemptRungs(attempt: Pick<AnteUpMemoryAttempt, "rungs">): readonly MemoryPayoutRung[] {
  return attempt.rungs ?? LEGACY_MEMORY_RUNGS;
}

function attemptMaxTurns(attempt: Pick<AnteUpMemoryAttempt, "maxTurns">): number {
  return attempt.maxTurns ?? ANTE_UP_MEMORY_MAX_TURNS;
}

export function startAnteUpMemory(randomInt: RandomInt, wager: number, now: Date): AnteUpMemoryAttempt {
  const rules = memoryStakeRules(wager);
  return {
    wager,
    board: startMemoryRound(dealMemoryTiles(randomInt, rules.pairs), now),
    status: "active",
    startedAt: now.toISOString(),
    maxTurns: rules.maxTurns,
    rungs: rules.rungs,
  };
}

export function anteUpMemoryFlipProblem(attempt: AnteUpMemoryAttempt, index: number): MemoryFlipProblem | null {
  if (attempt.status !== "active") return "finished";
  return memoryFlipProblem(attempt.board, index);
}

export function flipAnteUpMemoryTile(attempt: AnteUpMemoryAttempt, index: number, now: Date): AnteUpMemoryAttempt {
  if (anteUpMemoryFlipProblem(attempt, index)) return attempt;

  const board = flipMemoryTile(attempt.board, index, now);
  if (board.status === "solved") return { ...attempt, board, status: "won" };
  if (board.turns >= attemptMaxTurns(attempt)) return { ...attempt, board, status: "lost" };
  return { ...attempt, board, status: "active" };
}

export function resignAnteUpMemory(attempt: AnteUpMemoryAttempt): AnteUpMemoryAttempt {
  if (attempt.status !== "active") return attempt;
  return { ...attempt, status: "lost" };
}

export function anteUpMemoryPayout(attempt: Pick<AnteUpMemoryAttempt, "wager" | "board" | "rungs">): number {
  if (attempt.board.status !== "solved") return 0;
  return Math.round(attempt.wager * wagerMultiplierForTurns(attempt.board.turns, attemptRungs(attempt)));
}

export interface AnteUpMemorySnapshot {
  id: string;
  wager: number;
  version: number;
  status: AnteUpMemoryStatus;
  board: (Card | null)[];
  matched: number[];
  revealed: number[];
  turns: number;
  maxTurns: number;
  pairs: number;
  columns: number;
  perfectTurns: number;
  rungs: MemoryPayoutRung[];
  payout: number;
}

/** Face-down cards go out as null: the deal never reaches the client. */
export function toAnteUpMemorySnapshot(
  attempt: AnteUpMemoryAttempt,
  meta: { id: string; version: number },
): AnteUpMemorySnapshot {
  const round = attempt.board;
  const shown = new Set([...round.matched, ...round.revealed]);
  return {
    id: meta.id,
    wager: attempt.wager,
    version: meta.version,
    status: attempt.status,
    board: round.tiles.map((card, index) => (shown.has(index) ? { ...card } : null)),
    matched: [...round.matched],
    revealed: [...round.revealed],
    turns: round.turns,
    maxTurns: attemptMaxTurns(attempt),
    pairs: memoryPairsOf(round),
    columns: memoryColumnsFor(memoryPairsOf(round)),
    perfectTurns: memoryPairsOf(round),
    rungs: attemptRungs(attempt).map((rung) => ({ ...rung })),
    payout: anteUpMemoryPayout(attempt),
  };
}
