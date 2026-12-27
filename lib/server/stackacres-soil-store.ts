import "server-only";

import {
  soilTileKey,
  type SoilGroupMove,
  type SoilTile,
  type SoilTileOrigin,
} from "@/lib/stackacres/soil";
import {
  SOIL_DEFAULT_TIER,
  toSoilTier,
  type SoilTier,
} from "@/lib/stackacres/soil-tiers";
import { adminClient } from "./supabase-admin";

export type StoredSoilTile = SoilTile;

export interface SoilTileDbRow {
  tx: number | string;
  ty: number | string;
  tile_order: number | string;
  origin: string;
  tier: string | null;
  enriched: boolean;
}

const SOIL_TILE_COLUMNS = "tx, ty, tile_order, origin, tier, enriched";

function isSoilTileOrigin(value: string): value is SoilTileOrigin {
  return value === "starter" || value === "purchased";
}

export { fromRow as stackAcresSoilTileFromBatchRow };

function fromRow(row: SoilTileDbRow): StoredSoilTile {
  const origin = String(row.origin);
  return {
    tx: Number(row.tx),
    ty: Number(row.ty),
    order: Number(row.tile_order),
    origin: isSoilTileOrigin(origin) ? origin : "purchased",
    // A row from before the tier column is a plain bed.
    tier: toSoilTier(row.tier),
    enriched: readEnriched(row.enriched),
  };
}

function readEnriched(value: unknown): boolean {
  if (typeof value !== "boolean") throw new Error("A soil tile row came back without its enriched flag.");
  return value;
}

declare global {
  var __riverRoomStackAcresSoilTiles: Map<string, Map<string, StoredSoilTile>> | undefined;
}

const memorySoilTiles =
  globalThis.__riverRoomStackAcresSoilTiles ?? new Map<string, Map<string, StoredSoilTile>>();
globalThis.__riverRoomStackAcresSoilTiles = memorySoilTiles;

export function __resetStackAcresSoilTilesForTest(): void {
  memorySoilTiles.clear();
}

function memoryLayout(profileId: string): Map<string, StoredSoilTile> {
  let layout = memorySoilTiles.get(profileId);
  if (!layout) {
    layout = new Map<string, StoredSoilTile>();
    memorySoilTiles.set(profileId, layout);
  }
  return layout;
}

export async function listStackAcresSoilTiles(profileId: string): Promise<StoredSoilTile[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryLayout(profileId).values()].map((tile) => ({ ...tile }));
  }
  const { data, error } = await supabase
    .from("homestead_soil_tiles")
    .select(SOIL_TILE_COLUMNS)
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not read the placed soil: ${error.message}`);
  return ((data ?? []) as SoilTileDbRow[]).map(fromRow);
}

type PlaceSoilSlotOutcome =
  | { kind: "created"; tile: StoredSoilTile; /** The revision the database commit produced; null in memory mode, where nothing committed it. */ revision: number | null }
  | { kind: "occupied" }
  | { kind: "raced" };

/** Refuses a taken square rather than overwriting it; the caller refunds the bag. */
export async function placeStackAcresSoilTile(
  profileId: string,
  tx: number,
  ty: number,
  tier: SoilTier = SOIL_DEFAULT_TIER,
  claimed: () => Promise<readonly number[]> = async () => [],
  /** Wild ground and the time to stamp the Crop Fields milestone with; the database records it in the same transaction as the bed. */
  commit: { inMeadow: boolean; now: Date } = { inMeadow: false, now: new Date() },
): Promise<PlaceSoilSlotOutcome> {
  const supabase = adminClient();
  if (!supabase) {
    const slots = await claimed();
    // Everything from here to the set is synchronous, so two hoes at once
    // cannot both read the same highest order across an await.
    const layout = memoryLayout(profileId);
    const key = soilTileKey(tx, ty);
    if (layout.has(key)) return { kind: "occupied" };
    let maxOrder = -1;
    for (const t of layout.values()) maxOrder = Math.max(maxOrder, t.order);
    for (const slot of slots) maxOrder = Math.max(maxOrder, slot);
    const tile: StoredSoilTile = { tx, ty, order: maxOrder + 1, origin: "purchased", tier, enriched: false };
    layout.set(key, tile);
    return { kind: "created", tile: { ...tile }, revision: null };
  }

  const { data, error } = await supabase
    .rpc("place_homestead_soil_tile_committed", {
      p_profile_id: profileId,
      p_tx: tx,
      p_ty: ty,
      p_tier: tier,
      p_in_meadow: commit.inMeadow,
      p_now: commit.now.toISOString(),
    })
    .single();
  if (error) {
    // ST003: a bed already stands here.
    if (error.code === "ST003") return { kind: "occupied" };
    if (error.code === "23505") return { kind: "raced" };
    throw new Error(`Could not place that soil tile: ${error.message}`);
  }
  const placed = data as { tile: SoilTileDbRow | null; revision: number | string | null } | null;
  if (!placed?.tile) return { kind: "raced" };
  return { kind: "created", tile: fromRow(placed.tile), revision: Number(placed.revision) };
}

/** False when nothing was deleted, including for a starter tile, which is permanent. */
export async function removeStackAcresSoilTile(
  profileId: string,
  tx: number,
  ty: number,
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const layout = memoryLayout(profileId);
    const key = soilTileKey(tx, ty);
    const existing = layout.get(key);
    if (!existing || existing.origin !== "purchased") return false;
    return layout.delete(key);
  }
  const { data, error } = await supabase.rpc("remove_homestead_soil_tile", {
    p_profile_id: profileId,
    p_tx: tx,
    p_ty: ty,
  });
  if (error) throw new Error(`Could not remove that soil tile: ${error.message}`);
  return Boolean(data);
}

/** Guarded on the flag's current value, so it is true only for the call that flipped it. */
export async function setStackAcresSoilTileEnriched(
  profileId: string,
  slot: number,
  enriched: boolean,
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    for (const tile of memoryLayout(profileId).values()) {
      if (tile.order !== slot) continue;
      if (tile.enriched === enriched) return false;
      tile.enriched = enriched;
      return true;
    }
    return false;
  }
  const { data, error } = await supabase
    .from("homestead_soil_tiles")
    .update({ enriched })
    .eq("profile_id", profileId)
    .eq("tile_order", slot)
    .eq("enriched", !enriched)
    .select("tile_order");
  if (error) throw new Error(`Could not update that bed: ${error.message}`);
  return (data ?? []).length > 0;
}

type MoveSoilGroupOutcome =
  | { kind: "moved"; tiles: StoredSoilTile[] }
  /** The plan was built against a layout that has since changed. */
  | { kind: "stale" }
  /** A `to` tile is already held by a bed outside the moving group. */
  | { kind: "blocked" };

/**
 * Updates positions in place: deleting and reinserting would change `order`, and crops point at their bed by it.
 * The RPC checks the plan again against the current rows.
 */
export async function moveStackAcresSoilTiles(
  profileId: string,
  moves: readonly SoilGroupMove[],
): Promise<MoveSoilGroupOutcome> {
  if (moves.length === 0) return { kind: "moved", tiles: [] };
  const supabase = adminClient();
  if (!supabase) {
    const layout = memoryLayout(profileId);
    for (const move of moves) {
      if (!layout.has(soilTileKey(move.from.tx, move.from.ty))) return { kind: "stale" };
    }
    const movingFrom = new Set(moves.map((move) => soilTileKey(move.from.tx, move.from.ty)));
    for (const move of moves) {
      const toKey = soilTileKey(move.to.tx, move.to.ty);
      if (!movingFrom.has(toKey) && layout.has(toKey)) return { kind: "blocked" };
    }
    const relocated = moves.map((move) => ({
      ...layout.get(soilTileKey(move.from.tx, move.from.ty))!,
      tx: move.to.tx,
      ty: move.to.ty,
    }));
    for (const move of moves) layout.delete(soilTileKey(move.from.tx, move.from.ty));
    for (const tile of relocated) layout.set(soilTileKey(tile.tx, tile.ty), tile);
    return { kind: "moved", tiles: relocated.map((tile) => ({ ...tile })) };
  }

  const { data, error } = await supabase.rpc("move_homestead_soil_tile_group", {
    p_profile_id: profileId,
    p_moves: moves.map((move) => ({
      from_tx: move.from.tx,
      from_ty: move.from.ty,
      to_tx: move.to.tx,
      to_ty: move.to.ty,
    })),
  });
  if (error) {
    // ST004: blocked. ST005: stale.
    if (error.code === "ST004") return { kind: "blocked" };
    if (error.code === "ST005") return { kind: "stale" };
    throw new Error(`Could not move that bed: ${error.message}`);
  }
  return { kind: "moved", tiles: ((data ?? []) as SoilTileDbRow[]).map(fromRow) };
}
