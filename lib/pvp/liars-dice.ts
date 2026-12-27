/** Liar's Dice, two players. Pure except the dice, which come from ./secure-random.ts as they are rolled. */

import {
  defineDuelGame,
  otherSeat,
  remainingTime,
  type DuelMoveResult,
  type DuelOutcome,
  type DuelSeat,
} from "./match-contract";
import { secureRandomInt, type RandomInt } from "./secure-random";

export const LIARS_DICE_STARTING_DICE = 5;

export interface LiarsDiceBid {
  count: number;
  faceValue: number;
}

export interface LiarsDiceReveal {
  dice: [number[], number[]];
  bid: LiarsDiceBid;
  trueCount: number;
  challenger: DuelSeat;
  loser: DuelSeat;
}

export interface LiarsDiceState {
  seats: [number[], number[]];
  bid: LiarsDiceBid | null;
  /** Who made `bid`. Null exactly when `bid` is null. */
  bidder: DuelSeat | null;
  turn: DuelSeat;
  /** When the current turn's clock started running, in epoch ms. */
  turnStartedAt: number;
  /** Each seat's banked remaining ms as of `turnStartedAt`. Read through `liarsDiceRemainingMs`. */
  clocks: [number, number];
  /** The old seeded-dice accumulator. Only on matches stored before dice moved to the CSPRNG; unused. */
  rngState?: number;
  lastReveal: LiarsDiceReveal | null;
  outcome: DuelOutcome | null;
}

export type LiarsDiceMove =
  | { type: "bid"; count: number; faceValue: number }
  | { type: "challenge" };

export interface LiarsDiceSeatView {
  diceCount: number;
  dice: number[] | null;
}

export interface LiarsDiceSnapshot {
  viewer: DuelSeat | null;
  seats: [LiarsDiceSeatView, LiarsDiceSeatView];
  bid: LiarsDiceBid | null;
  bidder: DuelSeat | null;
  turn: DuelSeat;
  /** Live remaining ms for [seat 0, seat 1], computed against `now`. */
  clocks: [number, number];
  lastReveal: LiarsDiceReveal | null;
  outcome: DuelOutcome | null;
}

/** Five minutes each plus three seconds a move, the same clock Othello and checkers use. */
export const LIARS_DICE_CLOCK_MS = 5 * 60 * 1000;
export const LIARS_DICE_INCREMENT_MS = 3 * 1000;

const REASON_RESIGNED = "Resigned";
const REASON_OUT_OF_DICE = "Out of dice";
const REASON_TIMEOUT = "Timeout";

function rollDice(count: number, randomInt: RandomInt): number[] {
  const dice: number[] = [];
  for (let i = 0; i < count; i += 1) dice.push(randomInt(6) + 1);
  return dice;
}

function withClock(state: LiarsDiceState, now: number): LiarsDiceState {
  const stored = state as Partial<LiarsDiceState>;
  if (Array.isArray(stored.clocks) && typeof stored.turnStartedAt === "number") return state;
  return { ...state, clocks: [LIARS_DICE_CLOCK_MS, LIARS_DICE_CLOCK_MS], turnStartedAt: now };
}

export function liarsDiceRemainingMs(state: LiarsDiceState, seat: DuelSeat, now: number): number {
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

function flagFallen(state: LiarsDiceState): LiarsDiceState {
  const clocks: [number, number] = [state.clocks[0], state.clocks[1]];
  clocks[state.turn] = 0;
  return {
    ...state,
    clocks,
    outcome: { winner: otherSeat(state.turn), reason: REASON_TIMEOUT },
  };
}

/** Null when nothing changed. A legacy match with no clock gets one here, once. */
export function tickLiarsDice(state: LiarsDiceState, now: number): LiarsDiceState | null {
  if (state.outcome !== null) return null;
  const clocked = withClock(state, now);
  if (liarsDiceRemainingMs(clocked, clocked.turn, now) > 0) return clocked === state ? null : clocked;
  return flagFallen(clocked);
}

function totalDice(state: Pick<LiarsDiceState, "seats">): number {
  return state.seats[0].length + state.seats[1].length;
}

function countFace(dice: readonly number[], faceValue: number): number {
  let count = 0;
  for (const face of dice) {
    if (face === faceValue) count += 1;
  }
  return count;
}

export function createLiarsDiceState(
  _seed: number,
  now: number,
  randomInt: RandomInt = secureRandomInt,
): LiarsDiceState {
  return {
    seats: [rollDice(LIARS_DICE_STARTING_DICE, randomInt), rollDice(LIARS_DICE_STARTING_DICE, randomInt)],
    bid: null,
    bidder: null,
    turn: 0,
    turnStartedAt: now,
    clocks: [LIARS_DICE_CLOCK_MS, LIARS_DICE_CLOCK_MS],
    lastReveal: null,
    outcome: null,
  };
}

export function isLegalEscalation(next: LiarsDiceBid, current: LiarsDiceBid | null): boolean {
  if (current === null) return true;
  if (next.count > current.count) return true;
  return next.count === current.count && next.faceValue > current.faceValue;
}

/** `move` is untrusted: every field is re-checked here. */
function parseMove(move: unknown): LiarsDiceMove | null {
  if (typeof move !== "object" || move === null || Array.isArray(move)) return null;
  const claim = move as { type?: unknown; count?: unknown; faceValue?: unknown };

  if (claim.type === "challenge") return { type: "challenge" };

  if (claim.type === "bid") {
    if (!Number.isInteger(claim.count) || !Number.isInteger(claim.faceValue)) return null;
    const count = claim.count as number;
    const faceValue = claim.faceValue as number;
    if (count < 1 || faceValue < 1 || faceValue > 6) return null;
    return { type: "bid", count, faceValue };
  }

  return null;
}

function removeOneDie(dice: readonly number[]): number[] {
  return dice.slice(0, -1);
}

export function applyLiarsDiceMove(
  stored: LiarsDiceState,
  seat: DuelSeat,
  move: unknown,
  now: number,
  randomInt: RandomInt = secureRandomInt,
): DuelMoveResult<LiarsDiceState> {
  if (stored.outcome !== null) return { reject: "This match is already over." };
  if (seat !== stored.turn) return { reject: "It is not your turn." };

  const claim = parseMove(move);
  if (claim === null) return { reject: "That is not a move." };

  const state = withClock(stored, now);
  if (liarsDiceRemainingMs(state, seat, now) <= 0) return { next: flagFallen(state) };
  const clocks: [number, number] = [state.clocks[0], state.clocks[1]];
  clocks[seat] = liarsDiceRemainingMs(state, seat, now) + LIARS_DICE_INCREMENT_MS;

  if (claim.type === "bid") {
    if (claim.count > totalDice(state)) {
      return { reject: "There aren't that many dice on the table." };
    }
    const bid: LiarsDiceBid = { count: claim.count, faceValue: claim.faceValue };
    if (!isLegalEscalation(bid, state.bid)) {
      return { reject: "A new bid has to raise the count, or match it and raise the face." };
    }
    return {
      next: {
        ...state,
        bid,
        bidder: seat,
        turn: otherSeat(seat),
        turnStartedAt: now,
        clocks,
      },
    };
  }

  if (state.bid === null) return { reject: "There is no bid to challenge." };
  const bid = state.bid;
  const bidder = state.bidder as DuelSeat;

  const trueCount = countFace(state.seats[0], bid.faceValue) + countFace(state.seats[1], bid.faceValue);
  const loser: DuelSeat = trueCount >= bid.count ? seat : bidder;

  const reveal: LiarsDiceReveal = {
    dice: [[...state.seats[0]], [...state.seats[1]]],
    bid,
    trueCount,
    challenger: seat,
    loser,
  };

  const seats: [number[], number[]] = [state.seats[0], state.seats[1]];
  seats[loser] = removeOneDie(seats[loser]);

  if (seats[loser].length === 0) {
    return {
      next: {
        ...state,
        seats,
        bid: null,
        bidder: null,
        clocks,
        lastReveal: reveal,
        outcome: { winner: otherSeat(loser), reason: REASON_OUT_OF_DICE },
      },
    };
  }

  return {
    next: {
      ...state,
      seats: [rollDice(seats[0].length, randomInt), rollDice(seats[1].length, randomInt)],
      bid: null,
      bidder: null,
      turn: loser,
      turnStartedAt: now,
      clocks,
      lastReveal: reveal,
      outcome: null,
    },
  };
}

/** What ended the match, or null while it is still being played. */
export function liarsDiceResult(state: LiarsDiceState): DuelOutcome | null {
  return state.outcome;
}

export function resignLiarsDice(state: LiarsDiceState, seat: DuelSeat, now: number): LiarsDiceState {
  if (state.outcome !== null) return state;
  const clocked = withClock(state, now);
  const clocks: [number, number] = [clocked.clocks[0], clocked.clocks[1]];
  clocks[clocked.turn] = liarsDiceRemainingMs(clocked, clocked.turn, now);
  return { ...clocked, clocks, outcome: { winner: otherSeat(seat), reason: REASON_RESIGNED } };
}

export function liarsDiceSnapshot(
  state: LiarsDiceState,
  seat: DuelSeat | null,
  now: number,
): LiarsDiceSnapshot {
  const over = state.outcome !== null;
  const seatView = (index: DuelSeat): LiarsDiceSeatView => ({
    diceCount: state.seats[index].length,
    dice: index === seat || over ? [...state.seats[index]] : null,
  });

  return {
    viewer: seat,
    seats: [seatView(0), seatView(1)],
    bid: state.bid,
    bidder: state.bidder,
    turn: state.turn,
    clocks: [liarsDiceRemainingMs(state, 0, now), liarsDiceRemainingMs(state, 1, now)],
    lastReveal: state.lastReveal,
    outcome: state.outcome,
  };
}

export const LIARS_DICE_DUEL = defineDuelGame<LiarsDiceState, unknown, LiarsDiceSnapshot>({
  id: "liars-dice",
  label: "Liar's Dice",
  createState: createLiarsDiceState,
  applyMove: applyLiarsDiceMove,
  tick: tickLiarsDice,
  result: liarsDiceResult,
  snapshot: liarsDiceSnapshot,
  resign: resignLiarsDice,
});
