import { describe, expect, it } from "vitest";
import {
  AGING_TIERS,
  agedGoldValue,
  toVatContainer,
  vatTierForElapsed,
} from "./aging";

describe("vatTierForElapsed", () => {
  it("is null before the first tier's duration elapses", () => {
    expect(vatTierForElapsed(0)).toBeNull();
    expect(vatTierForElapsed(AGING_TIERS[0].durationMs - 1)).toBeNull();
  });

  it("reaches each tier the instant its duration elapses, and stays there until the next", () => {
    expect(vatTierForElapsed(AGING_TIERS[0].durationMs)?.tier).toBe(1);
    expect(vatTierForElapsed(AGING_TIERS[1].durationMs - 1)?.tier).toBe(1);
    expect(vatTierForElapsed(AGING_TIERS[1].durationMs)?.tier).toBe(2);
    expect(vatTierForElapsed(AGING_TIERS[2].durationMs)?.tier).toBe(3);
  });

  it("never overflows past the final tier -- aged well past it still reads as tier 3", () => {
    expect(vatTierForElapsed(AGING_TIERS[2].durationMs * 100)?.tier).toBe(3);
  });
});

describe("agedGoldValue", () => {
  it("scales the batch's base value by exactly the tier's multiplier", () => {
    expect(agedGoldValue(1000, AGING_TIERS[0])).toBe(1500);
    expect(agedGoldValue(1000, AGING_TIERS[1])).toBe(2000);
    expect(agedGoldValue(1000, AGING_TIERS[2])).toBe(3000);
  });

  it("rounds to the nearest Gold", () => {
    expect(agedGoldValue(333, AGING_TIERS[0])).toBe(Math.round(333 * 1.5));
  });
});

describe("toVatContainer", () => {
  const machine = { id: "vat-1" };

  it("is empty with nothing collectible when no manifest is sealed", () => {
    const snap = toVatContainer(machine, null, new Date());
    expect(snap.status).toBe("empty");
    expect(snap.manifest).toBeNull();
    expect(snap.collectibleGoldValue).toBe(0);
    expect(snap.maxGoldValue).toBe(0);
  });
});

