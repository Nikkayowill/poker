import { describe, expect, it } from "vitest";
import {
  HUNTING_TAGS_PER_WEEK,
  HUNTING_TAG_PRICE,
  NO_TAGS_BOUGHT,
  afterBuyingTag,
  daysLeftInWeek,
  gameWeekOf,
  quarryGold,
  tagsBoughtIn,
  tagsLeftIn,
  tagWorthLines,
} from "./hunting-tags";

describe("gameWeekOf", () => {
  it("runs a week for seven game days", () => {
    expect(gameWeekOf(1)).toBe(1);
    expect(gameWeekOf(7)).toBe(1);
    expect(gameWeekOf(8)).toBe(2);
    expect(gameWeekOf(14)).toBe(2);
    expect(gameWeekOf(15)).toBe(3);
  });

  it("reads a nonsense day as the first week", () => {
    expect(gameWeekOf(0)).toBe(1);
    expect(gameWeekOf(-5)).toBe(1);
    expect(gameWeekOf(Number.NaN)).toBe(1);
  });
});

describe("daysLeftInWeek", () => {
  it("counts today", () => {
    expect(daysLeftInWeek(1)).toBe(7);
    expect(daysLeftInWeek(7)).toBe(1);
    expect(daysLeftInWeek(8)).toBe(7);
  });
});

describe("the weekly cap", () => {
  it("lets three tags be bought in a week and then stops", () => {
    let stored = NO_TAGS_BOUGHT;
    for (let i = 0; i < HUNTING_TAGS_PER_WEEK; i += 1) {
      const next = afterBuyingTag(stored, 1);
      expect(next).not.toBeNull();
      stored = next!;
    }
    expect(tagsBoughtIn(stored, 1)).toBe(3);
    expect(tagsLeftIn(stored, 1)).toBe(0);
    expect(afterBuyingTag(stored, 1)).toBeNull();
  });

  it("starts the count over in a new week", () => {
    const spent = { week: 1, bought: 3 };
    expect(tagsLeftIn(spent, 2)).toBe(3);
    expect(afterBuyingTag(spent, 2)).toEqual({ week: 2, bought: 1 });
  });

  it("never reads a count from a later week as bought in this one", () => {
    expect(tagsBoughtIn({ week: 5, bought: 2 }, 4)).toBe(0);
  });
});

describe("what a tag can bring in", () => {
  it("costs less than any animal it lets you take, and would say so if that changed", () => {
    expect(quarryGold("deer", "clean")).toBe(44);
    expect(HUNTING_TAG_PRICE).toBeLessThan(44);
    expect(tagWorthLines(HUNTING_TAG_PRICE)).toEqual([
      "A deer sells for 44 Gold, or 68 with the prime cut from a heart shot.",
      "Boar, elk and bear sell for 64 to 68, or 100 to 104 with it.",
    ]);
    expect(tagWorthLines(50)[0]).toContain("Without it, the tag costs more than the deer.");
  });
});
