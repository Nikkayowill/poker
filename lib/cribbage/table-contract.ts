import type { CribbageSeat } from "./types";

export interface CribbageOutcome {
  /** Null exactly when the table ended on a forfeit. */
  winner: CribbageSeat | null;
  reason: string;
  forfeited: CribbageSeat[];
}

export type CribbageMoveResult<TState> =
  | { next: TState }
  | { reject: string };

export interface CribbageGame<TState, TMove, TSnapshot> {
  id: string;
  label: string;
  createState(seed: number, now: number, playerCount: number): TState;
  applyMove(state: TState, seat: CribbageSeat, move: TMove, now: number): CribbageMoveResult<TState>;
  /** The turn clock: a seat that runs out of time forfeits. Null when nothing changed. */
  tick?(state: TState, now: number): TState | null;
  result(state: TState): CribbageOutcome | null;
  snapshot(state: TState, seat: CribbageSeat | null, now: number): TSnapshot;
  resign?(state: TState, seat: CribbageSeat, now: number): TState;
}

export function defineCribbageGame<TState, TMove, TSnapshot>(
  game: CribbageGame<TState, TMove, TSnapshot>,
): CribbageGame<TState, TMove, TSnapshot> {
  return game;
}
