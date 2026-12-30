import { describe, expect, it } from "vitest";
import { FARM_YEAR, LIVES, inSeason, lifeSpan, stageOf, type HerdBook, type HerdRecord } from "./bloodlines";
import { herdNews } from "./herd-news";
import { fairSeasonOf } from "./stud-and-fair";
import type { StackAcresUnitSnapshot } from "./units";

const DAYS = 100;
const record = (unitId: string, over: Partial<HerdRecord> = {}): HerdRecord => ({
  unitId, stock: "pig", name: null, bornOn: DAYS - LIVES.pig.growDays - 1, traits: { giving: 0, hardy: 0, gentle: 0 }, coat: "pp", parents: null, generation: 1, expecting: null, bredYear: null, young: 0, ...over,
});
const book = (animals: HerdRecord[]): HerdBook => ({ days: DAYS, animals, remembered: [], ribbons: null, coats: null });
const unit = (id: string, name: string, permanent = true) =>
  ({ id, stock: "pig", permanent, state: "working", life: { name, idle: null, grown: 1, bonus: 0, coat: "plain" } }) as StackAcresUnitSnapshot;
const flock = [unit("a", "Ada"), unit("b", "Bea")];
const autumn = Array.from({ length: FARM_YEAR }, (_, day) => day).find((day) => inSeason("pig", day)) ?? 0;

describe("news from the herd", () => {
  it("names whose young one is waiting, and says nothing before it is due", () => {
    const expecting = (dueOn: number) => [record("a", { expecting: { withId: "b", dueOn } }), record("b")];
    expect(herdNews(book(expecting(DAYS)), flock, autumn + 7)).toEqual([{ kind: "young", line: "Ada has a lamb waiting to be met. Open Animals and tap Ada." }]);
    expect(herdNews(book(expecting(DAYS + 1)), flock, autumn + 7)).toEqual([]);
  });

  it("tells of the season as it opens and as it runs out, and not in between", () => {
    const said = Array.from({ length: 16 }, (_, i) => herdNews(book([record("a"), record("b")]), flock, autumn - 1 + i)[0]?.line ?? null);
    expect(said[0]).toBeNull();
    expect(said[1]).toBe("It's autumn, when sheep pair up. Open Animals if you'd like a lamb.");
    expect(said.slice(4, 12)).toEqual(Array(8).fill(null));
    expect(said[12]).toContain("3 days of autumn left");
    expect(said[14]).toContain("Last day of autumn left");
    expect(said[15]).toBeNull();
  });

  it("keeps quiet when no two of them could pair", () => {
    const quiet = (animals: HerdRecord[], units = flock) => expect(herdNews(book(animals), units, autumn)).toEqual([]);
    quiet([record("a")]);
    quiet([record("a"), record("b", { parents: ["a", "z"] })]);
    quiet([record("a"), record("b", { bornOn: DAYS })]);
    quiet([record("a"), record("b")], [flock[0], unit("b", "Bea", false)]);
    expect(herdNews(null, flock, autumn)).toEqual([]);
  });

  it("says when one stops giving, for a few days only", () => {
    const span = lifeSpan("pig", 0);
    const aged = (left: number) => record("a", { bornOn: DAYS - span + left });
    const said = (animals: HerdRecord[], units = flock) => herdNews(book(animals), units, autumn + 7).find((news) => news.kind === "rest")?.line;
    expect(stageOf(aged(0), DAYS)).toBe("resting");
    expect(said([aged(0), record("b")])).toBe("Ada has earned a rest and won't give any more. Open Animals and tap Ada to keep it company or free its place.");
    expect(said([aged(-2), record("b")])).toContain("earned a rest");
    expect(said([aged(-3), record("b")])).toBeUndefined();
    // Before then only a herd with nobody to follow on hears of it.
    expect(said([aged(5)])).toBe("Ada has 5 days of work left, and you have no younger sheep. It's a good time to buy another sheep.");
    expect(said([aged(1)])).toContain("has a day of work left");
    expect(said([aged(8)])).toBeUndefined();
    expect(said([aged(5), record("b")])).toBeUndefined();
    expect(said([{ ...aged(5), expecting: { withId: "z", dueOn: DAYS + 20 } }])).toBeUndefined();
    expect(said([aged(5), record("b", { stock: "hen" })])).toContain("5 days");
  });

  it("points out one worth showing as the fair closes, until its kind has stood", () => {
    const today = "2026-12-30";
    const kept = [{ ...flock[0], caredOn: today, careStreak: 14 } as StackAcresUnitSnapshot, flock[1]];
    const fine = { giving: 1, hardy: 1, gentle: 1 };
    const pages = { ...book([record("a", { traits: fine, bredYear: null }), record("b")]), ribbons: [] };
    const fair = (day: number, over: Partial<HerdBook> = {}, units = kept) => herdNews({ ...pages, ...over }, units, autumn + day, today).find((news) => news.kind === "fair")?.line;
    expect(fair(13)).toBe("Ada would take second prize at the farm fair, which ends today. Open Animals and tap Ada. Entry is 150 Gold.");
    expect(fair(11)).toContain("ends in 3 days");
    expect(fair(10)).toBeUndefined();
    expect(fair(13, {}, flock)).toBeUndefined();
    expect(fair(13, { ribbons: [{ season: fairSeasonOf(autumn + 13), stock: "pig", unitId: "b", name: "Bea", place: 4 }] })).toBeUndefined();
    expect(fair(13, { ribbons: null })).toBeUndefined();
  });
});
