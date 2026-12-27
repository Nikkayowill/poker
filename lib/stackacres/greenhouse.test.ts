import { describe, expect, it } from "vitest";
import { STACKACRES_CROPS } from "./catalogue";
import {
  GREENHOUSE_ALLOWED_STOCK,
  GREENHOUSE_BUILD_COST,
  GREENHOUSE_BUILD_GOLD,
  GREENHOUSE_GROWTH_MULTIPLIER,
  GREENHOUSE_PLOT,
  GREENHOUSE_SLOT_CAP,
  environmentModifierFor,
  greenhouseBuildCheck,
  greenhouseDurationMs,
  greenhouseSlotLayouts,
  isGreenhouseStock,
} from "./greenhouse";

describe("greenhouseBoundary / slots", () => {
  it("lays out exactly GREENHOUSE_SLOT_CAP distinct slots, every one inside the plot", () => {
    const layouts = greenhouseSlotLayouts();
    expect(layouts).toHaveLength(GREENHOUSE_SLOT_CAP);
    const seen = new Set(layouts.map((l) => `${l.row}:${l.col}`));
    expect(seen.size).toBe(GREENHOUSE_SLOT_CAP);
    for (const layout of layouts) {
      expect(layout.at.x).toBeGreaterThanOrEqual(GREENHOUSE_PLOT.x);
      expect(layout.at.y).toBeGreaterThanOrEqual(GREENHOUSE_PLOT.y);
      expect(layout.at.x).toBeLessThanOrEqual(GREENHOUSE_PLOT.x + GREENHOUSE_PLOT.width);
      expect(layout.at.y).toBeLessThanOrEqual(GREENHOUSE_PLOT.y + GREENHOUSE_PLOT.height);
    }
  });
});

describe("isGreenhouseStock / greenhouseDurationMs", () => {
  it("only accepts crop kinds, all 22 of them", () => {
    expect(GREENHOUSE_ALLOWED_STOCK).toEqual(STACKACRES_CROPS);
    expect(isGreenhouseStock("carrot")).toBe(true);
    expect(isGreenhouseStock("corn")).toBe(true);
    expect(isGreenhouseStock("hen")).toBe(false);
    expect(isGreenhouseStock("pig")).toBe(false);
    expect(isGreenhouseStock("cattle")).toBe(false);
  });

  it("shrinks a crop's duration by the growth multiplier when housed", () => {
    expect(greenhouseDurationMs("carrot", 1000, true)).toBe(Math.round(1000 * GREENHOUSE_GROWTH_MULTIPLIER));
    expect(greenhouseDurationMs("corn", 4 * 60 * 60 * 1000, true)).toBe(
      Math.round(4 * 60 * 60 * 1000 * GREENHOUSE_GROWTH_MULTIPLIER),
    );
  });

  it("leaves duration unchanged when not housed, and for livestock even if told it is", () => {
    expect(greenhouseDurationMs("carrot", 1000, false)).toBe(1000);
    expect(greenhouseDurationMs("cattle", 5000, true)).toBe(5000);
    expect(greenhouseDurationMs("hen", 5000, true)).toBe(5000);
  });
});

describe("environmentModifierFor", () => {
  it("is the identity outdoors", () => {
    expect(environmentModifierFor(false)).toEqual({ growthMultiplier: 1, ignoresAmbientWeather: false });
  });

  it("accelerates growth and isolates weather when housed", () => {
    const modifier = environmentModifierFor(true);
    expect(modifier.growthMultiplier).toBe(GREENHOUSE_GROWTH_MULTIPLIER);
    expect(modifier.growthMultiplier).toBeLessThan(1);
    expect(modifier.ignoresAmbientWeather).toBe(true);
  });
});

describe("greenhouseBuildCheck", () => {
  const RICH = GREENHOUSE_BUILD_GOLD;

  it("refuses when nothing is held", () => {
    const check = greenhouseBuildCheck({}, 0, false);
    expect(check.ok).toBe(false);
    expect(check.alreadyBuilt).toBe(false);
    expect(check.gold.met).toBe(false);
    expect(check.lines.every((line) => !line.met)).toBe(true);
  });

  it("is ok once the Gold and every line are met", () => {
    const check = greenhouseBuildCheck({ flour: 20, cloth: 12 }, RICH, false);
    expect(check.ok).toBe(true);
    expect(check.gold.met).toBe(true);
    expect(check.lines.every((line) => line.met)).toBe(true);
  });

  it("stays short by even one unit of one line", () => {
    const check = greenhouseBuildCheck({ flour: 19, cloth: 12 }, RICH, false);
    expect(check.ok).toBe(false);
    const flourLine = check.lines.find((line) => line.item === "flour");
    expect(flourLine?.met).toBe(false);
  });

  it("stays short by one Gold", () => {
    const check = greenhouseBuildCheck({ flour: 20, cloth: 12 }, RICH - 1, false);
    expect(check.ok).toBe(false);
    expect(check.gold.met).toBe(false);
  });

  it("is met for an account that never runs out of Gold", () => {
    const check = greenhouseBuildCheck({ flour: 20, cloth: 12 }, Number.POSITIVE_INFINITY, false);
    expect(check.ok).toBe(true);
  });

  it("refuses outright when already built, regardless of inventory", () => {
    const check = greenhouseBuildCheck({ flour: 999, cloth: 999 }, RICH * 10, true);
    expect(check.ok).toBe(false);
    expect(check.alreadyBuilt).toBe(true);
  });

  it("its two cost lines match GREENHOUSE_BUILD_COST exactly", () => {
    const check = greenhouseBuildCheck({}, 0, false);
    const items = check.lines.map((line) => line.item).sort();
    expect(items).toEqual(Object.keys(GREENHOUSE_BUILD_COST).sort());
  });
});

