import { beforeEach, describe, expect, it, vi } from "vitest";

const { replies, calls, createNotification } = vi.hoisted(() => ({
  replies: new Map<string, Array<{ data: unknown; error: { message: string } | null }>>(),
  calls: [] as string[],
  createNotification: vi.fn(async () => {}),
}));

/** Every query resolves to the next scripted reply for its table or RPC, and repeats the last one. */
function answer(name: string) {
  calls.push(name);
  const queue = replies.get(name) ?? [{ data: [], error: null }];
  const reply = queue.length > 1 ? queue.shift()! : queue[0];
  const query: Record<string, unknown> = { then: (done: (value: unknown) => unknown) => Promise.resolve(reply).then(done) };
  for (const step of ["select", "eq", "in", "order", "single", "maybeSingle"]) query[step] = () => query;
  return query;
}

vi.mock("./supabase-admin", () => ({ adminClient: () => ({ rpc: answer, from: answer }) }));
vi.mock("./notifications-store", () => ({ createNotification }));

import { checkAchievements } from "./achievement-store";
import { applyMissionEvent } from "./mission-store";

const dropped = { data: null, error: { message: "connection dropped" } };

beforeEach(() => {
  replies.clear();
  calls.length = 0;
  createNotification.mockClear();
});

describe("a finished mission", () => {
  it("retries its reward, because the mission never completes a second time", async () => {
    replies.set("mission_definitions", [{ data: [{
      code: "daily_play_hands", cadence: "daily", metric: "poker_hands_played", target: 1, reward_gold: 450,
      dedupe_daily: false, title: "Play", description: "", sort_order: 1, starts_at: null, ends_at: null,
    }], error: null }]);
    replies.set("apply_mission_progress", [{ data: { newly_completed: true }, error: null }]);
    replies.set("grant_mission_reward", [dropped, { data: [], error: null }]);

    await applyMissionEvent("player", { kind: "poker_hand_played", multiplayer: false });

    expect(calls.filter((name) => name === "grant_mission_reward")).toHaveLength(2);
    expect(createNotification).toHaveBeenCalledOnce();
  });
});

describe("an achievement two events reach at once", () => {
  it("is announced only by the one that paid it", async () => {
    replies.set("achievement_definitions", [{ data: [{
      code: "first_duel", category: "duels", tier: 1, metric: "duels_won", source_kind: "counter", threshold: 1,
      reward_gold: 100, reward_cosmetic_id: null, title: "First", description: "", sort_order: 1,
    }], error: null }]);
    replies.set("player_lifetime_counters", [{ data: [{ metric: "duels_won", count: 1 }], error: null }]);
    replies.set("grant_achievement_reward", [
      { data: { granted: true }, error: null },
      { data: { granted: false }, error: null },
    ]);

    await Promise.all([checkAchievements(["player"]), checkAchievements(["player"])]);

    expect(calls.filter((name) => name === "grant_achievement_reward")).toHaveLength(2);
    expect(createNotification).toHaveBeenCalledOnce();
  });
});
