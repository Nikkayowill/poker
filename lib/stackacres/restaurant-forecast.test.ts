import { describe, expect, it } from "vitest";
import { STACKACRES_DAY_MS as DAY, STACKACRES_HOUR_MS as HOUR } from "./clock";
import { mulberry32 } from "@/lib/seeded-random";
import { newRestaurant, restaurantTillPay, settleRestaurant, type RestaurantState } from "./restaurant";
import { awayForecast, realWait } from "./restaurant-forecast";
import type { Venue } from "./restaurant-menu";
import { SERVICE, type RestaurantHire } from "./restaurant-shift";

const FROM = 1_000 * DAY + 5 * HOUR;
const COOK: RestaurantHire = { name: "omar", role: "cook" };
const CREW: RestaurantHire[] = [COOK, { name: "june", role: "host" }, { name: "rosa", role: "server" }];
const kitchen = (venue: Venue, over: Partial<RestaurantState> = {}): RestaurantState => ({
  ...newRestaurant("p1", FROM, venue), version: 0, staff: CREW, menu: { lunch: ["bread"], dinner: ["bread"] }, fridge: { flour: 300 }, ...over,
});

describe("awayForecast", () => {
  it.each(["restaurant", "bakery"] as const)("promises exactly what the %s's till then pays", (venue) => {
    const state = kitchen(venue);
    const forecast = awayForecast(state)!;
    expect(forecast.runsOut).toBe(true);
    const then = settleRestaurant(state, forecast.fedUntil);
    expect(then.shift.served).toBe(forecast.guests);
    expect(restaurantTillPay(then.till)).toBe(forecast.payThen);
    expect(settleRestaurant(state, forecast.fedUntil - HOUR).shift.served).toBeLessThan(forecast.guests);
    const full = settleRestaurant(state, FROM + SERVICE.tillDays * DAY);
    expect(full.shift.served).toBe(forecast.guests);
    expect(restaurantTillPay(full.till)).toBe(forecast.payWhenFull);
  });

  it("shows waiting past the last meal costing wages, and extra hands not feeding anyone extra", () => {
    const crew = awayForecast(kitchen("restaurant"))!;
    const cook = awayForecast(kitchen("restaurant", { staff: [COOK] }))!;
    expect(crew.payWhenFull).toBeLessThan(crew.payThen);
    expect(crew.guests).toBe(cook.guests);
    expect(crew.payWhenFull).toBeLessThan(cook.payWhenFull);
  });

  it("gives waits in real time", () => {
    expect([20_000, 60_000, 40 * 60_000, 60 * 60_000, 230 * 60_000].map(realWait)).toEqual([
      "about 1 real minute", "about 1 real minute", "about 40 real minutes", "about 1 real hour", "about 4 real hours",
    ]);
  });

  it("does not call food that outlasts the till gone", () => {
    expect(awayForecast(kitchen("restaurant", { fridge: { flour: 1e6 } }))).toMatchObject({ runsOut: false });
  });

  it("counts nobody with an empty fridge or no cook, and has nothing to say once the till is full", () => {
    expect(awayForecast(kitchen("restaurant", { fridge: {} }))).toMatchObject({ guests: 0, payThen: 0 });
    expect(awayForecast(kitchen("restaurant", { staff: [] }))).toMatchObject({ guests: 0 });
    expect(awayForecast(settleRestaurant(kitchen("restaurant"), FROM + SERVICE.tillDays * DAY))).toBeNull();
  });
});

describe("a kitchen's till, however often it is looked at", () => {
  it.each(["restaurant", "bakery"] as const)("pays the %s's owner the same for one long absence as for many short looks", (venue) => {
    for (const watched of [0, 12 * HOUR]) {
      for (let seed = 1; seed <= 6; seed++) {
        const random = mulberry32(seed);
        const base = kitchen(venue, { fridge: { flour: 5 + Math.floor(random() * 80) } });
        const start = { ...base, shift: { ...base.shift, presentUntil: watched && FROM + watched } };
        const end = FROM + Math.floor((1 + random() * 8) * DAY);
        const once = settleRestaurant(start, end);
        let often = start;
        for (let at = FROM; at < end; ) {
          at = Math.min(end, at + 1 + Math.floor(random() * 3 * HOUR));
          often = settleRestaurant(often, at);
        }
        expect(once.shift.served).toBeGreaterThan(0);
        expect([often.shift.served, often.shift.lost, often.till.takings]).toEqual([once.shift.served, once.shift.lost, once.till.takings]);
        expect(often.till.wages).toBeCloseTo(once.till.wages, 6);
      }
    }
  });
});
