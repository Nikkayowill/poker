import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { ensureProfile } from "./profile-store";
import { __resetMissionMemory, applyMissionEvent, getMissionsView } from "./mission-store";

async function newPlayer(name: string) {
  const token = randomUUID();
  const profile = await ensureProfile(token, name);
  return { token, profileId: profile.id, startingGold: profile.goldBalance };
}

const at = (iso: string) => new Date(iso);

beforeEach(() => {
  __resetMissionMemory();
});

describe("applying a mission event", () => {
  it("increments only the missions that share the event's metrics", async () => {
    const { profileId } = await newPlayer("Grinder");
    const now = at("2026-08-13T12:00:00.000Z");

    await applyMissionEvent(profileId, { kind: "poker_hand_played", multiplayer: false }, now);
    const view = await getMissionsView(profileId, now);
    const daily = (code: string) => view.daily.find((m) => m.code === code)!;
    const weekly = (code: string) => view.weekly.find((m) => m.code === code)!;

    expect(daily("daily_play_hands").progress).toBe(1);
    expect(daily("daily_win_duels").progress).toBe(0);
    expect(daily("daily_multiplayer").progress).toBe(0);
    expect(weekly("weekly_cross_category").progress).toBe(1);
    expect(weekly("weekly_active_days").progress).toBe(1);
    expect(weekly("weekly_win_duels").progress).toBe(0);
  });

  it("clamps progress at the target and never overshoots", async () => {
    const { profileId } = await newPlayer("Overachiever");
    const now = at("2026-08-13T12:00:00.000Z");

    for (let round = 0; round < 10; round += 1) {
      await applyMissionEvent(profileId, { kind: "duel_won" }, now);
    }

    const mission = (await getMissionsView(profileId, now)).daily.find((m) => m.code === "daily_win_duels")!;
    expect(mission.progress).toBe(mission.target);
    expect(mission.completed).toBe(true);
  });

  it("still feeds the weekly cross-category and active-day metrics after daily_brain_game's retirement", async () => {
    const { profileId } = await newPlayer("PuzzleFan");
    const now = at("2026-08-13T12:00:00.000Z");

    await applyMissionEvent(profileId, { kind: "puzzle_completed" }, now);
    const view = await getMissionsView(profileId, now);

    expect(view.weekly.find((m) => m.code === "weekly_cross_category")!.progress).toBe(1);
    expect(view.weekly.find((m) => m.code === "weekly_active_days")!.progress).toBe(1);
    expect(view.daily.find((m) => m.code === "daily_brain_game")).toBeUndefined();
  });

  it("completes the rank-points mission once 100 points are earned, across wagers", async () => {
    const { profileId } = await newPlayer("Climber");
    const now = at("2026-08-10T09:00:00.000Z");

    await applyMissionEvent(profileId, { kind: "rank_points_gained", points: 60 }, now);
    let mission = (await getMissionsView(profileId, now)).weekly.find((m) => m.code === "weekly_level_up")!;
    expect(mission).toMatchObject({ progress: 60, completed: false });

    await applyMissionEvent(profileId, { kind: "rank_points_gained", points: 60 }, now);
    mission = (await getMissionsView(profileId, now)).weekly.find((m) => m.code === "weekly_level_up")!;
    expect(mission.completed).toBe(true);
  });
});

describe("the active_day dedupe", () => {
  it("counts at most one active day per UTC day, but a new day counts again", async () => {
    const { profileId } = await newPlayer("Regular");
    const day1Morning = at("2026-08-10T09:00:00.000Z");
    const day1Evening = at("2026-08-10T18:00:00.000Z");
    const day2 = at("2026-08-11T09:00:00.000Z");

    await applyMissionEvent(profileId, { kind: "poker_hand_played", multiplayer: false }, day1Morning);
    await applyMissionEvent(profileId, { kind: "puzzle_completed" }, day1Evening);
    await applyMissionEvent(profileId, { kind: "duel_won" }, day2);

    const mission = (await getMissionsView(profileId, day2)).weekly.find((m) => m.code === "weekly_active_days")!;
    expect(mission.progress).toBe(2);
  });
});

describe("period boundaries", () => {
  it("starts a fresh row for a new week rather than carrying prior progress", async () => {
    const { profileId } = await newPlayer("WeekCrosser");
    const lastWeek = at("2026-08-10T09:00:00.000Z");
    const nextWeek = at("2026-08-17T09:00:00.000Z");

    await applyMissionEvent(profileId, { kind: "duel_won" }, lastWeek);
    await applyMissionEvent(profileId, { kind: "duel_won" }, lastWeek);

    const before = (await getMissionsView(profileId, lastWeek)).weekly.find((m) => m.code === "weekly_win_duels")!;
    expect(before.progress).toBe(2);

    const after = (await getMissionsView(profileId, nextWeek)).weekly.find((m) => m.code === "weekly_win_duels")!;
    expect(after.progress).toBe(0);
  });

  it("keeps a daily mission's progress isolated to its own UTC day", async () => {
    const { profileId } = await newPlayer("DayCrosser");
    const day1 = at("2026-08-10T09:00:00.000Z");
    const day2 = at("2026-08-11T09:00:00.000Z");

    await applyMissionEvent(profileId, { kind: "duel_won" }, day1);
    const mission = (await getMissionsView(profileId, day2)).daily.find((m) => m.code === "daily_win_duels")!;
    expect(mission.progress).toBe(0);
  });
});

describe("reward idempotency", () => {
  it("credits the reward exactly once, even as the metric keeps rising past the target", async () => {
    const { token, profileId, startingGold } = await newPlayer("Duelist");
    const now = at("2026-08-13T12:00:00.000Z");

    for (let round = 0; round < 4; round += 1) {
      await applyMissionEvent(profileId, { kind: "duel_won" }, now);
    }

    const profile = await ensureProfile(token);
    expect(profile.goldBalance).toBe(startingGold + 450);
  });

  it("does not re-credit a mission that already completed on an earlier call", async () => {
    const { token, profileId, startingGold } = await newPlayer("Retryer");
    const now = at("2026-08-13T12:00:00.000Z");

    await applyMissionEvent(profileId, { kind: "poker_hand_played", multiplayer: true }, now);
    const afterFirst = await ensureProfile(token);
    expect(afterFirst.goldBalance).toBe(startingGold + 450);

    await applyMissionEvent(profileId, { kind: "poker_hand_played", multiplayer: true }, now);
    const afterSecond = await ensureProfile(token);
    expect(afterSecond.goldBalance).toBe(afterFirst.goldBalance);
  });
});
