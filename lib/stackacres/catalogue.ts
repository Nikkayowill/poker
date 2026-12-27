/**
 * StackAcres's whole economy in one file: what you can own, what it costs to
 * keep, and the capacity ladder that bounds how much of it you can run.
 *
 * EVERY NUMBER HERE IS IN GOLD. It used to be Bushels, the farm's own
 * currency, with `stackacresCapacityPrice` as the one Gold exception. Bushels
 * are gone -- a harvest is valued and paid in one step now, so a second
 * currency had nothing left to denominate.
 *
 * THE OLD SAFETY ARGUMENT IS GONE, as of 2026-09-12: StackAcres used to bound itself
 * with a flat daily Gold-output ceiling (Ante Up's own money-printer failure
 * mode was the thing being guarded against). That ceiling is gone -- see
 * ./exchange.ts's header for why -- so there is no longer a global output cap
 * for anything priced here to be calibrated against. Prices below still carry
 * their internal balance (seed against yield, muck at 40% of a tier's net, a
 * serving of feed under a tenth of what the animals that eat it earn); that
 * part of the argument survives the ceiling's removal untouched.
 *
 * THE CONVERSION: every Bushel price below was multiplied by 2, the exact rate
 * the old exchange window paid, before Bushels themselves were removed --
 * that is a historical fact about how these numbers were derived, not a
 * currently-enforced rate.
 *
 * Seed cost and yield are snapshotted onto the unit row at stocking and never
 * re-read here at collection -- the same rule StoredWordStackRound.wagerLadder
 * states: a retune must not change what an already-stocked unit returns.
 *
 * THERE IS NO PLOT GRID ANY MORE (see 2026-09-03's CLAUDE.md entry). A unit
 * you own is just a row -- see ./units.ts -- standing in whichever district
 * ./world.ts's `stockZone` says its kind lives in. What used to be "buy a
 * plot, then stock it" is now one step: buy the animal or crop directly.
 *
 * WHAT HOLDING IT COSTS is not here: Land Maintenance scales with the whole
 * estate rather than attaching to a tier, so it lives in ./upkeep.ts.
 *
 * CROP ROSTER (2026-09-12): the 22 CraftPix-rendered crops are gone --
 * stripped outright, not extended, in favour of the 16 crops in the supplied
 * Gr8FarmPack 2D pixel-art set (see scripts/prepare-stackacres-farmpack-crops.py).
 * Same "just found some" trade the CraftPix pass itself once made against the
 * original two hand-vector crops. Every id below is both the stock kind and
 * its own art id, same as before. Three tiers by seed cost/duration/yield --
 * see each tier's own comment below; TIER1/TIER2/TIER3's own numbers are
 * untouched by this swap, only which crop sits in which tier changed.
 *
 * WHEAT is the one crop grown for the Mill rather than for Gold: cheap,
 * ten minutes, four to a bed (see WHEAT below). It is a bed crop like any
 * other; the Workshop's own separate "wheat plots" are gone.
 */

import { STACKACRES_DAY_MS } from "./clock";
import type { MaterialCost } from "./machine-items";
import type { StackAcresShopLock } from "./shop-locks";

export const STACKACRES_CROPS = [
  // Early crops: minutes-long cycles with watering relevant to all field crops.
  // The longer windows on potato and wheat allow a player to be away without
  // turning either crop into an implausible no-water crop.
  "lettuce",
  "spinach",
  "radish",
  "onion",
  "carrot",
  "potato",
  "cabbage",
  // Tier 2 (medium): 55 seed / 90m / 40m thirst / 90 muck.
  "broccoli",
  "pepper",
  "bell_pepper",
  "celery",
  "green_bean",
  "tomato",
  // Tier 3 (slow/valuable): 120 seed / 4h / 90m thirst / 200 muck.
  "corn",
  "eggplant",
  // Wheat: 3 seed / 10m / 4 to a bed. Its own numbers, see WHEAT below.
  "wheat",
] as const;
export const STACKACRES_LIVESTOCK = ["hen", "pig", "cattle", "hog", "steer"] as const;

/**
 * Market animals: bought young at the sale barn, fattened on corn and feed,
 * and shipped back there for Gold by weight. They make nothing to collect.
 * See STACKACRES_MARKET_ANIMALS below and `shipStackAcresLivestock` in
 * lib/server/stackacres-service.ts.
 */
export const STACKACRES_MARKET_LIVESTOCK = ["hog", "steer"] as const;

export type StackAcresCrop = (typeof STACKACRES_CROPS)[number];
export type StackAcresLivestock = (typeof STACKACRES_LIVESTOCK)[number];
export type StackAcresMarketLivestock = (typeof STACKACRES_MARKET_LIVESTOCK)[number];
export type StackAcresStock = StackAcresCrop | StackAcresLivestock;

export const STACKACRES_STOCK: readonly StackAcresStock[] = [
  ...STACKACRES_CROPS,
  ...STACKACRES_LIVESTOCK,
];

export function isStackAcresStock(value: string): value is StackAcresStock {
  return (STACKACRES_STOCK as readonly string[]).includes(value);
}

export function isLivestock(stock: StackAcresStock): stock is StackAcresLivestock {
  return (STACKACRES_LIVESTOCK as readonly string[]).includes(stock);
}

/** Whether `stock` is a hog or steer, raised to sell rather than kept for what it makes. */
export function isMarketLivestock(stock: StackAcresStock): stock is StackAcresMarketLivestock {
  return (STACKACRES_MARKET_LIVESTOCK as readonly string[]).includes(stock);
}

export function isStackAcresCrop(value: string): value is StackAcresCrop {
  return (STACKACRES_CROPS as readonly string[]).includes(value);
}

/** Short, first-session guidance shown beside the seed price. Keep this about
 * purpose, not balance numbers: the catalogue owns the rules and the player
 * should learn what to do with a crop before doing the arithmetic. */
export function cropPurpose(crop: StackAcresCrop): string | null {
  switch (crop) {
    case "carrot":
      return "Fast money crop. Keep it watered while it grows.";
    case "potato":
      return "Bulk crop for Pierre's Stew Pot.";
    case "radish":
      return "Save it for gifts or fishing bait.";
    case "wheat":
      return "No watering needed. Feed hens or mill it into Flour.";
    default:
      return null;
  }
}

/**
 * Seeds of each crop bought from Ray's shop but not yet planted, keyed by
 * crop id. A missing key and an explicit 0 mean the same thing everywhere
 * this is read.
 *
 * LIVESTOCK IS NOT HERE. A Hen Coop/Sheep Pen/Cattle Pen is still stocked
 * straight for Gold via `stockStackAcres`'s unchanged path -- there is no
 * "hen seed" to buy ahead of time, only a crop has this two-step shape.
 */
export type SeedStock = Partial<Record<StackAcresCrop, number>>;

/** The most seed bags one purchase may buy -- same ceiling-on-a-single-request
 *  reasoning as the feed cap below: every money-moving route needs an upper
 *  bound on a body-supplied quantity that isn't just the player's own balance. */
export const STACKACRES_SEED_BAGS_PER_PURCHASE = 20;

export interface StackAcresStockDef {
  /** What the player calls it. */
  label: string;
  /** Gold debited when the unit is stocked for one cycle. */
  seedCost: number;
  /** Working time until it can be collected, excluding any time spent hungry. For a crop this is only
   *  `growDays` as real time, a nominal figure for estimates: readiness is counted in growing days. */
  durationMs: number;
  /**
   * How long after its last feed an animal goes hungry. Null for crops, which
   * do not eat -- that is the whole difference between the two tracks. A crop
   * yields little and an animal yields more, and each is tended its own way:
   * an animal is fed, a crop is watered (see `needsWater`).
   */
  hungerMs: number | null;
  /**
   * Whether a crop's soil has to be watered, once per growing day, for it to
   * grow that day. False for livestock, which drink from their own trough and
   * are tended by feeding, and for wheat, which grows on its own.
   *
   * A crop gains one day of growth at each 6 AM turnover, and only if it was
   * watered the day before (./crop-days.ts). A dry day costs a day, never the
   * yield. The soil dries again every morning, so watering is a daily chore.
   */
  needsWater: boolean;
  /**
   * Crops only: growing days from seed to ripe, at one day of growth per
   * watered growing day. Null for livestock, which run on `durationMs`.
   */
  growDays: number | null;
  /**
   * Whether neglect can cost this stock its PAYOUT rather than just its time.
   * `feedStackAcres`'s own doc comment states the game's general rule --
   * neglect costs you time, never Gold -- and `spoils: true` is the single,
   * narrow exception to it: only `hen` carries it. Everything else, every
   * crop and the Sheep/Cattle Pens included, is `spoils: false` and keeps the
   * general rule exactly as written: frozen until tended, yield always
   * eventually paid.
   *
   * The Hen Coop is the farm's starter tier, and it is deliberately the one
   * place this game asks for early, frequent attention rather than none at
   * all -- see `hungerMs` below, now shorter than the Coop's own
   * `durationMs`. A `spoils` unit that is still hungry at its own `readyAt`
   * voids that cycle outright (no payout) and starts a fresh one right then;
   * see `effectiveStackAcresCycle` in ./units.ts for the exact mechanics.
   *
   * Present (not optional) on every entry on purpose: a stock's spoil
   * behavior should read as a decision made at that entry, not an implicit
   * default nobody chose.
   */
  spoils: boolean;
  /**
   * What clearing this plot costs after a muck, in Gold. Scaled to the tier
   * on purpose: a single flat fee across tiers an order of magnitude apart
   * makes the cheapest one permanently negative. Twice the tier's net keeps
   * the expected cost at 40% of what the plot earned, on every tier -- there
   * is a test asserting exactly that.
   */
  muckFee: number;
  /**
   * Whether Gold can buy this kind outright and permanently (./market.ts).
   * False on tier 1 since 2026-09-11: its seed is 1 Gold, so the market's one
   * multiplier would price a permanent one at 50 Gold, and a permanent unit
   * pays no seed and never mucks. Tier 1 is the tier you work by hand.
   */
  ownableOutright: boolean;
}

/**
 * Crops are counted in growing days (6 AM to 6 AM), like Stardew: one day of
 * growth per watered day, so watering is a morning chore and sleeping is what
 * moves a crop along. Radish is 1 day so the first loop closes on the first
 * sleep, carrot 2, wheat 4, tier 2 six and tier 3 seven to eight.
 * Livestock and machines stay on real-time clocks.
 */
/** Carrot is the early active-money crop: cheap, quick, and thirsty enough
 * that staying on the farm matters. */
// Real maturity data informs the crop order, while these short timers are
// tuned for the opening loop: Carrot is the first active-money crop.
const CARROT = { seedCost: 1, durationMs: 2 * STACKACRES_DAY_MS, growDays: 2, hungerMs: null, needsWater: true, spoils: false, muckFee: 2, ownableOutright: false } as const;
const TIER1 = { seedCost: 1, durationMs: 2 * STACKACRES_DAY_MS, growDays: 2, hungerMs: null, needsWater: true, spoils: false, muckFee: 2, ownableOutright: false } as const;
const POTATO = { seedCost: 1, durationMs: 3 * STACKACRES_DAY_MS, growDays: 3, hungerMs: null, needsWater: true, spoils: false, muckFee: 2, ownableOutright: false } as const;
/** Radish is an early crop as in real vegetable maturity data; gifts and bait remain its game uses. */
const RADISH = { seedCost: 2, durationMs: 1 * STACKACRES_DAY_MS, growDays: 1, hungerMs: null, needsWater: true, spoils: false, muckFee: 2, ownableOutright: false } as const;
const TIER2 = { seedCost: 55, durationMs: 6 * STACKACRES_DAY_MS, growDays: 6, hungerMs: null, needsWater: true, spoils: false, muckFee: 90, ownableOutright: true } as const;
/** Wheat is the crop players can plant before leaving: it feeds hens and the
 * Mill, so its purpose is infrastructure rather than active cash. */
const WHEAT = { seedCost: 3, durationMs: 4 * STACKACRES_DAY_MS, growDays: 4, hungerMs: null, needsWater: false, spoils: false, muckFee: 26, ownableOutright: false } as const;
const TIER3 = { seedCost: 120, durationMs: 8 * STACKACRES_DAY_MS, growDays: 8, hungerMs: null, needsWater: true, spoils: false, muckFee: 200, ownableOutright: true } as const;

/** Each outright hen purchase consumes Straw. Cycle leases do not. */
export const STACKACRES_HEN_COOP_STRAW_COST = 12;

/**
 * Seed cost, time and hunger. What a unit YIELDS is in ./items.ts: the value
 * of a cycle is the snapshotted yield times what that produce is worth today,
 * not a payout baked in here.
 */
export const STACKACRES_CATALOGUE: Readonly<Record<StackAcresStock, StackAcresStockDef>> = {
  // ---- Tier 1 (fast/cheap). ----
  lettuce: { label: "Lettuce", ...TIER1 },
  spinach: { label: "Spinach", ...TIER1 },
  radish: { label: "Radish", ...RADISH },
  onion: { label: "Onion", ...TIER1, durationMs: 3 * STACKACRES_DAY_MS, growDays: 3 },
  carrot: { label: "Carrot", ...CARROT },
  potato: { label: "Potato", ...POTATO },
  cabbage: { label: "Cabbage", ...TIER1, durationMs: 3 * STACKACRES_DAY_MS, growDays: 3 },

  // ---- Tier 2 (medium). ----
  broccoli: { label: "Broccoli", ...TIER2 },
  pepper: { label: "Hot Pepper", ...TIER2 },
  bell_pepper: { label: "Bell Pepper", ...TIER2 },
  celery: { label: "Celery", ...TIER2 },
  green_bean: { label: "Green Bean", ...TIER2 },
  tomato: { label: "Tomato", ...TIER2 },

  // ---- Tier 3 (slow/valuable). ----
  // Corn's seed is cheaper than the rest of tier 3 so a bed of it pays at
  // the elevator's 30 a bushel and leaves corn over to fatten hogs on.
  corn: { label: "Corn", ...TIER3, durationMs: 7 * STACKACRES_DAY_MS, growDays: 7, seedCost: 75, muckFee: 150 },
  eggplant: { label: "Eggplant", ...TIER3 },
  wheat: { label: "Wheat", ...WHEAT },

  hen: {
    label: "Hen Coop",
    // 35 a cycle so a coop leased for a cycle clears a little at the
    // general store's 12 an egg (2026-10-02 retune).
    seedCost: 35,
    durationMs: 15 * 60 * 1000,
    // Retuned 2026-09-11 from 45 minutes (longer than the Coop's own cycle,
    // so a Hen could never actually go hungry) to 8 minutes, comfortably
    // inside the 15-minute cycle. The Hen Coop is the farm's starter tier,
    // and it now carries real, frequent feeding stakes from minute one: see
    // `spoils` above, the one exception to `feedStackAcres`'s "neglect costs
    // you time, never Gold" rule. A hen fed before its own `readyAt` behaves
    // exactly like every other animal -- frozen, never losing yield; only a
    // hen left hungry all the way through its own `readyAt` voids that cycle.
    hungerMs: 8 * 60 * 1000,
    needsWater: false,
    growDays: null,
    spoils: true,
    muckFee: 26,
    ownableOutright: true,
  },
  pig: {
    // Labelled a sheep, keyed as a pig. The tile pack has no pig and a pink
    // palette-swapped sheep reads as a pink sheep, so the words moved to meet
    // the art. The `pig` id stays exactly as it is -- it is the stored value on
    // every plot row, and renaming it would be a data migration to fix a
    // caption. Draw a pig and this one line goes back.
    label: "Sheep Pen",
    seedCost: 170,
    durationMs: 4 * 60 * 60 * 1000,
    hungerMs: 2 * 60 * 60 * 1000,
    needsWater: false,
    growDays: null,
    spoils: false,
    muckFee: 140,
    ownableOutright: true,
  },
  cattle: {
    label: "Cattle Pen",
    seedCost: 670,
    durationMs: 24 * 60 * 60 * 1000,
    hungerMs: 8 * 60 * 60 * 1000,
    needsWater: false,
    growDays: null,
    spoils: false,
    muckFee: 580,
    ownableOutright: true,
  },
  // Market animals. The seed cost is the feeder's price at the sale barn.
  // Never sold outright: a hog or steer is bought to be shipped.
  hog: {
    label: "Hog",
    seedCost: 250,
    durationMs: 2 * 60 * 60 * 1000,
    hungerMs: 30 * 60 * 1000,
    needsWater: false,
    growDays: null,
    spoils: false,
    muckFee: 700,
    ownableOutright: false,
  },
  steer: {
    label: "Steer",
    seedCost: 1_000,
    durationMs: 12 * 60 * 60 * 1000,
    hungerMs: 3 * 60 * 60 * 1000,
    needsWater: false,
    growDays: null,
    spoils: false,
    muckFee: 3_200,
    ownableOutright: false,
  },
};

/**
 * What a market animal is worth at the sale barn. It arrives at `baseWeight`
 * (snapshotted onto the row as its yield, and the database trigger caps it
 * there). Each serving of one of `fattensOn` adds one more, up to
 * `maxFeedWeight`, and the sale barn pays `pricePerWeight` for each.
 */
export interface StackAcresMarketAnimalDef {
  /** What the sale barn calls the young one you buy. */
  feederLabel: string;
  baseWeight: number;
  maxFeedWeight: number;
  pricePerWeight: number;
  /** The shelf items that put weight on, best first. */
  fattensOn: readonly ("corn" | "cattle_feed")[];
}

export const STACKACRES_MARKET_ANIMALS: Readonly<Record<StackAcresMarketLivestock, StackAcresMarketAnimalDef>> = {
  hog: { feederLabel: "Feeder Pig", baseWeight: 6, maxFeedWeight: 4, pricePerWeight: 100, fattensOn: ["corn", "cattle_feed"] },
  steer: { feederLabel: "Calf", baseWeight: 13, maxFeedWeight: 4, pricePerWeight: 200, fattensOn: ["cattle_feed"] },
};

/** The weight a market animal will ship at: its base plus what feed added, never past the cap. */
export function marketAnimalWeight(stock: StackAcresMarketLivestock, yieldQuantity: number, feedBonus: number): number {
  const def = STACKACRES_MARKET_ANIMALS[stock];
  return yieldQuantity + Math.max(0, Math.min(def.maxFeedWeight, feedBonus));
}

/** What a market animal of that weight fetches at the sale barn, in Gold. */
export function marketAnimalPrice(stock: StackAcresMarketLivestock, weight: number): number {
  return weight * STACKACRES_MARKET_ANIMALS[stock].pricePerWeight;
}

/**
 * Feed, sold in shipments and priced in Gold. Priced per serving against
 * the tiers that actually eat: a Sheep Pen wants one serving a cycle and a
 * Cattle Pen two or three, so a serving has to cost well under a tenth of
 * those tiers' net or feeding costs more than the animal earns.
 */
export interface StackAcresFeedDef extends StackAcresShopLock {
  label: string;
  cost: number;
  servings: number;
}

/**
 * A shipment is gated on the land, not on the purse.
 *
 * The Feed Sack carries no lock and never will: it is the shelf's floor, and
 * an animal that has gone hungry has to be feedable by whoever is standing
 * there -- doubly so now that the Hen Coop's own `hungerMs` sits inside its
 * cycle (see `spoils` in STACKACRES_CATALOGUE above), so a Farmstead-only
 * farm needs the Feed Sack from its very first cycle. The Bulk Shipment is
 * the volume rung, and it asks for the Fold -- which is exactly where
 * feeding stops being one Hen Coop's occasional errand and starts being a
 * standing chore across a real herd. A farm that only keeps hens has no use
 * for twenty servings at once.
 *
 * No live farm is stranded by this. `sectors` is derived, so anybody already
 * keeping sheep reads as holding the Fold whether or not they ever paid to
 * clear it -- see lib/stackacres/shop-locks.ts's header.
 */
export const STACKACRES_FEED: Readonly<Record<string, StackAcresFeedDef>> = {
  feed_sack: { label: "Feed Sack", cost: 96, servings: 6 },
  bulk_shipment: {
    label: "Bulk Shipment",
    cost: 280,
    servings: 20,
    requiredQuestFlag: "cleared_wallow",
  },
};

export const STACKACRES_FEED_IDS = Object.keys(STACKACRES_FEED);

/** The most shipments one purchase may buy -- same ceiling-on-a-single-request
 *  reasoning as STACKACRES_SEED_BAGS_PER_PURCHASE above. */
export const STACKACRES_FEED_SHIPMENTS_PER_PURCHASE = 20;

/**
 * The cap is per KIND now, not per track. It used to be one shared budget of
 * 3 across all three livestock kinds -- an artifact of the single-grid era,
 * when a Hen Coop and a Cattle Pen competed for the same handful of plots.
 * Since the pen-zoning pass put each kind in its own district, and now that
 * there is no plot ladder to physically bound them at all, a shared cap makes
 * no sense: three cattle at Ox Fields no longer has anything to do with
 * whether a Hen Coop is buyable at the Farmstead. Every kind gets its own
 * free base of 3, same number as the old shared cap, extendable by Gold.
 *
 * LIVESTOCK ONLY, since 2026-09-11: a pen is a physical enclosure, so it
 * still makes sense to bound how many hens/pigs/cattle occupy one. A crop bed
 * is not -- there was never a real reason a farmer could run three tomato
 * plants and not a fourth, and the cap only ever forced a Gold purchase
 * (`STACKACRES_CAPACITY_PRICE`) to lift a ceiling nobody asked for. Crops are
 * uncapped now; `isLivestock` is the switch everywhere this used to apply
 * uniformly.
 *
 * Mirrored by a BEFORE INSERT trigger on homestead_units (advisory-locked, so
 * two racing stockings cannot squeeze past it), reading the purchased slots
 * from homestead_capacity. The trigger skips the check entirely for crop
 * stocks now, same split as here.
 */
export const STACKACRES_BASE_CAP = 3;

/** How many extra slots Gold can buy for one livestock kind, on top of the
 *  free base. Crops have nothing to buy here any more -- see above. */
export const STACKACRES_MAX_EXTRA_CAP = 3;

export function capFor(extraSlots: number): number {
  return STACKACRES_BASE_CAP + Math.max(0, Math.min(STACKACRES_MAX_EXTRA_CAP, extraSlots));
}

/**
 * The chance a plot needs maintenance after a collection. Rolled ONCE on the
 * server inside the guarded settlement write and stored, never derived on
 * read: every other piece of this feature is a pure function of timestamps,
 * which is why it needs no background jobs, but a dice roll evaluated on read
 * would re-roll on every refetch and let a player reroll muck by pulling to
 * refresh.
 */
// Off since the 2026-10-02 economy rebase: a random cleanup bill on a
// harvest is not how a farm of that era lost money. The fee table stays so
// a stored muck row from before still reads.
export const STACKACRES_MUCK_CHANCE = 0;

/**
 * What buying one extra capacity slot costs, in Gold. Untouched by the
 * single-currency change: it was always Gold. Replaces the old flat plot price
 * (STACKACRES_PLOT_PRICE, 10,000 for any of plots 5-16): there is no land to
 * unlock any more, so Gold buys room the same way it always did, just
 * attached to a kind instead of a tile.
 *
 * Flat per kind, same "buy any slot, no forced order" reasoning that
 * flattened the old plot ladder -- a player buying the fourth Cattle Pen slot
 * without first buying a fourth Hen Coop slot is the point, not a gap to
 * guard against. Scaled BY kind, not flat across all four: a Cattle Pen slot
 * and a Hen Coop slot are not the same purchase, the same way land itself was
 * never priced against what a Cattle Pen alone was worth.
 *
 * Lives here rather than in market.ts because market.ts reads this module and
 * the reverse would be a cycle. market.ts re-exports it, so the Gold prices
 * can still all be read in one place. Still sunk, never returned: capacity is
 * progression, not principal, and it buys ROOM rather than income -- the cap
 * itself bounds how much can run at once.
 *
 * LIVESTOCK ONLY, since 2026-09-11: crops dropped out of `STACKACRES_BASE_CAP`
 * entirely, so there is no ceiling left for Gold to lift there. The 22 crop
 * entries this table used to carry (flat 5,000 each) are gone with it rather
 * than left as dead purchase options nobody can ever hit "already full" to
 * see.
 */
export const STACKACRES_CAPACITY_PRICE: Readonly<Record<StackAcresLivestock, number>> = {
  hen: 2_000,
  pig: 15_000,
  cattle: 40_000,
  hog: 8_000,
  steer: 25_000,
};

export function stackacresCapacityPrice(stock: StackAcresLivestock): number {
  return STACKACRES_CAPACITY_PRICE[stock];
}

/**
 * The timber a pen slot ALSO costs, on top of its Gold price.
 *
 * THE ONLY REPEATABLE MATERIAL SINK IN THE GAME, and that is the job it is
 * here to do: nine slots across the three kinds, so chopping still pays for
 * something long after the Mill and the Loom are up.
 *
 * WOOD ONLY, NEVER STONE, and the reason is not balance. Stone's three
 * boulders are GLOBAL rows shared by every player on the server
 * (lib/server/stone-node-store.ts), so a cost a player pays over and over
 * would put them in a queue behind strangers. The four trees are per
 * profile, so Wood can be asked for repeatedly without anyone else's farm
 * deciding how long it takes. Stone stays on one-time purchases.
 */
export const STACKACRES_CAPACITY_MATERIALS: Readonly<Record<StackAcresLivestock, readonly MaterialCost[]>> = {
  hen: [{ item: "wood", quantity: 5 }],
  pig: [{ item: "wood", quantity: 10 }],
  cattle: [{ item: "wood", quantity: 15 }],
  hog: [{ item: "wood", quantity: 8 }],
  steer: [{ item: "wood", quantity: 12 }],
};

export function stackacresCapacityMaterials(stock: StackAcresLivestock): readonly MaterialCost[] {
  return STACKACRES_CAPACITY_MATERIALS[stock];
}
