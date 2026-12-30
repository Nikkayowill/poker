/**
 * Purchase against daily return, one row per investment, under a stated routine. These are the figures to re-read
 * before changing a price.
 */
import { BARN_CAPACITY_BONUS } from "@/lib/stackacres/barn";
import { STACKACRES_TOOL_TIER_DEFS, type StackAcresToolTier } from "@/lib/stackacres/equipment";
import { GREENHOUSE_BUILD_COST, GREENHOUSE_SLOT_CAP } from "@/lib/stackacres/greenhouse";
import { animalRows, cropRows, herdCap, lifetimeOf } from "./farm";
import { bestKitchen, crewHiringCost, housingPerDay, loungeRows, marketDay } from "./businesses";
import { machineRows, recipeRows } from "./making";
import { repairRows } from "./town";
import { cropIds, type Prices } from "./prices";

export interface Routine {
  /** Times a real day the player comes back. */
  sessions: number;
  /** Batches of each recipe made in a real day. */
  batchesPerDay: number;
  /** Gold of produce harvested in a real day, for tools that multiply a harvest. */
  harvestPerDay: number;
}

export const DEFAULT_ROUTINE: Routine = { sessions: 2, batchesPerDay: 10, harvestPerDay: 2_000 };

export interface InvestmentRow {
  investment: string;
  group: "animal" | "building" | "machine" | "business" | "tool" | "home";
  cost: number;
  netPerDay: number;
  paybackDays: number | null;
  annualRoi: number | null;
  basis: string;
}

function row(investment: string, group: InvestmentRow["group"], cost: number, netPerDay: number, basis: string, lastsDays = 365): InvestmentRow {
  return {
    investment, group, cost, netPerDay, basis,
    paybackDays: netPerDay > 0 ? cost / netPerDay : null,
    annualRoi: cost > 0 ? (netPerDay * Math.min(365, lastsDays)) / cost : null,
  };
}

export function investmentRows(prices: Prices, routine: Routine = DEFAULT_ROUTINE): InvestmentRow[] {
  const rows: InvestmentRow[] = [];
  const animals = animalRows(prices);
  for (const animal of animals.filter((a) => a.mode === "own")) {
    rows.push(row(animal.label.replace(" (owned)", ""), "animal", animal.entry, animal.profit * animal.cyclesPerRealDay(routine.sessions),
      `${routine.sessions} batches a day at most, fed from bought feed. It retires, so a year's return stops there`,
      lifetimeOf(animal, routine.sessions, routine.sessions * 15).realDays));
  }

  for (const animal of animals.filter((a) => a.mode === "market")) {
    const head = herdCap(false);
    rows.push(row(`${head} ${animal.animal === "hog" ? "hogs" : "steers"} (working stock)`, "animal", head * (animal.entry + animal.feedCost),
      head * animal.profit * animal.cyclesPerRealDay(routine.sessions),
      "Bought again each batch; the cost is what one batch ties up"));
  }

  const wood = prices["sell.wood"];
  const materials = (list: readonly { item: string; quantity: number }[]) =>
    list.reduce((sum, m) => sum + m.quantity * prices[`sell.${m.item}`], 0);

  const crops = cropRows(prices);
  const bestField = Math.max(...crops.map((c) => c.profitSprinkled * Math.min(routine.sessions, 96 / c.outdoorDaysAverage)));
  const bestGreen = Math.max(...crops.map((c) => c.profitSprinkled * Math.min(routine.sessions, 96 / c.greenhouseDays)));
  rows.push(row("Greenhouse", "building", prices["price.greenhouse"] + materials(Object.entries(GREENHOUSE_BUILD_COST).map(([item, quantity]) => ({ item, quantity }))),
    GREENHOUSE_SLOT_CAP * (bestGreen - bestField),
    "Gain over the same beds sprinkled outdoors; open ground is not scarce"));
  rows.push(row("Coop", "building", prices["building.coop"] + 25 * wood, 0, "Opens keeping hens; earns through them"));

  const recipes = recipeRows(prices);
  for (const machine of machineRows(prices)) {
    if (machine.machine === "feed_silo" || machine.machine === "barn") continue;
    const best = recipes.filter((r) => r.machine === machine.machine).sort((a, b) => b.added - a.added)[0];
    rows.push(row(machine.label, "machine", machine.cost, (best?.added ?? 0) * routine.batchesPerDay,
      `${routine.batchesPerDay} batches a day of ${best?.recipe ?? "nothing"}, over selling the inputs raw`));
  }
  const barn = machineRows(prices).find((m) => m.machine === "barn")!;
  const cow = animals.find((a) => a.animal === "cattle" && a.mode === "own")!;
  rows.push(row("Bigger Barn", "building",
    barn.cost + BARN_CAPACITY_BONUS * (prices["own.cattle"]),
    BARN_CAPACITY_BONUS * cow.profit * cow.cyclesPerRealDay(routine.sessions),
    "Two more owned cows; the longer feed window is not counted"));

  for (const venue of ["bakery", "restaurant"] as const) {
    const kitchen = bestKitchen(venue, "delivery", prices);
    rows.push(row(venue === "bakery" ? "Bakery" : "Restaurant", "business", prices[`price.${venue}`] + kitchen.staffCost,
      kitchen.net, `Three staff, one full fridge of ${kitchen.dishes[0]} ordered a day, left to run`));
    const farm = bestKitchen(venue, "farm", prices, (item) => item === "flour" || (cropIds as readonly string[]).includes(item));
    rows.push(row(`${venue === "bakery" ? "Bakery" : "Restaurant"} (farm supplied)`, "business", prices[`price.${venue}`] + farm.staffCost,
      farm.net, `Same, fridge of ${farm.dishes[0]} from crops and flour; inputs charged at sale value`));
    const herdFed = bestKitchen(venue, "farm", prices);
    rows.push(row(`${venue === "bakery" ? "Bakery" : "Restaurant"} (with a large herd)`, "business", prices[`price.${venue}`] + herdFed.staffCost,
      herdFed.net, `Fridge of ${herdFed.dishes[0]}; needs about 150 eggs and 75 milk a day`));
  }

  const loungeBest = Math.max(...loungeRows(prices).map((l) => l.netPerDay));
  rows.push(row("Lantern Lounge", "business", prices["price.lounge"], loungeBest, "48 of the best meal served a day, over selling it"));

  const emptyMarket = marketDay("", {}, prices);
  const stocked = marketDay("", { eggplant: 100_000 }, prices);
  rows.push(row("Market, shelves empty", "business", prices["price.market"], emptyMarket.pay, "Opening crew, no goods, one till a day"));
  rows.push(row("Market, eggplant stocked", "business", prices["price.market"], stocked.pay - stocked.stockValueAtBuyers,
    "Opening crew; stock charged at what the town buyers pay"));

  rows.push(row("City home", "home", prices["price.home"], housingPerDay(1, prices), "Rent collected once a day, once the chapel is repaired"));
  const chapel = repairRows(prices).find((r) => r.institution === "shelter" && r.stage === 1)!;
  rows.push(row("First city home, with the chapel repair", "home", prices["price.home"] + chapel.gold + chapel.materialValue, housingPerDay(1, prices),
    "The repair also takes 8 cooked meals or blankets delivered, 30 wood and 15 stone"));

  // Each is bought over the last, so it earns only what it adds to that one's own rich harvests.
  const share = (tier: StackAcresToolTier) => STACKACRES_TOOL_TIER_DEFS[tier].critChance * STACKACRES_TOOL_TIER_DEFS[tier].critBonus;
  for (const [tier, before] of [["iron-shovel", "trowel"], ["golden-spade", "iron-shovel"]] as const) {
    const def = STACKACRES_TOOL_TIER_DEFS[tier];
    rows.push(row(def.label, "tool", prices[`tool.${tier}`], routine.harvestPerDay * (share(tier) - share(before)),
      `On ${routine.harvestPerDay.toLocaleString("en-US")} Gold of harvest a day, over the ${STACKACRES_TOOL_TIER_DEFS[before].label}`));
  }
  return rows;
}

export { crewHiringCost };
