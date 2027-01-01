import "server-only";

/**
 * Bringing in what is ready, replanting, and shipping livestock to market.
 */

import {
  isLivestock,
  isMarketLivestock,
  isStackAcresCrop,
  STACKACRES_CATALOGUE,
  STACKACRES_MUCK_CHANCE,
  type StackAcresStock,
} from "@/lib/stackacres/catalogue";
import { secureRandom } from "@/lib/secure-random";
import type { MachineItemId } from "@/lib/stackacres/machine-items";
import type { StackAcresItem } from "@/lib/stackacres/items";
import { ensureProfile } from "../profile-store";
import {
  collectStackAcresUnit,
  getStackAcresUnit,
  type HarvestUnitPlan,
  harvestStackAcresUnitsAtOnce,
  listStackAcresUnits,
  readStackAcresToolTier,
  recordStackAcresHarvests,
  type StackAcresHarvestEntry,
  type StoredStackAcresUnit,
} from "../stackacres-store";
import { batchFor, isStackAcresUnitHungry, isStackAcresUnitReady, restartedFedAt, toStackAcresUnitSnapshots } from "@/lib/stackacres/units";
import { readStackAcresRevision } from "../stackacres-revision-store";
import {
  MARKET_ANIMAL_NOT_COLLECTED,
  shipmentGold,
  type ShippedAnimal,
  shippedLine,
  type StackAcresShipment,
} from "@/lib/stackacres/sale-barn";
import { unitName } from "@/lib/stackacres/barn";
import { herdAwayLine } from "@/lib/stackacres/herd-risk";
import { type HarvestCandidate, type HarvestSettlement, harvestTally, settleHarvest } from "@/lib/stackacres/harvest";
import { cropDaysOf, effectiveGrowDays, growsByDays, sownCrop } from "@/lib/stackacres/crop-days";
import { STACKACRES_DAY_MS } from "@/lib/stackacres/clock";
import { enrichesSoil } from "@/lib/stackacres/soil-enrich";
import { critBonusQuantity, rollHarvestCrit } from "@/lib/stackacres/equipment";
import { isHerdStock } from "@/lib/stackacres/herd";
import { readStackAcresSkillXp } from "../stackacres-skill-store";
import { SKILL_XP } from "@/lib/stackacres/skills";
import { listStackAcresSoilTiles } from "../stackacres-soil-store";
import { soilSlotTile } from "@/lib/stackacres/soil";
import { IDLE_MESSAGES } from "./animals";
import {
  adoptCommittedRevision,
  barnComfortFor,
  farmGrowDay,
  grantSkillXp,
  herdAwayFor,
  irrigatedUnitIdsFor,
  landFee,
  markSoilEnriched,
  parseUnitId,
  recordFarmEvents,
  refusal,
  rowsWithLives,
  soilMapFor,
  StackAcresRequestError,
  type StackAcresRoundSnapshot,
  type StackAcresView,
  view,
  viewAfresh,
} from "./core";
import { ageByBatch } from "../stackacres-herd-book-service";
import { runFeedSilo } from "./feeding";
import { creditGoods, finishPendingPayments, payReceipt, recordPayout, savedAtOnce, sideBySide } from "./payments";
import { stockStackAcres } from "./sowing";
import { STRAW_PER_WHEAT_BED } from "@/lib/stackacres/items";

/** Call only after a guarded write confirms the settlement, or a refetch could re-roll it. */
function rollMuck(stock: StackAcresStock): number | null {
  return secureRandom() < STACKACRES_MUCK_CHANCE ? STACKACRES_CATALOGUE[stock].muckFee : null;
}

interface StackAcresHarvestResult {
  units: number;
  tally: { item: MachineItemId; quantity: number }[];
  /** Every settled yield at today's sell price: a production figure, not Gold paid. */
  gross: number;
  mucked: number;
  crit: boolean;
  critBonus: { item: StackAcresItem; quantity: number }[];
  careBonus: number;
}

/**
 * Collects everything ready (or the named units) into inventory. Muck and the crit are rolled only after the
 * guarded settlements, so a refetch cannot re-roll them. Allowed while banned: it only returns produce already
 * grown.
 */
export async function harvestStackAcres(
  token: string,
  input: { unitIds?: readonly string[] } = {},
  now = new Date(),
): Promise<StackAcresView & { harvest: StackAcresHarvestResult }> {
  const profile = await ensureProfile(token);
  // The Feed Silo settles first, so an animal it would have fed on time is
  // collected on time rather than losing the time it stood hungry.
  await runFeedSilo(profile.id, now);
  const [rows, comfort, day, tool, skills] = await Promise.all([
    rowsWithLives(profile.id),
    barnComfortFor(profile.id),
    farmGrowDay(profile.id, now),
    readStackAcresToolTier(profile.id),
    readStackAcresSkillXp(profile.id),
  ]);
  // A sprinkled crop is never dry, so it ripens on its own clock; without this it
  // read as dry and could not be brought in.
  const [irrigated, away] = await Promise.all([
    irrigatedUnitIdsFor(profile.id, rows),
    herdAwayFor(profile.id, rows, now),
  ]);
  const roundNow = async (): Promise<StackAcresRoundSnapshot> => ({
    units: toStackAcresUnitSnapshots(rows, now, day, irrigated, comfort, away),
    revision: await readStackAcresRevision(profile.id),
  });

  // One named unit that is not ready gets the specific reason. A batch brings in what it still can: refusing the
  // lot put every other crop back on screen.
  const named = input.unitIds && input.unitIds.length > 0 ? new Set(input.unitIds) : null;
  if (named && named.size === 1) {
    for (const unitId of named) {
      const row = rows.find((candidate) => candidate.id === unitId);
      if (!row || row.status !== "working") {
        throw new StackAcresRequestError("Nothing to collect here.", 404, { round: await roundNow() });
      }
      if (isMarketLivestock(row.stock)) {
        throw new StackAcresRequestError(MARKET_ANIMAL_NOT_COLLECTED, 409, { round: await roundNow() });
      }
      if (row.life?.idle) {
        throw new StackAcresRequestError(IDLE_MESSAGES[row.life.idle](unitName(row)), 409, { round: await roundNow() });
      }
      const wandered = away.get(row.id);
      if (wandered) throw new StackAcresRequestError(herdAwayLine(unitName(row), wandered, now.getTime()), 409, { round: await roundNow() });
      if (isStackAcresUnitHungry(row, now, comfort)) {
        throw new StackAcresRequestError("Feed them first.", 409, { round: await roundNow() });
      }
      if (!isStackAcresUnitReady(row, now, day, irrigated.has(row.id), comfort)) {
        throw new StackAcresRequestError("Not ready yet.", 409, { round: await roundNow() });
      }
    }
  }

  const ready = rows.filter(
    (row) =>
      (!named || named.has(row.id)) &&
      !isMarketLivestock(row.stock) &&
      !away.has(row.id) &&
      isStackAcresUnitReady(row, now, day, irrigated.has(row.id), comfort),
  );
  if (ready.length === 0) {
    throw new StackAcresRequestError("Nothing is ready yet.", 409, { round: await roundNow() });
  }

  const candidateOf = (row: StoredStackAcresUnit): HarvestCandidate => ({
    unitId: row.id,
    stock: row.stock,
    // Rule 3: the snapshot taken at stocking, never a re-read of the
    // catalogue, plus whatever this cycle's feeding and daily tending earned
    // on top. `careBonus` is clamped to CARE_BONUS_CAP at every write and by
    // a CHECK constraint besides, so this sum has a hard ceiling that does
    // not depend on how often the player tended. Its blood and its age come
    // last (`batchFor`): at most two more, and never the last one taken away.
    yieldQuantity: batchFor(row),
  });

  const planned = settleHarvest(ready.map(candidateOf));

  const picked: StoredStackAcresUnit[] = [];
  let mucked = 0;
  const afterSettling = (row: StoredStackAcresUnit) => {
    const muckFee = row.permanent ? null : rollMuck(row.stock);
    // A crop restarts on its own snapshotted days, from today and unwatered; an animal on its real timer.
    const restartCrop = row.permanent && growsByDays(row.stock) ? sownCrop(cropDaysOf(row, day)?.growDays ?? effectiveGrowDays(row.stock), day) : null;
    const restart = row.permanent
      ? {
          readyAt: new Date(
            now.getTime() +
              (restartCrop ? restartCrop.growDays * STACKACRES_DAY_MS : STACKACRES_CATALOGUE[row.stock].durationMs),
          ),
          wateredAt: irrigated.has(row.id) ? now : null,
          fedAt: restartedFedAt(row.stock, row.lastFedAt, now, comfort),
          crop: restartCrop,
        }
      : null;
    return { muckFee, restart };
  };

  // With the database function, units and crop land together or not at all. The crit is rolled first here, since
  // each unit carries its own share of it; nothing is shown until the write has landed, so it still can't be re-rolled.
  // One draw for the whole action, including retries. A mixed harvest uses each line's own skill.
  let roll: number | undefined;
  const draw = () => roll ??= secureRandom();
  const lucky = (stock: StackAcresStock) => rollHarvestCrit(tool, draw, stock, skills);
  let shelvedTogether = false;
  let shelvedAt: number | null = null;
  const atOnce = async (batch: readonly StoredStackAcresUnit[]): Promise<boolean> => {
    let plans: HarvestUnitPlan[] | null = null;
    const plan = () => plans ??= batch.map((row): HarvestUnitPlan => {
      const crit = lucky(row.stock);
      const credits = new Map<MachineItemId, number>();
      for (const line of settleHarvest([candidateOf(row)]).lines) {
        credits.set(line.item, line.quantity + (crit ? critBonusQuantity(line.quantity, tool) : 0));
        if (line.stock === "wheat") credits.set("straw", (credits.get("straw") ?? 0) + STRAW_PER_WHEAT_BED);
      }
      return {
        unit: row,
        ...afterSettling(row),
        credits: [...credits].filter(([, quantity]) => quantity > 0).map(([item, quantity]) => ({ item, quantity })),
        enrichSlot: row.soilSlot !== null && enrichesSoil(row.stock) ? row.soilSlot : null,
      };
    });
    const tried = await savedAtOnce("harvest_at_once", { profileId: profile.id, units: batch.length }, (key) =>
      harvestStackAcresUnitsAtOnce(profile.id, now, plan, key),
    );
    // It may have landed with every answer lost, so this does not say that nothing was picked.
    if (!tried) throw new StackAcresRequestError("Couldn't confirm that harvest. Try again.", 503);
    const { saved } = tried;
    if (!saved) return false;
    for (const { unit, muckFee } of plan()) {
      if (!saved.settled.has(unit.id)) continue;
      picked.push(unit);
      if (muckFee !== null) mucked += 1;
    }
    shelvedAt = saved.revision;
    return true;
  };
  if (await atOnce(ready)) {
    shelvedTogether = true;
    const lost = new Set(ready.filter((row) => !picked.includes(row)).map((row) => row.id));
    // A guard lost to the Feed Silo or a watering can still be ready: read those again and try once more.
    if (lost.size > 0) {
      const fresh = await rowsWithLives(profile.id);
      await atOnce(fresh.filter((row) => lost.has(row.id) && isStackAcresUnitReady(row, now, day, irrigated.has(row.id), comfort))).catch((error: unknown) => {
        console.error("stackacres.harvest_retry_failed", { profileId: profile.id, picked: picked.length, error });
      });
    }
  }

  const settle = async (row: StoredStackAcresUnit): Promise<boolean> => {
    const { muckFee, restart } = afterSettling(row);
    const done = await collectStackAcresUnit(row, now, muckFee, restart);
    // Rule 2: a lost race did not happen here; whoever won it was credited instead.
    if (!done) return false;
    picked.push(row);
    if (muckFee !== null) mucked += 1;
    if (row.soilSlot !== null && enrichesSoil(row.stock)) {
      await markSoilEnriched(profile.id, row.soilSlot);
    }
    return true;
  };
  const settleAll = (batch: readonly StoredStackAcresUnit[]) =>
    sideBySide(batch, settle, (done) => done, (row, error) =>
      console.error("stackacres.harvest_cut_short", { profileId: profile.id, unitId: row.id, ready: ready.length, error }),
    );
  if (!shelvedTogether) try {
    const lost = new Set((await settleAll(ready)).filter(({ result }) => result === false).map(({ entry }) => entry.id));
    // A guard lost to the Feed Silo or a watering can still be ready: read those again and try once more.
    if (lost.size > 0) {
      const fresh = await rowsWithLives(profile.id);
      await settleAll(fresh.filter((row) => lost.has(row.id) && isStackAcresUnitReady(row, now, day, irrigated.has(row.id), comfort)));
    }
  } catch (error) {
    // What was already picked is off the beds, so it still has to reach the shelf. The rest stays ready.
    if (picked.length === 0) throw error;
    console.error("stackacres.harvest_retry_failed", { profileId: profile.id, picked: picked.length, error });
  }
  // They finish in any order; the answer lists them in the farm's own.
  const place = new Map(ready.map((row, i) => [row.id, i]));
  const settled = picked.sort((a, b) => place.get(a.id)! - place.get(b.id)!);

  if (settled.length === 0) {
    throw await refusal(profile.id, now, "That moved on.");
  }

  const actual: HarvestSettlement =
    settled.length === ready.length ? planned : settleHarvest(settled.map(candidateOf));

  const critBonusTally = new Map<StackAcresItem, number>();
  for (const line of actual.lines) {
    if (!lucky(line.stock)) continue;
    const bonus = critBonusQuantity(line.quantity, tool);
    if (bonus > 0) critBonusTally.set(line.item, (critBonusTally.get(line.item) ?? 0) + bonus);
  }

  const baseTally = harvestTally(actual);

  const finalTally = new Map<MachineItemId, number>();
  for (const { item, quantity } of baseTally) {
    const inventoryItem: MachineItemId = item;
    finalTally.set(inventoryItem, (finalTally.get(inventoryItem) ?? 0) + quantity);
  }
  const straw = actual.lines.filter((line) => line.stock === "wheat").length * STRAW_PER_WHEAT_BED;
  if (straw > 0) finalTally.set("straw", (finalTally.get("straw") ?? 0) + straw);
  for (const [item, bonus] of critBonusTally) finalTally.set(item, (finalTally.get(item) ?? 0) + bonus);

  // If it can't be shelved the units stay settled, and the answer reports nothing landed.
  const credits = [...finalTally].map(([item, quantity]) => ({ item, quantity }));
  const revision = shelvedTogether ? shelvedAt : await creditGoods(profile.id, credits);
  adoptCommittedRevision(revision);
  const credited = revision === null ? [] : credits;

  const settledByStock = new Map<StackAcresStock, number>();
  for (const row of settled) settledByStock.set(row.stock, (settledByStock.get(row.stock) ?? 0) + 1);
  const animalsCollected = settled.filter((row) => isHerdStock(row.stock)).length;
  await Promise.all([
    ageByBatch(profile.id, settled),
    recordStackAcresHarvests(harvestEntries(profile.id, settled, actual.lines, now)),
    recordFarmEvents(
      profile.id,
      [...settledByStock].map(([stock, count]) => ({ kind: "harvested", stock, count })),
      now,
    ),
    grantSkillXp(profile.id, "farming", SKILL_XP.harvest * (settled.length - animalsCollected)),
    grantSkillXp(profile.id, "husbandry", SKILL_XP.collect * animalsCollected),
  ]);
  // A kept animal collected late starts its next batch owing a meal (`restartedFedAt`). The goods are already in.
  if (settled.some((row) => row.permanent && isLivestock(row.stock))) {
    await runFeedSilo(profile.id, now).catch((error: unknown) =>
      console.error("stackacres.silo_after_collect_failed", { profileId: profile.id, error }),
    );
  }

  return {
    ...(await view(profile, now)),
    harvest: {
      units: settled.length,
      tally: credited,
      gross: actual.gross,
      mucked,
      crit: critBonusTally.size > 0,
      critBonus: [...critBonusTally].map(([item, quantity]) => ({ item, quantity })),
      careBonus: settled.reduce((total, row) => total + (row.careBonus ?? 0), 0),
    },
  };
}

function harvestEntries(
  profileId: string,
  rows: readonly StoredStackAcresUnit[],
  lines: readonly { readonly unitId: string; readonly gold: number }[],
  now: Date,
): StackAcresHarvestEntry[] {
  const gold = new Map(lines.map((line) => [line.unitId, line.gold]));
  return rows.flatMap((row) => {
    const payout = gold.get(row.id);
    if (payout === undefined) return [];
    return [{
      profileId,
      unitId: row.id,
      stock: row.stock,
      stake: row.stake,
      payout,
      startedAt: row.startedAt,
      collectedAt: now.toISOString(),
      // For owned stock `stake` is notional; this flag tells them apart.
      permanent: row.permanent,
    }];
  });
}

/** If the replant fails the harvest still stands and no seed is spent. */
export async function replantStackAcres(
  token: string,
  unitIdInput: string,
  now = new Date(),
): Promise<StackAcresView & { harvest: StackAcresHarvestResult; replanted: boolean; replantError?: string }> {
  const profile = await ensureProfile(token);
  const unitId = parseUnitId(unitIdInput);
  const row = await getStackAcresUnit(profile.id, unitId);
  if (!row || row.status !== "working" || !isStackAcresCrop(row.stock)) {
    throw await refusal(profile.id, now, "Only a ready crop can be replanted.");
  }
  if (row.soilSlot === null) {
    throw await refusal(profile.id, now, "That crop has no bed to replant.");
  }

  const soil = soilMapFor(await listStackAcresSoilTiles(profile.id));
  const bed = soilSlotTile(soil, row.soilSlot);
  if (!bed) {
    throw await refusal(profile.id, now, "That crop's bed is no longer available.");
  }

  const harvested = await harvestStackAcres(token, { unitIds: [unitId] }, now);
  try {
    const replanted = await stockStackAcres(
      token,
      { stock: row.stock, tile: { tx: bed.tx, ty: bed.ty }, exactTile: true },
      now,
    );
    return { ...replanted, harvest: harvested.harvest, replanted: true };
  } catch (error) {
    const message = error instanceof StackAcresRequestError ? error.message : "The bed stayed harvested; replant it when ready.";
    if (!(error instanceof StackAcresRequestError)) {
      console.error("stackacres.replant_failed_after_harvest", { profileId: profile.id, unitId, error });
    }
    return { ...harvested, replanted: false, replantError: message };
  }
}

/** Only animals that are home and fed go. They leave the farm in the same step that writes the receipt. */
export async function shipStackAcresLivestock(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { shipped: StackAcresShipment }> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  await runFeedSilo(profile.id, now);
  const rows = await listStackAcresUnits(profile.id);
  const comfort = await barnComfortFor(profile.id);
  const away = await herdAwayFor(profile.id, rows, now);

  const market = rows.filter((row) => isMarketLivestock(row.stock));
  const ready = market.filter((row) => !away.has(row.id) && isStackAcresUnitReady(row, now, 0, false, comfort));
  if (ready.length === 0) {
    throw await refusal(
      profile.id,
      now,
      market.length === 0 ? "You have no hogs or steers to sell." : "Nothing is ready to sell yet.",
    );
  }

  const lines: ShippedAnimal[] = [];
  for (const row of ready) {
    const line = shippedLine(row);
    if (line) lines.push(line);
  }

  const gold = shipmentGold(lines);
  const receipt = await recordPayout(profile.id, now, {
    kind: "stackacres_ship",
    source: { type: "livestock", units: ready.filter((row) => lines.some((line) => line.unitId === row.id)) },
    gross: gold,
    fee: await landFee(profile.id),
  });
  if (!receipt) {
    throw await refusal(profile.id, now, "That moved on.");
  }

  await recordStackAcresHarvests(harvestEntries(profile.id, ready, lines, now));

  await payReceipt(receipt, profile.id);

  return {
    ...(await viewAfresh(token, now)),
    shipped: { animals: lines, gold, paid: receipt.net },
  };
}
