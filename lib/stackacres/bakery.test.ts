import { describe, expect, it } from "vitest";
import { STORE_SHOPPERS } from "@/lib/stackacres-td/store-cast";
import { POUR_MS, BAKERY_PANTRY, bakeryAssembly, matchesBakeryRecipe, bakeryOrder, bakeryResult, caseSize, pourTime, recordBakeryVisit } from "./bakery";
import { bakeryReaction, mixPrompt } from "./bakery-dialogue";
import { STACKACRES_HOUR_MS } from "./clock";
import { newRestaurant, restaurantTillPay, settleRestaurant } from "./restaurant";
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
    expect(morning.shift.caseSales).toEqual({ count: 1, takings: dishPrice("bread") });
    const evening = settleRestaurant(morning, 18 * STACKACRES_HOUR_MS);
    expect(evening.shift.display).toEqual([]);
    expect(evening.shift.served).toBe(2);
    expect(evening.till.takings).toBe(dishPrice("bread") + dishPrice("cake"));
    expect(evening.shift.caseSales).toEqual({ count: 2, takings: evening.till.takings });
    expect(morning.shift.caseSales?.count).toBe(1);
  });

  it("keeps a cook's bread and wages separate from prepared pickups", () => {
    const state = newRestaurant("staffed", 0, "bakery");
    state.staff = [{ name: "omar", role: "cook" }];
    state.shift.display = [{ dish: "bread", mix: 1 }];
    state.fridge.flour = 2;
    const after = settleRestaurant(state, 11 * STACKACRES_HOUR_MS);
    expect(after.shift.served).toBe(3);
    expect(after.shift.caseSales).toEqual({ count: 1, takings: dishPrice("bread") });
    expect(after.fridge).toEqual({});
    expect(after.till.takings).toBeGreaterThanOrEqual(3 * dishPrice("bread"));
    expect(after.till.wages).toBeGreaterThan(0);
    expect(restaurantTillPay(after.till)).toBe(after.till.takings - Math.ceil(after.till.wages));
  });

  it("never infers the source of earlier sales in a legacy till", () => {
    const state = newRestaurant("legacy", 0, "bakery");
    delete state.shift.caseSales;
    state.shift.served = 1;
    state.till.takings = 45;
    state.shift.display = [{ dish: "bread", mix: 0 }];
    const after = settleRestaurant(state, 11 * STACKACRES_HOUR_MS);
    expect(after.till.takings).toBe(45 + dishPrice("bread"));
    expect(after.shift.caseSales).toBeUndefined();
  });
});

describe("bakery regulars", () => {
  const ticket = { dish: "bread", id: "work-28-0", guest: "maya" } as const;
  const order = bakeryOrder(912, ticket);
  const { mix, finish, pull, turn } = order;
  const bake = { mix, finish, pull, turn, pour: pourTime(order) };

  it("remembers the actual mix per guest without growing a log of every order", () => {
    const flavour = order.mixes[mix].toLowerCase();
    expect(mixPrompt(order)).toContain("slip");
    const first = recordBakeryVisit(undefined, { ...ticket, bake });
    const other = recordBakeryVisit(first, { ...ticket, guest: "nell" });
    const different = (mix + 1) % 3;
    const again = recordBakeryVisit(other, { ...ticket, bake: { mix: different } });
    expect(again).toHaveLength(2);
    expect(again[0]).toMatchObject({ guest: "nell", visits: 1 });
    expect(again[1]).toMatchObject({ guest: "maya", mix: different, visits: 2 });
    expect(mixPrompt(order, first[0])).toContain(`same ${flavour}`);
    expect(mixPrompt(order, again[1])).toContain(`try ${flavour}`);
    expect(mixPrompt(order, { ...first[0], dish: "pot_pie" })).toContain(`try ${flavour}`);
    expect(mixPrompt(order, { ...first[0], mix: undefined })).toContain(flavour);
  });

  it("gives every guest a distinct line for a perfect bake", () => {
    const lines = STORE_SHOPPERS.map(guest => bakeryReaction({ ...order, guest }, { bake, scores: { prep: 1, cook: 1, plate: 1 } }));
    expect(new Set(lines).size).toBe(STORE_SHOPPERS.length);
    expect(Math.max(...lines.map(line => line.length))).toBeLessThanOrEqual(55);
  });

  it("uses the weakest scored station instead of an overall tip threshold", () => {
    const ask = (change: Partial<typeof bake>, scores = { prep: 1, cook: 1, plate: 1 }) =>
      bakeryReaction(order, { bake: { ...bake, ...change }, scores });
    expect(ask({})).toContain("baker");
    expect(ask({ pour: 1 }, { prep: .4, cook: .6, plate: 1 })).toContain("more");
    expect(ask({ pour: 3500 }, { prep: .4, cook: .6, plate: 1 })).toContain("less");
    expect(ask({ pull: 9000 }, { prep: .7, cook: .35, plate: 1 })).toContain("dark");
    expect(ask({ pull: 3000 }, { prep: 1, cook: .35, plate: 1 })).toContain("browner");
    expect(ask({ turn: 0 }, { prep: 1, cook: .65, plate: 1 })).toContain("turn");
    expect(ask({ finish: (finish + 1) % 3 }, { prep: 1, cook: 1, plate: .65 })).toContain("topping next time");
    expect(ask({}, { prep: 1, cook: 1, plate: .6 })).toContain("toppings");
    expect(bakeryReaction(order, { scores: {} })).toContain("Thanks");
  });
});


describe("the bakery recipe bench", () => {
  it.each(BAKED_DISHES)("requires exact ingredients and quantities for %s, in any order", dish => {
    const scoops = bakeryAssembly(dish);
    expect(scoops.every(i => i >= 0 && i < BAKERY_PANTRY.length)).toBe(true);
    expect(matchesBakeryRecipe(dish, [...scoops].reverse())).toBe(true);
    expect(matchesBakeryRecipe(dish, scoops.slice(1))).toBe(false);
    expect(matchesBakeryRecipe(dish, [...scoops, 0])).toBe(false);
    const order = bakeryOrder(12, { id: "bench", guest: "rhea", dish });
    const pour = [order.mix, pourTime(order)];
    expect(bakeryResult(order, "prep", [...pour, ...scoops], POUR_MS)?.score).toBe(1);
    expect(bakeryResult(order, "prep", [...pour, ...scoops, 0], POUR_MS)).toBeNull();
    expect(bakeryResult(order, "prep", [...pour, 99], POUR_MS)).toBeNull();
  });
});
