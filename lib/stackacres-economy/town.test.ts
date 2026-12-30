import { describe, expect, it } from "vitest";
import { PROFILES } from "./profiles";
import { authoritativePrices } from "./prices";
import { sellCrops, simulate } from "./simulate";
import { busRows, influenceRows, orderRows, ordersUntil, repairRows } from "./town";

const prices = authoritativePrices();

describe("the town in the economy model", () => {
  it("finds every Supply Board order paying more than a town buyer", () => {
    for (const order of orderRows(prices)) expect(order.extra, `${order.quantity} ${order.item}`).toBeGreaterThan(0);
  });

  it("adds up what each place costs to restore", () => {
    const last = repairRows(prices).filter((r) => r.stage === 3);
    expect(last.map((r) => r.goldSoFar)).toEqual([31_000, 31_000, 31_000, 31_000]);
  });

  it("never reaches the chapel repair without somewhere to cook a meal", () => {
    const eight = (sums: { shelter: number }) => sums.shelter >= 8;
    expect(ordersUntil(["mill", "oven", "counter"], eight, 2)).toBeNull();
    expect(ordersUntil(["stew_pot"], eight)).toBeLessThan(10);
  });

  it("adds a quarter of the goods for a full truck, more on a bigger farm", () => {
    const rows = busRows();
    for (const [i, row] of rows.entries()) {
      expect(row.bonus / row.goodsWorth, row.farm).toBeCloseTo(0.25, 2);
      expect(row.influence).toBe(45);
      // Every third farm day is 45 real minutes.
      expect(row.bonusPerHour).toBeCloseTo((row.bonus * 4) / 3);
      if (i > 0) expect(row.bonus).toBeGreaterThan(rows[i - 1].bonus);
    }
  });

  it("asks for more orders at each Influence tier, for a bigger saving", () => {
    const rows = influenceRows(prices);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].orders).toBeGreaterThan(rows[i - 1].orders);
      expect(rows[i].feedSavedPerDay).toBeGreaterThan(rows[i - 1].feedSavedPerDay);
    }
  });

  it("sells no home before the chapel is repaired, and every player who wants one can get there", () => {
    for (const profile of PROFILES.filter((p) => p.goals.some((g) => g.kind === "home"))) {
      const run = simulate({ profile, farmDays: 365, seed: 1, startGold: 1_000_000, prices });
      const bought = run.bought.map((b) => b.purchase);
      const chapel = bought.indexOf("Chapel, first repair");
      const home = bought.findIndex((name) => /city home/.test(name));
      expect(chapel, profile.id).toBeGreaterThanOrEqual(0);
      expect(home, profile.id).toBeGreaterThan(chapel);
      expect(run.town.shelter).toBeGreaterThanOrEqual(8);
    }
  });
});

describe("the what-if limit on crop Gold", () => {
  const rule = (full: number, share: number) => ({ ...prices, "rule.cropFullGold": full, "rule.cropShareAfter": share });

  it("is off, so today's figures are untouched", () => {
    expect(sellCrops(1_000, 44, 24, 0, prices)).toEqual({ units: 1_000, gold: 44_000 });
  });

  it("pays in full up to the line and a share after it, counting what was sold before", () => {
    expect(sellCrops(1_000, 10, 1, 0, rule(4_000, 0.5))).toEqual({ units: 1_000, gold: 7_000 });
    expect(sellCrops(1_000, 10, 1, 3_000, rule(4_000, 0.5))).toEqual({ units: 1_000, gold: 5_500 });
  });

  it("stops at the line where the lower price would not cover the seed", () => {
    expect(sellCrops(1_000, 10, 6, 0, rule(4_000, 0.5))).toEqual({ units: 400, gold: 4_000 });
  });
});
