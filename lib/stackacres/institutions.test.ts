import { describe, expect, it } from "vitest";
import { communitySupplyFrom } from "./institutions";

describe("community totals", () => {
  it("adds up units per institution from filled orders", () => {
    expect(
      communitySupplyFrom([
        { item: "flour", quantity: 4 },
        { item: "stew", quantity: 2 },
        { item: "trout", quantity: 3 },
        { item: "wool_blanket", quantity: 1 },
      ]),
    ).toEqual({ grocery: 7, shelter: 3 });
  });
});
