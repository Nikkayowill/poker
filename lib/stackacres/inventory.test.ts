import { describe, expect, it } from "vitest";
import {
  addToInventory,
  emptyInventory,
  hasEnough,
  removeFromInventory,
} from "./inventory";

describe("addToInventory", () => {
  it("adds onto an existing quantity without touching other items", () => {
    const inventory = { wheat: 2, flour: 1 };
    expect(addToInventory(inventory, "wheat", 3)).toEqual({ wheat: 5, flour: 1 });
  });
});

describe("removeFromInventory", () => {
  it("subtracts when there is enough", () => {
    expect(removeFromInventory({ wheat: 5 }, "wheat", 3)).toEqual({ wheat: 2 });
  });

  it("returns null rather than going negative", () => {
    expect(removeFromInventory({ wheat: 2 }, "wheat", 3)).toBeNull();
    expect(removeFromInventory(emptyInventory(), "wheat", 1)).toBeNull();
  });
});

describe("hasEnough", () => {
  it("matches removeFromInventory's own boundary exactly", () => {
    expect(hasEnough({ wheat: 3 }, "wheat", 3)).toBe(true);
    expect(hasEnough({ wheat: 2 }, "wheat", 3)).toBe(false);
  });
});
