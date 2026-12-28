import { describe, expect, it } from "vitest";
import { bakeryOrder, bakeryResult, caseSize, pourTime } from "./bakery";
import { STACKACRES_HOUR_MS } from "./clock";
import { newRestaurant, settleRestaurant } from "./restaurant";
import { BAKED_DISHES, dishPrice } from "./restaurant-menu";

describe("bakery orders", () => {
  const ticket = { dish: "cake", id: "1-lunch-2", guest: "rhea" } as const;
  const order = bakeryOrder(12, ticket);
  it.each(BAKED_DISHES)("keeps the %s recipe through a retry and accepts any decorating order", dish => {
    const retry = { ...ticket, dish, from: 999, step: "plate" };
    const original = bakeryOrder(12, { ...ticket, dish });
    expect(bakeryOrder(12, retry)).toEqual(original);
    const { mix, turn, pull, finish, marks } = original;
    expect(bakeryResult(original, "prep", [mix, pourTime(original)], 4000)?.score).toBe(1);
    expect(bakeryResult(original, "cook", [turn, pull], 9000)?.score).toBe(1);
    const dots = [...marks].reverse().flatMap(m => [m.x, m.y]);
    expect(bakeryResult(original, "plate", [finish, ...dots], 3000)?.score).toBe(1);
    expect(bakeryResult(original, "plate", [(finish+1)%3, ...dots], 3000)?.score).toBe(.65);
  });

  it("scores each ring once and rewards ingredient choice and timing independently", () => {
    const { x, y } = order.marks[0];
    const pile = order.marks.flatMap(() => [x, y]);
    expect(bakeryResult(order, "plate", [order.finish, ...pile], 3000)?.score).toBeCloseTo(.35 + .65 / 5);
    expect(bakeryResult(order, "prep", [order.mix, 10], 4000)?.score).toBe(.4);
    expect(bakeryResult(order, "cook", [0, order.pull], 9000)?.score).toBe(.65);
    expect(bakeryResult(order, "cook", [0, 9000], 9000)?.score).toBe(0);
  });

  it("rejects impossible times, malformed inputs and out of bounds toppings", () => {
    for (const input of [[], [3, 800], [1, 0], [-1, 1], [1, 3601], [0, 12.5]]) {
      expect(bakeryResult(order, "prep", input, 4000)).toBeNull();
    }
    for (const input of [[3500, 2500], [200, 9001], [0, 8000], [10, 400, 600]]) {
      expect(bakeryResult(order, "cook", input, 7000)).toBeNull();
    }
    for (const input of [[0, 30, 40], [0, ...order.marks.flatMap(() => [20, 181])], Array(99).fill(2)]) {
      expect(bakeryResult(order, "plate", input, 3000)).toBeNull();
    }
  });

  it("upgrades the tools without changing the recipe", () => {
    const mixer = bakeryOrder(12, ticket, 2);
    const oven = bakeryOrder(12, ticket, 4);
    const pour = [order.mix, pourTime(order) + 250];
    const tray = [order.turn + 550, order.pull + 450];
    expect(bakeryResult(order, "prep", pour, 4000)?.score).toBeLessThan(1);
    expect(bakeryResult(mixer, "prep", pour, 4000)?.score).toBe(1);
    expect(bakeryResult(mixer, "cook", tray, 9000)?.score).toBeLessThan(1);
    expect(bakeryResult(oven, "cook", tray, 9000)?.score).toBe(1);
    expect([caseSize(5),caseSize(6)]).toEqual([3,6]);
  });

  it.each([true, false])("sells each on-menu display item once, with player present = %s", present => {
    const state = newRestaurant("display", 0, "bakery");
    state.shift.display = [{ dish: "cake", mix: 1 }, { dish: "bread", mix: 0 }];
    if (present) state.shift.presentUntil = 11 * STACKACRES_HOUR_MS;
    const morning = settleRestaurant(state, 11 * STACKACRES_HOUR_MS);
    expect(morning.shift.display).toEqual([{ dish: "cake", mix: 1 }]);
    expect(state.shift.display).toHaveLength(2);
    expect(morning.till.takings).toBe(dishPrice("bread"));
    const evening = settleRestaurant(morning, 18 * STACKACRES_HOUR_MS);
    expect(evening.shift.display).toEqual([]);
    expect(evening.shift.served).toBe(2);
    expect(evening.till.takings).toBe(dishPrice("bread") + dishPrice("cake"));
  });
});
