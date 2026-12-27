import { describe, expect, it } from "vitest";
import { liveStreak, previousUtcDay, streakAfterClaim, streakMultiplier, STREAK_CAP_DAYS, utcDayKey } from "./streak";

describe("day keys", () => {
  it("uses the UTC calendar day, not the local one", () => {
    expect(utcDayKey(new Date("2026-08-06T23:30:00.000Z"))).toBe("2026-08-06");
    expect(utcDayKey(new Date("2026-08-07T00:00:00.000Z"))).toBe("2026-08-07");
  });

  it("steps back across month and year boundaries", () => {
    expect(previousUtcDay("2026-08-06")).toBe("2026-08-05");
    expect(previousUtcDay("2026-08-01")).toBe("2026-07-31");
    expect(previousUtcDay("2026-01-01")).toBe("2025-12-31");
    expect(previousUtcDay("2028-03-01")).toBe("2028-02-29");
  });
});

describe("extending a streak", () => {
  it("starts at one for a player who has never claimed", () => {
    expect(streakAfterClaim(null, 0, "2026-08-06")).toBe(1);
  });

  it("extends when yesterday was claimed", () => {
    expect(streakAfterClaim("2026-08-05", 3, "2026-08-06")).toBe(4);
  });

  it("is unchanged by a second claim on the same day", () => {
    expect(streakAfterClaim("2026-08-06", 4, "2026-08-06")).toBe(4);
    expect(streakAfterClaim("2026-08-06", 1, "2026-08-06")).toBe(1);
  });

  it("resets after any gap, however short", () => {
    expect(streakAfterClaim("2026-08-04", 9, "2026-08-06")).toBe(1);
    expect(streakAfterClaim("2026-06-01", 40, "2026-08-06")).toBe(1);
  });
});

describe("the multiplier", () => {
  it("stops growing at the cap", () => {
    const capped = streakMultiplier(STREAK_CAP_DAYS);
    expect(streakMultiplier(STREAK_CAP_DAYS + 1)).toBe(capped);
    expect(streakMultiplier(9_999)).toBe(capped);
    expect(capped).toBeLessThanOrEqual(3);
  });

  it("treats a nonsense streak as day one rather than paying nothing", () => {
    expect(streakMultiplier(0)).toBe(1);
    expect(streakMultiplier(-4)).toBe(1);
  });
});

describe("reading a streak back", () => {
  it("still counts today's and yesterday's claims", () => {
    expect(liveStreak("2026-08-06", 5, "2026-08-06")).toBe(5);
    expect(liveStreak("2026-08-05", 5, "2026-08-06")).toBe(5);
  });

  it("reports a lapsed streak as over, whatever the stored number says", () => {
    expect(liveStreak("2026-08-03", 20, "2026-08-06")).toBe(0);
    expect(liveStreak(null, 20, "2026-08-06")).toBe(0);
  });
});
