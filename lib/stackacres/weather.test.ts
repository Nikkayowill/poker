import { describe, expect, it } from "vitest";
import { cropsRainMissed, isRainyDay, RAIN_CHANCE } from "./weather";

describe("StackAcres weather", () => {
  it("is deterministic for a farm and growing day", () => {
    expect(isRainyDay("farm-1", 42)).toBe(isRainyDay("farm-1", 42));
  });

  it("stays in the intended occasional range", () => {
    const rainy = Array.from({ length: 1000 }, (_, day) => isRainyDay("farm", day)).filter(Boolean).length;
    expect(rainy).toBeGreaterThan(100);
    expect(rainy).toBeLessThan(260);
    expect(RAIN_CHANCE).toBe(0.18);
  });

  it("names only the dry crops outdoors that the server already knows", () => {
    const unit = (id: string, state: "dry" | "working", housedIn: "greenhouse" | null = null) => ({ id, state, housedIn });
    const units = [unit("dry", "dry"), unit("wet", "working"), unit("glass", "dry", "greenhouse"), unit("guess", "dry")];
    expect(cropsRainMissed(units, (id) => id === "guess")).toEqual(["dry"]);
  });
});
