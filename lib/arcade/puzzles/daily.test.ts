import { describe, expect, it } from "vitest";
import {
  PUZZLE_EPOCH_DAY,
  dailyIndex,
  msUntilNextPuzzle,
  previousDay,
  puzzleDay,
  puzzleNumber,
} from "./daily";

describe("puzzleDay", () => {
  it("is the UTC calendar day, not the host's", () => {
    expect(puzzleDay(new Date("2026-08-05T23:30:00Z"))).toBe("2026-08-05");
    expect(puzzleDay(new Date("2026-08-06T00:30:00Z"))).toBe("2026-08-06");
    expect(puzzleDay(new Date("2026-08-06T10:00:00+13:00"))).toBe("2026-08-05");
  });
});

describe("puzzleNumber", () => {
  it("starts at one on the epoch and advances a day at a time", () => {
    expect(puzzleNumber(PUZZLE_EPOCH_DAY)).toBe(1);
    expect(puzzleNumber("2026-01-02")).toBe(2);
    expect(puzzleNumber("2026-02-01")).toBe(32);
  });

  it("counts across a DST boundary without drifting", () => {
    const march = puzzleNumber("2026-03-31");
    const april = puzzleNumber("2026-04-01");
    expect(april - march).toBe(1);
  });
});

describe("msUntilNextPuzzle", () => {
  it("counts down to the next UTC midnight", () => {
    expect(msUntilNextPuzzle(new Date("2026-08-05T23:00:00Z"))).toBe(60 * 60 * 1000);
    expect(msUntilNextPuzzle(new Date("2026-08-05T00:00:00Z"))).toBe(86_400_000);
  });
});

describe("dailyIndex", () => {
  const POOL = 300;

  it("visits every entry before repeating any", () => {
    const seen = new Set<number>();
    for (let offset = 0; offset < POOL; offset += 1) {
      const day = new Date(Date.parse(`${PUZZLE_EPOCH_DAY}T00:00:00Z`) + offset * 86_400_000);
      seen.add(dailyIndex(puzzleDay(day), POOL, "word-stack"));
    }
    expect(seen.size).toBe(POOL);
  });

  it("separates the games, so one list's order says nothing about the other's", () => {
    const days = ["2026-01-01", "2026-02-14", "2026-08-05", "2026-12-31"];
    const wordStack = days.map((day) => dailyIndex(day, POOL, "word-stack"));
    const connections = days.map((day) => dailyIndex(day, POOL, "connections"));
    expect(wordStack).not.toEqual(connections);
  });

  it("is stable -- the same day always yields the same puzzle", () => {
    expect(dailyIndex("2026-08-05", POOL, "word-stack")).toBe(dailyIndex("2026-08-05", POOL, "word-stack"));
  });

  it("stays in range for a day before the epoch", () => {
    const index = dailyIndex("2025-12-30", POOL, "word-stack");
    expect(index).toBeGreaterThanOrEqual(0);
    expect(index).toBeLessThan(POOL);
  });
});

describe("previousDay", () => {
  it("steps back one UTC calendar day", () => {
    expect(previousDay("2026-08-06")).toBe("2026-08-05");
  });
});
