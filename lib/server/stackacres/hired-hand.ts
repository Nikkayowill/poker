import "server-only";

/**
 * Earl, the hired hand: hiring, dismissing, and the chores he does while the farm is open.
 */

import { ensureProfile, spendGoldByProfileLedgered } from "../profile-store";
import {
  deleteStackAcresHiredHand,
  insertStackAcresHiredHand,
  readStackAcresHiredHand,
  type StoredHiredHand,
  updateStackAcresHiredHand,
} from "../stackacres-hired-hand-store";
import {
  HIRED_HAND_ALREADY,
  HIRED_HAND_BEDS_TO_HIRE,
  HIRED_HAND_CANT_PAY,
  HIRED_HAND_DAILY_WAGE,
  HIRED_HAND_NAME,
  HIRED_HAND_NOT_ENOUGH_BEDS,
  type HiredHandChores,
  hiredHandChoresDue,
  hiredHandWageDue,
  NO_HAND_CHORES,
  pickHiredHandChores,
} from "@/lib/stackacres/hired-hand";
import { listStackAcresSoilTiles } from "../stackacres-soil-store";
import { listStackAcresUnits, type StoredStackAcresUnit, waterStackAcresUnit } from "../stackacres-store";
import { isStackAcresCrop, type StackAcresCrop } from "@/lib/stackacres/catalogue";
import { listStackAcresSprinklers } from "../stackacres-sprinkler-store";
import { accessibleHandBeds } from "./hand-ground";
import { soilTileArea } from "@/lib/stackacres/hoeable";
import { soilSlotTile } from "@/lib/stackacres/soil";
import { readStackAcresSeedStock } from "../stackacres-seed-store";
import { isUnwateredSeedRow } from "@/lib/stackacres/units";
import {
  farmGameDay,
  farmGrowDay,
  irrigatedUnitIdsOf,
  recordFarmEvents,
  refusal,
  soilMapFor,
  StackAcresRequestError,
  type StackAcresView,
  view,
  viewAfresh,
  waterClockFor,
} from "./core";
import { harvestStackAcres } from "./harvest";
import { confirmGoldSpent, payForChange, refundGoldLedgered, sideBySide } from "./payments";
import { sowStackAcresBed } from "./sowing";

export async function hireStackAcresHand(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { hiredHand: true }> {
  const profile = await ensureProfile(token);
  if (await readStackAcresHiredHand(profile.id)) {
    throw await refusal(profile.id, now, HIRED_HAND_ALREADY);
  }
  if ((await listStackAcresSoilTiles(profile.id)).length < HIRED_HAND_BEDS_TO_HIRE) {
    throw await refusal(profile.id, now, HIRED_HAND_NOT_ENOUGH_BEDS);
  }
  const today = await farmGameDay(profile.id, now);
  await payForChange(profile.id, now, {
    gold: HIRED_HAND_DAILY_WAGE,
    reason: "stackacres_hired_hand",
    short: HIRED_HAND_CANT_PAY,
    change: async () => {
      if (!(await insertStackAcresHiredHand(profile.id, HIRED_HAND_NAME, today, now))) {
        throw new StackAcresRequestError(HIRED_HAND_ALREADY, 409);
      }
    },
    landed: async () => (await readStackAcresHiredHand(profile.id)) !== null,
  });
  return { ...(await viewAfresh(token, now)), hiredHand: true };
}

/**
 * Sows each bed the hand picked with the same crop, from the player's own seed, and waters it. Owned crops regrow
 * by themselves and are skipped.
 */
async function resowHarvestedBeds(
  token: string,
  profileId: string,
  rows: readonly StoredStackAcresUnit[],
  harvested: readonly string[],
  now: Date,
): Promise<{ sown: number; outOfSeed: StackAcresCrop[] }> {
  const soil = soilMapFor(await listStackAcresSoilTiles(profileId));
  const sownSlots = new Set<number>();
  const outOfSeed = new Set<StackAcresCrop>();
  let underGlass = false;
  let sown = 0;
  for (const id of harvested) {
    const row = rows.find((candidate) => candidate.id === id);
    if (!row || row.permanent || !isStackAcresCrop(row.stock)) continue;
    // A Greenhouse bed has no square of its own: any empty one will do.
    const inGreenhouse = row.housedIn === "greenhouse";
    const bed = row.soilSlot === null ? null : soilSlotTile(soil, row.soilSlot);
    if (!bed && !inGreenhouse) continue;
    if (((await readStackAcresSeedStock(profileId))[row.stock] ?? 0) < 1) {
      outOfSeed.add(row.stock);
      continue;
    }
    try {
      // Exact: if the player sowed this bed first, Earl leaves it rather than spend a seed on another one.
      await sowStackAcresBed(
        token,
        bed ? { stock: row.stock, tile: { tx: bed.tx, ty: bed.ty }, exactTile: true } : { stock: row.stock, inGreenhouse: true },
        now,
      );
      if (row.soilSlot === null) underGlass = true;
      else sownSlots.add(row.soilSlot);
      sown += 1;
    } catch (error) {
      if (!(error instanceof StackAcresRequestError)) throw error;
    }
  }
  if (sown > 0) {
    const day = await farmGrowDay(profileId, now);
    for (const seed of await listStackAcresUnits(profileId)) {
      if (seed.status !== "working" || !isUnwateredSeedRow(seed)) continue;
      if (seed.soilSlot === null ? !underGlass || seed.housedIn !== "greenhouse" : !sownSlots.has(seed.soilSlot)) continue;
      // A miss means something else stamped it first. The next pass waters it.
      await waterStackAcresUnit(seed, now, waterClockFor(seed, day));
    }
  }
  return { sown, outOfSeed: [...outOfSeed] };
}

export async function dismissStackAcresHand(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await deleteStackAcresHiredHand(profile.id);
  return view(profile, now);
}

/**
 * Pays today's wage if owed, then takes one pass at the beds. The wage debit is keyed by game day, so a second tab
 * finds it made. If moving `paid_through_day` loses a race, a row already paid through today keeps the Gold;
 * anything else gets it back. The pass is claimed by moving `chores_at`, so two tabs can't both take one.
 */
export async function runStackAcresHiredHand(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { handChores: HiredHandChores }> {
  const profile = await ensureProfile(token);
  let hand = await readStackAcresHiredHand(profile.id);
  if (!hand) return { ...(await view(profile, now)), handChores: NO_HAND_CHORES };

  let wagePaid = 0;
  const today = await farmGameDay(profile.id, now);
  if (hiredHandWageDue(hand.paidThroughDay, today)) {
    const correlation = `hired-hand:${profile.id}:${hand.hiredAt}:${today}`;
    const paid = await spendGoldByProfileLedgered(profile.id, HIRED_HAND_DAILY_WAGE, correlation, "stackacres_hired_hand");
    if (!paid.success) {
      const left = await deleteStackAcresHiredHand(profile.id, hand.version);
      return { ...(await viewAfresh(token, now)), handChores: { ...NO_HAND_CHORES, quit: left } };
    }
    const giveBack = async () => {
      if (!paid.alreadyApplied) await refundGoldLedgered(profile.id, HIRED_HAND_DAILY_WAGE, correlation);
    };
    let moved: StoredHiredHand | null;
    try {
      moved = await updateStackAcresHiredHand(hand, { paidThroughDay: today });
      if (!moved) {
        const fresh = await readStackAcresHiredHand(profile.id);
        if (fresh && fresh.hiredAt === hand.hiredAt) {
          moved = fresh.paidThroughDay >= today ? fresh : await updateStackAcresHiredHand(fresh, { paidThroughDay: today });
        }
      }
    } catch (error) {
      moved = await readStackAcresHiredHand(profile.id).catch(() => null);
      if (moved?.hiredAt !== hand.hiredAt || moved.paidThroughDay < today) {
        await giveBack();
        throw error;
      }
    }
    if (!moved) {
      await giveBack();
      return { ...(await viewAfresh(token, now)), handChores: NO_HAND_CHORES };
    }
    hand = moved;
    await confirmGoldSpent(correlation);
    if (!paid.alreadyApplied) wagePaid = HIRED_HAND_DAILY_WAGE;
  }

  const idle = async () => ({
    ...(await viewAfresh(token, now)),
    handChores: { ...NO_HAND_CHORES, wagePaid },
  });
  if (!hiredHandChoresDue(Date.parse(hand.choresAt), now.getTime())) return idle();
  if (!(await updateStackAcresHiredHand(hand, { choresAt: now }))) return idle();

  const [rows, beds, sprinklers, day] = await Promise.all([
    listStackAcresUnits(profile.id), listStackAcresSoilTiles(profile.id),
    listStackAcresSprinklers(profile.id), farmGrowDay(profile.id, now),
  ]);
  const irrigated = irrigatedUnitIdsOf(rows, sprinklers, soilMapFor(beds));
  const due = pickHiredHandChores(rows, day, irrigated, rows.length);
  const candidates = new Set([...due.water, ...due.harvest]);
  if (!candidates.size) return idle();

  // Filter before the pass limit so a sealed row never starves the rest of the farm.
  // Greenhouse and Far Field chores take place off the Homestead map.
  const spots = await accessibleHandBeds(profile.id, beds, sprinklers);
  const far = new Set(beds.filter(b => soilTileArea(b.tx, b.ty) === "empire").map(b => b.order));
  const reachable = rows.filter(row => candidates.has(row.id) && (row.housedIn === "greenhouse" ||
    (row.soilSlot !== null && (far.has(row.soilSlot) || spots.has(row.soilSlot)))));
  const picked = pickHiredHandChores(reachable, day, irrigated);
  const selected = new Set([...picked.water, ...picked.harvest]);
  const slots = Object.fromEntries(reachable.flatMap(row =>
    selected.has(row.id) && row.soilSlot !== null ? [[row.id, row.soilSlot]] : [],
  ));
  const blocked = reachable.length < candidates.size;

  const thirsty = new Set(picked.water);
  const waterings = await sideBySide(
    rows.filter((row) => thirsty.has(row.id)),
    (unit) => waterStackAcresUnit(unit, now, waterClockFor(unit, day)),
    (row) => row !== null,
    (unit, error) => console.error("stackacres.hand_water_failed", { profileId: profile.id, unitId: unit.id, error }),
  );
  const watered = waterings.filter(({ result }) => result !== null).map(({ entry }) => entry.id);
  if (watered.length > 0) await recordFarmEvents(profile.id, [{ kind: "watered", count: watered.length }], now);

  if (picked.harvest.length > 0) {
    let done: Awaited<ReturnType<typeof harvestStackAcres>> | null = null;
    try {
      done = await harvestStackAcres(token, { unitIds: picked.harvest }, now);
    } catch (error) {
      // The player picked them first, or they moved on. The pass still counts.
      if (!(error instanceof StackAcresRequestError)) throw error;
    }
    if (done) {
      const { sown, outOfSeed } = await resowHarvestedBeds(token, profile.id, rows, picked.harvest, now);
      const final = sown > 0 ? { ...done, ...(await viewAfresh(token, now)) } : done;
      return { ...final, handChores: { slots, blocked, watered, harvested: picked.harvest, wagePaid, quit: false, outOfSeed } };
    }
  }
  return {
    ...(await viewAfresh(token, now)),
    handChores: { slots, blocked, watered, harvested: [], wagePaid, quit: false, outOfSeed: [] },
  };
}
