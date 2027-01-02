/**
 * Placeable soil: the beds a player lays, and the slot each crop holds. Runtime leaf: ./world.ts and ./zones.ts
 * import values from here.
 */

import { toSoilTier, type SoilTier } from "./soil-tiers";
// Must stay type-only: ./world.ts value-imports this file, and a value import back would silently evaluate to NaN.
import type { WorldPoint } from "./world";

/** A literal because of the import cycle above; soil.test.ts holds it equal to STACKACRES_TILE. */
export const SOIL_TILE = 16;

export interface SoilTileCoord {
  tx: number;
  ty: number;
}

export type SoilTileOrigin = "starter" | "purchased";

export interface SoilTile extends SoilTileCoord {
  /** Handed out max-plus-one and never reused, so a bed keeps it for life. */
  order: number;
  origin: SoilTileOrigin;
  /** Optional on old rows, so read it through `soilTileTier`. */
  tier?: SoilTier;
  enriched?: boolean;
}

export function soilTileTier(tile: Pick<SoilTile, "tier">): SoilTier {
  return toSoilTier(tile.tier);
}

export type SoilMap = Map<string, SoilTile>;

export function soilTileKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

export function soilTileAt(x: number, y: number): SoilTileCoord {
  return { tx: Math.floor(x / SOIL_TILE), ty: Math.floor(y / SOIL_TILE) };
}

function soilTileCentre(tx: number, ty: number): WorldPoint {
  return { x: (tx + 0.5) * SOIL_TILE, y: (ty + 0.5) * SOIL_TILE };
}

export function createSoilMap(tiles: readonly SoilTile[] = []): SoilMap {
  const map: SoilMap = new Map();
  for (const tile of tiles) map.set(soilTileKey(tile.tx, tile.ty), tile);
  return map;
}

export function hasSoilTile(soil: SoilMap, tx: number, ty: number): boolean {
  return soil.has(soilTileKey(tx, ty));
}

const SOIL_NEIGHBOR_N = 1;
const SOIL_NEIGHBOR_E = 2;
const SOIL_NEIGHBOR_S = 4;
const SOIL_NEIGHBOR_W = 8;

export function soilNeighborMask(soil: SoilMap, tx: number, ty: number): number {
  let mask = 0;
  if (hasSoilTile(soil, tx, ty - 1)) mask |= SOIL_NEIGHBOR_N;
  if (hasSoilTile(soil, tx + 1, ty)) mask |= SOIL_NEIGHBOR_E;
  if (hasSoilTile(soil, tx, ty + 1)) mask |= SOIL_NEIGHBOR_S;
  if (hasSoilTile(soil, tx - 1, ty)) mask |= SOIL_NEIGHBOR_W;
  return mask;
}

/**
 * `claimed` is every slot a crop holds: without it, lifting the newest bed would hand its slot to the next one
 * while a crop may still hold it.
 */
function nextSoilOrder(soil: SoilMap, claimed: Iterable<number> = []): number {
  let max = -1;
  for (const tile of soil.values()) max = Math.max(max, tile.order);
  for (const slot of claimed) max = Math.max(max, slot);
  return max + 1;
}

type PlantSoilTileResult =
  | { kind: "created"; tile: SoilTile }
  | { kind: "occupied" };

export function plantSoilTile(
  soil: SoilMap,
  coord: SoilTileCoord,
  tier: SoilTier,
  claimed: Iterable<number> = [],
): PlantSoilTileResult {
  const key = soilTileKey(coord.tx, coord.ty);
  if (soil.has(key)) return { kind: "occupied" };
  const tile: SoilTile = {
    tx: coord.tx,
    ty: coord.ty,
    order: nextSoilOrder(soil, claimed),
    origin: "purchased",
    tier,
  };
  soil.set(key, tile);
  return { kind: "created", tile };
}

/** Lets the client keep its old array: every response carries the full list, even when no bed changed. */
export function soilTilesEqual(a: readonly SoilTile[], b: readonly SoilTile[]): boolean {
  if (a.length !== b.length) return false;
  const key = (t: SoilTile) => `${t.tx},${t.ty},${t.order},${t.origin},${soilTileTier(t)},${t.enriched === true}`;
  const as = a.map(key).sort();
  const bs = b.map(key).sort();
  return as.every((k, i) => k === bs[i]);
}

function soilSlotPoint(tile: SoilTileCoord): WorldPoint {
  return soilTileCentre(tile.tx, tile.ty);
}

/**
 * Null when the bed is gone (a lost race). Never guess another bed: removing one bed must not move crops on
 * others.
 */
export function soilSlotSpot(soil: SoilMap, slot: number): WorldPoint | null {
  const tile = soilSlotTile(soil, slot);
  return tile === null ? null : soilSlotPoint(tile);
}

/** Every bed by its slot, built once for a loop over many crops. `soilSlotTile` scans the beds on each call. */
export function soilTilesBySlot(soil: SoilMap): Map<number, SoilTile> {
  const bySlot = new Map<number, SoilTile>();
  // The first bed wins a shared slot, as the scan below does.
  for (const tile of soil.values()) if (!bySlot.has(tile.order)) bySlot.set(tile.order, tile);
  return bySlot;
}

export function soilSlotTile(soil: SoilMap, slot: number): SoilTile | null {
  for (const tile of soil.values()) {
    if (tile.order === slot) return tile;
  }
  return null;
}

export function soilSlotOnTile(soil: SoilMap, slot: number, tx: number, ty: number): boolean {
  const tile = soilSlotTile(soil, slot);
  return tile !== null && tile.tx === tx && tile.ty === ty;
}

export function soilSlotForTile(soil: SoilMap, tx: number, ty: number): number | null {
  return soil.get(soilTileKey(tx, ty))?.order ?? null;
}

export function nextFreeSoilSlot(soil: SoilMap, taken: Iterable<number>): number | null {
  const used = new Set<number>(taken);
  let best: number | null = null;
  for (const tile of soil.values()) {
    if (used.has(tile.order)) continue;
    if (best === null || tile.order < best) best = tile.order;
  }
  return best;
}
