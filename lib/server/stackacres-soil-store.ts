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

/**
 * Persistence for placed soil tiles, in `homestead_soil_tiles`.
 *
 * ITS OWN TABLE AND RPCs, same shape as ./stackacres-sprinkler-store.ts: a small
 * per-row table, service-role only, a Supabase branch and an in-process Map
 * fallback that enforces the same rules the DB does so dev behaves like
 * prod.
 *
 * ONLY PURCHASED TILES LIVE HERE. A free starter grant USED TO exist,
 * derived fresh on every load rather than written here -- see
 * lib/stackacres/soil.ts's "starter kit" section for why it was removed
 * outright. This store's `origin` column exists only so
 * `removeStackAcresSoilTile` can refuse a row it did not create, but in
 * practice every row here reads `'purchased'`.
 */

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
    // Degrades to the plain bed rather than throwing: a row predating the
    // tier column reads null here, and that row IS a plain bed.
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

/** Test seam: drop every in-memory placed-soil layout. Mirrors
 *  `__resetStackAcresPipesForTest` in the sibling store. */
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

/** What one call to `placeStackAcresSoilTile` actually did. A bed is one
 *  tile now (lib/stackacres/soil.ts's `plantSoilTile`, the pure version of
 *  this same decision), so the only two outcomes left are a fresh bed or a
 *  coordinate already spoken for -- plus `raced` for the one failure mode
 *  that only exists once real concurrency is involved: a second request
 *  landing on the same bare coordinate a moment before this one's insert. */
export type PlaceSoilSlotOutcome =
  | { kind: "created"; tile: StoredSoilTile; /** The revision the database commit produced; null in memory mode, where nothing committed it. */ revision: number | null }
  | { kind: "occupied" }
  | { kind: "raced" };

/**
 * Plants one bed at `(tx, ty)`, tiered. A bare coordinate becomes a bed;
 * anything already standing there -- another bed, purchased or starter --
 * refuses outright rather than overwriting or growing. The caller treats
 * every refusal kind exactly like a lost race and refunds the bag it already
 * spent -- see `placeStackAcresSoilTile` in stackacres-service.ts.
 *
 * `claimed` reports every slot this profile's crops are holding. The new
 * bed's order has to clear those as well as the standing beds', or a bed
 * bought after a removal can take back the removed bed's order and adopt a
 * crop still holding it (see `nextSoilOrder` in lib/stackacres/soil.ts).
 *
 * A THUNK, not a value, because only the memory path needs it:
 * `place_homestead_soil_tile` works the same greatest-of-both out in SQL, in
 * the same statement as the insert, where it cannot go stale. A soil brush
 * drag is one request per tile, so making every one of them pay for a units
 * read that the real store throws away is not a cost worth spending.
 */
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
    // ST003 is the migration's own custom SQLSTATE for a bed already
    // standing at this coordinate.
    if (error.code === "ST003") return { kind: "occupied" };
    if (error.code === "23505") return { kind: "raced" };
    throw new Error(`Could not place that soil tile: ${error.message}`);
  }
  const placed = data as { tile: SoilTileDbRow | null; revision: number | string | null } | null;
  if (!placed?.tile) return { kind: "raced" };
  return { kind: "created", tile: fromRow(placed.tile), revision: Number(placed.revision) };
}

/** Removes one purchased tile. Returns whether a row was actually deleted --
 *  false for a missing coordinate and, deliberately, for a starter tile: a
 *  starter bed is permanent and this never removes one. */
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

/**
 * Sets or clears the enriched flag on the bed whose order is `slot`. The write
 * is guarded on the flag's current value, so it reports true only for the
 * call that actually flipped it.
 */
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

/** What one call to `moveStackAcresSoilTiles` actually did. */
export type MoveSoilGroupOutcome =
  | { kind: "moved"; tiles: StoredSoilTile[] }
  /** A `from` tile named in the plan no longer stands -- the plan was built
   *  against a layout that has since changed under it. */
  | { kind: "stale" }
  /** A `to` tile is already held by a bed outside the moving group. */
  | { kind: "blocked" };

/**
 * Relocates a contiguous group of already-placed beds by writing each
 * tile's new `tx`/`ty` -- never a delete-and-reinsert, which would hand the
 * relocated tile a fresh `order` and silently reassign every crop whose
 * `soilSlot` names a tile later in the ordering (see soil.ts's own header).
 *
 * Re-validated here against the CURRENT rows, not trusted from the caller's
 * plan: `move_homestead_soil_tile_group`'s own exists-check (ST005) and
 * collision-check (ST004) are what actually make this safe against a race,
 * the same posture `place_homestead_soil_tile`'s exists-check takes.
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
    // ST004/ST005 are the migration's own custom SQLSTATEs, mirroring ST003
    // above -- see move_homestead_soil_tile_group's own comment.
    if (error.code === "ST004") return { kind: "blocked" };
    if (error.code === "ST005") return { kind: "stale" };
    throw new Error(`Could not move that bed: ${error.message}`);
  }
  return { kind: "moved", tiles: ((data ?? []) as SoilTileDbRow[]).map(fromRow) };
}
