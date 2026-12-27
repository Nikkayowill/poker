/**
 * Where the obstacles on unclaimed land stand, dealt from the same seed on every device. Every obstacle must be
 * reachable, and no obstacle may seal anything off behind it.
 */

import type { LandObstacle } from "@/lib/stackacres/land-clearing";
import { type WorldRect } from "@/lib/stackacres/world";
import { seededRandom } from "@/lib/stackacres/random";
import { tileKey } from "./movement";

interface Tile {
  readonly tx: number;
  readonly ty: number;
}

export interface LandField {
  readonly width: number;
  readonly height: number;
  readonly tile: number;
  readonly blocked: ReadonlySet<string>;
  readonly keepClear: readonly WorldRect[];
  readonly from: Tile;
  readonly eligible?: ReadonlySet<string>;
}

export interface LandObstaclePlacement {
  readonly id: string;
  readonly kind: LandObstacle["kind"];
  readonly tx: number;
  readonly ty: number;
  readonly x: number;
  readonly y: number;
}

const SPACINGS = [2, 1, 0] as const;

const EDGE_MARGIN = 1;

const STEPS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

function intersects(rect: WorldRect, x: number, y: number, tile: number): boolean {
  return x + tile > rect.x && x < rect.x + rect.width && y + tile > rect.y && y < rect.y + rect.height;
}

function reach(field: LandField, standing: ReadonlySet<string>): Set<string> {
  const open = (tx: number, ty: number) =>
    tx >= 0 &&
    ty >= 0 &&
    tx < field.width &&
    ty < field.height &&
    !field.blocked.has(tileKey(tx, ty)) &&
    !standing.has(tileKey(tx, ty));
  const seen = new Set<string>();
  if (!open(field.from.tx, field.from.ty)) return seen;
  seen.add(tileKey(field.from.tx, field.from.ty));
  const queue: Tile[] = [field.from];
  for (let head = 0; head < queue.length; head += 1) {
    const { tx, ty } = queue[head];
    for (const [dx, dy] of STEPS) {
      const nx = tx + dx;
      const ny = ty + dy;
      if (!open(nx, ny) || seen.has(tileKey(nx, ny))) continue;
      if (dx !== 0 && dy !== 0 && (!open(tx + dx, ty) || !open(tx, ty + dy))) continue;
      seen.add(tileKey(nx, ny));
      queue.push({ tx: nx, ty: ny });
    }
  }
  return seen;
}

function candidateTiles(field: LandField): Tile[] {
  const walkable = reach(field, new Set());
  const out: Tile[] = [];
  for (let ty = EDGE_MARGIN; ty < field.height - EDGE_MARGIN; ty += 1) {
    for (let tx = EDGE_MARGIN; tx < field.width - EDGE_MARGIN; tx += 1) {
      if (!walkable.has(tileKey(tx, ty))) continue;
      if (field.eligible && !field.eligible.has(tileKey(tx, ty))) continue;
      const x = tx * field.tile;
      const y = ty * field.tile;
      if (field.keepClear.some((rect) => intersects(rect, x, y, field.tile))) continue;
      out.push({ tx, ty });
    }
  }
  return out;
}

/**
 * Greedy rather than clever: walk a shuffled list of reachable tiles and take the first that is far enough from
 * everything already seated AND that shuts nothing in behind it -- a candidate is only accepted when standing
 * there costs the farmer exactly the one tile it covers.
 */
export function dealLandObstacles(
  obstacles: readonly LandObstacle[],
  field: LandField,
  seed: number,
): LandObstaclePlacement[] {
  if (obstacles.length === 0) return [];
  const tiles = candidateTiles(field);
  const last = SPACINGS[SPACINGS.length - 1];

  for (const spacing of SPACINGS) {
    const random = seededRandom(seed);
    const shuffled = [...tiles];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const taken: LandObstaclePlacement[] = [];
    const standing = new Set<string>();
    let open = reach(field, standing).size;
    for (const { tx, ty } of shuffled) {
      if (taken.length === obstacles.length) break;
      if (taken.some((p) => Math.abs(p.tx - tx) <= spacing && Math.abs(p.ty - ty) <= spacing)) continue;
      standing.add(tileKey(tx, ty));
      const left = reach(field, standing).size;
      if (left !== open - 1) {
        standing.delete(tileKey(tx, ty));
        continue;
      }
      open = left;
      const obstacle = obstacles[taken.length];
      taken.push({
        id: obstacle.id,
        kind: obstacle.kind,
        tx,
        ty,
        x: tx * field.tile + field.tile / 2,
        y: ty * field.tile + field.tile,
      });
    }
    if (taken.length === obstacles.length || spacing === last) return taken;
  }
  return [];
}

export const LAND_ART_SCALE = 1;
const LAND_ART: Readonly<Record<"boulder" | "scrub", readonly string[]>> = {
  boulder: ["land-boulder-0", "land-boulder-1", "land-boulder-2", "land-boulder-3"],
  scrub: ["land-scrub-0", "land-scrub-1", "land-scrub-2", "land-scrub-3", "land-scrub-4", "land-scrub-5"],
};
const GARDEN_WEED_ART = ["land-grass", "land-wildflowers"];
const WILD_LAND_SCRUB_ART = [...GARDEN_WEED_ART, "land-branch", ...LAND_ART.scrub];
interface LandArt {
  readonly texture: string;
  readonly flip: boolean;
}

/**
 * Picked by id so every device draws the same field; the hash is stirred so sequential ids don't get sequential
 * pictures.
 */
export function landArt(kind: "boulder" | "scrub", id: string): LandArt {
  let pool = LAND_ART[kind];
  if (kind === "scrub" && id.startsWith("garden-weed-")) pool = GARDEN_WEED_ART;
  if (kind === "scrub" && id.startsWith("cropfields-")) pool = WILD_LAND_SCRUB_ART;
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x846ca68b);
  hash ^= hash >>> 16;
  const pick = (hash >>> 0) % (pool.length * 2);
  return { texture: pool[pick % pool.length], flip: pick >= pool.length };
}
