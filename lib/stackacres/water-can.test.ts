import { describe, expect, it } from "vitest";
import { waterCapacity } from "./water-can";

describe("waterCapacity", () => {
  it("grows with each can and takes the biggest", () => {
    expect(waterCapacity(["copper_can"])).toBe(70);
    expect(waterCapacity(["copper_can", "steel_can"])).toBe(120);
    expect(waterCapacity(["steel_can", "copper_can"])).toBe(120);
  });
});
