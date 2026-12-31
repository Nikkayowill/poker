import { describe, expect, it } from "vitest";
import { mulberry32 } from "@/lib/seeded-random";
import {
  FARM_YEAR, LIVES, NAME_MAX, TRAIT_MAX, ageLabel, animalNameFrom, betterChance, boughtBlood, carriedCoat, closeKin, coatOf, coatsShown,
  daysToSeason, givingBonus, inSeason, lifeBatches, lineBonus, matchProblem, pairingPrice, primeBatchesLeft, soloProblem, stageOf, youngOf,
  type HerdRecord, type KeptAnimal, type MatchWhen, type Traits,
} from "./bloodlines";
import { stackacresStockPrice } from "./market";

const KINDS: KeptAnimal[] = ["hen", "pig", "cattle"];
const plain: Traits = { giving: 0, hardy: 0, gentle: 0 };
const record = (over: Partial<HerdRecord> = {}): HerdRecord => ({
  unitId: "a", stock: "pig", name: null, bornOn: 0, traits: plain, coat: "pp", parents: null, generation: 1, expecting: null, bredYear: null, young: 0, batches: 0, ...over,
});
/** An autumn day, when sheep pair up. */
const AUTUMN = 28;
const when = (over: Partial<MatchWhen> = {}): MatchWhen => ({ days: 60, growDay: AUTUMN, tended: () => true, rented: () => false, nameOf: (r) => r.name ?? r.unitId, ...over });

describe("names", () => {
  it("keeps an ordinary name and tidies its spaces", () => {
    expect(animalNameFrom("  Sir   Loin ")).toBe("Sir Loin");
    expect(animalNameFrom("Zoë 2")).toBe("Zoë 2");
    expect(animalNameFrom("Ọmọ́")).toBe("Ọmọ́".normalize("NFKC"));
  });
  it("goes back to the first name when it is left blank", () => {
    expect(animalNameFrom("")).toBe("");
    expect(animalNameFrom(" \u200b\u202e ")).toBe("");
  });
  it("refuses one that is too long or has nothing to read", () => {
    expect(animalNameFrom("x".repeat(NAME_MAX + 1))).toBeNull();
    expect(animalNameFrom("!!!")).toBeNull();
    expect(animalNameFrom("y".repeat(5_000))).toBeNull();
  });
  it("drops characters that hide or reverse what is around them", () => {
    expect(animalNameFrom("Be\u202essie")).toBe("Bessie");
    expect(animalNameFrom("a\nb")).toBe("ab");
  });
});

describe("a life", () => {
  it.each(KINDS)("takes a %s from young to prime to old to rest, in that order", (stock) => {
    const { growDays, batches } = LIVES[stock];
    const seen = [stageOf(record({ stock }), 0), stageOf(record({ stock }), growDays - 1)];
    for (let given = 0; given <= batches + 5; given += 1) seen.push(stageOf(record({ stock, batches: given }), growDays));
    expect(seen.filter((stage, i) => stage !== seen[i - 1])).toEqual(["young", "prime", "old", "resting"]);
    expect(stageOf(record({ stock, batches }), growDays)).toBe("resting");
    expect(stageOf(record({ stock, batches: batches - 1 }), growDays)).toBe("old");
  });
  it.each(KINDS)("never ages a grown %s for days that brought no batch", (stock) => {
    expect(stageOf(record({ stock }), 100_000)).toBe("prime");
  });
  it.each(KINDS)("counts a %s's best batches down to old age", (stock) => {
    const left = primeBatchesLeft(record({ stock }));
    const { growDays } = LIVES[stock];
    expect(stageOf(record({ stock, batches: left - 1 }), growDays)).toBe("prime");
    expect(stageOf(record({ stock, batches: left }), growDays)).toBe("old");
    expect(primeBatchesLeft(record({ stock, batches: left + 3 }))).toBe(0);
  });
  it("lasts longer the hardier it is", () => {
    expect(lifeBatches("hen", TRAIT_MAX)).toBeGreaterThan(lifeBatches("hen", 0));
  });
  it("does not age hogs and steers, which are sold whole", () => {
    expect(stageOf(record({ stock: "hog" }), 10_000)).toBe("prime");
    expect(lineBonus(record({ stock: "steer" }), 10_000)).toBe(0);
  });
  it("says an age the way a person would", () => {
    expect(ageLabel(1)).toBe("1 day old");
    expect(ageLabel(FARM_YEAR)).toBe("1 farm year old");
    expect(ageLabel(FARM_YEAR * 2.5)).toBe("2 farm years old");
  });
});

describe("blood", () => {
  it("leaves what a bought animal gives exactly as it was", () => {
    for (let i = 0; i < 400; i += 1) {
      const { traits, coat } = boughtBlood(`unit-${i}`);
      expect(givingBonus(traits.giving)).toBe(0);
      expect(coatOf(coat)).toBe("plain");
      expect(coat).toMatch(/^[prsh]{2}$/);
    }
    expect(boughtBlood("same")).toEqual(boughtBlood("same"));
    expect(new Set(Array.from({ length: 200 }, (_, i) => boughtBlood(`u${i}`).coat)).size).toBe(4);
  });
  it("never puts more than two on a batch, and an old one gives one less", () => {
    expect(givingBonus(TRAIT_MAX)).toBe(2);
    expect(givingBonus(99)).toBe(2);
    const best = record({ stock: "cattle", traits: { ...plain, giving: 5 } });
    expect(lineBonus(best, 100)).toBe(2);
    expect(lineBonus({ ...best, batches: LIVES.cattle.batches - 1 }, 100)).toBe(1);
  });
  it("shows the stronger coat and carries the other", () => {
    expect(coatOf("hp")).toBe("plain");
    expect(carriedCoat("hp")).toBe("honey");
    expect(coatOf("hh")).toBe("honey");
    expect(carriedCoat("hh")).toBeNull();
    expect(coatOf("sr")).toBe("russet");
  });
  it("breeds true to its own odds, inside its bounds, and rewards choosing", () => {
    const random = mulberry32(9);
    let honey = 0;
    for (let i = 0; i < 4_000; i += 1) if (coatOf(youngOf({ traits: plain, coat: "ph" }, { traits: plain, coat: "ph" }, false, random).coat) === "honey") honey += 1;
    expect(honey / 4_000).toBeCloseTo(0.25, 1);

    // Keep the best two of five each time, as a player with a full pen would.
    let pair = [{ traits: plain, coat: "pp" }, { traits: plain, coat: "pp" }];
    let generations = 0;
    while (pair[0].traits.giving < TRAIT_MAX && generations < 60) {
      const young = Array.from({ length: 5 }, () => youngOf(pair[0], pair[1], true, random));
      for (const { traits } of young) for (const v of Object.values(traits)) expect(v >= 0 && v <= TRAIT_MAX).toBe(true);
      pair = [...pair, ...young].sort((a, b) => b.traits.giving - a.traits.giving).slice(0, 2);
      generations += 1;
    }
    expect(generations).toBeGreaterThan(4);
    expect(generations).toBeLessThan(30);
    expect(betterChance({ ...plain, gentle: 5 }, { ...plain, gentle: 5 }, true)).toBeLessThan(0.7);
  });
});

describe("seasons and matches", () => {
  it("opens one season a year for each kind", () => {
    for (const kind of KINDS) {
      const open = Array.from({ length: FARM_YEAR }, (_, d) => inSeason(kind, d)).filter(Boolean).length;
      expect(open).toBe(14);
      for (let d = -60; d < 120; d += 1) expect(inSeason(kind, d + daysToSeason(kind, d))).toBe(true);
    }
  });
  it("allows a cared for, unrelated, grown pair in season", () => {
    expect(matchProblem(record({ unitId: "a" }), record({ unitId: "b" }), when())).toBeNull();
  });
  it.each([
    ["the same one", {}, { unitId: "a" }, {}],
    ["two kinds", {}, { unitId: "b", stock: "hen" }, {}],
    ["mother and lamb", {}, { unitId: "b", parents: ["a", "z"] as const }, {}],
    ["half sisters", { parents: ["m", "x"] as const }, { unitId: "b", parents: ["y", "m"] as const }, {}],
    ["one still growing", {}, { unitId: "b", bornOn: 55 }, {}],
    ["one getting on", {}, { unitId: "b", batches: LIVES.pig.batches - 1 }, {}],
    ["one expecting", {}, { unitId: "b", expecting: { withId: "c", dueOn: 70 } }, {}],
    ["one that had young this year", { bredYear: 0 }, { unitId: "b" }, {}],
    ["the wrong season", {}, { unitId: "b" }, { growDay: 0 }],
    ["one nobody has seen to today", {}, { unitId: "b" }, { tended: (id: string) => id === "a" }],
    ["hogs", { stock: "hog" }, { unitId: "b", stock: "hog" }, {}],
  ])("refuses %s, and says why", (_, a, b, over) => {
    expect(matchProblem(record(a), record(b), when(over))).toMatch(/\.$/);
  });
  it("counts the days to the season", () => {
    expect(soloProblem(record(), when({ growDay: 27 }))).toContain("in 1 farm day.");
  });
  it("tells kin from strangers", () => {
    expect(closeKin(record({ unitId: "a" }), record({ unitId: "b" }))).toBe(false);
  });
});

it("costs less than buying one outright, for every kind", () => {
  for (const kind of KINDS) {
    expect(pairingPrice(kind)).toBeGreaterThan(0);
    expect(pairingPrice(kind)).toBeLessThan(stackacresStockPrice(kind));
  }
});

describe("the coats a farm has shown", () => {
  const sheep = (book: Parameters<typeof coatsShown>[0]) => coatsShown(book)!.find((row) => row.stock === "pig")!;
  const seen = (book: Parameters<typeof coatsShown>[0]) => sheep(book).coats.filter((one) => one.seen).map((one) => one.coat);

  it("counts what shows, not what is carried, and keeps those long gone", () => {
    expect(seen({ animals: [record({ coat: "ph" })], coats: [{ stock: "pig", coat: "rs" }, { stock: "hen", coat: "hh" }] })).toEqual(["plain", "russet"]);
  });

  it("names a carrier only once its young have given it away, and only for a coat still missing", () => {
    const book = (young: number, coats: { stock: string; coat: string }[] = []) => ({ animals: [record({ coat: "ph", young })], coats });
    expect(sheep(book(0)).carriers).toEqual([]);
    expect(sheep(book(1)).carriers).toEqual([{ unitId: "a", coat: "honey" }]);
    expect(sheep(book(1, [{ stock: "pig", coat: "hh" }])).carriers).toEqual([]);
  });

  it("answers nothing where the book does not keep them", () => {
    expect(coatsShown({ animals: [record()], coats: null })).toBeNull();
  });
});
