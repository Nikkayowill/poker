import { describe, expect, it } from "vitest";
import { dailyBest, dailyFishingSchema, dailyTarget, mergeDaily, recordDaily, utcFishingDay, type DailyFishing } from "./daily-fishing";
import { FISH, fishAbout, rollFishLength } from "./fishing";

const first: DailyFishing = { day: 0, species: "bluegill", bestMm: 227 };
const longer: DailyFishing = { ...first, bestMm: 228 };
const tomorrow: DailyFishing = { day: 1, species: "herring", bestMm: 180 };

describe("daily fishing target", () => {
  it("turns over at midnight UTC", () => {
    expect(utcFishingDay(-1)).toBe(-1);
    expect(utcFishingDay(0)).toBe(0);
    const midnight = Date.UTC(2027, 0, 1);
    const day = utcFishingDay(midnight);
    expect(utcFishingDay(midnight - 1)).toBe(day - 1);
    expect(utcFishingDay(midnight + 86_399_999)).toBe(day);
    expect(utcFishingDay(Date.parse("2026-12-31T20:00:00-04:00"))).toBe(day);
  });

  it.each([
    [0, "bluegill", "lake"],
    [1, "herring", "harbour"],
    [2, "perch", "lake"],
    [3, "mackerel", "harbour"],
  ] as const)("day %i targets %s by day or night in the %s", (day, species, water) => {
    expect(dailyTarget(day)).toBe(species);
    expect(dailyTarget(day + 4)).toBe(species);
    expect(FISH[species].when).toBe("any");
    expect(FISH[species].weight).toBeGreaterThan(0);
    for (const night of [false, true]) expect(fishAbout("common", water, night)).toContain(species);

    const min = rollFishLength(species, () => 0);
    const max = rollFishLength(species, () => 1 - Number.EPSILON);
    for (const length of [min, max]) {
      const record = { day, species, bestMm: length };
      expect(dailyFishingSchema.parse(record)).toEqual(record);
      expect(recordDaily(undefined, day, { species, length })).toEqual(record);
    }
    for (const length of [min - 1, max + 1, min + 0.5, NaN, Infinity, -Infinity]) {
      const invalid = { day, species, bestMm: length };
      expect(dailyFishingSchema.safeParse(invalid).success).toBe(false);
      expect(recordDaily(undefined, day, { species, length })).toBeUndefined();
      expect(dailyBest(invalid, day)).toBe(0);
    }
  });

  it("rejects invalid dates, species and plausible lengths for the wrong target", () => {
    for (const day of [-4, 0.5, NaN, Infinity, 100_000_004]) {
      expect(dailyFishingSchema.safeParse({ ...first, day }).success).toBe(false);
      expect(recordDaily(first, day, { species: "bluegill", length: 280 })).toEqual(first);
    }
    for (const species of ["perch", "unknown", null]) {
      expect(dailyFishingSchema.safeParse({ ...first, species }).success).toBe(false);
    }
    expect(dailyBest({ ...first, species: "perch" }, 0)).toBe(0);
    expect(dailyFishingSchema.safeParse({ ...first, bestMm: "227" }).success).toBe(false);
  });

  it("ignores other species and keeps the longest catch to the millimetre on repeat deliveries", () => {
    const other = { species: "perch", length: 310 } as const;
    expect(recordDaily(undefined, 0, other)).toBeUndefined();
    expect(recordDaily(first, 0, other)).toBe(first);
    for (const length of [227, 226]) {
      expect(recordDaily(first, 0, { species: "bluegill", length })).toBe(first);
    }
    const updated = recordDaily(first, 0, { species: "bluegill", length: 228 });
    expect(updated).toEqual(longer);
    expect(dailyBest(updated, 0)).toBe(228);
  });

  it("starts fresh at rollover, even when the same target recurs, and ignores late landings", () => {
    expect(dailyBest(undefined, 0)).toBe(0);
    expect(dailyBest(first, 1)).toBe(0);
    expect(dailyBest(first, 4)).toBe(0);
    expect(recordDaily(first, 1, { species: "herring", length: 180 })).toEqual(tomorrow);
    expect(recordDaily(tomorrow, 0, { species: "bluegill", length: 300 })).toEqual(tomorrow);
    expect(recordDaily(first, 4, { species: "bluegill", length: 120 })).toEqual({ ...first, day: 4, bestMm: 120 });
  });

  it("merges in either order by newest day, then longest valid catch", () => {
    expect(mergeDaily(undefined, undefined)).toBeUndefined();
    for (const [a, b, expected] of [
      [first, undefined, first],
      [first, first, first],
      [first, longer, longer],
      [longer, tomorrow, tomorrow],
      [first, { ...tomorrow, bestMm: 999 }, first],
    ] as const) {
      expect(mergeDaily(a, b)).toEqual(expected);
      expect(mergeDaily(b, a)).toEqual(expected);
    }
  });
});
