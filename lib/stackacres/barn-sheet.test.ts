import { describe, expect, it } from "vitest";
import { cantFeedLine, penLines, plainFeedLine } from "./barn-sheet";

describe("the barn sheet", () => {
  it("says how full each pen is, for the kinds that live here", () => {
    const units = [{ stock: "hen" as const }, { stock: "hen" as const }, { stock: "pig" as const }];
    expect(penLines(units, { hen: 1 }, false)).toEqual(["Hens 2 of 4", "Sheep 1 of 3"]);
    expect(penLines(units, {}, true)).toEqual(["Hens 2 of 5", "Sheep 1 of 5"]);
  });

  it("says what is missing when a hungry one can't be fed", () => {
    expect(cantFeedLine("pig", {}, 5)).toBe("No straw. Harvest Wheat.");
    expect(cantFeedLine("pig", { straw: 1 }, 0)).toBe("Out of feed. Iris sells it at the general store.");
    expect(cantFeedLine("pig", { straw: 1 }, 1)).toBeNull();
    expect(cantFeedLine("hen", { wheat: 1 }, 0)).toBeNull();
  });

  it("warns that plain feed won't fatten, only while there is nothing better", () => {
    expect(plainFeedLine("hog", {}, 5)).toContain("adds no weight");
    expect(plainFeedLine("steer", { corn: 5 }, 5)).toContain("Grind Corn into Cattle Feed");
    expect(plainFeedLine("hog", { corn: 1 }, 5)).toBeNull();
    expect(plainFeedLine("hog", {}, 0)).toBeNull();
    expect(plainFeedLine("hen", {}, 5)).toBeNull();
  });
});
