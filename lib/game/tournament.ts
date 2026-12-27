import type { GameState } from "./types";

const BLIND_LEVELS: ReadonlyArray<{ atHand: number; multiplier: number }> = [
  { atHand: 1, multiplier: 1 },
  { atHand: 6, multiplier: 2 },
  { atHand: 11, multiplier: 3 },
  { atHand: 16, multiplier: 4 },
  { atHand: 21, multiplier: 6 },
  { atHand: 26, multiplier: 8 },
  { atHand: 31, multiplier: 12 },
  { atHand: 36, multiplier: 16 },
  { atHand: 41, multiplier: 24 },
  { atHand: 46, multiplier: 32 },
];

export interface BlindLevel {
  level: number;
  smallBlind: number;
  bigBlind: number;
}

export function blindLevelForHand(
  handNumber: number,
  base: { smallBlind: number; bigBlind: number },
): BlindLevel {
  let level = 0;
  for (let i = 0; i < BLIND_LEVELS.length; i += 1) {
    if (handNumber >= BLIND_LEVELS[i].atHand) level = i;
    else break;
  }
  const { multiplier } = BLIND_LEVELS[level];
  return { level, smallBlind: base.smallBlind * multiplier, bigBlind: base.bigBlind * multiplier };
}

const HEADS_UP_BLIND_LEVELS: ReadonlyArray<{ atMinutes: number; multiplier: number }> = [
  { atMinutes: 0, multiplier: 1 },
  { atMinutes: 15, multiplier: 2 },
  { atMinutes: 30, multiplier: 3 },
  { atMinutes: 45, multiplier: 4 },
];

export function headsUpBlindLevelForElapsed(
  elapsedMs: number,
  base: { smallBlind: number; bigBlind: number },
): BlindLevel {
  const elapsedMinutes = elapsedMs / 60_000;
  let level = 0;
  for (let i = 0; i < HEADS_UP_BLIND_LEVELS.length; i += 1) {
    if (elapsedMinutes >= HEADS_UP_BLIND_LEVELS[i].atMinutes) level = i;
    else break;
  }
  const { multiplier } = HEADS_UP_BLIND_LEVELS[level];
  return { level, smallBlind: base.smallBlind * multiplier, bigBlind: base.bigBlind * multiplier };
}

export function forfeitTournamentSeat(state: GameState, seatIndex: number): void {
  const seat = state.seats[seatIndex];
  seat.stack = 0;
  seat.status = "out";
}
