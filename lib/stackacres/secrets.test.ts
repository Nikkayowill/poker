import { describe, expect, it } from "vitest";
import {
  HIDDEN_ZONES,
  STACKACRES_DICE_CRIT_BONUS,
  STACKACRES_DICE_UPKEEP_WIPE,
  effectiveCritChance,
  nextUpkeepPaidAfterDiceTrade,
  rollSecretDiscovery,
  secretZoneAttemptKey,
} from "./secrets";

describe("rollSecretDiscovery", () => {
  it("hits when the roll clears the zone's own chance", () => {
    const zone = HIDDEN_ZONES[0];
    expect(rollSecretDiscovery(zone, () => 0)).toBe("lucky_poker_dice");
    expect(rollSecretDiscovery(zone, () => zone.discoveryChance - 0.0001)).toBe("lucky_poker_dice");
  });
});

describe("effectiveCritChance", () => {
  it("adds the dice bonus when armed", () => {
    expect(effectiveCritChance(0, true)).toBeCloseTo(STACKACRES_DICE_CRIT_BONUS, 10);
    expect(effectiveCritChance(0.12, true)).toBeCloseTo(0.12 + STACKACRES_DICE_CRIT_BONUS, 10);
  });

  it("clamps at 1 rather than exceeding certainty", () => {
    expect(effectiveCritChance(0.95, true)).toBe(1);
    expect(effectiveCritChance(1, true)).toBe(1);
  });
});

describe("nextUpkeepPaidAfterDiceTrade", () => {
  it("raises paidToday by the wipe amount, clamped at the fee", () => {
    expect(nextUpkeepPaidAfterDiceTrade(0, 100_000)).toBe(STACKACRES_DICE_UPKEEP_WIPE);
    expect(nextUpkeepPaidAfterDiceTrade(1_000, 100_000)).toBe(1_000 + STACKACRES_DICE_UPKEEP_WIPE);
  });

  it("clamps exactly at the fee when the wipe would overshoot it", () => {
    expect(nextUpkeepPaidAfterDiceTrade(0, 1_000)).toBe(1_000);
    expect(nextUpkeepPaidAfterDiceTrade(999, 1_000)).toBe(1_000);
  });

  it("treats a negative paidToday as zero rather than subtracting further", () => {
    expect(nextUpkeepPaidAfterDiceTrade(-500, 100_000)).toBe(STACKACRES_DICE_UPKEEP_WIPE);
  });
});

describe("ledger keys", () => {
  it("builds a stable, zone-and-day-scoped attempt key", () => {
    expect(secretZoneAttemptKey("wishing-well", "2026-09-04")).toBe(
      "secret-attempt:wishing-well:2026-09-04",
    );
    expect(secretZoneAttemptKey("loose-board", "2026-09-04")).not.toBe(
      secretZoneAttemptKey("wishing-well", "2026-09-04"),
    );
    expect(secretZoneAttemptKey("wishing-well", "2026-09-05")).not.toBe(
      secretZoneAttemptKey("wishing-well", "2026-09-04"),
    );
  });
});
