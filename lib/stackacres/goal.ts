/**
 * The one thing to do next, for the tag under the top bar while Ray's list and the first loaf are still ahead.
 * Worked out from the farm each time, never saved. The list itself stays in first-days.ts.
 */

import { canSleepAt } from "./clock";
import { earlyNight } from "./early-night";
import { STACKACRES_CATALOGUE, STACKACRES_CROPS, isLivestock, type SeedStock, type StackAcresCrop, type StackAcresStock } from "./catalogue";
import { FIRST_DAYS_ITEMS, firstDaysChecklist, firstDaysComplete, firstDaysDone, firstDaysNext, sellBeforeNight, timeForTown, type FirstDaysState } from "./first-days";
import { farmBoardEntry, type FarmBoardLine } from "./farm-board";
import { FISH_SPECIES, FISHING_BAIT_ITEM } from "./fishing";
import { inventoryQuantity, type StackAcresInventory } from "./inventory";
import { STACKACRES_YIELDS } from "./items";
import { machineItemNoun, machineItemSellPrice } from "./machine-items";
import { RECIPE_CATALOGUE } from "./recipes";
import type { JournalStep } from "./journal";
import { outdoorDays } from "./regional";
import { SEED_SELLER_WHERE, inSeason } from "./seed-seller";
import { openedByBuilding } from "./seed-unlocks";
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
  /** The flour or the bread is not done yet, so there is time for the beds. */
  readonly loafBusy?: boolean;
  /** The Farm Board's jobs, for the days spent waiting on the wheat. */
  readonly jobs?: readonly FarmBoardLine[];
  /** Kitchen pieces the farm has yet to build. */
  readonly kitchen?: readonly JournalStep[];
  /** The seed Cora sells this farm. */
  readonly openSeeds?: readonly StackAcresCrop[];
  /** Energy enough for a few casts off the dock. */
  readonly canFish?: boolean;
  /** Beds dug with nothing in them. */
  readonly bareBeds?: number;
  /** The farm's day, for what will grow in this season. */
  readonly day?: number;
}

/** The player's own Workshop, wherever on the Homestead they put it. */
export const WORKSHOP_GOAL = "workshop:yard";
const WORKSHOP = { name: "Workshop", tag: WORKSHOP_GOAL };
/** Indoors at home. On the farm itself the sign still leads to the door. */
export const HOUSE_GOAL = "farmhouse";
const HOUSE = { name: "Home", tag: HOUSE_GOAL };
/** The weeds beside the house are small, and off the screen from the front door. */
export const WEED_GOAL = "garden-weed";
/** Ray himself, wherever on the farm his day has taken him. */
export const RAY_GOAL = "ray";
/** The end of the Homestead's dock. */
export const DOCK_GOAL = "homestead-dock";
/** A job on the farm that won't wait, for a farmer who is still in town. */
const HOME = { name: "Home", tag: "home" };
/** By the building's name in the Workshop and House build lists (build-cost.ts). */
const LOAF_PLACES: Readonly<Record<string, FarmGoal["place"]>> = { Workshop: WORKSHOP, House: HOUSE };
/** Later than this and it is bed first, seed tomorrow. */
const SOW_BY_HOUR = 22;
const SEED_PLACE = { name: "Farmers’ Market", tag: "stall:2" };
/** The town's doors, by who buys behind them. The Sale Barn only takes animals, which this never sends anyone to sell. */
const BUYER_DOORS: Readonly<Record<TownBuyerId, string>> = { "grain-elevator": "elevator", "general-store": "generalstore", "sale-barn": "salebarn" };

/** Jobs any farm can finish the same day. Beds are tended before jobs come up, and food and animals come later. */
const SAME_DAY_JOBS: ReadonlySet<string> = new Set(["chop", "mine", "fish", "reach-place"]);

/** The way to a job, for the ones that happen in one spot. Trees and boulders are all round the yard. */
function jobPlace(job: FarmBoardLine): FarmGoal["place"] {
  switch (farmBoardEntry(job.code)?.objective.kind) {
    case "reach-place":
      return { name: "Home", tag: RAY_GOAL };
    case "fish":
      return { name: "Home", tag: DOCK_GOAL };
    default:
      return undefined;
  }
}

/** Seed worth a trip to Cora: ripe before the wheat if it goes in today, and not once such a crop is growing. */
function quickSeeds({ openSeeds = [], day = 0 }: FarmGoalInput, growing: readonly StackAcresStock[], mornings: number): readonly StackAcresCrop[] {
  const quick = openSeeds
    .filter((crop) => crop !== "wheat" && inSeason(crop, day) && outdoorDays(crop, day) <= mornings && earnsPerDay(crop, day) > 0)
    .sort((a, b) => earnsPerDay(b, day) - earnsPerDay(a, day));
  const opened = quick.filter(openedByBuilding);
  const others = STACKACRES_CROPS.filter((crop) => crop !== "wheat" && growing.includes(crop));
  // What a new building opened is worth one more trip, whatever else is in the ground.
  if (opened.length > 0 && !others.some(openedByBuilding)) return opened.slice(0, 2);
  return others.length === 0 ? quick.slice(0, 2) : [];
}

/** What a bed of it brings in a day, at the usual price and after the seed. */
function earnsPerDay(crop: StackAcresCrop, day: number): number {
  const { item, quantity } = STACKACRES_YIELDS[crop];
  return (machineItemSellPrice(item) * quantity - STACKACRES_CATALOGUE[crop].seedCost) / outdoorDays(crop, day);
}

/** The seed is a Gold or two, so filling a bed never sets the farm back. */
const CHEAP_SEED_GOLD = 5;

/** Beds left bare after a harvest, filled with the cheap seed that earns most, whether or not it beats the wheat. */
function fillBeds({ bareBeds = 0, openSeeds = [], day = 0 }: FarmGoalInput, ripe: string): FarmGoal | null {
  if (bareBeds < 1) return null;
  const seeds = openSeeds
    .filter((crop) => crop !== "wheat" && inSeason(crop, day) && STACKACRES_CATALOGUE[crop].seedCost <= CHEAP_SEED_GOLD && earnsPerDay(crop, day) > 0)
    .sort((a, b) => earnsPerDay(b, day) - earnsPerDay(a, day));
  if (seeds.length === 0) return null;
  const names = seeds.slice(0, 2).map((crop) => STACKACRES_CATALOGUE[crop].label).join(" and ");
  return { id: "bare-beds", label: bareBeds === 1 ? "Fill your bare bed" : "Fill your bare beds", hint: `Cora sells ${names} seed. What you grow earns the Gold for your kitchen. ${ripe}`, place: SEED_PLACE };
}

/** The mornings between sowing the wheat and grinding it: the other beds, a quick crop, and the day's paid jobs. */
function whileWheatGrows(input: FarmGoalInput, crops: FarmGoalInput["units"], wheat: FarmGoalInput["units"], noSeed: boolean): FarmGoal | null {
  const left = Math.min(...wheat.map((unit) => (unit.growDays ?? 0) - (unit.daysGrown ?? 0)));
  if (!Number.isFinite(left) || left < 1) return null;
  const ripe = left === 1 ? "Your wheat is ripe tomorrow morning." : `Your wheat is ripe in ${left} mornings.`;
  const jobs = (input.jobs ?? []).filter((job) => !job.claimed);
  const paid = jobs.filter((job) => job.claimable);
  if (paid.length > 0) {
    const gold = paid.reduce((sum, job) => sum + job.goldReward, 0);
    const done = paid.length > 1 ? "Jobs done." : "Job done.";
    return { id: `paid:${paid.map((job) => job.code).join("+")}`, label: `Take your ${gold.toLocaleString("en-US")} Gold`, hint: `${done} Your pay is on the Farm Board. ${ripe}`, opens: "board" };
  }

  const tending = tendBeds(crops);
  if (tending) return tending;
  if (!noSeed && canSowAt(input.hour)) return sowSeed(input);
  if (canSleepAt(input.hour)) return { id: "sleep", label: "Sleep until morning", hint: `Your bed is in the house. ${ripe}`, place: HOUSE };

  const settled = wheat.every((unit) => (unit.daysGrown ?? 0) >= 1);
  if (timeForTown(input.hour)) {
    // Radishes are bait, and the wheat is for the loaf.
    const produce = STACKACRES_CROPS.find((crop) => crop !== "wheat" && crop !== FISHING_BAIT_ITEM && inventoryQuantity(input.inventory, crop) > 0 && townBuyerFor(crop));
    if (produce) return sellInTown(produce);
    // Not on the day the wheat went in: the farmer has just come back from Cora's.
    const seeds = settled ? quickSeeds(input, crops.map((unit) => unit.stock), left) : [];
    if (seeds.length > 0) {
      const names = seeds.map((crop) => STACKACRES_CATALOGUE[crop].label).join(" and ");
      return { id: "quick-crop", label: "Plant something quick", hint: `Cora sells ${names} seed. Sow it today and it's ripe in time for the wheat.`, place: SEED_PLACE };
    }
  }

  // The week's long job never fits in the wait.
  const job = jobs.find((line) => line.slot !== "long" && SAME_DAY_JOBS.has(farmBoardEntry(line.code)?.objective.kind ?? ""));
  if (!job) {
    const piece = nextKitchenPiece(input.kitchen ?? [], input.canFish ?? false, ripe);
    if (piece?.place === HOUSE) return piece;
    const fish = sellFish(input);
    if (fish) return fish;
    return (settled && timeForTown(input.hour) && fillBeds(input, ripe)) || piece || { id: "wheat", label: "Your wheat is growing", hint: `${ripe} Until then the day is yours.` };
  }
  const place = jobPlace(job);
  return { id: `job:${job.code}`, label: job.label, hint: `Today's job pays ${job.goldReward} Gold. ${ripe}`, opens: "board", ...(place && { place }) };
}

/** The cheapest piece still to come, which the Gold from the day's jobs has often paid for by now. */
function nextKitchenPiece(pieces: readonly JournalStep[], canFish: boolean, ripe: string): FarmGoal | null {
  const [piece] = [...pieces].sort((a, b) => a.lines[0].need - b.lines[0].need);
  if (!piece) return null;
  const id = `kitchen:${piece.kind}`;
  // Only what it opens by itself: the rest of that line is about other buildings.
  const opens = piece.opens ? `${piece.opens.split(". ")[0]}. ` : "";
  const gold = piece.lines[0];
  return piece.affordable
    ? { id, label: `Build the ${piece.name}`, hint: `${gold.need.toLocaleString("en-US")} Gold at the stove in your house. ${opens}${ripe}`, place: HOUSE }
    : { id, label: `Save for the ${piece.name}`, hint: `${(gold.need - gold.have).toLocaleString("en-US")} Gold to go. ${canFish ? "Fish from the dock sell in town, and so does" : "Fish sell in town, and so does"} all you grow. ${ripe}`, ...(canFish && { place: { name: "Home", tag: DOCK_GOAL } }) };
}

/** A bed that is ripe or thirsty, ripe first. */
function tendBeds(crops: FarmGoalInput["units"]): FarmGoal | null {
  const ripe = crops.find((unit) => unit.state === "ready");
  if (ripe) return pickRipe(ripe.stock as StackAcresCrop);
  if (!crops.some((unit) => unit.state === "dry")) return null;
  return { id: "dry", label: "Water your other beds", hint: "Every bed needs a drink to grow. The well fills your can.", place: HOME };
}

function pickRipe(crop: StackAcresCrop): FarmGoal {
  return { id: "ripe", label: `Pick your ${machineItemNoun(crop, 2)}`, hint: "Ripe and ready. Tap a plant to pick it.", place: HOME };
}

function canSowAt(hour: number): boolean {
  return hour >= 6 && hour < SOW_BY_HOUR;
}

function sowSeed({ seedStock, bareBeds = 0 }: FarmGoalInput): FarmGoal {
  const seeds = Object.values(seedStock).reduce((sum, held) => sum + (held ?? 0), 0);
  const where = bareBeds >= seeds ? "The beds you picked are ready for it." : "Dig a bed at home for each one.";
  return { id: "sow", label: "Plant your new seed", hint: `${where}${seedStock.wheat ? " Wheat grows without watering." : " Water it before bed."}`, place: HOME };
}

function sellInTown(produce: StackAcresCrop): FarmGoal {
  const id = townBuyerFor(produce)!;
  const buyer = TOWN_BUYERS[id];
  return {
    id: "sell",
    label: `Sell your ${machineItemNoun(produce, 2)} in town`,
    hint: `Take the west road. The ${buyer.title} is marked on your Map. Tap the counter inside.`,
    place: { name: buyer.title, tag: BUYER_DOORS[id] },
  };
}

/** A few small fish are not worth the walk to town. */
const FISH_TRIP_GOLD = 30;

/** The catch goes to town once the fishing is over: worn out, or the morning after. Never between casts. */
function sellFish({ inventory, hour, canFish }: FarmGoalInput): FarmGoal | null {
  if (!timeForTown(hour) || (canFish && hour >= 12)) return null;
  const worth = FISH_SPECIES.reduce((sum, fish) => sum + machineItemSellPrice(fish) * inventoryQuantity(inventory, fish), 0);
  if (worth < FISH_TRIP_GOLD) return null;
  const { title } = TOWN_BUYERS["general-store"];
  return {
    id: "sell-fish",
    label: "Sell your fish in town",
    hint: `They're worth ${worth.toLocaleString("en-US")} Gold at the ${title}. Take the west road and tap the counter inside.`,
    place: { name: title, tag: BUYER_DOORS["general-store"] },
  };
}

/** Ray's list is done: from sowing the wheat to the first bread. */
function loafGoal(input: FarmGoalInput, crops: FarmGoalInput["units"], noSeed: boolean): FarmGoal | null {
  if (!input.loafStep) return null;
  const wheat = crops.filter((unit) => unit.stock === "wheat");
  if (input.loafGrowing && !input.loafMaking) {
    if (wheat.some((unit) => unit.state === "ready")) return pickRipe("wheat");
    const waiting = whileWheatGrows(input, crops, wheat, noSeed);
    if (waiting) return waiting;
  }
  if (input.loafBusy) {
    const tending = tendBeds(crops);
    if (tending) return tending;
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
    const tending = tendBeds(crops);
    if (tending) return tending;
    const starters = input.seedStock[STARTER_SEED_CROP] ?? 0;
    if (starters > 0 && !firstDaysDone(state, "sell")) {
      return { id: "rest", label: "Plant the rest of your seed", hint: starters === 1 ? "One left. Dig a bed for it, then water it." : `You have ${starters} left. Dig a bed for each one, then water it.` };
    }
  }
  const produce = sellBeforeNight(state, input.inventory, input.hour);
  if (produce) return sellInTown(produce);
  if (picked) return listed;
  if (!noSeed && canSowAt(input.hour)) return sowSeed(input);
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
