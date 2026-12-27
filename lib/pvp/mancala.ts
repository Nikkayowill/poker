import {
  defineDuelGame,
  otherSeat,
  remainingTime,
  type DuelMoveResult,
  type DuelOutcome,
  type DuelSeat,
} from "./match-contract";

/** A player's claim about which pit to sow. Untrusted until checked. */
export interface MancalaMove {
  pit: number;
}

export interface MancalaLastMove {
  seat: DuelSeat;
  pit: number;
  lastPit: number;
  captured: number;
  extraTurn: boolean;
}

export interface MancalaState {
  pits: number[];
  turn: DuelSeat;
  /** When the current turn's clock started running, in epoch ms. */
  turnStartedAt: number;
  /** Each seat's banked remaining ms as of `turnStartedAt`. Read through `mancalaRemainingMs`. */
  clocks: [number, number];
  /** Null before the first move. */
  lastMove: MancalaLastMove | null;
  outcome: DuelOutcome | null;
}

export interface MancalaSnapshot {
  pits: number[];
  turn: DuelSeat;
  legalPits: number[];
  stores: [number, number];
  /** Live remaining ms for [seat 0, seat 1], computed against `now`. */
  clocks: [number, number];
  lastMove: MancalaLastMove | null;
  outcome: DuelOutcome | null;
}

export const PIT_COUNT = 14;
export const SEEDS_PER_PIT = 4;
export const STORE_SEAT0 = 6;
export const STORE_SEAT1 = 13;

/** Each seat's six playing pits, in sow order. */
const SEAT_PITS: Readonly<Record<DuelSeat, readonly number[]>> = {
  0: [0, 1, 2, 3, 4, 5],
  1: [7, 8, 9, 10, 11, 12],
};

/** Five minutes each plus three seconds a move, matching Othello and checkers. */
export const MANCALA_CLOCK_MS = 5 * 60 * 1000;
export const MANCALA_INCREMENT_MS = 3 * 1000;

const REASON_RESIGNED = "Resigned";
const REASON_TIMEOUT = "Timeout";

export function seatPits(seat: DuelSeat): readonly number[] {
  return SEAT_PITS[seat];
}

export function storeOf(seat: DuelSeat): number {
  return seat === 0 ? STORE_SEAT0 : STORE_SEAT1;
}

function opponentStoreOf(seat: DuelSeat): number {
  return storeOf(otherSeat(seat));
}

export function oppositePit(pit: number): number {
  return 12 - pit;
}

export function openingPits(): number[] {
  const pits = new Array<number>(PIT_COUNT).fill(0);
  for (const pit of SEAT_PITS[0]) pits[pit] = SEEDS_PER_PIT;
  for (const pit of SEAT_PITS[1]) pits[pit] = SEEDS_PER_PIT;
  return pits;
}

export function legalMancalaPits(pits: readonly number[], seat: DuelSeat): number[] {
  return SEAT_PITS[seat].filter((pit) => pits[pit] > 0);
}

function isSeatEmpty(pits: readonly number[], seat: DuelSeat): boolean {
  return SEAT_PITS[seat].every((pit) => pits[pit] === 0);
}

/**
 * Also returns what the last pit held before the seed landed: a long sow can lap the board, so this is the only
 * way to know it was empty for a capture.
 */
function sowFrom(
  pits: number[],
  seat: DuelSeat,
  startPit: number,
): { lastPit: number; lastPitValueBefore: number } {
  let seeds = pits[startPit];
  pits[startPit] = 0;

  const skip = opponentStoreOf(seat);
  let idx = startPit;
  let valueBefore = 0;

  while (seeds > 0) {
    idx = (idx + 1) % PIT_COUNT;
    if (idx === skip) continue;
    valueBefore = pits[idx];
    pits[idx] += 1;
    seeds -= 1;
  }

  return { lastPit: idx, lastPitValueBefore: valueBefore };
}

function finalizeIfEnded(pits: number[]): boolean {
  const seat0Empty = isSeatEmpty(pits, 0);
  const seat1Empty = isSeatEmpty(pits, 1);
  if (!seat0Empty && !seat1Empty) return false;

  for (const pit of SEAT_PITS[0]) {
    pits[STORE_SEAT0] += pits[pit];
    pits[pit] = 0;
  }
  for (const pit of SEAT_PITS[1]) {
    pits[STORE_SEAT1] += pits[pit];
    pits[pit] = 0;
  }
  return true;
}

function finalOutcome(pits: readonly number[]): DuelOutcome {
  const seat0 = pits[STORE_SEAT0];
  const seat1 = pits[STORE_SEAT1];
  if (seat0 === seat1) return { winner: null, reason: `${seat0} - ${seat1}` };
  return {
    winner: seat0 > seat1 ? 0 : 1,
    reason: `${Math.max(seat0, seat1)} - ${Math.min(seat0, seat1)}`,
  };
}

export function createMancalaState(_seed: number, now: number): MancalaState {
  return {
    pits: openingPits(),
    turn: 0,
    turnStartedAt: now,
    clocks: [MANCALA_CLOCK_MS, MANCALA_CLOCK_MS],
    lastMove: null,
    outcome: null,
  };
}

function withClock(state: MancalaState, now: number): MancalaState {
  const stored = state as Partial<MancalaState>;
  if (Array.isArray(stored.clocks) && typeof stored.turnStartedAt === "number") return state;
  return { ...state, clocks: [MANCALA_CLOCK_MS, MANCALA_CLOCK_MS], turnStartedAt: now };
}

export function mancalaRemainingMs(state: MancalaState, seat: DuelSeat, now: number): number {
  const clocked = withClock(state, now);
  return remainingTime(
    clocked.clocks[seat],
    seat,
    clocked.turn,
    clocked.turnStartedAt,
    now,
    clocked.outcome !== null,
  );
}

function flagFallen(state: MancalaState, now: number): MancalaState {
  const clocked = withClock(state, now);
  const clocks: [number, number] = [clocked.clocks[0], clocked.clocks[1]];
  clocks[clocked.turn] = 0;
  return { ...clocked, clocks, outcome: { winner: otherSeat(clocked.turn), reason: REASON_TIMEOUT } };
}

/** Null when nothing changed. A legacy match with no clock gets one here, once. */
export function tickMancala(state: MancalaState, now: number): MancalaState | null {
  if (state.outcome !== null) return null;
  const clocked = withClock(state, now);
  if (mancalaRemainingMs(clocked, clocked.turn, now) > 0) return clocked === state ? null : clocked;
  return flagFallen(clocked, now);
}

/** `move` is untrusted: every field is re-checked here. */
function parseMove(move: unknown): MancalaMove | null {
  if (typeof move !== "object" || move === null || Array.isArray(move)) return null;
  const claim = move as { pit?: unknown };
  if (!isPitIndex(claim.pit)) return null;
  return { pit: claim.pit };
}

function isPitIndex(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < PIT_COUNT;
}

export function applyMancalaMove(
  stored: MancalaState,
  seat: DuelSeat,
  move: unknown,
  now: number,
): DuelMoveResult<MancalaState> {
  const state = withClock(stored, now);
  if (state.outcome !== null) return { reject: "This match is already over." };

  const claim = parseMove(move);
  if (claim === null) return { reject: "That is not a move." };
  if (seat !== state.turn) return { reject: "It is not your turn." };
  if (!SEAT_PITS[seat].includes(claim.pit)) return { reject: "That is not one of your pits." };
  if (state.pits[claim.pit] === 0) return { reject: "That pit is empty." };
  if (mancalaRemainingMs(state, seat, now) <= 0) return { next: flagFallen(state, now) };

  const clocks: [number, number] = [state.clocks[0], state.clocks[1]];
  clocks[seat] = mancalaRemainingMs(state, seat, now) + MANCALA_INCREMENT_MS;

  const pits = [...state.pits];
  const { lastPit, lastPitValueBefore } = sowFrom(pits, seat, claim.pit);

  let captured = 0;
  if (SEAT_PITS[seat].includes(lastPit) && lastPitValueBefore === 0) {
    const opposite = oppositePit(lastPit);
    if (pits[opposite] > 0) {
      captured = pits[lastPit] + pits[opposite];
      pits[storeOf(seat)] += captured;
      pits[lastPit] = 0;
      pits[opposite] = 0;
    }
  }

  const extraTurn = lastPit === storeOf(seat);
  const ended = finalizeIfEnded(pits);
  const lastMove: MancalaLastMove = {
    seat,
    pit: claim.pit,
    lastPit,
    captured,
    extraTurn: extraTurn && !ended,
  };
  if (ended) {
    return {
      next: { pits, turn: state.turn, turnStartedAt: now, clocks, lastMove, outcome: finalOutcome(pits) },
    };
  }

  const turn = extraTurn ? seat : otherSeat(seat);
  return { next: { pits, turn, turnStartedAt: now, clocks, lastMove, outcome: null } };
}

/** Whatever ended the match, or null while it is still being played. */
export function mancalaResult(state: MancalaState): DuelOutcome | null {
  return state.outcome;
}

export function resignMancala(state: MancalaState, seat: DuelSeat, now: number): MancalaState {
  if (state.outcome !== null) return state;
  const clocked = withClock(state, now);
  const clocks: [number, number] = [clocked.clocks[0], clocked.clocks[1]];
  clocks[clocked.turn] = mancalaRemainingMs(clocked, clocked.turn, now);
  return {
    ...clocked,
    clocks,
    outcome: { winner: otherSeat(seat), reason: REASON_RESIGNED },
  };
}

export function mancalaSnapshot(
  state: MancalaState,
  seat: DuelSeat | null,
  now: number,
): MancalaSnapshot {
  const live = state.outcome === null;
  const yours = live && seat !== null && seat === state.turn;

  return {
    pits: state.pits,
    turn: state.turn,
    legalPits: yours ? legalMancalaPits(state.pits, state.turn) : [],
    stores: [state.pits[STORE_SEAT0], state.pits[STORE_SEAT1]],
    clocks: [mancalaRemainingMs(state, 0, now), mancalaRemainingMs(state, 1, now)],
    lastMove: state.lastMove,
    outcome: state.outcome,
  };
}

export const MANCALA_DUEL = defineDuelGame<MancalaState, unknown, MancalaSnapshot>({
  id: "mancala",
  label: "Mancala",
  createState: createMancalaState,
  applyMove: applyMancalaMove,
  tick: tickMancala,
  result: mancalaResult,
  snapshot: mancalaSnapshot,
  resign: resignMancala,
});
