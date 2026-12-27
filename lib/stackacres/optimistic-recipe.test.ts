import { describe, expect, it } from "vitest";
import { applyRecipeOptimistically } from "./optimistic-recipe";

describe("applyRecipeOptimistically", () => {
  it("scales a multi-input recipe by the batch count, and rolls back to the same shelf", () => {
    const before = { eggs: 9, milk: 4, flour: 3 };
    const result = applyRecipeOptimistically(before, "cake", 3);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.next).toEqual({ eggs: 3, milk: 1, flour: 0, cake: 3 });
    expect(result.rollback()).toEqual(before);
  });

  it("refuses a stack the shelf cannot feed and says how short it is", () => {
    const result = applyRecipeOptimistically({ milk: 7 }, "cheese", 3);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result).toMatchObject({ item: "milk", shortfall: 2 });
  });

  it("refuses a multi-input recipe on the first short input and changes nothing", () => {
    const before = { eggs: 2, milk: 1 };
    const result = applyRecipeOptimistically(before, "cake");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.item).toBe("flour");
    expect(result.shortfall).toBe(1);
    expect(before).toEqual({ eggs: 2, milk: 1 });
  });

  it("never mutates the inventory it was handed", () => {
    const before = { milk: 10 };
    const result = applyRecipeOptimistically(before, "cheese");
    expect(before).toEqual({ milk: 10 });
    if (result.ok) result.rollback();
    expect(before).toEqual({ milk: 10 });
  });

  it("rolls back to the pre-tap snapshot, not to an undo of the delta", () => {
    const before = { milk: 10, cheese: 2 };
    const result = applyRecipeOptimistically(before, "cheese");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rollback()).toEqual(before);
    expect(result.rollback()).toEqual(before);
  });
});
