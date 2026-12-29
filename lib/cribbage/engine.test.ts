import { describe, expect, it } from "vitest";
import { seededRandomInt } from "@/lib/pvp/secure-random";
import {
  applyCribbageMove,
  CRIBBAGE_GAME,
  CRIBBAGE_TURN_MS,
  createCribbageState,
  cribbagePayouts,
  cribbageResult,
  cribbageSnapshot,
  resignCribbage,
  tickCribbage,
  WIN_SCORE,
  type CribbageState,
} from "./engine";
import { scoreHand } from "./scoring";
import type { Card, CribbageSeat, Rank } from "./types";

const T0 = 1_700_000_000_000;

function c(rank: Rank, suit: Card["suit"]): Card {
  return { rank, suit };
}

function play(state: CribbageState, seat: CribbageSeat, move: unknown, now = T0): CribbageState {
  const outcome = applyCribbageMove(state, seat, move, now);
  if (!("next" in outcome)) throw new Error(`Rejected: ${outcome.reject}`);
  return outcome.next;
}

function discardAll(state: CribbageState): CribbageState {
  let next = state;
  for (let seat = 0; seat < state.playerCount; seat += 1) {
    next = play(next, seat, { type: "discard", card: next.hands[seat][0] });
  }
  return next;
}

function playOutPegging(state: CribbageState, now = T0): CribbageState {
  let next = state;
  let guard = 0;
  while (next.phase === "pegging") {
    guard += 1;
    if (guard > 500) throw new Error("Pegging did not conclude -- likely an infinite loop.");
    const seat = next.peggingTurn;
    if (seat === null) throw new Error("No seat to move in the pegging phase.");
    const hand = [...next.hands[seat]].sort((a, b) => a.rank - b.rank);
    const playable = hand.find((card) => Math.min(card.rank, 10) + next.peggingCount <= 31);
    next = playable
      ? play(next, seat, { type: "peg", card: playable }, now)
      : play(next, seat, { type: "go" }, now);
  }
  return next;
}

describe("createCribbageState", () => {
  it.each([3, 4] as const)("deals 5 cards to each of %i seats", (playerCount) => {
    const state = createCribbageState(20260819, T0, playerCount);
    expect(state.playerCount).toBe(playerCount);
    expect(state.phase).toBe("discard");
    expect(state.dealerSeat).toBe(0);
    expect(state.handNumber).toBe(0);
    expect(state.scores).toEqual(new Array(playerCount).fill(0));
    for (let seat = 0; seat < playerCount; seat += 1) expect(state.hands[seat]).toHaveLength(5);
    expect(state.deckRemaining).toHaveLength(52 - playerCount * 5);
  });

  it("rejects a player count that is not 3 or 4", () => {
    expect(() => createCribbageState(1, T0, 2)).toThrow();
    expect(() => createCribbageState(1, T0, 5)).toThrow();
  });
});

describe("discarding into the crib", () => {
  it("a 3-handed table burns one extra card so the crib is still exactly 4", () => {
    const dealt = createCribbageState(1, T0, 3);
    const pegging = discardAll(dealt);
    expect(pegging.phase).toBe("pegging");
    expect(pegging.crib).toHaveLength(4);
    expect(pegging.starter).not.toBeNull();
    for (let seat = 0; seat < 3; seat += 1) expect(pegging.originalHands[seat]).toHaveLength(4);
  });

  it("a 4-handed table needs no burn -- 4 discards of 1 already total 4", () => {
    const dealt = createCribbageState(2, T0, 4);
    const pegging = discardAll(dealt);
    expect(pegging.phase).toBe("pegging");
    expect(pegging.crib).toHaveLength(4);
    expect(pegging.starter).not.toBeNull();
  });

  it("rejects a card that is not in the discarder's hand", () => {
    const dealt = createCribbageState(3, T0, 3);
    const outcome = applyCribbageMove(dealt, 0, { type: "discard", card: { rank: 7, suit: "S" } }, T0);
    const heldSeven = dealt.hands[0].some((card) => card.rank === 7 && card.suit === "S");
    if (!heldSeven) expect(outcome).toHaveProperty("reject");
  });

  it("pegging leads from the seat left of the dealer, and the dealer pegs last", () => {
    const pegging = discardAll(createCribbageState(4, T0, 4));
    expect(pegging.peggingOrder).toEqual([1, 2, 3, 0]);
    expect(pegging.peggingTurn).toBe(1);
  });
});

function craftedState(overrides: Partial<CribbageState>): CribbageState {
  const playerCount = overrides.playerCount ?? 3;
  const base: CribbageState = {
    playerCount,
    dealerSeat: 0,
    handNumber: 0,
    phase: "pegging",
    actionStartedAt: T0,
    hands: Array.from({ length: playerCount }, () => []),
    originalHands: Array.from({ length: playerCount }, () => [c(2, "S"), c(3, "H"), c(4, "D"), c(9, "C")]),
    discarded: new Array(playerCount).fill(null),
    crib: [c(5, "S"), c(6, "H"), c(7, "D"), c(8, "C")],
    starter: c(9, "H"),
    deckRemaining: [],
    scores: new Array(playerCount).fill(0),
    peggingOrder: [1, 2, 0].slice(0, playerCount) as CribbageSeat[],
    peggingTurn: 1,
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
  return { ...base, ...overrides };
}

describe("pegging turn order and go/31", () => {
  it("rotates through the pegging order and rejects an out-of-turn play", () => {
    const state = craftedState({
      hands: [[c(10, "S")], [c(2, "H")], [c(3, "D")]],
      peggingOrder: [1, 2, 0],
      peggingTurn: 1,
    });
    const outOfTurn = applyCribbageMove(state, 0, { type: "peg", card: c(10, "S") }, T0);
    expect(outOfTurn).toHaveProperty("reject");

    const afterFirst = play(state, 1, { type: "peg", card: c(2, "H") });
    expect(afterFirst.peggingTurn).toBe(2);
    expect(afterFirst.peggingCount).toBe(2);
  });

  it("does not reset while another seat can still play, even after a go", () => {
    const state = craftedState({
      hands: [[c(1, "S")], [], [c(5, "D")]],
      peggingOrder: [1, 2, 0],
      peggingTurn: 2,
      peggingCount: 29,
      peggingPile: [c(10, "H"), c(10, "D"), c(9, "S")],
      lastToPlaySeat: 1,
      scores: [0, 3, 0],
    });
    const rejectPlay = applyCribbageMove(state, 2, { type: "peg", card: c(5, "D") }, T0);
    expect(rejectPlay).toHaveProperty("reject");

    const afterGo = play(state, 2, { type: "go" });
    expect(afterGo.phase).toBe("pegging");
    expect(afterGo.peggingCount).toBe(29);
    expect(afterGo.peggingPile).toHaveLength(3);
    expect(afterGo.scores[1]).toBe(3);
    expect(afterGo.peggingTurn).toBe(0);
  });

  it("forces a go once EVERY remaining seat is stuck, and awards the point to the last player who could move", () => {
    const state = craftedState({
      hands: [[], [], [c(5, "D")]],
      peggingOrder: [1, 2, 0],
      peggingTurn: 2,
      peggingCount: 29,
      peggingPile: [c(10, "H"), c(10, "D"), c(9, "S")],
      lastToPlaySeat: 1,
      scores: [0, 3, 0],
    });
    const afterGo = play(state, 2, { type: "go" });
    expect(afterGo.phase).toBe("pegging");
    expect(afterGo.peggingCount).toBe(0);
    expect(afterGo.peggingPile).toEqual([]);
    expect(afterGo.scores[1]).toBe(4);
    expect(afterGo.peggingTurn).toBe(2);
  });

  it("31 resets the count immediately, even while another seat still holds a card that would have fit", () => {
    const state = craftedState({
      hands: [[c(1, "S")], [c(2, "H")], []],
      peggingOrder: [1, 2, 0],
      peggingTurn: 1,
      peggingCount: 29,
      peggingPile: [c(10, "S"), c(10, "H"), c(9, "D")],
      scores: [0, 0, 0],
    });
    const after = play(state, 1, { type: "peg", card: c(2, "H") });
    expect(after.phase).toBe("pegging");
    expect(after.peggingCount).toBe(0);
    expect(after.peggingPile).toEqual([]);
    expect(after.scores[1]).toBe(2);
    expect(after.peggingTurn).toBe(0);
  });

  it("a 4-seat go cascade credits the go point to whoever played last, then leads the fresh count with the next seat still holding cards", () => {
    const state = craftedState({
      playerCount: 4,
      dealerSeat: 0,
      hands: [[c(7, "S")], [], [c(8, "H")], [c(9, "D")]],
      peggingOrder: [1, 2, 3, 0],
      peggingTurn: 2,
      peggingCount: 25,
      peggingPile: [c(10, "S"), c(10, "H"), c(5, "D")],
      lastToPlaySeat: 1,
      scores: [0, 3, 0, 0],
    });

    const afterSeat2 = play(state, 2, { type: "go" });
    expect(afterSeat2.peggingCount).toBe(25);
    expect(afterSeat2.peggingTurn).toBe(3);

    const afterSeat3 = play(afterSeat2, 3, { type: "go" });
    expect(afterSeat3.peggingCount).toBe(25);
    expect(afterSeat3.peggingTurn).toBe(0);

    const afterSeat0 = play(afterSeat3, 0, { type: "go" });
    expect(afterSeat0.phase).toBe("pegging");
    expect(afterSeat0.peggingCount).toBe(0);
    expect(afterSeat0.peggingPile).toEqual([]);
    expect(afterSeat0.scores[1]).toBe(4);
    expect(afterSeat0.peggingTurn).toBe(2);
  });
});

describe("the automatic count", () => {
  it("stops mid-count the instant a score crosses 121, without counting what comes after", () => {
    const hand = [c(2, "S"), c(3, "H"), c(4, "D"), c(13, "C")];
    const starter = c(12, "H");
    const expected = scoreHand(hand, starter, false);
    expect(expected.total).toBeGreaterThan(0);

    const state = craftedState({
      dealerSeat: 0,
      hands: [[c(1, "S")], [c(1, "H")], [c(1, "D")]],
      originalHands: [
        [c(2, "H"), c(4, "H"), c(6, "H"), c(8, "H")],
        hand,
        [c(2, "D"), c(4, "D"), c(6, "D"), c(8, "D")],
      ],
      crib: [c(3, "S"), c(5, "S"), c(7, "S"), c(9, "S")],
      starter,
      peggingOrder: [1, 2, 0],
      peggingTurn: 1,
      scores: [0, WIN_SCORE - expected.total, 0],
    });

    const afterSeat1 = play(state, 1, { type: "peg", card: c(1, "H") });
    const afterSeat2 = play(afterSeat1, 2, { type: "peg", card: c(1, "D") });
    const final = play(afterSeat2, 0, { type: "peg", card: c(1, "S") });

    expect(final.phase).toBe("done");
    expect(final.winner).toBe(1);
    expect(final.scores[1]).toBe(WIN_SCORE);
    expect(final.lastHandSummary?.entries).toHaveLength(1);
    expect(final.lastHandSummary?.entries[0].subject).toBe(1);
    expect(cribbageResult(final)).toEqual({ winner: 1, reason: "121", forfeited: [] });
  });

  it("attaches a proper lastHandSummary when the match ends on heels alone, before any pegging or counting", () => {
    const state = craftedState({
      dealerSeat: 0,
      phase: "discard",
      hands: [[c(2, "S"), c(3, "S"), c(4, "S"), c(5, "S"), c(6, "S")], [], []],
      discarded: [null, c(9, "H"), c(9, "D")],
      deckRemaining: [c(2, "C"), c(11, "H")],
      scores: [WIN_SCORE - 2, 0, 0],
      handNumber: 4,
    });

    const outcome = applyCribbageMove(state, 0, { type: "discard", card: c(2, "S") }, T0);
    if (!("next" in outcome)) throw new Error(`Rejected: ${outcome.reject}`);
    const done = outcome.next;

    expect(done.phase).toBe("done");
    expect(done.winner).toBe(0);
    expect(done.scores[0]).toBe(WIN_SCORE);
    expect(done.lastHandSummary?.handNumber).toBe(4);
    expect(done.lastHandSummary?.starter.rank).toBe(11);
    expect(done.lastHandSummary?.heelsPoints).toBe(2);
    expect(done.lastHandSummary?.entries).toEqual([]);
  });

  it("deals into the next hand, dealer rotated, when nobody has won yet", () => {
    const dealt = createCribbageState(555, T0, 3);
    const pegged = playOutPegging(discardAll(dealt));
    if (pegged.phase === "done") return;
    expect(pegged.phase).toBe("discard");
    expect(pegged.dealerSeat).toBe(1);
    expect(pegged.handNumber).toBe(1);
    for (let seat = 0; seat < 3; seat += 1) expect(pegged.hands[seat]).toHaveLength(5);
    expect(pegged.lastHandSummary).not.toBeNull();
  });
});

describe("dealing", () => {
  it("is repeatable only through an injected RandomInt", () => {
    const a = createCribbageState(0, T0, 4, seededRandomInt(7));
    const b = createCribbageState(0, T0, 4, seededRandomInt(7));
    expect(a.hands).toEqual(b.hands);
    expect(a.deckRemaining).toEqual(b.deckRemaining);
  });

  it("does not derive the deal from the match seed", () => {
    const a = createCribbageState(42, T0, 4);
    const b = createCribbageState(42, T0, 4);
    expect(a.hands).not.toEqual(b.hands);
  });

  it("shuffles the next deal with the RandomInt passed to the move that ends the hand", () => {
    const pegging = discardAll(createCribbageState(0, T0, 3, seededRandomInt(3)));
    let state = pegging;
    let draws = 0;
    const counting = (max: number) => {
      draws += 1;
      return max - 1;
    };
    let guard = 0;
    while (state.phase === "pegging") {
      guard += 1;
      if (guard > 100) throw new Error("Pegging did not conclude.");
      const seat = state.peggingTurn as CribbageSeat;
      const playable = [...state.hands[seat]]
        .sort((a, b) => a.rank - b.rank)
        .find((card) => Math.min(card.rank, 10) + state.peggingCount <= 31);
      const outcome = applyCribbageMove(state, seat, playable ? { type: "peg", card: playable } : { type: "go" }, T0, counting);
      if (!("next" in outcome)) throw new Error(outcome.reject);
      state = outcome.next;
    }
    if (state.phase === "done") return;
    expect(draws).toBe(51);
    expect(state.handNumber).toBe(1);
  });

  it("stores no seeded accumulator on a new match", () => {
    expect(createCribbageState(1, T0, 3).rngState).toBeUndefined();
  });
});

describe("turn clock", () => {
  it("does nothing while the decision is still inside its time", () => {
    const dealt = createCribbageState(9, T0, 3);
    expect(tickCribbage(dealt, T0 + CRIBBAGE_TURN_MS - 1)).toBeNull();
    const done = craftedState({ phase: "done", winner: 0, winReason: "121" });
    expect(tickCribbage(done, T0 + CRIBBAGE_TURN_MS * 10)).toBeNull();
  });

  it("forfeits every seat that has not discarded, and the last one in wins", () => {
    const dealt = createCribbageState(9, T0, 3);
    const one = play(dealt, 1, { type: "discard", card: dealt.hands[1][0] }, T0 + 5_000);
    expect(one.actionStartedAt).toBe(T0);
    const ticked = tickCribbage(one, T0 + CRIBBAGE_TURN_MS);
    expect(ticked?.phase).toBe("done");
    expect(ticked?.forfeited).toEqual([0, 2]);
    expect(ticked && cribbageResult(ticked)).toEqual({ winner: 1, reason: "Everyone else left", forfeited: [0, 2] });
  });

  it("forfeits the seat to peg when it stalls, with the clock restarting on every play", () => {
    const pegging = discardAll(createCribbageState(9, T0, 3));
    expect(pegging.actionStartedAt).toBe(T0);
    const seat = pegging.peggingTurn as CribbageSeat;
    const card = pegging.hands[seat][0];
    const played = play(pegging, seat, { type: "peg", card }, T0 + 60_000);
    expect(played.actionStartedAt).toBe(T0 + 60_000);
    expect(tickCribbage(played, T0 + CRIBBAGE_TURN_MS)).toBeNull();
    const ticked = tickCribbage(played, T0 + 60_000 + CRIBBAGE_TURN_MS);
    expect(ticked?.forfeited).toEqual([played.peggingTurn]);
    expect(ticked?.phase).not.toBe("done");
    expect(ticked?.actionStartedAt).toBe(T0 + 60_000 + CRIBBAGE_TURN_MS);
    expect(ticked && cribbageSnapshot(ticked, played.peggingTurn, T0).winReason).toBe("Timeout");
  });

  it("ends the table on a move sent after the clock ran out", () => {
    const dealt = createCribbageState(9, T0, 3);
    const late = applyCribbageMove(dealt, 0, { type: "discard", card: dealt.hands[0][0] }, T0 + CRIBBAGE_TURN_MS);
    if (!("next" in late)) throw new Error("expected next");
    expect(late.next.phase).toBe("done");
    expect(late.next.forfeited).toEqual([0, 1, 2]);
  });

  it("gives a match stored before the clock a start time once, then leaves it alone", () => {
    const { actionStartedAt: _dropped, forfeited: _none, ...legacy } = craftedState({ hands: [[c(2, "S")], [c(3, "S")], [c(4, "S")]] });
    void _dropped;
    void _none;
    const first = tickCribbage(legacy as CribbageState, T0 + 999_999);
    expect(first?.actionStartedAt).toBe(T0 + 999_999);
    expect(first && tickCribbage(first, T0 + 999_999 + 1_000)).toBeNull();
  });

  it("shows the time left in the snapshot, and none once over", () => {
    const dealt = createCribbageState(9, T0, 3);
    expect(cribbageSnapshot(dealt, 0, T0 + 30_000).turnRemainingMs).toBe(CRIBBAGE_TURN_MS - 30_000);
    const over = resignCribbage(resignCribbage(dealt, 0, T0), 2, T0);
    expect(cribbageSnapshot(over, 1, T0).turnRemainingMs).toBeNull();
    expect(cribbageSnapshot(over, 1, T0).forfeited).toEqual([0, 2]);
  });
});

describe("resign", () => {
  it("plays on without the resigner, who can neither move nor score", () => {
    const dealt = createCribbageState(9, T0, 3);
    const resigned = resignCribbage(dealt, 0, T0 + 5_000);
    expect(resigned.phase).toBe("discard");
    expect(resigned.discarded[0]).not.toBeNull();
    expect(resigned.actionStartedAt).toBe(T0);
    expect(cribbageResult(resigned)).toBeNull();
    expect(cribbageSnapshot(resigned, 0, T0).winReason).toBe("Resigned");
    expect(cribbageSnapshot(resigned, 1, T0).winReason).toBeNull();
    expect(applyCribbageMove(resigned, 0, { type: "go" }, T0 + 6_000)).toHaveProperty("reject");
    expect(resignCribbage(resigned, 0, T0 + 6_000)).toBe(resigned);
  });

  it("can't be used to stop a player who is about to win", () => {
    const state = craftedState({ scores: [40, 120, 60], hands: [[c(2, "S")], [c(3, "S")], [c(4, "S")]] });
    const resigned = resignCribbage(state, 0, T0);
    expect(resigned.phase).toBe("pegging");
    expect(resigned.scores[1]).toBeGreaterThanOrEqual(120);
    const both = resignCribbage(resigned, 2, T0);
    expect(cribbageResult(both)).toEqual({ winner: 1, reason: "Everyone else left", forfeited: [0, 2] });
  });

  it("shares the pot between the last players in if they all run out of time together", () => {
    const resigned = resignCribbage(createCribbageState(9, T0, 3), 0, T0);
    const ticked = tickCribbage(resigned, T0 + CRIBBAGE_TURN_MS);
    const outcome = ticked && cribbageResult(ticked);
    expect(outcome).toEqual({ winner: null, reason: "Timeout", forfeited: [0] });
    expect(outcome && cribbagePayouts(outcome, 3, 1000)).toEqual([0, 1500, 1500]);
  });

  it("always finishes with a live winner and an exact pot, whoever quits and whenever", () => {
    let seed = 7;
    const random = (max: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % max;
    };
    for (let game = 0; game < 150; game += 1) {
      const seats = 3 + random(2);
      let state = createCribbageState(game, T0, seats, random);
      const quitAt = Array.from({ length: seats }, () => (random(2) === 0 ? random(120) : -1));
      const frozen = new Map<number, number>();
      for (let step = 0; state.phase !== "done"; step += 1) {
        if (step > 5_000) throw new Error("the table never finished");
        for (let seat = 0; seat < seats; seat += 1) {
          if (quitAt[seat] !== step || (state.phase as string) === "done") continue;
          frozen.set(seat, state.scores[seat]);
          state = resignCribbage(state, seat, T0, random);
        }
        if ((state.phase as string) === "done") break;
        const seat = state.phase === "discard" ? state.discarded.indexOf(null) : state.peggingTurn as CribbageSeat;
        expect(state.forfeited).not.toContain(seat);
        const hand = state.hands[seat];
        const fits = hand.filter((card) => Math.min(card.rank, 10) + state.peggingCount <= 31);
        const move = state.phase === "discard"
          ? { type: "discard", card: hand[random(hand.length)] }
          : fits.length > 0 ? { type: "peg", card: fits[random(fits.length)] } : { type: "go" };
        const result = applyCribbageMove(state, seat, move, T0, random);
        if ("reject" in result) throw new Error(result.reject);
        state = result.next;
      }
      for (const [seat, score] of frozen) expect(state.scores[seat]).toBe(score);
      const outcome = cribbageResult(state)!;
      expect(outcome.winner).not.toBeNull();
      expect(outcome.forfeited).not.toContain(outcome.winner);
      const payouts = cribbagePayouts(outcome, seats, 777);
      expect(payouts[outcome.winner!]).toBe(777 * seats);
      expect(payouts.reduce((sum, value) => sum + value, 0)).toBe(777 * seats);
    }
  });

  it("does nothing to an already-finished match", () => {
    const state = craftedState({ phase: "done", winner: 0, winReason: "121" });
    const resigned = resignCribbage(state, 1, T0);
    expect(resigned.winner).toBe(0);
    expect(resigned.winReason).toBe("121");
  });
});

describe("cribbagePayouts", () => {
  it("pays the whole pot to a winner at 121", () => {
    expect(cribbagePayouts({ winner: 2, reason: "121", forfeited: [] }, 4, 1000)).toEqual([0, 0, 4000, 0]);
  });

  it("pays the whole pot to a winner after others quit", () => {
    expect(cribbagePayouts({ winner: 1, reason: "121", forfeited: [0] }, 3, 1000)).toEqual([0, 3000, 0]);
  });

  it("gives colluders nothing from a stranger when one of them resigns at a 3-seat table", () => {
    const payouts = cribbagePayouts({ winner: null, reason: "Resigned", forfeited: [0] }, 3, 1000);
    expect(payouts).toEqual([0, 1500, 1500]);
    expect(payouts[0] + payouts[1]).toBeLessThan(2000);
    expect(payouts[2]).toBeGreaterThan(1000);
  });

  it("always pays out exactly the pot, odd Gold going to the lowest seats", () => {
    const payouts = cribbagePayouts({ winner: null, reason: "Resigned", forfeited: [2] }, 4, 1001);
    expect(payouts).toEqual([1335, 1335, 0, 1334]);
    expect(payouts.reduce((sum, value) => sum + value, 0)).toBe(1001 * 4);
  });

  it("splits several forfeited stakes among the seats still in", () => {
    const payouts = cribbagePayouts({ winner: null, reason: "Timeout", forfeited: [0, 3] }, 4, 500);
    expect(payouts).toEqual([0, 1000, 1000, 0]);
  });

  it("refunds everyone when every seat forfeited", () => {
    expect(cribbagePayouts({ winner: null, reason: "Timeout", forfeited: [0, 1, 2] }, 3, 700)).toEqual([700, 700, 700]);
  });
});

describe("snapshot redaction", () => {
  it("shows the viewer their own hand and only card counts for everyone else", () => {
    const dealt = createCribbageState(42, T0, 3);
    const view = cribbageSnapshot(dealt, 0, T0);
    expect(view.yourHand).toEqual(dealt.hands[0]);
    expect(view.opponents).toHaveLength(2);
    for (const opponent of view.opponents) expect(opponent.cardsInHand).toBe(5);
  });

  it("a spectator (null seat) is the most restrictive view -- no own hand", () => {
    const dealt = createCribbageState(42, T0, 3);
    const view = cribbageSnapshot(dealt, null, T0);
    expect(view.yourHand).toEqual([]);
    expect(view.yourSeat).toBeNull();
    expect(view.opponents).toHaveLength(3);
  });

  it("treats a seat outside 0..playerCount-1 as an unknown viewer rather than crashing", () => {
    const dealt = createCribbageState(42, T0, 3);
    expect(() => cribbageSnapshot(dealt, 5, T0)).not.toThrow();
    const view = cribbageSnapshot(dealt, 5, T0);
    expect(view.yourHand).toEqual([]);
    expect(view.yourSeat).toBeNull();
    expect(view.opponents).toHaveLength(3);
  });
});

describe("a full match", () => {
  it("plays to a decisive winner without desyncing crib size, deck math, or turn order", () => {
    let state = createCribbageState(7, T0, 4);
    let hands = 0;
    while (state.phase !== "done") {
      hands += 1;
      if (hands > 200) throw new Error("Match did not conclude -- likely a state-machine bug.");
      state = playOutPegging(discardAll(state));
    }
    expect(cribbageResult(state)?.winner).toBe(state.winner);
    expect(state.scores[state.winner as number]).toBeGreaterThanOrEqual(WIN_SCORE);
  });
});
