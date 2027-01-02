import { GREENHOUSE_SLOT_CAP } from "@/lib/stackacres/greenhouse";
import "server-only";
import type { HerdMoved } from "@/lib/stackacres/herd-risk";

/**
 * Beds' crops and animals (`homestead_units`): reading, creating, collecting, feeding, watering and care. Also the
 * reset tests use to empty every in-memory table.
 */

import type { StackAcresUnitRow } from "@/lib/stackacres/units";
import { clearFarmMemory, farmMemory } from "../stackacres-memory";
import { isLivestock, type StackAcresStock } from "@/lib/stackacres/catalogue";
import { adminClient } from "../supabase-admin";
import type { CropDays } from "@/lib/stackacres/crop-days";
import { randomUUID } from "crypto";
import { type AnimalCare, CARE_BONUS_CAP, freshAnimalCare } from "@/lib/stackacres/barn";
import { memoryHarvests, type StackAcresHarvestEntry } from "./ledgers";

/**
 * Persistence for StackAcres. Every settlement is guarded on the row's version (and the database's own `ready_at`
 * where there is one): null means the race was lost, nothing was written, and the caller must not pay and must
 * refund what it took. Without Supabase the same rules run against in-memory maps.
 */

export interface StoredStackAcresUnit extends StackAcresUnitRow {
  profileId: string;
  createdAt: string;
  /** Extra produce this cycle earned by feeding (a hen fed Spinach lays one
   *  more egg), on top of the `yieldQuantity` snapshot. Back to 0 when the
   *  unit restarts or a spoiled cycle is skipped. */
  feedBonus: number;
}

export const memoryUnits = farmMemory("Units", () => new Map<string, StoredStackAcresUnit>());

export function __resetStackAcresForTest(): void {
  clearFarmMemory();
}

export function __stackacresHarvestsForTest(): readonly StackAcresHarvestEntry[] {
  return memoryHarvests;
}

const UNIT_COLUMNS =
  "id, profile_id, stock, status, stake, yield_quantity, started_at, ready_at, last_fed_at, last_watered_at, grow_days, days_grown, settled_day, watered_day, muck_fee, permanent, version, created_at, housed_in, soil_slot, feed_bonus, map_tx, map_ty, moved_on, moved_lost, cared_on, care_streak, care_bonus";

export interface UnitDbRow {
  id: string;
  profile_id: string;
  stock: string;
  status: string;
  stake: number | string;
  yield_quantity: number | string;
  started_at: string;
  ready_at: string;
  last_fed_at: string | null;
  last_watered_at: string | null;
  grow_days?: number | string | null;
  days_grown?: number | string | null;
  settled_day?: number | string | null;
  watered_day?: number | string | null;
  muck_fee: number | string | null;
  permanent: boolean | null;
  version: number | string;
  created_at: string;
  housed_in: string | null;
  soil_slot: number | string | null;
  feed_bonus: number | string;
  map_tx?: number | string | null;
  map_ty?: number | string | null;
  moved_on?: string | null;
  moved_lost?: boolean | null;
  /** Optional: rows from before the barn-routine migration have no such key. */
  cared_on?: string | null;
  care_streak?: number | string | null;
  care_bonus?: number | string | null;
}

export { fromRow as stackAcresUnitFromBatchRow };

function nullableInt(value: number | string | null | undefined): number | null {
  return value === null || value === undefined ? null : Number(value);
}

function fromRow(row: UnitDbRow): StoredStackAcresUnit {
  return {
    id: String(row.id),
    profileId: String(row.profile_id),
    stock: row.stock as StackAcresStock,
    status: row.status === "mucked" ? "mucked" : "working",
    stake: Number(row.stake),
    yieldQuantity: Number(row.yield_quantity),
    startedAt: String(row.started_at),
    readyAt: String(row.ready_at),
    lastFedAt: row.last_fed_at ? String(row.last_fed_at) : null,
    lastWateredAt: row.last_watered_at ? String(row.last_watered_at) : null,
    growDays: nullableInt(row.grow_days),
    daysGrown: nullableInt(row.days_grown),
    settledDay: nullableInt(row.settled_day),
    wateredDay: nullableInt(row.watered_day),
    muckFee: row.muck_fee === null ? null : Number(row.muck_fee),
    permanent: row.permanent === true,
    version: Number(row.version),
    createdAt: String(row.created_at),
    housedIn: row.housed_in === "greenhouse" ? "greenhouse" : null,
    soilSlot: nullableInt(row.soil_slot),
    feedBonus: Number(row.feed_bonus),
    mapTx: nullableInt(row.map_tx),
    mapTy: nullableInt(row.map_ty),
    movedOn: row.moved_on ? String(row.moved_on).slice(0, 10) : null,
    movedLost: row.moved_lost === true,
    // Sliced so a driver that returns a full timestamp cannot make every day comparison false.
    caredOn: row.cared_on ? String(row.cared_on).slice(0, 10) : null,
    careStreak: row.care_streak === null || row.care_streak === undefined ? 0 : Number(row.care_streak),
    careBonus: row.care_bonus === null || row.care_bonus === undefined ? 0 : Number(row.care_bonus),
  };
}

function clone(unit: StoredStackAcresUnit): StoredStackAcresUnit {
  return { ...unit };
}

/** Another sow took this `soil_slot` first. The caller re-picks a slot and retries. */
export class SoilSlotConflictError extends Error {
  constructor() {
    super("That soil slot was just taken by another sow.");
    this.name = "SoilSlotConflictError";
  }
}

/** The Greenhouse's last bed went to another sow. The database's trigger says the same. */
export class GreenhouseFullError extends Error {
  constructor() {
    super(`The Greenhouse is full: ${GREENHOUSE_SLOT_CAP} of ${GREENHOUSE_SLOT_CAP} slots already growing.`);
    this.name = "GreenhouseFullError";
  }
}

export async function listStackAcresUnits(profileId: string): Promise<StoredStackAcresUnit[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryUnits.values()]
      .filter((unit) => unit.profileId === profileId)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
      .map(clone);
  }

  const { data, error } = await supabase
    .from("homestead_units")
    .select(UNIT_COLUMNS)
    .eq("profile_id", profileId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Could not load your stackacres: ${error.message}`);
  return (data as UnitDbRow[]).map(fromRow);
}

/** Null whether it does not exist or belongs to someone else, on purpose. */
export async function getStackAcresUnit(
  profileId: string,
  unitId: string,
): Promise<StoredStackAcresUnit | null> {
  const supabase = adminClient();
  if (!supabase) {
    const found = memoryUnits.get(unitId);
    return found && found.profileId === profileId ? clone(found) : null;
  }

  const { data, error } = await supabase
    .from("homestead_units")
    .select(UNIT_COLUMNS)
    .eq("id", unitId)
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not load that unit: ${error.message}`);
  return data ? fromRow(data as UnitDbRow) : null;
}

/**
 * Counts `working` and `mucked`: a mucked unit keeps its slot until the fee is paid, or muck would stop mattering.
 * Per exact kind, not per track.
 */
export async function countOccupiedStackAcresUnits(
  profileId: string,
  stock: StackAcresStock,
): Promise<number> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryUnits.values()].filter(
      (unit) => unit.profileId === profileId && unit.stock === stock,
    ).length;
  }

  const { count, error } = await supabase
    .from("homestead_units")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", profileId)
    .eq("stock", stock);
  if (error) throw new Error(`Could not count what you have: ${error.message}`);
  return count ?? 0;
}

/** The `homestead_units_stock_shape` trigger is the real cap guard; the service checks first for a clean 409. */
export async function createStackAcresUnit(
  profileId: string,
  entry: {
    /** Chosen by the caller when it has to ask afterwards whether this very one was saved. */
    id?: string;
    stock: StackAcresStock;
    stake: number;
    yieldQuantity: number;
    startedAt: Date;
    readyAt: Date;
    lastFedAt: Date | null;
    /** Null for dry seed and livestock. Set only when a water source already waters the crop. */
    lastWateredAt: Date | null;
    crop?: CropDays | null;
    permanent: boolean;
    housedIn?: "greenhouse" | null;
    soilSlot?: number | null;
  },
): Promise<StoredStackAcresUnit> {
  const supabase = adminClient();
  const now = new Date().toISOString();
  const housedIn = entry.housedIn ?? null;
  const soilSlot = entry.soilSlot ?? null;

  if (!supabase) {
    // Mirrors the database's partial unique index on the slot.
    if (soilSlot !== null) {
      const taken = [...memoryUnits.values()].some(
        (existing) => existing.profileId === profileId && existing.soilSlot === soilSlot,
      );
      if (taken) throw new SoilSlotConflictError();
    }
    if (housedIn === "greenhouse") {
      const housed = [...memoryUnits.values()].filter((existing) => existing.profileId === profileId && existing.housedIn === "greenhouse");
      if (housed.length >= GREENHOUSE_SLOT_CAP) throw new GreenhouseFullError();
    }
    const unit: StoredStackAcresUnit = {
      id: entry.id ?? randomUUID(),
      profileId,
      stock: entry.stock,
      status: "working",
      stake: entry.stake,
      yieldQuantity: entry.yieldQuantity,
      startedAt: entry.startedAt.toISOString(),
      readyAt: entry.readyAt.toISOString(),
      lastFedAt: entry.lastFedAt ? entry.lastFedAt.toISOString() : null,
      lastWateredAt: entry.lastWateredAt ? entry.lastWateredAt.toISOString() : null,
      growDays: entry.crop?.growDays ?? null,
      daysGrown: entry.crop?.daysGrown ?? null,
      settledDay: entry.crop?.settledDay ?? null,
      wateredDay: entry.crop?.wateredDay ?? null,
      muckFee: null,
      permanent: entry.permanent,
      version: 1,
      createdAt: now,
      housedIn,
      soilSlot,
      feedBonus: 0,
      mapTx: null,
      mapTy: null,
      ...freshAnimalCare(),
    };
    memoryUnits.set(unit.id, clone(unit));
    return clone(unit);
  }

  const { data, error } = await supabase
    .from("homestead_units")
    .insert({
      ...(entry.id ? { id: entry.id } : {}),
      profile_id: profileId,
      stock: entry.stock,
      status: "working",
      stake: entry.stake,
      yield_quantity: entry.yieldQuantity,
      started_at: entry.startedAt.toISOString(),
      ready_at: entry.readyAt.toISOString(),
      last_fed_at: entry.lastFedAt ? entry.lastFedAt.toISOString() : null,
      last_watered_at: entry.lastWateredAt ? entry.lastWateredAt.toISOString() : null,
      grow_days: entry.crop?.growDays ?? null,
      days_grown: entry.crop?.daysGrown ?? null,
      settled_day: entry.crop?.settledDay ?? null,
      watered_day: entry.crop?.wateredDay ?? null,
      permanent: entry.permanent,
      version: 1,
      housed_in: housedIn,
      soil_slot: soilSlot,
    })
    .select(UNIT_COLUMNS)
    .single();
  if (error) {
    if (error.code === "23505" && soilSlot !== null) throw new SoilSlotConflictError();
    throw new Error(`Could not stock that: ${error.message}`);
  }
  return fromRow(data as UnitDbRow);
}

/**
 * Never bumps `version`: where an animal stands is not part of a settlement, so a collect racing a placement must
 * not fail. The database's unique index settles two racing placements. `moved` is left out when nobody moved it: a
 * newborn stood by its mother, or one lifted for a moment while a round-up settles.
 */
export async function setStackAcresUnitPosition(
  profileId: string,
  unitId: string,
  position: { tx: number; ty: number } | null,
  moved?: HerdMoved,
): Promise<"ok" | "taken" | "missing"> {
  const supabase = adminClient();
  if (!supabase) {
    const unit = memoryUnits.get(unitId);
    if (!unit || unit.profileId !== profileId) return "missing";
    if (position) {
      const taken = [...memoryUnits.values()].some(
        (other) => other.id !== unitId && other.profileId === profileId && other.mapTx === position.tx && other.mapTy === position.ty,
      );
      if (taken) return "taken";
    }
    unit.mapTx = position ? position.tx : null;
    unit.mapTy = position ? position.ty : null;
    if (moved) Object.assign(unit, moved);
    return "ok";
  }
  const { data, error } = await supabase
    .from("homestead_units")
    .update({
      map_tx: position ? position.tx : null,
      map_ty: position ? position.ty : null,
      ...(moved ? { moved_on: moved.movedOn, moved_lost: moved.movedLost } : {}),
    })
    .eq("id", unitId)
    .eq("profile_id", profileId)
    .select("id");
  if (error) {
    if (error.code === "23505") return "taken";
    throw new Error(`Could not move that animal: ${error.message}`);
  }
  return data && data.length > 0 ? "ok" : "missing";
}

/**
 * Pushes `ready_at` forward by the time spent hungry. Null means the caller must refund the serving.
 * `newStartedAt` is set only to catch up a `spoils` unit past voided cycles.
 */
export async function feedStackAcresUnit(
  current: StoredStackAcresUnit,
  fedAt: Date,
  newReadyAt: Date,
  newStartedAt: Date | null,
  bonusYield: number,
): Promise<StoredStackAcresUnit | null> {
  const supabase = adminClient();
  const version = current.version + 1;
  const feedBonus = (newStartedAt ? 0 : current.feedBonus) + bonusYield;

  if (!supabase) {
    const stored = memoryUnits.get(current.id);
    if (!stored || stored.status !== "working" || stored.version !== current.version) return null;
    const updated: StoredStackAcresUnit = {
      ...stored,
      ...(newStartedAt ? { startedAt: newStartedAt.toISOString() } : {}),
      lastFedAt: fedAt.toISOString(),
      readyAt: newReadyAt.toISOString(),
      feedBonus,
      version,
    };
    memoryUnits.set(current.id, clone(updated));
    return clone(updated);
  }

  const { data, error } = await supabase
    .from("homestead_units")
    .update({
      ...(newStartedAt ? { started_at: newStartedAt.toISOString() } : {}),
      last_fed_at: fedAt.toISOString(),
      ready_at: newReadyAt.toISOString(),
      feed_bonus: feedBonus,
      version,
    })
    .eq("id", current.id)
    .eq("version", current.version)
    .eq("status", "working")
    .select(UNIT_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not feed that: ${error.message}`);
  return data ? fromRow(data as UnitDbRow) : null;
}

/** Writes one tend. Once per day is enforced by the where clause here, not by the caller's check. */
export async function careStackAcresUnit(
  current: StoredStackAcresUnit,
  care: AnimalCare,
): Promise<StoredStackAcresUnit | null> {
  const supabase = adminClient();
  const version = current.version + 1;
  const today = care.caredOn;
  if (today === null) throw new Error("A tend must name the day it happened.");

  if (!supabase) {
    const stored = memoryUnits.get(current.id);
    if (
      !stored ||
      stored.status !== "working" ||
      stored.version !== current.version ||
      stored.caredOn === today
    ) {
      return null;
    }
    const updated: StoredStackAcresUnit = { ...stored, ...care, version };
    memoryUnits.set(current.id, clone(updated));
    return clone(updated);
  }

  const { data, error } = await supabase
    .from("homestead_units")
    .update({
      cared_on: today,
      care_streak: care.careStreak,
      care_bonus: care.careBonus,
      version,
    })
    .eq("id", current.id)
    .eq("version", current.version)
    .eq("status", "working")
    .or(`cared_on.is.null,cared_on.neq.${today}`)
    .select(UNIT_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not tend that: ${error.message}`);
  return data ? fromRow(data as UnitDbRow) : null;
}

/** `lastWateredAt` is only ever null for seed nobody has watered. */
export async function waterStackAcresUnit(
  current: StoredStackAcresUnit,
  wateredAt: Date,
  crop: CropDays,
  careBonus = current.careBonus ?? 0,
): Promise<StoredStackAcresUnit | null> {
  const supabase = adminClient();
  const version = current.version + 1;

  if (!supabase) {
    const stored = memoryUnits.get(current.id);
    if (!stored || stored.status !== "working" || stored.version !== current.version) return null;
    const updated: StoredStackAcresUnit = {
      ...stored,
      lastWateredAt: wateredAt.toISOString(),
      growDays: crop.growDays,
      daysGrown: crop.daysGrown,
      settledDay: crop.settledDay,
      wateredDay: crop.wateredDay,
      careBonus: Math.max(0, Math.min(CARE_BONUS_CAP, careBonus)),
      version,
    };
    memoryUnits.set(current.id, clone(updated));
    return clone(updated);
  }

  const { data, error } = await supabase
    .from("homestead_units")
    .update({
      last_watered_at: wateredAt.toISOString(),
      grow_days: crop.growDays,
      days_grown: crop.daysGrown,
      settled_day: crop.settledDay,
      watered_day: crop.wateredDay,
      care_bonus: Math.max(0, Math.min(CARE_BONUS_CAP, careBonus)),
      version,
    })
    .eq("id", current.id)
    .eq("version", current.version)
    .eq("status", "working")
    .select(UNIT_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not water that: ${error.message}`);
  return data ? fromRow(data as UnitDbRow) : null;
}

/** The memory copy of the guard the SQL makes: still working, the version this caller read, and ripe if an animal. */
function collectableInMemory(current: StoredStackAcresUnit, now: Date): StoredStackAcresUnit | null {
  const stored = memoryUnits.get(current.id);
  if (!stored || stored.status !== "working" || stored.version !== current.version) return null;
  if (isLivestock(stored.stock) && Date.parse(stored.readyAt) > now.getTime()) return null;
  return stored;
}

/**
 * Settles a ready unit once. `restart` set: owned stock starts its next cycle, with `fedAt` from
 * `restartedFedAt` so it cannot be used as a free feed. `muckFee` set: the unit turns mucked. Neither: the row is removed.
 */
export async function collectStackAcresUnit(
  current: StoredStackAcresUnit,
  now: Date,
  muckFee: number | null,
  restart: { readyAt: Date; wateredAt: Date | null; fedAt: string | null; crop?: CropDays | null } | null,
): Promise<StoredStackAcresUnit | null> {
  const supabase = adminClient();
  const version = current.version + 1;
  // An animal's timer is checked in the database too, so a fast-forwarded clock settles nothing. A
  // crop's readiness is counted in growing days, which the database cannot work out (they depend on
  // the farm's own clock), so a crop leans on the version guard alone: the caller judged it ripe
  // from the exact row it is settling, and the row is unchanged or the write is refused.
  const readyGuard = isLivestock(current.stock)
    ? `ready_at.lte.${now.toISOString()}`
    : "ready_at.not.is.null";

  if (restart) {
    // A restarted crop is dry seed (`wateredAt` null) unless a water source already waters it.
    // Only these columns are written. The memory copy lays them over the stored row, as the database does: a
    // placement never bumps `version`, so the caller's copy can hold an older square.
    const restarted = {
      status: "working",
      startedAt: now.toISOString(),
      readyAt: restart.readyAt.toISOString(),
      lastFedAt: restart.fedAt,
      lastWateredAt: restart.wateredAt === null ? null : restart.wateredAt.toISOString(),
      ...(restart.crop
        ? {
            growDays: restart.crop.growDays,
            daysGrown: restart.crop.daysGrown,
            settledDay: restart.crop.settledDay,
            wateredDay: restart.crop.wateredDay,
          }
        : {}),
      muckFee: null,
      feedBonus: 0,
      // The bonus belonged to the collected batch; the streak and `caredOn` are the player's habit and stay.
      careBonus: 0,
      version,
    } satisfies Partial<StoredStackAcresUnit>;
    const next: StoredStackAcresUnit = { ...current, ...restarted };
    if (!supabase) {
      const stored = collectableInMemory(current, now);
      if (!stored) return null;
      const saved: StoredStackAcresUnit = { ...stored, ...restarted };
      memoryUnits.set(current.id, clone(saved));
      return clone(saved);
    }
    const { data, error } = await supabase
      .from("homestead_units")
      .update({
        status: "working",
        started_at: next.startedAt,
        ready_at: next.readyAt,
        last_fed_at: next.lastFedAt,
        last_watered_at: next.lastWateredAt,
        ...(restart.crop
          ? {
              grow_days: restart.crop.growDays,
              days_grown: restart.crop.daysGrown,
              settled_day: restart.crop.settledDay,
              watered_day: restart.crop.wateredDay,
            }
          : {}),
        muck_fee: null,
        feed_bonus: 0,
        care_bonus: 0,
        version,
      })
      .eq("id", current.id)
      .eq("version", current.version)
      .eq("status", "working")
      .or(readyGuard)
      .select(UNIT_COLUMNS)
      .maybeSingle();
    if (error) throw new Error(`Could not collect from that: ${error.message}`);
    return data ? fromRow(data as UnitDbRow) : null;
  }

  if (muckFee === null) {
    if (!supabase) {
      const stored = collectableInMemory(current, now);
      if (!stored) return null;
      memoryUnits.delete(current.id);
      return clone(stored);
    }
    const { data, error } = await supabase
      .from("homestead_units")
      .delete()
      .eq("id", current.id)
      .eq("version", current.version)
      .eq("status", "working")
      .or(readyGuard)
      .select(UNIT_COLUMNS)
      .maybeSingle();
    if (error) throw new Error(`Could not collect from that: ${error.message}`);
    return data ? fromRow(data as UnitDbRow) : null;
  }

  if (!supabase) {
    const stored = collectableInMemory(current, now);
    if (!stored) return null;
    const saved: StoredStackAcresUnit = { ...stored, status: "mucked", muckFee, version };
    memoryUnits.set(current.id, clone(saved));
    return clone(saved);
  }
  const { data, error } = await supabase
    .from("homestead_units")
    .update({ status: "mucked", muck_fee: muckFee, version })
    .eq("id", current.id)
    .eq("version", current.version)
    .eq("status", "working")
    .or(readyGuard)
    .select(UNIT_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not collect from that: ${error.message}`);
  return data ? fromRow(data as UnitDbRow) : null;
}

/** No refund: see STACKACRES_RETIRE_REFUND. Guarded on the unit still being permanent. */
export async function retireStackAcresUnit(current: StoredStackAcresUnit): Promise<StoredStackAcresUnit | null> {
  const supabase = adminClient();

  if (!supabase) {
    const stored = memoryUnits.get(current.id);
    if (!stored || !stored.permanent || stored.version !== current.version) return null;
    memoryUnits.delete(current.id);
    return clone(stored);
  }

  const { data, error } = await supabase
    .from("homestead_units")
    .delete()
    .eq("id", current.id)
    .eq("version", current.version)
    .eq("permanent", true)
    .select(UNIT_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not retire that: ${error.message}`);
  return data ? fromRow(data as UnitDbRow) : null;
}

/** Deletes a unit of any status, for a bed lifted from under its crop. No refund. */
export async function abandonStackAcresUnit(current: StoredStackAcresUnit): Promise<StoredStackAcresUnit | null> {
  const supabase = adminClient();

  if (!supabase) {
    const stored = memoryUnits.get(current.id);
    if (!stored || stored.version !== current.version) return null;
    memoryUnits.delete(current.id);
    return clone(stored);
  }

  const { data, error } = await supabase
    .from("homestead_units")
    .delete()
    .eq("id", current.id)
    .eq("version", current.version)
    .select(UNIT_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not remove that unit: ${error.message}`);
  return data ? fromRow(data as UnitDbRow) : null;
}

export async function clearStackAcresMuck(current: StoredStackAcresUnit): Promise<StoredStackAcresUnit | null> {
  const supabase = adminClient();

  if (!supabase) {
    const stored = memoryUnits.get(current.id);
    if (!stored || stored.status !== "mucked" || stored.version !== current.version) return null;
    memoryUnits.delete(current.id);
    return clone(stored);
  }

  const { data, error } = await supabase
    .from("homestead_units")
    .delete()
    .eq("id", current.id)
    .eq("version", current.version)
    .eq("status", "mucked")
    .select(UNIT_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not clear that: ${error.message}`);
  return data ? fromRow(data as UnitDbRow) : null;
}
