import { describe, expect, it } from "vitest";
import { STACKACRES_DAY_MS, STACKACRES_HOUR_MS, growDayAt } from "./clock";
import { STACKACRES_CROPS } from "./catalogue";
import { GREENHOUSE_GROWTH_MULTIPLIER } from "./greenhouse";
import { isActiveStock } from "./scope";
import {
  GLASS_GROWTH_LINE,
  cropDaysOf,
  cropProgress,
  daysGrownAt,
  effectiveGrowDays,
  isCropDry,
  isCropRipe,
  settleCrop,
  sownCrop,
  waterCrop,
} from "./crop-days";

const DAY = 50;

describe("growDayAt", () => {
  const base = 3_000 * STACKACRES_DAY_MS;
  it("turns over at 6 AM", () => {
    const sixAm = base + 6 * STACKACRES_HOUR_MS;
    expect(growDayAt(sixAm, 0)).toBe(growDayAt(sixAm - 1, 0) + 1);
    expect(growDayAt(sixAm + STACKACRES_DAY_MS - 1, 0)).toBe(growDayAt(sixAm, 0));
  });

  it("moves exactly one day for one sleep, from any bedtime hour", () => {
    for (const hour of [18, 21, 23.5, 2, 5.9]) {
      const now = base + hour * STACKACRES_HOUR_MS;
      const toSixAm = (((6 - hour) % 24) + 24) % 24;
      const offset = toSixAm * STACKACRES_HOUR_MS;
      expect(growDayAt(now, offset) - growDayAt(now, 0)).toBe(1);
    }
  });
});

describe("a watered crop", () => {
  it("gains a day at each turnover it was watered before, and ripens after its days", () => {
    let crop = sownCrop(2, DAY);
    crop = waterCrop(crop, DAY, false);
    expect(daysGrownAt(crop, DAY, false)).toBe(0);
    expect(daysGrownAt(crop, DAY + 1, false)).toBe(1);
    expect(isCropRipe(crop, DAY + 1, false)).toBe(false);

    crop = waterCrop(crop, DAY + 1, false);
    expect(isCropRipe(crop, DAY + 1, false)).toBe(false);
    expect(isCropRipe(crop, DAY + 2, false)).toBe(true);
    expect(cropProgress(crop, DAY + 2, false)).toBe(1);
  });

  it("is wet on the day it was watered and dry the morning after", () => {
    const crop = waterCrop(sownCrop(4, DAY), DAY, false);
    expect(isCropDry(crop, DAY, false)).toBe(false);
    expect(isCropDry(crop, DAY + 1, false)).toBe(true);
  });

  it("loses only the day it missed", () => {
    let crop = waterCrop(sownCrop(3, DAY), DAY, false);
    crop = waterCrop(crop, DAY + 2, false);
    expect(crop.daysGrown).toBe(1);
    expect(daysGrownAt(crop, DAY + 3, false)).toBe(2);
  });

  it("gets no credit for time away: one watered day, then it waits dry", () => {
    const crop = waterCrop(sownCrop(6, DAY), DAY, false);
    expect(daysGrownAt(crop, DAY + 30, false)).toBe(1);
    expect(isCropDry(crop, DAY + 30, false)).toBe(true);
  });

  it("is never dry once ripe, however long it stands", () => {
    const ripe = { growDays: 2, daysGrown: 2, settledDay: DAY, wateredDay: null };
    expect(isCropDry(ripe, DAY + 99, false)).toBe(false);
    expect(isCropRipe(ripe, DAY + 99, false)).toBe(true);
  });

  it("settles to today before it is watered, so watering twice in one day changes nothing", () => {
    const once = waterCrop(sownCrop(3, DAY), DAY, false);
    expect(waterCrop(once, DAY, false)).toEqual(once);
    expect(settleCrop(once, DAY + 1, false)).toEqual({ growDays: 3, daysGrown: 1, settledDay: DAY + 1, wateredDay: DAY });
  });
});

describe("a crop that waters itself", () => {
  it("gains every day it stands, whether it was watered or not", () => {
    const crop = sownCrop(4, DAY);
    expect(daysGrownAt(crop, DAY + 3, true)).toBe(3);
    expect(isCropRipe(crop, DAY + 4, true)).toBe(true);
    expect(isCropDry(crop, DAY + 2, true)).toBe(false);
  });
});

describe("cropDaysOf", () => {
  it("has no answer for animals", () => {
    expect(cropDaysOf({ stock: "hen", growDays: null, daysGrown: null, settledDay: null, wateredDay: null }, DAY)).toBeNull();
  });
});

describe("effectiveGrowDays", () => {
  it("shortens by the multiplier and never goes below a day", () => {
    expect(effectiveGrowDays("corn")).toBe(7);
    expect(effectiveGrowDays("corn", 0.75)).toBe(5);
    expect(effectiveGrowDays("tomato", 0.7)).toBe(4);
    expect(effectiveGrowDays("radish", 0.7)).toBe(1);
  });

  it("refuses an animal", () => {
    expect(() => effectiveGrowDays("hen")).toThrow();
  });
});

describe("what the Greenhouse promises", () => {
  it("is true of every crop on sale: a day or two sooner, and nothing on a one-day crop", () => {
    for (const crop of STACKACRES_CROPS.filter(isActiveStock)) {
      const saved = effectiveGrowDays(crop) - effectiveGrowDays(crop, GREENHOUSE_GROWTH_MULTIPLIER);
      if (effectiveGrowDays(crop) === 1) expect(saved, crop).toBe(0);
      else expect([1, 2], crop).toContain(saved);
    }
    expect(GLASS_GROWTH_LINE).toContain("a farm day or two sooner");
  });
});
