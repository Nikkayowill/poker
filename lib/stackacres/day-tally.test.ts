import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DayTally, NEW_DAY, parseDayTally } from "./day-tally";

describe("the day's tally", () => {
  const stored = new Map<string, string>();
  beforeEach(() => {
    stored.clear();
    vi.stubGlobal("window", { localStorage: { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is still there after the page is reloaded", () => {
    const today = () => ({ save: "p:1", day: 4 });
    const before = new DayTally(today);
    before.add({ built: ["Oven"], invested: 500 });
    before.add({ earned: 60, watered: 3 });
    expect(new DayTally(today).get()).toEqual({ ...NEW_DAY, built: ["Oven"], invested: 500, earned: 60, watered: 3 });
  });

  it("starts afresh on a new day, slept through or not, and keeps each farm to itself", () => {
    const at = { save: "p:1", day: 4 };
    const tally = new DayTally(() => ({ ...at }));
    tally.add({ earned: 60 });
    at.day = 5;
    expect(tally.get()).toEqual(NEW_DAY);
    tally.add({ earned: 5 });
    expect(tally.get().earned).toBe(5);
    at.save = "p:2";
    expect(tally.get()).toEqual(NEW_DAY);
  });

  it("counts without storing when there is no farm or no storage", () => {
    const tally = new DayTally(() => ({ save: null, day: 1 }));
    tally.add({ earned: 5 });
    expect(tally.get().earned).toBe(5);
    expect(stored.size).toBe(0);
    vi.stubGlobal("window", { get localStorage() { throw new Error("blocked"); } });
    const blocked = new DayTally(() => ({ save: "p:1", day: 1 }));
    blocked.add({ spent: 7 });
    expect(blocked.get().spent).toBe(7);
  });

  it("ignores a stored tally it cannot trust", () => {
    const good = { ...NEW_DAY, earned: 1 };
    expect(parseDayTally(JSON.stringify({ day: 2, tally: good }), 2)).toEqual(good);
    for (const raw of [null, "", "{", "null", '{"day":2}', JSON.stringify({ day: 2, tally: { ...good, built: "Oven" } }), JSON.stringify({ day: 2, tally: { ...good, earned: "9" } })]) {
      expect(parseDayTally(raw, 2)).toEqual(NEW_DAY);
    }
  });
});
