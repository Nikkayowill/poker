import { afterEach, describe, expect, it, vi } from "vitest";
import { createGame, dealNextHandIfDue } from "./engine";
import { chooseBotAction } from "./bot-strategy";
import type { BotPersonality, Card, GameState, Rank, Suit } from "./types";

afterEach(() => {
  vi.unstubAllEnvs();
});

const RANKS: Rank[] = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
const SUITS: Suit[] = ["clubs", "diamonds", "hearts", "spades"];
const fullDeck = (): Card[] => SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit })));

const seededRandom = (initialSeed: number) => {
  let seed = initialSeed;
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
};

function randomHoleCards(random: () => number): Card[] {
  const deck = fullDeck();
  const first = deck.splice(Math.floor(random() * deck.length), 1)[0];
  const second = deck.splice(Math.floor(random() * deck.length), 1)[0];
  return [first, second];
}

function facingOpenPot(personality: BotPersonality, holeCards: Card[]): GameState {
  const game = createGame(crypto.randomUUID(), "Host");
  game.seats.forEach((seat, index) => {
    seat.status = index === 0 || index === 3 ? "active" : "folded";
  });
  Object.assign(game.seats[3], {
    holeCards,
    stack: 1000,
    streetBet: 0,
    committed: 0,
    acted: false,
    actedAtBet: null,
    personality,
  });
  game.currentPlayer = 3;
  game.street = "preflop";
  game.currentBet = game.bigBlind;
  game.minRaise = game.bigBlind;
  game.pot = game.smallBlind + game.bigBlind;
  return game;
}

function measureVpip(personality: BotPersonality, trials: number, seedBase: number): number {
  let continued = 0;
  for (let trial = 0; trial < trials; trial += 1) {
    const random = seededRandom(seedBase + trial);
    const game = facingOpenPot(personality, randomHoleCards(random));
    if (chooseBotAction(game, 3, random).type !== "fold") continued += 1;
  }
  return continued / trials;
}

describe("preflop looseness by personality (VPIP)", () => {
  const TRIALS = 150;

  const SEEDS: Record<BotPersonality, number> = {
    ROCK: 4_000,
    MANIAC: 5_000,
    CALLING_STATION: 6_000,
    NIT: 7_000,
    LAG: 8_000,
    TAG: 9_000,
  };
  const measured = new Map<BotPersonality, number>();
  const vpipOf = (personality: BotPersonality): number => {
    const cached = measured.get(personality);
    if (cached !== undefined) return cached;
    const vpip = measureVpip(personality, TRIALS, SEEDS[personality]);
    measured.set(personality, vpip);
    return vpip;
  };

  it("orders the three archetypes Whale > Loose Cannon > Table Captain", () => {
    expect(vpipOf("CALLING_STATION")).toBeGreaterThan(vpipOf("MANIAC"));
    expect(vpipOf("MANIAC")).toBeGreaterThan(vpipOf("ROCK"));
  });
});

describe("table traffic: staggered bot re-entry", () => {
  function fundedTableDueNow(now: number): GameState {
    const game = createGame(crypto.randomUUID(), "Host");
    game.seats.forEach((seat) => {
      if (!seat.isHuman) seat.stack = 2_000;
    });
    game.status = "complete";
    game.nextHandAt = new Date(now - 1).toISOString();
    return game;
  }

  it("does nothing when the leave chance is zero (the VITEST-gated default)", () => {
    const now = Date.now();
    const game = fundedTableDueNow(now);
    const { state, dealt } = dealNextHandIfDue(game, now);
    expect(dealt).toBe(true);
    expect(state.seats.every((seat) => seat.isHuman || seat.stack > 0)).toBe(true);
    expect(state.seats.every((seat) => seat.reseatEligibleAt === null)).toBe(true);
  });

  it("empties a seat immediately but does not refill it before the stagger elapses", () => {
    vi.stubEnv("RIVER_BOT_LEAVE_CHANCE", "1");
    vi.stubEnv("RIVER_BOT_REENTRY_DELAY_MIN_MS", "60000");
    vi.stubEnv("RIVER_BOT_REENTRY_DELAY_MAX_MS", "60000");
    const now = Date.now();
    const game = fundedTableDueNow(now);
    const startingBotCount = game.seats.filter((seat) => !seat.isHuman).length;

    const { state: departed } = dealNextHandIfDue(game, now);
    const emptied = departed.seats.filter((seat) => !seat.isHuman && seat.stack <= 0);
    expect(emptied.length).toBeGreaterThan(0);
    emptied.forEach((seat) => {
      expect(seat.status).toBe("out");
      expect(seat.reseatEligibleAt).not.toBeNull();
      expect(Date.parse(seat.reseatEligibleAt!)).toBeGreaterThan(now);
    });
    expect(departed.seats.filter((seat) => !seat.isHuman).length).toBe(startingBotCount);

    departed.status = "complete";
    departed.nextHandAt = new Date(now + 2_000 - 1).toISOString();
    const { state: stillEmpty } = dealNextHandIfDue(departed, now + 2_000);
    const stillOut = stillEmpty.seats.filter((seat) => !seat.isHuman && seat.stack <= 0);
    expect(stillOut.length).toBeGreaterThan(0);
  });

  it("refills the seat once the stagger elapses", () => {
    vi.stubEnv("RIVER_BOT_LEAVE_CHANCE", "1");
    vi.stubEnv("RIVER_BOT_REENTRY_DELAY_MIN_MS", "1000");
    vi.stubEnv("RIVER_BOT_REENTRY_DELAY_MAX_MS", "1000");
    const now = Date.now();
    const game = fundedTableDueNow(now);
    const { state: departed } = dealNextHandIfDue(game, now);
    const emptiedSeatId = departed.seats.find((seat) => !seat.isHuman && seat.stack <= 0)!.id;
    const reseatEligibleAt = Date.parse(
      departed.seats.find((seat) => seat.id === emptiedSeatId)!.reseatEligibleAt!,
    );

    vi.stubEnv("RIVER_BOT_LEAVE_CHANCE", "0");
    departed.status = "complete";
    departed.nextHandAt = new Date(reseatEligibleAt + 5_000 - 1).toISOString();
    const { state: refilled } = dealNextHandIfDue(departed, reseatEligibleAt + 5_000);
    const seat = refilled.seats.find((candidate) => candidate.id === emptiedSeatId)!;
    expect(seat.stack).toBeGreaterThan(0);
    expect(seat.reseatEligibleAt).toBeNull();
  });
});
