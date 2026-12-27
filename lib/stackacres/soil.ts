/**
 * Placeable soil: the beds a player lays, and the slot each crop holds. Runtime leaf: ./world.ts and ./zones.ts
 * import values from here.
 */

import { toSoilTier, type SoilTier } from "./soil-tiers";
// Must stay type-only: ./world.ts value-imports this file, and a value import back would silently evaluate to NaN.
import type { WorldPoint, WorldRect } from "./world";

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

export function soilTileRect(tx: number, ty: number): WorldRect {
  return { x: tx * SOIL_TILE, y: ty * SOIL_TILE, width: SOIL_TILE, height: SOIL_TILE };
}

export function soilTileCentre(tx: number, ty: number): WorldPoint {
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

export const SOIL_NEIGHBOR_N = 1;
export const SOIL_NEIGHBOR_E = 2;
export const SOIL_NEIGHBOR_S = 4;
export const SOIL_NEIGHBOR_W = 8;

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
export function nextSoilOrder(soil: SoilMap, claimed: Iterable<number> = []): number {
  let max = -1;
  for (const tile of soil.values()) max = Math.max(max, tile.order);
  for (const slot of claimed) max = Math.max(max, slot);
  return max + 1;
}

export type PlantSoilTileResult =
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

export function orderedSoilTiles(soil: SoilMap): SoilTile[] {
  return [...soil.values()].sort(
    (a, b) => a.order - b.order || a.ty - b.ty || a.tx - b.tx,
  );
}

/** Lets the client keep its old array: every response carries the full list, even when no bed changed. */
export function soilTilesEqual(a: readonly SoilTile[], b: readonly SoilTile[]): boolean {
  if (a.length !== b.length) return false;
  const key = (t: SoilTile) => `${t.tx},${t.ty},${t.order},${t.origin},${soilTileTier(t)},${t.enriched === true}`;
  const as = a.map(key).sort();
  const bs = b.map(key).sort();
  return as.every((k, i) => k === bs[i]);
}

export function soilTileGroup(soil: SoilMap, tx: number, ty: number): SoilTileCoord[] {
  if (!hasSoilTile(soil, tx, ty)) return [];
  const startKey = soilTileKey(tx, ty);
  const seen = new Set<string>([startKey]);
  const queue: SoilTileCoord[] = [{ tx, ty }];
  const group: SoilTileCoord[] = [];
  const steps: readonly [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (queue.length > 0) {
    const current = queue.shift()!;
    group.push(current);
    for (const [dx, dy] of steps) {
      const ntx = current.tx + dx;
      const nty = current.ty + dy;
      const key = soilTileKey(ntx, nty);
      if (seen.has(key) || !hasSoilTile(soil, ntx, nty)) continue;
      seen.add(key);
      queue.push({ tx: ntx, ty: nty });
    }
  }
  return group;
}

export interface SoilGroupMove {
  from: SoilTileCoord;
  to: SoilTileCoord;
}

export type SoilGroupRelocationPlan =
  | { kind: "ok"; moves: SoilGroupMove[] }
  | { kind: "empty" }
  | { kind: "no-op" }
  | { kind: "out-of-bounds"; at: SoilTileCoord }
  | { kind: "blocked"; at: SoilTileCoord };

export function planSoilGroupRelocation(
  soil: SoilMap,
  tx: number,
  ty: number,
  toTx: number,
  toTy: number,
  inBounds: (tx: number, ty: number) => boolean,
): SoilGroupRelocationPlan {
  const group = soilTileGroup(soil, tx, ty);
  if (group.length === 0) return { kind: "empty" };
  const dx = toTx - tx;
  const dy = toTy - ty;
  if (dx === 0 && dy === 0) return { kind: "no-op" };
  const groupKeys = new Set(group.map((t) => soilTileKey(t.tx, t.ty)));
  const moves: SoilGroupMove[] = [];
  for (const tile of group) {
    const to: SoilTileCoord = { tx: tile.tx + dx, ty: tile.ty + dy };
    if (!inBounds(to.tx, to.ty)) return { kind: "out-of-bounds", at: to };
    const toKey = soilTileKey(to.tx, to.ty);
    if (!groupKeys.has(toKey) && hasSoilTile(soil, to.tx, to.ty)) {
      return { kind: "blocked", at: to };
    }
    moves.push({ from: { tx: tile.tx, ty: tile.ty }, to });
  }
  return { kind: "ok", moves };
}

/**
 * Every `from` is deleted before any `to` is written, so a group shuffling onto its own squares never collides
 * with itself.
 */
export function moveSoilTileGroup(soil: SoilMap, moves: readonly SoilGroupMove[]): boolean {
  const relocated: SoilTile[] = [];
  for (const move of moves) {
    const tile = soil.get(soilTileKey(move.from.tx, move.from.ty));
    if (!tile) return false;
    relocated.push({ ...tile, tx: move.to.tx, ty: move.to.ty });
  }
  for (const move of moves) soil.delete(soilTileKey(move.from.tx, move.from.ty));
  for (const tile of relocated) soil.set(soilTileKey(tile.tx, tile.ty), tile);
  return true;
}

export function soilSlotPoint(tile: SoilTileCoord): WorldPoint {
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
