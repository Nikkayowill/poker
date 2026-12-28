import "server-only";

import { HOMESTEAD_CAT_FLAG } from "@/lib/stackacres/pets";
import { randomUUID } from "crypto";
import { AXE_LEVELS, STARTING_AXE_LEVEL, isAxeLevel, type AxeLevel } from "@/lib/stackacres/axe";
import type { StackAcresUnitRow } from "@/lib/stackacres/units";
import { GREENHOUSE_BUILD_COST } from "@/lib/stackacres/greenhouse";
import { greenhouseSiteFromRow, type GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import { freshAnimalCare, type AnimalCare, CARE_BONUS_CAP } from "@/lib/stackacres/barn";
import { isLivestock, type StackAcresStock } from "@/lib/stackacres/catalogue";
import type { CropDays } from "@/lib/stackacres/crop-days";
import type { SectorId } from "@/lib/stackacres/sectors";
import {
  STACKACRES_STARTING_TIER,
  toStackAcresToolTier,
  type StackAcresToolTier,
} from "@/lib/stackacres/equipment";
import {
  ownedStackAcresCutters,
  type StackAcresBuyableCutter,
  type StackAcresCutter,
} from "@/lib/stackacres/cutters";
import {
  isMachineItem,
  isMachineProcessedItem,
  type MachineItemId,
  type MachineProcessedItem,
} from "@/lib/stackacres/machine-items";
import {
  isStackAcresContractStatus,
  type StackAcresContractStatus,
} from "@/lib/stackacres/contracts";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";
import type { StackAcresWheatPlotRow } from "@/lib/stackacres/wheat-plot";
import { isMachineKind, type MachineKind, type StackAcresMachineRow } from "@/lib/stackacres/machines";
import { isWoodNodeId, type WoodNodeId } from "@/lib/stackacres/tree-nodes";
import { freshWoodNodeState, type WoodNodeState } from "@/lib/stackacres/wood";
import {
  freshLandObstacleState,
  landObstacle,
  type LandObstacleState,
} from "@/lib/stackacres/land-clearing";
import { freshStoneNodeState, isStoneNodeId } from "@/lib/stackacres/stone-nodes";
import {
  freshForageNodeState,
  isForageNodeId,
  type ForageNodeId,
  type ForageNodeState,
} from "@/lib/stackacres/forage";
import { isRecipeId, type RecipeId } from "@/lib/stackacres/recipes";
import type { AgingManifest } from "@/lib/stackacres/aging";
import type { NpcId } from "@/lib/stackacres/friendship";
import { freshStory, type StoredStory } from "@/lib/stackacres/story/state";
import { WATER_CAPACITY } from "@/lib/stackacres/water-can";
import type { FoodItem, StackAcresEnergyAnchor } from "@/lib/stackacres/energy";
import { adminClient } from "./supabase-admin";
import { bumpStackAcresRevision } from "./stackacres-revision-store";
import { addStackAcresSkillXp } from "./stackacres-skill-store";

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

declare global {
  var __riverRoomStackAcresUnits: Map<string, StoredStackAcresUnit> | undefined;
  var __riverRoomStackAcresCapacity: Map<string, number> | undefined;
  var __riverRoomStackAcresFeed: Map<string, number> | undefined;
  var __riverRoomStackAcresTool: Map<string, StackAcresToolTier> | undefined;
  var __riverRoomStackAcresAxe: Map<string, AxeLevel> | undefined;
  var __riverRoomStackAcresCutters: Map<string, Set<StackAcresBuyableCutter>> | undefined;
  var __riverRoomStackAcresUpkeep: Map<string, number> | undefined;
  var __riverRoomStackAcresHarvests: StackAcresHarvestEntry[] | undefined;
  var __riverRoomStackAcresMuseum: Map<string, Set<string>> | undefined;
  var __riverRoomStackAcresSectors: Map<string, string> | undefined;
  var __riverRoomStackAcresUpkeep: Map<string, number> | undefined;
  var __riverRoomStackAcresWheatPlots: Map<string, StoredWheatPlot> | undefined;
  var __riverRoomStackAcresInventory: Map<string, number> | undefined;
  var __riverRoomStackAcresMachines: Map<string, StoredMachine> | undefined;
  var __riverRoomStackAcresVatManifests: Map<string, StoredVatManifest> | undefined;
  var __riverRoomStackAcresContracts: Map<string, StoredContract> | undefined;
  var __riverRoomStackAcresInfluence: Map<string, number> | undefined;
  var __riverRoomStackAcresSecretLedger: Map<string, number> | undefined;
  var __riverRoomStackAcresGreenhouse: Map<string, GreenhouseSite> | undefined;
  var __riverRoomStackAcresCropFields: Set<string> | undefined;
  var __riverRoomStackAcresFriendship: Map<string, StoredFriendshipRow> | undefined;
  var __riverRoomStackAcresWater: Map<string, number> | undefined;
  var __riverRoomStackAcresEnergy: Map<string, StoredStackAcresEnergy> | undefined;
  var __riverRoomStackAcresStory: Map<string, { story: StoredStory; version: number }> | undefined;
  var __riverRoomStackAcresWoodNodes: Map<string, StoredWoodNode> | undefined;
  var __riverRoomStackAcresLandObstacles: Map<string, StoredLandObstacle> | undefined;
  var __riverRoomStackAcresForageNodes: Map<string, StoredForageNode> | undefined;
}

const memoryUnits = globalThis.__riverRoomStackAcresUnits ?? new Map<string, StoredStackAcresUnit>();
globalThis.__riverRoomStackAcresUnits = memoryUnits;

const memoryCapacity = globalThis.__riverRoomStackAcresCapacity ?? new Map<string, number>();
globalThis.__riverRoomStackAcresCapacity = memoryCapacity;

const memoryFeed = globalThis.__riverRoomStackAcresFeed ?? new Map<string, number>();
globalThis.__riverRoomStackAcresFeed = memoryFeed;

/** Watering can levels. A missing entry is a full can, same as a missing row. */
const memoryWater = globalThis.__riverRoomStackAcresWater ?? new Map<string, number>();
globalThis.__riverRoomStackAcresWater = memoryWater;

const memoryEnergy = globalThis.__riverRoomStackAcresEnergy ?? new Map<string, StoredStackAcresEnergy>();
globalThis.__riverRoomStackAcresEnergy = memoryEnergy;

const memoryTool = globalThis.__riverRoomStackAcresTool ?? new Map<string, StackAcresToolTier>();
globalThis.__riverRoomStackAcresTool = memoryTool;

const memoryAxe = globalThis.__riverRoomStackAcresAxe ?? new Map<string, AxeLevel>();
globalThis.__riverRoomStackAcresAxe = memoryAxe;

const memoryCutters =
  globalThis.__riverRoomStackAcresCutters ?? new Map<string, Set<StackAcresBuyableCutter>>();
globalThis.__riverRoomStackAcresCutters = memoryCutters;

const memoryHarvests = globalThis.__riverRoomStackAcresHarvests ?? [];
globalThis.__riverRoomStackAcresHarvests = memoryHarvests;

/** Item ids each player has donated to Ray (lib/stackacres/secrets.ts). */
const memoryMuseum = globalThis.__riverRoomStackAcresMuseum ?? new Map<string, Set<string>>();
globalThis.__riverRoomStackAcresMuseum = memoryMuseum;

const memorySectors = globalThis.__riverRoomStackAcresSectors ?? new Map<string, string>();
globalThis.__riverRoomStackAcresSectors = memorySectors;

/** Gold paid toward land upkeep, keyed `${profileId}:${YYYY-MM-DD}`. A running total: the day's bill can rise. */
const memoryUpkeep = globalThis.__riverRoomStackAcresUpkeep ?? new Map<string, number>();
globalThis.__riverRoomStackAcresUpkeep = memoryUpkeep;

const memoryWheatPlots =
  globalThis.__riverRoomStackAcresWheatPlots ?? new Map<string, StoredWheatPlot>();
globalThis.__riverRoomStackAcresWheatPlots = memoryWheatPlots;

const memoryInventory = globalThis.__riverRoomStackAcresInventory ?? new Map<string, number>();
globalThis.__riverRoomStackAcresInventory = memoryInventory;

const memoryMachines = globalThis.__riverRoomStackAcresMachines ?? new Map<string, StoredMachine>();
globalThis.__riverRoomStackAcresMachines = memoryMachines;

/** Keyed by machine id: at most one per machine, as `homestead_vat_manifests_one_per_machine` enforces. */
const memoryVatManifests =
  globalThis.__riverRoomStackAcresVatManifests ?? new Map<string, StoredVatManifest>();
globalThis.__riverRoomStackAcresVatManifests = memoryVatManifests;

const memoryContracts = globalThis.__riverRoomStackAcresContracts ?? new Map<string, StoredContract>();
globalThis.__riverRoomStackAcresContracts = memoryContracts;

const memoryInfluence = globalThis.__riverRoomStackAcresInfluence ?? new Map<string, number>();
globalThis.__riverRoomStackAcresInfluence = memoryInfluence;

/** A different table from `memoryInventory`: `homestead_secret_ledger`, not `homestead_processing_inventory`. */
const memoryStackAcresSecretLedger =
  globalThis.__riverRoomStackAcresSecretLedger ?? new Map<string, number>();
globalThis.__riverRoomStackAcresSecretLedger = memoryStackAcresSecretLedger;

const memoryGreenhouse = globalThis.__riverRoomStackAcresGreenhouse ?? new Map<string, GreenhouseSite>();
globalThis.__riverRoomStackAcresGreenhouse = memoryGreenhouse;

const memoryCropFields = globalThis.__riverRoomStackAcresCropFields ?? new Set<string>();
globalThis.__riverRoomStackAcresCropFields = memoryCropFields;

const memoryFriendship = globalThis.__riverRoomStackAcresFriendship ?? new Map<string, StoredFriendshipRow>();
globalThis.__riverRoomStackAcresFriendship = memoryFriendship;

const memoryWoodNodes = globalThis.__riverRoomStackAcresWoodNodes ?? new Map<string, StoredWoodNode>();
globalThis.__riverRoomStackAcresWoodNodes = memoryWoodNodes;

const memoryLandObstacles =
  globalThis.__riverRoomStackAcresLandObstacles ?? new Map<string, StoredLandObstacle>();
globalThis.__riverRoomStackAcresLandObstacles = memoryLandObstacles;

const memoryForageNodes =
  globalThis.__riverRoomStackAcresForageNodes ?? new Map<string, StoredForageNode>();
globalThis.__riverRoomStackAcresForageNodes = memoryForageNodes;

export function __resetStackAcresForTest(): void {
  memoryUnits.clear();
  memoryCapacity.clear();
  memoryFeed.clear();
  memoryWater.clear();
  memoryEnergy.clear();
  memoryTool.clear();
  memoryCutters.clear();
  memoryUpkeep.clear();
  memoryHarvests.length = 0;
  memoryMuseum.clear();
  memorySectors.clear();
  memoryWheatPlots.clear();
  memoryInventory.clear();
  memoryMachines.clear();
  memoryContracts.clear();
  memoryInfluence.clear();
  memoryStackAcresSecretLedger.clear();
  memoryGreenhouse.clear();
  memoryFriendship.clear();
  memoryWoodNodes.clear();
  memoryForageNodes.clear();
  memoryLandObstacles.clear();
}

export function __stackacresHarvestsForTest(): readonly StackAcresHarvestEntry[] {
  return memoryHarvests;
}

const UNIT_COLUMNS =
  "id, profile_id, stock, status, stake, yield_quantity, started_at, ready_at, last_fed_at, last_watered_at, grow_days, days_grown, settled_day, watered_day, muck_fee, permanent, version, created_at, housed_in, soil_slot, feed_bonus, map_tx, map_ty, cared_on, care_streak, care_bonus";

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
    soilSlot: row.soil_slot === null || row.soil_slot === undefined ? null : Number(row.soil_slot),
    feedBonus: Number(row.feed_bonus),
    mapTx: row.map_tx === null || row.map_tx === undefined ? null : Number(row.map_tx),
    mapTy: row.map_ty === null || row.map_ty === undefined ? null : Number(row.map_ty),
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
 * not fail. The database's unique index settles two racing placements.
 */
export async function setStackAcresUnitPosition(
  profileId: string,
  unitId: string,
  position: { tx: number; ty: number } | null,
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
    return "ok";
  }
  const { data, error } = await supabase
    .from("homestead_units")
    .update({ map_tx: position ? position.tx : null, map_ty: position ? position.ty : null })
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

/**
 * Settles a ready unit once. `restart` set: owned stock starts its next cycle, `last_fed_at` untouched so it
 * cannot be used as a free feed. `muckFee` set: the unit turns mucked. Neither: the row is removed.
 */
export async function collectStackAcresUnit(
  current: StoredStackAcresUnit,
  now: Date,
  muckFee: number | null,
  restart: { readyAt: Date; wateredAt: Date | null; crop?: CropDays | null } | null,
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
    const next: StoredStackAcresUnit = {
      ...current,
      status: "working",
      startedAt: now.toISOString(),
      readyAt: restart.readyAt.toISOString(),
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
    };
    if (!supabase) {
      const stored = memoryUnits.get(current.id);
      if (
        !stored ||
        stored.status !== "working" ||
        stored.version !== current.version ||
        isLivestock(stored.stock) && Date.parse(stored.readyAt) > now.getTime()
      ) {
        return null;
      }
      memoryUnits.set(current.id, clone(next));
      return clone(next);
    }
    const { data, error } = await supabase
      .from("homestead_units")
      .update({
        status: "working",
        started_at: next.startedAt,
        ready_at: next.readyAt,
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
      const stored = memoryUnits.get(current.id);
      if (
        !stored ||
        stored.status !== "working" ||
        stored.version !== current.version ||
        isLivestock(stored.stock) && Date.parse(stored.readyAt) > now.getTime()
      ) {
        return null;
      }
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

  const next: StoredStackAcresUnit = { ...current, status: "mucked", muckFee, version };
  if (!supabase) {
    const stored = memoryUnits.get(current.id);
    if (
      !stored ||
      stored.status !== "working" ||
      stored.version !== current.version ||
      isLivestock(stored.stock) && Date.parse(stored.readyAt) > now.getTime()
    ) {
      return null;
    }
    memoryUnits.set(current.id, clone(next));
    return clone(next);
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

// --- Capacity ---

export function stackAcresCapacityFromBatchRows(
  rows: { stock: string; extra_slots: number | string }[],
): Partial<Record<StackAcresStock, number>> {
  const out: Partial<Record<StackAcresStock, number>> = {};
  for (const row of rows) {
    out[row.stock as StackAcresStock] = Number(row.extra_slots);
  }
  return out;
}

export async function readStackAcresCapacity(
  profileId: string,
): Promise<Partial<Record<StackAcresStock, number>>> {
  const supabase = adminClient();
  if (!supabase) {
    const out: Partial<Record<StackAcresStock, number>> = {};
    for (const [key, slots] of memoryCapacity) {
      const [id, stock] = key.split(":");
      if (id === profileId) out[stock as StackAcresStock] = slots;
    }
    return out;
  }

  const { data, error } = await supabase
    .from("homestead_capacity")
    .select("stock, extra_slots")
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not read your capacity: ${error.message}`);
  return stackAcresCapacityFromBatchRows((data ?? []) as { stock: string; extra_slots: number | string }[]);
}

/** Null when the ceiling would be broken; treat it like a lost race. */
export async function adjustStackAcresCapacity(
  profileId: string,
  stock: StackAcresStock,
  delta: number,
): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${stock}`;
    const current = memoryCapacity.get(key) ?? 0;
    const next = current + delta;
    if (next < 0 || next > 3) return null;
    memoryCapacity.set(key, next);
    return next;
  }

  const { data, error } = await supabase.rpc("adjust_homestead_capacity", {
    p_profile_id: profileId,
    p_stock: stock,
    p_delta: delta,
  });
  if (error) {
    if (error.code === "23514") return null;
    throw new Error(`Could not update your capacity: ${error.message}`);
  }
  return data === null ? null : Number(data);
}

// --- Cleared land ---

/** Not the whole answer to what a player may work: `unlockedSectors` also counts districts holding stock. */
export function stackAcresSectorsFromBatchRows(rows: { sector: string }[]): SectorId[] {
  return rows.map((row) => row.sector as SectorId);
}

export async function readStackAcresSectors(profileId: string): Promise<SectorId[]> {
  const supabase = adminClient();
  if (!supabase) {
    const out: SectorId[] = [];
    for (const key of memorySectors.keys()) {
      const [id, sector] = key.split(":");
      if (id === profileId) out.push(sector as SectorId);
    }
    return out;
  }

  const { data, error } = await supabase
    .from("homestead_sectors")
    .select("sector")
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not read your land: ${error.message}`);
  return stackAcresSectorsFromBatchRows((data ?? []) as { sector: string }[]);
}

/** False when it was already cleared. The primary key is the guard, so there is no read-then-write to race. */
export async function recordStackAcresSectorCleared(
  profileId: string,
  sector: SectorId,
  clearedAt: Date,
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${sector}`;
    if (memorySectors.has(key)) return false;
    memorySectors.set(key, clearedAt.toISOString());
    return true;
  }

  const { data, error } = await supabase
    .from("homestead_sectors")
    .upsert(
      { profile_id: profileId, sector, cleared_at: clearedAt.toISOString() },
      { onConflict: "profile_id,sector", ignoreDuplicates: true },
    )
    .select("sector");
  if (error) throw new Error(`Could not clear that land: ${error.message}`);
  // `ignoreDuplicates` returns no row on a conflict.
  return (data ?? []).length > 0;
}

// --- The Crop Fields ---

export function stackAcresCropFieldsUnlockedFromBatchRow(row: unknown): boolean {
  return row !== null && row !== undefined;
}

export async function readStackAcresCropFieldsUnlocked(profileId: string): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) return memoryCropFields.has(profileId);

  const { data, error } = await supabase
    .from("homestead_crop_fields")
    .select("profile_id")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your Crop Fields: ${error.message}`);
  return stackAcresCropFieldsUnlockedFromBatchRow(data);
}

/** False when already unlocked. The primary key is the guard. */
export async function recordStackAcresCropFieldsUnlocked(
  profileId: string,
  unlockedAt: Date,
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    if (memoryCropFields.has(profileId)) return false;
    memoryCropFields.add(profileId);
    return true;
  }

  const { data, error } = await supabase
    .from("homestead_crop_fields")
    .upsert(
      { profile_id: profileId, unlocked_at: unlockedAt.toISOString() },
      { onConflict: "profile_id", ignoreDuplicates: true },
    )
    .select("profile_id");
  if (error) throw new Error(`Could not unlock the Crop Fields: ${error.message}`);
  // `ignoreDuplicates` returns no row on a conflict.
  return (data ?? []).length > 0;
}

// --- The Greenhouse ---

export function stackAcresGreenhouseFromBatchRow(row: unknown): GreenhouseSite | null {
  return greenhouseSiteFromRow(row);
}

export async function readStackAcresGreenhouse(profileId: string): Promise<GreenhouseSite | null> {
  const supabase = adminClient();
  if (!supabase) return memoryGreenhouse.get(profileId) ?? null;

  const { data, error } = await supabase
    .from("homestead_greenhouse")
    .select("tx, ty")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your Greenhouse: ${error.message}`);
  return stackAcresGreenhouseFromBatchRow(data);
}

export async function countGreenhouseStackAcresUnits(profileId: string): Promise<number> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryUnits.values()].filter(
      (unit) => unit.profileId === profileId && unit.housedIn === "greenhouse",
    ).length;
  }

  const { count, error } = await supabase
    .from("homestead_units")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", profileId)
    .eq("housed_in", "greenhouse");
  if (error) throw new Error(`Could not count your Greenhouse: ${error.message}`);
  return count ?? 0;
}

/**
 * Debits the materials and inserts the row in one transaction: separate debits could leave one taken when the
 * other loses to a concurrent spend.
 */
export async function buildStackAcresGreenhouseRow(profileId: string, site: GreenhouseSite): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    if (memoryGreenhouse.has(profileId)) return false;
    let flour = 0;
    let cloth = 0;
    for (const [key, quantity] of memoryInventory) {
      const [id, item] = key.split(":");
      if (id !== profileId) continue;
      if (item === "flour") flour = quantity;
      if (item === "cloth") cloth = quantity;
    }
    if (flour < GREENHOUSE_BUILD_COST.flour || cloth < GREENHOUSE_BUILD_COST.cloth) return false;
    memoryInventory.set(`${profileId}:flour`, flour - GREENHOUSE_BUILD_COST.flour);
    memoryInventory.set(`${profileId}:cloth`, cloth - GREENHOUSE_BUILD_COST.cloth);
    memoryGreenhouse.set(profileId, site);
    return true;
  }

  const { data, error } = await supabase.rpc("build_homestead_greenhouse", {
    p_profile_id: profileId,
    p_tx: site.tx,
    p_ty: site.ty,
  });
  if (error) {
    // 23514 here is the RPC's own "not enough materials".
    if (error.code === "23514") return false;
    throw new Error(`Could not build the Greenhouse: ${error.message}`);
  }
  return data === true;
}

// --- Land upkeep ---

/**
 * Advisory: a charge is decided atomically inside `raiseStackAcresUpkeep` or `takeStackAcresUpkeep`. The column is
 * still called `bushels` but holds Gold.
 */
export function stackAcresUpkeepFromBatchRow(row: { bushels: number | string } | null): number {
  return row ? Number(row.bushels) : 0;
}

export async function readStackAcresUpkeep(profileId: string, day: string): Promise<number> {
  const supabase = adminClient();
  if (!supabase) return memoryUpkeep.get(`${profileId}:${day}`) ?? 0;

  const { data, error } = await supabase
    .from("homestead_upkeep")
    .select("bushels")
    .eq("profile_id", profileId)
    .eq("day", day)
    .maybeSingle();
  if (error) throw new Error(`Could not read today's land fee: ${error.message}`);
  return stackAcresUpkeepFromBatchRow(data as { bushels: number | string } | null);
}

/**
 * Raises today's paid total to `target`, never adds, and says whether this call moved it. The bill can rise during
 * the day, so the caller settles the difference.
 */
export async function raiseStackAcresUpkeep(
  profileId: string,
  day: string,
  target: number,
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${day}`;
    if ((memoryUpkeep.get(key) ?? 0) >= target) return false;
    memoryUpkeep.set(key, target);
    return true;
  }

  const { data, error } = await supabase.rpc("raise_homestead_upkeep", {
    p_profile_id: profileId,
    p_day: day,
    p_target: target,
  });
  if (error) throw new Error(`Could not settle today's land fee: ${error.message}`);
  return data === true;
}

/**
 * Takes up to `amount` toward today's fee of `fee`, atomically, and returns
 * what it took. Never more than the fee in total, however many sales or
 * opens land at once: each one adds to the paid total under a row lock,
 * where raising to a target read beforehand let overlapping payouts each
 * keep their own cut.
 */
export async function takeStackAcresUpkeep(
  profileId: string,
  day: string,
  fee: number,
  amount: number,
): Promise<number> {
  if (!Number.isInteger(fee) || !Number.isInteger(amount) || fee <= 0 || amount <= 0) return 0;
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${day}`;
    const paid = memoryUpkeep.get(key) ?? 0;
    const take = Math.min(amount, Math.max(0, fee - paid));
    if (take > 0) memoryUpkeep.set(key, paid + take);
    return take;
  }

  const { data, error } = await supabase.rpc("take_homestead_upkeep", {
    p_profile_id: profileId,
    p_day: day,
    p_fee: fee,
    p_amount: amount,
  });
  if (error) throw new Error(`Could not settle today's land fee: ${error.message}`);
  return Math.max(0, Number(data ?? 0));
}

// --- Equipment ---

export function stackAcresToolTierFromBatchRow(row: { tier?: unknown } | null): StackAcresToolTier {
  return toStackAcresToolTier(row?.tier);
}

export async function readStackAcresToolTier(profileId: string): Promise<StackAcresToolTier> {
  const supabase = adminClient();
  if (!supabase) return memoryTool.get(profileId) ?? STACKACRES_STARTING_TIER;

  const { data, error } = await supabase
    .from("homestead_tool")
    .select("tier")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your equipment: ${error.message}`);
  // A tier this build does not know must degrade to a playable one, not throw while the farm loads.
  return stackAcresToolTierFromBatchRow(data as { tier?: unknown } | null);
}

/** Guarded on the tier last seen, so of two racing upgrades one gets null and is refunded. */
export async function upgradeStackAcresToolTier(
  profileId: string,
  from: StackAcresToolTier,
  to: StackAcresToolTier,
): Promise<StackAcresToolTier | null> {
  const supabase = adminClient();
  if (!supabase) {
    const current = memoryTool.get(profileId) ?? STACKACRES_STARTING_TIER;
    if (current !== from) return null;
    memoryTool.set(profileId, to);
    return to;
  }

  const { data, error } = await supabase.rpc("upgrade_homestead_tool", {
    p_profile_id: profileId,
    p_from: from,
    p_to: to,
  });
  if (error) throw new Error(`Could not update your equipment: ${error.message}`);
  return data === null ? null : toStackAcresToolTier(data);
}

/** A level this build does not know reads as the nearest real one, so a farm always loads. */
export function stackAcresAxeLevelFromBatchRow(row: { level?: unknown } | null): AxeLevel {
  const level = Number(row?.level ?? STARTING_AXE_LEVEL);
  const top = AXE_LEVELS[AXE_LEVELS.length - 1];
  const clamped = Math.min(top, Math.max(STARTING_AXE_LEVEL, Math.trunc(Number.isFinite(level) ? level : STARTING_AXE_LEVEL)));
  return isAxeLevel(clamped) ? clamped : STARTING_AXE_LEVEL;
}

export async function readStackAcresAxeLevel(profileId: string): Promise<AxeLevel> {
  const supabase = adminClient();
  if (!supabase) return memoryAxe.get(profileId) ?? STARTING_AXE_LEVEL;

  const { data, error } = await supabase.from("homestead_axe").select("level").eq("profile_id", profileId).maybeSingle();
  if (error) throw new Error(`Could not read your axe: ${error.message}`);
  return stackAcresAxeLevelFromBatchRow(data as { level?: unknown } | null);
}

/** Guarded on the level last seen; null is a lost race and must be refunded. */
export async function upgradeStackAcresAxeLevel(profileId: string, from: AxeLevel, to: AxeLevel): Promise<AxeLevel | null> {
  const supabase = adminClient();
  if (!supabase) {
    if ((memoryAxe.get(profileId) ?? STARTING_AXE_LEVEL) !== from) return null;
    memoryAxe.set(profileId, to);
    return to;
  }

  if (from === STARTING_AXE_LEVEL) {
    // No row yet is the starting axe. The primary key lets exactly one insert win.
    const { error } = await supabase.from("homestead_axe").insert({ profile_id: profileId, level: to });
    if (!error) return to;
    if (error.code !== "23505") throw new Error(`Could not update your axe: ${error.message}`);
  }
  const { data, error } = await supabase
    .from("homestead_axe")
    .update({ level: to, updated_at: new Date().toISOString() })
    .eq("profile_id", profileId)
    .eq("level", from)
    .select("level")
    .maybeSingle();
  if (error) throw new Error(`Could not update your axe: ${error.message}`);
  return data ? to : null;
}

export function stackAcresCuttersFromBatchRows(rows: { cutter: unknown }[]): StackAcresCutter[] {
  return ownedStackAcresCutters(rows.map((row) => row.cutter));
}

export async function readStackAcresCutters(profileId: string): Promise<StackAcresCutter[]> {
  const supabase = adminClient();
  if (!supabase) return ownedStackAcresCutters([...(memoryCutters.get(profileId) ?? [])]);

  const { data, error } = await supabase
    .from("homestead_cutter")
    .select("cutter")
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not read your cutters: ${error.message}`);
  return stackAcresCuttersFromBatchRows((data ?? []) as { cutter: unknown }[]);
}

/** False when already owned; the caller refunds. */
export async function recordStackAcresCutter(
  profileId: string,
  cutter: StackAcresBuyableCutter,
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const owned = memoryCutters.get(profileId) ?? new Set<StackAcresBuyableCutter>();
    if (owned.has(cutter)) return false;
    owned.add(cutter);
    memoryCutters.set(profileId, owned);
    return true;
  }

  // ON CONFLICT DO NOTHING returns no row when it was already there.
  const { data, error } = await supabase
    .from("homestead_cutter")
    .upsert({ profile_id: profileId, cutter }, { onConflict: "profile_id,cutter", ignoreDuplicates: true })
    .select("cutter");
  if (error) throw new Error(`Could not record your ${cutter}: ${error.message}`);
  return (data ?? []).length > 0;
}

// --- Feed and water ---

export function stackAcresFeedFromBatchRow(row: { servings: number | string } | null): number {
  return row ? Number(row.servings) : 0;
}

export async function readStackAcresFeed(profileId: string): Promise<number> {
  const supabase = adminClient();
  if (!supabase) return memoryFeed.get(profileId) ?? 0;

  const { data, error } = await supabase
    .from("homestead_feed")
    .select("servings")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your feed store: ${error.message}`);
  return stackAcresFeedFromBatchRow(data as { servings: number | string } | null);
}

/** Null when it would go below zero. */
export async function adjustStackAcresFeed(profileId: string, delta: number): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    const current = memoryFeed.get(profileId) ?? 0;
    const next = current + delta;
    if (next < 0) return null;
    memoryFeed.set(profileId, next);
    return next;
  }

  const { data, error } = await supabase.rpc("adjust_homestead_feed", {
    p_profile_id: profileId,
    p_delta: delta,
  });
  if (error) {
    if (error.code === "23514") return null;
    throw new Error(`Could not update your feed store: ${error.message}`);
  }
  return data === null ? null : Number(data);
}

export function stackAcresWaterFromBatchRow(row: { level: number | string } | null, capacity = WATER_CAPACITY): number {
  return row ? Math.min(capacity, Number(row.level)) : capacity;
}

export async function readStackAcresWater(profileId: string, capacity = WATER_CAPACITY): Promise<number> {
  const supabase = adminClient();
  if (!supabase) return Math.min(capacity, memoryWater.get(profileId) ?? capacity);

  const { data, error } = await supabase
    .from("homestead_water")
    .select("level")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your watering can: ${error.message}`);
  return stackAcresWaterFromBatchRow(data as { level: number | string } | null, capacity);
}

/** Never past full; null when it would go below zero. */
export async function adjustStackAcresWater(
  profileId: string,
  delta: number,
  capacity = WATER_CAPACITY,
): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    const next = (memoryWater.get(profileId) ?? capacity) + delta;
    if (next < 0) return null;
    const level = Math.min(capacity, next);
    memoryWater.set(profileId, level);
    return level;
  }

  const { data, error } = await supabase.rpc("adjust_homestead_water", {
    p_profile_id: profileId,
    p_delta: delta,
    p_capacity: capacity,
  });
  if (error) {
    if (error.code === "23514") return null;
    throw new Error(`Could not update your watering can: ${error.message}`);
  }
  return data === null ? null : Number(data);
}

export async function fillStackAcresWater(profileId: string, capacity = WATER_CAPACITY): Promise<number> {
  const supabase = adminClient();
  if (!supabase) {
    memoryWater.set(profileId, capacity);
    return capacity;
  }

  const { data, error } = await supabase.rpc("fill_homestead_water", {
    p_profile_id: profileId,
    p_capacity: capacity,
  });
  if (error) throw new Error(`Could not fill your watering can: ${error.message}`);
  return Number(data);
}

// --- Harvest ledger ---

export interface StackAcresHarvestEntry {
  profileId: string;
  unitId: string;
  stock: StackAcresStock;
  /** Notional when `permanent` is true; it cannot be 0 because the column carries `check (stake > 0)`. */
  stake: number;
  payout: number;
  startedAt: string;
  collectedAt: string;
  permanent: boolean;
}

// --- Item donations ---

export function stackAcresMuseumFromBatchRows(rows: { item_id: string }[]): string[] {
  return rows.map((row) => row.item_id);
}

export async function readStackAcresMuseum(profileId: string): Promise<string[]> {
  const supabase = adminClient();
  if (!supabase) return [...(memoryMuseum.get(profileId) ?? new Set())];

  const { data, error } = await supabase
    .from("homestead_museum_donations")
    .select("item_id")
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not read the donation register: ${error.message}`);
  return stackAcresMuseumFromBatchRows(data as { item_id: string }[]);
}

/** True only for the first donation of an item; the primary key is the guard. */
export async function markStackAcresDonated(profileId: string, itemId: string): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const donated = memoryMuseum.get(profileId) ?? new Set<string>();
    if (donated.has(itemId)) return false;
    donated.add(itemId);
    memoryMuseum.set(profileId, donated);
    return true;
  }

  const { data, error } = await supabase.rpc("mark_homestead_museum_donation", {
    p_profile_id: profileId,
    p_item_id: itemId,
  });
  if (error) throw new Error(`Could not record the donation: ${error.message}`);
  return data === true;
}

/** Best-effort: a ledger failure must never fail a settled collection. */
export async function recordStackAcresHarvests(entries: readonly StackAcresHarvestEntry[]): Promise<void> {
  if (entries.length === 0) return;
  const supabase = adminClient();
  if (!supabase) {
    memoryHarvests.push(...entries.map((entry) => ({ ...entry })));
    return;
  }

  const { error } = await supabase.from("homestead_harvests").insert(
    entries.map((entry) => ({
      profile_id: entry.profileId,
      unit_id: entry.unitId,
      stock: entry.stock,
      stake: entry.stake,
      payout: entry.payout,
      started_at: entry.startedAt,
      collected_at: entry.collectedAt,
      permanent: entry.permanent,
    })),
  );
  if (error) console.error("stackacres.harvest_ledger_failed", { entries, error });
}

// --- Secret ledger: item ids and farm flags, with quantities ---

export function stackAcresSecretLedgerQtyFromBatchRows(
  rows: { item_id: string; quantity: number | string }[],
  itemId: string,
): number {
  const row = rows.find((entry) => entry.item_id === itemId);
  return row ? Number(row.quantity) : 0;
}

/** Sets a once-only farm flag in the secret ledger. True only for the call that set it. */
export async function recordStackAcresFlag(profileId: string, itemId: string): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${itemId}`;
    if (memoryStackAcresSecretLedger.has(key)) return false;
    memoryStackAcresSecretLedger.set(key, 1);
    return true;
  }
  const { data, error } = await supabase
    .from("homestead_secret_ledger")
    .upsert({ profile_id: profileId, item_id: itemId, quantity: 1 }, { onConflict: "profile_id,item_id", ignoreDuplicates: true })
    .select("item_id");
  if (error) throw new Error(`Could not save that: ${error.message}`);
  return (data?.length ?? 0) > 0;
}

/** Grants the cat once, including when a previously paid request is retried. */
export async function recordStackAcresCat(profileId: string): Promise<void> {
  await recordStackAcresFlag(profileId, HOMESTEAD_CAT_FLAG);
}

export function readStackAcresMemorySecretFlags(profileId: string, boostKey: string): readonly [number, number] {
  return [
    memoryStackAcresSecretLedger.get(`${profileId}:${boostKey}`) ?? 0,
    memoryStackAcresSecretLedger.get(`${profileId}:${HOMESTEAD_CAT_FLAG}`) ?? 0,
  ];
}

export async function readStackAcresSecretLedgerQty(profileId: string, itemId: string): Promise<number> {
  const supabase = adminClient();
  if (!supabase) return memoryStackAcresSecretLedger.get(`${profileId}:${itemId}`) ?? 0;

  const { data, error } = await supabase
    .from("homestead_secret_ledger")
    .select("quantity")
    .eq("profile_id", profileId)
    .eq("item_id", itemId)
    .maybeSingle();
  if (error) throw new Error(`Could not read that: ${error.message}`);
  return stackAcresSecretLedgerQtyFromBatchRows(
    data ? [{ item_id: itemId, quantity: (data as { quantity: number | string }).quantity }] : [],
    itemId,
  );
}

/** Null when it would go below zero. Only that CHECK violation reads as a refusal; any other error throws. */
export async function adjustStackAcresSecretLedger(
  profileId: string,
  itemId: string,
  delta: number,
): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${itemId}`;
    const current = memoryStackAcresSecretLedger.get(key) ?? 0;
    const next = current + delta;
    if (next < 0) return null;
    memoryStackAcresSecretLedger.set(key, next);
    return next;
  }

  const { data, error } = await supabase.rpc("adjust_homestead_secret_ledger", {
    p_profile_id: profileId,
    p_item_id: itemId,
    p_delta: delta,
  });
  if (error) {
    if (error.code === "23514") return null;
    throw new Error(`Could not update your secrets: ${error.message}`);
  }
  return data === null ? null : Number(data);
}

// --- Wheat plots (no new ones; old farms may still hold some) ---

export interface StoredWheatPlot extends StackAcresWheatPlotRow {
  profileId: string;
  createdAt: string;
}

const WHEAT_PLOT_COLUMNS = "id, profile_id, started_at, ready_at, version, created_at";

export interface WheatPlotDbRow {
  id: string;
  profile_id: string;
  started_at: string;
  ready_at: string;
  version: number | string;
  created_at: string;
}

export function wheatPlotFromRow(row: WheatPlotDbRow): StoredWheatPlot {
  return {
    id: String(row.id),
    profileId: String(row.profile_id),
    startedAt: String(row.started_at),
    readyAt: String(row.ready_at),
    version: Number(row.version),
    createdAt: String(row.created_at),
  };
}

export async function listStackAcresWheatPlots(profileId: string): Promise<StoredWheatPlot[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryWheatPlots.values()]
      .filter((plot) => plot.profileId === profileId)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
      .map((plot) => ({ ...plot }));
  }

  const { data, error } = await supabase
    .from("homestead_wheat_plots")
    .select(WHEAT_PLOT_COLUMNS)
    .eq("profile_id", profileId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Could not load your wheat: ${error.message}`);
  return (data as WheatPlotDbRow[]).map(wheatPlotFromRow);
}

/** Test seam only: nothing sows a wheat plot any more. */
export function __seedStackAcresWheatPlotForTest(profileId: string, startedAt: Date, readyAt: Date): void {
  const plot: StoredWheatPlot = {
    id: randomUUID(),
    profileId,
    startedAt: startedAt.toISOString(),
    readyAt: readyAt.toISOString(),
    version: 1,
    createdAt: startedAt.toISOString(),
  };
  memoryWheatPlots.set(plot.id, plot);
}

export async function collectStackAcresWheatPlot(
  current: StoredWheatPlot,
  now: Date,
): Promise<StoredWheatPlot | null> {
  const supabase = adminClient();

  if (!supabase) {
    const stored = memoryWheatPlots.get(current.id);
    if (
      !stored ||
      stored.version !== current.version ||
      Date.parse(stored.readyAt) > now.getTime()
    ) {
      return null;
    }
    memoryWheatPlots.delete(current.id);
    return { ...stored };
  }

  const { data, error } = await supabase
    .from("homestead_wheat_plots")
    .delete()
    .eq("id", current.id)
    .eq("version", current.version)
    .lte("ready_at", now.toISOString())
    .select(WHEAT_PLOT_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not collect that wheat: ${error.message}`);
  return data ? wheatPlotFromRow(data as WheatPlotDbRow) : null;
}

// --- Processing inventory ---

/**
 * Lives in `homestead_processing_inventory`. `homestead_inventory` and its `adjust_homestead_inventory` RPC are a
 * dead table's: do not reuse them.
 */

export function stackAcresInventoryFromBatchRows(
  rows: { item: string; quantity: number | string }[],
): StackAcresInventory {
  const out: StackAcresInventory = {};
  for (const row of rows) {
    if (isMachineItem(row.item)) out[row.item] = Number(row.quantity);
  }
  return out;
}

export async function readStackAcresInventory(profileId: string): Promise<StackAcresInventory> {
  const supabase = adminClient();
  if (!supabase) {
    const out: StackAcresInventory = {};
    for (const [key, quantity] of memoryInventory) {
      const [id, item] = key.split(":");
      if (id === profileId && isMachineItem(item)) out[item] = quantity;
    }
    return out;
  }

  const { data, error } = await supabase
    .from("homestead_processing_inventory")
    .select("item, quantity")
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not read your stores: ${error.message}`);
  return stackAcresInventoryFromBatchRows((data ?? []) as { item: string; quantity: number | string }[]);
}

/** Null when it would go below zero. */
export async function adjustStackAcresInventory(
  profileId: string,
  item: MachineItemId,
  delta: number,
): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${item}`;
    const current = memoryInventory.get(key) ?? 0;
    const next = current + delta;
    if (next < 0) return null;
    memoryInventory.set(key, next);
    return next;
  }

  const { data, error } = await supabase.rpc("adjust_homestead_processing_inventory", {
    p_profile_id: profileId,
    p_item: item,
    p_delta: delta,
  });
  if (error) {
    // A check violation on a spend is a refusal. On a credit it means the table does not know this item: a broken
    // setup, so it throws.
    if (error.code === "23514" && delta < 0) return null;
    throw new Error(`Could not update your stores: ${error.message}`);
  }
  return data === null ? null : Number(data);
}

/** An instant recipe in one transaction. A debit then a credit would lose the input if the refund failed. */
export async function processStackAcresRecipe(
  profileId: string,
  input: { item: MachineItemId; quantity: number },
  output: { item: MachineProcessedItem; quantity: number },
): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    const inputKey = `${profileId}:${input.item}`;
    const held = memoryInventory.get(inputKey) ?? 0;
    if (held < input.quantity) return null;
    const outputKey = `${profileId}:${output.item}`;
    const total = (memoryInventory.get(outputKey) ?? 0) + output.quantity;
    memoryInventory.set(inputKey, held - input.quantity);
    memoryInventory.set(outputKey, total);
    return total;
  }

  const { data, error } = await supabase.rpc("process_homestead_recipe", {
    p_profile_id: profileId,
    p_input_item: input.item,
    p_input_quantity: input.quantity,
    p_output_item: output.item,
    p_output_quantity: output.quantity,
  });
  if (error) {
    // SA001: an input was short. The RPC raised, so nothing was debited.
    if (error.code === NOT_ENOUGH_INPUT) return null;
    throw new Error(`Could not run that recipe: ${error.message}`);
  }
  return data === null ? null : Number(data);
}

const NOT_ENOUGH_INPUT = "SA001";

/** The same for several inputs: a short one rolls the whole batch back. */
export async function processStackAcresRecipeMulti(
  profileId: string,
  inputs: readonly { item: MachineItemId; quantity: number }[],
  output: { item: MachineProcessedItem; quantity: number },
): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    for (const input of inputs) {
      const held = memoryInventory.get(`${profileId}:${input.item}`) ?? 0;
      if (held < input.quantity) return null;
    }
    for (const input of inputs) {
      const key = `${profileId}:${input.item}`;
      memoryInventory.set(key, (memoryInventory.get(key) ?? 0) - input.quantity);
    }
    const outputKey = `${profileId}:${output.item}`;
    const total = (memoryInventory.get(outputKey) ?? 0) + output.quantity;
    memoryInventory.set(outputKey, total);
    return total;
  }

  const { data, error } = await supabase.rpc("process_homestead_recipe_multi", {
    p_profile_id: profileId,
    p_inputs: inputs.map((input) => ({ item: input.item, quantity: input.quantity })),
    p_output_item: output.item,
    p_output_quantity: output.quantity,
  });
  if (error) {
    // SA001 is "an input was short" (a real 23514 check violation must still throw).
    if (error.code === NOT_ENOUGH_INPUT) return null;
    throw new Error(`Could not run that recipe: ${error.message}`);
  }
  return data === null ? null : Number(data);
}

// --- Machines ---

export interface StoredMachine extends StackAcresMachineRow {
  profileId: string;
  createdAt: string;
}

const MACHINE_COLUMNS =
  "id, profile_id, kind, status, started_at, ready_at, recipe_id, units_processing, auto_feed_day, auto_feeds, standing_recipe, kitchen_since, version, created_at";

export interface MachineDbRow {
  id: string;
  profile_id: string;
  kind: string;
  status: string;
  started_at: string | null;
  ready_at: string | null;
  recipe_id: string | null;
  units_processing: number | string | null;
  auto_feed_day: string | null;
  auto_feeds: number | string;
  standing_recipe: string | null;
  kitchen_since: string | null;
  version: number | string;
  created_at: string;
}

export function machineFromRow(row: MachineDbRow): StoredMachine {
  return {
    id: String(row.id),
    profileId: String(row.profile_id),
    kind: (isMachineKind(row.kind) ? row.kind : "mill") as MachineKind,
    status: row.status === "working" ? "working" : "idle",
    startedAt: row.started_at ? String(row.started_at) : null,
    readyAt: row.ready_at ? String(row.ready_at) : null,
    // A row from before 20260905022349 still working is a Mill batch of Flour.
    recipeId: row.recipe_id && isRecipeId(row.recipe_id) ? row.recipe_id : null,
    unitsProcessing: Number(row.units_processing ?? 0),
    autoFeedDay: row.auto_feed_day ? String(row.auto_feed_day) : null,
    autoFeeds: Number(row.auto_feeds),
    standingRecipe: row.standing_recipe && isRecipeId(row.standing_recipe) ? row.standing_recipe : null,
    kitchenSince: row.kitchen_since ? String(row.kitchen_since) : null,
    version: Number(row.version),
    createdAt: String(row.created_at),
  };
}

export async function listStackAcresMachines(profileId: string): Promise<StoredMachine[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryMachines.values()]
      .filter((machine) => machine.profileId === profileId)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
      .map((machine) => ({ ...machine }));
  }

  const { data, error } = await supabase
    .from("homestead_machines")
    .select(MACHINE_COLUMNS)
    .eq("profile_id", profileId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Could not load your machines: ${error.message}`);
  return (data as MachineDbRow[]).map(machineFromRow);
}

/** Null when the farm already has one of that kind. */
export async function createStackAcresMachine(
  profileId: string,
  kind: MachineKind,
  /** The game clock's "now", so a machine's build time agrees with every
   *  other clock (the Feed Silo never feeds a hunger from before it). */
  placedAt: Date = new Date(),
  id: string = randomUUID(),
): Promise<StoredMachine | null> {
  const supabase = adminClient();
  const now = placedAt.toISOString();

  if (!supabase) {
    if ([...memoryMachines.values()].some((m) => m.profileId === profileId && m.kind === kind)) {
      // Mirrors homestead_machines_one_per_kind. Memory mode has no unique
      // index, so the check lives here or the two modes disagree.
      return null;
    }
    const machine: StoredMachine = {
      id,
      profileId,
      kind,
      status: "idle",
      startedAt: null,
      readyAt: null,
      recipeId: null,
      unitsProcessing: 0,
      autoFeedDay: null,
      autoFeeds: 0,
      standingRecipe: null,
      kitchenSince: null,
      version: 1,
      createdAt: now,
    };
    memoryMachines.set(machine.id, { ...machine });
    return { ...machine };
  }

  const { data, error } = await supabase
    .from("homestead_machines")
    .insert({ id, profile_id: profileId, kind, status: "idle", version: 1, created_at: now })
    .select(MACHINE_COLUMNS)
    .single();
  if (error?.code === "23505") return null;
  if (error) throw new Error(`Could not place that: ${error.message}`);
  return machineFromRow(data as MachineDbRow);
}

/** Guarded on version and `status = 'idle'`, so two calls cannot both start it and eat its input twice. */
export async function startStackAcresMachine(
  current: StoredMachine,
  startedAt: Date,
  readyAt: Date,
  recipeId: RecipeId,
  unitsProcessing: number,
): Promise<StoredMachine | null> {
  const supabase = adminClient();
  const version = current.version + 1;

  if (!supabase) {
    const stored = memoryMachines.get(current.id);
    if (!stored || stored.status !== "idle" || stored.version !== current.version) return null;
    const updated: StoredMachine = {
      ...stored,
      status: "working",
      startedAt: startedAt.toISOString(),
      readyAt: readyAt.toISOString(),
      recipeId,
      unitsProcessing,
      version,
    };
    memoryMachines.set(current.id, { ...updated });
    return { ...updated };
  }

  const { data, error } = await supabase
    .from("homestead_machines")
    .update({
      status: "working",
      started_at: startedAt.toISOString(),
      ready_at: readyAt.toISOString(),
      recipe_id: recipeId,
      units_processing: unitsProcessing,
      version,
    })
    .eq("id", current.id)
    .eq("version", current.version)
    .eq("status", "idle")
    .select(MACHINE_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not start that machine: ${error.message}`);
  return data ? machineFromRow(data as MachineDbRow) : null;
}

/** Guarded on version, `status = 'working'` and `ready_at`. Null must never credit the output. */
export async function collectStackAcresMachine(
  current: StoredMachine,
  now: Date,
): Promise<StoredMachine | null> {
  const supabase = adminClient();
  const version = current.version + 1;

  if (!supabase) {
    const stored = memoryMachines.get(current.id);
    if (
      !stored ||
      stored.status !== "working" ||
      stored.version !== current.version ||
      !stored.readyAt ||
      Date.parse(stored.readyAt) > now.getTime()
    ) {
      return null;
    }
    const updated: StoredMachine = {
      ...stored,
      status: "idle",
      startedAt: null,
      readyAt: null,
      recipeId: null,
      unitsProcessing: 0,
      version,
    };
    memoryMachines.set(current.id, { ...updated });
    return { ...updated };
  }

  const { data, error } = await supabase
    .from("homestead_machines")
    .update({
      status: "idle",
      started_at: null,
      ready_at: null,
      recipe_id: null,
      units_processing: 0,
      version,
    })
    .eq("id", current.id)
    .eq("version", current.version)
    .eq("status", "working")
    .lte("ready_at", now.toISOString())
    .select(MACHINE_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not collect that machine's run: ${error.message}`);
  return data ? machineFromRow(data as MachineDbRow) : null;
}

/** Null means another request moved the row first, and the caller must not feed. */
export async function writeStackAcresSiloFeeds(
  current: StoredMachine,
  day: string,
  autoFeeds: number,
): Promise<StoredMachine | null> {
  const supabase = adminClient();
  const version = current.version + 1;

  if (!supabase) {
    const stored = memoryMachines.get(current.id);
    if (!stored || stored.version !== current.version) return null;
    const updated: StoredMachine = { ...stored, autoFeedDay: day, autoFeeds, version };
    memoryMachines.set(current.id, { ...updated });
    return { ...updated };
  }

  const { data, error } = await supabase
    .from("homestead_machines")
    .update({ auto_feed_day: day, auto_feeds: autoFeeds, version })
    .eq("id", current.id)
    .eq("version", current.version)
    .select(MACHINE_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not record the Feed Silo's feeds: ${error.message}`);
  return data ? machineFromRow(data as MachineDbRow) : null;
}

// --- Fermenting Vat and Preserves Cellar ---

export interface StoredVatManifest extends AgingManifest {
  id: string;
  profileId: string;
  machineId: string;
  version: number;
  createdAt: string;
}

const VAT_MANIFEST_COLUMNS =
  "id, profile_id, machine_id, item, quantity, base_gold_value, sealed_at, ready_at, version, created_at";

export interface VatManifestDbRow {
  id: string;
  profile_id: string;
  machine_id: string;
  item: string;
  quantity: number | string;
  base_gold_value: number | string;
  sealed_at: string;
  ready_at: string;
  version: number | string;
  created_at: string;
}

export function vatManifestFromRow(row: VatManifestDbRow): StoredVatManifest {
  return {
    id: String(row.id),
    profileId: String(row.profile_id),
    machineId: String(row.machine_id),
    // Narrows the type; a row can hold nothing else.
    item: isMachineProcessedItem(row.item) ? row.item : "cheese",
    quantity: Number(row.quantity),
    baseGoldValue: Number(row.base_gold_value),
    sealedAt: String(row.sealed_at),
    readyAt: String(row.ready_at),
    version: Number(row.version),
    createdAt: String(row.created_at),
  };
}

export async function listStackAcresAgingManifests(profileId: string): Promise<StoredVatManifest[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryVatManifests.values()]
      .filter((manifest) => manifest.profileId === profileId)
      .map((manifest) => ({ ...manifest }));
  }

  const { data, error } = await supabase
    .from("homestead_vat_manifests")
    .select(VAT_MANIFEST_COLUMNS)
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not read the vat: ${error.message}`);
  return ((data ?? []) as VatManifestDbRow[]).map(vatManifestFromRow);
}

export async function readStackAcresAgingManifest(
  profileId: string,
  machineId: string,
): Promise<StoredVatManifest | null> {
  const manifests = await listStackAcresAgingManifests(profileId);
  return manifests.find((manifest) => manifest.machineId === machineId) ?? null;
}

/** Test seam only: nothing seals a new batch any more. */
export function __seedStackAcresVatManifestForTest(
  profileId: string,
  machineId: string,
  batch: Pick<StoredVatManifest, "item" | "quantity" | "baseGoldValue">,
  sealedAt: Date,
  readyAt: Date,
): void {
  memoryVatManifests.set(machineId, {
    ...batch,
    id: randomUUID(),
    profileId,
    machineId,
    sealedAt: sealedAt.toISOString(),
    readyAt: readyAt.toISOString(),
    version: 1,
    createdAt: sealedAt.toISOString(),
  });
}

/** Guarded on version and `ready_at`. Null must never credit Gold. */
export async function collectStackAcresVatManifest(
  current: StoredVatManifest,
  now: Date,
): Promise<StoredVatManifest | null> {
  const supabase = adminClient();

  if (!supabase) {
    const stored = memoryVatManifests.get(current.machineId);
    if (
      !stored ||
      stored.id !== current.id ||
      stored.version !== current.version ||
      Date.parse(stored.readyAt) > now.getTime()
    ) {
      return null;
    }
    memoryVatManifests.delete(current.machineId);
    return { ...stored };
  }

  const { data, error } = await supabase
    .from("homestead_vat_manifests")
    .delete()
    .eq("id", current.id)
    .eq("version", current.version)
    .lte("ready_at", now.toISOString())
    .select(VAT_MANIFEST_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not collect the vat: ${error.message}`);
  return data ? vatManifestFromRow(data as VatManifestDbRow) : null;
}

// --- Town Contracts ---

export interface StoredContract {
  id: string;
  profileId: string;
  item: MachineItemId;
  quantity: number;
  goldReward: number;
  influenceReward: number;
  status: StackAcresContractStatus;
  createdAt: string;
  resolvedAt: string | null;
}

const CONTRACT_COLUMNS =
  "id, profile_id, item, quantity, gold_reward, influence_reward, status, created_at, resolved_at";

interface ContractDbRow {
  id: string;
  profile_id: string;
  item: string;
  quantity: number | string;
  gold_reward: number | string;
  influence_reward: number | string;
  status: string;
  created_at: string;
  resolved_at?: string | null;
}

function contractFromRow(row: ContractDbRow): StoredContract {
  return {
    id: String(row.id),
    profileId: String(row.profile_id),
    item: isMachineItem(row.item) ? row.item : "flour",
    quantity: Number(row.quantity),
    goldReward: Number(row.gold_reward),
    influenceReward: Number(row.influence_reward),
    status: isStackAcresContractStatus(row.status) ? row.status : "open",
    createdAt: String(row.created_at),
    resolvedAt: row.resolved_at ? String(row.resolved_at) : null,
  };
}

export function stackAcresOpenContractFromBatchRow(row: ContractDbRow | null): StoredContract | null {
  return row ? contractFromRow(row) : null;
}

export async function readStackAcresOpenContract(profileId: string): Promise<StoredContract | null> {
  const supabase = adminClient();
  if (!supabase) {
    for (const contract of memoryContracts.values()) {
      if (contract.profileId === profileId && contract.status === "open") return { ...contract };
    }
    return null;
  }

  const { data, error } = await supabase
    .from("homestead_contracts")
    .select(CONTRACT_COLUMNS)
    .eq("profile_id", profileId)
    .eq("status", "open")
    .maybeSingle();
  if (error) throw new Error(`Could not read the town board: ${error.message}`);
  return stackAcresOpenContractFromBatchRow(data as ContractDbRow | null);
}

/** Oldest first, so the board can recall the latest delivery without a second query.
 * Memory preserves posting order and a farm can only have one open order at a time. */
export async function listStackAcresFilledSupply(profileId: string): Promise<{ item: MachineItemId; quantity: number }[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryContracts.values()]
      .filter((contract) => contract.profileId === profileId && contract.status === "fulfilled")
      .map((contract) => ({ item: contract.item, quantity: contract.quantity }));
  }
  // Paged, since the API caps a single read at 1,000 rows and a long-time player can fill more orders than that.
  const PAGE = 1000;
  const rows: { item: string; quantity: number | string }[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("homestead_contracts")
      .select("item, quantity")
      .eq("profile_id", profileId)
      .eq("status", "fulfilled")
      .order("resolved_at", { ascending: true, nullsFirst: true })
      .order("created_at")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`Could not read filled supply orders: ${error.message}`);
    const page = (data ?? []) as { item: string; quantity: number | string }[];
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  return rows.flatMap((row) => (isMachineItem(row.item) ? [{ item: row.item, quantity: Number(row.quantity) }] : []));
}

/** Null when one is already open: the partial unique index is the guard. */
export async function createStackAcresContract(
  profileId: string,
  def: { item: MachineItemId; quantity: number; goldReward: number; influenceReward: number },
): Promise<StoredContract | null> {
  const supabase = adminClient();
  const now = new Date().toISOString();

  if (!supabase) {
    const existing = [...memoryContracts.values()].some(
      (contract) => contract.profileId === profileId && contract.status === "open",
    );
    if (existing) return null;
    const contract: StoredContract = {
      id: randomUUID(),
      profileId,
      item: def.item,
      quantity: def.quantity,
      goldReward: def.goldReward,
      influenceReward: def.influenceReward,
      status: "open",
      createdAt: now,
      resolvedAt: null,
    };
    memoryContracts.set(contract.id, { ...contract });
    return { ...contract };
  }

  const { data, error } = await supabase
    .from("homestead_contracts")
    .insert({
      profile_id: profileId,
      item: def.item,
      quantity: def.quantity,
      gold_reward: def.goldReward,
      influence_reward: def.influenceReward,
      status: "open",
    })
    .select(CONTRACT_COLUMNS);
  if (error) {
    if (error.code === "23505") return null;
    throw new Error(`Could not post that contract: ${error.message}`);
  }
  return data && data.length > 0 ? contractFromRow(data[0] as ContractDbRow) : null;
}

/** Guarded on `status = 'open'`, so it settles once. */
export async function fulfillStackAcresContract(current: StoredContract): Promise<StoredContract | null> {
  return resolveStackAcresContract(current, "fulfilled", new Date(), "settle");
}

export async function passStackAcresContract(
  current: StoredContract,
  now: Date,
): Promise<StoredContract | null> {
  return resolveStackAcresContract(current, "passed", now, "pass");
}

/** Guarded on `status = 'open'`, so it returns the row at most once however many callers race. */
async function resolveStackAcresContract(
  current: StoredContract,
  status: "fulfilled" | "passed",
  now: Date,
  verb: "settle" | "pass",
): Promise<StoredContract | null> {
  const supabase = adminClient();
  const resolvedAt = now.toISOString();

  if (!supabase) {
    const stored = memoryContracts.get(current.id);
    if (!stored || stored.status !== "open") return null;
    const updated: StoredContract = { ...stored, status, resolvedAt };
    memoryContracts.set(current.id, { ...updated });
    return { ...updated };
  }

  const { data, error } = await supabase
    .from("homestead_contracts")
    .update({ status, resolved_at: resolvedAt })
    .eq("id", current.id)
    .eq("status", "open")
    .select(CONTRACT_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not ${verb} that contract: ${error.message}`);
  return data ? contractFromRow(data as ContractDbRow) : null;
}

export async function readStackAcresLastContractPassDay(profileId: string): Promise<string | null> {
  const supabase = adminClient();
  if (!supabase) {
    const passed = [...memoryContracts.values()]
      .filter((contract) => contract.profileId === profileId && contract.status === "passed" && contract.resolvedAt)
      .sort((a, b) => Date.parse(b.resolvedAt!) - Date.parse(a.resolvedAt!));
    return passed.length > 0 ? stackacresExchangeDay(new Date(passed[0].resolvedAt!)) : null;
  }

  const { data, error } = await supabase
    .from("homestead_contracts")
    .select("resolved_at")
    .eq("profile_id", profileId)
    .eq("status", "passed")
    .order("resolved_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not read your town board history: ${error.message}`);
  const resolvedAt = (data as { resolved_at: string | null } | null)?.resolved_at ?? null;
  return resolvedAt ? stackacresExchangeDay(new Date(resolvedAt)) : null;
}

// --- Town Influence ---

export function stackAcresInfluenceFromBatchRow(row: { influence: number | string } | null): number {
  return row ? Number(row.influence) : 0;
}

export async function readStackAcresInfluence(profileId: string): Promise<number> {
  const supabase = adminClient();
  if (!supabase) return memoryInfluence.get(profileId) ?? 0;

  const { data, error } = await supabase
    .from("homestead_town_influence")
    .select("influence")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your standing in town: ${error.message}`);
  return stackAcresInfluenceFromBatchRow(data as { influence: number | string } | null);
}

export async function adjustStackAcresInfluence(profileId: string, delta: number): Promise<number> {
  if (delta <= 0) return readStackAcresInfluence(profileId);
  const supabase = adminClient();
  if (!supabase) {
    const next = (memoryInfluence.get(profileId) ?? 0) + delta;
    memoryInfluence.set(profileId, next);
    return next;
  }

  const { data, error } = await supabase.rpc("adjust_homestead_influence", {
    p_profile_id: profileId,
    p_delta: delta,
  });
  if (error) throw new Error(`Could not update your standing in town: ${error.message}`);
  return Number(data);
}

// --- NPC friendship ---

/**
 * The day gate and the one-rung-per-gift rule are written in the `give_homestead_gift` RPC and in the memory
 * branch below. Keep them in step.
 */

export interface StoredFriendshipRow {
  points: number;
  lastGiftedDay: string | null;
  lastGreetedDay: string | null;
  claimedRungs: readonly number[];
}

const FRESH_FRIENDSHIP: StoredFriendshipRow = { points: 0, lastGiftedDay: null, lastGreetedDay: null, claimedRungs: [] };

export function stackAcresFriendshipFromBatchRows(
  rows: {
    npc: string;
    points: number | string;
    last_gifted_day: string | null;
    last_greeted_day: string | null;
    claimed_rungs: number[] | null;
  }[],
  npc: NpcId,
): StoredFriendshipRow {
  const row = rows.find((entry) => entry.npc === npc);
  if (!row) return FRESH_FRIENDSHIP;
  return {
    points: Number(row.points),
    lastGiftedDay: row.last_gifted_day,
    lastGreetedDay: row.last_greeted_day,
    claimedRungs: row.claimed_rungs ?? [],
  };
}

export async function readStackAcresFriendship(profileId: string, npc: NpcId): Promise<StoredFriendshipRow> {
  const supabase = adminClient();
  if (!supabase) return memoryFriendship.get(`${profileId}:${npc}`) ?? FRESH_FRIENDSHIP;

  const { data, error } = await supabase
    .from("homestead_friendship")
    .select("points, last_gifted_day, last_greeted_day, claimed_rungs")
    .eq("profile_id", profileId)
    .eq("npc", npc)
    .maybeSingle();
  if (error) throw new Error(`Could not read your standing with him: ${error.message}`);
  return stackAcresFriendshipFromBatchRows(
    data
      ? [
          {
            npc,
            points: (data as { points: number | string }).points,
            last_gifted_day: (data as { last_gifted_day: string | null }).last_gifted_day,
            last_greeted_day: (data as { last_greeted_day: string | null }).last_greeted_day,
            claimed_rungs: (data as { claimed_rungs: number[] | null }).claimed_rungs,
          },
        ]
      : [],
    npc,
  );
}

interface GiftAttemptResult {
  points: number;
  outcome: "gifted" | "already-gifted-today" | "insufficient-item";
  grantedRung: number | null;
}

/** The day gate is checked before the debit: a refused gift must never cost the item. */
export async function giveStackAcresGift(
  profileId: string,
  npc: NpcId,
  item: MachineItemId,
  points: number,
  today: string,
  rungThresholds: readonly number[],
): Promise<GiftAttemptResult> {
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${npc}`;
    const stored = memoryFriendship.get(key) ?? FRESH_FRIENDSHIP;
    if (stored.lastGiftedDay === today) {
      return { points: stored.points, outcome: "already-gifted-today", grantedRung: null };
    }
    const invKey = `${profileId}:${item}`;
    const held = memoryInventory.get(invKey) ?? 0;
    if (held < 1) {
      return { points: stored.points, outcome: "insufficient-item", grantedRung: null };
    }
    memoryInventory.set(invKey, held - 1);
    const newPoints = stored.points + points;
    let grantedRung: number | null = null;
    for (let i = 0; i < rungThresholds.length; i++) {
      if (newPoints >= rungThresholds[i] && !stored.claimedRungs.includes(i)) {
        grantedRung = i;
        break;
      }
    }
    const claimedRungs = grantedRung === null ? stored.claimedRungs : [...stored.claimedRungs, grantedRung];
    memoryFriendship.set(key, { ...stored, points: newPoints, lastGiftedDay: today, claimedRungs });
    return { points: newPoints, outcome: "gifted", grantedRung };
  }

  const { data, error } = await supabase
    .rpc("give_homestead_gift", {
      p_profile_id: profileId,
      p_npc: npc,
      p_item: item,
      p_points: points,
      p_today: today,
      p_rung_thresholds: rungThresholds,
    })
    .maybeSingle();
  if (error) throw new Error(`Could not give him that: ${error.message}`);
  const row = data as { points: number | string; outcome: string; granted_rung: number | string | null };
  return {
    points: Number(row.points),
    outcome: row.outcome as GiftAttemptResult["outcome"],
    grantedRung: row.granted_rung === null ? null : Number(row.granted_rung),
  };
}

// --- The travelers' story ---

/** One jsonb document per profile. Version 0 means no row yet, as `write_homestead_story` expects. */
const memoryStory =
  globalThis.__riverRoomStackAcresStory ?? new Map<string, { story: StoredStory; version: number }>();
globalThis.__riverRoomStackAcresStory = memoryStory;

export interface StoredStoryRow {
  story: StoredStory;
  version: number;
}

const FRESH_STORY_ROW: StoredStoryRow = { story: freshStory(), version: 0 };

export function stackAcresStoryFromBatchRow(
  row: { story: StoredStory; version: number | string } | null,
): StoredStoryRow {
  if (!row) return FRESH_STORY_ROW;
  return { story: row.story, version: Number(row.version) };
}

export async function readStackAcresStory(profileId: string): Promise<StoredStoryRow> {
  const supabase = adminClient();
  if (!supabase) return memoryStory.get(profileId) ?? FRESH_STORY_ROW;

  const { data, error } = await supabase
    .from("homestead_story")
    .select("story, version")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your story: ${error.message}`);
  return stackAcresStoryFromBatchRow(data as { story: StoredStory; version: number | string } | null);
}

export async function writeStackAcresStory(
  profileId: string,
  story: StoredStory,
  expectedVersion: number,
): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    const current = memoryStory.get(profileId) ?? FRESH_STORY_ROW;
    if (current.version !== expectedVersion) return null;
    const next = { story, version: current.version + 1 };
    memoryStory.set(profileId, next);
    return next.version;
  }

  const { data, error } = await supabase.rpc("write_homestead_story", {
    p_profile_id: profileId,
    p_story: story,
    p_expected_version: expectedVersion,
  });
  if (error) throw new Error(`Could not save your story: ${error.message}`);
  return data === null ? null : Number(data);
}

type StoryTurnInOutcome = "ok" | "conflict" | "insufficient";

/** The document write and every deliver debit are one transaction, so a refused turn-in never costs an item. */
export async function turnInStackAcresStory(
  profileId: string,
  story: StoredStory,
  expectedVersion: number,
  debits: readonly { item: MachineItemId; quantity: number }[],
): Promise<StoryTurnInOutcome> {
  const supabase = adminClient();
  if (!supabase) {
    const current = memoryStory.get(profileId) ?? FRESH_STORY_ROW;
    if (current.version !== expectedVersion) return "conflict";
    // Checked before any debit lands.
    for (const debit of debits) {
      const key = `${profileId}:${debit.item}`;
      if ((memoryInventory.get(key) ?? 0) < debit.quantity) return "insufficient";
    }
    for (const debit of debits) {
      const key = `${profileId}:${debit.item}`;
      memoryInventory.set(key, (memoryInventory.get(key) ?? 0) - debit.quantity);
    }
    memoryStory.set(profileId, { story, version: current.version + 1 });
    return "ok";
  }

  const { data, error } = await supabase.rpc("turn_in_homestead_story_quest", {
    p_profile_id: profileId,
    p_story: story,
    p_expected_version: expectedVersion,
    p_debits: debits.map((d) => ({ item: d.item, quantity: d.quantity })),
  });
  if (error) throw new Error(`Could not turn that in: ${error.message}`);
  return data as StoryTurnInOutcome;
}

// --- Energy ---

/** Version 0 means no row yet. */
export interface StoredStackAcresEnergy extends StackAcresEnergyAnchor {
  version: number;
}

export function stackAcresEnergyFromBatchRow(
  row: { level: number | string; updated_at: string; version: number | string } | null,
): StoredStackAcresEnergy | null {
  if (!row) return null;
  return { level: Number(row.level), updatedAt: String(row.updated_at), version: Number(row.version) };
}

export async function readStackAcresEnergy(profileId: string): Promise<StoredStackAcresEnergy | null> {
  const supabase = adminClient();
  if (!supabase) return memoryEnergy.get(profileId) ?? null;

  const { data, error } = await supabase
    .from("homestead_energy")
    .select("level, updated_at, version")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your energy: ${error.message}`);
  return stackAcresEnergyFromBatchRow(
    data as { level: number | string; updated_at: string; version: number | string } | null,
  );
}

/** False when another write got there first; re-read and try again. */
export async function writeStackAcresEnergy(
  profileId: string,
  expectedVersion: number,
  next: StackAcresEnergyAnchor,
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const current = memoryEnergy.get(profileId);
    if ((current?.version ?? 0) !== expectedVersion) return false;
    memoryEnergy.set(profileId, { ...next, version: expectedVersion + 1 });
    return true;
  }

  if (expectedVersion === 0) {
    const { data, error } = await supabase
      .from("homestead_energy")
      .upsert(
        { profile_id: profileId, level: next.level, updated_at: next.updatedAt, version: 1 },
        { onConflict: "profile_id", ignoreDuplicates: true },
      )
      .select("version");
    if (error) throw new Error(`Could not update your energy: ${error.message}`);
    return Array.isArray(data) && data.length > 0;
  }

  const { data, error } = await supabase
    .from("homestead_energy")
    .update({ level: next.level, updated_at: next.updatedAt, version: expectedVersion + 1 })
    .eq("profile_id", profileId)
    .eq("version", expectedVersion)
    .select("version")
    .maybeSingle();
  if (error) throw new Error(`Could not update your energy: ${error.message}`);
  return data !== null;
}

type EatStackAcresFoodResult = "eaten" | "no-food" | "stale";

/** "stale": the energy row moved since it was read, and the food debit rolled back with it. */
export async function eatStackAcresFood(
  profileId: string,
  item: FoodItem,
  expectedVersion: number,
  next: StackAcresEnergyAnchor,
): Promise<EatStackAcresFoodResult> {
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${item}`;
    const held = memoryInventory.get(key) ?? 0;
    if (held < 1) return "no-food";
    if ((memoryEnergy.get(profileId)?.version ?? 0) !== expectedVersion) return "stale";
    memoryInventory.set(key, held - 1);
    memoryEnergy.set(profileId, { ...next, version: expectedVersion + 1 });
    return "eaten";
  }

  const { data, error } = await supabase.rpc("eat_homestead_food", {
    p_profile_id: profileId,
    p_item: item,
    p_expected_version: expectedVersion,
    p_level: next.level,
    p_updated_at: next.updatedAt,
  });
  if (error) {
    if (error.code === "40001") return "stale";
    throw new Error(`Could not eat that: ${error.message}`);
  }
  return data === "eaten" ? "eaten" : "no-food";
}

// --- Choppable trees ---

export interface StoredWoodNode extends WoodNodeState {
  profileId: string;
  nodeId: WoodNodeId;
  version: number;
}

const WOOD_NODE_COLUMNS = "profile_id, node_id, hits_remaining, felled_at, version";

export interface WoodNodeDbRow {
  profile_id: string;
  node_id: string;
  hits_remaining: number | string;
  felled_at: string | null;
  version: number | string;
}

function woodNodeFromRow(row: WoodNodeDbRow): StoredWoodNode {
  return {
    profileId: String(row.profile_id),
    nodeId: (isWoodNodeId(row.node_id) ? row.node_id : row.node_id) as WoodNodeId,
    hitsRemaining: Number(row.hits_remaining),
    felledAt: row.felled_at ? String(row.felled_at) : null,
    version: Number(row.version),
  };
}

export async function getOrCreateStackAcresWoodNode(
  profileId: string,
  nodeId: WoodNodeId,
): Promise<StoredWoodNode> {
  const supabase = adminClient();
  const key = `${profileId}:${nodeId}`;

  if (!supabase) {
    const existing = memoryWoodNodes.get(key);
    if (existing) return { ...existing };
    const fresh: StoredWoodNode = { profileId, nodeId, version: 1, ...freshWoodNodeState() };
    memoryWoodNodes.set(key, { ...fresh });
    return { ...fresh };
  }

  const { data, error } = await supabase
    .from("homestead_wood_nodes")
    .select(WOOD_NODE_COLUMNS)
    .eq("profile_id", profileId)
    .eq("node_id", nodeId)
    .maybeSingle();
  if (error) throw new Error(`Could not load that tree: ${error.message}`);
  if (data) return woodNodeFromRow(data as WoodNodeDbRow);

  const seed = freshWoodNodeState();
  const { data: inserted, error: insertError } = await supabase
    .from("homestead_wood_nodes")
    .insert({
      profile_id: profileId,
      node_id: nodeId,
      hits_remaining: seed.hitsRemaining,
      felled_at: seed.felledAt,
      version: 1,
    })
    .select(WOOD_NODE_COLUMNS)
    .maybeSingle();
  if (insertError) {
    // Another request created the row first: read it back.
    const { data: raced, error: racedError } = await supabase
      .from("homestead_wood_nodes")
      .select(WOOD_NODE_COLUMNS)
      .eq("profile_id", profileId)
      .eq("node_id", nodeId)
      .maybeSingle();
    if (racedError || !raced) throw new Error(`Could not plant that tree: ${insertError.message}`);
    return woodNodeFromRow(raced as WoodNodeDbRow);
  }
  return woodNodeFromRow(inserted as WoodNodeDbRow);
}

function writeMemoryWoodNodeSwing(current: StoredWoodNode, next: WoodNodeState): StoredWoodNode | null {
  const key = `${current.profileId}:${current.nodeId}`;
  const stored = memoryWoodNodes.get(key);
  if (!stored || stored.version !== current.version) return null;
  const updated: StoredWoodNode = { ...stored, ...next, version: current.version + 1 };
  memoryWoodNodes.set(key, updated);
  return { ...updated };
}

let memorySwingQueue: Promise<void> = Promise.resolve();

type WoodSwingSpendOutcome =
  | { kind: "landed"; node: StoredWoodNode; revision: number }
  /** The tree changed under this swing. Nothing was written, energy included. */
  | { kind: "node-stale" }
  /** Nothing was written; read the energy again and retry. */
  | { kind: "energy-stale" };

/**
 * One swing in a single transaction (`chop_stackacres_wood_node_spend`): the tree, the Wood, the energy, the XP
 * and the revision. A swing that does not land spends nothing, so there is nothing to refund.
 */
export async function commitStackAcresWoodSwingSpendingEnergy(
  current: StoredWoodNode,
  next: WoodNodeState,
  wood: number,
  energy: { expectedVersion: number; next: StackAcresEnergyAnchor },
  xp: number,
): Promise<WoodSwingSpendOutcome> {
  const supabase = adminClient();
  if (!supabase) {
    // Postgres serializes these on the revision row's lock. Memory mode has awaits between the energy
    // check and its write, so it queues the commits to get the same guarantee.
    const run = memorySwingQueue.then(async (): Promise<WoodSwingSpendOutcome> => {
      if ((memoryEnergy.get(current.profileId)?.version ?? 0) !== energy.expectedVersion) return { kind: "energy-stale" };
      const node = writeMemoryWoodNodeSwing(current, next);
      if (!node) return { kind: "node-stale" };
      if (wood > 0) await adjustStackAcresInventory(current.profileId, "wood", wood);
      memoryEnergy.set(current.profileId, { ...energy.next, version: energy.expectedVersion + 1 });
      if (xp >= 1) await addStackAcresSkillXp(current.profileId, "forestry", xp);
      return { kind: "landed", node, revision: await bumpStackAcresRevision(current.profileId) };
    });
    memorySwingQueue = run.then(() => undefined, () => undefined);
    return run;
  }

  const { data, error } = await supabase
    .rpc("chop_stackacres_wood_node_spend", {
      p_profile_id: current.profileId,
      p_node_id: current.nodeId,
      p_expected_version: current.version,
      p_next_hits: next.hitsRemaining,
      p_next_felled_at: next.felledAt,
      p_wood: wood,
      p_expected_energy_version: energy.expectedVersion,
      p_energy_level: energy.next.level,
      p_energy_updated_at: energy.next.updatedAt,
      p_xp: xp,
    })
    .single();
  if (error) throw new Error(`Could not chop that tree: ${error.message}`);
  const row = data as { status: string; hits_remaining: number | null; felled_at: string | null; version: number | string | null; revision: number | string | null };
  if (row.status === "energy_stale") return { kind: "energy-stale" };
  if (row.status !== "landed" || row.revision === null || row.hits_remaining === null || row.version === null) return { kind: "node-stale" };
  return {
    kind: "landed",
    node: { ...current, hitsRemaining: row.hits_remaining, felledAt: row.felled_at, version: Number(row.version) },
    revision: Number(row.revision),
  };
}

/**
 * Pays a harvest's whole tally and bumps the revision in one transaction (`credit_homestead_harvest`).
 * Either every item lands or none does, so a failed call can simply be tried again without paying
 * anything twice. Returns the revision the commit produced.
 */
export async function creditStackAcresHarvest(
  profileId: string,
  credits: readonly { item: MachineItemId; quantity: number }[],
): Promise<number> {
  const supabase = adminClient();
  if (!supabase) {
    for (const { item, quantity } of credits) {
      if (!isMachineItem(item) || !Number.isInteger(quantity) || quantity <= 0 || quantity > 10_000) {
        throw new Error("Could not pay that harvest: invalid harvest credit");
      }
    }
    for (const { item, quantity } of credits) await adjustStackAcresInventory(profileId, item, quantity);
    return bumpStackAcresRevision(profileId);
  }
  const { data, error } = await supabase.rpc("credit_homestead_harvest", {
    p_profile_id: profileId,
    p_credits: credits.map(({ item, quantity }) => ({ item, quantity })),
  });
  if (error) throw new Error(`Could not pay that harvest: ${error.message}`);
  return Number(data);
}

/** Never creates a row: reads stay write-free. */
export function stackAcresWoodNodeStatesFromBatchRows(rows: WoodNodeDbRow[]): Record<WoodNodeId, WoodNodeState> {
  const result = {} as Record<WoodNodeId, WoodNodeState>;
  for (const row of rows) {
    const node = woodNodeFromRow(row);
    result[node.nodeId] = { hitsRemaining: node.hitsRemaining, felledAt: node.felledAt };
  }
  return result;
}

export async function listStackAcresWoodNodeStates(
  profileId: string,
): Promise<Record<WoodNodeId, WoodNodeState>> {
  const supabase = adminClient();
  if (!supabase) {
    const result = {} as Record<WoodNodeId, WoodNodeState>;
    for (const [key, node] of memoryWoodNodes) {
      if (!key.startsWith(`${profileId}:`)) continue;
      result[node.nodeId] = { hitsRemaining: node.hitsRemaining, felledAt: node.felledAt };
    }
    return result;
  }

  const { data, error } = await supabase
    .from("homestead_wood_nodes")
    .select(WOOD_NODE_COLUMNS)
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not load your trees: ${error.message}`);
  return stackAcresWoodNodeStatesFromBatchRows((data ?? []) as WoodNodeDbRow[]);
}

// --- Land obstacles ---

interface StoredLandObstacle extends LandObstacleState {
  profileId: string;
  obstacleId: string;
  version: number;
}

const LAND_OBSTACLE_COLUMNS = "profile_id, obstacle_id, hits_remaining, cleared_at, version";

export interface LandObstacleDbRow {
  profile_id: string;
  obstacle_id: string;
  hits_remaining: number | string;
  cleared_at: string | null;
  version: number | string;
}

function landObstacleFromRow(row: LandObstacleDbRow): StoredLandObstacle {
  return {
    profileId: String(row.profile_id),
    obstacleId: String(row.obstacle_id),
    hitsRemaining: Number(row.hits_remaining),
    clearedAt: row.cleared_at ? String(row.cleared_at) : null,
    version: Number(row.version),
  };
}

export async function getOrCreateStackAcresLandObstacle(
  profileId: string,
  obstacleId: string,
): Promise<StoredLandObstacle> {
  const known = landObstacle(obstacleId);
  if (!known && !isStoneNodeId(obstacleId)) throw new Error(`No such obstacle: ${obstacleId}`);
  const seed = known ? freshLandObstacleState(known.kind) : freshStoneNodeState();
  const supabase = adminClient();
  const key = `${profileId}:${obstacleId}`;

  if (!supabase) {
    const existing = memoryLandObstacles.get(key);
    if (existing) return { ...existing };
    const fresh: StoredLandObstacle = {
      profileId,
      obstacleId,
      version: 1,
      ...seed,
    };
    memoryLandObstacles.set(key, { ...fresh });
    return { ...fresh };
  }

  const { data, error } = await supabase
    .from("homestead_land_obstacles")
    .select(LAND_OBSTACLE_COLUMNS)
    .eq("profile_id", profileId)
    .eq("obstacle_id", obstacleId)
    .maybeSingle();
  if (error) throw new Error(`Could not look at that: ${error.message}`);
  if (data) return landObstacleFromRow(data as LandObstacleDbRow);

  const { data: inserted, error: insertError } = await supabase
    .from("homestead_land_obstacles")
    .insert({
      profile_id: profileId,
      obstacle_id: obstacleId,
      hits_remaining: seed.hitsRemaining,
      cleared_at: seed.clearedAt,
      version: 1,
    })
    .select(LAND_OBSTACLE_COLUMNS)
    .maybeSingle();
  if (insertError) {
    // Another tab created the row first: read it back.
    const { data: raced, error: racedError } = await supabase
      .from("homestead_land_obstacles")
      .select(LAND_OBSTACLE_COLUMNS)
      .eq("profile_id", profileId)
      .eq("obstacle_id", obstacleId)
      .maybeSingle();
    if (racedError || !raced) throw new Error(`Could not reach that: ${insertError.message}`);
    return landObstacleFromRow(raced as LandObstacleDbRow);
  }
  return landObstacleFromRow(inserted as LandObstacleDbRow);
}

/** Compare-and-swap on the version, so only one tap lands the clearing blow. */
export async function writeStackAcresLandObstacle(
  current: StoredLandObstacle,
  next: LandObstacleState,
): Promise<StoredLandObstacle | null> {
  const supabase = adminClient();
  const version = current.version + 1;

  if (!supabase) {
    const key = `${current.profileId}:${current.obstacleId}`;
    const stored = memoryLandObstacles.get(key);
    if (!stored || stored.version !== current.version) return null;
    const updated: StoredLandObstacle = { ...stored, ...next, version };
    memoryLandObstacles.set(key, { ...updated });
    return { ...updated };
  }

  const { data, error } = await supabase
    .from("homestead_land_obstacles")
    .update({ hits_remaining: next.hitsRemaining, cleared_at: next.clearedAt, version })
    .eq("profile_id", current.profileId)
    .eq("obstacle_id", current.obstacleId)
    .eq("version", current.version)
    .select(LAND_OBSTACLE_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not clear that: ${error.message}`);
  return data ? landObstacleFromRow(data as LandObstacleDbRow) : null;
}

/** Write-free: an obstacle with no row is standing, which the caller fills in. */
export function stackAcresLandObstacleStatesFromBatchRows(rows: LandObstacleDbRow[]): Record<string, LandObstacleState> {
  const result: Record<string, LandObstacleState> = {};
  for (const row of rows) {
    const stored = landObstacleFromRow(row);
    result[stored.obstacleId] = { hitsRemaining: stored.hitsRemaining, clearedAt: stored.clearedAt };
  }
  return result;
}

export async function listStackAcresLandObstacleStates(
  profileId: string,
): Promise<Record<string, LandObstacleState>> {
  const supabase = adminClient();
  if (!supabase) {
    const result: Record<string, LandObstacleState> = {};
    for (const [key, row] of memoryLandObstacles) {
      if (!key.startsWith(`${profileId}:`)) continue;
      result[row.obstacleId] = { hitsRemaining: row.hitsRemaining, clearedAt: row.clearedAt };
    }
    return result;
  }

  const { data, error } = await supabase
    .from("homestead_land_obstacles")
    .select(LAND_OBSTACLE_COLUMNS)
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not load your land: ${error.message}`);
  return stackAcresLandObstacleStatesFromBatchRows((data ?? []) as LandObstacleDbRow[]);
}

// --- Forageable bushes ---

export interface StoredForageNode extends ForageNodeState {
  profileId: string;
  nodeId: ForageNodeId;
  version: number;
}

const FORAGE_NODE_COLUMNS = "profile_id, node_id, picks, picked_at, version";

export interface ForageNodeDbRow {
  profile_id: string;
  node_id: string;
  picks: number | string;
  picked_at: string | null;
  version: number | string;
}

function forageNodeFromRow(row: ForageNodeDbRow): StoredForageNode {
  return {
    profileId: String(row.profile_id),
    // Cast rather than refuse: an unknown id is a newer deploy's row, and dropping it would reset that bush.
    nodeId: row.node_id as ForageNodeId,
    picks: Number(row.picks),
    pickedAt: row.picked_at ? String(row.picked_at) : null,
    version: Number(row.version),
  };
}

export async function getOrCreateStackAcresForageNode(
  profileId: string,
  nodeId: ForageNodeId,
): Promise<StoredForageNode> {
  const supabase = adminClient();
  const key = `${profileId}:${nodeId}`;

  if (!supabase) {
    const existing = memoryForageNodes.get(key);
    if (existing) return { ...existing };
    const fresh: StoredForageNode = { profileId, nodeId, version: 1, ...freshForageNodeState() };
    memoryForageNodes.set(key, { ...fresh });
    return { ...fresh };
  }

  const { data, error } = await supabase
    .from("homestead_forage_nodes")
    .select(FORAGE_NODE_COLUMNS)
    .eq("profile_id", profileId)
    .eq("node_id", nodeId)
    .maybeSingle();
  if (error) throw new Error(`Could not load that bush: ${error.message}`);
  if (data) return forageNodeFromRow(data as ForageNodeDbRow);

  const seed = freshForageNodeState();
  const { data: inserted, error: insertError } = await supabase
    .from("homestead_forage_nodes")
    .insert({
      profile_id: profileId,
      node_id: nodeId,
      picks: seed.picks,
      picked_at: seed.pickedAt,
      version: 1,
    })
    .select(FORAGE_NODE_COLUMNS)
    .maybeSingle();
  if (insertError) {
    // Another request created the row first: read it back.
    const { data: raced, error: racedError } = await supabase
      .from("homestead_forage_nodes")
      .select(FORAGE_NODE_COLUMNS)
      .eq("profile_id", profileId)
      .eq("node_id", nodeId)
      .maybeSingle();
    if (racedError || !raced) throw new Error(`Could not find that bush: ${insertError.message}`);
    return forageNodeFromRow(raced as ForageNodeDbRow);
  }
  return forageNodeFromRow(inserted as ForageNodeDbRow);
}

/** Compare-and-swap on the version, so a double tap is not paid twice off one bush. */
export async function writeStackAcresForagePick(
  current: StoredForageNode,
  next: ForageNodeState,
): Promise<StoredForageNode | null> {
  const supabase = adminClient();
  const version = current.version + 1;

  if (!supabase) {
    const key = `${current.profileId}:${current.nodeId}`;
    const stored = memoryForageNodes.get(key);
    if (!stored || stored.version !== current.version) return null;
    const updated: StoredForageNode = { ...stored, ...next, version };
    memoryForageNodes.set(key, { ...updated });
    return { ...updated };
  }

  const { data, error } = await supabase
    .from("homestead_forage_nodes")
    .update({ picks: next.picks, picked_at: next.pickedAt, version })
    .eq("profile_id", current.profileId)
    .eq("node_id", current.nodeId)
    .eq("version", current.version)
    .select(FORAGE_NODE_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not pick that bush: ${error.message}`);
  return data ? forageNodeFromRow(data as ForageNodeDbRow) : null;
}

/** Write-free: a bush with no row has never been picked. */
export function stackAcresForageNodeStatesFromBatchRows(
  rows: ForageNodeDbRow[],
): Partial<Record<ForageNodeId, ForageNodeState>> {
  const result: Partial<Record<ForageNodeId, ForageNodeState>> = {};
  for (const row of rows) {
    // Dropped here, unlike the single read above: this feeds a snapshot keyed by ids this build knows.
    if (!isForageNodeId(String(row.node_id))) continue;
    const node = forageNodeFromRow(row);
    result[node.nodeId] = { picks: node.picks, pickedAt: node.pickedAt };
  }
  return result;
}

export async function listStackAcresForageNodeStates(
  profileId: string,
): Promise<Partial<Record<ForageNodeId, ForageNodeState>>> {
  const supabase = adminClient();

  if (!supabase) {
    const result: Partial<Record<ForageNodeId, ForageNodeState>> = {};
    for (const [key, node] of memoryForageNodes) {
      if (!key.startsWith(`${profileId}:`)) continue;
      result[node.nodeId] = { picks: node.picks, pickedAt: node.pickedAt };
    }
    return result;
  }

  const { data, error } = await supabase
    .from("homestead_forage_nodes")
    .select(FORAGE_NODE_COLUMNS)
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not load your bushes: ${error.message}`);
  return stackAcresForageNodeStatesFromBatchRows((data ?? []) as ForageNodeDbRow[]);
}
