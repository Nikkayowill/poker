import "server-only";

import {
  SPRINKLER_CAP,
  SPRINKLER_DEFS,
  SPRINKLER_KINDS,
  isSprinklerKind,
  sprinklerKey,
  type Sprinkler,
  type SprinklerKind,
} from "@/lib/stackacres/sprinklers";
import { soilToMapTile } from "@/lib/stackacres/hoeable";
import { adjustStackAcresInventory } from "./stackacres-store";
import { adminClient } from "./supabase-admin";

/**
 * The materials move in the same transaction as the sprinkler, in `place_homestead_sprinkler` and
 * `remove_homestead_sprinkler`.
 */

declare global {
  var __riverRoomStackAcresSprinklers: Map<string, Map<string, Sprinkler>> | undefined;
}

const memorySprinklers = globalThis.__riverRoomStackAcresSprinklers ?? new Map<string, Map<string, Sprinkler>>();
globalThis.__riverRoomStackAcresSprinklers = memorySprinklers;

export function __resetStackAcresSprinklersForTest(): void {
  memorySprinklers.clear();
}

type SprinklerPlacement = "placed" | "taken" | "full" | "short";

function stackAcresSprinklerFromRow(row: { tx: number | string; ty: number | string; kind: unknown }): Sprinkler | null {
  if (!isSprinklerKind(row.kind)) return null;
  return { tx: Number(row.tx), ty: Number(row.ty), kind: row.kind };
}

export async function listStackAcresSprinklers(profileId: string): Promise<Sprinkler[]> {
  const supabase = adminClient();
  if (!supabase) return [...(memorySprinklers.get(profileId)?.values() ?? [])];
  const { data, error } = await supabase.from("homestead_sprinklers").select("tx, ty, kind").eq("profile_id", profileId);
  if (error) throw new Error(`Could not read your sprinklers: ${error.message}`);
  return (data ?? []).flatMap((row) => stackAcresSprinklerFromRow(row) ?? []);
}

/** `memoryTaken` is only read in memory mode; the database checks it itself. */
export async function placeStackAcresSprinkler(
  profileId: string,
  tx: number,
  ty: number,
  kind: SprinklerKind,
  memoryTaken: boolean,
): Promise<SprinklerPlacement> {
  const def = SPRINKLER_DEFS[kind];
  const supabase = adminClient();
  if (!supabase) {
    const placed = memorySprinklers.get(profileId) ?? new Map<string, Sprinkler>();
    if (memoryTaken || placed.has(sprinklerKey(tx, ty))) return "taken";
    if (placed.size >= SPRINKLER_CAP) return "full";
    if (def.wood > 0 && (await adjustStackAcresInventory(profileId, "wood", -def.wood)) === null) return "short";
    if (def.stone > 0 && (await adjustStackAcresInventory(profileId, "stone", -def.stone)) === null) {
      if (def.wood > 0) await adjustStackAcresInventory(profileId, "wood", def.wood);
      return "short";
    }
    placed.set(sprinklerKey(tx, ty), { tx, ty, kind });
    memorySprinklers.set(profileId, placed);
    return "placed";
  }
  const map = soilToMapTile(tx, ty);
  const { data, error } = await supabase.rpc("place_homestead_sprinkler", {
    p_profile_id: profileId,
    p_tx: tx,
    p_ty: ty,
    p_map_tx: map.mx,
    p_map_ty: map.my,
    p_kind: kind,
    p_wood: def.wood,
    p_stone: def.stone,
    p_cap: SPRINKLER_CAP,
  });
  if (error) throw new Error(`Could not put the sprinkler up: ${error.message}`);
  const outcome = String(data);
  if (outcome === "placed" || outcome === "taken" || outcome === "full" || outcome === "short") return outcome;
  throw new Error(`place_homestead_sprinkler answered ${outcome}`);
}

export async function removeStackAcresSprinkler(profileId: string, tx: number, ty: number): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const placed = memorySprinklers.get(profileId);
    const sprinkler = placed?.get(sprinklerKey(tx, ty));
    if (!placed || !sprinkler) return false;
    placed.delete(sprinklerKey(tx, ty));
    const def = SPRINKLER_DEFS[sprinkler.kind];
    if (def.wood > 0) await adjustStackAcresInventory(profileId, "wood", def.wood);
    if (def.stone > 0) await adjustStackAcresInventory(profileId, "stone", def.stone);
    return true;
  }
  const costs = Object.fromEntries(SPRINKLER_KINDS.map((kind) => [kind, { wood: SPRINKLER_DEFS[kind].wood, stone: SPRINKLER_DEFS[kind].stone }]));
  const { data, error } = await supabase.rpc("remove_homestead_sprinkler", {
    p_profile_id: profileId,
    p_tx: tx,
    p_ty: ty,
    p_costs: costs,
  });
  if (error) throw new Error(`Could not pick the sprinkler up: ${error.message}`);
  return data === true;
}
