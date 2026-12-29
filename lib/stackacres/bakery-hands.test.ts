import { describe, expect, it } from "vitest";
import { recordBakeryRecipe, bakeryStars, bakeryAssembly, bakeryOrder, bakeryResult, pourTime } from "./bakery";
import { BAKED_DISHES } from "./restaurant-menu";
import { onPastry, BISCUIT_CENTRES, GLAZE_PROTOCOL, GLAZES, doughScore, doughWork, HANDS_PROTOCOL, MAX_PERSONAL_TOPPINGS } from "./bakery-hands";

describe("hands-on dough work", () => {
  it.each(BAKED_DISHES)("replays %s dough on the server and keeps the worked dough with the batch", dish => {
    const order = bakeryOrder(71, { id: "hands", guest: "rhea", dish });
    const scoops = bakeryAssembly(dish);
    const points = doughWork(dish).points;
    const prefix = [order.mix, pourTime(order), HANDS_PROTOCOL, scoops.length, ...scoops];
    const full = bakeryResult(order, "prep", [...prefix, ...points.flatMap(p => [p.x, p.y])], 30_000);
    expect(full?.score).toBe(1);
    expect(full?.bake.dough).toEqual(points);
    const partial = bakeryResult(order, "prep", [...prefix, points[0].x, points[0].y], 30_000);
    expect(partial?.score).toBeGreaterThan(.6);
    expect(partial?.score).toBeLessThan(1);
    expect(bakeryResult(order, "prep", [...prefix, 301, 20], 30_000)).toBeNull();
    expect(bakeryResult(order, "prep", [...prefix, 30], 30_000)).toBeNull();
    expect(bakeryResult(order, "prep", [...prefix, ...Array(30).fill(50)], 30_000)).toBeNull();
    expect(bakeryResult(order, "prep", [...prefix.slice(0, 4), ...scoops.map(() => 99)], 30_000)).toBeNull();
  });

  it("makes the product actions different and gives touch gestures a forgiving target", () => {
    expect(new Set(BAKED_DISHES.map(dish => doughWork(dish).verb)).size).toBe(4);
    const points = doughWork("cake").points;
    expect(doughScore("cake", points.map(p => ({ x: p.x + 10, y: p.y })))).toBe(1);
    expect(doughScore("cake", [...points].reverse())).toBeLessThan(.5);
    expect(doughScore("cake", [])).toBe(0);
  });
});

describe("personal finishing touches", () => {
  const order = bakeryOrder(71, { id: "art", guest: "rhea", dish: "cake" });
  const base = [order.finish, ...order.marks.flatMap(p => [p.x, p.y])];
  it("preserves optional decoration without changing the order grade", () => {
    const result = bakeryResult(order, "plate", [...base, HANDS_PROTOCOL, 0, 130, 80, 2, 160, 90], 3000);
    expect(result?.score).toBe(1);
    expect(result?.bake.extras).toEqual([{ finish: 0, x: 130, y: 80 }, { finish: 2, x: 160, y: 90 }]);
    expect(bakeryResult(order, "plate", base, 3000)?.score).toBe(1);
  });
  it("keeps glaze colour independent from flavour and validates every style", () => {
    for (let glaze = 0; glaze < GLAZES.length; glaze++) {
      const result = bakeryResult(order, "plate", [...base, GLAZE_PROTOCOL, glaze], 3000);
      expect(result?.score).toBe(1);
      expect(result?.bake.glaze).toBe(glaze);
    }
    expect(bakeryResult(order, "plate", [...base, GLAZE_PROTOCOL, GLAZES.length + 1], 3000)).toBeNull();
    expect(bakeryResult(order, "plate", [...base, GLAZE_PROTOCOL], 3000)).toBeNull();
    const wrongFlavour = [(order.finish + 1) % 3, ...base.slice(1), GLAZE_PROTOCOL, 2];
    expect(bakeryResult(order, "plate", wrongFlavour, 3000)?.score).toBe(.65);
  });
  it("rejects malformed, excessive or impossible decorations", () => {
    for (const extra of [[3, 20, 30], [0, 301, 20], [1, 20], Array((MAX_PERSONAL_TOPPINGS + 1) * 3).fill(0)]) {
      expect(bakeryResult(order, "plate", [...base, HANDS_PROTOCOL, ...extra], 3000)).toBeNull();
    }
  });
});


describe("recipe mastery", () => {
  it("remembers a best bake, keeps it after a worse attempt, and upgrades it after practice", () => {
    const firstBake = { mix: 0, extras: [{ finish: 1, x: 130, y: 80 }] };
    const first = recordBakeryRecipe([], "cake", 0, { prep: .5, cook: .5, plate: .5 }, firstBake);
    expect(first[0]).toMatchObject({ bakes: 1, best: .5, signature: firstBake });
    firstBake.extras[0].x = 99;
    expect(first[0].signature?.extras?.[0].x).toBe(130);
    const worse = recordBakeryRecipe(first, "cake", 0, { prep: 0, cook: 0, plate: 0 }, { mix: 0 });
    expect(worse[0]).toMatchObject({ bakes: 2, best: .5, signature: first[0].signature });
    const perfect = recordBakeryRecipe(worse, "cake", 0, { prep: 1, cook: 1, plate: 1 }, { mix: 0, pull: 6400 });
    expect(perfect[0]).toMatchObject({ bakes: 3, best: 1, signature: { pull: 6400 } });
    expect([0, .5, .75, .95].map(bakeryStars)).toEqual([0, 1, 2, 3]);
    expect(first[0].bakes).toBe(1);
    expect(recordBakeryRecipe([{ dish: "bread", mix: 1 }], "bread", 1, {}).length).toBe(1);
  });
});


it("keeps decoration on individual biscuits and explains unfinished dough", async () => {
  expect(BISCUIT_CENTRES.every(point => onPastry(point, "biscuits"))).toBe(true);
  expect(onPastry({ x: 150, y: 82 }, "biscuits")).toBe(false);
  const { bakeryReaction } = await import("./bakery-dialogue");
  const order = bakeryOrder(71, { id: "feedback", guest: "rhea", dish: "cake" });
  expect(bakeryReaction(order, { bake: { mix: order.mix, pour: pourTime(order), dough: [] }, scores: { prep: .6, cook: 1, plate: 1 } })).toContain("dough");
});
