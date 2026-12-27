import "server-only";

import { PATH_CAP, PATH_STONE_COST, pathKey, type PathPiece } from "@/lib/stackacres/cobblestone";
import { mapToSoilTile } from "@/lib/stackacres/hoeable";
import { adjustStackAcresInventory } from "./stackacres-store";
import { adminClient } from "./supabase-admin";

/** The Stone moves in the same transaction as the piece, in `place_homestead_path` and `remove_homestead_path`. */

declare global {
  var __riverRoomStackAcresPaths: Map<string, Map<string, PathPiece>> | undefined;
}

const memoryPaths = globalThis.__riverRoomStackAcresPaths ?? new Map<string, Map<string, PathPiece>>();
globalThis.__riverRoomStackAcresPaths = memoryPaths;

export function __resetStackAcresPathsForTest(): void {
  memoryPaths.clear();
}

type PathPlacement = "placed" | "taken" | "full" | "short";

export async function listStackAcresPaths(profileId: string): Promise<PathPiece[]> {
  const supabase = adminClient();
  if (!supabase) return [...(memoryPaths.get(profileId)?.values() ?? [])];
  const { data, error } = await supabase.from("homestead_paths").select("tx, ty").eq("profile_id", profileId);
  if (error) throw new Error(`Could not read your paths: ${error.message}`);
  return (data ?? []).map((row) => ({ tx: Number(row.tx), ty: Number(row.ty) }));
}

/** `memoryTaken` is only read in memory mode; the database checks it itself. */
export async function placeStackAcresPath(
  profileId: string,
  tx: number,
  ty: number,
  memoryTaken: boolean,
): Promise<PathPlacement> {
  const supabase = adminClient();
  if (!supabase) {
    const placed = memoryPaths.get(profileId) ?? new Map<string, PathPiece>();
    if (memoryTaken || placed.has(pathKey(tx, ty))) return "taken";
    if (placed.size >= PATH_CAP) return "full";
    if ((await adjustStackAcresInventory(profileId, "stone", -PATH_STONE_COST)) === null) return "short";
    placed.set(pathKey(tx, ty), { tx, ty });
    memoryPaths.set(profileId, placed);
    return "placed";
  }
  const soil = mapToSoilTile(tx, ty);
  const { data, error } = await supabase.rpc("place_homestead_path", {
    p_profile_id: profileId,
    p_tx: tx,
    p_ty: ty,
    p_soil_tx: soil.tx,
    p_soil_ty: soil.ty,
    p_stone: PATH_STONE_COST,
    p_cap: PATH_CAP,
  });
  if (error) throw new Error(`Could not lay the path: ${error.message}`);
  const outcome = String(data);
  if (outcome === "placed" || outcome === "taken" || outcome === "full" || outcome === "short") return outcome;
  throw new Error(`place_homestead_path answered ${outcome}`);
}

export async function removeStackAcresPath(profileId: string, tx: number, ty: number): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const placed = memoryPaths.get(profileId);
    if (!placed || !placed.delete(pathKey(tx, ty))) return false;
    await adjustStackAcresInventory(profileId, "stone", PATH_STONE_COST);
    return true;
  }
  const { data, error } = await supabase.rpc("remove_homestead_path", {
    p_profile_id: profileId,
    p_tx: tx,
    p_ty: ty,
    p_stone: PATH_STONE_COST,
  });
  if (error) throw new Error(`Could not pick the path up: ${error.message}`);
  return data === true;
}
