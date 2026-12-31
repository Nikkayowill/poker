import { describe, expect, it } from "vitest";
import { LIVES, type HerdRecord } from "./bloodlines";
import { fairAdvice, fairMarks, fairName, fairPlace, fairScore, fairSeasonOf } from "./stud-and-fair";

const DAYS = 100;
const sheep = (trait: number, over: Partial<HerdRecord> = {}): HerdRecord => ({
  unitId: "a", stock: "pig", name: "Ada", bornOn: DAYS - LIVES.pig.growDays - 1, traits: { giving: trait, hardy: trait, gentle: trait }, coat: "pp",
  parents: null, generation: 1, expecting: null, bredYear: null, young: 0, batches: 0, ...over,
});

describe("the judges' card", () => {
  it("adds up to the score, and every mark can be reached", () => {
    for (const trait of [0, 2, 5]) for (const streak of [0, 3, 7, 14]) {
      const { care, blood, age } = fairMarks(sheep(trait), DAYS, streak);
      expect(care.got + blood.got + age.got).toBe(fairScore(sheep(trait), DAYS, streak));
      for (const mark of [care, blood, age]) expect(mark.got).toBeLessThanOrEqual(mark.of);
    }
    const best = fairMarks(sheep(5), DAYS, 14);
    expect([best.care, best.blood, best.age].every((mark) => mark.got === mark.of)).toBe(true);
  });

  it("only says care would do it when care would", () => {
    for (let trait = 0; trait <= 5; trait++) for (const streak of [0, 3, 7, 14]) {
      const now = fairPlace(fairScore(sheep(trait), DAYS, streak));
      const cared = fairPlace(fairScore(sheep(trait), DAYS, 14));
      const advice = fairAdvice(fairMarks(sheep(trait), DAYS, streak));
      expect(advice === null).toBe(now === 1);
      if (advice) expect(advice.includes("would do it")).toBe(cared < now);
    }
    expect(fairAdvice(fairMarks(sheep(0), DAYS, 14))).toBe("6 more points for second prize. Its care can't be bettered, so look to its young.");
  });
});

describe("naming a fair", () => {
  it("counts back from this one", () => {
    const day = 56 * 9 + 30;
    const now = fairSeasonOf(day);
    expect(["This autumn", "Last summer", "Last winter"]).toContain(fairName(now, day));
    expect(fairName(now - 1, day)).toMatch(/^Last /);
    expect(fairName(now - 4, day)).toMatch(/, 1 farm year ago$/);
    expect(fairName(now - 9, day)).toMatch(/, 2 farm years ago$/);
  });
});
