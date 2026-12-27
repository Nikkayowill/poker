/**
 * The contract every duel implements, and all the money layer knows about a game: two equal stakes, winner takes
 * both, a draw returns each their own.
 */

export type DuelSeat = 0 | 1;

export const MIN_DUEL_STAKE = 500;

export interface DuelOutcome {
  winner: DuelSeat | null;
  reason: string;
}

export type DuelMoveResult<TState> =
  | { next: TState }
  | { reject: string };

export interface DuelGame<TState, TMove, TSnapshot> {
  id: string;
  label: string;

  createState(seed: number, now: number): TState;

  /** The engine owns turn order; the money layer never checks it. `move` is untrusted. */
  applyMove(state: TState, seat: DuelSeat, move: TMove, now: number): DuelMoveResult<TState>;

  /**
   * Must return null when nothing changed: a fresh object each poll would bump the version and livelock both
   * players.
   */
  tick?(state: TState, now: number): TState | null;

  result(state: TState): DuelOutcome | null;

  snapshot(state: TState, seat: DuelSeat | null, now: number): TSnapshot;

  resign?(state: TState, seat: DuelSeat, now: number): TState;
}

export type AnyDuelGame = DuelGame<unknown, unknown, unknown>;

export function defineDuelGame<TState, TMove, TSnapshot>(
  game: DuelGame<TState, TMove, TSnapshot>,
): AnyDuelGame {
  return game as AnyDuelGame;
}

export function otherSeat(seat: DuelSeat): DuelSeat {
  return seat === 0 ? 1 : 0;
}

export function remainingTime(
  stored: number,
  seat: DuelSeat,
  turn: DuelSeat,
  turnStartedAt: number,
  now: number,
  over: boolean,
): number {
  if (over || turn !== seat) return Math.max(0, stored);
  const elapsed = Math.max(0, now - turnStartedAt);
  return Math.max(0, stored - elapsed);
}
