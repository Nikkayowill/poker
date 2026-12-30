import { describe, expect, it } from "vitest";
import { PROFILES } from "./profiles";
import { authoritativePrices } from "./prices";
import { simulate } from "./simulate";
import { influenceRows, orderRows, ordersUntil, repairRows } from "./town";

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
