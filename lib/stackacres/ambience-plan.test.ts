import { describe, expect, it } from "vitest";
import {
  AMBIENCE_BEDS,
  livestockCue,
  riverBedGain,
} from "./ambience-plan";

describe("ambienceMix", () => {
  it("has no wind bed and no air bed", () => {
    // Both beds read as wind and were cut; they must not come back at any gain.
    expect([...AMBIENCE_BEDS] as string[]).not.toContain("wind");
    expect([...AMBIENCE_BEDS] as string[]).not.toContain("air");
  });
});

describe("livestockCue", () => {
  it("schedules nothing for an animal you do not own", () => {
    expect(livestockCue(0, "day")).toBeNull();
    expect(livestockCue(-1, "day")).toBeNull();
  });
});

describe("riverBedGain", () => {
  it("is silent until the farm's one wet sector is cleared, then real", () => {
    expect(riverBedGain(false)).toBe(0);
    expect(riverBedGain(true)).toBeGreaterThan(0);
    expect(riverBedGain(true)).toBeLessThanOrEqual(1);
  });
});

