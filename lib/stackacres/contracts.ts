/**
 * Town Contracts: a premium door from a processed good back to Gold.
 *
 * ONE OPEN CONTRACT AT A TIME, deliberately. A board of several would let a
 * player bank up processed goods against whichever contract paid best,
 * which is a different game (arbitrage) from the one this is meant to be
 * (keep a machine fed, cash in what it makes). `homestead_contracts` mirrors
 * this in SQL with a partial unique index on `(profile_id) where status =
 * 'open'`, so the single-contract rule holds even against two racing tabs.
 *
 * NOT THE ONLY DOOR ANY MORE. `sellStackAcresItem` (lib/server/
 * stackacres-service.ts) can turn any inventory item into Gold at any time,
 * at that item's own (lower) sell price, to the townsperson who buys it.
 * A contract pays a small premium over that (see `CONTRACT_RUNGS`). Neither door is
 * capped any more (see lib/stackacres/exchange.ts's header for when and why
 * the flat daily ceiling this comment used to describe was removed).
 *
 * Town Influence (./town.ts) rides the same fulfillment, uncapped -- it is
 * progression, not currency, and spends nowhere, so it carries none of the
 * ceiling's risk.
 *
 * A CONTRACT IS ONLY EVER DRAWN FROM WHAT THE PLAYER CAN ACTUALLY MAKE, which
 * is why `drawContract` takes that set rather than reading the rungs
 * directly. With one open contract at a time and no way to cancel one, a
 * contract for a good this farm has no machine for is not a missed
 * opportunity -- it is a dead end that blocks every future contract too. That
 * was already reachable before the Dairy and the Loom existed (a player who
 * never placed a Mill could still be handed a Flour contract); three
 * processed goods make it the common case rather than the odd one.
 */

import { STACKACRES_STOCK, isStackAcresCrop, isLivestock, type StackAcresStock } from "./catalogue";
import { yieldItemOf } from "./items";
import type { StackAcresInventory } from "./inventory";
import { FISH_SPECIES } from "./fishing";
import { marketQuote } from "./regional-supply";
import { FRESH_SUPPLY_CROPS, isMachineItem, machineItemSellPrice, type MachineItemId } from "./machine-items";
import type { MachineKind } from "./machines";
import { RECIPE_CATALOGUE, RECIPE_IDS, recipeRawGoldValue, recipesForMachine } from "./recipes";
import { isSeedUnlocked } from "./seed-unlocks";

export interface ContractDef {
  item: MachineItemId;
  quantity: number;
  goldReward: number;
  influenceReward: number;
}

/** What one unit of `item` is worth for pricing an order: a made good's raw inputs
 *  (`recipeRawGoldValue`), or a raw good's own sell price. */
export function contractUnitValue(item: MachineItemId): number {
  const recipe = RECIPE_IDS.find((id) => RECIPE_CATALOGUE[id].output.item === item);
  return recipe ? recipeRawGoldValue(recipe) : machineItemSellPrice(item);
}

/** Every order pays this much over its goods' unit value. */
export const CONTRACT_PREMIUM = 1.25;

/** Influence by rung size (small, medium, large), the same for every good. */
const RUNG_INFLUENCE = [10, 25, 60] as const;

/**
 * The Community & Grocery Supply Board: each good the town takes, with its three order sizes.
 * Fresh crops and fish feed the grocery and shelter, cooked meals feed the shelter, and
 * blankets keep it warm (docs/stackacres-direction.md section 0).
 *
 * Sizes are set so a rare catch or a big dish asks for a few and a common one for more.
 * No Cheese or Cloth orders: neither is something the town's supply drive asks for.
 */
const SUPPLY_LADDERS: ReadonlyArray<readonly [MachineItemId, readonly [number, number, number]]> = [
  ["flour", [2, 4, 8]],
  ...FRESH_SUPPLY_CROPS.map((crop) => [crop, [3, 6, 12]] as const),
  ["bluegill", [4, 8, 16]],
  ["trout", [2, 4, 8]],
  ["catfish", [1, 2, 3]],
  ["fish_fry", [1, 2, 4]],
  ["fish_chowder", [1, 2, 4]],
  ["catfish_stew", [1, 2, 3]],
  ["stew", [2, 4, 8]],
  ["pot_pie", [1, 2, 4]],
  ["meat_pie", [1, 2, 4]],
  ["venison_stew", [1, 2, 3]],
  ["wool_blanket", [1, 2, 3]],
];

/**
 * The rungs a contract is drawn from.
 *
 * Every rung pays `CONTRACT_PREMIUM` (1.25x) over its goods' unit value, pinned by a test in
 * ./recipes.test.ts. That beats selling a made good (at most 1.15x raw, ./machine-items.ts) and
 * selling a raw good, so an order is worth filling, but only by a little: the farm's money is
 * still goods sold in bulk in town (2026-10-02 economy rebase).
 *
 * The premium is uniform on purpose. A ladder where one good paid better per unit would turn
 * the single open contract into an arbitrage puzzle, and there is no reroll, so it would just
 * be a bad draw the player is stuck with.
 */
export const CONTRACT_RUNGS: readonly ContractDef[] = SUPPLY_LADDERS.flatMap(([item, sizes]) =>
  sizes.map((quantity, index) => ({
    item,
    quantity,
    goldReward: Math.floor(CONTRACT_PREMIUM * contractUnitValue(item) * quantity),
    influenceReward: RUNG_INFLUENCE[index],
  })),
);

/** The three sizes of order for `item`, smallest first. */
export function rungsForItem(item: MachineItemId): readonly ContractDef[] {
  return CONTRACT_RUNGS.filter((rung) => rung.item === item);
}

export interface StackAcresContractRow {
  id: string;
  item: MachineItemId;
  quantity: number;
  goldReward: number;
  influenceReward: number;
  status: StackAcresContractStatus;
  createdAt: string;
}

/**
 * Three terminal states, not two.
 *
 * `passed` is the release valve on a board that is one slot wide and has no
 * cancel: a rung the farm can make but the player does not want would
 * otherwise sit there until it was filled. It is capped at one per UTC day
 * (`contractPassSpent` below), because an uncapped pass is a reroll button
 * and the single slot exists precisely to stop the board becoming an
 * arbitrage puzzle.
 */
export type StackAcresContractStatus = "open" | "fulfilled" | "passed";

export function isStackAcresContractStatus(value: string): value is StackAcresContractStatus {
  return value === "open" || value === "fulfilled" || value === "passed";
}

/**
 * Whether today's pass is already gone.
 *
 * Takes the day strings rather than dates so the caller owns the clock, the
 * same posture every other timed rule in StackAcres takes. `lastPassDay` is
 * null for a player who has never passed one.
 */
export function contractPassSpent(lastPassDay: string | null, today: string): boolean {
  return lastPassDay !== null && lastPassDay === today;
}

/**
 * The goods this farm can really supply right now. A made good counts when there is a machine
 * for its recipe AND every input within reach; a raw good counts when it is within reach. A
 * machine alone is not enough: a Dairy on a farm with no cattle would be handed a Cheese order
 * it can never fill, and with one open contract and one pass a day that is a stuck board.
 *
 * An input is within reach when the farm already holds some, when it is the produce of a crop
 * whose seed Ray sells this farm (see ./seed-unlocks.ts), when a kind of livestock the farm owns
 * yields it, when it is a pond fish (the rod is free and the pond is on every Homestead), or when
 * another recipe the farm can run makes it. That last one is why this runs to a fixed point:
 * Cake needs Flour, and Flour needs a Mill.
 */
export function contractableItems(farm: {
  machineKinds: readonly MachineKind[];
  ownedStocks: readonly StackAcresStock[];
  inventory: StackAcresInventory;
}): MachineItemId[] {
  // What the farm can produce again and again. Only these are ever posted: an order for a good the farm merely
  // holds a few of (a leftover blanket, say) could never be refilled once those are gone.
  const producible = new Set<MachineItemId>(FISH_SPECIES);
  const built = new Set(farm.machineKinds);
  for (const stock of STACKACRES_STOCK) {
    const item = yieldItemOf(stock);
    if (item && !isLivestock(stock) && isSeedUnlocked(stock, built)) producible.add(item);
  }
  for (const stock of farm.ownedStocks) {
    const item = isLivestock(stock) ? yieldItemOf(stock) : null;
    if (item) producible.add(item);
  }
  // Held goods still count as recipe inputs: a farm with milk on the shelf can make Cheese today.
  const reachable = new Set<MachineItemId>(producible);
  for (const [item, quantity] of Object.entries(farm.inventory)) {
    if ((quantity ?? 0) > 0 && isMachineItem(item)) reachable.add(item);
  }

  const recipes = [...new Set(farm.machineKinds)].flatMap((kind) => recipesForMachine(kind));
  for (let grew = true; grew; ) {
    grew = false;
    for (const id of recipes) {
      const recipe = RECIPE_CATALOGUE[id];
      if (producible.has(recipe.output.item)) continue;
      if (!recipe.inputs.every((input) => reachable.has(input.item))) continue;
      producible.add(recipe.output.item);
      reachable.add(recipe.output.item);
      grew = true;
    }
  }
  return [...producible];
}

/** A source of numbers in [0, 1). Injected so a test can make it boring --
 *  the same seam ./world.ts's `Random` is. */
export type Random = () => number;

/**
 * Draws one rung at random from the goods this farm can actually make.
 *
 * Null when `producible` is empty or names nothing any rung asks for -- the
 * caller answers that as "place a machine first" rather than posting a
 * contract nobody can ever close. See the header.
 *
 * Pure -- the server calls this with `Math.random` and stamps the result onto
 * a row exactly once, the same "rolled once, never re-derived on read" rule
 * ./catalogue.ts's muck chance follows.
 */
export function drawContract(
  producible: readonly MachineItemId[],
  random: Random = Math.random,
  market?: { profile: string; day: number },
): ContractDef | null {
  const eligible = CONTRACT_RUNGS.filter((rung) => producible.includes(rung.item));
  if (eligible.length === 0) return null;
  if (!market) return eligible[Math.floor(random() * eligible.length)];
  const weighted = eligible.flatMap(rung => {
    if (!isStackAcresCrop(rung.item)) {
      const dish = RECIPE_IDS.find(id => RECIPE_CATALOGUE[id].output.item === rung.item);
      if (!dish) return [rung];
      // Kitchens order larger runs when their regional ingredients are plentiful.
      const plentiful = RECIPE_CATALOGUE[dish].inputs.some(({ item }) =>
        isStackAcresCrop(item) && marketQuote(market.profile, item, market.day).stock >= rung.quantity);
      return plentiful ? [rung, rung] : [rung];
    }
    const { shortage } = marketQuote(market.profile, rung.item, market.day);
    if (shortage === 0) return [];
    const requested = shortage <= 3 ? 3 : 6;
    return rung.quantity === requested ? Array<ContractDef>(shortage + 1).fill(rung) : [];
  });
  const pool = weighted.length ? weighted : eligible;
  return pool[Math.floor(random() * pool.length)];
}

export function canFulfillContract(
  held: number,
  contract: Pick<StackAcresContractRow, "quantity" | "status">,
): boolean {
  return contract.status === "open" && held >= contract.quantity;
}

/**
 * How far along the board a rung is, as a 0..1 fraction, for a progress bar
 * to scale itself by.
 *
 * Clamped at both ends deliberately. A held count ABOVE the requirement is
 * still a full bar rather than an overflowing one -- surplus Flour is not
 * extra progress, it is just Flour -- and a `required` of zero reads as done
 * rather than dividing by nothing. Pure, so the bar and the button below it
 * cannot disagree about whether a rung is ready.
 */
export function contractProgress(held: number, required: number): number {
  if (required <= 0) return 1;
  return Math.min(1, Math.max(0, held / required));
}

/**
 * Whether `contract` is the board rung `def` -- what lets the town board draw
 * three rungs and mark the one actually posted.
 *
 * Matched on item AND quantity rather than on an id, because a rung in
 * CONTRACT_RUNGS has no id: the id is minted when the row is written, and the
 * board is drawn from the table. Two rungs asking for the same quantity of
 * the same item would be indistinguishable here, which is why the table has
 * none -- if one is ever added, give the rungs their own stable keys first.
 */
export function isPostedRung(contract: StackAcresContractRow | null, def: ContractDef): boolean {
  return contract !== null && contract.item === def.item && contract.quantity === def.quantity;
}
