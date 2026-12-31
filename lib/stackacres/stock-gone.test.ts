import { describe, expect, it } from "vitest";
import { goneSince, marketSeen } from "./stock-gone";

describe("what sold since the last look", () => {
  it("names what left, most first, and only that", () => {
    expect(goneSince({ cake: 2, bread: 6, meat_pie: 1 }, { bread: 2, meat_pie: 1 })).toBe("4 Bread and 2 Cakes");
    expect(goneSince({ bread: 2 }, { bread: 5 })).toBeNull();
    expect(goneSince({}, { bread: 5 })).toBeNull();
  });

  it("counts the rest once four kinds are named", () => {
    expect(goneSince({ corn: 50, carrot: 40, eggs: 30, bread: 20, cloth: 3, cake: 2 }, {})).toBe("50 Corn, 40 Carrots, 30 Eggs, 20 Bread and 5 other goods");
  });

  it("counts a paid order as it arrives", () => {
    const pending = [{ crop: "corn" as const, region: "valley" as const, quantity: 12, arrival: 2, cost: 10 }];
    const seen = marketSeen({ stock: { corn: 5, eggs: 3 }, supply: { pending, automatic: [], day: 1, spent: 10 } });
    // The order has come and 10 of the 17 have sold. On its own the stock went up.
    const arrived = marketSeen({ stock: { corn: 7, eggs: 3 }, supply: { pending: [], automatic: [], day: 2, spent: 10 } });
    expect(goneSince(seen, arrived)).toBe("10 Corn");
    // Still on the road: it has not sold.
    expect(goneSince(seen, marketSeen({ stock: { corn: 5, eggs: 3 }, supply: { pending, automatic: [], day: 1, spent: 10 } }))).toBeNull();
  });

  it("claims nothing for a crop that reorders itself", () => {
    const automatic = [{ crop: "corn" as const, region: "valley" as const, quantity: 12 }];
    const seen = marketSeen({ stock: { corn: 5, eggs: 3 }, supply: { pending: [], automatic, day: 1, spent: 0 } });
    const saved = JSON.parse(JSON.stringify(seen));
    expect(goneSince(saved, {})).toBe("3 Eggs");
    // Reordering switched on from another device, after this one last looked.
    expect(goneSince({ corn: 50, eggs: 3 }, seen)).toBeNull();
  });
});
