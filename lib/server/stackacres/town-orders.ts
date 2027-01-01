import "server-only";

/**
 * Selling to the town: Supply Board orders, the supply bus, the Farm Board and plain sales.
 */

import { isMachineItem, type MachineItemId, machineItemLabel, machineItemNoun, machineItemSellPrice } from "@/lib/stackacres/machine-items";
import {
  adjustStackAcresInventory,
  buildStackAcresMarketBooth,
  readStackAcresSecretLedgerQty,
  recordStackAcresFlag,
  createStackAcresContract,
  listStackAcresFilledSupply,
  listStackAcresMachines,
  listStackAcresUnits,
  passStackAcresContract as passStoredContract,
  readStackAcresInventory,
  readStackAcresLastContractPassDay,
  readStackAcresOpenContract,
} from "../stackacres-store";
import { canFulfillContract, contractableItems, contractPassSpent, drawContract, drawFirstContract } from "@/lib/stackacres/contracts";
import { secureRandom } from "@/lib/secure-random";
import { ensureProfile, FARM_SAVE_GONE } from "../profile-store";
import { stackacresExchangeDay, untilNextExchangeDay } from "@/lib/stackacres/exchange";
import { inventoryQuantity } from "@/lib/stackacres/inventory";
import { readGrocery } from "../stackacres-grocery-store";
import { loadSupplyBus, settleSupplyBuses } from "../stackacres-supply-bus-service";
import { readStackAcresClockOffset } from "../stackacres-clock-store";
import { claimFarmBoardReward } from "../stackacres-farm-board-service";
import { buyerTakes, isTownBuyer, TOWN_BUYERS, townBuyerFor } from "@/lib/stackacres/town-buyers";
import { payStackAcresSale, recordStackAcresSale } from "../stackacres-sale-store";
import { isStackAcresCrop } from "@/lib/stackacres/catalogue";
import { marketQuote } from "@/lib/stackacres/regional-supply";
import { stackacresUpkeepDay } from "@/lib/stackacres/upkeep";
import { ArcadeRequestError } from "../arcade-request";
import { SAVE_GONE_REASON } from "@/lib/stackacres/save-visit";
import {
  busFarmFor,
  farmGrowDay,
  landFee,
  recordFarmEvents,
  refusal,
  StackAcresRequestError,
  type StackAcresView,
  view,
  viewAfresh,
} from "./core";
import { BAKERY_BREAD_PRICE, MARKET_BOOTH_FLAG, MARKET_BOOTH_WOOD, SELLING_LICENSE_FLAG } from "@/lib/stackacres/town-trade";
import { finishPendingPayments, payForChange, PAYOUT_OWED, payReceipt, recordPayout } from "./payments";

/**
 * The next order for this farm, from the goods it can make: with one contract at a time, an unfulfillable one
 * blocks every future one. A farm that has never delivered is asked for something small from its beds, on a first
 * ask and after passing on one alike.
 */
async function drawContractFor(profileId: string, now: Date, passed: MachineItemId | null = null) {
  const [machines, units, inventory, filled] = await Promise.all([
    listStackAcresMachines(profileId),
    listStackAcresUnits(profileId),
    readStackAcresInventory(profileId),
    listStackAcresFilledSupply(profileId),
  ]);
  const producible = contractableItems({
    machineKinds: machines.map((machine) => machine.kind),
    ownedStocks: units.map((unit) => unit.stock),
    inventory,
  });
  if (filled.length === 0) return drawFirstContract(producible, inventory, secureRandom, passed);
  return drawContract(producible, secureRandom, { profile: profileId, day: await farmGrowDay(profileId, now) });
}

export async function requestStackAcresContract(
  token: string,
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);

  const existing = await readStackAcresOpenContract(profile.id);
  if (existing) {
    throw await refusal(profile.id, now, "The town already has a contract open for you.");
  }

  const def = await drawContractFor(profile.id, now);
  if (!def) {
    throw await refusal(profile.id, now, "The town has nothing to ask for yet. Place a machine first.");
  }
  // Null means a concurrent tab posted one first; the view shows it.
  await createStackAcresContract(profile.id, def);

  return view(profile, now);
}

/**
 * At most once per UTC day, read off the newest passed contract. The status guard makes a double tap spend one
 * day.
 */
export async function passStackAcresContract(
  token: string,
  now = new Date(),
  expectedContractId?: string,
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);

  const existing = await readStackAcresOpenContract(profile.id);
  if (expectedContractId !== undefined && existing?.id !== expectedContractId) {
    throw await refusal(profile.id, now, "The town order changed. Check the board again.");
  }
  if (!existing) {
    throw await refusal(profile.id, now, "There is no contract to pass on.");
  }

  const today = stackacresExchangeDay(now);
  if (contractPassSpent(await readStackAcresLastContractPassDay(profile.id), today)) {
    throw await refusal(
      profile.id,
      now,
      `You have already passed on an order today. You can pass again in ${untilNextExchangeDay(now)}.`,
    );
  }

  const passed = await passStoredContract(existing, now);
  if (!passed) {
    throw await refusal(profile.id, now, "That contract is already settled.");
  }

  const def = await drawContractFor(profile.id, now, existing.item);
  if (def) await createStackAcresContract(profile.id, def);

  return view(profile, now);
}

export async function fulfillStackAcresTownContract(
  token: string,
  now = new Date(),
  expectedContractId?: string,
): Promise<StackAcresView & { contractReward: { gold: number; influence: number; upkeep?: number } }> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);

  const contract = await readStackAcresOpenContract(profile.id);
  if (expectedContractId !== undefined && contract?.id !== expectedContractId) {
    throw await refusal(profile.id, now, "The town order changed. Check the board again.");
  }
  if (!contract) {
    throw await refusal(profile.id, now, "There is no contract open right now.", 404);
  }

  const inventory = await readStackAcresInventory(profile.id);
  if (!canFulfillContract(inventoryQuantity(inventory, contract.item), contract)) {
    throw await refusal(profile.id, now, `This contract needs ${machineItemLabel(contract.item, contract.quantity)}.`);
  }

  const receipt = await recordPayout(profile.id, now, {
    kind: "stackacres_contract",
    source: { type: "contract", contract },
    gross: contract.goldReward,
    fee: await landFee(profile.id),
  });
  if (!receipt) {
    throw await refusal(profile.id, now, "That contract was already settled.");
  }
  // `contractReward.gold` below is the full reward; `upkeep` is what the land fee kept of it.
  await payReceipt(receipt, profile.id);

  await recordFarmEvents(profile.id, [{ kind: "contract-fulfilled" }], now);
  return {
    ...(await viewAfresh(token, now)),
    contractReward: {
      gold: contract.goldReward,
      influence: contract.influenceReward,
      ...(receipt.net < contract.goldReward ? { upkeep: contract.goldReward - receipt.net } : {}),
    },
  };
}

const BUS_REFUSALS = {
  "not-here": "The town truck isn't here right now.",
  "not-wanted": "The truck has all it needs of that.",
  "none-to-load": "You have none of that in the barn.",
  busy: "The truck was busy. Try that again.",
} as const;

/** Puts goods from the barn on the supply bus. Pays nothing: the Gold comes when the bus leaves. */
export async function loadStackAcresSupplyBus(
  token: string,
  input: { item: string; quantity: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  if (!isMachineItem(input.item) || !Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw await refusal(profile.id, now, "Load a real amount of something the truck wants.", 400);
  }
  // The bus is the Market's mass supply run. Until the Market is theirs, the town's orders are the local ones.
  if ((await readGrocery(profile.id)) === null) {
    throw await refusal(profile.id, now, "The town truck is the Market owner's to load. Take the Market over from Mr. Marlowe first.", 400);
  }
  const result = await loadSupplyBus(profile.id, await busFarmFor(profile.id), input.item, input.quantity, await readStackAcresClockOffset(profile.id), now);
  if (!result.ok) {
    throw await refusal(profile.id, now, BUS_REFUSALS[result.reason], result.reason === "busy" ? 409 : 400);
  }
  return viewAfresh(token, now);
}

export async function settleStackAcresSupplyBuses(token: string, now = new Date()): Promise<StackAcresView & { busSettled: { settled: number; gold: number } }> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  const { unpaid, ...busSettled } = await settleSupplyBuses(profile.id, await readStackAcresClockOffset(profile.id), now);
  // 500, not 503: resending would find the bus already gone.
  if (unpaid) throw new StackAcresRequestError(PAYOUT_OWED, 500);
  return { ...(await viewAfresh(token, now)), busSettled };
}

export async function claimStackAcresFarmBoard(
  token: string,
  code: string,
  now = new Date(),
): Promise<StackAcresView & { farmBoardClaim: { gold: number; influence: number } }> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  const claim = await claimFarmBoardReward(profile.id, code, now);
  if (!claim.ok) {
    throw await refusal(profile.id, now, FARM_BOARD_REFUSALS[claim.reason], 400);
  }
  if (claim.unpaid) throw new StackAcresRequestError(PAYOUT_OWED, 500);
  return {
    ...(await viewAfresh(token, now)),
    farmBoardClaim: { gold: claim.entry.goldReward, influence: claim.entry.influenceReward },
  };
}

const FARM_BOARD_REFUSALS: Record<"unknown" | "unfinished" | "already-claimed" | "conflict" | "paid-out", string> = {
  unknown: "That job is not on your board.",
  unfinished: "That job is not finished yet.",
  "already-claimed": "You have already taken that reward.",
  conflict: "Your board was busy. Try that again.",
  "paid-out": "This job has paid all it can for now. It comes back when the board changes.",
};

/**
 * The goods leave, the fee comes off and a receipt is written in one step. A retry under the same `key` finds the
 * receipt and only finishes the payment.
 */
export async function sellStackAcresItem(
  token: string,
  input: { item: string; quantity: number; buyer: string; key: string },
  now = new Date(),
): Promise<StackAcresView & { sold: { item: MachineItemId; quantity: number; gold: number; net: number } }> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);

  if (!isMachineItem(input.item)) {
    throw await refusal(profile.id, now, "That is not something you can sell.", 400);
  }
  const item: MachineItemId = input.item;
  if (machineItemSellPrice(item) <= 0) {
    throw await refusal(profile.id, now, `${machineItemNoun(item, 1)} is a farm material, not a sale good.`, 400);
  }
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw await refusal(profile.id, now, "Sell a positive amount.", 400);
  }

  if (!isTownBuyer(input.buyer) || !buyerTakes(input.buyer, item)) {
    const rightBuyer = townBuyerFor(item);
    if (rightBuyer === null) {
      throw await refusal(profile.id, now, `Nobody in town buys ${machineItemNoun(item, 2)}. Keep it for building.`, 400);
    }
    const right = TOWN_BUYERS[rightBuyer];
    if (rightBuyer === "market-booth") {
      throw await refusal(profile.id, now, `Sell ${machineItemNoun(item, 2)} at your market booth in Town Square.`, 400);
    }
    const asked = isTownBuyer(input.buyer) ? TOWN_BUYERS[input.buyer].name : "They";
    throw await refusal(
      profile.id,
      now,
      `${asked} doesn't buy ${machineItemNoun(item, 2)}. ${right.name} does, at ${right.place}.`,
      400,
    );
  }

  if (input.buyer === "market-booth" && !(await readStackAcresSecretLedgerQty(profile.id, MARKET_BOOTH_FLAG))) {
    throw await refusal(profile.id, now, "Get a selling license at the Post Office and build your market booth first.");
  }

  const sale = await recordStackAcresSale({
    farmProfileId: profile.id,
    key: input.key,
    buyer: input.buyer,
    item,
    quantity: input.quantity,
    price: isStackAcresCrop(item) ? marketQuote(profile.id, item, await farmGrowDay(profile.id, now)).price : machineItemSellPrice(item),
    day: stackacresUpkeepDay(now),
    fee: await landFee(profile.id),
  });
  if (sale.kind === "stale") {
    throw new ArcadeRequestError<never, typeof SAVE_GONE_REASON>(FARM_SAVE_GONE, 409, { reason: SAVE_GONE_REASON });
  }
  if (sale.kind === "conflict") throw new StackAcresRequestError("That sale was already made with a different amount.", 409);
  if (sale.kind === "short" || !("receipt" in sale)) {
    throw await refusal(profile.id, now, "Not enough on hand.");
  }
  const { receipt } = sale;

  try {
    await payStackAcresSale(receipt, profile.id);
    return {
      ...(await viewAfresh(token, now)),
      sold: { item, quantity: receipt.quantity, gold: receipt.gross, net: receipt.net },
    };
  } catch (error) {
    // 503: the client sends the same key again, which finds the receipt and finishes it.
    console.error("stackacres.sale_unfinished", { receipt: receipt.id, error });
    throw new StackAcresRequestError("Your sale is saved and the payment is still going through.", 503);
  }
}

export async function issueStackAcresSellingLicense(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await recordStackAcresFlag(profile.id, SELLING_LICENSE_FLAG);
  return view(profile, now);
}

export async function buildStackAcresBooth(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const result = await buildStackAcresMarketBooth(profile.id);
  if (result === "unlicensed") throw await refusal(profile.id, now, "Get a selling license at the Post Office first.");
  if (result === "short") throw await refusal(profile.id, now, `Bring ${MARKET_BOOTH_WOOD} Wood to build your booth.`);
  return view(profile, now);
}

export async function buyStackAcresBakeryBread(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const before = inventoryQuantity(await readStackAcresInventory(profile.id), "bread");
  await payForChange(profile.id, now, {
    gold: BAKERY_BREAD_PRICE,
    reason: "stackacres_bakery_bread",
    short: `A loaf costs ${BAKERY_BREAD_PRICE} Gold.`,
    change: () => adjustStackAcresInventory(profile.id, "bread", 1),
    landed: async () => inventoryQuantity(await readStackAcresInventory(profile.id), "bread") > before,
  });
  return viewAfresh(token, now);
}
