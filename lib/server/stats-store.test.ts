import { randomUUID } from "crypto";
import { describe, expect, it } from "vitest";
import { createGame } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import {
  getLifetimeStats,
  recordHandStats,
} from "./stats-store";

function finishedHand(overrides: Partial<{
  winnerIndex: number;
  amount: number;
  vpipIndexes: number[];
}> = {}): GameState {
  const token = randomUUID();
  const game = createGame(token, "Hero");
  game.seats.forEach((seat, index) => {
    seat.isHuman = index < 2;
    seat.ownerToken = seat.isHuman ? (index === 0 ? token : randomUUID()) : null;
    seat.holeCards = [{ rank: "A", suit: "spades" }, { rank: "K", suit: "spades" }];
    seat.committed = 100;
    seat.vpip = overrides.vpipIndexes?.includes(index) ?? false;
  });
  const winnerIndex = overrides.winnerIndex ?? 0;
  const amount = overrides.amount ?? 250;
  game.winners = [{ seatId: game.seats[winnerIndex].id, name: game.seats[winnerIndex].name, amount, hand: "Flush", bestFive: null }];
  game.status = "complete";
  game.street = "showdown";
  game.currentPlayer = null;
  return game;
}

describe("recording a hand (memory mode)", () => {
  it("credits the winner and debits everyone else who was dealt in", async () => {
    const game = finishedHand({ winnerIndex: 0, amount: 250 });
    await recordHandStats(game);

    const winnerToken = game.seats[0].ownerToken!;
    const loserToken = game.seats[1].ownerToken!;
    const { ensureProfile } = await import("./profile-store");
    const winner = await ensureProfile(winnerToken);
    const loser = await ensureProfile(loserToken);

    const winnerStanding = await getLifetimeStats(winner.id);
    const loserStanding = await getLifetimeStats(loser.id);

    expect(winnerStanding?.handsPlayed).toBe(1);
    expect(winnerStanding?.handsWon).toBe(1);
    expect(winnerStanding?.netProfit).toBe(150);
    expect(winnerStanding?.biggestPotWon).toBe(250);

    expect(loserStanding?.handsPlayed).toBe(1);
    expect(loserStanding?.handsWon).toBe(0);
    expect(loserStanding?.netProfit).toBe(-100);
  });

  it("does not record a seat that was not dealt into the hand", async () => {
    const game = finishedHand();
    game.seats[1].holeCards = [];
    await recordHandStats(game);

    const { ensureProfile } = await import("./profile-store");
    const profile = await ensureProfile(game.seats[1].ownerToken!);
    const stats = await getLifetimeStats(profile.id);
    expect(stats).toBeNull();
  });

  it("is idempotent: recording the same hand twice counts it once", async () => {
    const game = finishedHand({ winnerIndex: 0, amount: 250 });
    await recordHandStats(game);
    await recordHandStats(game);

    const { ensureProfile } = await import("./profile-store");
    const winner = await ensureProfile(game.seats[0].ownerToken!);
    const stats = await getLifetimeStats(winner.id);
    // This is the exact scenario the turn-flow fixes in this release make
    // possible: the same completed-hand transition reaching the recorder
    // twice, from a retried request or two racing callers.
    expect(stats?.handsPlayed).toBe(1);
  });

  it("carries VPIP through to the aggregate", async () => {
    const game = finishedHand({ vpipIndexes: [0] });
    await recordHandStats(game);
    const { ensureProfile } = await import("./profile-store");
    const winner = await ensureProfile(game.seats[0].ownerToken!);
    const loser = await ensureProfile(game.seats[1].ownerToken!);
    expect((await getLifetimeStats(winner.id))?.vpipHands).toBe(1);
    expect((await getLifetimeStats(loser.id))?.vpipHands).toBe(0);
  });
});

describe("lifetime stats", () => {
  it("keeps a lifetime leader on top even after a loss shrinks their net profit", async () => {
    const winGame = finishedHand({ winnerIndex: 0, amount: 100_000 });
    await recordHandStats(winGame);
    const heroToken = winGame.seats[0].ownerToken!;

    const lossGame = finishedHand({ winnerIndex: 1, amount: 99_950 });
    lossGame.seats[0].ownerToken = heroToken;
    await recordHandStats(lossGame);

    const { ensureProfile } = await import("./profile-store");
    const hero = await ensureProfile(heroToken);
    const rival = await ensureProfile(lossGame.seats[1].ownerToken!);
    const heroStanding = await getLifetimeStats(hero.id);
    const rivalStanding = await getLifetimeStats(rival.id);
    expect(heroStanding?.totalChipsWon).toBe(100_000);
    expect(heroStanding?.netProfit).toBe(99_800);
    expect(rivalStanding?.totalChipsWon).toBe(99_950);
    expect(rivalStanding?.netProfit).toBe(99_850);
  });
});
