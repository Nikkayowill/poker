import { describe, expect, it } from "vitest";
import { buildCost, buildShortfall } from "./build-cost";

describe("buildCost", () => {
  it("counts Gold and every material the machine spends", () => {
    const cost = buildCost("mill", 700, { wood: 6 });
    expect(cost.lines).toEqual([
      { label: "Gold", have: 700, need: 600, met: true, source: "Sell your harvest in town. Sell grain at the Grain Elevator and other goods at your booth" },
      { label: "Wood", have: 6, need: 15, met: false, source: "Chop the trees on the Homestead" },
    ]);
    expect(cost.affordable).toBe(false);
  });

  it("is affordable only when every line is met", () => {
    expect(buildCost("mill", 600, { wood: 15 }).affordable).toBe(true);
    expect(buildCost("mill", 599, { wood: 15 }).affordable).toBe(false);
    expect(buildCost("mill", 600, { wood: 14 }).affordable).toBe(false);
  });

  it("reads a missing inventory entry as none, not as enough", () => {
    expect(buildCost("feed_silo", 99_999, {}).affordable).toBe(false);
  });
});

describe("buildShortfall", () => {
  it("names both when Gold and material are short", () => {
    expect(buildShortfall(buildCost("mill", 0, {}))).toBe(
      "You need 600 more Gold and 15 more Wood. Sell your harvest in town. Sell grain at the Grain Elevator and other goods at your booth. Chop the trees on the Homestead.",
    );
  });
});
