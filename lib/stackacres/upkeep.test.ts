import { describe, expect, it } from "vitest";
import {
  STACKACRES_UPKEEP_EXPONENT,
  STACKACRES_UPKEEP_FREE_PLOTS,
  stackacresUpkeepDue,
  stackacresUpkeepFee,
  upkeepState,
} from "./upkeep";
import { ACRE_UPKEEP_GOLD } from "./acres";
import { STACKACRES_BASE_CAP, STACKACRES_MAX_EXTRA_CAP, STACKACRES_STOCK } from "./catalogue";

const MAX_PLOTS = STACKACRES_STOCK.length * (STACKACRES_BASE_CAP + STACKACRES_MAX_EXTRA_CAP);

describe("stackacresUpkeepFee", () => {
  it("charges nothing up to and including the free base", () => {
    for (let plots = 0; plots <= STACKACRES_UPKEEP_FREE_PLOTS; plots += 1) {
      expect(stackacresUpkeepFee(plots)).toBe(0);
    }
    expect(stackacresUpkeepFee(-3)).toBe(0);
    expect(stackacresUpkeepFee(Number.NaN)).toBe(0);
  });

  it("rises with every plot after that, and never falls", () => {
    let previous = 0;
    for (let plots = STACKACRES_UPKEEP_FREE_PLOTS + 1; plots <= MAX_PLOTS; plots += 1) {
      const fee = stackacresUpkeepFee(plots);
      expect(fee).toBeGreaterThan(previous);
      expect(Number.isInteger(fee)).toBe(true);
      previous = fee;
    }
  });

  it("grows FASTER than the land it is charged against", () => {
    const step = (plots: number) => stackacresUpkeepFee(plots) - stackacresUpkeepFee(plots - 1);
    expect(step(MAX_PLOTS)).toBeGreaterThan(step(STACKACRES_UPKEEP_FREE_PLOTS + 2));
    expect(STACKACRES_UPKEEP_EXPONENT).toBeGreaterThan(1);
  });

});

describe("stackacresUpkeepDue", () => {
  it("subtracts what today already paid", () => {
    const fee = stackacresUpkeepFee(8);
    expect(stackacresUpkeepDue(8, 0)).toBe(fee);
    expect(stackacresUpkeepDue(8, 50)).toBe(fee - 50);
    expect(stackacresUpkeepDue(8, fee)).toBe(0);
  });

  it("never goes negative when an estate shrinks after being billed", () => {
    // Billed for eight plots this morning, retired down to four this afternoon.
    expect(stackacresUpkeepDue(4, stackacresUpkeepFee(8))).toBe(0);
  });
});

describe("upkeepState", () => {
  it("clamps a total that somehow reads over the bill", () => {
    const state = upkeepState(5, 999_999);
    expect(state.due).toBe(0);
    expect(state.paidToday).toBe(state.fee);
  });
});

describe("acres on the bill", () => {
  it("adds a flat fee per bought acre, even on a farm with no chargeable plots", () => {
    expect(stackacresUpkeepFee(0, 3)).toBe(3 * ACRE_UPKEEP_GOLD);
    expect(stackacresUpkeepFee(STACKACRES_UPKEEP_FREE_PLOTS, 1)).toBe(ACRE_UPKEEP_GOLD);
  });

  it("stacks on the plot curve instead of replacing it", () => {
    expect(stackacresUpkeepFee(9, 2)).toBe(stackacresUpkeepFee(9) + 2 * ACRE_UPKEEP_GOLD);
  });
});
