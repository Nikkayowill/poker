import { expect, it } from "vitest";
import { BAKERY_PANTRY, bakeryOrder, pourTime } from "./bakery";
import { bakeryReaction, mixFeedback, scoopProblem } from "./bakery-dialogue";
import { doughWork } from "./bakery-hands";

const order = bakeryOrder(1, { id: "t", guest: "maya", dish: "biscuits" });
const { points } = doughWork("biscuits");
const at = (item: (typeof BAKERY_PANTRY)[number]) => BAKERY_PANTRY.indexOf(item);

it("praises the mix only when the pour and every dough mark were right", () => {
  const poured = pourTime(order);
  expect(mixFeedback(order, order.mix, poured, points)).toBe("Measured and worked by hand!");
  expect(mixFeedback(order, order.mix, poured, points.slice(0, 1))).toBe("Cut the biscuits: only 1 of 4 marks worked.");
  expect(mixFeedback(order, order.mix, poured - 500, points)).toBe("Pour a little longer next time.");
  expect(mixFeedback(order, order.mix, poured + 500, points.slice(0, 1))).toMatch(/^Pour a little less next time\. Cut/);
  expect(mixFeedback(order, (order.mix + 1) % 3, poured, points)).toBe(`They asked for ${order.mixes[order.mix]}.`);
});

it("names the scoop that keeps the recipe from matching", () => {
  expect(scoopProblem("biscuits", [])).toBeNull();
  expect(scoopProblem("biscuits", [at("flour"), at("eggs")])).toBeNull();
  expect(scoopProblem("biscuits", [at("flour"), at("eggs"), at("eggs")])).toMatch(/^One scoop of .* too many\. Undo it\.$/);
  expect(scoopProblem("biscuits", [at("onion")])).toBe("Onion isn’t in this recipe. Undo it.");
});

it("does not blame the turn for a slightly early pull once the stripes have widened", () => {
  const wide = bakeryOrder(1, { id: "t", guest: "maya", dish: "biscuits" }, 4);
  const scores = { prep: 1, cook: 0.9, plate: 1 };
  expect(bakeryReaction(wide, { scores, bake: { turn: wide.turn, pull: wide.pull - 420 } })).toContain("pale");
  expect(bakeryReaction(wide, { scores, bake: { turn: wide.turn, pull: wide.pull + 420 } })).toContain("dark");
  expect(bakeryReaction(wide, { scores, bake: { turn: wide.turn + 550, pull: wide.pull } })).toContain("turning");
});
