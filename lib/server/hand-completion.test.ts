import { readFileSync } from "fs";
import { join } from "path";
import { randomUUID } from "crypto";
import { describe, expect, it, vi } from "vitest";
import { createGame } from "@/lib/game/engine";
import { listOwnedCosmetics } from "./cosmetics-store";
import { onHandCompleted, recordHandAfterResponse } from "./hand-completion";
import { ensureProfile } from "./profile-store";
import { getLifetimeStats } from "./stats-store";

function wonHand(token: string, amountWon: number) {
  const state = createGame(token);
  const seat = state.seats[0];
  seat.holeCards = [{ rank: "A", suit: "spades" }, { rank: "K", suit: "spades" }];
  seat.committed = 500;
  seat.vpip = true;
  state.winners = [{ seatId: seat.id, name: seat.name, amount: amountWon, hand: "Flush", bestFive: null }];
  state.id = randomUUID();
  state.handNumber = 1;
  return state;
}

describe("onHandCompleted", () => {
  it("records the hand and awards the unlock it earns in a single call", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    expect(await listOwnedCosmetics(profile.id)).not.toContain("character1");

    const gameId = randomUUID();
    for (let handNumber = 1; handNumber < 250; handNumber++) {
      const state = wonHand(token, 1000);
      state.id = gameId;
      state.handNumber = handNumber;
      await onHandCompleted(state);
    }
    expect(await listOwnedCosmetics(profile.id)).not.toContain("character1");

    const twoFiftieth = wonHand(token, 1000);
    twoFiftieth.id = gameId;
    twoFiftieth.handNumber = 250;
    await onHandCompleted(twoFiftieth);

    expect(await listOwnedCosmetics(profile.id)).toContain("character1");
    const stats = await getLifetimeStats(profile.id);
    expect(stats?.handsWon).toBe(250);
  }, 20_000);

  it("records the finished hand even when the next one is dealt into the same state first", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    const state = wonHand(token, 1000);

    recordHandAfterResponse(state);
    state.winners = [];
    state.seats[0].holeCards = [];

    await vi.waitFor(async () => expect((await getLifetimeStats(profile.id))?.handsWon).toBe(1));
  });

  it("is safe to run twice for the same hand", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    const gameId = randomUUID();

    for (let handNumber = 1; handNumber < 250; handNumber++) {
      const state = wonHand(token, 1000);
      state.id = gameId;
      state.handNumber = handNumber;
      await onHandCompleted(state);
    }

    const state = wonHand(token, 1000);
    state.id = gameId;
    state.handNumber = 250;
    await onHandCompleted(state);
    await onHandCompleted(state);

    const stats = await getLifetimeStats(profile.id);
    expect(stats?.handsPlayed).toBe(250);
    const owned = await listOwnedCosmetics(profile.id);
    expect(owned.filter((id) => id === "character1")).toHaveLength(1);
  }, 20_000);

  it("keeps the stats it already wrote when the unlock check fails, and still reports the failure", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);

    vi.resetModules();
    vi.doMock("./avatar-unlocks", () => ({
      checkAvatarUnlocks: () => Promise.reject(new Error("unlock lookup failed")),
    }));
    try {
      const { onHandCompleted: withFailingUnlocks } = await import("./hand-completion");
      await expect(withFailingUnlocks(wonHand(token, 60_000))).rejects.toThrow("unlock lookup failed");
    } finally {
      vi.doUnmock("./avatar-unlocks");
      vi.resetModules();
    }

    const stats = await getLifetimeStats(profile.id);
    expect(stats?.handsPlayed).toBe(1);
  });

  it("keeps the stats it already wrote when the achievement check fails, and still reports the failure", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);

    vi.resetModules();
    vi.doMock("./achievement-store", () => ({
      checkAchievements: () => Promise.reject(new Error("achievement lookup failed")),
    }));
    try {
      const { onHandCompleted: withFailingAchievements } = await import("./hand-completion");
      await expect(withFailingAchievements(wonHand(token, 60_000))).rejects.toThrow("achievement lookup failed");
    } finally {
      vi.doUnmock("./achievement-store");
      vi.resetModules();
    }

    const stats = await getLifetimeStats(profile.id);
    expect(stats?.handsPlayed).toBe(1);
  });
});

describe("both hand-completion paths route through the hook", () => {
  const callSites = [
    join("app", "api", "games", "[id]", "actions", "route.ts"),
    join("lib", "server", "game-store.ts"),
  ];

  for (const relativePath of callSites) {
    it(`${relativePath} calls recordHandAfterResponse and not the stores directly`, () => {
      const source = readFileSync(join(process.cwd(), relativePath), "utf8");
      expect(source).toMatch(/recordHandAfterResponse\(/);
      expect(source).not.toMatch(/recordHandStats\(/);
      expect(source).not.toMatch(/checkAvatarUnlocks\(/);
      expect(source).not.toMatch(/checkAchievements\(/);
    });
  }
});
