/**
 * The one thing to do next, for the tag under the top bar while Ray's list and the first loaf are still ahead.
 * Worked out from the farm each time, never saved. The list itself stays in first-days.ts.
 */

import { canSleepAt } from "./clock";
import { earlyNight } from "./early-night";
import { isLivestock, type SeedStock, type StackAcresCrop } from "./catalogue";
import { FIRST_DAYS_ITEMS, firstDaysChecklist, firstDaysComplete, firstDaysDone, firstDaysNext, sellBeforeNight, type FirstDaysState } from "./first-days";
import { farmBoardEntry, type FarmBoardLine } from "./farm-board";
import { inventoryQuantity, type StackAcresInventory } from "./inventory";
import { machineItemNoun } from "./machine-items";
import { RECIPE_CATALOGUE } from "./recipes";
import { SEED_SELLER_WHERE } from "./seed-seller";
import { STARTER_SEED_COUNT, STARTER_SEED_CROP } from "./starter-seeds";
import { TOWN_BUYERS, townBuyerFor, type TownBuyerId } from "./town-buyers";
import type { StackAcresUnitSnapshot } from "./units";

export interface FarmGoal {
  /** Changes when the step does, so the tag knows when to speak up. */
  readonly id: string;
  readonly label: string;
  readonly hint: string;
  /** Where the step is, when the way there is worth pointing out: its name on the map sheet and its building's tag. */
  readonly place?: { readonly name: string; readonly tag: string };
  /** The Farm menu's tab for this step, when that is not the first-days list. */
  readonly opens?: "board";
}

/** The tag's open note, which the signs on the map keep clear of. */
export const GOAL_NOTE_ID = "sa-goal-note";

export interface FarmGoalInput {
  readonly state: FirstDaysState | null;
  readonly units: readonly Pick<StackAcresUnitSnapshot, "stock" | "state" | "isWatered" | "growDays" | "daysGrown">[];
  readonly inventory: StackAcresInventory;
  readonly seedStock: SeedStock;
  readonly hour: number;
  /** What Ray says the first loaf needs next, or null once bread has been baked. */
  readonly loafStep: string | null;
  /** The building that step is in, when it is in one. */
  readonly loafAt?: string | null;
  /** The wheat is already in the Feed Grinder, or the bread in the Oven. */
  readonly loafMaking?: boolean;
  /** Everything the loaf needs is built, and it is only short of wheat. */
  readonly loafGrowing?: boolean;
  /** The Farm Board's jobs, for the days spent waiting on the wheat. */
  readonly jobs?: readonly FarmBoardLine[];
}

/** The player's own Workshop, wherever on the Homestead they put it. */
export const WORKSHOP_GOAL = "workshop:yard";
const WORKSHOP = { name: "Workshop", tag: WORKSHOP_GOAL };
/** Indoors at home. On the farm itself the sign still leads to the door. */
export const HOUSE_GOAL = "farmhouse";
const HOUSE = { name: "Home", tag: HOUSE_GOAL };
/** The weeds beside the house are small, and off the screen from the front door. */
export const WEED_GOAL = "garden-weed";
/** A job on the farm that won't wait, for a farmer who is still in town. */
const HOME = { name: "Home", tag: "home" };
/** By the building's name in the Workshop and House build lists (build-cost.ts). */
const LOAF_PLACES: Readonly<Record<string, FarmGoal["place"]>> = { Workshop: WORKSHOP, House: HOUSE };
/** Later than this and it is bed first, seed tomorrow. */
const SOW_BY_HOUR = 22;
const SEED_PLACE = { name: "Farmers’ Market", tag: "stall:2" };
/** The town's doors, by who buys behind them. The Sale Barn only takes animals, which this never sends anyone to sell. */
const BUYER_DOORS: Readonly<Record<TownBuyerId, string>> = { "grain-elevator": "elevator", "general-store": "generalstore", "sale-barn": "salebarn" };

/** Whether a Farm Board job can be finished today with nothing but this farm, its woods and its water. */
function canDoToday(job: FarmBoardLine, crops: FarmGoalInput["units"]): boolean {
  const left = job.target - job.progress;
  switch (farmBoardEntry(job.code)?.objective.kind) {
    case "chop":
    case "mine":
    case "fish":
    case "reach-place":
      return true;
    case "harvest-any-crop":
      return crops.filter((unit) => unit.state === "ready").length >= left;
    case "water":
      return crops.filter((unit) => unit.state === "dry").length >= left;
    // Food and animals this farm does not have yet, and berries that wait for a tired farmer.
    default:
      return false;
  }
}

/** The days between sowing the wheat and grinding it: a paid job, with the wheat's arrival counted down beside it. */
function whileWheatGrows(input: FarmGoalInput, crops: FarmGoalInput["units"], wheat: FarmGoalInput["units"]): FarmGoal | null {
  const left = Math.min(...wheat.map((unit) => (unit.growDays ?? 0) - (unit.daysGrown ?? 0)));
  if (!Number.isFinite(left) || left < 1) return null;
  const ripe = left === 1 ? "Your wheat is ripe tomorrow morning." : `Your wheat is ripe in ${left} mornings.`;
  // The week's long job never fits in the wait.
  const jobs = (input.jobs ?? []).filter((job) => job.slot !== "long" && !job.claimed);
  const paid = jobs.find((job) => job.claimable);
  if (paid) return { id: `paid:${paid.code}`, label: `Take your ${paid.goldReward} Gold`, hint: `Job done. Your pay is on the Farm Board. ${ripe}`, opens: "board" };
  if (canSleepAt(input.hour)) return { id: "sleep", label: "Sleep until morning", hint: `Your bed is in the house. ${ripe}`, place: HOUSE };
  const job = jobs.find((line) => canDoToday(line, crops));
  return job
    ? { id: `job:${job.code}`, label: job.label, hint: `Today's job pays ${job.goldReward} Gold. ${ripe}`, opens: "board" }
    : { id: "wheat", label: "Your wheat is growing", hint: `${ripe} Until then the day is yours.` };
}

function pickRipe(crop: StackAcresCrop): FarmGoal {
  return { id: "ripe", label: `Pick your ${machineItemNoun(crop, 2)}`, hint: "Ripe and ready. Tap a plant to pick it.", place: HOME };
}

/** Ray's list is done: from sowing the wheat to the first bread. */
function loafGoal(input: FarmGoalInput, crops: FarmGoalInput["units"], noSeed: boolean): FarmGoal | null {
  if (!input.loafStep) return null;
  const wheat = crops.filter((unit) => unit.stock === "wheat");
  if (input.loafGrowing && !input.loafMaking) {
    if (wheat.some((unit) => unit.state === "ready")) return pickRipe("wheat");
    const waiting = whileWheatGrows(input, crops, wheat);
    if (waiting) return waiting;
  }
  const holds = (item: "wheat" | "flour", needed: number) => inventoryQuantity(input.inventory, item) >= needed;
  const started = input.loafMaking || wheat.length > 0
    || holds("wheat", RECIPE_CATALOGUE.flour.inputs[0].quantity) || holds("flour", RECIPE_CATALOGUE.bread.inputs[0].quantity);
  if (!started && noSeed) {
    return { id: "wheat-seed", label: "Buy wheat seed", hint: `Bread starts with wheat, and it grows without watering. Cora sells the seed at ${SEED_SELLER_WHERE}.`, place: SEED_PLACE };
  }
  const place = LOAF_PLACES[input.loafAt ?? ""];
  return { id: "loaf", label: "Bake your first loaf", hint: input.loafStep, ...(place && { place }) };
}

export function farmGoal(input: FarmGoalInput): FarmGoal | null {
  if (!input.state || input.state.hidden) return null;
  const state = firstDaysChecklist(input.state, input.units);
  const crops = input.units.filter((unit) => !isLivestock(unit.stock));
  const noSeed = !Object.values(input.seedStock).some((held) => held && held > 0);
  if (firstDaysComplete(state)) return loafGoal(input, crops, noSeed);

  // Someone who planted without pulling a weed has moved past the weeds.
  const last = FIRST_DAYS_ITEMS.findLastIndex((item) => firstDaysDone(state, item.id));
  const next = FIRST_DAYS_ITEMS.slice(last + 1).find((item) => !firstDaysDone(state, item.id)) ?? firstDaysNext(state)!;
  const listed: FarmGoal = { id: next.id, label: next.label, hint: next.hint, ...(next.id === "clear" && { place: { name: "Home", tag: WEED_GOAL } }) };
  const picked = firstDaysDone(state, "pick");
  if (!firstDaysDone(state, "water") || (picked && firstDaysDone(state, "sell"))) return listed;

  if (!picked) {
    const ripe = crops.find((unit) => unit.state === "ready");
    if (ripe) return pickRipe(ripe.stock as StackAcresCrop);
    if (crops.some((unit) => unit.state === "dry")) {
      return { id: "dry", label: "Water your other beds", hint: "Every bed needs a drink to grow. The well fills your can.", place: HOME };
    }
    const starters = input.seedStock[STARTER_SEED_CROP] ?? 0;
    if (starters > 0 && !firstDaysDone(state, "sell")) {
      return { id: "rest", label: "Plant the rest of your seed", hint: starters === 1 ? "One left. Dig a bed for it, then water it." : `You have ${starters} left. Dig a bed for each one, then water it.` };
    }
  }
  const produce = sellBeforeNight(state, input.inventory, input.hour);
  if (produce) {
    const id = townBuyerFor(produce)!;
    const buyer = TOWN_BUYERS[id];
    return {
      id: "sell",
      label: `Sell your ${machineItemNoun(produce, 2)} in town`,
      hint: `Take the west road. The ${buyer.title} is marked on your Map. Tap the counter inside.`,
      place: { name: buyer.title, tag: BUYER_DOORS[id] },
    };
  }
  if (picked) return listed;
  if (!noSeed && input.hour >= 6 && input.hour < SOW_BY_HOUR) {
    return { id: "sow", label: "Plant your new seed", hint: `Dig a bed at home for each one.${input.seedStock.wheat ? " Wheat grows without watering." : " Water it before bed."}`, place: HOME };
  }
  if (canSleepAt(input.hour)) return { id: "sleep", label: "Sleep until morning", hint: "Your bed is in the house. Crops grow at 6 AM.", place: HOUSE };
  // Seed bought today grows tonight, so the shop comes before an early bed.
  if (noSeed && crops.length <= STARTER_SEED_COUNT) {
    return { id: "seed", label: "Buy more seed", hint: `Your pouch is empty. Cora sells seed at ${SEED_SELLER_WHERE}.`, place: SEED_PLACE };
  }
  if (!picked && earlyNight(input.hour, crops)) {
    return { id: "early", label: "Turn in early", hint: `Your beds are in. Just this once, you can sleep before dark. Not tired? ${input.loafStep ?? "Fish off the dock."}`, place: HOUSE };
  }
  return { id: "wait", label: "Your crops grow overnight", hint: `You can sleep from 6 PM. Until then: ${input.loafStep ?? "fish off the dock or look round town."}` };
}
