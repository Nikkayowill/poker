import { describe, expect, it } from "vitest";
import {
  GREENHOUSE_BUILD_GOLD,
  greenhouseBuildCheck,
} from "./greenhouse";

describe("greenhouseBuildCheck", () => {
  const RICH = GREENHOUSE_BUILD_GOLD;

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
});

