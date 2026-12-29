/**
 * Cribbage for 3-4 players: deal, discard to the crib, peg, count, first to 121 takes the pot. Pure and
 * synchronous with `now` as an argument; only the shuffle is impure, and it uses the CSPRNG.
 */

import {
  scoreHand,
  scorePeggingPlay,
  heelsBonus,
} from "./scoring";
import { shuffleDeck, standardDeck } from "./deck";
import { secureRandomInt, type RandomInt } from "@/lib/pvp/secure-random";
import { defineCribbageGame, type CribbageMoveResult as GenericMoveResult, type CribbageOutcome } from "./table-contract";
import {
  pointValue,
  type Card,
  type CribbageHandEntry,
  type CribbageHandSummary,
  type CribbagePhase,
  type CribbageSeat,
} from "./types";

export type { CribbageSeat } from "./types";

export const WIN_SCORE = 121;

const CARDS_DEALT_PER_SEAT = 5;

export const CRIBBAGE_TURN_MS = 2 * 60 * 1000;

const REASON_RESIGNED = "Resigned";
const REASON_TIMEOUT = "Timeout";
const REASON_LAST_IN = "Everyone else left";

export interface CribbageState {
  playerCount: number;
  dealerSeat: CribbageSeat;
  handNumber: number;
  phase: CribbagePhase;
  /** The old seeded-deal accumulator. Only on matches stored before deals moved to the CSPRNG; unused. */
  rngState?: number;
  actionStartedAt: number;

  hands: Card[][];
  /** Captured when discarding ends: `hands` empties during pegging and counting needs the full hand. */
  originalHands: Card[][];
  /** This hand's discard per seat; null until submitted, so it also flags who is ready. */
  discarded: (Card | null)[];
  crib: Card[];
  starter: Card | null;
  deckRemaining: Card[];

  scores: number[];

  /** Turn order for this hand: left of the dealer around to the dealer last. */
  peggingOrder: CribbageSeat[];
  /** Whose turn right now. Null outside the pegging phase. */
  peggingTurn: CribbageSeat | null;
  peggingCount: number;
  peggingPile: Card[];
  /** The whole pegging phase, oldest first, for the board to render. Never used for scoring. */
  peggingLog: Array<{ seat: CribbageSeat; card: Card }>;
  /** Per seat, sticky within one count cycle: true once they cannot (or chose not to) play. */
  peggingGoneThisCycle: boolean[];
  lastToPlaySeat: CribbageSeat | null;

  lastHandSummary: CribbageHandSummary | null;

  winner: CribbageSeat | null;
  winReason: string | null;
  /**
   * Seats that quit or ran out of time. Their stake is lost, their cards play themselves and they can't score, so
   * nobody can end a table just to stop someone else winning it.
   */
  forfeited?: CribbageSeat[];
  /** Which of `forfeited` ran out of time rather than quitting. */
  timedOut?: CribbageSeat[];
}

type CribbageMoveResult = GenericMoveResult<CribbageState>;

function hasForfeited(state: CribbageState, seat: CribbageSeat): boolean {
  return state.forfeited?.includes(seat) ?? false;
}

/** Why this seat is out. Tables stored before `timedOut` ended on the spot, so their one reason covers it. */
function leftReason(state: CribbageState, seat: CribbageSeat): string {
  if (!state.timedOut) return state.winReason ?? REASON_RESIGNED;
  return state.timedOut.includes(seat) ? REASON_TIMEOUT : REASON_RESIGNED;
}

function seatsStillIn(state: CribbageState): CribbageSeat[] {
  return state.scores.flatMap((_score, seat) => (hasForfeited(state, seat) ? [] : [seat]));
}

/** What a seat really pegs: a seat that has forfeited scores nothing. */
function pointsFor(state: CribbageState, seat: CribbageSeat, points: number): number {
  return hasForfeited(state, seat) ? 0 : points;
}

function orderFromLeftOfDealer(dealerSeat: CribbageSeat, playerCount: number): CribbageSeat[] {
  const order: CribbageSeat[] = [];
  for (let i = 1; i <= playerCount; i += 1) order.push((dealerSeat + i) % playerCount);
  return order;
}

function dealHand(
  playerCount: number,
  dealerSeat: CribbageSeat,
  handNumber: number,
  randomInt: RandomInt,
  now: number,
): CribbageState {
  const deck = shuffleDeck(standardDeck(), randomInt);
  const hands: Card[][] = [];
  let cursor = 0;
  for (let seat = 0; seat < playerCount; seat += 1) {
    hands.push(deck.slice(cursor, cursor + CARDS_DEALT_PER_SEAT));
    cursor += CARDS_DEALT_PER_SEAT;
  }

  return {
    playerCount,
    dealerSeat,
    handNumber,
    phase: "discard",
    actionStartedAt: now,
    hands,
    originalHands: hands.map((hand) => [...hand]),
    discarded: new Array(playerCount).fill(null),
    crib: [],
    starter: null,
    deckRemaining: deck.slice(cursor),
    scores: [],
    peggingOrder: [],
    peggingTurn: null,
    peggingCount: 0,
    peggingPile: [],
    peggingLog: [],
    peggingGoneThisCycle: new Array(playerCount).fill(false),
    lastToPlaySeat: null,
    lastHandSummary: null,
    winner: null,
    winReason: null,
    forfeited: [],
  };
}

export function createCribbageState(
  _seed: number,
  now: number,
  playerCount: number,
  randomInt: RandomInt = secureRandomInt,
): CribbageState {
  if (playerCount !== 3 && playerCount !== 4) {
    throw new Error("Cribbage tables are 3 or 4 seats, never more or fewer.");
  }
  const dealt = dealHand(playerCount, 0, 0, randomInt, now);
  return { ...dealt, scores: new Array(playerCount).fill(0) };
}

function cloneState(state: CribbageState): CribbageState {
  return {
    ...state,
    hands: state.hands.map((hand) => [...hand]),
    originalHands: state.originalHands.map((hand) => [...hand]),
    discarded: [...state.discarded],
    crib: [...state.crib],
    deckRemaining: [...state.deckRemaining],
    scores: [...state.scores],
    peggingOrder: [...state.peggingOrder],
    peggingPile: [...state.peggingPile],
    peggingLog: state.peggingLog.map((entry) => ({ ...entry })),
    peggingGoneThisCycle: [...state.peggingGoneThisCycle],
  };
}

/** Ends the deal right here if `seat` just crossed WIN_SCORE, else null. */
function maybeWin(state: CribbageState, seat: CribbageSeat): CribbageState | null {
  if (state.scores[seat] < WIN_SCORE) return null;
  return { ...state, phase: "done", winner: seat, winReason: "121" };
}

function applyDiscard(state: CribbageState, seat: CribbageSeat, card: Card, now: number): CribbageMoveResult {
  if (state.phase !== "discard") return { reject: "Discarding is not open right now." };
  if (state.discarded[seat] !== null) return { reject: "You already discarded." };

  const hand = state.hands[seat];
  const index = hand.findIndex((held) => held.rank === card.rank && held.suit === card.suit);
  if (index === -1) return { reject: "That card is not in your hand." };

  const next = cloneState(state);
  next.hands[seat] = hand.filter((_held, i) => i !== index);
  next.discarded[seat] = card;

  if (next.discarded.every((entry) => entry !== null)) {
    return { next: beginPegging(next, now) };
  }
  return { next };
}

function beginPegging(state: CribbageState, _now: number): CribbageState {
  void _now;
  const crib: Card[] = state.discarded.filter((entry): entry is Card => entry !== null);
  const deckRemaining = [...state.deckRemaining];

  const burnCount = 4 - state.playerCount;
  for (let i = 0; i < burnCount; i += 1) {
    const burned = deckRemaining.shift();
    if (burned) crib.push(burned);
  }
  const starter = deckRemaining.shift() ?? null;

  const scores = [...state.scores];
  const heels = starter ? pointsFor(state, state.dealerSeat, heelsBonus(starter)) : 0;
  scores[state.dealerSeat] += heels;

  const peggingOrder = orderFromLeftOfDealer(state.dealerSeat, state.playerCount);

  const next: CribbageState = {
    ...state,
    phase: "pegging",
    crib,
    starter,
    deckRemaining,
    originalHands: state.hands.map((hand) => [...hand]),
    scores,
    peggingOrder,
    peggingTurn: peggingOrder[0],
    peggingCount: 0,
    peggingPile: [],
    peggingLog: [],
    peggingGoneThisCycle: new Array(state.playerCount).fill(false),
    lastToPlaySeat: null,
  };

  // Heels can win the match, so check before a card is pegged.
  const won = maybeWin(next, state.dealerSeat);
  if (!won) return next;

  return {
    ...won,
    lastHandSummary: {
      handNumber: state.handNumber,
      dealerSeat: state.dealerSeat,
      starter: starter as Card,
      heelsPoints: heels,
      entries: [],
    },
  };
}

/** The next seat, after `fromSeat`, still holding cards and not stuck this cycle. Null if none. */
function nextEligibleSeat(state: CribbageState, fromSeat: CribbageSeat): CribbageSeat | null {
  const order = state.peggingOrder;
  const startIndex = order.indexOf(fromSeat);
  for (let step = 1; step <= order.length; step += 1) {
    const seat = order[(startIndex + step) % order.length];
    if (state.hands[seat].length > 0 && !state.peggingGoneThisCycle[seat]) return seat;
  }
  return null;
}

/** The next seat after `afterSeat` still holding cards, for a freshly-reset cycle. */
function firstEligibleAfter(state: CribbageState, afterSeat: CribbageSeat): CribbageSeat {
  const order = state.peggingOrder;
  const startIndex = order.indexOf(afterSeat);
  for (let step = 1; step <= order.length; step += 1) {
    const seat = order[(startIndex + step) % order.length];
    if (state.hands[seat].length > 0) return seat;
  }
  // Unreachable in practice: the only caller has already confirmed someone
  // still holds cards before asking who goes next.
  return order[0];
}

function finishCycleAndContinue(
  state: CribbageState,
  resetRecipient: CribbageSeat,
  awardGoPoint: boolean,
  leadFrom: CribbageSeat,
  now: number,
  randomInt: RandomInt,
): CribbageState {
  let scores = state.scores;
  if (awardGoPoint) {
    scores = [...state.scores];
    scores[resetRecipient] += pointsFor(state, resetRecipient, 1);
  }
  const next: CribbageState = {
    ...state,
    scores,
    peggingCount: 0,
    peggingPile: [],
    peggingGoneThisCycle: new Array(state.playerCount).fill(false),
  };

  if (awardGoPoint) {
    const won = maybeWin(next, resetRecipient);
    if (won) return won;
  }

  const anyoneHasCards = next.hands.some((hand) => hand.length > 0);
  if (!anyoneHasCards) return concludeHand(next, now, randomInt);

  return { ...next, peggingTurn: firstEligibleAfter(next, leadFrom) };
}

function advanceAfterPeg(state: CribbageState, seat: CribbageSeat, now: number, randomInt: RandomInt): CribbageState {
  if (state.peggingCount === 31) return finishCycleAndContinue(state, seat, false, seat, now, randomInt);
  const candidate = nextEligibleSeat(state, seat);
  if (candidate !== null) return { ...state, peggingTurn: candidate };
  return finishCycleAndContinue(state, seat, true, seat, now, randomInt);
}

function advanceAfterGo(state: CribbageState, seat: CribbageSeat, now: number, randomInt: RandomInt): CribbageState {
  const candidate = nextEligibleSeat(state, seat);
  if (candidate !== null) return { ...state, peggingTurn: candidate };
  const resetRecipient = state.lastToPlaySeat ?? seat;
  return finishCycleAndContinue(state, resetRecipient, true, resetRecipient, now, randomInt);
}

function applyPeg(
  state: CribbageState,
  seat: CribbageSeat,
  card: Card,
  now: number,
  randomInt: RandomInt,
): CribbageMoveResult {
  if (state.phase !== "pegging") return { reject: "Pegging is not open right now." };
  if (state.peggingTurn !== seat) return { reject: "It is not your turn." };

  const hand = state.hands[seat];
  const index = hand.findIndex((held) => held.rank === card.rank && held.suit === card.suit);
  if (index === -1) return { reject: "That card is not in your hand." };

  const value = pointValue(card.rank);
  if (state.peggingCount + value > 31) return { reject: "That card would put the count over 31." };

  const pileBefore = state.peggingPile;
  const next = cloneState(state);
  next.hands[seat] = hand.filter((_held, i) => i !== index);
  next.peggingPile = [...next.peggingPile, card];
  next.peggingLog = [...next.peggingLog, { seat, card }];
  next.peggingCount += value;
  next.lastToPlaySeat = seat;

  const played = scorePeggingPlay(pileBefore, card, next.peggingCount);
  next.scores[seat] += pointsFor(state, seat, played.total);

  const won = maybeWin(next, seat);
  if (won) return { next: won };

  return { next: advanceAfterPeg(next, seat, now, randomInt) };
}

function applyGo(state: CribbageState, seat: CribbageSeat, now: number, randomInt: RandomInt): CribbageMoveResult {
  if (state.phase !== "pegging") return { reject: "Pegging is not open right now." };
  if (state.peggingTurn !== seat) return { reject: "It is not your turn." };

  const hasPlayable = state.hands[seat].some(
    (card) => pointValue(card.rank) + state.peggingCount <= 31,
  );
  if (hasPlayable) return { reject: "You have a card you can play." };

  const next = cloneState(state);
  next.peggingGoneThisCycle[seat] = true;

  return { next: advanceAfterGo(next, seat, now, randomInt) };
}

/** Counted in table order, starting left of the dealer. */
function concludeHand(state: CribbageState, now: number, randomInt: RandomInt): CribbageState {
  const starter = state.starter;
  if (!starter) return state;

  const order = orderFromLeftOfDealer(state.dealerSeat, state.playerCount);
  const subjects: Array<CribbageSeat | "crib"> = [...order, "crib"];

  const scores = [...state.scores];
  const entries: CribbageHandEntry[] = [];
  const heelsPoints = pointsFor(state, state.dealerSeat, heelsBonus(starter));

  for (const subject of subjects) {
    const isCrib = subject === "crib";
    const owner: CribbageSeat = isCrib ? state.dealerSeat : subject;
    const cards = isCrib ? state.crib : state.originalHands[subject as CribbageSeat];
    const { total, breakdown } = hasForfeited(state, owner)
      ? { total: 0, breakdown: [] }
      : scoreHand(cards, starter, isCrib);
    scores[owner] += total;
    entries.push({ subject, owner, cards, breakdown, points: total, runningScoreAfter: scores[owner] });

    if (scores[owner] >= WIN_SCORE) {
      const summary: CribbageHandSummary = {
        handNumber: state.handNumber,
        dealerSeat: state.dealerSeat,
        starter,
        heelsPoints,
        entries,
      };
      return { ...state, scores, phase: "done", winner: owner, winReason: "121", lastHandSummary: summary };
    }
  }

  const summary: CribbageHandSummary = {
    handNumber: state.handNumber,
    dealerSeat: state.dealerSeat,
    starter,
    heelsPoints,
    entries,
  };
  const nextDealer = (state.dealerSeat + 1) % state.playerCount;
  const dealt = dealHand(state.playerCount, nextDealer, state.handNumber + 1, randomInt, now);
  return {
    ...state,
    ...dealt,
    scores,
    lastHandSummary: summary,
    forfeited: state.forfeited ?? [],
  };
}

function isCard(value: unknown): value is Card {
  if (typeof value !== "object" || value === null) return false;
  const claim = value as { rank?: unknown; suit?: unknown };
  return (
    typeof claim.rank === "number"
    && Number.isInteger(claim.rank)
    && claim.rank >= 1
    && claim.rank <= 13
    && (claim.suit === "S" || claim.suit === "H" || claim.suit === "D" || claim.suit === "C")
  );
}

/** Reads an untrusted payload as a move, or null. Every card claim is re-checked against the real hand below; this only confirms the shape. */
function parseMove(move: unknown): { type: "discard" | "peg"; card: Card } | { type: "go" } | null {
  if (typeof move !== "object" || move === null) return null;
  const claim = move as { type?: unknown; card?: unknown };
  if (claim.type === "go") return { type: "go" };
  if (claim.type === "discard" && isCard(claim.card)) return { type: "discard", card: claim.card };
  if (claim.type === "peg" && isCard(claim.card)) return { type: "peg", card: claim.card };
  return null;
}

export function applyCribbageMove(
  state: CribbageState,
  seat: CribbageSeat,
  move: unknown,
  now: number,
  randomInt: RandomInt = secureRandomInt,
): CribbageMoveResult {
  if (state.phase === "done") return { reject: "This match is already over." };
  if (seat < 0 || seat >= state.playerCount) return { reject: "That is not your seat." };
  if (hasForfeited(state, seat)) return { reject: "You are out of this game." };

  const parsed = parseMove(move);
  if (!parsed) return { reject: "That is not a move." };

  const timedOut = timedOutState(state, now, randomInt);
  if (timedOut) return { next: timedOut };

  const result =
    parsed.type === "discard"
      ? applyDiscard(state, seat, parsed.card, now)
      : parsed.type === "peg"
        ? applyPeg(state, seat, parsed.card, now, randomInt)
        : applyGo(state, seat, now, randomInt);
  if ("reject" in result) return result;

  return { next: withTurnClock(state, playForfeitedSeats(result.next, now, randomInt), now) };
}

/** Discarding is one shared clock, so a card laid away doesn't restart it for the others. Every other move does. */
function withTurnClock(before: CribbageState, next: CribbageState, now: number): CribbageState {
  const stillDiscarding = next.phase === "discard" && before.phase === "discard" && next.handNumber === before.handNumber;
  return { ...next, actionStartedAt: stillDiscarding ? actionStart(before, now) : now };
}

/** Lays random legal cards for the seats that have left, until the table waits on someone who hasn't. */
function playForfeitedSeats(start: CribbageState, now: number, randomInt: RandomInt): CribbageState {
  let state = start;
  while (state.phase !== "done") {
    const waitingOn = stalledSeats(state).find((seat) => hasForfeited(state, seat));
    if (waitingOn === undefined) return state;

    const hand = state.hands[waitingOn];
    const pegging = state.phase === "pegging";
    const legal = pegging ? hand.filter((card) => pointValue(card.rank) + state.peggingCount <= 31) : hand;
    const result = legal.length === 0
      ? applyGo(state, waitingOn, now, randomInt)
      : pegging
        ? applyPeg(state, waitingOn, legal[randomInt(legal.length)], now, randomInt)
        : applyDiscard(state, waitingOn, legal[randomInt(legal.length)], now);
    if ("reject" in result) throw new Error(`An empty cribbage seat could not play: ${result.reject}`);
    state = result.next;
  }
  return state;
}

function actionStart(state: CribbageState, now: number): number {
  const stored = (state as Partial<CribbageState>).actionStartedAt;
  return typeof stored === "number" ? stored : now;
}

/** Ms left on the decision now awaited, or null once the match is over. */
function cribbageTurnRemainingMs(state: CribbageState, now: number): number | null {
  if (state.phase === "done") return null;
  return Math.max(0, actionStart(state, now) + CRIBBAGE_TURN_MS - now);
}

function stalledSeats(state: CribbageState): CribbageSeat[] {
  if (state.phase === "discard") {
    const seats: CribbageSeat[] = [];
    for (let seat = 0; seat < state.playerCount; seat += 1) {
      if (state.discarded[seat] === null) seats.push(seat);
    }
    return seats;
  }
  if (state.phase === "pegging" && state.peggingTurn !== null) return [state.peggingTurn];
  return [];
}

/**
 * Takes seats out of the game. The rest play on for the whole pot, and the last one left wins it. If everyone still in
 * runs out of time at once, there is no winner and they share the pot.
 */
function forfeit(
  state: CribbageState,
  seats: CribbageSeat[],
  reason: string,
  now: number,
  randomInt: RandomInt,
): CribbageState {
  const earlier = state.forfeited ?? [];
  const forfeited = [...earlier, ...seats].sort((a, b) => a - b);
  const timedOut = reason === REASON_TIMEOUT ? [...(state.timedOut ?? []), ...seats] : state.timedOut ?? [];
  const next: CribbageState = { ...state, forfeited, timedOut };
  const left = seatsStillIn(next);

  if (left.length === 1) return { ...next, phase: "done", winner: left[0], winReason: REASON_LAST_IN };
  if (left.length === 0) {
    const sharing = earlier.length > 0 ? earlier : forfeited;
    return { ...next, phase: "done", winner: null, winReason: reason, forfeited: [...sharing] };
  }

  const played = playForfeitedSeats(next, now, randomInt);
  const sameTurn = played.phase === state.phase
    && played.handNumber === state.handNumber
    && played.peggingTurn === state.peggingTurn;
  return sameTurn && reason !== REASON_TIMEOUT ? played : { ...played, actionStartedAt: now };
}

/** The table after its overdue seats forfeit, or null if the current decision still has time. */
function timedOutState(state: CribbageState, now: number, randomInt: RandomInt): CribbageState | null {
  const remaining = cribbageTurnRemainingMs(state, now);
  if (remaining === null || remaining > 0) return null;
  const stalled = stalledSeats(state);
  if (stalled.length === 0) return null;
  return forfeit(state, stalled, REASON_TIMEOUT, now, randomInt);
}

/** Must return null when nothing changed, or every poll would bump the version. */
export function tickCribbage(
  state: CribbageState,
  now: number,
  randomInt: RandomInt = secureRandomInt,
): CribbageState | null {
  if (state.phase === "done") return null;
  if (typeof (state as Partial<CribbageState>).actionStartedAt !== "number") {
    return { ...state, actionStartedAt: now };
  }
  return timedOutState(state, now, randomInt);
}

export function cribbageResult(state: CribbageState): CribbageOutcome | null {
  if (state.phase !== "done") return null;
  const forfeited = [...(state.forfeited ?? [])];
  if (state.winner !== null) return { winner: state.winner, reason: state.winReason ?? "121", forfeited };
  if (forfeited.length === 0) return null;
  return { winner: null, reason: state.winReason ?? REASON_RESIGNED, forfeited };
}

/**
 * The only place the split is decided. A win pays the whole pot. A table with no winner refunds every seat still in and
 * splits the forfeited stakes between them, odd Gold going to the lowest seats.
 */
export function cribbagePayouts(outcome: CribbageOutcome, playerCount: number, stake: number): number[] {
  const payouts = new Array<number>(playerCount).fill(0);
  if (outcome.winner !== null) {
    payouts[outcome.winner] = stake * playerCount;
    return payouts;
  }

  const lost = new Set(outcome.forfeited);
  const keepers: CribbageSeat[] = [];
  for (let seat = 0; seat < playerCount; seat += 1) {
    if (!lost.has(seat)) keepers.push(seat);
  }
  if (keepers.length === 0) return payouts.fill(stake);

  const forfeitedGold = stake * (playerCount - keepers.length);
  const share = Math.floor(forfeitedGold / keepers.length);
  let oddGold = forfeitedGold - share * keepers.length;
  for (const seat of keepers) {
    payouts[seat] = stake + share + (oddGold > 0 ? 1 : 0);
    if (oddGold > 0) oddGold -= 1;
  }
  return payouts;
}

export function resignCribbage(
  state: CribbageState,
  seat: CribbageSeat,
  now: number,
  randomInt: RandomInt = secureRandomInt,
): CribbageState {
  if (state.phase === "done" || seat < 0 || seat >= state.playerCount || hasForfeited(state, seat)) return state;
  return forfeit(state, [seat], REASON_RESIGNED, now, randomInt);
}

interface CribbagePeggingView {
  turn: CribbageSeat | null;
  count: number;
  pile: Card[];
  log: Array<{ seat: CribbageSeat; card: Card }>;
  yourTurn: boolean;
  /** True only when it is the viewer's turn and they hold no legal card. */
  yourGoAvailable: boolean;
}

interface CribbageOpponentView {
  seat: CribbageSeat;
  cardsInHand: number;
  discarded: boolean;
}

export interface CribbageSnapshot {
  playerCount: number;
  dealerSeat: CribbageSeat;
  handNumber: number;
  phase: CribbagePhase;
  starter: Card | null;
  scores: number[];
  yourSeat: CribbageSeat | null;
  yourHand: Card[];
  yourDiscarded: boolean;
  opponents: CribbageOpponentView[];
  pegging: CribbagePeggingView | null;
  lastHandSummary: CribbageHandSummary | null;
  /** Ms left for the decision the table is waiting on, or null once over. */
  turnRemainingMs: number | null;
  winner: CribbageSeat | null;
  winReason: string | null;
  /** Seats that resigned or timed out, whether or not the table is still playing. */
  forfeited: CribbageSeat[];
}

/**
 * The redaction boundary. A null `seat` (spectator) is the most restrictive view; other seats' hands are counts
 * only.
 */
export function cribbageSnapshot(
  state: CribbageState,
  rawSeat: CribbageSeat | null,
  now: number,
): CribbageSnapshot {
  const seat = rawSeat !== null && rawSeat >= 0 && rawSeat < state.playerCount ? rawSeat : null;
  const opponents: CribbageOpponentView[] = [];
  for (let s = 0; s < state.playerCount; s += 1) {
    if (s === seat) continue;
    opponents.push({ seat: s, cardsInHand: state.hands[s].length, discarded: state.discarded[s] !== null });
  }

  const pegging: CribbagePeggingView | null =
    state.phase === "pegging"
      ? {
        turn: state.peggingTurn,
        count: state.peggingCount,
        pile: [...state.peggingPile],
        log: state.peggingLog.map((entry) => ({ ...entry })),
        yourTurn: seat !== null && state.peggingTurn === seat,
        yourGoAvailable:
          seat !== null && state.peggingTurn === seat
            ? !state.hands[seat].some((card) => pointValue(card.rank) + state.peggingCount <= 31)
            : false,
      }
      : null;

  return {
    playerCount: state.playerCount,
    dealerSeat: state.dealerSeat,
    handNumber: state.handNumber,
    phase: state.phase,
    starter: state.starter,
    scores: [...state.scores],
    yourSeat: seat,
    yourHand: seat === null ? [] : [...state.hands[seat]],
    yourDiscarded: seat === null ? false : state.discarded[seat] !== null,
    opponents,
    pegging,
    lastHandSummary: state.lastHandSummary,
    turnRemainingMs: cribbageTurnRemainingMs(state, now),
    winner: state.winner,
    winReason: seat !== null && hasForfeited(state, seat)
      ? leftReason(state, seat)
      : state.winReason,
    forfeited: [...(state.forfeited ?? [])],
  };
}

export const CRIBBAGE_GAME = defineCribbageGame<CribbageState, unknown, CribbageSnapshot>({
  id: "cribbage",
  label: "Cribbage",
  createState: createCribbageState,
  applyMove: applyCribbageMove,
  tick: tickCribbage,
  result: cribbageResult,
  snapshot: cribbageSnapshot,
  resign: resignCribbage,
});
