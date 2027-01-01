/**
 * Where the obstacles on unclaimed land stand, dealt from the same seed on every device. Every obstacle must be
 * reachable, and no obstacle may seal anything off behind it.
 */

import type { LandObstacle } from "@/lib/stackacres/land-clearing";
import { type WorldRect } from "@/lib/stackacres/world";
import { mulberry32 } from "@/lib/seeded-random";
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

export type Timber<T> = Record<"upland" | "bank" | "meadow", readonly T[]>;

export function treeForSite<T>(timber: Timber<T>, { tx, ty, id }: LandObstaclePlacement): T {
  const pool = tx >= 92 || (tx > 72 && ty > 66) || Math.hypot(tx - 52, ty - 44) < 9
    ? timber.bank
    : ty < 14 || tx < 7 || ty >= 76 ? timber.upland : timber.meadow;
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return pool[hash % pool.length];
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

/**
 * The field as flat arrays. A deal floods the whole map once per tile it tries, hundreds of times over, and doing
 * that with text keys took over a second when the farm opened.
 */
interface Ground {
  readonly width: number;
  /** 1 where the farmer can stand. One closed square all round saves every bounds check. */
  readonly open: Uint8Array;
  readonly from: number;
  readonly seen: Uint8Array;
  readonly queue: Int32Array;
}

function groundOf(field: LandField): Ground {
  const width = field.width + 2;
  const size = width * (field.height + 2);
  const open = new Uint8Array(size);
  for (let ty = 0; ty < field.height; ty += 1) {
    for (let tx = 0; tx < field.width; tx += 1) {
      if (!field.blocked.has(tileKey(tx, ty))) open[(ty + 1) * width + tx + 1] = 1;
    }
  }
  const { tx, ty } = field.from;
  const inside = tx >= 0 && ty >= 0 && tx < field.width && ty < field.height;
  return { width, open, from: inside ? (ty + 1) * width + tx + 1 : 0, seen: new Uint8Array(size), queue: new Int32Array(size) };
}

const squareAt = (ground: Ground, tx: number, ty: number) => (ty + 1) * ground.width + tx + 1;

/** Marks every square the farmer can walk to in `ground.seen`, and counts them. */
function reach({ width, open, from, seen, queue }: Ground): number {
  seen.fill(0);
  if (open[from] === 0) return 0;
  seen[from] = 1;
  queue[0] = from;
  let found = 1;
  for (let head = 0; head < found; head += 1) {
    const at = queue[head];
    for (const [dx, dy] of STEPS) {
      const next = at + dy * width + dx;
      if (open[next] === 0 || seen[next] === 1) continue;
      if (dx !== 0 && dy !== 0 && (open[at + dx] === 0 || open[at + dy * width] === 0)) continue;
      seen[next] = 1;
      queue[found] = next;
      found += 1;
    }
  }
  return found;
}

/** Clockwise from the north. */
const RING: readonly [number, number][] = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

/**
 * True when the open squares round this one form a single unbroken arc, so whoever walked through it can walk round
 * it instead and closing it cuts nothing off. False only means the whole field has to be checked.
 */
function easyToWalkRound({ width, open, from }: Ground, square: number): boolean {
  if (square === from) return false;
  let arcs = 0;
  let previous = open[square + RING[7][1] * width + RING[7][0]];
  for (const [dx, dy] of RING) {
    const here = open[square + dy * width + dx];
    if (here === 1 && previous === 0) arcs += 1;
    previous = here;
  }
  return arcs <= 1;
}

function candidateTiles(field: LandField, ground: Ground): Tile[] {
  reach(ground);
  const out: Tile[] = [];
  for (let ty = EDGE_MARGIN; ty < field.height - EDGE_MARGIN; ty += 1) {
    for (let tx = EDGE_MARGIN; tx < field.width - EDGE_MARGIN; tx += 1) {
      if (ground.seen[squareAt(ground, tx, ty)] === 0) continue;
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
  const ground = groundOf(field);
  const tiles = candidateTiles(field, ground);
  const last = SPACINGS[SPACINGS.length - 1];

  for (const spacing of SPACINGS) {
    const random = mulberry32(seed);
    const shuffled = [...tiles];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const taken: LandObstaclePlacement[] = [];
    let open = reach(ground);
    for (const { tx, ty } of shuffled) {
      if (taken.length === obstacles.length) break;
      if (taken.some((p) => Math.abs(p.tx - tx) <= spacing && Math.abs(p.ty - ty) <= spacing)) continue;
      const square = squareAt(ground, tx, ty);
      ground.open[square] = 0;
      if (!easyToWalkRound(ground, square) && reach(ground) !== open - 1) {
        ground.open[square] = 1;
        continue;
      }
      open -= 1;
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
    for (const { tx, ty } of taken) ground.open[squareAt(ground, tx, ty)] = 1;
  }
  return [];
}

export const LAND_ART_SCALE = 1;
const LAND_ART: Readonly<Record<"boulder" | "scrub", readonly string[]>> = {
  boulder: ["land-boulder-0", "land-boulder-1", "land-boulder-2", "land-boulder-3"],
  scrub: ["land-scrub-0", "land-scrub-1", "land-scrub-2", "land-scrub-3", "land-scrub-4", "land-scrub-5"],
};
const WILD_LAND_SCRUB_ART = ["land-grass", "land-wildflowers", "land-branch", "land-scrub-0", "land-scrub-3", "land-scrub-4"];
const WOODLAND_SCRUB_ART = ["yard-stump-oak", "yard-log", "yard-stump-pine", ...WILD_LAND_SCRUB_ART];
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
  // The three starting weeds sit in the same view. Give each a distinct outline.
  if (kind === "scrub" && id === "garden-weed-1") return { texture: "land-grass", flip: false };
  if (kind === "scrub" && id === "garden-weed-2") return { texture: "land-wildflowers", flip: false };
  if (kind === "scrub" && id === "garden-weed-3") return { texture: "land-grass", flip: true };
  if (kind === "scrub" && id.startsWith("cropfields-")) pool = WILD_LAND_SCRUB_ART;
  if (kind === "scrub" && id.startsWith("yard-")) pool = ["land-branch", "yard-log", "yard-wood", "land-grass", "yard-log"];
  if (kind === "scrub" && id.startsWith("yard-expansion-")) pool = WOODLAND_SCRUB_ART;
  if (kind === "boulder" && id.startsWith("yard-")) pool = ["yard-rock", "yard-stone"];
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
