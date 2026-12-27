import { describe, expect, it } from "vitest";
import { buildCost, buildShortfall } from "./build-cost";

describe("buildCost", () => {
  it("counts Gold and every material the machine spends", () => {
    const cost = buildCost("mill", 500, { wood: 6 });
    expect(cost.lines).toEqual([
      { label: "Gold", have: 500, need: 200, met: true, source: "Sell your harvest in town. The grain elevator buys grain and the general store buys the rest" },
      { label: "Wood", have: 6, need: 15, met: false, source: "Chop the trees by the workshop and the house" },
    ]);
    expect(cost.affordable).toBe(false);
  });

  it("is affordable only when every line is met", () => {
    expect(buildCost("mill", 200, { wood: 15 }).affordable).toBe(true);
    expect(buildCost("mill", 199, { wood: 15 }).affordable).toBe(false);
    expect(buildCost("mill", 200, { wood: 14 }).affordable).toBe(false);
  });

  it("reads a missing inventory entry as none, not as enough", () => {
    expect(buildCost("feed_silo", 99_999, {}).affordable).toBe(false);
  });
});

describe("buildShortfall", () => {
  it("names both when Gold and material are short", () => {
    expect(buildShortfall(buildCost("mill", 0, {}))).toBe(
      "You need 200 more Gold and 15 more Wood. Sell your harvest in town. The grain elevator buys grain and the general store buys the rest. Chop the trees by the workshop and the house.",
    );
  });
});
