import { flavoursFor, pourTime, SHADES, type Bake, type BakeryOrder, type BakeryVisit } from "./bakery";
import { doughScore, doughWork } from "./bakery-hands";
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
      return "One side’s darker. Try turning on the first stripe.";
    }
    if (lowest === plate && bake?.finish !== undefined) {
      return bake.finish !== order.finish ? `Could I get the ${topping} topping next time?` : "Spread the toppings out a little more next time.";
    }
  }
  if (prep === 1 && cook === 1 && plate === 1) return PERFECT[order.guest] ?? `That ${mix} and ${topping} combo is just right!`;
  if (cook === 1) return `Just the way I like it. ${SHADES[order.shade]} all over!`;
  return "Thanks for baking this for me!";
}
