import { afterEach, describe, expect, it, vi } from "vitest";
import {
  advanceTimedTurn,
  applyPlayerAction,
  archiveTable,
  SEATS_IN_PLAY,
  claimSeat,
  seatingRefusal,
  createGame,
  createTournamentGame,
  dealNextHandIfDue,
  MAX_MISSED_TURNS,
  normalizeGameState,
  SEAT_COUNT,
  TURN_TIMEOUT_MS,
  vacateSeat,
} from "./engine";
import { chooseBotAction, estimateBotEquity } from "./bot-strategy";
import { toSnapshot } from "./snapshot";
import { compareScores, describeHand, evaluateHand } from "./evaluator";
import { TIER_CONFIG } from "./tiers";
import type { Card, GameState, PlayerAction } from "./types";
import type { PlayerProfile } from "@/lib/profile/types";
import { cosmeticById, defaultEquipped } from "@/lib/cosmetics/catalog";

// These fixtures seat several guests together; the rule that forbids it has its own tests.
process.env.RIVER_GUESTS_SHARE_TABLES = "1";

afterEach(() => {
  vi.unstubAllEnvs();
});

const testProfile = (
  name: string,
  overrides: Partial<Pick<PlayerProfile, "id" | "isRegistered">> = {},
): Pick<
  PlayerProfile,
  "id" | "isRegistered" | "displayName" | "initials" | "accent" | "avatarUrl" | "avatarPreset" | "equipped"
> => ({
  id: crypto.randomUUID(),
  isRegistered: true,
  displayName: name,
  initials: name.slice(0, 2).toUpperCase(),
  accent: "#79c9ff",
  avatarUrl: null,
  avatarPreset: "ace",
  equipped: defaultEquipped,
  ...overrides,
});

const cards = (values: string): Card[] =>
  values.split(" ").map((value) => {
    const suitMap = { c: "clubs", d: "diamonds", h: "hearts", s: "spades" } as const;
    return {
      rank: value.slice(0, -1) as Card["rank"],
      suit: suitMap[value.at(-1)! as keyof typeof suitMap],
    };
  });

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

function advanceBotsUntilHuman(state: GameState): GameState {
  let game = state;
  let safety = 0;

  while (
    game.status === "playing" &&
    game.currentPlayer !== null &&
    !game.seats[game.currentPlayer].isHuman
  ) {
    game = advanceTimedTurn(
      game,
      Date.parse(game.turnDeadlineAt ?? new Date().toISOString()),
    ).state;
    safety += 1;

    if (safety > 100) {
      throw new Error("Bot pacing did not reach a human turn");
    }
  }

  return game;
}

/** Seats someone where a bot has just folded, the only way in beside other people while a hand runs. */
function sitWhereBotFolded(game: GameState, token: string, profile: ReturnType<typeof testProfile>, buyIn?: number) {
  game.seats.find((seat) => seat.ownerToken === null)!.status = "folded";
  return claimSeat(game, token, profile, buyIn);
}

function createHumanTable() {
  const tokens = Array.from({ length: 6 }, () => crypto.randomUUID());
  let game = createGame(tokens[0], "Player 1");
  for (let index = 1; index < tokens.length; index += 1) {
    game = sitWhereBotFolded(game, tokens[index], testProfile(`Player ${index + 1}`)).state;
  }
  return { game, tokens };
}

describe("hand evaluator", () => {
  it("recognizes a royal straight flush", () => {
    const score = evaluateHand(cards("As Ks Qs Js 10s 2d 3c"));
    expect(score.name).toBe("Royal flush");
    expect(score.values).toEqual([8, 14]);
  });

  it("uses a wheel ace as the low end of a straight", () => {
    const score = evaluateHand(cards("As 2d 3h 4c 5s Kd Qc"));
    expect(score.name).toBe("Straight");
    expect(score.values).toEqual([4, 5]);
  });

  it("prefers a full house over a flush", () => {
    const fullHouse = evaluateHand(cards("Ah Ad Ac Ks Kd 2h 3h"));
    const flush = evaluateHand(cards("Ah Jh 8h 5h 2h Kd Qc"));
    expect(fullHouse.values[0]).toBeGreaterThan(flush.values[0]);
  });

  it.each([
    ["High card", "As Kd 9h 7c 4s 3d 2c"],
    ["One pair", "As Ad 9h 7c 4s 3d 2c"],
    ["Two pair", "As Ad 9h 9c 4s 3d 2c"],
    ["Three of a kind", "As Ad Ah 9c 4s 3d 2c"],
    ["Straight", "9s 8d 7h 6c 5s 3d 2c"],
    ["Flush", "As 9s 7s 4s 2s Kd Qc"],
    ["Full house", "As Ad Ah 9c 9s 3d 2c"],
    ["Four of a kind", "As Ad Ah Ac 9s 3d 2c"],
    ["Straight flush", "9s 8s 7s 6s 5s Kd Qc"],
  ])("recognizes %s", (name, values) => {
    expect(evaluateHand(cards(values)).name).toBe(name);
  });

  it("uses every kicker in order and detects exact ties", () => {
    const strongerPair = evaluateHand(cards("As Ad Kh Qc 9s 3d 2c"));
    const weakerPair = evaluateHand(cards("Ac Ah Kd Qs 8c 3h 2d"));
    expect(compareScores(strongerPair, weakerPair)).toBeGreaterThan(0);

    const first = evaluateHand(cards("As Kd Qh Jc 9s 3d 2c"));
    const sameFromDifferentSuits = evaluateHand(cards("Ah Ks Qd Js 9c 4h 2d"));
    expect(compareScores(first, sameFromDifferentSuits)).toBe(0);
  });

  it("correctly reports when the board itself is the best hand", () => {
    const boardPlays = cards("As Kd Qh Jc 10s 2d 3c");
    expect(evaluateHand(boardPlays).name).toBe("Straight");
    expect(describeHand(boardPlays)).toBe("Straight");
  });
});

describe("server game engine", () => {
  it("never exposes the deck or opponents' hole cards", () => {
    const token = crypto.randomUUID();
    const game = createGame(token, "Test");
    const snapshot = toSnapshot(game, token);
    expect("deck" in snapshot).toBe(false);
    expect(snapshot.seats[0].holeCards.every(Boolean)).toBe(true);
    expect(snapshot.seats.slice(1).flatMap((seat) => seat.holeCards).every((card) => card === null)).toBe(true);
  });

  it("hides folded and uncontested-win hole cards from other seats after the hand ends", () => {
    const hostToken = crypto.randomUUID();
    let game = createGame(hostToken, "Host");
    const guestTokens = [
      crypto.randomUUID(),
      crypto.randomUUID(),
      crypto.randomUUID(),
      crypto.randomUUID(),
      crypto.randomUUID(),
    ];
    ["Guest1", "Guest2", "Guest3", "Guest4", "Guest5"].forEach((name, index) => {
      game = sitWhereBotFolded(game, guestTokens[index], testProfile(name)).state;
    });
    expect(game.seats.every((seat) => seat.isHuman)).toBe(true);

    let safety = 0;
    while (game.status === "playing") {
      const actorIndex = game.currentPlayer!;
      const actorToken = game.seats[actorIndex].ownerToken!;
      const legal = toSnapshot(game, actorToken).legalActions!;
      const action: PlayerAction = legal.canFold ? { type: "fold" } : { type: "check" };
      game = applyPlayerAction(game, action, actorToken);
      safety += 1;
      expect(safety).toBeLessThan(50);
    }

    expect(game.status).toBe("complete");
    expect(game.winners).toHaveLength(1);
    expect(game.winners[0].hand).toBe("Uncontested");
    const winnerId = game.winners[0].seatId;

    const onlookerToken = game.seats.find((seat) => seat.id !== winnerId)!.ownerToken!;
    const view = toSnapshot(game, onlookerToken);
    expect(view.seats.find((seat) => seat.id === winnerId)!.holeCards.every((card) => card === null)).toBe(true);
    view.seats
      .filter((seat) => !seat.isMine)
      .forEach((seat) => {
        expect(seat.holeCards.every((card) => card === null)).toBe(true);
      });
    // And no hand label either. A label is a lossy description of exactly the
    // cards next to it, so leaking one past an uncontested win would give away
    // what the muck is entitled to keep.
    view.seats
      .filter((seat) => !seat.isMine)
      .forEach((seat) => {
        expect(seat.handLabel).toBeNull();
      });
  });

  describe("hand strength visibility", () => {
    it("shows you your own made hand and nobody else's mid-hand", () => {
      const { game, tokens } = createHumanTable();
      const view = toSnapshot(game, tokens[0]);
      const mine = view.seats.find((seat) => seat.isMine)!;

      expect(mine.handLabel).not.toBeNull();
      view.seats
        .filter((seat) => !seat.isMine)
        .forEach((seat) => expect(seat.handLabel).toBeNull());
    });

    it("shows every contender's made hand once a real showdown happens", () => {
      const { game, tokens } = createHumanTable();
      game.status = "playing";
      game.street = "river";
      game.community = cards("2c 3d 7h 8s 9c");
      game.currentPlayer = 0;
      game.currentBet = 0;
      game.seats.forEach((seat) => {
        seat.acted = true;
        seat.streetBet = 0;
        seat.committed = 100;
        seat.stack = 900;
        seat.status = "folded";
      });
      Object.assign(game.seats[0], { status: "active", acted: false, holeCards: cards("As Ad") });
      Object.assign(game.seats[1], { status: "all-in", stack: 0, holeCards: cards("7s 7c") });

      const complete = applyPlayerAction(game, { type: "check" }, tokens[0]);
      expect(complete.status).toBe("complete");

      const view = toSnapshot(complete, tokens[2]);
      expect(view.seats[0].handLabel).toBe("One pair");
      expect(view.seats[1].handLabel).toBe("Three of a kind");
      expect(view.seats[3].handLabel).toBeNull();
      expect(view.seats[3].holeCards.every((card) => card === null)).toBe(true);
    });

    it("never labels a hand it would not also reveal", () => {
      const { game, tokens } = createHumanTable();
      [0, 1, 2].forEach((viewer) => {
        toSnapshot(game, tokens[viewer]).seats.forEach((seat) => {
          const hidden = seat.holeCards.some((card) => card === null);
          if (hidden) expect(seat.handLabel).toBeNull();
        });
      });
    });
  });

  it("plays repeated complete hands while conserving chips", () => {
    const token = crypto.randomUUID();
    let game = createGame(token, "Test");
    const startingTotal = game.seats.reduce((sum, seat) => sum + seat.stack + seat.committed, 0);
    let completed = 0;
    let safety = 0;
    let mintedTotal = 0;

    while (completed < 24) {
      game = advanceBotsUntilHuman(game);
      if (game.status === "complete") {
        expect(game.seats.reduce((sum, seat) => sum + seat.stack, 0))
          .toBe(startingTotal + mintedTotal);
        completed += 1;
        if (completed >= 24 || game.seats[0].stack === 0) break;
        const wasBustedBot = game.seats.map((seat) => !seat.isHuman && seat.stack <= 0);
        game = dealNextHandIfDue(game, Date.parse(game.nextHandAt ?? "")).state;
        game.seats.forEach((seat, index) => {
          if (wasBustedBot[index] && seat.stack > 0) mintedTotal += TIER_CONFIG[game.tier].minBuyIn;
        });
      } else {
        const legal = toSnapshot(game, token).legalActions;
        expect(legal).not.toBeNull();
        let action: PlayerAction;
        if (legal!.canCheck) action = { type: "check" };
        else if (legal!.canCall) action = { type: "call" };
        else action = { type: "all-in" };
        game = applyPlayerAction(game, action, token);
        if (game.status === "playing") {
          expect(
            game.seats.reduce((sum, seat) => sum + seat.stack, 0) + game.pot,
          ).toBe(startingTotal + mintedTotal);
        }
      }
      safety += 1;
      expect(safety).toBeLessThan(1000);
    }
    expect(completed).toBeGreaterThan(0);
  });

  it("keeps fold available even when checking is free", () => {
    const token = crypto.randomUUID();
    let game = advanceBotsUntilHuman(createGame(token, "Host"));
    expect(game.currentPlayer).toBe(0);
    game.seats[0].streetBet = game.currentBet;

    const legal = toSnapshot(game, token).legalActions;
    expect(legal?.canCheck).toBe(true);
    expect(legal?.canFold).toBe(true);
    game = applyPlayerAction(game, { type: "fold" }, token);
    expect(game.seats[0].status).toBe("folded");
  });

  it("shows a made-hand hint only to the player who owns those cards", () => {
    const hostToken = crypto.randomUUID();
    const guestToken = crypto.randomUUID();
    const game = claimSeat(
      createGame(hostToken, "Host"),
      guestToken,
      testProfile("Guest"),
    ).state;
    game.seats[0].holeCards = cards("3c 3d");
    game.community = cards("3h Ks 2c");

    const hostView = toSnapshot(game, hostToken);
    const guestView = toSnapshot(game, guestToken);
    expect(hostView.seats[0].handLabel).toBe("Three of a kind");
    expect(hostView.seats[1].handLabel).toBeNull();
    expect(guestView.seats[0].handLabel).toBeNull();
  });

  it("carries the admin tag with the person, not the chair", () => {
    const state = createGame("host", "Kayo", { ...testProfile("Kayo"), adminBadge: true });
    expect(state.seats[0].adminBadge).toBe(true);
    expect(state.seats.slice(1).every((seat) => seat.adminBadge === false)).toBe(true);
    expect(toSnapshot(state, "host").seats[0].adminBadge).toBe(true);

    const claimed = claimSeat(state, "guest", testProfile("Guest"), 1000);
    expect(claimed.state.seats[claimed.seatIndex].adminBadge).toBe(false);

    const { state: vacated } = vacateSeat(claimed.state, "host");
    expect(vacated.seats[0].isHuman).toBe(false);
    expect(vacated.seats[0].adminBadge).toBe(false);
  });

  it("keeps a busted human's own seat sitting out through the next deal", () => {
    const hostToken = crypto.randomUUID();
    let game = createGame(hostToken, "Host");
    game.status = "complete";
    game.seats[0].stack = 0;

    game = applyPlayerAction(game, { type: "next-hand" }, hostToken);
    expect(game.seats[0].ownerToken).toBe(hostToken);
    expect(game.seats[0].isHuman).toBe(true);
    expect(toSnapshot(game, hostToken).isSeated).toBe(true);
    expect(game.seats[0].status).toBe("out");
    expect(game.seats[0].stack).toBe(0);
  });

  it("rejects a check facing a bet and enforces the minimum raise", () => {
    const token = crypto.randomUUID();
    const game = createGame(token, "Host");
    game.currentPlayer = 0;
    game.seats[0].status = "active";
    game.seats[0].streetBet = 0;
    game.seats[0].stack = 980;
    game.currentBet = 20;
    game.minRaise = 20;

    expect(() => applyPlayerAction(structuredClone(game), { type: "check" }, token)).toThrow(/20 to call/i);
    expect(() => applyPlayerAction(structuredClone(game), { type: "raise", amount: 39 }, token)).toThrow(/minimum raise/i);

    const called = applyPlayerAction(structuredClone(game), { type: "call" }, token);
    expect(called.seats[0].streetBet).toBe(20);

    const raised = applyPlayerAction(structuredClone(game), { type: "raise", amount: 40 }, token);
    expect(raised.currentBet).toBe(40);
    expect(raised.seats[0].lastAction).toBe("Raise to · 40");
  });

  it("accepts a short all-in without reopening it as a full minimum raise", () => {
    const token = crypto.randomUUID();
    const game = createGame(token, "Host");
    game.currentPlayer = 0;
    game.seats[0].status = "active";
    game.seats[0].streetBet = 0;
    game.seats[0].stack = 30;
    game.currentBet = 20;
    game.minRaise = 20;

    const legal = toSnapshot(game, token).legalActions!;
    expect(legal.canRaise).toBe(false);
    expect(legal.canAllIn).toBe(true);

    const allIn = applyPlayerAction(game, { type: "all-in" }, token);
    expect(allIn.seats[0].status).toBe("all-in");
    expect(allIn.currentBet).toBe(30);
    expect(allIn.minRaise).toBe(20);
  });

  it("does not reopen raising after one short all-in", () => {
    const { game, tokens } = createHumanTable();
    game.status = "playing";
    game.street = "flop";
    game.currentBet = 100;
    game.minRaise = 100;
    game.seats.forEach((seat) => {
      seat.status = "out";
      seat.stack = 0;
      seat.streetBet = 0;
      seat.committed = 0;
      seat.acted = true;
      seat.actedAtBet = null;
    });
    Object.assign(game.seats[0], {
      status: "active",
      stack: 900,
      streetBet: 100,
      committed: 100,
      acted: true,
      actedAtBet: 100,
    });
    Object.assign(game.seats[1], {
      status: "active",
      stack: 50,
      streetBet: 100,
      committed: 100,
      acted: false,
      actedAtBet: null,
    });
    game.currentPlayer = 1;
    game.pot = 200;

    const afterShortRaise = applyPlayerAction(game, { type: "all-in" }, tokens[1]);
    expect(afterShortRaise.currentBet).toBe(150);
    expect(afterShortRaise.minRaise).toBe(100);
    expect(afterShortRaise.currentPlayer).toBe(0);

    const legal = toSnapshot(afterShortRaise, tokens[0]).legalActions!;
    expect(legal.toCall).toBe(50);
    expect(legal.canCall).toBe(true);
    expect(legal.canRaise).toBe(false);
    expect(legal.canAllIn).toBe(false);
    expect(() => applyPlayerAction(afterShortRaise, { type: "all-in" }, tokens[0]))
      .toThrow(/illegal raise/i);
  });

  it("reopens raising once cumulative short all-ins equal a full raise", () => {
    const { game, tokens } = createHumanTable();
    game.status = "playing";
    game.street = "flop";
    game.currentBet = 100;
    game.minRaise = 100;
    game.seats.forEach((seat) => {
      seat.status = "out";
      seat.stack = 0;
      seat.streetBet = 0;
      seat.committed = 0;
      seat.acted = true;
      seat.actedAtBet = null;
    });
    Object.assign(game.seats[0], {
      status: "active",
      stack: 900,
      streetBet: 100,
      committed: 100,
      acted: true,
      actedAtBet: 100,
    });
    Object.assign(game.seats[1], {
      status: "active",
      stack: 50,
      streetBet: 100,
      committed: 100,
      acted: false,
    });
    Object.assign(game.seats[2], {
      status: "active",
      stack: 100,
      streetBet: 100,
      committed: 100,
      acted: false,
    });
    game.currentPlayer = 1;
    game.pot = 300;

    const firstShortRaise = applyPlayerAction(game, { type: "all-in" }, tokens[1]);
    expect(firstShortRaise.currentPlayer).toBe(2);
    const secondShortRaise = applyPlayerAction(firstShortRaise, { type: "all-in" }, tokens[2]);
    expect(secondShortRaise.currentBet).toBe(200);
    expect(secondShortRaise.minRaise).toBe(100);
    expect(secondShortRaise.currentPlayer).toBe(0);

    const legal = toSnapshot(secondShortRaise, tokens[0]).legalActions!;
    expect(legal.toCall).toBe(100);
    expect(legal.canRaise).toBe(true);
    expect(legal.canAllIn).toBe(true);
    expect(legal.minRaiseTo).toBe(300);
  });

  it("keeps the full big blind as the bring-in when the BB is short stacked", () => {
    const hostToken = crypto.randomUUID();
    const game = createGame(hostToken, "Host");
    game.status = "complete";
    game.buttonPosition = 5;
    // Floor dropped to 3 so the three empty seats stay empty; this is a
    // three-handed bring-in rule, and the shipped floor of 4 would refill one
    // of them and make it a four-handed table instead.
    vi.stubEnv("RIVER_TABLE_FUNDED_FLOOR", "3");
    game.seats.forEach((seat, index) => {
      seat.stack = index < 3 ? 1000 : 0;
    });
    game.seats[2].stack = 7;

    const nextHand = applyPlayerAction(game, { type: "next-hand" }, hostToken);
    const view = toSnapshot(nextHand, hostToken);
    expect(view.seats[1].isSmallBlind).toBe(true);
    expect(nextHand.seats[1].committed).toBe(5);
    expect(view.seats[2].isBigBlind).toBe(true);
    expect(nextHand.seats[2].committed).toBe(7);
    expect(nextHand.seats[2].status).toBe("all-in");
    expect(nextHand.currentBet).toBe(10);
    expect(view.legalActions?.toCall).toBe(10);
  });

  it("awards main and side pots by contribution and excludes a folded best hand", () => {
    const { game, tokens } = createHumanTable();
    game.status = "playing";
    game.street = "river";
    game.buttonPosition = 5;
    game.community = cards("2c 3d 7h 8s 9c");
    game.currentPlayer = 0;
    game.currentBet = 100;
    game.seats.forEach((seat) => {
      seat.acted = true;
      seat.streetBet = 0;
      seat.committed = 0;
      seat.stack = 0;
      seat.status = "out";
    });

    Object.assign(game.seats[0], {
      status: "active",
      stack: 900,
      streetBet: 100,
      committed: 100,
      acted: false,
      holeCards: cards("As Ad"),
    });
    Object.assign(game.seats[1], {
      status: "all-in",
      committed: 300,
      holeCards: cards("Ks Kd"),
    });
    Object.assign(game.seats[2], {
      status: "all-in",
      committed: 500,
      holeCards: cards("Qs Jd"),
    });
    Object.assign(game.seats[3], {
      status: "folded",
      committed: 100,
      holeCards: cards("9d 9h"),
    });
    game.pot = 1000;

    const complete = applyPlayerAction(game, { type: "check" }, tokens[0]);
    expect(complete.status).toBe("complete");
    expect(complete.winners.find((winner) => winner.seatId === complete.seats[0].id)?.amount).toBe(400);
    expect(complete.winners.find((winner) => winner.seatId === complete.seats[1].id)?.amount).toBe(400);
    expect(complete.winners.find((winner) => winner.seatId === complete.seats[2].id)?.amount).toBe(200);
    expect(complete.winners.some((winner) => winner.seatId === complete.seats[3].id)).toBe(false);
  });

  it("gives an odd tied-pot chip to the first winner left of the button", () => {
    const { game, tokens } = createHumanTable();
    game.status = "playing";
    game.street = "river";
    game.buttonPosition = 0;
    game.community = cards("Ah Kd Qc 2s 3h");
    game.currentPlayer = 1;
    game.currentBet = 101;
    game.seats.forEach((seat) => {
      seat.acted = true;
      seat.streetBet = 0;
      seat.committed = 0;
      seat.stack = 0;
      seat.status = "out";
    });
    Object.assign(game.seats[0], {
      status: "all-in",
      committed: 101,
      holeCards: cards("Js 10s"),
    });
    Object.assign(game.seats[1], {
      status: "active",
      stack: 899,
      streetBet: 101,
      committed: 101,
      acted: false,
      holeCards: cards("9s 9d"),
    });
    Object.assign(game.seats[2], {
      status: "all-in",
      committed: 101,
      holeCards: cards("Jh 10h"),
    });
    game.pot = 303;

    const complete = applyPlayerAction(game, { type: "check" }, tokens[1]);
    const buttonWinner = complete.winners.find((winner) => winner.seatId === complete.seats[0].id)!;
    const leftWinner = complete.winners.find((winner) => winner.seatId === complete.seats[2].id)!;
    expect(buttonWinner.amount).toBe(151);
    expect(leftWinner.amount).toBe(152);
  });
});

describe("bot identity", () => {
  it("seats a six-max table with an AI personality per bot seat and none for the host", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    expect(game.seats).toHaveLength(6);
    expect(game.seats[0].personality).toBeNull();
    game.seats.slice(1).forEach((seat) => {
      expect(["MANIAC", "ROCK", "CALLING_STATION", "LAG", "NIT", "TAG"]).toContain(seat.personality);
    });
    expect(game.seats.slice(1).every((seat) => !seat.isHuman)).toBe(true);
    expect(new Set(game.seats.slice(1).map((seat) => seat.avatarPreset)).size).toBe(5);
  });

  it("never seats two bots wearing the same character, over many tables", () => {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const table = createGame(crypto.randomUUID(), "Host");
      const bots = table.seats.slice(1);
      expect(new Set(bots.map((seat) => seat.avatarCosmetic)).size).toBe(bots.length);
    }
  });

  it("bases decisions on estimated equity without reading opponents' cards", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    game.seats.forEach((seat, index) => {
      seat.status = index === 0 || index === 3 ? "active" : "folded";
    });
    game.currentPlayer = 3;
    game.street = "river";
    game.community = cards("2c 7d 9h Js Qs");
    game.currentBet = 300;
    game.minRaise = 100;
    game.pot = 400;
    Object.assign(game.seats[3], {
      stack: 700,
      streetBet: 0,
      committed: 0,
      acted: false,
      actedAtBet: null,
      holeCards: cards("Ah Ad"),
    });

    const premiumEquity = estimateBotEquity(game, 3, 400, seededRandom(7));
    const premiumAction = chooseBotAction(game, 3, seededRandom(19));

    game.seats[3].holeCards = cards("3c 4d");
    const trashEquity = estimateBotEquity(game, 3, 400, seededRandom(7));
    const trashAction = chooseBotAction(game, 3, seededRandom(19));

    expect(premiumEquity).toBeGreaterThan(0.75);
    expect(trashEquity).toBeLessThan(0.2);
    expect(["call", "raise", "all-in"]).toContain(premiumAction.type);
    expect(trashAction.type).toBe("fold");
  });

  it("immediately folds low offsuit trash preflop outside the bluff gate, for the disciplined personality", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    game.seats.forEach((seat, index) => {
      seat.status = index === 0 || index === 3 ? "active" : "folded";
    });
    Object.assign(game.seats[3], {
      holeCards: cards("7c 2d"),
      stack: 1000,
      streetBet: 0,
      acted: false,
      actedAtBet: null,
      personality: "ROCK",
    });
    game.currentPlayer = 3;
    game.street = "preflop";
    game.currentBet = 10;
    game.minRaise = 10;
    game.pot = 15;

    expect(chooseBotAction(game, 3, () => 0.5)).toEqual({ type: "fold" });
  });

  it("caps normal raises at one pot and never turns a deep-stack raise into an all-in", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    game.seats.forEach((seat, index) => {
      seat.status = index === 0 || index === 1 ? "active" : "folded";
    });
    Object.assign(game.seats[1], {
      holeCards: cards("As Ah"),
      stack: 1000,
      streetBet: 0,
      committed: 0,
      acted: false,
      actedAtBet: null,
      personality: "MANIAC",
    });
    game.currentPlayer = 1;
    game.street = "preflop";
    game.currentBet = 10;
    game.minRaise = 10;
    game.pot = 15;

    const action = chooseBotAction(game, 1, () => 0.5);
    expect(action.type).toBe("raise");
    if (action.type === "raise") {
      expect(action.amount).toBeLessThanOrEqual(35);
      expect(action.amount).toBeLessThan(game.seats[1].stack);
    }
  });

  it("reserves preflop all-ins for strong hands with fewer than ten big blinds", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    game.seats.forEach((seat, index) => {
      seat.status = index === 0 || index === 3 ? "active" : "folded";
    });
    Object.assign(game.seats[3], {
      holeCards: cards("As Ah"),
      stack: 80,
      streetBet: 0,
      committed: 0,
      acted: false,
      actedAtBet: null,
      personality: "MANIAC",
    });
    game.currentPlayer = 3;
    game.street = "preflop";
    game.currentBet = 20;
    game.minRaise = 10;
    game.pot = 30;

    expect(chooseBotAction(game, 3, () => 0.5)).toEqual({ type: "all-in" });
  });

  it("declines marginal hands after multiple opponents are already all-in", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    game.seats.forEach((seat, index) => {
      seat.status = index < 4 ? "active" : "folded";
    });
    game.seats[1].status = "all-in";
    game.seats[2].status = "all-in";
    Object.assign(game.seats[3], {
      holeCards: cards("8s 8d"),
      stack: 900,
      streetBet: 100,
      committed: 100,
      acted: false,
      actedAtBet: null,
      personality: "ROCK",
    });
    game.currentPlayer = 3;
    game.street = "preflop";
    game.currentBet = 1000;
    game.minRaise = 900;
    game.pot = 2200;

    expect(chooseBotAction(game, 3, () => 0.5)).toEqual({ type: "fold" });
  });

  it("barrels a prior bluff more readily than it starts a fresh one, then gives up and resets", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    game.seats.forEach((seat, index) => {
      seat.status = index === 0 || index === 3 ? "active" : "folded";
    });
    game.buttonPosition = 3;
    Object.assign(game.seats[3], {
      holeCards: cards("7c 2d"),
      stack: 1000,
      streetBet: 0,
      committed: 0,
      acted: false,
      actedAtBet: null,
      personality: "MANIAC",
    });
    game.currentPlayer = 3;
    game.street = "river";
    game.community = cards("Ks Qd 4h 9c 2s");
    game.currentBet = 0;
    game.minRaise = game.bigBlind;
    game.pot = 200;

    game.seats[3].bluffStreak = 0;
    const fresh = chooseBotAction(game, 3, seededRandom(9));
    expect(fresh.type).toBe("check");
    expect(game.seats[3].bluffStreak).toBe(0);

    game.seats[3].bluffStreak = 1;
    const barrel = chooseBotAction(game, 3, seededRandom(9));
    expect(barrel.type).toBe("raise");
    expect(game.seats[3].bluffStreak).toBe(2);

    game.seats[3].bluffStreak = 1;
    const givesUp = chooseBotAction(game, 3, seededRandom(2));
    expect(givesUp.type).toBe("check");
    expect(game.seats[3].bluffStreak).toBe(0);
  });

  it("bluffs more readily against a human read who folds a lot to raises", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    game.seats.forEach((seat, index) => {
      seat.status = index === 0 || index === 3 ? "active" : "folded";
    });
    game.seats[0].isHuman = true;
    game.seats[0].ownerToken = "read-token";
    game.buttonPosition = 3;
    Object.assign(game.seats[3], {
      holeCards: cards("7c 2d"),
      stack: 1000,
      streetBet: 0,
      committed: 0,
      acted: false,
      actedAtBet: null,
      bluffStreak: 0,
      personality: "MANIAC",
    });
    game.currentPlayer = 3;
    game.street = "river";
    game.community = cards("Ks Qd 4h 9c 2s");
    game.currentBet = 0;
    game.minRaise = game.bigBlind;
    game.pot = 200;

    expect(chooseBotAction(game, 3, seededRandom(30)).type).toBe("check");

    game.opponentReads = {
      "read-token": { hands: 20, vpipHands: 6, raisesFaced: 10, foldsToRaise: 8 },
    };
    expect(chooseBotAction(game, 3, seededRandom(30)).type).toBe("raise");
  });

  it("only trusts an opponent read once the raise sample clears the floor", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    game.seats.forEach((seat, index) => {
      seat.status = index === 0 || index === 3 ? "active" : "folded";
    });
    game.seats[0].isHuman = true;
    game.seats[0].ownerToken = "thin-read-token";
    game.buttonPosition = 3;
    Object.assign(game.seats[3], {
      holeCards: cards("7c 2d"),
      stack: 1000,
      streetBet: 0,
      committed: 0,
      acted: false,
      actedAtBet: null,
      bluffStreak: 0,
      personality: "MANIAC",
    });
    game.currentPlayer = 3;
    game.street = "river";
    game.community = cards("Ks Qd 4h 9c 2s");
    game.currentBet = 0;
    game.minRaise = game.bigBlind;
    game.pot = 200;
    game.opponentReads = {
      "thin-read-token": { hands: 5, vpipHands: 2, raisesFaced: 3, foldsToRaise: 3 },
    };

    expect(chooseBotAction(game, 3, seededRandom(30)).type).toBe("check");
  });

  it("prunes an opponent read once nobody at the table is wearing that token any more", () => {
    const hostToken = crypto.randomUUID();
    let game = createGame(hostToken, "Host");
    game.opponentReads = {
      [hostToken]: { hands: 10, vpipHands: 4, raisesFaced: 6, foldsToRaise: 3 },
      "long-gone-token": { hands: 40, vpipHands: 20, raisesFaced: 15, foldsToRaise: 9 },
    };
    game.status = "complete";

    game = applyPlayerAction(game, { type: "next-hand" }, hostToken);

    expect(game.opponentReads?.[hostToken]).toBeDefined();
    expect(game.opponentReads?.["long-gone-token"]).toBeUndefined();
  });

  it("never sends opponent reads to a client, since they are keyed by session token", () => {
    const hostToken = crypto.randomUUID();
    const game = createGame(hostToken, "Host");
    game.opponentReads = {
      [hostToken]: { hands: 10, vpipHands: 4, raisesFaced: 6, foldsToRaise: 3 },
    };

    for (const viewer of [hostToken, crypto.randomUUID()]) {
      const snapshot = toSnapshot(game, viewer);
      expect(snapshot).not.toHaveProperty("opponentReads");
      expect(JSON.stringify(snapshot)).not.toContain(hostToken);
    }
  });
});

describe("heads-up blinds", () => {
  it("makes the button also the small blind once a table shrinks to two funded seats", () => {
    const hostToken = crypto.randomUUID();
    const guestToken = crypto.randomUUID();
    let game = createGame(hostToken, "Host");
    game = claimSeat(game, guestToken, testProfile("Guest")).state;

    vi.stubEnv("RIVER_TABLE_FUNDED_FLOOR", "2");
    game.seats[2].stack = 0;
    game.seats[3].stack = 0;
    game.seats[4].stack = 0;
    game.seats[5].stack = 0;
    game.status = "complete";

    const nextHand = applyPlayerAction(game, { type: "next-hand" }, hostToken);
    expect(nextHand.status).toBe("playing");
    const view = toSnapshot(nextHand, hostToken);
    const activeSeats = view.seats.filter((seat) => seat.status !== "out");
    expect(activeSeats).toHaveLength(2);

    const buttonSeat = activeSeats.find((seat) => seat.isDealer);
    expect(buttonSeat).toBeDefined();
    expect(buttonSeat!.isSmallBlind).toBe(true);
    const otherSeat = activeSeats.find((seat) => seat !== buttonSeat)!;
    expect(otherSeat.isBigBlind).toBe(true);
  });
});

describe("room codes", () => {
  it("issues a shareable code only for private tables", () => {
    const publicGame = createGame(crypto.randomUUID(), "Host");
    expect(publicGame.isPrivate).toBe(false);
    expect(publicGame.roomCode).toBeNull();

    const privateGame = createGame(crypto.randomUUID(), "Host", undefined, { isPrivate: true });
    expect(privateGame.isPrivate).toBe(true);
    expect(privateGame.roomCode).toMatch(/^[A-Z0-9]{6}$/);
  });
});

describe("multi-human seating", () => {
  it("converts the first open bot seat into a human seat", () => {
    const hostToken = crypto.randomUUID();
    const guestToken = crypto.randomUUID();
    const game = createGame(hostToken, "Host");

    const { state, seatIndex } = claimSeat(game, guestToken, testProfile("Guest"));
    expect(seatIndex).toBe(1);
    expect(state.seats[1].isHuman).toBe(true);
    expect(state.seats[1].ownerToken).toBe(guestToken);
    expect(state.seats[1].personality).toBeNull();
    expect(state.seats[1].name).toBe("Guest");
  });

  it("does not mint a posted blind when a player claims that bot seat", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    const othersBefore = game.seats.map((seat) => seat.stack + seat.committed);

    const { state, seatIndex } = sitWhereBotFolded(
      game,
      crypto.randomUUID(),
      testProfile("Guest"),
      1000,
    );
    const claimed = state.seats[seatIndex];

    expect(claimed.committed).toBeGreaterThan(0);
    expect(claimed.stack).toBe(1000);
    expect(claimed.status).toBe("out");
    expect(state.pot).toBe(state.seats.reduce((sum, seat) => sum + seat.committed, 0));
    state.seats.forEach((seat, index) => {
      if (index === seatIndex) return;
      expect(seat.stack + seat.committed).toBe(othersBefore[index]);
    });
  });

  it("never charges the joiner for chips the bot left committed", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    // More than the table's whole buy-in, which used to make the claim throw.
    game.seats[1].committed = 1500;

    const { state, seatIndex } = claimSeat(game, crypto.randomUUID(), testProfile("Guest"), 500);
    expect(state.seats[seatIndex].stack).toBe(1000);
  });

  it("gives the full buy-in between hands, when committed is last hand's leftover", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    game.status = "complete";
    game.seats[1].committed = 40;

    const { state, seatIndex } = claimSeat(game, crypto.randomUUID(), testProfile("Guest"), 1000);
    expect(state.seats[seatIndex].stack).toBe(1000);
  });

  it("returns the same seat on a repeat claim instead of taking another one", () => {
    const hostToken = crypto.randomUUID();
    const guestToken = crypto.randomUUID();
    const game = createGame(hostToken, "Host");

    const first = claimSeat(game, guestToken, testProfile("Guest"));
    const versionAfterFirstClaim = first.state.version;
    const second = claimSeat(first.state, guestToken, testProfile("Guest"));

    expect(second.seatIndex).toBe(first.seatIndex);
    expect(second.state.version).toBe(versionAfterFirstClaim);
  });

  it("refuses to seat a seventh player at a full six-max table", () => {
    const hostToken = crypto.randomUUID();
    let game = createGame(hostToken, "Host");
    for (const name of ["Guest1", "Guest2", "Guest3", "Guest4", "Guest5"]) {
      game = sitWhereBotFolded(game, crypto.randomUUID(), testProfile(name)).state;
    }
    expect(game.seats).toHaveLength(6);
    expect(game.seats.every((seat) => seat.isHuman)).toBe(true);
    expect(() => claimSeat(game, crypto.randomUUID(), testProfile("Guest6"))).toThrow(/full/i);
  });

  it("never folds a live bot for a newcomer once the only other player has acted", () => {
    const hostToken = crypto.randomUUID();
    const game = advanceBotsUntilHuman(createGame(hostToken, "Host"));
    const seat = game.seats[0];
    seat.vpip = true;
    game.seats.slice(1).forEach((bot) => { bot.status = "active"; });
    const before = structuredClone(game);
    expect(seatingRefusal(game, "friend", true)).toBe(SEATS_IN_PLAY);
    expect(() => claimSeat(game, "friend", testProfile("Friend"))).toThrow(SEATS_IN_PLAY);
    expect(game).toEqual(before);

    game.seats[4].status = "folded";
    const { state, seatIndex } = claimSeat(game, "friend", testProfile("Friend"));
    expect(seatIndex).toBe(4);
    expect(state.pot).toBe(before.pot);
    expect(state.seats.filter((other) => other.status === "active")).toHaveLength(5);
    expect(state.currentPlayer).toBe(before.currentPlayer);
  });

  it("deals again, paying nobody, for a newcomer who arrives before the only player has acted", () => {
    const hostToken = crypto.randomUUID();
    const game = createGame(hostToken, "Host");
    const chips = (state: GameState) => state.seats[0].stack + state.seats[0].committed;
    const hostChips = chips(game);

    const { state, seatIndex } = claimSeat(game, "friend", testProfile("Friend"));
    expect(state.handNumber).toBe(2);
    expect(state.status).toBe("playing");
    expect(state.seats[seatIndex].holeCards).toHaveLength(2);
    expect(chips(state)).toBe(hostChips);
    expect(state.pot).toBe(state.seats.reduce((sum, seat) => sum + seat.committed, 0));
    expect(() => claimSeat(state, "third", testProfile("Third"))).toThrow(SEATS_IN_PLAY);
  });

  it("rejects an action from a token that owns no seat", () => {
    const hostToken = crypto.randomUUID();
    const game = createGame(hostToken, "Host");
    expect(() => applyPlayerAction(game, { type: "check" }, crypto.randomUUID())).toThrow(/not seated/i);
  });

  it("sits a mid-hand claim out of the hand already in progress, then plays for real next hand", () => {
    const hostToken = crypto.randomUUID();
    const guestToken = crypto.randomUUID();
    let game = createGame(hostToken, "Host");
    expect(game.status).toBe("playing");

    const claimed = sitWhereBotFolded(game, guestToken, testProfile("Guest"));
    game = claimed.state;
    const guestSeatIndex = claimed.seatIndex;

    expect(game.seats[guestSeatIndex].status).toBe("out");
    expect(game.seats[guestSeatIndex].holeCards).toHaveLength(0);
    const guestView = toSnapshot(game, guestToken);
    expect(guestView.legalActions).toBeNull();
    expect(guestView.seats[guestSeatIndex].holeCards.every((card) => card === null)).toBe(true);
    expect(() => applyPlayerAction(game, { type: "check" }, guestToken)).toThrow(/turn/i);

    let guard = 0;
    while (game.status === "playing" && guard < 60) {
      expect(game.currentPlayer).not.toBe(guestSeatIndex);
      game = game.currentPlayer === 0
        ? applyPlayerAction(game, { type: "fold" }, hostToken)
        : advanceTimedTurn(game, Date.parse(game.turnDeadlineAt ?? new Date().toISOString())).state;
      guard += 1;
    }
    expect(game.status).toBe("complete");
    expect(game.nextHandAt).not.toBeNull();

    const { state: dealt, dealt: didDeal } = dealNextHandIfDue(game, Date.parse(game.nextHandAt!) + 1);
    expect(didDeal).toBe(true);
    expect(dealt.status).toBe("playing");
    expect(dealt.seats[guestSeatIndex].status).toBe("active");
    expect(dealt.seats[guestSeatIndex].holeCards).toHaveLength(2);
  });
});

describe("giving up a seat", () => {
  it("hands the seat to a fresh bot identity, including for the host's own seat", () => {
    const hostToken = crypto.randomUUID();
    const guestToken = crypto.randomUUID();
    let game = createGame(hostToken, "Host");
    const claimed = claimSeat(game, guestToken, testProfile("Guest"));
    game = claimed.state;
    expect(game.seats[claimed.seatIndex].name).toBe("Guest");

    game = vacateSeat(game, guestToken).state;
    const restored = game.seats[claimed.seatIndex];
    expect(restored.isHuman).toBe(false);
    expect(restored.ownerToken).toBeNull();
    expect(restored.botIdentity).not.toBeNull();
    expect(restored.name).toBeTruthy();
    expect(["MANIAC", "ROCK", "CALLING_STATION", "LAG", "NIT", "TAG"]).toContain(restored.personality);

    game = vacateSeat(game, hostToken).state;
    expect(game.seats[0].isHuman).toBe(false);
    expect(game.seats[0].ownerToken).toBeNull();
    expect(game.seats[0].botIdentity).not.toBeNull();

    const identities = game.seats.map((seat) => seat.botIdentity);
    expect(new Set(identities).size).toBe(identities.length);
    expect(new Set(game.seats.map((seat) => seat.name)).size).toBe(game.seats.length);
  });

  it("keeps a rotated identity across a persist/reload cycle", () => {
    const hostToken = crypto.randomUUID();
    const guestToken = crypto.randomUUID();
    let game = createGame(hostToken, "Host");
    const claimed = claimSeat(game, guestToken, testProfile("Guest"));
    game = vacateSeat(claimed.state, guestToken).state;

    const rotated = game.seats[claimed.seatIndex];
    const { name, botIdentity, avatarCosmetic } = rotated;

    const reloaded = normalizeGameState(JSON.parse(JSON.stringify(game)) as GameState);
    expect(reloaded.seats[claimed.seatIndex].botIdentity).toBe(botIdentity);
    expect(reloaded.seats[claimed.seatIndex].name).toBe(name);
    expect(reloaded.seats[claimed.seatIndex].avatarCosmetic).toBe(avatarCosmetic);
  });

  it("rejects vacating a seat you don't own", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    expect(() => vacateSeat(game, crypto.randomUUID())).toThrow(/not seated/i);
  });

  it("lets go of a seat mid-turn without stalling the table", () => {
    const hostToken = crypto.randomUUID();
    let game = advanceBotsUntilHuman(createGame(hostToken, "Host"));
    expect(game.currentPlayer).toBe(0);

    game = applyPlayerAction(game, { type: "leave-seat" }, hostToken);
    expect(game.seats[0].isHuman).toBe(false);
    expect(game.currentPlayer).toBe(0);
    expect(game.turnDeadlineAt).not.toBeNull();

    game = advanceTimedTurn(game, Date.parse(game.turnDeadlineAt!)).state;
    expect(game.currentPlayer === null || game.currentPlayer !== 0).toBe(true);
  });
});

describe("idle turn timeout", () => {
  it("leaves a fresh turn untouched", () => {
    const token = crypto.randomUUID();
    const game = createGame(token, "Host");
    const before = game.version;
    const { state, action } = advanceTimedTurn(game);
    expect(action).toBeNull();
    expect(state.version).toBe(before);
  });

  it("auto-resolves a human turn idle past the timeout, in exactly one version bump", () => {
    const token = crypto.randomUUID();
    const game = advanceBotsUntilHuman(createGame(token, "Host"));
    expect(game.currentPlayer).toBe(0);
    const hostSeatId = game.seats[0].id;
    game.turnStartedAt = new Date(Date.now() - TURN_TIMEOUT_MS - 1000).toISOString();
    game.turnDeadlineAt = new Date(Date.now() - 1000).toISOString();

    const before = game.version;
    const { state, actorSeatId, timedOut } = advanceTimedTurn(game);
    expect(timedOut).toBe(true);
    expect(actorSeatId).toBe(hostSeatId);
    expect(state.version).toBe(before + 1);
    expect(state.currentPlayer === null || state.currentPlayer !== 0 || state.seats[0].status === "folded")
      .toBe(true);
  });

  it("resolves only one paced bot decision per deadline", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    expect(game.currentPlayer).not.toBeNull();
    expect(game.seats[game.currentPlayer!].isHuman).toBe(false);

    const beforeVersion = game.version;
    const deadline = Date.parse(game.turnDeadlineAt!);
    const early = advanceTimedTurn(game, deadline - 1);
    expect(early.action).toBeNull();
    expect(early.state.version).toBe(beforeVersion);

    const due = advanceTimedTurn(game, deadline);
    expect(due.action).not.toBeNull();
    expect(due.state.version).toBe(beforeVersion + 1);
  });
});

describe("stakes tiers and buy-ins", () => {
  it("gives the human seat exactly the chosen buy-in but spreads bot stacks from 1x up to a deep stack", () => {
    const buyIn = TIER_CONFIG["10k"].minBuyIn;
    const game = createGame(crypto.randomUUID(), "Host", undefined, { tier: "10k", buyIn });

    expect(game.seats[0].stack + game.seats[0].committed).toBe(buyIn);

    const botStacks = game.seats.slice(1).map((seat) => seat.stack + seat.committed);
    for (const stack of botStacks) {
      expect(stack).toBeGreaterThanOrEqual(buyIn);
      expect(stack).toBeLessThanOrEqual(buyIn * 3);
      expect(stack % game.bigBlind).toBe(0);
    }
    expect(new Set(botStacks).size).toBeGreaterThan(1);
  });

  it("applies a tier's blinds and clamps any buy-in to that tier's fixed amount", () => {
    const tooLow = createGame(crypto.randomUUID(), "Host", undefined, { tier: "10k", buyIn: 100 });
    expect(tooLow.tier).toBe("10k");
    expect(tooLow.smallBlind).toBe(50);
    expect(tooLow.bigBlind).toBe(100);
    expect(tooLow.seats[0].stack).toBe(10_000);

    const tooHigh = createGame(crypto.randomUUID(), "Host", undefined, { tier: "10k", buyIn: 999_999 });
    expect(tooHigh.seats[0].stack).toBe(10_000);
  });

  it("clamps a claimed seat's buy-in to the table's own fixed tier amount", () => {
    const hostToken = crypto.randomUUID();
    let game = createGame(hostToken, "Host", undefined, { tier: "500k", buyIn: 500_000 });
    game.seats[1].stack = 0;
    const guestToken = crypto.randomUUID();
    const claimed = claimSeat(game, guestToken, testProfile("Guest"), 999_999);
    game = claimed.state;
    expect(claimed.seatIndex).toBe(1);
    const seat = game.seats[claimed.seatIndex];
    expect(seat.stack).toBe(500_000);
  });

  it("lets a busted seat rebuy between hands, clamped to the table's tier", () => {
    const token = crypto.randomUUID();
    let game = createGame(token, "Host", undefined, { tier: "1k", buyIn: 1000 });
    game.status = "complete";
    game.seats[0].stack = 0;

    game = applyPlayerAction(game, { type: "rebuy", amount: 5_000_000 }, token);
    expect(game.seats[0].stack).toBe(1000);
    expect(game.status).toBe("playing");
  });

  it("refuses to rebuy a seat that still has chips, or one still live in the current hand", () => {
    const token = crypto.randomUUID();
    const game = createGame(token, "Host");
    expect(() => applyPlayerAction(game, { type: "rebuy", amount: 1000 }, token))
      .toThrow(/still has chips/i);

    game.status = "complete";
    game.seats[0].stack = 0;
    expect(() => applyPlayerAction(game, { type: "rebuy", amount: 1000 }, token))
      .not.toThrow();
  });

  it("refuses a rebuy for a busted seat still live in a hand in progress", () => {
    const token = crypto.randomUUID();
    const game = createGame(token, "Host");
    game.seats[0].stack = 0;
    game.seats[0].status = "all-in";
    expect(() => applyPlayerAction(game, { type: "rebuy", amount: 1000 }, token))
      .toThrow(/finish/i);
  });

  it("charges a full buy-in even when the outgoing bot left chips on the seat", () => {
    let game = createGame(crypto.randomUUID(), "Host", undefined, { tier: "1k", buyIn: 1000 });
    game.seats[1].stack = 1750;

    const claimed = claimSeat(game, crypto.randomUUID(), testProfile("Guest"), 50);
    game = claimed.state;
    const seat = game.seats[claimed.seatIndex];
    expect(seat.stack).toBe(1000);
  });
});

describe("card backs follow the player, not the seat", () => {
  it("gives a claimed seat the back the player equipped", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    const token = crypto.randomUUID();
    const profile = {
      ...testProfile("Buyer"),
      equipped: { ...defaultEquipped, cardBack: "back-ivory" },
    };

    const seated = claimSeat(game, token, profile).state;
    const mine = seated.seats.find((seat) => seat.ownerToken === token)!;
    expect(mine.cardBackCosmetic).toBe("back-ivory");
  });

  it("takes the back back when the seat returns to a bot", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    const token = crypto.randomUUID();
    const seated = claimSeat(game, token, {
      ...testProfile("Buyer"),
      equipped: { ...defaultEquipped, cardBack: "back-riverwood" },
    }).state;
    const seatId = seated.seats.find((seat) => seat.ownerToken === token)!.id;
    expect(seated.seats.find((seat) => seat.id === seatId)!.cardBackCosmetic).toBe("back-riverwood");

    const left = vacateSeat(seated, token).state;
    const released = left.seats.find((seat) => seat.id === seatId)!;
    expect(released.isHuman).toBe(false);
    expect(released.cardBackCosmetic).not.toBe("back-riverwood");
    expect(cosmeticById(released.cardBackCosmetic)?.rarity).toBe("standard");
  });

  it("deals every seat at a fresh table a real card back", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    for (const seat of game.seats) {
      const item = cosmeticById(seat.cardBackCosmetic);
      expect({ position: seat.position, slot: item?.slot }).toEqual({ position: seat.position, slot: "cardBack" });
    }
  });
});

describe("the winner gets the whole pot", () => {
  function riverShowdown(committed: number) {
    const { game, tokens } = createHumanTable();
    game.status = "playing";
    game.street = "river";
    game.buttonPosition = 5;
    game.community = cards("2c 3d 7h 8s 9c");
    game.currentPlayer = 0;
    game.currentBet = 0;
    game.seats.forEach((seat) => {
      seat.acted = true;
      seat.streetBet = 0;
      seat.committed = 0;
      seat.stack = 1000;
      seat.status = "folded";
    });
    Object.assign(game.seats[0], {
      status: "active",
      stack: 500,
      committed,
      acted: false,
      holeCards: cards("As Ad"),
    });
    Object.assign(game.seats[1], {
      status: "all-in",
      stack: 0,
      committed,
      holeCards: cards("Ks Kd"),
    });
    return { game, tokens };
  }

  it("pays every chip at showdown", () => {
    const { game, tokens } = riverShowdown(150);
    const complete = applyPlayerAction(game, { type: "check" }, tokens[0]);
    expect(complete.winners[0].amount).toBe(300);
  });

  it("pays every chip of a very large pot", () => {
    const { game, tokens } = riverShowdown(5000);
    const complete = applyPlayerAction(game, { type: "check" }, tokens[0]);
    expect(complete.winners[0].amount).toBe(10_000);
  });

  function preflopUncontested(committed: number) {
    const { game, tokens } = createHumanTable();
    game.status = "playing";
    game.street = "preflop";
    game.community = [];
    game.buttonPosition = 5;
    game.currentPlayer = 0;
    game.currentBet = committed;
    game.seats.forEach((seat) => {
      seat.acted = true;
      seat.streetBet = 0;
      seat.committed = 0;
      seat.stack = 1000;
      seat.status = "folded";
    });
    Object.assign(game.seats[0], {
      status: "active",
      stack: 500,
      streetBet: committed,
      committed,
      acted: false,
      holeCards: cards("As Ad"),
    });
    Object.assign(game.seats[1], {
      status: "folded",
      committed,
      holeCards: cards("Ks Kd"),
    });
    return { game, tokens };
  }

  it("pays every chip when the hand ends before the flop", () => {
    const { game, tokens } = preflopUncontested(150);
    const complete = applyPlayerAction(game, { type: "check" }, tokens[0]);
    expect(complete.community).toHaveLength(0);
    expect(complete.winners[0].amount).toBe(300);
  });

  it("clears every seat's standing streetBet once an uncontested win pays out", () => {
    const { game, tokens } = preflopUncontested(150);
    const complete = applyPlayerAction(game, { type: "check" }, tokens[0]);
    expect(complete.status).toBe("complete");
    complete.seats.forEach((seat) => expect(seat.streetBet).toBe(0));
  });

  it("pays every chip when everyone folds after the flop", () => {
    const { game, tokens } = preflopUncontested(150);
    game.street = "flop";
    game.community = cards("2c 3d 7h");
    const complete = applyPlayerAction(game, { type: "check" }, tokens[0]);
    expect(complete.winners[0].amount).toBe(300);
  });

  it("clears every seat's standing streetBet once the river reaches showdown", () => {
    const { game, tokens } = riverShowdown(150);
    game.currentBet = 60;
    game.seats[0].streetBet = 60;
    game.seats[1].streetBet = 60;
    const complete = applyPlayerAction(game, { type: "check" }, tokens[0]);
    expect(complete.street).toBe("showdown");
    complete.seats.forEach((seat) => expect(seat.streetBet).toBe(0));
  });

  it("hands an uncalled bet back when everyone folds to it", () => {
    const { game, tokens } = preflopUncontested(150);
    game.street = "flop";
    game.community = cards("2c 3d 7h");
    Object.assign(game.seats[0], { committed: 650, streetBet: 500 });
    game.currentBet = 500;
    const complete = applyPlayerAction(game, { type: "check" }, tokens[0]);
    expect(complete.winners[0].amount).toBe(800);
    expect(complete.seats[0].stack).toBe(500 + 800);
  });

  it("returns an uncalled overbet at showdown", () => {
    const { game, tokens } = riverShowdown(150);
    game.seats[0].committed = 400;
    const complete = applyPlayerAction(game, { type: "check" }, tokens[0]);
    expect(complete.winners[0].amount).toBe(300 + 250);
  });

  it("pays every chip of an all-in run out from preflop", () => {
    const { game, tokens } = riverShowdown(150);
    game.street = "preflop";
    game.community = [];
    const complete = applyPlayerAction(game, { type: "check" }, tokens[0]);
    expect(complete.community).toHaveLength(5);
    // The board is dealt from a shuffled deck, so it sometimes ties the two hands and splits the pot.
    expect(complete.winners.reduce((paid, winner) => paid + winner.amount, 0)).toBe(300);
  });

  it("pays the top of a bet whose owner has left to whoever wins the pot", () => {
    const { game, tokens } = riverShowdown(150);
    game.seats[2].committed = 400;
    const complete = applyPlayerAction(game, { type: "check" }, tokens[0]);
    expect(complete.winners).toHaveLength(1);
    expect(complete.winners[0].amount).toBe(150 + 150 + 400);
    expect(complete.pot).toBe(700);
  });
});

describe("dealing the next hand", () => {
  function finishedHand() {
    const token = crypto.randomUUID();
    const game = createGame(token, "Host");
    game.status = "complete";
    game.nextHandAt = new Date(Date.now() + 60_000).toISOString();
    return { game, token };
  }

  it("refuses a client next-hand before the scheduled deal", () => {
    const { game, token } = finishedHand();
    expect(() => applyPlayerAction(game, { type: "next-hand" }, token)).toThrow(/on its own/i);
    expect(game.status).toBe("complete");
  });

  it("refills a between-hands rebuy but waits for the scheduled deal", () => {
    const { game, token } = finishedHand();
    game.seats[0].stack = 0;
    const handNumber = game.handNumber;

    applyPlayerAction(game, { type: "rebuy", amount: 1000 }, token);

    expect(game.seats[0].stack).toBe(1000);
    expect(game.status).toBe("complete");
    expect(game.handNumber).toBe(handNumber);
    dealNextHandIfDue(game, Date.parse(game.nextHandAt!));
    expect(game.status).toBe("playing");
    expect(game.seats[0].status).not.toBe("out");
  });
});

describe("archiving a table", () => {
  it("cashes every human out once and refuses anything after", () => {
    const token = crypto.randomUUID();
    const game = createGame(token, "Host");
    game.status = "complete";
    const human = game.seats.find((seat) => seat.ownerToken === token)!;
    const stack = human.stack;
    const version = game.version;

    const released = archiveTable(game);

    expect(released).toEqual([{ ownerToken: token, profileId: null, name: human.name, cashedOut: stack }]);
    expect(human.stack).toBe(0);
    expect(game.status).toBe("archived");
    expect(game.version).toBe(version + 1);
    expect(archiveTable(game)).toEqual([]);
    expect(() => applyPlayerAction(game, { type: "leave-seat" }, token)).toThrow(/closed/i);
    expect(() => claimSeat(game, crypto.randomUUID(), testProfile("Late"))).toThrow(/closed/i);
  });

  it("finishes a live hand by the clock rules before cashing out", () => {
    const token = crypto.randomUUID();
    const game = createGame(token, "Host");
    const humanIndex = game.seats.findIndex((seat) => seat.ownerToken === token);
    const botIndex = (humanIndex + 1) % game.seats.length;
    game.street = "river";
    game.community = cards("2c 3d 7h 8s 9c");
    game.currentBet = 0;
    game.seats.forEach((seat) => {
      Object.assign(seat, { acted: true, streetBet: 0, committed: 0, status: "folded" });
    });
    Object.assign(game.seats[humanIndex], {
      status: "active", stack: 500, committed: 200, acted: false, holeCards: cards("As Ad"),
    });
    Object.assign(game.seats[botIndex], { status: "all-in", stack: 0, committed: 200, holeCards: cards("Ks Kd") });
    game.pot = 400;
    game.currentPlayer = humanIndex;

    const released = archiveTable(game);

    expect(released[0].cashedOut).toBe(500 + 400);
    expect(game.status).toBe("archived");
    expect(game.currentPlayer).toBeNull();
  });

  it("never cashes out a tournament seat's live stack", () => {
    const tokens = Array.from({ length: SEAT_COUNT }, () => crypto.randomUUID());
    const game = createTournamentGame(
      tokens.map((token, i) => ({ token, profile: testProfile(`P${i}`) })),
      "1k",
    );
    expect(archiveTable(game)).toEqual([]);
    expect(game.status).toBe("archived");
  });
});

describe("cashing out", () => {
  it("returns the departing player's remaining chips and leaves none behind", () => {
    const token = crypto.randomUUID();
    const game = createGame(token, "Host", undefined, { tier: "1k", buyIn: 1000 });

    const { state, cashedOut } = vacateSeat(game, token);
    expect(cashedOut).toBe(1000);
    expect(state.seats[0].stack).toBe(TIER_CONFIG["1k"].minBuyIn);
    expect(state.seats[0].isHuman).toBe(false);
  });

  it("does not refund chips already committed to the current pot", () => {
    const token = crypto.randomUUID();
    const game = createGame(token, "Host", undefined, { tier: "1k", buyIn: 1000 });
    game.seats[0].stack = 700;
    game.seats[0].committed = 300;

    expect(vacateSeat(game, token).cashedOut).toBe(700);
  });
});

describe("seat profile ids in the public snapshot", () => {
  it("shows a registered player's profile id to everyone at the table", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    const token = crypto.randomUUID();
    const profile = testProfile("Registered");
    const seated = claimSeat(game, token, profile).state;

    const onlooker = toSnapshot(seated, crypto.randomUUID());
    const seat = onlooker.seats.find((row) => row.name === "Registered")!;
    expect(seat.profileId).toBe(profile.id);
  });

  it("never puts the session token in the snapshot", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    const token = crypto.randomUUID();
    const seated = claimSeat(game, token, testProfile("Registered")).state;

    const view = toSnapshot(seated, crypto.randomUUID());
    expect(JSON.stringify(view)).not.toContain(token);
    view.seats.forEach((seat) => expect(seat).not.toHaveProperty("ownerToken"));
  });

  it("gives a guest no profile id", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    const token = crypto.randomUUID();
    const guest = testProfile("Guest", { isRegistered: false });
    const seated = claimSeat(game, token, guest).state;

    const seat = toSnapshot(seated, token).seats.find((row) => row.name === "Guest")!;
    expect(seat.profileId).toBeNull();
  });

  it("leaves bots and open seats with no profile id", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    toSnapshot(game, crypto.randomUUID()).seats
      .filter((seat) => !seat.isHuman)
      .forEach((seat) => expect(seat.profileId).toBeNull());
  });

  it("drops the profile id when the seat returns to a bot", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    const token = crypto.randomUUID();
    const seated = claimSeat(game, token, testProfile("Leaver")).state;
    const seatId = seated.seats.find((seat) => seat.ownerToken === token)!.id;

    const left = vacateSeat(seated, token).state;
    const released = left.seats.find((seat) => seat.id === seatId)!;
    expect(released.isHuman).toBe(false);
    expect(released.profileId).toBeNull();
  });

  it("does not let a new occupant inherit the previous player's profile id", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    const firstToken = crypto.randomUUID();
    const first = testProfile("First");
    const seated = claimSeat(game, firstToken, first).state;
    const seatId = seated.seats.find((seat) => seat.ownerToken === firstToken)!.id;

    const left = vacateSeat(seated, firstToken).state;
    const second = testProfile("Second");
    const reseated = claimSeat(left, crypto.randomUUID(), second).state;

    const seat = reseated.seats.find((row) => row.id === seatId)!;
    expect(seat.profileId).not.toBe(first.id);
  });

  it("turns a legacy seat's missing profile id into a deliberate null", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    const seated = claimSeat(game, crypto.randomUUID(), testProfile("Human")).state;

    const legacy = structuredClone(seated) as GameState;
    legacy.seats.forEach((seat) => {
      delete (seat as Partial<GameState["seats"][number]>).profileId;
    });

    normalizeGameState(legacy).seats.forEach((seat) => {
      expect(seat.profileId).toBeNull();
    });
  });

  it("keeps a seated human's profile id across a normalize", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    const profile = testProfile("Human");
    const seated = claimSeat(game, crypto.randomUUID(), profile).state;

    // The other half of the backfill: it must not flatten live ids on the way
    // through, which is the failure botIdentity actually shipped with once.
    const normalized = normalizeGameState(structuredClone(seated) as GameState);
    const seat = normalized.seats.find((row) => row.name === "Human")!;
    expect(seat.profileId).toBe(profile.id);
  });

  it("strips a profile id from a seat that is not human", () => {
    const game = createGame(crypto.randomUUID(), "Host");
    const tampered = structuredClone(game) as GameState;
    const bot = tampered.seats.find((seat) => !seat.isHuman)!;
    bot.profileId = crypto.randomUUID();

    const normalized = normalizeGameState(tampered);
    expect(normalized.seats.find((seat) => seat.id === bot.id)!.profileId).toBeNull();
  });
});

describe("tournament mode", () => {
  function createTournamentTable() {
    const entrants = Array.from({ length: SEAT_COUNT }, (_, index) => ({
      token: crypto.randomUUID(),
      profile: testProfile(`Player ${index + 1}`),
    }));
    const game = createTournamentGame(entrants, "1k");
    return { game, entrants };
  }

  it("seats exactly SEAT_COUNT humans, all at the tier's own starting stack, no bots", () => {
    const { game } = createTournamentTable();
    expect(game.seats).toHaveLength(SEAT_COUNT);
    for (const seat of game.seats) {
      expect(seat.isHuman).toBe(true);
      expect(seat.stack + seat.committed).toBe(TIER_CONFIG["1k"].minBuyIn);
      expect(seat.profileId).not.toBeNull();
    }
    expect(game.tournament?.startingStack).toBe(TIER_CONFIG["1k"].minBuyIn);
  });

  it("refuses to build a table with the wrong number of entrants", () => {
    expect(() => createTournamentGame([], "1k")).toThrow();
  });

  it("recomputes blinds from the schedule, not the tier's static blinds, as hands roll forward", () => {
    let state = createTournamentTable().game;
    for (let i = 0; i < 5; i += 1) {
      state.status = "complete";
      state.nextHandAt = new Date(0).toISOString();
      state = dealNextHandIfDue(state, 1).state;
    }
    expect(state.handNumber).toBe(6);
    expect(state.smallBlind).toBe(TIER_CONFIG["1k"].smallBlind * 2);
    expect(state.bigBlind).toBe(TIER_CONFIG["1k"].bigBlind * 2);
    expect(state.tournament?.blindLevel).toBe(1);
  });

  it("leaves a cash table's blinds untouched -- the branch only fires when tournament is set", () => {
    const token = crypto.randomUUID();
    let state = createGame(token, "Host", undefined, { tier: "1k", buyIn: 1000 });
    state.status = "complete";
    state.nextHandAt = new Date(0).toISOString();
    state = dealNextHandIfDue(state, 1).state;
    expect(state.smallBlind).toBe(TIER_CONFIG["1k"].smallBlind);
    expect(state.bigBlind).toBe(TIER_CONFIG["1k"].bigBlind);
  });

  it("never bot-refills a busted seat, and logs elimination rather than a rebuy prompt", () => {
    const { game } = createTournamentTable();
    game.seats[0].stack = 0;
    game.seats[0].status = "all-in";
    game.status = "complete";
    game.nextHandAt = new Date(0).toISOString();
    const { state } = dealNextHandIfDue(game, 1);
    expect(state.seats[0].isHuman).toBe(true);
    expect(state.seats[0].stack).toBe(0);
    expect(state.log.some((entry) => entry.text.includes("is eliminated"))).toBe(true);
    expect(state.log.some((entry) => entry.text.includes("sits out until they rebuy"))).toBe(false);
  });

  it("rejects a rebuy outright, even with a fully funded seat", () => {
    const { game, entrants } = createTournamentTable();
    expect(() =>
      applyPlayerAction(game, { type: "rebuy", amount: 1000 }, entrants[0].token),
    ).toThrow(/no rebuy/);
  });

  it("leaving mid-hand forfeits immediately on your own turn, with no bot handoff", () => {
    const { game } = createTournamentTable();
    const leavingIndex = game.currentPlayer!;
    const leavingToken = game.seats[leavingIndex].ownerToken!;

    const after = applyPlayerAction(game, { type: "leave-seat" }, leavingToken);
    expect(after.seats[leavingIndex].stack).toBe(0);
    expect(after.seats[leavingIndex].status).toBe("out");
    expect(after.seats[leavingIndex].ownerToken).toBe(leavingToken);
    expect(after.seats[leavingIndex].isHuman).toBe(true);
    expect(after.tournament?.winnerProfileId).toBeNull();
  });

  it("leaving mid-hand off turn fast-tracks the forfeit instead of disturbing the live hand", () => {
    const { game } = createTournamentTable();
    const stayingIndex = game.currentPlayer!;
    const leavingIndex = game.seats.findIndex((seat, index) => index !== stayingIndex && seat.stack > 0);
    const leavingToken = game.seats[leavingIndex].ownerToken!;

    const after = applyPlayerAction(game, { type: "leave-seat" }, leavingToken);
    expect(after.status).toBe("playing");
    expect(after.currentPlayer).toBe(stayingIndex);
    expect(after.seats[leavingIndex].status).not.toBe("out");
    expect(after.seats[leavingIndex].missedTurns).toBe(MAX_MISSED_TURNS - 1);
  });

  it("forfeits with zero Gold movement once a hand has already ended", () => {
    const { game, entrants } = createTournamentTable();
    game.status = "complete";
    const left = applyPlayerAction(game, { type: "leave-seat" }, entrants[0].token);
    expect(left.seats[0].stack).toBe(0);
    expect(left.seats[0].status).toBe("out");
    expect(left.seats[0].ownerToken).toBe(entrants[0].token);
    expect(left.seats[0].isHuman).toBe(true);
  });

  it("declares a winner and stops scheduling hands the moment one seat is left standing", () => {
    const { game } = createTournamentTable();
    game.seats.forEach((seat, index) => {
      seat.stack = index === 0 ? 6000 : 0;
      seat.status = index === 0 ? "active" : "out";
    });
    game.status = "complete";
    game.nextHandAt = new Date(0).toISOString();
    const { state, dealt } = dealNextHandIfDue(game, 1);
    expect(dealt).toBe(true);
    expect(state.tournament?.winnerProfileId).toBe(game.seats[0].profileId);
    expect(state.tournament?.finishedAtHand).toBe(state.handNumber);
    expect(state.nextHandAt).toBeNull();
    expect(state.status).toBe("complete");
  });

  it("pays every chip of a tournament pot", () => {
    const { game, tokens } = createHumanTable();
    game.tournament = {
      format: "sit_and_go",
      entryFee: 1000,
      startingStack: 1000,
      blindLevel: 0,
      finishedAtHand: null,
      winnerProfileId: null,
    };
    game.status = "playing";
    game.street = "river";
    game.buttonPosition = 5;
    game.community = cards("2c 3d 7h 8s 9c");
    game.currentPlayer = 0;
    game.currentBet = 0;
    game.seats.forEach((seat) => {
      seat.acted = true;
      seat.streetBet = 0;
      seat.committed = 0;
      seat.stack = 1000;
      seat.status = "folded";
    });
    Object.assign(game.seats[0], {
      status: "active",
      stack: 500,
      committed: 5000,
      acted: false,
      holeCards: cards("As Ad"),
    });
    Object.assign(game.seats[1], {
      status: "all-in",
      stack: 0,
      committed: 5000,
      holeCards: cards("Ks Kd"),
    });
    const complete = applyPlayerAction(game, { type: "check" }, tokens[0]);
    expect(complete.winners[0].amount).toBe(10000);
  });

  it("forfeits an AFK tournament seat outright once missed turns cross the threshold -- no bot fill to hand it to", () => {
    const { game } = createTournamentTable();
    const seatIndex = game.currentPlayer!;
    game.seats[seatIndex].missedTurns = MAX_MISSED_TURNS - 1;
    game.turnStartedAt = new Date(Date.now() - 60_000).toISOString();
    game.turnDeadlineAt = new Date(Date.now() - 1000).toISOString();

    const { state } = advanceTimedTurn(game, Date.now());
    expect(state.seats[seatIndex].missedTurns).toBe(MAX_MISSED_TURNS);
    expect(state.seats[seatIndex].status).toBe("out");
    expect(state.seats[seatIndex].stack).toBe(0);
    expect(state.seats[seatIndex].isHuman).toBe(true);
    const lastLog = state.log[0]?.text ?? "";
    expect(lastLog).toMatch(/forfeits their seat/);
  });
});

describe("toSnapshot", () => {
  it("never tells a client how a bot plays or that it is bluffing", () => {
    const state = createGame("host", "Host");
    state.seats.forEach((seat) => {
      seat.bluffStreak = 1;
    });
    for (const seat of toSnapshot(state, "host").seats) {
      expect(seat).not.toHaveProperty("bluffStreak");
      expect(seat).not.toHaveProperty("personality");
    }
  });
});
