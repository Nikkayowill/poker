import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { createGame } from "@/lib/game/engine";
import {
  __resetAchievementMemory,
  applyAchievementEvent,
  checkAchievements,
  getAchievementsView,
} from "./achievement-store";
import { awardCosmetic, listOwnedCosmetics } from "./cosmetics-store";
import { ensureProfile } from "./profile-store";
import { recordSoloResult } from "./solo-earnings-store";
import { recordHandStats } from "./stats-store";

function wonHand(token: string, amountWon: number, gameId: string, handNumber: number) {
  const state = createGame(token);
  const seat = state.seats[0];
  seat.holeCards = [{ rank: "A", suit: "spades" }, { rank: "K", suit: "spades" }];
  seat.committed = 500;
  seat.vpip = true;
  state.winners = [{ seatId: seat.id, name: seat.name, amount: amountWon, hand: "Flush", bestFive: null }];
  state.id = gameId;
  state.handNumber = handNumber;
  return state;
}

async function newPlayer(name: string) {
  const token = randomUUID();
  const profile = await ensureProfile(token, name);
  return { token, profileId: profile.id, startingGold: profile.goldBalance };
}

function findAchievement(payload: Awaited<ReturnType<typeof getAchievementsView>>, code: string) {
  const achievement = payload.achievements.find((candidate) => candidate.code === code);
  if (!achievement) throw new Error(`No achievement seeded with code ${code}`);
  return achievement;
}

beforeEach(() => {
  __resetAchievementMemory();
});

describe("applyAchievementEvent", () => {
  it("increments only the counter its own metric feeds", async () => {
    const { profileId } = await newPlayer("Counter");
    await applyAchievementEvent(profileId, { kind: "duel_won" });

    const view = await getAchievementsView(profileId);
    expect(findAchievement(view, "duels_won_10").progress).toBe(1);
    expect(findAchievement(view, "puzzles_completed_10").progress).toBe(0);
  });

  it("credits the tier-1 reward exactly once, even as the counter keeps rising past it", async () => {
    const { token, profileId, startingGold } = await newPlayer("Duelist");

    for (let round = 0; round < 15; round += 1) {
      await applyAchievementEvent(profileId, { kind: "duel_won" });
    }

    const profile = await ensureProfile(token);
    expect(profile.goldBalance).toBe(startingGold + 500);
    expect(findAchievement(await getAchievementsView(profileId), "duels_won_10").unlocked).toBe(true);
  });
});

describe("checkAchievements against stat-sourced metrics", () => {
  it("unlocks every tier a single hand crosses at once", async () => {
    const { token, profileId } = await newPlayer("HighRoller");
    const gameId = randomUUID();

    const touched = await recordHandStats(wonHand(token, 50_000, gameId, 1));
    await checkAchievements(touched);

    const view = await getAchievementsView(profileId);
    expect(findAchievement(view, "biggest_pot_10k").unlocked).toBe(true);
    expect(findAchievement(view, "biggest_pot_50k").unlocked).toBe(true);
    expect(findAchievement(view, "biggest_pot_250k").unlocked).toBe(false);
  });

  it("awards a cosmetic when a tier's definition names one", async () => {
    const { profileId } = await newPlayer("Bookkeeper");
    await awardCosmetic(profileId, "back-riverwood");
    expect(await listOwnedCosmetics(profileId)).toContain("back-riverwood");
  });

  it("does not re-grant an already-unlocked tier on a later call", async () => {
    const { token, startingGold } = await newPlayer("Retryer");
    const gameId = randomUUID();

    const touched = await recordHandStats(wonHand(token, 50_000, gameId, 1));
    await checkAchievements(touched);
    const afterFirst = (await ensureProfile(token)).goldBalance;

    const secondTouched = await recordHandStats(wonHand(token, 20_000, gameId, 2));
    await checkAchievements(secondTouched);
    const afterSecond = (await ensureProfile(token)).goldBalance;

    expect(afterFirst).toBe(startingGold + 500 + 6000 + 500);
    expect(afterSecond).toBe(afterFirst);
  });

  it("grants each profile independently when several are checked in one call", async () => {
    const playerA = await newPlayer("ParallelA");
    const playerB = await newPlayer("ParallelB");

    const touchedA = await recordHandStats(wonHand(playerA.token, 50_000, randomUUID(), 1));
    const touchedB = await recordHandStats(wonHand(playerB.token, 5_000, randomUUID(), 1));

    await checkAchievements([...touchedA, ...touchedB]);

    const viewA = await getAchievementsView(playerA.profileId);
    const viewB = await getAchievementsView(playerB.profileId);
    expect(findAchievement(viewA, "biggest_pot_10k").unlocked).toBe(true);
    expect(findAchievement(viewA, "biggest_pot_50k").unlocked).toBe(true);
    expect(findAchievement(viewB, "biggest_pot_10k").unlocked).toBe(false);
    expect(findAchievement(viewB, "biggest_pot_50k").unlocked).toBe(false);

    const profileA = await ensureProfile(playerA.token);
    const profileB = await ensureProfile(playerB.token);
    expect(profileA.goldBalance).toBe(playerA.startingGold + 500 + 6000 + 500);
    expect(profileB.goldBalance).toBe(playerB.startingGold);
  });

  it("reports real progress toward a locked tier", async () => {
    const { token, profileId } = await newPlayer("Climbing");
    const gameId = randomUUID();

    const touched = await recordHandStats(wonHand(token, 5_000, gameId, 1));
    await checkAchievements(touched);

    const achievement = findAchievement(await getAchievementsView(profileId), "biggest_pot_10k");
    expect(achievement.unlocked).toBe(false);
    expect(achievement.progress).toBe(5_000);
    expect(achievement.threshold).toBe(10_000);
  });
});

describe("checkAchievements against the live-sourced rank metric", () => {
  it("unlocks a tier achievement the moment a solo result reaches it", async () => {
    const { profileId } = await newPlayer("Climber");

    for (let win = 0; win < 5; win += 1) {
      await recordSoloResult(profileId, null, {
        game: "sudoku",
        correlationId: `test:${profileId}:win-${win}`,
        wager: 1_000_000,
        payout: 1_600_000,
      });
    }

    const achievement = findAchievement(await getAchievementsView(profileId), "level_10");
    expect(achievement.unlocked).toBe(true);
    expect(achievement.unlockedAt).not.toBeNull();
  });

  it("leaves a tier achievement locked below its threshold", async () => {
    const { profileId } = await newPlayer("Newcomer");
    await recordSoloResult(profileId, null, {
      game: "sudoku",
      correlationId: `test:${profileId}:small-win`,
      wager: 1_000,
      payout: 1_500,
    });

    expect(findAchievement(await getAchievementsView(profileId), "level_10").unlocked).toBe(false);
  });
});
