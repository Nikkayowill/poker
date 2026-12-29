/** Read-only questions about a table that the engine, the bots and the snapshot all ask. */
import { randomInt } from "crypto";
import type { GameState, LegalActions, PlayerAction, Seat } from "./types";

/** Uniform in [0, 1) from the system's secure source. */
export function secureRandom(): number {
  return randomInt(1_000_000) / 1_000_000;
}

/** Dealt into the current hand, folded or not. */
export function inHand(seat: Seat): boolean {
  return seat.status !== "out";
}

/** An action taken on your turn. */
export type TurnAction = Exclude<
  PlayerAction,
  { type: "next-hand" } | { type: "leave-seat" }
>;

export function nextSeat(
  state: GameState,
  from: number,
  predicate: (seat: Seat) => boolean,
): number | null {
  for (let offset = 1; offset <= state.seats.length; offset += 1) {
    const index = (from + offset) % state.seats.length;
    if (predicate(state.seats[index])) return index;
  }
  return null;
}

export function canAct(seat: Seat) {
  return seat.status === "active" && seat.stack > 0;
}

export function remaining(state: GameState) {
  return state.seats.filter((seat) => seat.status !== "folded" && seat.status !== "out");
}

export function blindPositions(state: GameState) {
  if (state.seats.filter(inHand).length === 2) {
    // Heads-up: the button posts the small blind and acts first preflop.
    const small = state.buttonPosition;
    const big = nextSeat(state, small, inHand);
    return { small, big };
  }
  const small = nextSeat(state, state.buttonPosition, inHand);
  const big = small === null ? null : nextSeat(state, small, inHand);
  return { small, big };
}

export function getLegalActions(state: GameState, seatIndex: number): LegalActions {
  const seat = state.seats[seatIndex];
  const isTurn = state.status === "playing" && state.currentPlayer === seatIndex && canAct(seat);
  const toCall = Math.max(0, state.currentBet - seat.streetBet);
  const maxRaiseTo = seat.streetBet + seat.stack;
  const minRaiseTo = state.currentBet + state.minRaise;
  const raiseReopened = !seat.acted
    || seat.actedAtBet === null
    || state.currentBet - seat.actedAtBet >= state.minRaise;
  const canMakeAggressiveAction = raiseReopened || maxRaiseTo <= state.currentBet;
  return {
    canFold: isTurn,
    canCheck: isTurn && toCall === 0,
    canCall: isTurn && toCall > 0 && seat.stack > 0,
    canRaise: isTurn
      && raiseReopened
      && maxRaiseTo > state.currentBet
      && maxRaiseTo >= minRaiseTo,
    // An all-in button cannot bypass the reopening rule. When action has not
    // reopened, shoving is available only if it is no more than a call.
    canAllIn: isTurn && seat.stack > 0 && canMakeAggressiveAction,
    toCall,
    callAmount: Math.min(toCall, seat.stack),
    minRaiseTo: Math.min(minRaiseTo, maxRaiseTo),
    maxRaiseTo,
  };
}

export function handReachedShowdown(state: GameState): boolean {
  return state.street === "showdown" && remaining(state).length > 1;
}

/** The one rule for whether a seat's hole cards became public. The live snapshot and the hand archive both read it. */
export function seatCardsWereShown(state: GameState, seat: Seat): boolean {
  return handReachedShowdown(state) && seat.status !== "folded" && seat.status !== "out";
}
