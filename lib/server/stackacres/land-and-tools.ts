import "server-only";

/**
 * Daily land upkeep, building the Greenhouse, more room for stock, and the tools bought in town.
 */

import { ensureProfile, spendGoldByProfileLedgered } from "../profile-store";
import { stackacresUpkeepDay, stackacresUpkeepDue } from "@/lib/stackacres/upkeep";
import {
  adjustStackAcresCapacity,
  buildStackAcresGreenhouseRow,
  listStackAcresUnits,
  readStackAcresAxeLevel,
  readStackAcresCapacity,
  readStackAcresCropFieldsUnlocked,
  readStackAcresCutters,
  readStackAcresGreenhouse,
  readStackAcresInfluence,
  readStackAcresInventory,
  readStackAcresToolTier,
  readStackAcresUpkeep,
  recordStackAcresCutter,
  takeStackAcresUpkeep,
  upgradeStackAcresAxeLevel,
  upgradeStackAcresToolTier,
  listStackAcresLandObstacleStates,
} from "../stackacres-store";
import { listStackAcresAcres } from "../stackacres-acre-store";
import { unlockedPlotCount } from "@/lib/stackacres/sectors";
import { boughtAcreCount } from "@/lib/stackacres/acres";
import {
  GREENHOUSE_PROBLEM_MESSAGES,
  greenhousePlacementProblem,
  type GreenhouseSite,
  greenhouseSiteKey,
} from "@/lib/stackacres/greenhouse-site";
import { listStackAcresSoilTiles } from "../stackacres-soil-store";
import { listStackAcresFences } from "../stackacres-fence-store";
import { listStackAcresGuardDogs } from "../stackacres-guard-dog-store";
import { listEmpireBuildings } from "../stackacres-empire-building-store";
import { GREENHOUSE_BUILD_GOLD, greenhouseBuildCheck } from "@/lib/stackacres/greenhouse";
import { soilToMapTile } from "@/lib/stackacres/hoeable";
import { herdSquares } from "@/lib/stackacres/herd";
import { dogSquares } from "@/lib/stackacres/guard-dog";
import { builtSquares } from "@/lib/stackacres/building-ground";
import {
  isLivestock,
  isStackAcresStock,
  STACKACRES_MAX_EXTRA_CAP,
  stackacresCapacityMaterials,
  stackacresCapacityPrice,
  type StackAcresLivestock,
  stackacresStockNoun,
} from "@/lib/stackacres/catalogue";
import { machineItemNoun } from "@/lib/stackacres/machine-items";
import { nextToolTier, type StackAcresToolTier, stackacresToolTierDef, toolUpgradePrice } from "@/lib/stackacres/equipment";
import { applyInfluenceDiscount } from "@/lib/stackacres/influence-tiers";
import { AXE_LEVEL_DEFS, type AxeLevel, type AxePayment, nextAxeLevel } from "@/lib/stackacres/axe";
import { isStackAcresBuyableCutter, type StackAcresBuyableCutter, stackacresCutterDef } from "@/lib/stackacres/cutters";
import { isUnbuiltCutter } from "@/lib/stackacres/unbuilt";
import { isStackAcresBuyableEquipment, STACKACRES_EQUIPMENT_DEFS, type StackAcresBuyableEquipment } from "@/lib/stackacres/hoes";
import { readStackAcresEquipment, recordStackAcresEquipment } from "../stackacres-equipment-store";
import {
  readLand,
  refusal,
  requireOpenStockSector,
  requireUnlockedShopEntry,
  StackAcresRequestError,
  type StackAcresView,
  view,
  viewAfresh,
  withRound,
} from "./core";
import { clearedObstacleIds } from "./gathering";
import { cropFieldObstacleKeys } from "@/lib/stackacres/crop-field-obstacles";
import { confirmGoldSpent, ledgerScope, payForChange, refundGoldLedgered, spendStackAcresMaterials } from "./payments";

/**
 * Today's land upkeep, taken when the farm opens. Takes at most what the player holds; a payout's own cut covers
 * the rest. Keyed by day and target, so a second tab or a retry does not charge again.
 */
export async function payStackAcresUpkeep(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { upkeepCharged: number }> {
  const profile = await ensureProfile(token);
  const day = stackacresUpkeepDay(now);
  const [upkeepPaid, { sectors }, capacity, cropFieldsUnlocked, acres] = await Promise.all([
    readStackAcresUpkeep(profile.id, day),
    readLand(profile.id),
    readStackAcresCapacity(profile.id),
    readStackAcresCropFieldsUnlocked(profile.id),
    listStackAcresAcres(profile.id),
  ]);
  const due = stackacresUpkeepDue(
    unlockedPlotCount(sectors, capacity, cropFieldsUnlocked),
    upkeepPaid,
    boughtAcreCount(acres),
  );
  const charge = profile.unlimitedGold ? due : Math.min(due, Math.max(0, profile.goldBalance));
  if (charge <= 0) return { ...(await view(profile, now)), upkeepCharged: 0 };

  const target = upkeepPaid + charge;
  const correlation = `upkeep:${ledgerScope(profile.id)}:${day}:${target}`;
  const paid = await spendGoldByProfileLedgered(profile.id, charge, correlation, "stackacres_upkeep");
  // Not enough Gold after all (spent in another tab), or this exact charge was already made.
  if (!paid.success || paid.alreadyApplied) return { ...(await viewAfresh(token, now)), upkeepCharged: 0 };

  const fee = upkeepPaid + due;
  let taken: number;
  try {
    taken = await takeStackAcresUpkeep(profile.id, day, fee, charge);
  } catch (error) {
    await refundGoldLedgered(profile.id, charge, correlation);
    throw error;
  }
  // A sale or another tab paid part of the day meanwhile: hand back what the fee no longer needed.
  if (taken < charge) await refundGoldLedgered(profile.id, charge - taken, correlation);
  if (taken > 0) await confirmGoldSpent(correlation);
  return { ...(await viewAfresh(token, now)), upkeepCharged: taken };
}

/**
 * Builds the Greenhouse once. The Flour and Cloth leave inside `buildStackAcresGreenhouseRow`'s own transaction,
 * so only the Gold ever needs refunding.
 */
export async function buildStackAcresGreenhouse(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const site: GreenhouseSite = { tx: Math.trunc(input.tx), ty: Math.trunc(input.ty) };

  const [inventory, existing, beds, fences, units, dogs, buildings, obstacles] = await Promise.all([
    readStackAcresInventory(profile.id),
    readStackAcresGreenhouse(profile.id),
    listStackAcresSoilTiles(profile.id),
    listStackAcresFences(profile.id),
    listStackAcresUnits(profile.id),
    listStackAcresGuardDogs(profile.id),
    listEmpireBuildings(profile.id),
    listStackAcresLandObstacleStates(profile.id),
  ]);
  const check = greenhouseBuildCheck(
    inventory,
    profile.unlimitedGold ? Number.POSITIVE_INFINITY : Math.max(0, profile.goldBalance),
    existing !== null,
  );
  if (check.alreadyBuilt) {
    throw await refusal(profile.id, now, "The Greenhouse already stands.");
  }
  const problem = greenhousePlacementProblem(site, {
    debris: cropFieldObstacleKeys(clearedObstacleIds(obstacles)),
    beds: new Set(
      beds.map((bed) => {
        const { mx, my } = soilToMapTile(bed.tx, bed.ty);
        return greenhouseSiteKey(mx, my);
      }),
    ),
    fences: new Set(fences.map((piece) => greenhouseSiteKey(piece.tx, piece.ty))),
    animals: new Set([...herdSquares(units), ...dogSquares(dogs)]),
    buildings: builtSquares(buildings),
  });
  if (problem) {
    throw await refusal(profile.id, now, GREENHOUSE_PROBLEM_MESSAGES[problem], problem === "ground" ? 400 : 409);
  }
  if (!check.ok) {
    const short = check.lines.find((line) => !line.met);
    throw await refusal(
      profile.id,
      now,
      !check.gold.met
        ? `The Greenhouse costs ${GREENHOUSE_BUILD_GOLD.toLocaleString()} Gold.`
        : short
          ? `Building the Greenhouse needs ${short.needed.toLocaleString()} ${short.item} (you have ${short.held.toLocaleString()}).`
          : "Not yet.",
      400,
    );
  }

  await payForChange(profile.id, now, {
    gold: GREENHOUSE_BUILD_GOLD,
    reason: "stackacres_greenhouse",
    short: `The Greenhouse costs ${GREENHOUSE_BUILD_GOLD.toLocaleString()} Gold.`,
    change: async () => {
      // Another tab built it or spent the materials first. The RPC spent nothing for this call.
      if (!(await buildStackAcresGreenhouseRow(profile.id, site))) {
        throw new StackAcresRequestError("That didn't go through. Check your materials and try again.", 409);
      }
    },
    landed: async () => (await readStackAcresGreenhouse(profile.id)) !== null,
  });

  return viewAfresh(token, now);
}

export async function expandStackAcresCapacity(
  token: string,
  stockInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isStackAcresStock(stockInput)) throw new StackAcresRequestError("Not a real stock.", 400);
  if (!isLivestock(stockInput)) {
    throw new StackAcresRequestError("Crops need no extra room. Plant as many as you have beds for.", 400);
  }
  const stock: StackAcresLivestock = stockInput;
  const profile = await ensureProfile(token);

  const land = await readLand(profile.id);
  requireOpenStockSector(land.sectors, stock, stackacresStockNoun(stock, 2));

  const capacity = await readStackAcresCapacity(profile.id);
  const extraSlots = capacity[stock] ?? 0;
  if (extraSlots >= STACKACRES_MAX_EXTRA_CAP) {
    throw await refusal(profile.id, now, `You already have all the ${stackacresStockNoun(stock, 1)} room there is.`);
  }

  const price = stackacresCapacityPrice(stock);
  const { refund: refundMaterials } = await spendStackAcresMaterials(
    profile.id,
    stackacresCapacityMaterials(stock),
    now,
    (material) =>
      `Room for another ${stackacresStockNoun(stock, 1)} needs ${material.quantity.toLocaleString()} ${machineItemNoun(material.item, material.quantity)}.`,
  );

  await payForChange(profile.id, now, {
    gold: price,
    reason: "stackacres_capacity",
    short: `Room for another ${stackacresStockNoun(stock, 1)} costs ${price.toLocaleString()} Gold.`,
    change: async () => {
      // Another tab reached the cap first.
      if ((await adjustStackAcresCapacity(profile.id, stock, 1)) === null) {
        throw new StackAcresRequestError(`You already have all the ${stackacresStockNoun(stock, 1)} room there is.`, 409);
      }
    },
    landed: async () => ((await readStackAcresCapacity(profile.id))[stock] ?? 0) > extraSlots,
    giveBack: refundMaterials,
  });

  return viewAfresh(token, now);
}

/**
 * The client never names the rung: the ladder is walked from what the server says is held. The write is guarded on
 * that rung, so of two racing upgrades one is refunded.
 */
export async function upgradeStackAcresTool(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { upgraded: { from: StackAcresToolTier; to: StackAcresToolTier } }> {
  const profile = await ensureProfile(token);

  const current = await readStackAcresToolTier(profile.id);
  const next = nextToolTier(current);
  const listPrice = toolUpgradePrice(current);
  if (!next || listPrice === null) {
    throw await refusal(profile.id, now, "You already hold the finest tool on the farm.");
  }

  await requireUnlockedShopEntry(stackacresToolTierDef(next), profile.id, now);

  const price = applyInfluenceDiscount(listPrice, await readStackAcresInfluence(profile.id));

  await payForChange(profile.id, now, {
    gold: price,
    reason: "stackacres_tool",
    short: `A ${stackacresToolTierDef(next).label} costs ${price.toLocaleString()} Gold.`,
    change: async () => {
      if (!(await upgradeStackAcresToolTier(profile.id, current, next))) {
        throw new StackAcresRequestError("That was already bought.", 409);
      }
    },
    landed: async () => (await readStackAcresToolTier(profile.id)) === next,
  });

  return { ...(await viewAfresh(token, now)), upgraded: { from: current, to: next } };
}

/** Walked one level at a time from what the server says is held; the write is guarded on that level. */
export async function upgradeStackAcresAxe(
  token: string,
  pay: AxePayment,
  now = new Date(),
): Promise<StackAcresView & { axeUpgraded: { from: AxeLevel; to: AxeLevel; pay: AxePayment } }> {
  const profile = await ensureProfile(token);
  const current = await readStackAcresAxeLevel(profile.id);
  const next = nextAxeLevel(current);
  const def = next ? AXE_LEVEL_DEFS[next] : null;
  if (!next || !def || def.materials === null || def.gold === null) {
    throw await refusal(profile.id, now, "Your axe is already the best there is.");
  }

  const change = async () => {
    if (!(await upgradeStackAcresAxeLevel(profile.id, current, next))) {
      throw new StackAcresRequestError("That axe was already made.", 409);
    }
  };
  const landed = async () => (await readStackAcresAxeLevel(profile.id)) === next;
  if (pay === "materials") {
    const { refund } = await spendStackAcresMaterials(
      profile.id,
      def.materials,
      now,
      () => `The ${def.label} takes ${def.materials!.map((m) => `${m.quantity} ${m.item === "wood" ? "Wood" : "Stone"}`).join(" and ")}.`,
    );
    try {
      await change();
    } catch (error) {
      if (error instanceof StackAcresRequestError || !(await landed().catch(() => false))) {
        await refund();
        throw await withRound(profile.id, now, error);
      }
    }
  } else {
    await payForChange(profile.id, now, {
      gold: def.gold,
      reason: "stackacres_axe",
      short: `The ${def.label} costs ${def.gold.toLocaleString()} Gold.`,
      change,
      landed,
    });
  }
  return { ...(await viewAfresh(token, now)), axeUpgraded: { from: current, to: next, pay } };
}

export async function buyStackAcresCutter(
  token: string,
  cutterInput: string,
  now = new Date(),
): Promise<StackAcresView & { boughtCutter: StackAcresBuyableCutter }> {
  if (!isStackAcresBuyableCutter(cutterInput) || isUnbuiltCutter(cutterInput)) {
    throw new StackAcresRequestError("That cutter is unavailable.", 400);
  }
  const cutter = cutterInput;
  const def = stackacresCutterDef(cutter);
  const listPrice = def.price;
  if (listPrice === null) throw new StackAcresRequestError("That cutter is unavailable.", 400);
  const profile = await ensureProfile(token);

  if ((await readStackAcresCutters(profile.id)).includes(cutter)) {
    throw await refusal(profile.id, now, `You already own the ${def.label}.`);
  }
  await requireUnlockedShopEntry(def, profile.id, now);

  const price = applyInfluenceDiscount(listPrice, await readStackAcresInfluence(profile.id));

  await payForChange(profile.id, now, {
    gold: price,
    reason: "stackacres_cutter",
    short: `The ${def.label} costs ${price.toLocaleString()} Gold.`,
    change: async () => {
      if (!(await recordStackAcresCutter(profile.id, cutter))) {
        throw new StackAcresRequestError("That was already bought.", 409);
      }
    },
    landed: async () => (await readStackAcresCutters(profile.id)).includes(cutter),
  });

  return { ...(await viewAfresh(token, now)), boughtCutter: cutter };
}

/** A write whose answer was lost but which did land is kept and stays paid for. */
export async function buyStackAcresEquipment(
  token: string,
  kindInput: string,
  now = new Date(),
): Promise<StackAcresView & { boughtEquipment: StackAcresBuyableEquipment }> {
  if (!isStackAcresBuyableEquipment(kindInput)) throw new StackAcresRequestError("The store doesn't sell that.", 400);
  const kind = kindInput;
  const def = STACKACRES_EQUIPMENT_DEFS[kind];
  const profile = await ensureProfile(token);
  const owned = await readStackAcresEquipment(profile.id);
  if (owned.includes(kind)) {
    throw await refusal(profile.id, now, `You already own the ${def.label}.`);
  }
  if (def.needs && !owned.includes(def.needs)) {
    throw await refusal(profile.id, now, `Get the ${STACKACRES_EQUIPMENT_DEFS[def.needs].label} first.`, 400);
  }

  await payForChange(profile.id, now, {
    gold: def.gold,
    reason: "stackacres_equipment",
    short: `The ${def.label} costs ${def.gold.toLocaleString()} Gold.`,
    change: async () => {
      if (!(await recordStackAcresEquipment(profile.id, kind))) {
        throw new StackAcresRequestError("That was already bought.", 409);
      }
    },
    landed: async () => (await readStackAcresEquipment(profile.id)).includes(kind),
  });
  return { ...(await viewAfresh(token, now)), boughtEquipment: kind };
}
