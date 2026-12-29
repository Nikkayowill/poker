import { randomUUID } from "crypto";
import { describe, expect, it } from "vitest";
import { creditDailyBonus } from "./daily-puzzle-bonus";
import { ensureProfile } from "./profile-store";

describe("creditDailyBonus", () => {
  it("pays once per game and day, however often it is asked", async () => {
    const token = randomUUID();
    const player = await ensureProfile(token);
    const balance = async () => (await ensureProfile(token)).goldBalance;

    await creditDailyBonus(player.id, "word-stack", "2026-01-05", 1);
    await creditDailyBonus(player.id, "word-stack", "2026-01-05", 1);
    expect(await balance()).toBe(player.goldBalance + 300);

    await creditDailyBonus(player.id, "connections", "2026-01-05", 1);
    await creditDailyBonus(player.id, "word-stack", "2026-01-06", 1);
    expect(await balance()).toBe(player.goldBalance + 900);
  });
});
