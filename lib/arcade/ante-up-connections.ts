import { ladderMultiplier, type WagerLadder } from "./ante-up-ladder";
import { CONNECTIONS_MAX_MISTAKES, type ConnectionsRound } from "./puzzles/connections";
import { stakePressure, type StakePressure } from "./stake-pressure";

export { MIN_ANTE_UP_WAGER } from "./ante-up-stakes";

/** For wagers opened before ladders were stored on them. */
export const WAGER_MULTIPLIER_BY_MISTAKES: WagerLadder = {
  0: 4, 1: 2.2, 2: 1.2, 3: 0.6,
};

const CONNECTIONS_MISTAKES_BY_PRESSURE: Readonly<Record<StakePressure, number>> = {
  0: CONNECTIONS_MAX_MISTAKES,
  1: 3,
  2: 2,
  3: 2,
};

export const CONNECTIONS_LADDER_BY_PRESSURE: Readonly<Record<StakePressure, WagerLadder>> = {
  0: { 0: 3, 1: 1.6, 2: 1.2, 3: 1.05 },
  1: { 0: 3.2, 1: 0.5, 2: 0.2 },
  2: { 0: 2.2, 1: 0.3 },
  3: { 0: 1.6, 1: 0.2 },
};

export interface ConnectionsStakeRules {
  maxMistakes: number;
  ladder: WagerLadder;
}

export function connectionsStakeRules(wager: number): ConnectionsStakeRules {
  const pressure = stakePressure(wager);
  return {
    maxMistakes: CONNECTIONS_MISTAKES_BY_PRESSURE[pressure],
    ladder: CONNECTIONS_LADDER_BY_PRESSURE[pressure],
  };
}

export const CONNECTIONS_PRESSURE_RULES = {
  1: ["3 mistakes end the board instead of 4.", "Only a clean solve profits: 3.2x. One mistake pays back 0.5x."],
  2: ["2 mistakes end the board instead of 4.", "Only a clean solve profits: 2.2x. One mistake pays back 0.3x."],
  3: ["2 mistakes end the board instead of 4.", "Only a clean solve profits: 1.6x. One mistake pays back 0.2x."],
} as const;

export const CONNECTIONS_LADDER_FLOOR = 0.6;

const DAILY_BONUS_MULTIPLIER_BY_MISTAKES: Readonly<Record<number, number>> = {
  0: 3.0, 1: 2.0, 2: 1.5, 3: 1.1,
};

export function anteUpConnectionsPayout(input: {
  wager: number;
  puzzle: Pick<ConnectionsRound, "status" | "mistakes">;
  ladder?: WagerLadder;
}): number {
  if (input.puzzle.status !== "won") return 0;
  const multiplier = ladderMultiplier(
    input.ladder,
    WAGER_MULTIPLIER_BY_MISTAKES,
    input.puzzle.mistakes,
    Math.min(CONNECTIONS_LADDER_FLOOR, ...Object.values(input.ladder ?? {})),
  );
  return Math.round(input.wager * multiplier);
}

export function connectionsDailyBonusMultiplier(round: Pick<ConnectionsRound, "status" | "mistakes">): number {
  if (round.status === "lost") return 1.0;
  return DAILY_BONUS_MULTIPLIER_BY_MISTAKES[round.mistakes] ?? 1.0;
}
