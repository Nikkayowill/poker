import "server-only";
import { newAnimalId } from "@/lib/stackacres/barn";

/**
 * Buying stock outright, sowing beds one at a time or in a row, retiring stock, and the starter seeds.
 */

import {
  isLivestock,
  isMarketLivestock,
  isStackAcresCrop,
  isStackAcresStock,
  STACKACRES_CATALOGUE,
  STACKACRES_MARKET_ANIMALS,
  type StackAcresCrop,
  type StackAcresStock,
  stackacresStockNoun,
} from "@/lib/stackacres/catalogue";
import { isHerdStock } from "@/lib/stackacres/herd";
import {
  adjustStackAcresSecretLedger,
  readStackAcresSecretLedgerQty,
  recordStackAcresFlag,
  countGreenhouseStackAcresUnits,
  countOccupiedStackAcresUnits,
  createStackAcresUnit,
  getStackAcresUnit,
  listStackAcresUnits,
  readStackAcresGreenhouse,
  recordStackAcresSectorCleared,
  retireStackAcresUnit,
  GreenhouseFullError,
  SoilSlotConflictError,
} from "../stackacres-store";
import { stockZone } from "@/lib/stackacres/world";
import { stackacresStockOwnableOutright, stackacresStockPrice } from "@/lib/stackacres/market";
import { ensureProfile } from "../profile-store";
import { isSeedUnlocked, seedLockedMessage } from "@/lib/stackacres/seed-unlocks";
import { baseYieldQuantity, STACKACRES_YIELDS } from "@/lib/stackacres/items";
import { randomUUID } from "node:crypto";
import { soilSlotForTile, soilSlotTile, type SoilTileCoord, soilTileKey } from "@/lib/stackacres/soil";
import { GREENHOUSE_SLOT_CAP, isGreenhouseStock } from "@/lib/stackacres/greenhouse";
import { adjustStackAcresSeedStock, readStackAcresSeedStock } from "../stackacres-seed-store";
import { SEED_SELLER_NAME, SEED_SELLER_WHERE } from "@/lib/stackacres/seed-seller";
import { sowStackAcresCrop } from "../stackacres-sow-store";
import { listStackAcresSoilTiles } from "../stackacres-soil-store";
import { enrichmentHelps } from "@/lib/stackacres/crop-days";
import { enrichedGrowthMultiplier, isSoilTileEnriched } from "@/lib/stackacres/soil-enrich";
import { STARTER_SEED_COUNT, STARTER_SEED_CROP, STARTER_SEEDS_LEDGER_KEY } from "@/lib/stackacres/starter-seeds";
import {
  adoptCommittedRevision,
  assignSoilSlot,
  builtMachineKinds,
  capacityFor,
  cropStart,
  farmGrowDay,
  parseUnitId,
  readLand,
  refusal,
  requireOpenSector,
  requireOpenStockSector,
  soilMapFor,
  spendSoilEnrichment,
  StackAcresRequestError,
  type StackAcresView,
  view,
  viewAfresh,
  waterIrrigatedCrops,
  lost,
  rowsWithLives,
} from "./core";
import { payForChange } from "./payments";
import { RAY_HEN, RAY_SUPPER } from "@/lib/stackacres/ray-hen";
import { welcomeRaysHen } from "../stackacres-tables/ray-hen";
import { requireLivestockBuilding } from "./placement";

/**
 * What a first sheep or cow opens stays open once the animal is gone. The Gold has already been spent, so a failed
 * write here is dropped: the animal itself holds the unlock until the next one is bought.
 */
async function keepStockUnlocks(profileId: string, stock: StackAcresStock, now: Date): Promise<void> {
  if (!isHerdStock(stock)) return;
  await recordStackAcresSectorCleared(profileId, stockZone(stock), now).catch(() => false);
}

/** Buys permanent stock that restarts itself after every harvest, unlike a sowing's single cycle. */
export async function buyStackAcresStock(
  token: string,
  input: { stock: string },
  now = new Date(),
): Promise<StackAcresView> {
  if (!isStackAcresStock(input.stock)) throw new StackAcresRequestError("Not a real stock.", 400);
  const stock: StackAcresStock = input.stock;
  const def = STACKACRES_CATALOGUE[stock];
  if (!stackacresStockOwnableOutright(stock)) {
    throw new StackAcresRequestError(`${def.label} is sown from seed, never bought outright.`, 400);
  }
  const price = stackacresStockPrice(stock);
  const profile = await ensureProfile(token);
  await requireLivestockBuilding(profile.id, stock);
  const buyDay = await farmGrowDay(profile.id, now);
  if (isStackAcresCrop(stock)) {
    const built = await builtMachineKinds(profile.id);
    if (!isSeedUnlocked(stock, built)) {
      throw new StackAcresRequestError(seedLockedMessage(stock, built), 409);
    }
  }

  const land = await readLand(profile.id);
  requireOpenStockSector(land.sectors, stock, stackacresStockNoun(stock, 2));

  const [occupied, cap] = await Promise.all([
    countOccupiedStackAcresUnits(profile.id, stock),
    capacityFor(profile.id, stock),
  ]);
  if (occupied >= cap) {
    throw await refusal(
      profile.id,
      now,
      `You already have ${cap} ${stackacresStockNoun(stock, cap)}. Let one go first, or make more room.`,
    );
  }

  // A bought crop needs a bed the same as a sown one. Read before the Gold leaves, so a failure here costs
  // nothing.
  let soilAssignment = await assignSoilSlot(profile.id, stock, false, null);
  if (isStackAcresCrop(stock) && soilAssignment.slot === null) {
    throw await refusal(profile.id, now, `${def.label} needs a bed to go into. Hoe a bed on clear ground by the house first.`);
  }

  const baseYield = baseYieldQuantity(stock);
  const id = isLivestock(stock) ? newAnimalId(stock, await rowsWithLives(profile.id), randomUUID) : randomUUID();
  const plant = async () => {
    // The slot was only read, so a racing sow can take it before this insert. Re-pick twice, then refuse.
    for (let attempt = 0; ; attempt += 1) {
      try {
        await createStackAcresUnit(profile.id, {
          id,
          stock,
          // Notional: nothing was paid at this price, but the column carries `check (stake > 0)`. `permanent`
          // marks it.
          stake: def.seedCost,
          yieldQuantity: baseYield,
          startedAt: now,
          ...cropStart(profile.id, stock, def.durationMs, soilAssignment.growthMultiplier, false, now, buyDay, true),
          lastFedAt: def.hungerMs === null ? null : now,
          lastWateredAt: null,
          permanent: true,
          soilSlot: soilAssignment.slot,
        });
        break;
      } catch (error) {
        if (!(error instanceof SoilSlotConflictError)) throw error;
        if (attempt >= 2) {
          throw await refusal(profile.id, now, `${def.label}'s bed was just taken by another purchase. Try again.`);
        }
        soilAssignment = await assignSoilSlot(profile.id, stock, false, null);
        // The race took the last free bed: refuse (the catch below refunds) rather than plant in the grass.
        if (isStackAcresCrop(stock) && soilAssignment.slot === null) {
          throw await refusal(profile.id, now, `${def.label}'s bed was just taken by another purchase. Try again.`);
        }
      }
    }
  };
  await payForChange(profile.id, now, {
    gold: price,
    reason: "stackacres_stock",
    short: `A ${stackacresStockNoun(stock, 1)} costs ${price.toLocaleString()} Gold.`,
    change: plant,
    landed: async () => (await getStackAcresUnit(profile.id, id)) !== null,
  });
  await keepStockUnlocks(profile.id, stock, now);

  await spendSoilEnrichment(profile.id, soilAssignment.slot, soilAssignment.enriched);
  await waterIrrigatedCrops(profile.id, now);
  return viewAfresh(token, now);
}

/** Sows one bed or places one animal, and answers nothing. For callers that sow several and read the farm once. */
export async function sowStackAcresBed(
  token: string,
  input: {
    stock: string;
    inGreenhouse?: boolean;
    tile?: SoilTileCoord | null;
    /** Sow the named bed or nothing, never the next free one. Earl's re-sow uses it. */
    exactTile?: boolean;
  },
  now = new Date(),
): Promise<void> {
  if (!isStackAcresStock(input.stock)) throw new StackAcresRequestError("Not a real stock.", 400);
  const stock: StackAcresStock = input.stock;
  const def = STACKACRES_CATALOGUE[stock];
  const profile = await ensureProfile(token);
  await requireLivestockBuilding(profile.id, stock);
  const sowDay = await farmGrowDay(profile.id, now);
  const inGreenhouse = input.inGreenhouse === true;
  const tile = input.tile ?? null;
  const exactTile = input.exactTile === true && tile !== null;

  const land = await readLand(profile.id);
  requireOpenStockSector(land.sectors, stock, stackacresStockNoun(stock, 2));

  if (inGreenhouse && !isGreenhouseStock(stock)) {
    throw await refusal(profile.id, now, "The Greenhouse only houses crops.", 400);
  }

  // A clean refusal; the migration's advisory-locked trigger is the real cap.
  const [occupied, cap, greenhouseStands, greenhouseOccupied] = await Promise.all([
    countOccupiedStackAcresUnits(profile.id, stock),
    capacityFor(profile.id, stock),
    inGreenhouse ? readStackAcresGreenhouse(profile.id) : Promise.resolve(null),
    inGreenhouse ? countGreenhouseStackAcresUnits(profile.id) : Promise.resolve(0),
  ]);
  if (occupied >= cap) {
    throw await refusal(
      profile.id,
      now,
      isMarketLivestock(stock)
        ? `You already have ${cap} ${stackacresStockNoun(stock, cap)}. Sell one at the sale barn first.`
        : `You already have ${cap} ${stackacresStockNoun(stock, cap)}. Collect from one or let one go first, or make more room.`,
    );
  }
  if (inGreenhouse && greenhouseStands === null) {
    throw await refusal(profile.id, now, "Build the Greenhouse first.");
  }
  if (inGreenhouse && greenhouseOccupied >= GREENHOUSE_SLOT_CAP) {
    throw await refusal(
      profile.id,
      now,
      `The Greenhouse is full: ${greenhouseOccupied} of ${GREENHOUSE_SLOT_CAP} slots already growing.`,
    );
  }

  const baseYield = baseYieldQuantity(stock);
  // Checked here for the clean refusal and its order; the seed itself is taken inside the sow
  // transaction below (`sowStackAcresCrop`), so a refused sow never spends it.
  if (!isLivestock(stock) && ((await readStackAcresSeedStock(profile.id))[stock] ?? 0) < 1) {
    throw await refusal(
      profile.id,
      now,
      `You have no ${def.label} seeds. ${SEED_SELLER_NAME} sells them at ${SEED_SELLER_WHERE}.`,
      400,
    );
  }

  let soilAssignment = await assignSoilSlot(profile.id, stock, inGreenhouse, tile, exactTile);

  // Open-air crops need a bed. Greenhouse crops and livestock always get a null slot.
  if (!inGreenhouse && isStackAcresCrop(stock) && soilAssignment.slot === null) {
    throw await refusal(profile.id, now, `${def.label} needs a bed to go into. Hoe a bed on clear ground by the house first.`);
  }

  const id = isLivestock(stock) ? newAnimalId(stock, await rowsWithLives(profile.id), randomUUID) : randomUUID();
  const plant = async () => {
    // The slot was only read; the unique index on (profile_id, soil_slot) catches a race. Re-pick twice, then
    // refuse.
    for (let attempt = 0; ; attempt += 1) {
      try {
        const entry = {
          stock,
          stake: def.seedCost,
          yieldQuantity: baseYield,
          startedAt: now,
          ...cropStart(profile.id, stock, def.durationMs, soilAssignment.growthMultiplier, inGreenhouse, now, sowDay),
          lastFedAt: def.hungerMs === null ? null : now,
          lastWateredAt: null,
          permanent: false,
          housedIn: inGreenhouse ? ("greenhouse" as const) : null,
          soilSlot: soilAssignment.slot,
        };
        if (isStackAcresCrop(stock)) {
          // Seed, unit, the bed's enrichment and the revision commit together or not at all.
          const sown = await sowStackAcresCrop(profile.id, entry, soilAssignment.enriched ? soilAssignment.slot : null);
          if (sown.kind === "no-seed") {
            throw await refusal(
              profile.id,
              now,
              `You have no ${def.label} seeds. ${SEED_SELLER_NAME} sells them at ${SEED_SELLER_WHERE}.`,
              400,
            );
          }
          if (sown.kind === "slot-taken") throw new SoilSlotConflictError();
          if (sown.kind === "greenhouse-full") throw await refusal(profile.id, now, new GreenhouseFullError().message);
          adoptCommittedRevision(sown.revision);
        } else {
          await createStackAcresUnit(profile.id, { ...entry, id });
        }
        break;
      } catch (error) {
        if (!(error instanceof SoilSlotConflictError)) throw error;
        if (exactTile || attempt >= 2) {
          throw await refusal(profile.id, now, `${def.label}'s bed was just taken by another sow. Try again.`);
        }
        soilAssignment = await assignSoilSlot(profile.id, stock, inGreenhouse, tile, exactTile);
        // The race took the last free bed: refuse rather than plant in the grass. The seed is only spent when the sow
        // commits, so there is nothing to give back.
        if (!inGreenhouse && isStackAcresCrop(stock) && soilAssignment.slot === null) {
          throw await refusal(profile.id, now, `${def.label}'s bed was just taken by another sow. Try again.`);
        }
      }
    }
  };
  // Livestock spends Gold. A crop spends a seed that was already paid for, so charging Gold too would be a second
  // debit.
  if (isLivestock(stock)) {
    await payForChange(profile.id, now, {
      gold: def.seedCost,
      reason: "stackacres_livestock",
      short: isMarketLivestock(stock)
        ? `A ${STACKACRES_MARKET_ANIMALS[stock].feederLabel.toLowerCase()} costs ${def.seedCost.toLocaleString()} Gold.`
        : `Renting a ${stackacresStockNoun(stock, 1)} costs ${def.seedCost.toLocaleString()} Gold.`,
      change: plant,
      landed: async () => (await getStackAcresUnit(profile.id, id)) !== null,
    });
    await keepStockUnlocks(profile.id, stock, now);
  } else {
    await plant();
  }

  await waterIrrigatedCrops(profile.id, now);
}

/** Sows one cycle of a crop or an animal. The yield and readiness are snapshots, never re-read for this unit. */
export async function stockStackAcres(
  token: string,
  input: Parameters<typeof sowStackAcresBed>[1],
  now = new Date(),
): Promise<StackAcresView> {
  await sowStackAcresBed(token, input, now);
  return viewAfresh(token, now);
}

/**
 * Sows a crop across many beds. A tile that was taken meanwhile is skipped, never swapped for a bed elsewhere.
 * Running out of seed ends the batch early; only planting nothing is refused.
 */
export async function stockStackAcresGroup(
  token: string,
  input: { stock: string; tiles: readonly SoilTileCoord[] },
  now = new Date(),
): Promise<StackAcresView> {
  if (!isStackAcresStock(input.stock) || !isStackAcresCrop(input.stock)) {
    throw new StackAcresRequestError("Not a real crop.", 400);
  }
  const stock: StackAcresCrop = input.stock;
  const def = STACKACRES_CATALOGUE[stock];
  const produce = STACKACRES_YIELDS[stock];
  const profile = await ensureProfile(token);
  const rowDay = await farmGrowDay(profile.id, now);

  const land = await readLand(profile.id);
  const zone = stockZone(stock);
  requireOpenSector(land.sectors, zone, stackacresStockNoun(stock, 2));

  const [purchased, units] = await Promise.all([
    listStackAcresSoilTiles(profile.id),
    listStackAcresUnits(profile.id),
  ]);
  const soil = soilMapFor(purchased);
  const takenSlots = new Set(
    units.map((unit) => unit.soilSlot).filter((slot): slot is number => slot !== null),
  );

  let plantedCount = 0;
  let outOfSeed = false;
  let bedsFound = 0;
  const seenTiles = new Set<string>();
  for (const tile of input.tiles) {
    // A tile sent twice must not cost two seeds.
    const tileKey = soilTileKey(tile.tx, tile.ty);
    if (seenTiles.has(tileKey)) continue;
    seenTiles.add(tileKey);

    const slot = soilSlotForTile(soil, tile.tx, tile.ty);
    if (slot === null) continue;
    bedsFound += 1;
    if (takenSlots.has(slot)) continue;

    const tileRow = soilSlotTile(soil, slot);
    const enriched = tileRow ? isSoilTileEnriched(tileRow) && enrichmentHelps(stock) : false;
    const growthMultiplier = enrichedGrowthMultiplier(enriched);

    // Seed, unit, enrichment and revision commit together per bed, so a refusal spends nothing.
    let sown: Awaited<ReturnType<typeof sowStackAcresCrop>>;
    try {
      sown = await sowStackAcresCrop(
        profile.id,
        {
          stock,
          stake: def.seedCost,
          yieldQuantity: produce.quantity,
          startedAt: now,
          ...cropStart(profile.id, stock, def.durationMs, growthMultiplier, false, now, rowDay),
          lastFedAt: null,
          lastWateredAt: null,
          permanent: false,
          housedIn: null,
          soilSlot: slot,
        },
        enriched ? slot : null,
      );
    } catch (error) {
      // Keep whatever already landed.
      if (plantedCount === 0) throw error;
      break;
    }
    if (sown.kind === "no-seed") {
      outOfSeed = true;
      break;
    }
    // A row goes into open beds, so the Greenhouse can't be what refused it.
    if (sown.kind !== "sown") continue;
    adoptCommittedRevision(sown.revision);
    takenSlots.add(slot);
    plantedCount += 1;
  }

  if (plantedCount === 0) {
    const why = outOfSeed
      ? `You have no ${def.label} seeds. ${SEED_SELLER_NAME} sells them at ${SEED_SELLER_WHERE}.`
      : bedsFound === 0
        ? `${def.label} needs a bed to go into. Hoe a bed on clear ground by the house first.`
        : `${def.label}'s bed just filled. Try tapping bare ground again.`;
    throw await refusal(profile.id, now, why);
  }

  await waterIrrigatedCrops(profile.id, now);
  return view(profile, now);
}

/**
 * Sows several Greenhouse beds with one crop. Running out of seed or beds ends it early; only planting nothing is
 * refused. The database trigger is the real cap (`greenhouse-full`).
 */
export async function stockStackAcresGreenhouse(
  token: string,
  input: { stock: string; beds: number },
  now = new Date(),
): Promise<StackAcresView> {
  if (!isStackAcresStock(input.stock) || !isStackAcresCrop(input.stock)) {
    throw new StackAcresRequestError("The Greenhouse only houses crops.", 400);
  }
  const stock: StackAcresCrop = input.stock;
  const def = STACKACRES_CATALOGUE[stock];
  const profile = await ensureProfile(token);
  const [rowDay, land, site, occupied] = await Promise.all([
    farmGrowDay(profile.id, now),
    readLand(profile.id),
    readStackAcresGreenhouse(profile.id),
    countGreenhouseStackAcresUnits(profile.id),
  ]);
  requireOpenSector(land.sectors, stockZone(stock), stackacresStockNoun(stock, 2));
  if (site === null) throw await refusal(profile.id, now, "Build the Greenhouse first.");

  const beds = Math.min(input.beds, GREENHOUSE_SLOT_CAP - occupied);
  let planted = 0;
  let outOfSeed = false;
  while (planted < beds) {
    let sown: Awaited<ReturnType<typeof sowStackAcresCrop>>;
    try {
      sown = await sowStackAcresCrop(
        profile.id,
        {
          stock,
          stake: def.seedCost,
          yieldQuantity: baseYieldQuantity(stock),
          startedAt: now,
          ...cropStart(profile.id, stock, def.durationMs, 1, true, now, rowDay),
          lastFedAt: null,
          lastWateredAt: null,
          permanent: false,
          housedIn: "greenhouse",
          soilSlot: null,
        },
        null,
      );
    } catch (error) {
      // Keep whatever already landed.
      if (planted === 0) throw error;
      break;
    }
    if (sown.kind !== "sown") {
      outOfSeed = sown.kind === "no-seed";
      break;
    }
    adoptCommittedRevision(sown.revision);
    planted += 1;
  }

  if (planted === 0) {
    throw await refusal(
      profile.id,
      now,
      outOfSeed
        ? `You have no ${def.label} seeds. ${SEED_SELLER_NAME} sells them at ${SEED_SELLER_WHERE}.`
        : new GreenhouseFullError().message,
    );
  }
  return view(profile, now);
}

/** No refund, or owning stock would be somewhere to park Gold. */
export async function retireStackAcresStock(
  token: string,
  unitIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  const unitId = parseUnitId(unitIdInput);
  const profile = await ensureProfile(token);

  const unit = await getStackAcresUnit(profile.id, unitId);
  if (!unit || !unit.permanent) {
    throw await refusal(profile.id, now, "There is nothing here to retire.");
  }

  const retired = await retireStackAcresUnit(unit);
  if (!retired) {
    throw await refusal(profile.id, now, "That moved on.");
  }

  return view(profile, now);
}

/** The ledger claim is the whole guard: it returns 1 to exactly one of two simultaneous requests. */
export async function claimStackAcresStarterSeeds(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const claimed = await adjustStackAcresSecretLedger(profile.id, STARTER_SEEDS_LEDGER_KEY, 1);
  if (claimed === 1) {
    try {
      const held = await adjustStackAcresSeedStock(profile.id, STARTER_SEED_CROP, STARTER_SEED_COUNT);
      if (held === null) throw new Error("Could not shelve the starter seed.");
    } catch (error) {
      await adjustStackAcresSecretLedger(profile.id, STARTER_SEEDS_LEDGER_KEY, -1).catch(lost("starter seed claim"));
      throw error;
    }
  }
  return view(profile, now);
}

/** The favour is a conversation first. Only accepting Ray's offer feeds and keeps the hen. */
export async function visitRayForHen(token: string, visit: "ask" | "welcome", now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  if (await readStackAcresSecretLedgerQty(profile.id, RAY_HEN)) return view(profile, now);
  await requireLivestockBuilding(profile.id, "hen");
  if (visit === "ask") {
    await recordStackAcresFlag(profile.id, RAY_SUPPER);
  } else {
    const [rows, capacity] = await Promise.all([rowsWithLives(profile.id), capacityFor(profile.id, "hen")]);
    const outcome = await welcomeRaysHen(profile.id, newAnimalId("hen", rows, randomUUID), capacity, now);
    if (outcome !== "given") {
      const messages = {
        ask: "Talk to Ray about the coop first.",
        home: "Your coop needs four fence pieces against its sides.",
        full: "Make room for one more hen first. Ray will keep her for you.",
        short: "Bring Ray one Wheat for her first meal.",
      };
      throw new StackAcresRequestError(messages[outcome], 409);
    }
  }
  return view(profile, now);
}
