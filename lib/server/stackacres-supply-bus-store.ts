import "server-only";
import type { BusLine, BusStatus, StoredBus } from "@/lib/stackacres/supply-bus";
import type { MachineItemId } from "@/lib/stackacres/machine-items";
import { currentStackAcresSaveSlot } from "./stackacres-save-slot-context";
import { adjustStackAcresInventory } from "./stackacres-store";
import { adminClient } from "./supabase-admin";

/**
 * Persistence for the supply bus (lib/stackacres/supply-bus.ts): one row per player and bus.
 *
 * Twin branches like every store here: a live Supabase, or an in-memory mirror when the env vars are absent.
 * Sending a bus off and writing down what it is owed happen together, in stackacres-payout-store.ts.
 */

export interface BusRow {
  readonly cycle: number;
  readonly bus: StoredBus;
  readonly version: number;
}

declare global {
  var __riverRoomStackAcresSupplyBus: Map<string, BusRow> | undefined;
}

const memory = globalThis.__riverRoomStackAcresSupplyBus ?? new Map<string, BusRow>();
globalThis.__riverRoomStackAcresSupplyBus = memory;

/** Test-only reset. */
export function __resetStackAcresSupplyBusMemory(): void {
  memory.clear();
}

const key = (profileId: string, cycle: number) => `${profileId}:${cycle}`;

interface DbRow {
  cycle: number;
  manifest: BusLine[];
  loaded: Record<string, number>;
  status: BusStatus;
  paid: number;
  version: number;
}

const COLUMNS = "cycle, manifest, loaded, status, paid, version";

function fromDb(row: DbRow): BusRow {
  return { cycle: Number(row.cycle), version: Number(row.version), bus: { manifest: row.manifest, loaded: row.loaded ?? {}, status: row.status, paid: Number(row.paid) } };
}

/** The player's latest buses, newest first: the one being loaded, and the ones that have left. */
export async function readRecentBuses(profileId: string, limit = 4): Promise<BusRow[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memory.entries()]
      .filter(([id]) => id.startsWith(`${profileId}:`))
      .map(([, row]) => row)
      .sort((a, b) => b.cycle - a.cycle)
      .slice(0, limit);
  }
  const { data, error } = await supabase
    .from("homestead_supply_bus")
    .select(COLUMNS)
    .eq("profile_id", profileId)
    .order("cycle", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not read your supply bus: ${error.message}`);
  return ((data ?? []) as DbRow[]).map(fromDb);
}

/** Stores a bus's manifest, or hands back the one already drawn. Never overwrites. */
export async function drawBus(profileId: string, cycle: number, bus: StoredBus): Promise<BusRow> {
  const supabase = adminClient();
  if (!supabase) {
    const existing = memory.get(key(profileId, cycle));
    if (existing) return existing;
    const fresh: BusRow = { cycle, bus, version: 1 };
    memory.set(key(profileId, cycle), fresh);
    return fresh;
  }
  const { error } = await supabase
    .from("homestead_supply_bus")
    .upsert({ profile_id: profileId, cycle, manifest: bus.manifest, loaded: bus.loaded }, { onConflict: "profile_id,cycle", ignoreDuplicates: true });
  if (error) throw new Error(`Could not open your supply bus: ${error.message}`);
  const { data, error: readError } = await supabase.from("homestead_supply_bus").select(COLUMNS).eq("profile_id", profileId).eq("cycle", cycle).single();
  if (readError || !data) throw new Error("Could not open your supply bus.");
  return fromDb(data as DbRow);
}

export type BusLoad = "loaded" | "moved" | "short" | "stale";

/**
 * Takes `quantity` out of the barn and puts it on the bus, both or neither. "moved" if the bus is no longer
 * open at `expectedVersion`, "short" if the barn no longer holds that much, "stale" if the save is gone.
 */
export async function loadBus(
  profileId: string,
  cycle: number,
  item: MachineItemId,
  quantity: number,
  expectedVersion: number,
): Promise<BusLoad> {
  const supabase = adminClient();
  if (!supabase) {
    if ((await adjustStackAcresInventory(profileId, item, -quantity)) === null) return "short";
    const current = memory.get(key(profileId, cycle));
    if (!current || current.version !== expectedVersion || current.bus.status !== "open") {
      await adjustStackAcresInventory(profileId, item, quantity);
      return "moved";
    }
    const loaded = { ...current.bus.loaded, [item]: (current.bus.loaded[item] ?? 0) + quantity };
    memory.set(key(profileId, cycle), { ...current, bus: { ...current.bus, loaded }, version: current.version + 1 });
    return "loaded";
  }
  const { data, error } = await supabase.rpc("load_stackacres_supply_bus", {
    p_farm: profileId,
    p_generation: currentStackAcresSaveSlot()?.generation || null,
    p_cycle: cycle,
    p_item: item,
    p_quantity: quantity,
    p_expected_version: expectedVersion,
  });
  if (error || !data) throw new Error(`Could not load your supply bus: ${error?.message ?? "no answer"}`);
  return data as BusLoad;
}

/**
 * Memory mode only: closes a bus that is still open and at `expectedVersion`. With Supabase,
 * `record_stackacres_payout` does this in the same transaction as the receipt.
 */
export async function departBus(
  profileId: string,
  cycle: number,
  expectedVersion: number,
  status: "full" | "short",
  paid: number,
): Promise<boolean> {
  const current = memory.get(key(profileId, cycle));
  if (!current || current.version !== expectedVersion || current.bus.status !== "open") return false;
  memory.set(key(profileId, cycle), { ...current, bus: { ...current.bus, status, paid }, version: current.version + 1 });
  return true;
}
