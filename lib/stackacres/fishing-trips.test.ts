import { describe, expect, it } from "vitest";
import { STACKACRES_HOUR_MS } from "./clock";
import { logCatch } from "./fish-log";
import { FISHING_WATERS } from "./fishing";
import { createFishingGaugeState, stepFishingGauge } from "./fishing-gauge";
import { scoreCatch, startFishingRun } from "./fishing-score";
import {
  LEGENDS, derbyCast, derbyTotal, feedingSpot, haulTarget, legendSpot, memoryOf, newBook,
  onFeedingSpot, readBook, recordOuting, recordTag, soakRemaining, tendPot, waterCount, type CatchMemory,
} from "./fishing-trips";

const moment: CatchMemory = {
  length: 446, hour: 13.5, day: 42, bank: "dock", rain: false, gear: "net", depth: "midwater", bait: true, precision: true,
};
const landed = { fish: { species: "trout", length: moment.length } as const, moment, accuracy: 0.94 };

describe("reading the water", () => {
  it("keeps a bank readable for three hours, with reachable marks all year", () => {
    for (let day = 0; day < 56; day++) {
      for (let hour = 0; hour < 24; hour += 3) {
        const spot = feedingSpot("dock", day, hour, false);
        expect(feedingSpot("dock", day, hour + 2.99, false)).toEqual(spot);
        expect(spot.power - spot.radius).toBeGreaterThan(0);
        expect(spot.power + spot.radius).toBeLessThan(1);
        expect(onFeedingSpot(spot, spot.depth, spot.power + spot.radius)).toBe(true);
      }
    }
    expect(feedingSpot("dock", 0, 12, false).depth).toBe("midwater");
    expect(feedingSpot("shore", 0, 12, false).depth).toBe("bottom");
    expect(feedingSpot("shore", 0, 12, true).depth).toBe("surface");
  });

  it("requires placement and depth, and gives a skilled short cast a reason to exist", () => {
    const spot = feedingSpot("dock", 0, 6, false);
    expect(onFeedingSpot(spot, "bottom", spot.power)).toBe(false);
    expect(onFeedingSpot(spot, spot.depth, 1)).toBe(false);
    const score = (hit: boolean) => scoreCatch(startFishingRun(), "trout", spot.power, .8, hit).score;
    expect(score(true) - score(false)).toBe(75);
    const span = (gear: "rod" | "net", heirloom: boolean, precision: boolean) =>
      createFishingGaugeState("trout", Math.random, 0, gear, { heirloom, precision }).barSpan;
    expect(span("rod", true, true) - span("rod", false, false)).toBeCloseTo(.045);
    expect(span("net", true, true) - span("net", false, false)).toBeCloseTo(.025);
  });

  it("counts distinct species in the right water", () => {
    const log = logCatch(logCatch({}, "trout", 300), "trout", 400);
    expect(waterCount(log, "lake")).toBe(1);
    expect(waterCount(log, "harbour")).toBe(0);
  });

  it.each(FISHING_WATERS)("gives the %s legend one warned run across both gear modes", (water) => {
    const legend = LEGENDS[water];
    expect(legendSpot(water).depth).toBe(legend.depth);
    for (const gear of ["net", "rod"] as const) {
      const base = createFishingGaugeState(legend.species, () => .5, 0, gear, { legend: true });
      const turn = stepFishingGauge({ ...base, progress: .5 }, 16, false);
      expect(turn.tellMs).toBeGreaterThan(0);
      expect(turn.fishTarget).toBe(water === "lake" ? 0 : .88);
      expect(turn.signatureRun).toBe("spent");
      const again = stepFishingGauge({ ...turn, progress: .6, tellMs: 0 }, 16, false, () => .99);
      expect(again.tellMs).toBe(0);
    }
  });
});

describe("trip records", () => {
  it("keeps the first release and each gear record without using a derby turn", () => {
    const first = recordTag({ ...newBook(), derby: { day: 20, rounds: [] } }, "lake", 20, "rod", .9);
    const second = recordTag(first, "lake", 22, "net", 1);
    const third = recordTag(second, "lake", 23, "rod", .75);
    expect(readBook(JSON.stringify(third)).releases.lake).toEqual({ count: 3, firstDay: 20, rod: 90, net: 100 });
    expect(third.derby).toBe(first.derby);
    expect(third.releases.harbour).toBeUndefined();
  });

  it("rotates three bonus rules and counts escapes", () => {
    const cast = { ...landed, precision: true };
    const first = derbyCast({ day: 0, rounds: [] }, cast);
    const second = derbyCast(first, cast);
    expect(first.rounds[0].points - second.rounds[1].points).toBe(150);
    for (const day of [1, 2]) {
      const trip = { day, rounds: [] };
      const win = derbyCast(trip, cast);
      const loss = derbyCast(trip, { ...cast, precision: false, accuracy: .89 });
      expect(derbyTotal(win) - derbyTotal(loss)).toBe(205);
    }
    const last = derbyCast(second, null);
    expect(last.rounds).toHaveLength(3);
    expect(derbyTotal(last)).toBe(derbyTotal(second));
    expect(derbyCast(last, cast)).toBe(last);
  });

  it("stores the completed score and the best memory separately from the farm", () => {
    const one = recordOuting({ ...newBook(), derby: { day: 0, rounds: [] } }, landed);
    const two = recordOuting(one, null);
    expect(two.derbyBest).toBe(0);
    const three = recordOuting(two, { ...landed, moment: { ...moment, day: 46 } });
    expect(three.derbyBest).toBe(derbyTotal(three.derby!));
    expect(three.pinned).toBe("trout");
    expect(memoryOf(three, logCatch({}, "trout", 446), "trout")).toEqual(moment);
    expect(memoryOf(three, logCatch({}, "trout", 447), "trout")).toBeNull();
    expect(readBook(JSON.stringify(three))).toEqual(three);
    expect(readBook("{")).toEqual(newBook());
    expect(readBook(JSON.stringify({ ...three, pinned: "unknown" }))).toEqual(newBook());
  });

  it("keeps pots independent, preserves the soak across visits and requires another set after a tag", () => {
    const start = 10000;
    const book = tendPot(tendPot(newBook(), "reef", start, "set"), "flats", start + 500, "set");
    const ready = start + STACKACRES_HOUR_MS;
    expect(tendPot(book, "reef", ready - 1, "tag")).toBe(book);
    expect(tendPot(book, "reef", ready, "set")).toBe(book);
    const tagged = tendPot(readBook(JSON.stringify(book)), "reef", ready, "tag");
    expect(tagged.pots.reef).toEqual({ tagged: 1, setAt: 0 });
    expect(soakRemaining(tagged.pots.flats.setAt, ready)).toBe(500);
    expect(tendPot(tagged, "reef", ready, "tag")).toBe(tagged);
    expect(haulTarget("reef", 0).needed).toBeGreaterThan(haulTarget("flats", 0).needed);
  });
});
