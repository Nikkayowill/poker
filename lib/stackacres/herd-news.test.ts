import { describe, expect, it } from "vitest";
import { FARM_YEAR, LIVES, inSeason, type HerdBook, type HerdRecord } from "./bloodlines";
import { herdNews } from "./herd-news";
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
});
