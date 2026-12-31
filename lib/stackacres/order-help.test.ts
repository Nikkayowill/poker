import { describe, expect, it } from "vitest";
import { CONTRACT_RUNGS } from "./contracts";
import { orderHelp, orderProgress } from "./order-help";
import type { MachineItemId } from "./machine-items";

const order = (item: MachineItemId, quantity: number) => ({ item, quantity, status: "open" as const });

describe("help with an order", () => {
  it("says where a fish lies and when it bites", () => {
    expect(orderHelp(order("catfish", 2), {})).toBe("Need 2 more Catfish. Fish from shore at the Homestead lake or creek, or in the Far Field. Best near the bottom, day or night.");
  });

  it("counts what a dish is short of, for as many as are still to make", () => {
    expect(orderHelp(order("fish_fry", 4), { fish_fry: 1, bluegill: 5, flour: 9 })).toBe("Need 3 more Fish Fry. Make it at the Stew Pot. You're short of 4 Bluegill.");
    expect(orderHelp(order("fish_chowder", 1), { trout: 2, potato: 2, onion: 1 })).toBe("Need 1 more Fish Chowder. Make it at the Stew Pot. You have what it takes.");
    expect(orderHelp(order("stew", 2), {})).toContain("You're short of 4 Potatoes, 4 Carrots and 2 Onions.");
  });

  it("has something to say for every order there is, until it is filled", () => {
    for (const { item, quantity } of CONTRACT_RUNGS) {
      expect(orderHelp(order(item, quantity), {}), item).toMatch(/^Need \d+ more .+\. .+\.$/);
      expect(orderHelp(order(item, quantity), { [item]: quantity }), item).toBeNull();
    }
  });
});

describe("a catch or a kill the town is waiting on", () => {
  it("counts toward the order itself", () => {
    expect(orderProgress(order("bluegill", 4), "bluegill", { bluegill: 3 })).toBe("The town wants 4 Bluegill. You have 3.");
    expect(orderProgress(order("bluegill", 4), "bluegill", { bluegill: 4 })).toBe("The town wants 4 Bluegill, and you have them. Deliver on the Supply Board.");
  });

  it("counts toward a dish that needs it, and stops once the dish is made", () => {
    expect(orderProgress(order("fish_fry", 2), "bluegill", { bluegill: 4 })).toBe("The town wants 2 Fish Fry. That takes 6 Bluegill. You have 4.");
    expect(orderProgress(order("meat_pie", 1), "meat", { meat: 3 })).toContain("That takes 2 Game Meat, and you have enough.");
    expect(orderProgress(order("fish_fry", 2), "bluegill", { bluegill: 4, fish_fry: 2 })).toBeNull();
  });

  it("stays quiet about anything else", () => {
    expect(orderProgress(order("bluegill", 4), "perch", { perch: 9 })).toBeNull();
    expect(orderProgress(null, "bluegill", { bluegill: 9 })).toBeNull();
    expect(orderProgress({ ...order("bluegill", 4), status: "open" as const }, "koi", {})).toBeNull();
  });
});
