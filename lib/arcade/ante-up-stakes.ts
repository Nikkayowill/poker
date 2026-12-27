import { lowestTierFor, stakePressureThreshold, tierAllowedFor, type TierLadder } from "./stake-pressure";

export const ANTE_UP_GAMES = [
  "sudoku",
  "minesweeper",
  "nonogram",
  "memory-match",
  "word-stack",
  "connections",
  "blockudoku",
  "word-fill-in",
  "sequence-recall",
  "quick-math",
  "pattern-predictor",
  "trivia-blitz",
  "lights-out",
  "word-guess",
] as const;

export type AnteUpGame = (typeof ANTE_UP_GAMES)[number];

/** The floor for a nonzero wager on any solo game. There is no ceiling: a bigger stake plays a harder board instead. */
export const MIN_ANTE_UP_WAGER = 500;

export const ANTE_UP_TIER_LADDERS: Partial<Record<AnteUpGame, TierLadder<string>>> = {
  sudoku: { tiers: ["easy", "medium", "hard", "expert"], minTierByPressure: [0, 1, 2, 3] },
  minesweeper: { tiers: ["beginner", "intermediate", "expert", "master"], minTierByPressure: [0, 1, 2, 3] },
  nonogram: { tiers: ["easy", "medium", "hard", "expert", "master"], minTierByPressure: [0, 1, 2, 3] },
  blockudoku: { tiers: ["casual", "standard", "hardcore"], minTierByPressure: [0, 1, 2, 2] },
  "word-fill-in": { tiers: ["quick", "marathon"], minTierByPressure: [0, 1, 1, 1] },
};

export function anteUpTierAllowed(game: AnteUpGame, tier: string | null, wager: number): boolean {
  const ladder = ANTE_UP_TIER_LADDERS[game];
  if (!ladder || tier === null) return true;
  return tierAllowedFor(ladder, tier, wager);
}

/** The current tier if the stake still allows it, else the easiest one that does. */
export function tierForStake<T extends string>(game: AnteUpGame, current: T, wager: number): T {
  return anteUpTierAllowed(game, current, wager) ? current : (lowestTierFor(ANTE_UP_TIER_LADDERS[game]!, wager) as T);
}

/** "10k" for a tier that stakes of 10k or more can't play. */
export function tierLockedFrom(game: AnteUpGame, tier: string): string | null {
  const ladder = ANTE_UP_TIER_LADDERS[game];
  const index = ladder?.tiers.indexOf(tier) ?? -1;
  const band = ([1, 2, 3] as const).find((pressure) => (ladder?.minTierByPressure[pressure] ?? 0) > index);
  return band ? stakePressureThreshold(band).replace("+", "") : null;
}

export function anteUpStakeProblem(game: AnteUpGame, tier: string | null, wager: number): string | null {
  if (anteUpTierAllowed(game, tier, wager)) return null;
  const ladder = ANTE_UP_TIER_LADDERS[game]!;
  const lowest = lowestTierFor(ladder, wager);
  const name = lowest.charAt(0).toUpperCase() + lowest.slice(1);
  return `A ${wager.toLocaleString()} Gold stake plays ${name} or harder. Pick a harder board or a smaller stake.`;
}
