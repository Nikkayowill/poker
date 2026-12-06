import "server-only";
import type { BusLine, BusStatus, StoredBus } from "@/lib/stackacres/supply-bus";
import { creditGoldByProfileLedgered } from "./profile-store";
import { adjustStackAcresInfluence } from "./stackacres-store";
import { adminClient } from "./supabase-admin";

/**
 * Persistence for the supply bus (lib/stackacres/supply-bus.ts): one row per player and bus.
 *
 * Its own module, outside stackacres-service.ts, like the Farm Board's store: the bus's Gold goes through the
 * ledgered credit below, keyed on the bus, so it cannot pay twice. Twin branches like every store here: a live
 * Supabase, or an in-memory mirror when the env vars are absent.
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

/** Writes what is loaded if the row is still at `expectedVersion` and still open. The new version, or null on a lost race. */
export async function writeLoaded(profileId: string, cycle: number, loaded: Record<string, number>, expectedVersion: number): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    const current = memory.get(key(profileId, cycle));
    if (!current || current.version !== expectedVersion || current.bus.status !== "open") return null;
    memory.set(key(profileId, cycle), { ...current, bus: { ...current.bus, loaded }, version: current.version + 1 });
    return current.version + 1;
  }
  const { data, error } = await supabase
    .from("homestead_supply_bus")
    .update({ loaded, version: expectedVersion + 1, updated_at: new Date().toISOString() })
    .eq("profile_id", profileId)
    .eq("cycle", cycle)
    .eq("version", expectedVersion)
    .eq("status", "open")
    .select("version")
    .maybeSingle();
  if (error) throw new Error(`Could not load your supply bus: ${error.message}`);
  return data ? Number((data as { version: number }).version) : null;
}

/**
 * Closes a bus that has left: open to full or short, once. The write is guarded on `status = 'open'` and answers
 * the row at most once, and only that call pays. The Gold goes through the ledgered credit on a key made from the
 * bus, so a crash between the two steps costs nothing a retry could double.
 */
export async function settleBus(
  profileId: string,
  cycle: number,
  result: { status: "full" | "short"; gold: number; influence: number },
): Promise<boolean> {
  const supabase = adminClient();
  let won: boolean;
  if (!supabase) {
    const current = memory.get(key(profileId, cycle));
    won = Boolean(current && current.bus.status === "open");
    if (won && current) memory.set(key(profileId, cycle), { ...current, bus: { ...current.bus, status: result.status, paid: result.gold }, version: current.version + 1 });
  } else {
    const { data, error } = await supabase
      .from("homestead_supply_bus")
      .update({ status: result.status, paid: result.gold, updated_at: new Date().toISOString() })
      .eq("profile_id", profileId)
      .eq("cycle", cycle)
      .eq("status", "open")
      .select("cycle")
      .maybeSingle();
    if (error) throw new Error(`Could not send off your supply bus: ${error.message}`);
    won = data !== null;
  }
  if (!won) return false;
  if (result.influence > 0) await adjustStackAcresInfluence(profileId, result.influence);
  if (result.gold > 0) await creditGoldByProfileLedgered(profileId, result.gold, `stackacres-supply-bus:${cycle}:${profileId}`, "stackacres_supply_bus");
  return true;
}
