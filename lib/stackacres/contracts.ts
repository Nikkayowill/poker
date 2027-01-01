/** Town Contracts: orders for a processed good, paid in Gold. */

import { STACKACRES_STOCK, isStackAcresCrop, isLivestock, type StackAcresStock } from "./catalogue";
import { yieldItemOf } from "./items";
import type { StackAcresInventory } from "./inventory";
import { FISH, FISH_RARITIES, FISH_SPECIES, type FishSpecies } from "./fishing";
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

function contractUnitValue(item: MachineItemId): number {
  const recipe = RECIPE_IDS.find((id) => RECIPE_CATALOGUE[id].output.item === item);
  return recipe ? recipeRawGoldValue(recipe) : machineItemSellPrice(item);
}

export const CONTRACT_PREMIUM = 1.25;

const RUNG_INFLUENCE = [10, 25, 60] as const;

const SUPPLY_LADDERS: ReadonlyArray<readonly [MachineItemId, readonly [number, number, number]]> = [
  ["flour", [2, 4, 8]],
  ["bread", [2, 4, 8]],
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

export const CONTRACT_RUNGS: readonly ContractDef[] = SUPPLY_LADDERS.flatMap(([item, sizes]) =>
  sizes.map((quantity, index) => ({
    item,
    quantity,
    goldReward: Math.floor(CONTRACT_PREMIUM * contractUnitValue(item) * quantity),
    influenceReward: RUNG_INFLUENCE[index],
  })),
);

function rungsForItem(item: MachineItemId): readonly ContractDef[] {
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

export type StackAcresContractStatus = "open" | "fulfilled" | "passed";

export function isStackAcresContractStatus(value: string): value is StackAcresContractStatus {
  return value === "open" || value === "fulfilled" || value === "passed";
}

export function contractPassSpent(lastPassDay: string | null, today: string): boolean {
  return lastPassDay !== null && lastPassDay === today;
}

/**
 * What the browser keeps after a pass: the day it was spent, and the order that came in its place. The server is
 * what refuses a second pass. This only lets the board say so before the tap, for the order the pass brought in.
 */
export interface ContractPassMark {
  day: string;
  order: string;
}

export const CONTRACT_PASS_MARK_KEY = "sa-contract-pass:v1";

export function parseContractPassMark(raw: string | null): ContractPassMark | null {
  if (!raw) return null;
  try {
    const mark: unknown = JSON.parse(raw);
    if (typeof mark !== "object" || mark === null) return null;
    const { day, order } = mark as Record<string, unknown>;
    return typeof day === "string" && typeof order === "string" && day && order ? { day, order } : null;
  } catch {
    return null;
  }
}

/** True when this order is the one today's pass brought in, so another pass today would be refused. */
export function passSpentOnOrder(mark: ContractPassMark | null, orderId: string, today: string): boolean {
  return mark !== null && mark.day === today && mark.order === orderId;
}

/**
 * The goods this farm can really supply right now. A made good counts when there is a machine for its recipe AND
 * every input within reach; a raw good counts when it is within reach.
 */
export function contractableItems(farm: {
  machineKinds: readonly MachineKind[];
  ownedStocks: readonly StackAcresStock[];
  inventory: StackAcresInventory;
}): MachineItemId[] {
  // What the farm can produce again and again.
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

type Random = () => number;

/** The server rolls this once and stores the result; it is never re-derived on read. */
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

/**
 * What the town asks a farm that has never delivered to it. Any order at random could be sixteen Bluegill or a
 * rare Catfish, asked of someone who had just planted their first carrots. The first one is always the smallest
 * size of something within easy reach: a crop already in the barn if the town takes it, so it can be handed
 * straight over, else a crop the farm can grow, else the commonest fish in the lake. Same sizes and pay as any
 * other order; only which one is asked for changes.
 */
export function drawFirstContract(
  producible: readonly MachineItemId[],
  held: StackAcresInventory,
  random: Random = Math.random,
  /** The good just passed on, so a pass brings something else when there is anything else. */
  passed: MachineItemId | null = null,
): ContractDef | null {
  const every = SUPPLY_LADDERS.filter(([item]) => producible.includes(item)).map(([item]) => rungsForItem(item)[0]);
  const others = every.filter((rung) => rung.item !== passed);
  const smallest = others.length > 0 ? others : every;
  if (smallest.length === 0) return null;
  const pick = (pool: readonly ContractDef[]) => pool[Math.floor(random() * pool.length)];
  const crops = smallest.filter((rung) => isStackAcresCrop(rung.item));
  const inTheBarn = crops.filter((rung) => (held[rung.item] ?? 0) > 0);
  if (inTheBarn.length > 0) return pick(inTheBarn);
  if (crops.length > 0) return pick(crops);
  const fish = smallest.filter((rung) => (FISH_SPECIES as readonly string[]).includes(rung.item));
  // Commonest first: the kind most likely to be the one on the line.
  for (const rarity of FISH_RARITIES) {
    const easy = fish.filter((rung) => FISH[rung.item as FishSpecies].rarity === rarity);
    if (easy.length > 0) return pick(easy);
  }
  const least = Math.min(...smallest.map((rung) => rung.quantity));
  return pick(smallest.filter((rung) => rung.quantity === least));
}

export function canFulfillContract(
  held: number,
  contract: Pick<StackAcresContractRow, "quantity" | "status">,
): boolean {
  return contract.status === "open" && held >= contract.quantity;
}

export function contractProgress(held: number, required: number): number {
  if (required <= 0) return 1;
  return Math.min(1, Math.max(0, held / required));
}

export function isPostedRung(contract: StackAcresContractRow | null, def: ContractDef): boolean {
  return contract?.status === "open" && contract.item === def.item && contract.quantity === def.quantity;
}

/** The stored post keeps its own size and rewards, even if the catalogue changes. */
export function contractBoardRows(contract: StackAcresContractRow | null): readonly ContractDef[] {
  if (contract?.status !== "open") return [];
  return [contract, ...rungsForItem(contract.item).filter((def) => !isPostedRung(contract, def))];
}
