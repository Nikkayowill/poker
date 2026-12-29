import { describe, expect, it } from "vitest";
import { STACKACRES_DAY_MS } from "./clock";
import { newRestaurant, nextPaidOrder } from "./restaurant";
import { EXPRESS_MS, guestRequest, platingHints, recordDelivery, review } from "./restaurant-chef";
import { cookScore, FINISH, finishTarget, HEAT, heatStep, heatTarget, plateOrder, platingScore, SECONDARY, turnTimes } from "./restaurant-cooking";
import { restaurantPlan } from "./restaurant-layout";
import { DISH_IDS } from "./restaurant-menu";
import { MAX_PAID_ORDERS, ticketFor, type Ticket } from "./restaurant-shift";

const order: Ticket = {
  id: "one", seat: "chair-1", guest: "mabel", dish: "stew", step: "eat", by: null, from: 5000,
  orderedAt: 0, until: null, scores: { prep: .85, cook: .85, plate: .85 },
};

describe("restaurant reviews", () => {
  it("rotates every house dish through paid work without exceeding the daily limit", () => {
    const state = newRestaurant("chef", 0);
    const dishes = new Set<string>();
    for (const day of [0, 1]) {
      for (let orders = 0; orders < MAX_PAID_ORDERS; orders++) {
        state.shift.employee = { day, orders };
        dishes.add(nextPaidOrder(state, day * STACKACRES_DAY_MS)!.dish);
      }
      state.shift.employee = { day, orders: MAX_PAID_ORDERS };
      expect(nextPaidOrder(state, day * STACKACRES_DAY_MS)).toBeNull();
    }
    expect(dishes).toEqual(new Set(DISH_IDS));
  });

  it("can prioritize a later order without bypassing an occupied stove", () => {
    const plan = restaurantPlan(newRestaurant("chef", 0).layout);
    const first = { ...order, step: "cook" as const };
    const other = { ...first, id: "two" };
    expect(ticketFor([first, other], "cook", plan, other.id)).toBe(other);
    expect(ticketFor([first, other], "cook", plan, "gone")).toBe(first);
    expect(ticketFor([{ ...first, by: "omar" }, other], "cook", plan, other.id)?.id).toBe(first.id);
  });

  it("awards individual stars at the boundary and keeps mastery when a streak breaks", () => {
    expect(review(order, EXPRESS_MS).stars).toBe(3);
    const normal = { ...order, scores: { ...order.scores, [guestRequest(order.guest)]: .84 } };
    expect(review(normal, EXPRESS_MS + 1).stars).toBe(1);
    const first = recordDelivery(undefined, order, EXPRESS_MS);
    const second = recordDelivery(first, normal, EXPRESS_MS);
    expect(platingHints(first, "bread")).toBe(0);
    expect(platingHints(second, "bread")).toBe(1);
    const broken = recordDelivery(second, normal, EXPRESS_MS + 1);
    expect(broken).toMatchObject({ streak: 0, longest: 2, best: { stew: 3 } });
    expect(platingHints(broken, "bread")).toBe(0);
    expect(platingHints(broken, "stew")).toBe(2);
  });

  it("matches the percentages the diner sees at both star thresholds", () => {
    const scores = { prep: .55, cook: .55, plate: .55, [guestRequest(order.guest)]: .849 };
    expect(review({ ...order, scores }, EXPRESS_MS).stars).toBe(3);
    expect(review({ ...order, scores: { ...scores, [guestRequest(order.guest)]: .83 } }, EXPRESS_MS).stars).toBe(1);
  });

  it("allows banking the plate or recovering two misplaced pieces with a perfect finish", () => {
    for (let seed = 0; seed < 40; seed++) {
      const correct = plateOrder(seed);
      const [a, b, c, d] = correct;
      const center = Math.round(FINISH.passMs * finishTarget(seed));
      expect(cookScore("plate", seed, correct, "stew")).toBe(1); // farmhouse
      expect(cookScore("plate", seed, correct, "stew", true)).toBe(.8);
      expect(platingScore(seed, [b, a, c, d, center])).toBe(1);
      expect(platingScore(seed, [...correct, 0])).toBeCloseTo(.6);
      expect(platingScore(seed, [a, a, a, a, center])).toBe(0);
      expect(platingScore(seed, [...correct, center, center])).toBe(0);
      expect(platingScore(seed, [...correct, FINISH.lengthMs + 1])).toBe(0);
    }
  });

  it("can earn the request mark on every heat curve within the allowed inputs", () => {
    for (const dish of DISH_IDS) for (let seed = 1; seed <= 20; seed++) {
      let level = .3;
      let held = false;
      const inputs: number[] = [];
      for (let ms = 0; ms < HEAT.lengthMs; ms += HEAT.stepMs) {
        const want: boolean = level < heatTarget(seed, ms, dish) + (held ? .05 : -.05);
        if (held !== want) inputs.push(ms);
        held = want;
        level = heatStep(level, held);
      }
      inputs.push(...turnTimes(seed).map(ms => SECONDARY + ms));
      expect(inputs.length).toBeLessThanOrEqual(64);
      expect(cookScore("cook", seed, inputs, dish, true)).toBeGreaterThan(.85);
    }
  });
});
