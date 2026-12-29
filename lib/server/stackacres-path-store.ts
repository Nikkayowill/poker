import "server-only";
import { heldMemory } from "./stackacres-memory";

import {
  PATH_CAP,
  PATH_KIND_DEFS,
  PATH_STONE_COST,
  pathKey,
  withPathKinds,
  type PathKind,
  type PathPiece,
} from "@/lib/stackacres/cobblestone";
import { mapToSoilTile } from "@/lib/stackacres/hoeable";
import { adjustStackAcresInventory } from "./stackacres-store";
import { adminClient } from "./supabase-admin";

/** Any Stone moves in the same transaction as the piece, in `place_homestead_path` and `remove_homestead_path`. */

const memoryPaths = heldMemory("Paths", () => new Map<string, Map<string, PathPiece>>());

export function __resetStackAcresPathsForTest(): void {
  memoryPaths.clear();
}

type PathPlacement = "placed" | "taken" | "full" | "short";

export async function listStackAcresPaths(profileId: string): Promise<PathPiece[]> {
  const supabase = adminClient();
  if (!supabase) return [...(memoryPaths.get(profileId)?.values() ?? [])];
  const { data, error } = await supabase.from("homestead_paths").select("tx, ty, kind").eq("profile_id", profileId);
  if (error) throw new Error(`Could not read your paths: ${error.message}`);
  return withPathKinds((data ?? []).map((row) => ({ tx: Number(row.tx), ty: Number(row.ty), kind: row.kind })));
}

/** `memoryTaken` is only read in memory mode; the database checks it itself. */
export async function placeStackAcresPath(
  profileId: string,
  tx: number,
  ty: number,
  kind: PathKind,
  memoryTaken: boolean,
): Promise<PathPlacement> {
  const { stone } = PATH_KIND_DEFS[kind];
  const supabase = adminClient();
  if (!supabase) {
    const placed = memoryPaths.get(profileId) ?? new Map<string, PathPiece>();
    if (memoryTaken || placed.has(pathKey(tx, ty))) return "taken";
    if (placed.size >= PATH_CAP) return "full";
    if (stone > 0 && (await adjustStackAcresInventory(profileId, "stone", -stone)) === null) return "short";
    placed.set(pathKey(tx, ty), { tx, ty, kind });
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
    p_stone: stone,
    p_cap: PATH_CAP,
    p_kind: kind,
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
    const piece = placed?.get(pathKey(tx, ty));
    if (!placed || !piece) return false;
    placed.delete(pathKey(tx, ty));
    const { stone } = PATH_KIND_DEFS[piece.kind];
    if (stone > 0) await adjustStackAcresInventory(profileId, "stone", stone);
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
