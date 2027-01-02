/**
 * The suggested next step for the Farm menu until Ray's list, the first loaf and the first stew are done.
 * Worked out from the farm each time, never saved. The list itself stays in first-days.ts.
 */

import { marketDirections, type MarketProgress } from "./town-trade";
import { canSleepAt } from "./clock";
import { earlyNight } from "./early-night";
import { STACKACRES_CATALOGUE, STACKACRES_CROPS, isLivestock, type SeedStock, type StackAcresCrop, type StackAcresStock } from "./catalogue";
import { FIRST_DAYS_ITEMS, firstDaysChecklist, firstDaysComplete, firstDaysDone, firstDaysNext, sellBeforeNight, timeForTown, type FirstDaysState } from "./first-days";
import { farmBoardEntry, type FarmBoardLine } from "./farm-board";
import { FISH_SPECIES, FISHING_BAIT_ITEM, isFishSpecies } from "./fishing";
import { inventoryQuantity, type StackAcresInventory } from "./inventory";
import { STACKACRES_YIELDS } from "./items";
import { machineItemLabel, machineItemNoun, machineItemSellPrice, type MachineItemId } from "./machine-items";
import { RECIPE_CATALOGUE } from "./recipes";
import type { JournalStep } from "./journal";
import { calendar, outdoorDays } from "./regional";
import { SEED_SELLER_WHERE, inSeason } from "./seed-seller";
import { openedByBuilding } from "./seed-unlocks";
import { STARTER_SEED_COUNT, STARTER_SEED_CROP } from "./starter-seeds";
import { TOWN_BUYERS, townBuyerFor, type TownBuyerId } from "./town-buyers";
import type { StackAcresUnitSnapshot } from "./units";

export interface FarmGoal {
  /** Identifies the current suggestion. */
  readonly id: string;
  readonly label: string;
  readonly hint: string;
  readonly why?: string;
  /** Where the step is, when the way there is worth pointing out: its name on the map sheet and its building's tag. */
  readonly place?: { readonly name: string; readonly tag: string };
  /** Open the Farm Board for a paid job. */
  readonly opens?: "board";
}

export interface FarmGoalInput {
  marketProgress?: MarketProgress;
  readonly gold?: number;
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
  /** The first loaf is baked and the first stew is not. */
  readonly stewAhead?: boolean;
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
// Cora sells seeds at the same market. The booth has its own sign.
const BOOTH_PLACE = { name: SEED_PLACE.name, tag: "market-booth" };
function buyerPlace(buyer: TownBuyerId) {
  if (buyer === "market-booth") return BOOTH_PLACE;
  const doors = { "grain-elevator": "elevator", "general-store": "generalstore", "sale-barn": "salebarn" };
  return { name: TOWN_BUYERS[buyer].title, tag: doors[buyer] };
}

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

/** The two cheap seeds that earn most, whether or not they beat the wheat. */
function cheapSeeds({ openSeeds = [], day = 0, stewAhead = false }: FarmGoalInput): string {
  const seeds = openSeeds
    .filter((crop) => (stewAhead || crop !== "wheat") && inSeason(crop, day) && STACKACRES_CATALOGUE[crop].seedCost <= CHEAP_SEED_GOLD && earnsPerDay(crop, day) > 0)
    .sort((a, b) => earnsPerDay(b, day) - earnsPerDay(a, day));
  return seeds.slice(0, 2).map((crop) => STACKACRES_CATALOGUE[crop].label).join(" and ");
}

/** Beds left bare after a harvest. */
function fillBeds(input: FarmGoalInput, ripe: string): FarmGoal | null {
  const { bareBeds = 0 } = input;
  const names = bareBeds > 0 ? cheapSeeds(input) : "";
  if (!names) return null;
  return { id: "bare-beds", label: bareBeds === 1 ? "Fill your bare bed" : "Fill your bare beds", hint: `Cora sells ${names} seed. What you grow earns the Gold for your kitchen. ${ripe}`.trimEnd(), place: SEED_PLACE };
}

/** Finished jobs, all taken in one visit to the Farm Board. */
function takePay({ jobs = [] }: FarmGoalInput, ripe: string): FarmGoal | null {
  const paid = jobs.filter((job) => job.claimable && !job.claimed);
  if (paid.length === 0) return null;
  const gold = paid.reduce((sum, job) => sum + job.goldReward, 0);
  const done = paid.length > 1 ? "Jobs done." : "Job done.";
  return { id: `paid:${paid.map((job) => job.code).join("+")}`, label: `Take your ${gold.toLocaleString("en-US")} Gold`, hint: `${done} Your pay is on the Farm Board. ${ripe}`.trimEnd(), opens: "board" };
}

/** The next job that can be done today. The week's long one never fits. */
function todaysJob({ jobs = [] }: FarmGoalInput, ripe: string): FarmGoal | null {
  const job = jobs.find((line) => !line.claimed && line.slot !== "long" && SAME_DAY_JOBS.has(farmBoardEntry(line.code)?.objective.kind ?? ""));
  if (!job) return null;
  const place = jobPlace(job);
  return { id: `job:${job.code}`, label: job.label, hint: `Today's job pays ${job.goldReward} Gold. ${ripe}`.trimEnd(), opens: "board", ...(place && { place }) };
}

/** The mornings between sowing the wheat and grinding it: the other beds, a quick crop, and the day's paid jobs. */
function whileWheatGrows(input: FarmGoalInput, crops: FarmGoalInput["units"], wheat: FarmGoalInput["units"], noSeed: boolean): FarmGoal | null {
  const left = Math.min(...wheat.map((unit) => (unit.growDays ?? 0) - (unit.daysGrown ?? 0)));
  if (!Number.isFinite(left) || left < 1) return null;
  const ripe = left === 1 ? "Your wheat is ripe tomorrow morning." : `Your wheat is ripe in ${left} mornings.`;
  const pay = takePay(input, ripe);
  if (pay) return pay;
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

  const job = todaysJob(input, ripe);
  if (job) return job;
  const piece = nextKitchenPiece(input.kitchen ?? [], input.canFish ?? false, ripe);
  if (piece?.place === HOUSE) return piece;
  return sellFish(input)
    ?? ((settled && timeForTown(input.hour) && fillBeds(input, ripe)) || piece || { id: "wheat", label: "Your wheat is growing", hint: `${ripe} Until then the day is yours.` });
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
    ? { id, label: `Build the ${piece.name}`, hint: `${gold.need.toLocaleString("en-US")} Gold at the stove in your house. ${opens}${ripe}`.trimEnd(), place: HOUSE }
    : { id, label: `Save for the ${piece.name}`, hint: `${(gold.need - gold.have).toLocaleString("en-US")} Gold to go. ${canFish ? "Fish from the dock sell in town, and so does" : "Fish sell in town, and so does"} all you grow. ${ripe}`.trimEnd(), ...(canFish && { place: { name: "Home", tag: DOCK_GOAL } }) };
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
    hint: id === "market-booth" ? marketDirections("built") : `Take the west road. The ${buyer.title} is marked on your Map. Tap the counter inside.`,
    place: buyerPlace(id),
  };
}

/** A few small fish are not worth the walk to town. */
const FISH_TRIP_GOLD = 30;

/** The catch goes to town once the fishing is over: worn out, or the morning after. Never between casts. */
function fishingOver({ hour, canFish }: FarmGoalInput): boolean {
  return !canFish || hour < 12;
}

function sellFish(input: FarmGoalInput, forSeed = false): FarmGoal | null {
  const { inventory, hour } = input;
  if (!forSeed && (!timeForTown(hour) || !fishingOver(input))) return null;
  const worth = FISH_SPECIES.reduce((sum, fish) => sum + machineItemSellPrice(fish) * inventoryQuantity(inventory, fish), 0);
  if (worth < (forSeed ? 1 : FISH_TRIP_GOLD)) return null;
  const { title } = TOWN_BUYERS["market-booth"];
  return {
    id: "sell-fish",
    label: "Sell your fish in town",
    hint: `They're worth ${worth.toLocaleString("en-US")} Gold at the ${title}. ${marketDirections("built")}`,
    place: BOOTH_PLACE,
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
  return {
    id: "loaf",
    label: "Bake your first loaf",
    hint: input.loafStep,
    why: "The Feed Grinder turns Wheat into Flour for the Oven. Eat the bread to restore energy.",
    ...(place && { place }),
  };
}

/** What has to be in the pantry for a Hearty Stew, by crop. */
const STEW_NEEDS: ReadonlyMap<MachineItemId, number> = new Map(RECIPE_CATALOGUE.stew.inputs.map((input) => [input.item, input.quantity]));
/** Grown for the counter; the catch goes with it. Radishes are bait, and bread is worth more eaten. */
const STORE_LOAD: readonly MachineItemId[] = STACKACRES_CROPS.filter((crop) => crop !== FISHING_BAIT_ITEM && townBuyerFor(crop) === "market-booth");
const GRAIN_LOAD: readonly MachineItemId[] = ["flour", "wheat"];
const LOAD_TRIP_GOLD = 15;

/** The better of the two loads for town: the store's, or the grain. What the first stew needs stays home once there is a pot for it. */
function sellLoad(input: FarmGoalInput, keepForStew: boolean): FarmGoal | null {
  if (!timeForTown(input.hour)) return null;
  const spare = (item: MachineItemId) => Math.max(0, inventoryQuantity(input.inventory, item) - (keepForStew ? (STEW_NEEDS.get(item) ?? 0) : 0));
  const worth = (item: MachineItemId) => spare(item) * machineItemSellPrice(item);
  const store = fishingOver(input) ? [...STORE_LOAD, ...FISH_SPECIES] : STORE_LOAD;
  const total = (items: readonly MachineItemId[]) => items.reduce((sum, item) => sum + worth(item), 0);
  const [best] = ([["market-booth", store], ["grain-elevator", GRAIN_LOAD]] as const)
    .map(([buyer, items]) => ({ buyer, gold: total(items), fish: total(items.filter(isFishSpecies)), item: [...items].sort((a, b) => worth(b) - worth(a))[0] }))
    .sort((a, b) => b.gold - a.gold);
  if (best.gold < LOAD_TRIP_GOLD) return null;
  const { title } = TOWN_BUYERS[best.buyer];
  const kept = keepForStew && best.buyer === "market-booth"
    ? [...STEW_NEEDS].flatMap(([item, need]) => { const held = Math.min(need, inventoryQuantity(input.inventory, item)); return held > 0 ? [machineItemLabel(item, held)] : []; })
    : [];
  const keep = kept.length > 0 ? ` Keep ${andList(kept)} for your stew.` : "";
  return {
    id: `sell:${best.buyer}`,
    label: `Sell your ${best.fish > best.gold / 2 ? "fish" : machineItemNoun(best.item, 2)} in town`,
    hint: `Your load is worth ${best.gold.toLocaleString("en-US")} Gold at the ${title}.${keep || (best.buyer === "market-booth" ? " " + marketDirections("built") : " Take the west road and tap the counter inside.")}`,
    place: buyerPlace(best.buyer),
  };
}

function andList(parts: readonly string[]): string {
  return parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** The pot is up: the crops for the first stew, from seed to bowl. */
function growStew(input: FarmGoalInput, crops: FarmGoalInput["units"]): FarmGoal {
  const { inventory, openSeeds = [], day = 0, bareBeds = 0 } = input;
  const missing = [...STEW_NEEDS].flatMap(([item, need]) => {
    const short = need - inventoryQuantity(inventory, item);
    return short > 0 ? [{ crop: item as StackAcresCrop, short }] : [];
  });
  const needs = `Your first stew needs ${andList(missing.map(({ crop, short }) => machineItemLabel(crop, short)))}.`;
  const inGround = (crop: StackAcresCrop) => crops.filter((unit) => unit.stock === crop);
  const unsown = missing.filter(({ crop, short }) => inGround(crop).length * STACKACRES_YIELDS[crop].quantity < short).map(({ crop }) => crop);
  const names = (list: readonly StackAcresCrop[]) => andList(list.map((crop) => STACKACRES_CATALOGUE[crop].label));
  const tooCold = unsown.filter((crop) => !inSeason(crop, day));
  if (tooCold.length > 0) {
    return { id: "stew", label: "Your first stew can wait", hint: `${needs} ${names(tooCold)} won't grow outdoors in ${calendar(day).name}.` };
  }
  const buy = unsown.filter((crop) => openSeeds.includes(crop));
  if (buy.length > 0) {
    // One trip for all of it.
    const others = bareBeds > buy.length ? cheapSeeds(input) : "";
    return { id: "stew-seed", label: `Buy ${names(buy)} seed`, hint: `${needs} ${others ? `Get ${others} for your other beds while you're at Cora's.` : "Cora sells the seed."}`, place: SEED_PLACE };
  }
  // The soonest beds that cover it: one planted later does not put the stew back.
  const left = Math.max(1, ...missing.map(({ crop, short }) => {
    const mornings = inGround(crop).map((unit) => (unit.growDays ?? 0) - (unit.daysGrown ?? 0)).sort((a, b) => a - b);
    return mornings[Math.ceil(short / STACKACRES_YIELDS[crop].quantity) - 1] ?? 1;
  }));
  return { id: "stew", label: "Your stew is growing", hint: `${needs} ${left === 1 ? "It's ripe tomorrow morning." : `It's all ripe in ${left} mornings.`} Until then the day is yours.` };
}

/** From the first loaf to the first stew, which is what Ray asks for next: the farm's day, then the Gold for the pot. */
function stewGoal(input: FarmGoalInput, crops: FarmGoalInput["units"], noSeed: boolean): FarmGoal {
  const pot = (input.kitchen ?? []).filter((piece) => piece.kind === "stew_pot");
  const built = pot.length === 0;
  const pay = takePay(input, "");
  if (pay) return pay;
  const tending = tendBeds(crops);
  if (tending) return tending;
  if (built && [...STEW_NEEDS].every(([item, need]) => inventoryQuantity(input.inventory, item) >= need)) {
    return {
      id: "stew-cook",
      label: "Cook your first stew",
      hint: "Everything is in your bag. The Stew Pot is at the stove in your house.",
      why: "Eat stew to restore energy or deliver it when the Supply Board requests it for the shelter.",
      place: HOUSE,
    };
  }
  const piece = nextKitchenPiece(pot, input.canFish ?? false, "");
  if (piece?.place === HOUSE) return piece;
  if (!noSeed && canSowAt(input.hour)) return sowSeed(input);
  if (canSleepAt(input.hour)) return { id: "sleep", label: "Sleep until morning", hint: "Your bed is in the house. Crops grow at 6 AM.", place: HOUSE };
  const errand = sellLoad(input, built);
  if (errand) return errand;
  const stew = piece ? null : growStew(input, crops);
  if (stew?.id === "stew-seed") return stew;
  return todaysJob(input, "") ?? ((timeForTown(input.hour) && fillBeds(input, "")) || piece || stew!);
}

export function farmGoal(input: FarmGoalInput): FarmGoal | null {
  const goal = nextGoal(input);
  if (goal?.place?.tag !== BOOTH_PLACE.tag || input.marketProgress === "built") return goal;
  return boothSetup(input);
}

function boothSetup(input: FarmGoalInput): FarmGoal {
  const licensed = input.marketProgress === "licensed";
  return {
    id: licensed ? "build-booth" : "selling-license",
    label: licensed ? "Build your market booth" : "Get a selling license",
    hint: marketDirections(input.marketProgress),
    why: licensed
      ? "Your booth turns crops and fish into Gold for seeds and equipment."
      : "The free license lets you build a booth and sell your goods at the market.",
    place: licensed ? BOOTH_PLACE : { name: "Post Office", tag: "postoffice" },
  };
}

function nextGoal(input: FarmGoalInput): FarmGoal | null {
  if (!input.state || input.state.hidden) return null;
  const state = firstDaysChecklist(input.state, input.units);
  const crops = input.units.filter((unit) => !isLivestock(unit.stock));
  const noSeed = !Object.values(input.seedStock).some((held) => held && held > 0);
  if (input.gold === 0 && noSeed && !crops.length) {
    const produce = STACKACRES_CROPS.find((crop) => inventoryQuantity(input.inventory, crop) > 0 && townBuyerFor(crop));
    if (produce) return sellInTown(produce);
    const fish = sellFish(input, true);
    if (fish) return fish;
    if (input.canFish) {
      return {
        id: "fish-for-seed", label: "Fish for seed money", place: { name: "Home", tag: DOCK_GOAL },
        hint: "Cast without bait at the dock. Sell your catch at the market booth.",
      };
    }
  }
  if (firstDaysComplete(state)) return loafGoal(input, crops, noSeed) ?? (input.stewAhead ? stewGoal(input, crops, noSeed) : null);

  // Someone who planted without pulling a weed has moved past the weeds.
  const last = FIRST_DAYS_ITEMS.findLastIndex((item) => firstDaysDone(state, item.id));
  const next = FIRST_DAYS_ITEMS.slice(last + 1).find((item) => !firstDaysDone(state, item.id)) ?? firstDaysNext(state)!;
  const listed: FarmGoal = { id: next.id, label: next.label, hint: next.hint, why: next.why, ...(next.id === "clear" && { place: { name: "Home", tag: WEED_GOAL } }) };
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
  if (!firstDaysDone(state, "sell")) {
    const catchToSell = sellFish(input);
    if (catchToSell) return catchToSell;
    if (!picked && noSeed && crops.length && timeForTown(input.hour) && input.marketProgress !== "built") {
      return boothSetup(input);
    }
  }
  if (picked) return listed;
  if (!noSeed && canSowAt(input.hour)) return sowSeed(input);
  if (canSleepAt(input.hour)) return { id: "sleep", label: "Sleep until morning", hint: "Your bed is in the house. Crops grow at 6 AM.", place: HOUSE };
  // Seed bought today grows tonight, so the shop comes before an early bed.
  if (input.gold !== 0 && noSeed && crops.length <= STARTER_SEED_COUNT) {
    return { id: "seed", label: "Buy more seed", hint: `Your pouch is empty. Cora sells seed at ${SEED_SELLER_WHERE}.`, place: SEED_PLACE };
  }
  if (!picked && earlyNight(input.hour, crops)) {
    return { id: "early", label: "Turn in early", hint: `Your beds are in. Just this once, you can sleep before dark. Not tired? ${input.loafStep ?? "Fish off the dock."}`, place: HOUSE };
  }
  return { id: "wait", label: "Your crops grow overnight", hint: `You can sleep from 6 PM. Until then: ${input.loafStep ?? "fish off the dock or look round town."}` };
}
