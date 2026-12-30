import { describe, expect, it } from "vitest";
import { stackacresUpkeepDue, stackacresUpkeepFee, upkeepState } from "./upkeep";
import { ACRE_UPKEEP_GOLD } from "./acres";

describe("stackacresUpkeepFee", () => {
  it("charges the same for every bought acre, and nothing without one", () => {
    expect([0, 1, 5].map(stackacresUpkeepFee)).toEqual([0, ACRE_UPKEEP_GOLD, 5 * ACRE_UPKEEP_GOLD]);
    expect(stackacresUpkeepFee(-3)).toBe(0);
    expect(stackacresUpkeepFee(Number.NaN)).toBe(0);
  });
});

describe("stackacresUpkeepDue", () => {
  it("subtracts what today already paid", () => {
    const fee = stackacresUpkeepFee(4);
    expect(stackacresUpkeepDue(4, 0)).toBe(fee);
    expect(stackacresUpkeepDue(4, 50)).toBe(fee - 50);
    expect(stackacresUpkeepDue(4, fee)).toBe(0);
  });

  it("owes nothing more when today was already paid at a higher fee", () => {
    expect(stackacresUpkeepDue(1, stackacresUpkeepFee(4))).toBe(0);
  });
});

describe("upkeepState", () => {
  it("clamps a total that somehow reads over the bill", () => {
    const state = upkeepState(5, 999_999);
    expect(state.due).toBe(0);
    expect(state.paidToday).toBe(state.fee);
  });
});
