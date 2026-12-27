import { describe, expect, it } from "vitest";
import {
  applyPlayerAction,
  createGame,
  dealNextHandIfDue,
  MAX_MISSED_TURNS,
  normalizeGameState,
  releaseInactiveSeats,
  vacateSeat,
} from "./engine";
import { TIER_CONFIG } from "./tiers";
import type { GameState } from "./types";

function allHumanTable(): GameState {
  const game = createGame("seat-0-token", "Hero", undefined, { tier: "1k", buyIn: 1000 });
  game.seats.forEach((seat, index) => {
    seat.isHuman = true;
    seat.ownerToken = `seat-${index}-token`;
    seat.personality = null;
  });
  normalizeGameState(game);
  return game;
}

function dueForTheNextHand(game: GameState, now: number): GameState {
  game.status = "complete";
  game.nextHandAt = new Date(now - 1).toISOString();
  return game;
}

const fundedSeats = (game: GameState) => game.seats.filter((seat) => seat.stack > 0).length;

describe("a busted human", () => {
  it("keeps their own seat instead of handing it to a bot", () => {
    const now = Date.now();
    const game = createGame("hero-token", "Hero", undefined, { tier: "1k", buyIn: 1000 });
    game.seats[0].stack = 0;
    dueForTheNextHand(game, now);

    dealNextHandIfDue(game, now);

    const seat = game.seats[0];
    expect(seat.isHuman).toBe(true);
    expect(seat.ownerToken).toBe("hero-token");
    expect(seat.stack).toBe(0);
    expect(seat.status).toBe("out");
  });

  it("does not slow the table down for anyone else", () => {
    const now = Date.now();
    const game = createGame("hero-token", "Hero", undefined, { tier: "1k", buyIn: 1000 });
    game.seats[0].stack = 0;
    dueForTheNextHand(game, now);

    dealNextHandIfDue(game, now);

    expect(game.status).toBe("playing");
  });

  it("logs the bust once, not every hand it stays busted", () => {
    const now = Date.now();
    const game = createGame("hero-token", "Hero", undefined, { tier: "1k", buyIn: 1000 });
    const playerName = game.seats[0].name;
    game.seats[0].stack = 0;
    dueForTheNextHand(game, now);
    dealNextHandIfDue(game, now);
    const bustLogs = () => game.log.filter(
      (entry) => entry.text.includes(playerName) && /out of chips/i.test(entry.text),
    );
    expect(bustLogs()).toHaveLength(1);

    dueForTheNextHand(game, now + 1_000);
    dealNextHandIfDue(game, now + 1_000);

    expect(bustLogs()).toHaveLength(1);
  });

  it("rebuys back into their own seat whenever they choose, no window to miss", () => {
    const now = Date.now();
    const game = createGame("hero-token", "Hero", undefined, { tier: "1k", buyIn: 1000 });
    game.seats[0].stack = 0;
    dueForTheNextHand(game, now);
    dealNextHandIfDue(game, now);
    dueForTheNextHand(game, now + 5_000);
    dealNextHandIfDue(game, now + 5_000);
    game.status = "complete";

    applyPlayerAction(game, { type: "rebuy", amount: TIER_CONFIG["1k"].minBuyIn }, "hero-token");

    expect(game.seats[0].stack).toBe(TIER_CONFIG["1k"].minBuyIn);
    expect(game.seats[0].status).toBe("active");
    expect(game.status).toBe("playing");
  });

  it("can rebuy while a hand is running for everyone else, without touching it", () => {
    const game = allHumanTable();
    game.seats[1].stack = 0;
    game.seats[1].status = "out";
    const currentPlayer = game.currentPlayer;
    const pot = game.pot;

    applyPlayerAction(game, { type: "rebuy", amount: TIER_CONFIG["1k"].minBuyIn }, "seat-1-token");

    expect(game.seats[1].stack).toBe(TIER_CONFIG["1k"].minBuyIn);
    expect(game.seats[1].status).toBe("out");
    expect(game.status).toBe("playing");
    expect(game.currentPlayer).toBe(currentPlayer);
    expect(game.pot).toBe(pot);
  });

  it("refuses a rebuy for a seat still live in the hand in progress", () => {
    const game = allHumanTable();
    game.seats[1].stack = 0;
    game.seats[1].status = "all-in";

    expect(() => applyPlayerAction(
      game,
      { type: "rebuy", amount: TIER_CONFIG["1k"].minBuyIn },
      "seat-1-token",
    )).toThrow(/finish/i);
  });
});

describe("a table where a human keeps busting", () => {
  it("keeps dealing at the normal pace no matter how many seats are sat out busted", () => {
    let now = Date.now();
    const game = allHumanTable();

    for (const position of [0, 1, 2, 3]) {
      game.seats[position].stack = 0;
      dueForTheNextHand(game, now);
      dealNextHandIfDue(game, now);

      expect(game.seats[position].isHuman).toBe(true);
      expect(game.seats[position].status).toBe("out");
      now += 1_000;
    }

    expect(game.status).toBe("playing");
    expect(game.message).not.toMatch(/not enough players/i);
    expect(fundedSeats(game)).toBe(2);
  });
});

describe("the two release paths that do hand a seat to a bot", () => {
  it("leaves a funded bot behind, whichever way the seat is given up", () => {
    const minBuyIn = TIER_CONFIG["1k"].minBuyIn;

    const left = allHumanTable();
    left.seats[0].stack = 4_200;
    const { state: afterLeave, cashedOut } = vacateSeat(left, "seat-0-token");
    expect(cashedOut).toBe(4_200);
    expect(afterLeave.seats[0].stack).toBe(minBuyIn);
    expect(afterLeave.seats[0].isHuman).toBe(false);

    const away = allHumanTable();
    away.seats[0].stack = 3_100;
    away.seats[0].missedTurns = MAX_MISSED_TURNS;
    const released = releaseInactiveSeats(away);
    expect(released).toHaveLength(1);
    expect(released[0].cashedOut).toBe(3_100);
    expect(away.seats[0].stack).toBe(minBuyIn);
    expect(away.seats[0].isHuman).toBe(false);
  });
});
