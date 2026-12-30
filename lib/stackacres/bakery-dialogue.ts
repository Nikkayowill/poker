import { machineItemNoun } from "./machine-items";
import { dishInputs, type DishId } from "./restaurant-menu";
import { BAKERY_PANTRY, flavoursFor, pourTime, SHADES, type Bake, type BakeryOrder, type BakeryVisit } from "./bakery";
import { doughScore, doughWork, type DoughPoint } from "./bakery-hands";
import type { CookStep } from "./restaurant-cooking";

// The same people who work in town. Keep sprite IDs here and use displayName in the shop.
const PERFECT: Readonly<Record<string, string>> = {
  mabel: "Worth the long walk, dear. Every step.",
  priya: "I’m putting this on my supper menu!",
  gus: "Good flour. You did it justice.",
  hank: "Best thing I’ve brought home from market.",
  lena: "Have you got another? For research.",
  tomas: "I’ll get crumbs on the clean sheets for this.",
  ada: "Okay, fine. I’m impressed.",
  bruno: "Now all I need is a bench in the sun.",
  cora: "I’m closing the seed stall for a bite of this.",
  dev: "I’d drive the tractor into town for this.",
  elsie: "Even Biscuit woke up when she smelled that.",
  felix: "Bet I finish this before I reach the bridge!",
  gemma: "Neat as a row of stitches. Beautiful.",
  hugo: "I’ll save half for Mabel. Maybe.",
  iris: "That would fly off my shelves!",
  jonah: "That’s my lunch on the pier sorted.",
  kiko: "Look at that control. Steady hands!",
  luis: "I’ll eat this out among the tomatoes.",
  maya: "Take it from a baker. You nailed it.",
  ned: "Every little detail in place. I noticed.",
  olive: "I’d set my alarm early for another one.",
  pablo: "Wait till the folks at the inn hear about this.",
  quinn: "I should take one back for the whole crew.",
  rhea: "Best part of the dock patrol, right here.",
  sam: "I’d give this pride of place at the inn.",
  tilly: "I wish everyone at the mill could taste this!",
  uma: "All that’s missing is a pot of tea.",
  vince: "Perfect colour. Smoke alarm never had a chance.",
  winnie: "I know a quiet spot to enjoy every bite.",
  yusuf: "You’ve eaten too, I hope? This is lovely.",
};

export function mixPrompt(order: BakeryOrder, previous?: BakeryVisit) {
  if (!previous) return "Pick the mix on the order slip.";
  const flavour = order.mixes[order.mix].toLowerCase();
  const last = previous.mix === undefined ? null : flavoursFor(previous.dish).mixes[previous.mix].toLowerCase();
  if (last === flavour) return `“The same ${flavour} mix as last time, please!”`;
  if (last) return `“I had ${last} last time. Let’s try ${flavour}!”`;
  return `“I’m back for some ${flavour}!”`;
}

/** What is wrong with the bowl so far, or null while every scoop belongs to the recipe. */
export function scoopProblem(dish: DishId, scoops: readonly number[]): string | null {
  const needs = dishInputs(dish);
  for (const scoop of new Set(scoops)) {
    const item = BAKERY_PANTRY[scoop];
    const need = needs.find((input) => input.item === item)?.quantity ?? 0;
    if (scoops.filter((each) => each === scoop).length <= need) continue;
    return need === 0 ? `${machineItemNoun(item, 1)} isn’t in this recipe. Undo it.` : `One scoop of ${machineItemNoun(item, 1).toLowerCase()} too many. Undo it.`;
  }
  return null;
}

/** The mixing report. It names each thing that cost points, so a part-worked dough is never praised. */
export function mixFeedback(order: BakeryOrder, mix: number, poured: number, dough: readonly DoughPoint[]): string {
  if (mix !== order.mix) return `They asked for ${order.mixes[order.mix]}.`;
  const off = poured - pourTime(order);
  const pour = Math.abs(off) <= order.pourWindow ? null : off < 0 ? "Pour a little longer next time." : "Pour a little less next time.";
  const work = doughWork(order.dish);
  const worked = dough.length < work.points.length ? `${work.verb}: only ${dough.length} of ${work.points.length} marks worked.`
    : doughScore(order.dish, dough) < 1 ? `${work.verb}: keep closer to the marks.` : null;
  if (!pour && !worked) return "Measured and worked by hand!";
  return [pour, worked].filter(Boolean).join(" ");
}

/** Explain the weakest scored station. Leave out anything the crew did automatically. */
export function bakeryReaction(order: BakeryOrder, { bake, scores }: { bake?: Bake; scores: Partial<Record<CookStep, number>> }) {
  const { prep, cook, plate } = scores;
  const lowest = Math.min(prep ?? 1, cook ?? 1, plate ?? 1);
  const mix = order.mixes[order.mix].toLowerCase();
  const topping = order.finishes[order.finish].toLowerCase();
  if (lowest < 1) {
    if (lowest === prep && bake?.mix !== undefined && bake.pour !== undefined) {
      if (bake.mix !== order.mix) return `I was hoping for the ${mix} mix.`;
      if (bake.dough && doughScore(order.dish, bake.dough) < 1 && Math.abs(bake.pour - pourTime(order)) <= order.pourWindow) {
        return `A little more care with the dough next time. ${doughWork(order.dish).verb}.`;
      }
      return bake.pour < pourTime(order) ? `A little more ${mix} next time, please.` : `A little less ${mix} next time, please.`;
    }
    if (lowest === cook && bake?.pull !== undefined) {
      if (bake.pull > order.pull + order.pullWindow) return "A bit dark for me. A little less oven time?";
      if (bake.pull < order.pull - order.pullWindow) return "I like it a little browner than that.";
      // Learning this very recipe can widen both stripes, so name whichever part was further off.
      const turnOff = bake.turn === undefined ? 0 : Math.abs(bake.turn - order.turn) / order.turnWindow;
      if (turnOff >= Math.abs(bake.pull - order.pull) / order.pullWindow) return "One side’s darker. Try turning on the first stripe.";
      return bake.pull > order.pull ? "Just a touch dark for me." : "Just a touch pale for me.";
    }
    if (lowest === plate && bake?.finish !== undefined) {
      return bake.finish !== order.finish ? `Could I get the ${topping} topping next time?` : "Spread the toppings out a little more next time.";
    }
  }
  if (prep === 1 && cook === 1 && plate === 1) return PERFECT[order.guest] ?? `That ${mix} and ${topping} combo is just right!`;
  if (cook === 1) return `Just the way I like it. ${SHADES[order.shade]} all over!`;
  return "Thanks for baking this for me!";
}
