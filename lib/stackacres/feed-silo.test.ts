import { describe, expect, it } from "vitest";
import { STACKACRES_CATALOGUE } from "./catalogue";
import {
  FEED_SILO_DAILY_FEEDS,
  planSiloFeeding,
  siloFeedOrder,
  siloFeedsLeft,
  type SiloUnit,
} from "./feed-silo";

const T0 = new Date("2026-09-18T00:00:00.000Z");
const at = (ms: number) => new Date(T0.getTime() + ms);
const iso = (ms: number) => at(ms).toISOString();
const HEN = STACKACRES_CATALOGUE.hen;
const CATTLE = STACKACRES_CATALOGUE.cattle;
const henHunger = HEN.hungerMs ?? 0;
const cattleHunger = CATTLE.hungerMs ?? 0;

function unit(id: string, stock: "hen" | "cattle" | "hog" | "steer", overrides: Partial<SiloUnit> = {}): SiloUnit {
  const def = STACKACRES_CATALOGUE[stock];
  return { id, stock, status: "working", lastFedAt: iso(0), startedAt: iso(0), readyAt: iso(def.durationMs), ...overrides };
}

const BUILT = at(-24 * 60 * 60 * 1000);
function planWithSilo(
  units: readonly SiloUnit[],
  inventory: Parameters<typeof planSiloFeeding>[1],
  feed: number,
  budget: number,
  now: Date,
) {
  return planSiloFeeding(units, inventory, feed, budget, now, BUILT);
}

describe("the Feed Silo's plan", () => {
  it("feeds a hungry animal at the moment it went hungry", () => {
    const plan = planWithSilo([unit("c", "cattle")], { cattle_feed: 5, straw: 1 }, 0, 48, at(cattleHunger + 1000));
    expect(plan.feedings).toEqual([{ unitId: "c", sources: ["cattle_feed"], fedAts: [iso(cattleHunger)] }]);
    expect(plan.shelfUsed).toEqual({ cattle_feed: 1 });
  });

  it("repeats while the animal would have gone hungry again before now", () => {
    const plan = planWithSilo([unit("c", "cattle")], { straw: 3 }, 10, 48, at(CATTLE.durationMs + 30 * cattleHunger));
    const [feeding] = plan.feedings;
    expect(feeding.fedAts.slice(0, 2)).toEqual([iso(cattleHunger), iso(2 * cattleHunger)]);
    expect(feeding.fedAts).toHaveLength(3);
    expect(Date.parse(feeding.fedAts[2])).toBe(at(CATTLE.durationMs + 30 * cattleHunger).getTime());
    expect(plan.feedUsed).toBe(3);
  });

  it("leaves hogs and steers to be hand-fed, so their weight can land", () => {
    const hog = STACKACRES_CATALOGUE.hog;
    const plan = planWithSilo([unit("h", "hog"), unit("s", "steer")], { corn: 5 }, 10, 48, at((hog.hungerMs ?? 0) + 1000));
    expect(plan.servings).toBe(0);
    expect(plan.feedings).toEqual([]);
  });

  it("stops when the barn is empty", () => {
    const plan = planWithSilo([unit("a", "cattle"), unit("b", "cattle")], { cattle_feed: 1, straw: 1 }, 0, 48, at(cattleHunger));
    expect(plan.servings).toBe(1);
    expect(plan.feedings.map((feeding) => feeding.unitId)).toEqual(["a"]);
  });

  it("never hands out more than the budget, earliest hunger first", () => {
    const early = unit("early", "hen", { lastFedAt: iso(-60_000) });
    const plan = planWithSilo([unit("late", "hen"), early], {}, 100, 1, at(henHunger));
    expect(plan.feedings).toEqual([{ unitId: "early", sources: ["feed"], fedAts: [iso(henHunger - 60_000)] }]);
  });

  it("skips Spinach for hens and uses the rest of the order", () => {
    expect([...siloFeedOrder("hen")]).toEqual(["wheat", "lettuce", "cabbage"]);
    expect([...siloFeedOrder("cattle")]).toEqual(["cattle_feed"]);
    const plan = planWithSilo([unit("h", "hen")], { spinach: 4, lettuce: 1 }, 0, 48, at(henHunger));
    expect(plan.feedings[0].sources).toEqual(["lettuce"]);
    const spinachOnly = planWithSilo([unit("h", "hen")], { spinach: 4 }, 0, 48, at(henHunger));
    expect(spinachOnly.servings).toBe(0);
  });
});

describe("the Feed Silo's daily allowance", () => {
  it("counts only today's feeds, 48 a day", () => {
    expect(FEED_SILO_DAILY_FEEDS).toBe(48);
    expect(siloFeedsLeft({ autoFeedDay: null, autoFeeds: 0 }, "2026-09-18")).toBe(48);
    expect(siloFeedsLeft({ autoFeedDay: "2026-09-18", autoFeeds: 40 }, "2026-09-18")).toBe(8);
    expect(siloFeedsLeft({ autoFeedDay: "2026-09-17", autoFeeds: 48 }, "2026-09-18")).toBe(48);
    expect(siloFeedsLeft({ autoFeedDay: "2026-09-18", autoFeeds: 48 }, "2026-09-18")).toBe(0);
  });
});

describe("a Silo built after the hunger", () => {
  const LATE = 60 * 60 * 1000;

  it("feeds it as of the build, and the hungry time before it is lost as by hand", () => {
    const built = at(cattleHunger + LATE);
    const plan = planSiloFeeding([unit("c", "cattle")], { cattle_feed: 5, straw: 5 }, 0, 48, at(cattleHunger + LATE + 1000), built);
    expect(plan.feedings).toEqual([
      { unitId: "c", sources: ["cattle_feed"], fedAts: [built.toISOString()], clock: { startedAt: null, readyAt: iso(CATTLE.durationMs + LATE) } },
    ]);
  });

  it("does not pay a hen for the cycles that spoiled before the build", () => {
    // Ten minutes into the fourth cycle, so two minutes hungry in it.
    const cycle = 3 * HEN.durationMs;
    const built = at(cycle + henHunger + 2 * 60_000);
    const plan = planSiloFeeding([unit("h", "hen")], { wheat: 5 }, 0, 48, built, built);
    expect(plan.feedings).toEqual([
      { unitId: "h", sources: ["wheat"], fedAts: [built.toISOString()], clock: { startedAt: iso(cycle), readyAt: iso(cycle + HEN.durationMs + 2 * 60_000) } },
    ]);
  });

  it("feeds nobody who is not hungry yet in the cycle they are in", () => {
    const built = at(3 * HEN.durationMs + 60_000);
    expect(planSiloFeeding([unit("h", "hen")], { wheat: 5 }, 0, 48, built, built).servings).toBe(0);
  });
});
