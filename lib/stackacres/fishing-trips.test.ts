import { describe, expect, it } from "vitest";
import { STACKACRES_HOUR_MS } from "./clock";
import { logCatch } from "./fish-log";
import { FISHING_WATERS } from "./fishing";
import { createFishingGaugeState, stepFishingGauge } from "./fishing-gauge";
import { scoreCatch, startFishingRun } from "./fishing-score";
import {
  LEGENDS, derbyCast, derbyTotal, feedingSpot, haulTarget, legendSpot, memoryOf, mergeBooks, newBook,
  onFeedingSpot, parseBook, readBook, recordOuting, recordTag, sameBook, soakRemaining, tendPot, waterCount, type CatchMemory,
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

describe("two copies of one fishing book", () => {
  const phone = {
    ...newBook(),
    memories: { trout: { ...moment, length: 446 }, bluegill: { ...moment, length: 120 } },
    pinned: "trout" as const,
    releases: { lake: { firstDay: 20, count: 3, rod: 90, net: null } },
    derby: { day: 30, rounds: [{ species: "trout" as const, points: 310 }] },
    derbyBest: 640,
    chowders: 2,
    pots: { flats: { setAt: 0, tagged: 3 }, reef: { setAt: 5_000, tagged: 1 } },
  };
  const computer = {
    ...newBook(),
    memories: { trout: { ...moment, length: 300 }, catfish: { ...moment, length: 700 } },
    pinned: "catfish" as const,
    releases: { lake: { firstDay: 12, count: 2, rod: 70, net: 100 }, harbour: { firstDay: 40, count: 1, rod: null, net: 55 } },
    derby: { day: 30, rounds: [] },
    derbyBest: 900,
    chowders: 5,
    pots: { flats: { setAt: 9_000, tagged: 2 }, reef: { setAt: 0, tagged: 1 } },
  };

  it("keeps the longer fish of each kind and every kind either copy has", () => {
    const both = mergeBooks(phone, computer);
    expect(both.memories.trout?.length).toBe(446);
    expect(both.memories.bluegill?.length).toBe(120);
    expect(both.memories.catfish?.length).toBe(700);
  });

  it("takes the higher of every count and best, and the earliest first tag", () => {
    const both = mergeBooks(phone, computer);
    expect(both.releases.lake).toEqual({ firstDay: 12, count: 3, rod: 90, net: 100 });
    expect(both.releases.harbour).toEqual({ firstDay: 40, count: 1, rod: null, net: 55 });
    expect(both.derbyBest).toBe(900);
    expect(both.chowders).toBe(5);
  });

  it("keeps the pot that has been hauled more, and a set pot over an unset one", () => {
    const both = mergeBooks(phone, computer);
    expect(both.pots.flats).toEqual({ setAt: 0, tagged: 3 });
    expect(both.pots.reef).toEqual({ setAt: 5_000, tagged: 1 });
  });

  it("lets the first copy decide what only one can hold", () => {
    expect(mergeBooks(phone, computer).pinned).toBe("trout");
    expect(mergeBooks(computer, phone).pinned).toBe("catfish");
  });

  it("leaves a derby on the device fishing it, and never brings one back from the other copy", () => {
    expect(mergeBooks(phone, computer).derby?.rounds).toHaveLength(1);
    const finished = { day: 30, rounds: [1, 2, 3].map(() => ({ species: "trout" as const, points: 300 })) };
    expect(mergeBooks({ ...phone, derby: null }, { ...computer, derby: finished }).derby).toBeNull();
  });

  it("loses nothing whichever way round the copies are joined, and settles", () => {
    const one = mergeBooks(phone, computer);
    const other = mergeBooks(computer, phone);
    expect(sameBook({ ...one, pinned: null, derby: null }, { ...other, pinned: null, derby: null })).toBe(true);
    expect(sameBook(mergeBooks(one, computer), one)).toBe(true);
    expect(sameBook(mergeBooks(phone, newBook()), phone)).toBe(true);
    // A new phone takes everything but the derby the old one was in the middle of.
    expect(sameBook(mergeBooks(newBook(), phone), { ...phone, derby: null })).toBe(true);
  });

  it("tells the same book from a changed one, whatever order it was written in", () => {
    const reordered = { ...phone, memories: { bluegill: phone.memories.bluegill, trout: phone.memories.trout } };
    expect(sameBook(phone, reordered)).toBe(true);
    expect(sameBook(phone, { ...phone, chowders: 3 })).toBe(false);
  });

  it("refuses a book that is not one", () => {
    expect(parseBook(phone)).toEqual(phone);
    expect(parseBook({ ...phone, derbyBest: -1 })).toBeNull();
    expect(parseBook({ ...phone, memories: { dragon: moment } })).toBeNull();
    expect(parseBook("{}")).toBeNull();
    expect(parseBook(null)).toBeNull();
  });
});
