import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { __resetHeadToHeadMemory } from "./head-to-head-store";
import {
  __leaderboardStatsForTest,
  __resetLeaderboardMemory,
  recordDuelResult,
  recordMultiWayResult,
} from "./leaderboard-store";
import { ensureProfile } from "./profile-store";

async function newPlayer(name: string) {
  const token = randomUUID();
  const profile = await ensureProfile(token, name);
  return { token, id: profile.id };
}

beforeEach(() => {
  __resetLeaderboardMemory();
  __resetHeadToHeadMemory();
});

describe("recordDuelResult", () => {
  it("credits a win to the winner and a loss to the loser, from either seat", async () => {
    const a = await newPlayer("A");
    const b = await newPlayer("B");

    await recordDuelResult("chess", [a.id, b.id], 0);

    expect(__leaderboardStatsForTest(a.id, "chess")).toMatchObject({ wins: 1, losses: 0, draws: 0 });
    expect(__leaderboardStatsForTest(b.id, "chess")).toMatchObject({ wins: 0, losses: 1, draws: 0 });
  });

  it("credits both players a draw, not a win or a loss", async () => {
    const a = await newPlayer("A");
    const b = await newPlayer("B");

    for (let i = 0; i < 3; i += 1) await recordDuelResult("chess", [a.id, b.id], null);

    const rowA = __leaderboardStatsForTest(a.id, "chess")!;
    expect(rowA).toEqual({ wins: 0, losses: 0, draws: 3, currentStreak: 0, bestStreak: 0 });
  });

  it("tracks a live streak that resets on a loss, and remembers the best one", async () => {
    const a = await newPlayer("A");
    const b = await newPlayer("B");

    await recordDuelResult("chess", [a.id, b.id], 0); // a wins
    await recordDuelResult("chess", [a.id, b.id], 0); // a wins again
    await recordDuelResult("chess", [b.id, a.id], 0); // b wins this one (a loses)

    const rowA = __leaderboardStatsForTest(a.id, "chess")!;
    expect(rowA.wins).toBe(2);
    expect(rowA.losses).toBe(1);
    expect(rowA.currentStreak).toBe(-1);
    expect(rowA.bestStreak).toBe(2);
  });
});

describe("recordMultiWayResult", () => {
  it("credits the winner a win and every other seat a loss", async () => {
    const players = await Promise.all(["P0", "P1", "P2", "P3"].map(newPlayer));
    const ids = players.map((p) => p.id);

    await recordMultiWayResult("cribbage", ids, ids[2]);
    await recordMultiWayResult("cribbage", ids, ids[2]);
    await recordMultiWayResult("cribbage", ids, ids[0]);

    const winner = __leaderboardStatsForTest(ids[2], "cribbage")!;
    const runnerUp = __leaderboardStatsForTest(ids[0], "cribbage")!;
    expect(winner).toEqual({ wins: 2, losses: 1, draws: 0, currentStreak: -1, bestStreak: 2 });
    expect(runnerUp.wins).toBe(1);
    expect(runnerUp.losses).toBe(2);
  });
});
