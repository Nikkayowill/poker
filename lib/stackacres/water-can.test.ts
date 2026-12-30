import { describe, expect, it } from "vitest";
import { handWaterExtra, waterCapacity } from "./water-can";

describe("waterCapacity", () => {
  it("grows with each can and takes the biggest", () => {
    expect(waterCapacity(["copper_can"])).toBe(70);
    expect(waterCapacity(["copper_can", "steel_can"])).toBe(120);
    expect(waterCapacity(["steel_can", "copper_can"])).toBe(120);
  });
});

describe("what watering by hand adds", () => {
  it("is one a farm day up to two, and never more waterings than the crop has days", () => {
    expect(handWaterExtra("radish", 1)).toBe(1);
    expect(handWaterExtra("carrot", 2)).toBe(2);
    expect(handWaterExtra("eggplant", 8)).toBe(2);
  });
});
