import { describe, expect, it } from "vitest";
import { CROP_FULL_PAY_GOLD, cropPayNote, cropSaleGold } from "./crop-pay";

const NOW = new Date("2026-12-30T19:00:00Z");

describe("what the counters pay for crops", () => {
  it("pays in full up to the line, then 60%", () => {
    expect(cropSaleGold(44, 100, 0)).toBe(4_400);
    expect(cropSaleGold(44, 100, CROP_FULL_PAY_GOLD)).toBe(2_640);
    // Ten at full price reach the line, the other ten are past it.
    expect(cropSaleGold(25, 20, CROP_FULL_PAY_GOLD - 250)).toBe(250 + 150);
  });

  it("never pays nothing, and never pays more for selling one at a time", () => {
    expect(cropSaleGold(1, 1, CROP_FULL_PAY_GOLD)).toBe(1);
    let sold = CROP_FULL_PAY_GOLD - 100;
    let oneByOne = 0;
    for (let i = 0; i < 50; i += 1) {
      const paid = cropSaleGold(44, 1, sold);
      sold += paid;
      oneByOne += paid;
    }
    expect(oneByOne).toBeLessThanOrEqual(cropSaleGold(44, 50, CROP_FULL_PAY_GOLD - 100));
  });

  it("speaks up only once the line is near", () => {
    expect(cropPayNote(1_000, 2_000, NOW)).toBeNull();
    expect(cropPayNote(1_000, 60_000, NOW)).toContain("first 50,000 Gold of crops each real day, on all your farms together, then 60%");
    expect(cropPayNote(30_000, 10, NOW)).toContain("You've sold 30,000 today");
    expect(cropPayNote(50_000, 10, NOW)).toContain("Full price is back in about 5 real hours");
  });
});
