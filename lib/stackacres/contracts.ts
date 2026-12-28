/** Town Contracts: orders for a processed good, paid in Gold. */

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

function contractUnitValue(item: MachineItemId): number {
  const recipe = RECIPE_IDS.find((id) => RECIPE_CATALOGUE[id].output.item === item);
  return recipe ? recipeRawGoldValue(recipe) : machineItemSellPrice(item);
}

const CONTRACT_PREMIUM = 1.25;

const RUNG_INFLUENCE = [10, 25, 60] as const;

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

export const CONTRACT_RUNGS: readonly ContractDef[] = SUPPLY_LADDERS.flatMap(([item, sizes]) =>
  sizes.map((quantity, index) => ({
    item,
    quantity,
    goldReward: Math.floor(CONTRACT_PREMIUM * contractUnitValue(item) * quantity),
    influenceReward: RUNG_INFLUENCE[index],
  })),
);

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

export type StackAcresContractStatus = "open" | "fulfilled" | "passed";

export function isStackAcresContractStatus(value: string): value is StackAcresContractStatus {
  return value === "open" || value === "fulfilled" || value === "passed";
}

export function contractPassSpent(lastPassDay: string | null, today: string): boolean {
  return lastPassDay !== null && lastPassDay === today;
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
