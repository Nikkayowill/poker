import { describe, expect, it } from "vitest";
import {
  goldTickerValue,
} from "./juice";

describe("goldTickerValue", () => {
  it("starts at nothing and lands exactly on the payout", () => {
    expect(goldTickerValue(4200, 0)).toBe(0);
    expect(goldTickerValue(4200, 1)).toBe(4200);
    expect(goldTickerValue(4200, 1.5)).toBe(4200);
  });
});
