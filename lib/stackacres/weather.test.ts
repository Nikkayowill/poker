import { describe, expect, it } from "vitest";
import { cropsRainMissed, isRainyDay } from "./weather";

describe("StackAcres weather", () => {
  it("is deterministic for a farm and growing day", () => {
    expect(isRainyDay("farm-1", 42)).toBe(isRainyDay("farm-1", 42));
  });

  it("names only the dry crops outdoors that the server already knows", () => {
    const unit = (id: string, state: "dry" | "working", housedIn: "greenhouse" | null = null) => ({ id, state, housedIn });
    const units = [unit("dry", "dry"), unit("wet", "working"), unit("glass", "dry", "greenhouse"), unit("guess", "dry")];
    expect(cropsRainMissed(units, (id) => id === "guess")).toEqual(["dry"]);
  });
});
