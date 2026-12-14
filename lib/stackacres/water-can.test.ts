import { describe, expect, it } from "vitest";
import { STACKACRES_EQUIPMENT_DEFS } from "./hoes";
import { WATER_CAPACITY, waterCapacity } from "./water-can";

describe("waterCapacity", () => {
  it("is the base can with nothing in the shed, and hoes change nothing", () => {
    expect(waterCapacity([])).toBe(WATER_CAPACITY);
    expect(waterCapacity(["steel_hoe", "wide_hoe"])).toBe(WATER_CAPACITY);
  });

  it("grows with each can and takes the biggest", () => {
    expect(waterCapacity(["copper_can"])).toBe(70);
    expect(waterCapacity(["copper_can", "steel_can"])).toBe(120);
    expect(waterCapacity(["steel_can", "copper_can"])).toBe(120);
  });

  it("gives every can more than the one before it", () => {
    expect(STACKACRES_EQUIPMENT_DEFS.copper_can.capacity).toBeGreaterThan(WATER_CAPACITY);
    expect(STACKACRES_EQUIPMENT_DEFS.steel_can.capacity).toBeGreaterThan(STACKACRES_EQUIPMENT_DEFS.copper_can.capacity ?? 0);
  });
});
