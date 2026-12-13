import { describe, expect, it } from "vitest";
import { AWAY_REPORT_MIN_MS, awayDurationLabel, buildAwayReport } from "./away-report";

const NOW = Date.parse("2026-09-28T12:00:00Z");
const HOUR = 3_600_000;
const at = (msAgo: number) => new Date(NOW - msAgo).toISOString();

const crop = (over: Partial<Parameters<typeof buildAwayReport>[0]["units"][number]> = {}) => ({
  stock: "wheat" as const,
  state: "ready" as const,
  readyAt: at(HOUR),
  hungryAt: null,
  thirstyAt: null,
  // Ripened since the row was last written: two of its four days were still to grow then.
  growDays: 4,
  daysGrown: 2,
  ...over,
});

const run = (over: Partial<Parameters<typeof buildAwayReport>[0]>) =>
  buildAwayReport({ units: [], machines: [], lastSeenMs: NOW - 5 * HOUR, nowMs: NOW, ...over });

describe("buildAwayReport", () => {
  it("says nothing when the player was only gone a moment", () => {
    expect(run({ lastSeenMs: NOW - AWAY_REPORT_MIN_MS + 1000, units: [crop()] })).toBeNull();
  });

  it("says nothing when nothing turned over", () => {
    expect(run({})).toBeNull();
  });

  it("tallies crops that ripened while away, biggest group first", () => {
    const report = run({
      units: [crop({ stock: "carrot" }), crop(), crop(), crop({ stock: "carrot" }), crop({ stock: "carrot" })],
    });
    expect(report?.lines).toEqual(["Ripe and ready to pick: 3 Carrot, 2 Wheat."]);
  });

  it("does not repeat a crop that was already ripe when the player last looked", () => {
    expect(run({ units: [crop({ daysGrown: 4 })] })).toBeNull();
  });

  it("separates animals from crops and reports hunger and thirst", () => {
    const report = run({
      units: [
        crop({ stock: "hen", readyAt: at(HOUR) }),
        crop({ stock: "hen", state: "hungry", readyAt: at(-HOUR), hungryAt: at(2 * HOUR) }),
        crop({ state: "dry" }),
      ],
    });
    expect(report?.lines).toEqual([
      "1 animal has something to collect.",
      "1 animal is hungry.",
      "Crops that dried out: 1 Wheat.",
    ]);
  });

  it("skips mucked units", () => {
    expect(run({ units: [crop({ state: "mucked" })] })).toBeNull();
  });

  it("reports a machine batch that finished while away, but not a running one", () => {
    const base = { kind: "mill" as const, standingRecipe: null, kitchenSince: null };
    const done = { ...base, status: "working" as const, recipeId: "flour" as const, readyAt: at(HOUR) };
    const running = { ...base, status: "working" as const, recipeId: "flour" as const, readyAt: at(-HOUR) };
    expect(run({ machines: [done] })?.lines).toEqual(["The Feed Grinder finished Flour."]);
    expect(run({ machines: [running] })).toBeNull();
  });

  it("says nothing about a retired Farm Kitchen", () => {
    const kitchen = {
      kind: "farm_kitchen" as const,
      status: "idle" as const,
      recipeId: null,
      readyAt: null,
      standingRecipe: "bread" as const,
      kitchenSince: at(2 * HOUR),
    };
    expect(run({ machines: [kitchen] })).toBeNull();
  });
});

describe("animals lost in the night", () => {
  const sheep = (away: "wandered" | "predator" | null) => ({
    stock: "pig" as const,
    state: "working" as const,
    readyAt: at(HOUR),
    hungryAt: null,
    thirstyAt: null,
    away,
  });

  it("tells the player which night it was and how to stop it", () => {
    const report = run({ lastSeenMs: NOW - 15 * HOUR, units: [sheep("wandered"), sheep("wandered"), { ...sheep(null), readyAt: at(-HOUR) }] });
    expect(report?.lines).toEqual(["2 animals wandered off last night. Make sure to enclose your livestock."]);
  });

  it("says something got at them for a predator", () => {
    const report = run({ lastSeenMs: NOW - 15 * HOUR, units: [sheep("predator")] });
    expect(report?.lines).toEqual(["Something got at 1 animal last night. A fence keeps them safe."]);
  });

  it("does not announce a night the player already saw", () => {
    expect(run({ lastSeenMs: NOW - 5 * HOUR, units: [sheep("wandered")] })).toBeNull();
  });

  it("does not also call an away animal ripe or hungry", () => {
    const report = run({ lastSeenMs: NOW - 15 * HOUR, units: [{ ...sheep("wandered"), hungryAt: at(HOUR) }] });
    expect(report?.lines).toEqual(["1 animal wandered off last night. Make sure to enclose your livestock."]);
  });
});

describe("awayDurationLabel", () => {
  it("reads in the largest sensible unit", () => {
    expect(awayDurationLabel(25 * 60_000)).toBe("25 minutes");
    expect(awayDurationLabel(HOUR)).toBe("1 hour");
    expect(awayDurationLabel(5 * HOUR)).toBe("5 hours");
    expect(awayDurationLabel(50 * HOUR)).toBe("2 days");
  });
});
