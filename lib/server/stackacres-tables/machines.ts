import "server-only";

/**
 * Machines and the runs inside them.
 */

import { farmMemory } from "../stackacres-memory";
import { isMachineKind, type MachineKind, type StackAcresMachineRow } from "@/lib/stackacres/machines";
import { isRecipeId, type RecipeId } from "@/lib/stackacres/recipes";
import { adminClient } from "../supabase-admin";
import { randomUUID } from "crypto";

const memoryMachines = farmMemory("Machines", () => new Map<string, StoredMachine>());

export interface StoredMachine extends StackAcresMachineRow {
  profileId: string;
  createdAt: string;
}

const MACHINE_COLUMNS =
  "id, profile_id, kind, status, started_at, ready_at, recipe_id, units_processing, auto_feed_day, auto_feeds, version, created_at";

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

/**
 * Empties a finished machine and shelves what its row says it made, in one transaction
 * (`collect_homestead_machine`). Tried again under the same `key`, it changes nothing and answers the same.
 * "moved": another request got to the row first. Null when there is no such function to call: in memory, or on a
 * database that does not have it yet.
 */
export async function collectStackAcresMachineAtOnce(
  current: StoredMachine,
  now: Date,
  item: string,
  key: string,
): Promise<{ quantity: number } | "moved" | null> {
  const supabase = adminClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("collect_homestead_machine", {
    p_profile_id: current.profileId,
    p_machine_id: current.id,
    p_version: current.version,
    p_now: now.toISOString(),
    p_item: item,
    p_key: key,
  });
  if (error) {
    // PGRST202: this database does not have the function yet.
    if (error.code === "PGRST202") return null;
    throw new Error(`Could not collect that machine's run: ${error.message}`);
  }
  const answer = data as { settled?: unknown; quantity?: unknown } | null;
  if (!answer || typeof answer.settled !== "boolean") throw new Error("Could not collect that machine's run: no answer");
  return answer.settled ? { quantity: Number(answer.quantity) } : "moved";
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
