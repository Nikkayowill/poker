/**
 * A day-by-day model of one player's farm. It is not a replay of taps: each real day the player has a budget of
 * active time, and the model spends it on the profile's activities using the game's prices, grow days, weather,
 * market quotes and settlement functions. Deterministic for a given seed.
 */
import { STRAW_PER_WHEAT_BED } from "@/lib/stackacres/items";
import { hashString, mulberry32 } from "@/lib/seeded-random";
import { STACKACRES_CATALOGUE, type StackAcresCrop } from "@/lib/stackacres/catalogue";
import { STACKACRES_TOOL_TIER_DEFS, type StackAcresToolTier } from "@/lib/stackacres/equipment";
import { MACHINE_CATALOGUE, type MachineKind } from "@/lib/stackacres/machines";
import { isSeedUnlocked } from "@/lib/stackacres/seed-unlocks";
import { marketQuote } from "@/lib/stackacres/regional-supply";
import { outdoorDays } from "@/lib/stackacres/regional";
import { effectiveGrowDays } from "@/lib/stackacres/crop-days";
import { cropStress, isRainyDay } from "@/lib/stackacres/weather";
import { baseYieldQuantity } from "@/lib/stackacres/items";
import { machineItemSellPrice } from "@/lib/stackacres/machine-items";
import { CARE_BONUS_CAP } from "@/lib/stackacres/barn";
import { SPRINKLER_DEFS } from "@/lib/stackacres/sprinklers";
import { HITS_TO_BREAK, REGROW_MS, STONE_NODE_IDS, STONE_PER_SWING } from "@/lib/stackacres/stone-nodes";
import { MENU_RULES } from "@/lib/stackacres/restaurant-menu";
import { GROCERY_ECONOMY } from "@/lib/stackacres/grocery-economy";
import { FRESH_REVIVAL, REVIVAL_STAGES, gateProgress } from "@/lib/stackacres/revival";
import { supplyInstitutionOf } from "@/lib/stackacres/institutions";
import { ordersFor } from "./town";
import { ASSUMPTIONS } from "./assumptions";
import type { KeptAnimal } from "@/lib/stackacres/bloodlines";
import { animalRows, herdCap, lifetimeOf, stageAfter } from "./farm";
import { bestKitchen, housingPerDay, loungeRows, marketDay, HOME_COUNT } from "./businesses";
import { farmBoardPerDay, fishingPerCast, huntingPerStalk, shiftOrderPay, weaponPrice, type Skill } from "./professions";
import { cropIds, type Prices } from "./prices";

export type Purchase =
  | { kind: "machine"; id: MachineKind }
  | { kind: "tool"; id: Exclude<StackAcresToolTier, "trowel"> }
  | { kind: "sprinklers"; count: number }
  | { kind: "animal"; id: "hen" | "pig" | "cattle"; count: number }
  | { kind: "market" }
  | { kind: "bakery" }
  | { kind: "restaurant" }
  | { kind: "lounge" }
  | { kind: "home"; count: number }
  /** The chapel's first repair. No home is sold before it, so it is put in front of the first one. */
  | { kind: "chapel" };

export interface Profile {
  id: string;
  label: string;
  minutesPerDay: number;
  sessions: number;
  skill: Skill;
  /** Shares of active time. */
  time: { farming: number; fishing: number; hunting: number; shift: number; chores: number };
  /** Most crop beds this player would look after. */
  beds: number;
  /** Market animals kept in stock, each re-bought when sold. */
  marketAnimals: { hog: number; steer: number };
  claimsBoard: boolean;
  goals: Purchase[];
}

export interface Scenario {
  profile: Profile;
  farmDays: number;
  seed: number;
  startGold: number;
  prices: Prices;
}

export const INCOME_SOURCES = [
  "crops", "animals", "fishing", "hunting", "shift", "board", "market", "kitchen", "lounge", "rent",
] as const;
export type IncomeSource = (typeof INCOME_SOURCES)[number];
export const SINKS = ["seeds", "animals", "investments"] as const;
export type Sink = (typeof SINKS)[number];
const PASSIVE: readonly IncomeSource[] = ["market", "kitchen", "lounge", "rent"];

export interface DayRecord {
  realDay: number;
  farmDay: number;
  cash: number;
  invested: number;
  income: number;
  spend: number;
}

export interface SimResult {
  profile: string;
  seed: number;
  farmDays: number;
  realDays: number;
  activeMinutes: number;
  startGold: number;
  endGold: number;
  invested: number;
  wealth: number;
  income: Record<IncomeSource, number>;
  sinks: Record<Sink, number>;
  passiveIncome: number;
  activeIncome: number;
  /** Real day each Gold threshold was first held in the wallet, or null. */
  reached: Record<number, { realDay: number; farmDay: number } | null>;
  bought: { purchase: string; cost: number; realDay: number; farmDay: number }[];
  /** Goods delivered through the Supply Board, and the Influence they earned. */
  town: { shelter: number; grocery: number; influence: number };
  unmet: string | null;
  daily: DayRecord[];
}

export const THRESHOLDS = [1_000, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000];

const DAY_COUNT_LIMIT = 4_000;
const CHAPEL = REVIVAL_STAGES.shelter[0];
const CHAPEL_STONE = CHAPEL.cost.materials.find((m) => m.item === "stone")?.quantity ?? 0;
const FIRST_CROPS: readonly StackAcresCrop[] = ["radish", "carrot", "wheat"];
/** The five stone outcrops, broken once each time they come back, over the minutes one farm day is played. */
export const STONE_PER_FARM_DAY = (STONE_NODE_IDS.length * HITS_TO_BREAK * STONE_PER_SWING) *
  ((ASSUMPTIONS.minutesPerFarmDay * 60_000) / REGROW_MS);

export function purchaseLabel(p: Purchase): string {
  switch (p.kind) {
    case "machine": return MACHINE_CATALOGUE[p.id].label;
    case "tool": return STACKACRES_TOOL_TIER_DEFS[p.id].label;
    case "sprinklers": return `${p.count} stone sprinklers`;
    case "animal": return `${p.count} ${p.id === "pig" ? "sheep" : p.id === "cattle" ? "cows" : "hens"}`;
    case "home": return `${p.count} city home${p.count > 1 ? "s" : ""}`;
    case "chapel": return "Chapel, first repair";
    default: return p.kind[0].toUpperCase() + p.kind.slice(1);
  }
}

export function purchaseCost(p: Purchase, prices: Prices): number {
  switch (p.kind) {
    case "machine": return prices[`machine.${p.id}`];
    case "tool": return prices[`tool.${p.id}`];
    case "sprinklers": return 0;
    case "animal": return prices[`own.${p.id}`] * p.count;
    case "market": return prices["price.market"];
    case "bakery": return prices["price.bakery"] + bestKitchen("bakery", "delivery", prices).staffCost;
    case "restaurant": return prices["price.restaurant"] + bestKitchen("restaurant", "delivery", prices).staffCost;
    case "lounge": return prices["price.lounge"];
    case "home": return prices["price.home"] * Math.min(p.count, HOME_COUNT);
    case "chapel": return prices["repair.shelter.1"];
  }
}

/** The crop that earns most per real day on the beds this player can tend, among those their machines unlock. */
function chooseCrop(
  s: Scenario, built: ReadonlySet<MachineKind>, sprinkled: boolean, growDay: number, farmDaysToday: number, cash: number, farmingSeconds: number,
) {
  let best = { crop: "radish" as StackAcresCrop, beds: 0, profit: 0, harvests: 0, seconds: 0 };
  for (const crop of cropIds) {
    if (!FIRST_CROPS.includes(crop) && !isSeedUnlocked(crop, built)) continue;
    const def = STACKACRES_CATALOGUE[crop];
    const grow = outdoorDays(crop, growDay, effectiveGrowDays(crop));
    // One harvest per visit, plus any further whole crops that fit inside the visit.
    const awayAndBack = Math.min(96 / grow, s.profile.sessions * (1 + Math.floor(farmDaysToday / s.profile.sessions / grow)));
    // A sprinkled bed ripens while the player is away, so every session can harvest it. A dry one only moves on
    // the days the player waters it.
    const harvests = sprinkled
      ? awayAndBack
      : def.needsWater ? farmDaysToday / grow : awayAndBack;
    if (harvests <= 0) continue;
    const handWaters = sprinkled || !def.needsWater ? 0 : grow;
    const yieldEach = baseYieldQuantity(crop) + (handWaters ? Math.min(CARE_BONUS_CAP, grow) : 0);
    const unit = s.prices[`sell.${crop}`];
    const perCycle = yieldEach * unit - s.prices[`seed.${crop}`];
    const secondsEach = ASSUMPTIONS.seconds.sowBed + handWaters * ASSUMPTIONS.seconds.waterBed;
    const byTime = Math.floor(farmingSeconds / (harvests * secondsEach));
    const byMoney = s.prices[`seed.${crop}`] > 0 ? Math.floor(cash / s.prices[`seed.${crop}`]) : Infinity;
    const beds = Math.max(0, Math.min(s.profile.beds, byTime, byMoney));
    const profit = beds * harvests * perCycle;
    if (profit > best.profit) best = { crop, beds, profit, harvests, seconds: beds * harvests * secondsEach };
  }
  return best;
}

/** Crop units sold today and what they fetch, when the town pays less after a day's worth (`rule.cropFullGold`). */
export function sellCrops(units: number, price: number, seedPerUnit: number, soldBefore: number, prices: Prices): { units: number; gold: number } {
  const full = prices["rule.cropFullGold"];
  const share = prices["rule.cropShareAfter"];
  if (full <= 0) return { units, gold: units * price };
  const atFull = Math.min(units, Math.max(0, full - soldBefore) / price);
  // Nobody sows what would sell for less than its seed.
  const after = price * share > seedPerUnit ? units - atFull : 0;
  return { units: atFull + after, gold: atFull * price + after * price * share };
}

export function simulate(s: Scenario): SimResult {
  const { profile, prices, seed } = s;
  const id = `sim-${profile.id}-${seed}`;
  const random = mulberry32(hashString(id));
  const farmDaysPerRealDay = profile.minutesPerDay / ASSUMPTIONS.minutesPerFarmDay;
  const sessionMinutes = profile.minutesPerDay / profile.sessions;
  const realDays = Math.min(DAY_COUNT_LIMIT, Math.ceil(s.farmDays / farmDaysPerRealDay));

  const income = Object.fromEntries(INCOME_SOURCES.map((k) => [k, 0])) as Record<IncomeSource, number>;
  const sinks = Object.fromEntries(SINKS.map((k) => [k, 0])) as Record<Sink, number>;
  const reached = Object.fromEntries(THRESHOLDS.map((t) => [t, null])) as SimResult["reached"];
  const built = new Set<MachineKind>();
  /** Animals bought together, and the batches each has given. They grow old by them and retire. */
  let herd: { kind: KeptAnimal; count: number; given: number }[] = [];
  const working = (kind: KeptAnimal) => herd.reduce((sum, group) => sum + (group.kind === kind ? group.count : 0), 0);
  const owned = { market: false, bakery: false, restaurant: false, lounge: false, chapel: false, homes: 0, sprinklers: 0 };
  const town = { shelter: 0, grocery: 0, influence: 0 };
  let tool: StackAcresToolTier = "trowel";
  let cash = s.startGold;
  let invested = 0;
  const goals = profile.goals.flatMap((goal, i): Purchase[] =>
    goal.kind === "home" && profile.goals.findIndex((g) => g.kind === "home") === i ? [{ kind: "chapel" }, goal] : [goal]);
  let today = 0;
  let ordersDue = 0;
  const board = ordersFor(() => ({ id, machines: [...built], stocks: herd.map((group) => group.kind) }), () => today);
  const bought: SimResult["bought"] = [];
  const daily: DayRecord[] = [];

  const animals = animalRows(prices);
  const fishCast = fishingPerCast(profile.skill, prices, seed, 4_000);
  const huntStalk = huntingPerStalk(profile.skill, prices, seed, 4_000);
  const marketEmpty = marketDay("", {}, prices).pay;
  const marketProducePerDay = marketDay("", { eggplant: 100_000 }, prices).unitsFromStock;
  let weapon = false;
  const kitchens = new Map<string, number>();
  // One fridge holds 300, so eggs and milk count only when the herd can lay or give that much in a day.
  const herdMakes = (kind: "hen" | "cattle") =>
    working(kind) * baseYieldQuantity(kind) * animals.find((a) => a.animal === kind && a.mode === "own")!.cyclesPerRealDay(profile.sessions, sessionMinutes);
  const farmGrows = (item: string) => {
    if (item === "eggs") return herdMakes("hen") >= MENU_RULES.fridgeHolds / 2;
    if (item === "milk") return herdMakes("cattle") >= MENU_RULES.fridgeHolds / 4;
    if (item === "flour") return built.has("mill");
    return (cropIds as readonly string[]).includes(item) &&
      (FIRST_CROPS.includes(item as StackAcresCrop) || isSeedUnlocked(item as StackAcresCrop, built));
  };
  let stone = 0;
  const kitchenFor = (venue: "bakery" | "restaurant") => {
    const key = `${venue}:${[...built].join()}:${farmGrows("eggs")}:${farmGrows("milk")}`;
    if (!kitchens.has(key)) kitchens.set(key, bestKitchen(venue, "farm", prices, farmGrows).net);
    return { net: kitchens.get(key)! };
  };

  for (let d = 0; d < realDays; d++) {
    const played = Math.min(farmDaysPerRealDay, s.farmDays - d * farmDaysPerRealDay);
    const fraction = played / farmDaysPerRealDay;
    const growDay = Math.floor(d * farmDaysPerRealDay);
    today = growDay;
    let dayIn = 0;
    let dayOut = 0;
    const earn = (source: IncomeSource, gold: number) => {
      const paid = Math.floor(gold);
      income[source] += paid;
      cash += paid;
      dayIn += paid;
    };
    const pay = (sink: Sink, gold: number) => {
      sinks[sink] += gold;
      cash -= gold;
      dayOut += gold;
    };

    // What waited while the player was away.
    if (owned.market) earn("market", marketEmpty * fraction);
    // One fridge a day from the farm's own goods, charged at what they would have sold for. An owner who would
    // lose by it leaves the kitchen shut.
    for (const venue of ["bakery", "restaurant"] as const) {
      if (!owned[venue]) continue;
      earn("kitchen", Math.max(0, kitchenFor(venue).net) * fraction);
    }
    if (owned.lounge) earn("lounge", Math.max(...loungeRows(prices).map((l) => l.netPerDay)) * fraction);
    if (owned.homes) earn("rent", housingPerDay(owned.homes, prices) * fraction);
    if (profile.claimsBoard) earn("board", farmBoardPerDay() * fraction);

    const seconds = profile.minutesPerDay * 60 * fraction;

    const casts = Math.min((seconds * profile.time.fishing) / ASSUMPTIONS.seconds.cast, 20 * played);
    earn("fishing", casts * fishCast * (0.9 + random() * 0.2));

    if (profile.time.hunting > 0) {
      if (!weapon && cash >= weaponPrice(profile.skill)) {
        pay("investments", weaponPrice(profile.skill));
        invested += weaponPrice(profile.skill);
        weapon = true;
      }
      if (weapon) {
        const stalks = Math.min((seconds * profile.time.hunting) / ASSUMPTIONS.seconds.stalk, 10 * played);
        earn("hunting", stalks * huntStalk * (0.9 + random() * 0.2));
      }
    }

    // Paid orders: six a farm day per kitchen the player does not own.
    const venues = 2 - Number(owned.bakery) - Number(owned.restaurant);
    const orders = Math.min((seconds * profile.time.shift) / ASSUMPTIONS.seconds.paidOrder, 6 * venues * played);
    earn("shift", orders * shiftOrderPay(profile.skill));

    // A retired animal makes room, and is replaced at full price only where another would earn it back.
    herd = herd.flatMap((group) => {
      if (stageAfter(group.kind, group.given) !== "resting") return [group];
      const row = animals.find((a) => a.animal === group.kind && a.mode === "own")!;
      const cost = row.entry * group.count;
      if (cash < cost || lifetimeOf(row, profile.sessions, profile.minutesPerDay).net <= 0) return [];
      pay("animals", cost);
      return [{ ...group, given: 0 }];
    });

    // Owned herd. Sheep and cows take a straw at every feed and straw only comes off wheat, so wheat beds are
    // set aside first. A herd the beds cannot keep in straw goes unfed for the difference.
    const herdBatches = (kind: "hen" | "pig" | "cattle") => {
      const row = animals.find((a) => a.animal === kind && a.mode === "own")!;
      return { row, batches: working(kind) * row.cyclesPerRealDay(profile.sessions, sessionMinutes) * fraction };
    };
    const straw = (["pig", "cattle"] as const).reduce((total, kind) => {
      const { row, batches } = herdBatches(kind);
      return total + batches * row.strawNeeded;
    }, 0);
    const wheatBeds = Math.min(profile.beds, Math.ceil(straw / STRAW_PER_WHEAT_BED));
    const strawCover = straw > 0 ? Math.min(1, (wheatBeds * STRAW_PER_WHEAT_BED) / straw) : 1;
    if (wheatBeds > 0) {
      pay("seeds", wheatBeds * prices["seed.wheat"]);
      earn("crops", wheatBeds * baseYieldQuantity("wheat") * prices["sell.wheat"]);
    }
    for (const kind of ["hen", "pig", "cattle"] as const) {
      if (!working(kind)) continue;
      const { row, batches } = herdBatches(kind);
      const old = herd.filter((group) => group.kind === kind && stageAfter(kind, group.given) === "old")
        .reduce((sum, group) => sum + group.count, 0) / working(kind);
      const fed = batches * (row.strawNeeded > 0 ? strawCover : 1);
      herd = herd.map((group) => (group.kind === kind ? { ...group, given: group.given + fed / working(kind) } : group));
      pay("animals", Math.min(cash, fed * row.feedCost));
      earn("animals", fed * (row.revenue - old * (row.revenue / baseYieldQuantity(kind))));
    }
    // Market animals are bought, fed and sold again each cycle.
    for (const kind of ["hog", "steer"] as const) {
      const want = profile.marketAnimals[kind];
      if (!want) continue;
      const row = animals.find((a) => a.animal === kind)!;
      const each = row.entry + row.feedCost;
      const head = Math.min(want, herdCap(built.has("barn")), Math.floor(cash / each));
      const batches = head * row.cyclesPerRealDay(profile.sessions, sessionMinutes) * fraction;
      pay("animals", batches * each);
      earn("animals", batches * row.revenue);
    }

    // Crops, with whatever cash the player will commit to seed.
    const farmingSeconds = Math.max(0, seconds * profile.time.farming - wheatBeds * ASSUMPTIONS.seconds.sowBed);
    const sprinkled = owned.sprinklers > 0;
    const bedLimit = sprinkled
      ? Math.floor(owned.sprinklers * SPRINKLER_DEFS.stone.pattern.length * ASSUMPTIONS.layoutEfficiency)
      : profile.beds;
    // Dry beds beyond the sprinklers are not modelled: a player with sprinklers keeps to the watered ground.
    const crop = chooseCrop(
      { ...s, profile: { ...profile, beds: Math.max(0, Math.min(profile.beds, bedLimit) - wheatBeds) } },
      built, sprinkled, growDay, played, cash * 0.8, farmingSeconds,
    );
    if (crop.beds > 0) {
      const rainDays = [...Array(Math.ceil(played))].filter((_, i) => isRainyDay(id, growDay + i)).length;
      // The day's market price, scaled with any what-if change to the list price.
      const quote = marketQuote(id, crop.crop, growDay).price * (prices[`sell.${crop.crop}`] / machineItemSellPrice(crop.crop));
      const def = STACKACRES_TOOL_TIER_DEFS[tool];
      const grow = outdoorDays(crop.crop, growDay, effectiveGrowDays(crop.crop));
      const hand = !sprinkled && STACKACRES_CATALOGUE[crop.crop].needsWater;
      const yieldEach = baseYieldQuantity(crop.crop) + (hand ? Math.min(CARE_BONUS_CAP, Math.max(0, grow - rainDays)) : 0);
      // Severe weather on an outdoor planting costs one produce (lib/server/stackacres/core.ts cropStart).
      const stressed = cropStress(id, crop.crop, growDay, grow) >= 4 ? 1 : 0;
      const cycles = crop.beds * crop.harvests;
      const perBed = Math.max(1, yieldEach - stressed) * (1 + def.critChance * def.critBonus);
      const seed = prices[`seed.${crop.crop}`];
      const wheatSold = wheatBeds * baseYieldQuantity("wheat") * prices["sell.wheat"];
      const { units, gold } = sellCrops(cycles * perBed, quote, seed / perBed, wheatSold, prices);
      pay("seeds", Math.ceil((units / perBed) * seed));
      earn("crops", gold);
      // A stocked Market sells the same produce at 1.75 times; the extra over the town buyers is the Market's.
      if (owned.market) earn("market", Math.min(units, marketProducePerDay * fraction) * quote * (GROCERY_ECONOMY.retailMultiplier - 1));
    }

    // Orders count for deliveries and Influence only. What they pay over a plain sale is small, and is left out.
    for (ordersDue += profile.sessions * ASSUMPTIONS.supplyOrdersPerVisit * fraction; ordersDue >= 1; ordersDue -= 1) {
      const order = board.next().value;
      if (!order) continue;
      town[supplyInstitutionOf(order.item)] += order.quantity;
      town.influence += order.influenceReward;
    }

    // Buy the next goals in order while they can be paid for. Sprinklers cost stone, not Gold.
    stone += STONE_PER_FARM_DAY * played;
    while (goals.length) {
      const next = goals[0];
      const cost = purchaseCost(next, prices);
      if (cash < cost) break;
      const stoneNeeded = next.kind === "sprinklers" ? next.count * SPRINKLER_DEFS.stone.stone : next.kind === "chapel" ? CHAPEL_STONE : 0;
      if (next.kind === "chapel" && !gateProgress(CHAPEL.gate, FRESH_REVIVAL, town).met) break;
      if (stone < stoneNeeded) break;
      stone -= stoneNeeded;
      goals.shift();
      pay("investments", cost);
      invested += cost;
      bought.push({ purchase: purchaseLabel(next), cost, realDay: d + 1, farmDay: Math.round((d + 1) * farmDaysPerRealDay) });
      if (next.kind === "machine") built.add(next.id);
      else if (next.kind === "tool") tool = next.id;
      else if (next.kind === "sprinklers") owned.sprinklers = Math.min(prices["rule.sprinklerCap"], owned.sprinklers + next.count);
      else if (next.kind === "animal") herd.push({ kind: next.id, count: next.count, given: 0 });
      else if (next.kind === "home") owned.homes = Math.min(HOME_COUNT, owned.homes + next.count);
      else owned[next.kind] = true;
    }

    for (const t of THRESHOLDS) {
      if (!reached[t] && cash >= t) reached[t] = { realDay: d + 1, farmDay: Math.round((d + 1) * farmDaysPerRealDay) };
    }
    daily.push({ realDay: d + 1, farmDay: Math.round(Math.min(s.farmDays, (d + 1) * farmDaysPerRealDay)), cash: Math.round(cash), invested, income: Math.round(dayIn), spend: Math.round(dayOut) });
  }

  const passiveIncome = PASSIVE.reduce((sum, k) => sum + income[k], 0);
  return {
    profile: profile.id,
    seed,
    farmDays: s.farmDays,
    realDays,
    activeMinutes: Math.round(s.farmDays * ASSUMPTIONS.minutesPerFarmDay),
    startGold: s.startGold,
    endGold: Math.round(cash),
    invested,
    wealth: Math.round(cash + invested),
    income,
    sinks,
    passiveIncome,
    activeIncome: INCOME_SOURCES.reduce((sum, k) => sum + income[k], 0) - passiveIncome,
    reached,
    bought,
    town,
    unmet: goals.length ? purchaseLabel(goals[0]) : null,
    daily,
  };
}

