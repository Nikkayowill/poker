import { describe, expect, it } from "vitest";
import {
  BARN_COMFORT_MULTIPLIER,
  CARE_BONUS_CAP,
  CARE_GIFT_LADDER,
  CARE_STREAK_CAP,
  animalNameFor,
  applyCare,
  barnStatusFor,
  careGiftFor,
  careStreakAfter,
  careYieldBonus,
  freshAnimalCare,
  liveCareStreak,
  newAnimalId,
  type AnimalCare,
  hungerWindowMs,
} from "./barn";
import { STACKACRES_CATALOGUE } from "./catalogue";

const TODAY = "2026-09-30";
const YESTERDAY = "2026-09-29";
const LAST_WEEK = "2026-09-23";

function care(partial: Partial<AnimalCare> = {}): AnimalCare {
  return { ...freshAnimalCare(), ...partial };
}

describe("animal names", () => {
  it("is stable for one id, so a name never changes under a player", () => {
    const id = "abcdef01-2345-6789-abcd-ef0123456789";
    const first = animalNameFor(id, "cattle");
    for (let attempt = 0; attempt < 50; attempt += 1) {
      expect(animalNameFor(id, "cattle")).toBe(first);
    }
  });
});

describe("the daily tend", () => {
  it("starts a streak at 1", () => {
    expect(careStreakAfter(care(), TODAY)).toBe(1);
  });

  it("continues a streak tended yesterday", () => {
    expect(careStreakAfter(care({ caredOn: YESTERDAY, careStreak: 4 }), TODAY)).toBe(5);
  });

  it("starts over after a missed day -- the whole offline story", () => {
    expect(careStreakAfter(care({ caredOn: LAST_WEEK, careStreak: 12 }), TODAY)).toBe(1);
  });

  it("holds the streak at its cap rather than climbing forever", () => {
    const capped = care({ caredOn: YESTERDAY, careStreak: CARE_STREAK_CAP });
    expect(careStreakAfter(capped, TODAY)).toBe(CARE_STREAK_CAP);
  });

  it("crosses a month boundary, where naive string maths would not", () => {
    expect(careStreakAfter(care({ caredOn: "2026-08-31", careStreak: 2 }), "2026-09-01")).toBe(3);
  });
});

describe("the care bonus cap", () => {
  it("pays nothing for the first two days, then climbs to the cap", () => {
    expect(careYieldBonus(1)).toBe(0);
    expect(careYieldBonus(2)).toBe(0);
    expect(careYieldBonus(3)).toBe(1);
    expect(careYieldBonus(6)).toBe(1);
    expect(careYieldBonus(7)).toBe(2);
  });

  it("clamps the accumulated bonus, however many tends land in one cycle", () => {
    // The economic guarantee: a cycle that somehow saw a hundred tends is still worth exactly CARE_BONUS_CAP extra
    // produce.
    let state = care({ caredOn: YESTERDAY, careStreak: CARE_STREAK_CAP });
    for (let day = 0; day < 100; day += 1) {
      state = applyCare({ ...state, caredOn: YESTERDAY }, TODAY);
      expect(state.careBonus).toBeLessThanOrEqual(CARE_BONUS_CAP);
    }
    expect(state.careBonus).toBe(CARE_BONUS_CAP);
  });
});

describe("the streak as it reads", () => {
  it("shows nothing once it has lapsed, without writing anything", () => {
    const lapsed = care({ caredOn: LAST_WEEK, careStreak: 9 });
    expect(liveCareStreak(lapsed, TODAY)).toBe(0);
    expect(lapsed.careStreak).toBe(9);
  });
});

describe("barn status", () => {
  const NOW = new Date("2026-09-30T12:00:00.000Z");
  const LATER = new Date(NOW.getTime() + 60 * 60 * 1000).toISOString();

  it("puts a ready batch first, even when the tend is unclaimed", () => {
    const status = barnStatusFor(
      { state: "ready", hungryAt: LATER, care: care() },
      NOW,
      TODAY,
    );
    expect(status).toBe("producing");
  });

  it("calls a hungry animal hungry, whatever its care says", () => {
    const status = barnStatusFor(
      { state: "hungry", hungryAt: LATER, care: care({ caredOn: TODAY, careStreak: 9 }) },
      NOW,
      TODAY,
    );
    expect(status).toBe("hungry");
  });
});

describe("the Barn's comfort", () => {
  it("stretches the gap between meals for hens, sheep and cows, and never shortens it", () => {
    for (const stock of ["hen", "pig", "cattle"] as const) {
      const base = STACKACRES_CATALOGUE[stock].hungerMs!;
      expect(hungerWindowMs(stock, BARN_COMFORT_MULTIPLIER)).toBe(base * 1.5);
      for (const comfort of [1, 0, -5, Number.NaN]) expect(hungerWindowMs(stock, comfort)).toBe(base);
    }
  });

  it("leaves hogs and steers on their usual meals, because each one adds weight", () => {
    for (const stock of ["hog", "steer"] as const) {
      expect(hungerWindowMs(stock, BARN_COMFORT_MULTIPLIER)).toBe(STACKACRES_CATALOGUE[stock].hungerMs);
    }
    expect(hungerWindowMs("carrot", BARN_COMFORT_MULTIPLIER)).toBeNull();
  });
});

describe("Ray's care gifts", () => {
  it("never offers a rung twice", () => {
    const allClaimed = CARE_GIFT_LADDER.map((_rung, index) => index);
    expect(careGiftFor(CARE_STREAK_CAP, allClaimed)).toBeNull();
  });

  it("catches a player up when a streak jumps past an unclaimed rung", () => {
    expect(careGiftFor(20, [])?.index).toBe(0);
  });
});


describe("naming a new animal", () => {
  it("passes over ids whose name somebody here already has, given or not", () => {
    const names = (id: string) => animalNameFor(id, "hen");
    const ids = Array.from({ length: 400 }, (_, i) => `hen-${i}`);
    const pool = [...new Set(ids.map(names))];
    const byName = (name: string) => ids.find((id) => names(id) === name)!;
    // Everyone but one is on the farm, one of them as a cow the player named.
    const [free, called, ...others] = pool;
    const farm = [
      ...others.map((name) => ({ id: byName(name), stock: "hen" as const })),
      { id: "cow", stock: "cattle" as const, life: { name: called, idle: null, bonus: 0, grown: 1, coat: "plain" as const } },
    ];
    let next = 0;
    expect(names(newAnimalId("hen", farm, () => ids[next++]))).toBe(free);
  });

  it("still answers when every name is taken", () => {
    const farm = Array.from({ length: 400 }, (_, i) => ({ id: `hen-${i}`, stock: "hen" as const }));
    expect(newAnimalId("hen", farm, () => "hen-7")).toBe("hen-7");
  });
});
