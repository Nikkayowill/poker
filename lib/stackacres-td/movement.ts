/** How the farmer walks: tap-to-move, and the thumb stick at the end of this file. */

export interface Point {
  x: number;
  y: number;
}

type Blocked = Set<string>;

export interface Grid {
  width: number;
  height: number;
  tile: number;
  blocked: Blocked;
}

export function tileKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

function tileOf(p: Point, tile: number): [number, number] {
  return [Math.floor(p.x / tile), Math.floor(p.y / tile)];
}

function open(grid: Grid, tx: number, ty: number): boolean {
  return tx >= 0 && ty >= 0 && tx < grid.width && ty < grid.height && !grid.blocked.has(tileKey(tx, ty));
}

const STEPS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function lineClear(grid: Grid, a: Point, b: Point): boolean {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(1, Math.ceil(length / (grid.tile / 4)));
  for (let i = 0; i <= n; i++) {
    const [tx, ty] = tileOf({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }, grid.tile);
    if (!open(grid, tx, ty)) return false;
  }
  return true;
}

interface TileWalk {
  tiles: [number, number][];
  reachedGoal: boolean;
}

/**
 * Walks to the goal, or to the nearest tile that can be reached. Flat arrays with one closed tile all round: `blocked`
 * is asked about each tile once, because building its text key is most of the cost of a search.
 */
function searchTiles(grid: Grid, sx: number, sy: number, gx: number, gy: number): TileWalk {
  const width = grid.width + 2;
  const height = grid.height + 2;
  if (sx < -1 || sy < -1 || sx > grid.width || sy > grid.height) return { tiles: [[sx, sy]], reachedGoal: sx === gx && sy === gy };

  const standing = new Uint8Array(width * height);
  const canStand = (at: number): boolean => {
    if (standing[at] === 0) standing[at] = open(grid, (at % width) - 1, Math.floor(at / width) - 1) ? 1 : 2;
    return standing[at] === 1;
  };
  const start = (sy + 1) * width + sx + 1;
  // The tile walked in from, plus one: zero is a tile not reached yet.
  const cameFrom = new Int32Array(width * height);
  cameFrom[start] = start + 1;
  const queue = [start];
  let best = start;
  // Squared: the distances are only ever compared.
  let bestDist = (gx - sx) ** 2 + (gy - sy) ** 2;
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    const x = (at % width) - 1;
    const y = Math.floor(at / width) - 1;
    const dist = (gx - x) ** 2 + (gy - y) ** 2;
    if (dist < bestDist) {
      best = at;
      bestDist = dist;
    }
    if (x === gx && y === gy) break;
    for (const [dx, dy] of STEPS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= grid.width || ny >= grid.height) continue;
      const next = at + dy * width + dx;
      if (cameFrom[next] !== 0 || !canStand(next)) continue;
      if (dx && dy && (!canStand(at + dx) || !canStand(at + dy * width))) continue;
      cameFrom[next] = at + 1;
      queue.push(next);
    }
  }
  const tiles: [number, number][] = [];
  for (let at = best; ; at = cameFrom[at] - 1) {
    tiles.push([(at % width) - 1, Math.floor(at / width) - 1]);
    if (at === start) break;
  }
  const [endX, endY] = tiles[0];
  return { tiles: tiles.reverse(), reachedGoal: endX === gx && endY === gy };
}

export function tilePath(grid: Grid, from: [number, number], to: [number, number]): [number, number][] | null {
  if (!open(grid, to[0], to[1])) return null;
  const { tiles, reachedGoal } = searchTiles(grid, from[0], from[1], to[0], to[1]);
  return reachedGoal ? tiles.slice(1) : null;
}

export function findPath(grid: Grid, from: Point, to: Point): Point[] {
  const [sx, sy] = tileOf(from, grid.tile);
  const [gx, gy] = tileOf(to, grid.tile);
  return waypoints(grid, from, to, searchTiles(grid, sx, sy, gx, gy));
}

export function preparePaths(grid: Grid): (from: Point, to: Point) => Point[] {
  const { width, height, tile } = grid;
  const count = width * height;
  const links = new Int32Array(count * STEPS.length);
  const degree = new Uint8Array(count);
  const queue = new Int32Array(count);
  const parent = new Int32Array(count);
  const available = new Uint8Array(count);
  for (let i = 0; i < count; i++) available[i] = Number(open(grid, i % width, Math.floor(i / width)));
  for (let i = 0; i < count; i++) {
    const x = i % width;
    const y = Math.floor(i / width);
    for (const [dx, dy] of STEPS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height || !available[ny * width + nx]) continue;
      if (dx && dy && (!available[y * width + nx] || !available[ny * width + x])) continue;
      links[i * STEPS.length + degree[i]++] = ny * width + nx;
    }
  }
  return (from, to) => {
    const [sx, sy] = tileOf(from, tile);
    const [gx, gy] = tileOf(to, tile);
    if (sx < 0 || sx >= width || sy < 0 || sy >= height || !open(grid, gx, gy)) return findPath(grid, from, to);
    const start = sy * width + sx;
    const goal = gy * width + gx;
    parent.fill(-1);
    parent[start] = start;
    queue[0] = start;
    let tail = 1;
    for (let head = 0; head < tail && parent[goal] === -1; head++) {
      const at = queue[head];
      for (let k = 0; k < degree[at]; k++) {
        const next = links[at * STEPS.length + k];
        if (parent[next] !== -1) continue;
        parent[next] = at;
        queue[tail++] = next;
      }
    }
    if (parent[goal] === -1) return findPath(grid, from, to);
    const tiles: [number, number][] = [];
    for (let at = goal; ; at = parent[at]) {
      tiles.push([at % width, Math.floor(at / width)]);
      if (at === start) break;
    }
    return waypoints(grid, from, to, { tiles: tiles.reverse(), reachedGoal: true });
  };
}

function waypoints(grid: Grid, from: Point, to: Point, { tiles: walked, reachedGoal }: TileWalk): Point[] {
  const { tile } = grid;
  const centre = (tx: number, ty: number): Point => ({ x: tx * tile + tile / 2, y: ty * tile + tile / 2 });
  const tiles: Point[] = walked.map(([tx, ty]) => centre(tx, ty));
  tiles.shift();
  if (reachedGoal) {
    tiles.pop();
    tiles.push({ x: to.x, y: to.y });
  }
  if (tiles.length === 0) return reachedGoal ? [{ x: to.x, y: to.y }] : [];

  const smoothed: Point[] = [];
  let anchor = from;
  let i = 0;
  while (i < tiles.length) {
    let j = tiles.length - 1;
    while (j > i && !lineClear(grid, anchor, tiles[j])) j--;
    smoothed.push(tiles[j]);
    anchor = tiles[j];
    i = j + 1;
  }
  return smoothed;
}

export function advance(from: Point, path: Point[], distance: number): { at: Point; path: Point[] } {
  let at = from;
  let left = distance;
  const rest = path.slice();
  while (rest.length && left > 0) {
    const next = rest[0];
    const gap = Math.hypot(next.x - at.x, next.y - at.y);
    if (gap <= left) {
      at = next;
      left -= gap;
      rest.shift();
    } else {
      at = { x: at.x + ((next.x - at.x) * left) / gap, y: at.y + ((next.y - at.y) * left) / gap };
      left = 0;
    }
  }
  return { at, path: rest };
}

const EDGE_GATE_REACH = 14;

/** Whether `at` stands in a doorway. A thin gate at the map's edge also takes the last few steps up to it. */
export function inDoorway(door: { x: number; y: number; w: number; h: number }, at: Point, mapWidth: number): boolean {
  const thin = door.w <= 12 && door.h > door.w;
  const onRight = door.x + door.w / 2 > mapWidth / 2;
  const left = thin && onRight ? door.x - EDGE_GATE_REACH : door.x;
  const right = door.x + door.w + (thin && !onRight ? EDGE_GATE_REACH : 0);
  return at.x >= left && at.x < right && at.y >= door.y && at.y < door.y + door.h;
}

/** How far into the room the mat in front of an indoor door reaches. */
const MAT_DEPTH = 24;

/** The door whose mat was tapped. People tap the mat to leave, and it lies just short of the door itself. */
export function doorBehindMat<T extends { x: number; y: number; w: number; h: number }>(doors: readonly T[], tap: Point): T | undefined {
  return doors.find((door) => tap.x >= door.x && tap.x < door.x + door.w && tap.y >= door.y - MAT_DEPTH && tap.y < door.y + door.h);
}

export const FOOT = { halfWidth: 5, halfHeight: 3 };

/** How much of its reach a stick is pushed before it counts. */
export const STICK_DEAD_ZONE = 0.2;

const CORNER_ASSIST = (grid: Grid) => grid.tile + FOOT.halfWidth;
const SUBSTEP = 4;

/** A push this close to straight up, down, left or right is taken as straight, and this close to a diagonal as one. */
const STRAIGHT_ASSIST = Math.PI / 12;
const DIAGONAL_ASSIST = Math.PI / 30;
const EIGHTH = Math.PI / 4;

/**
 * Straightens a heading that is nearly along a row or a column. A thumb resting a few degrees off would slide him a
 * square sideways for every few he walks, and the square he works is the one in front of him. Between the bands
 * the heading turns smoothly, so every direction can still be reached and none jumps under a moving thumb.
 */
export function assistHeading(angle: number): number {
  const sector = Math.floor(angle / EIGHTH);
  const within = angle - sector * EIGHTH;
  // Even eighths start on a straight heading and end on a diagonal. Odd ones run the other way.
  const [first, last] = sector % 2 === 0 ? [STRAIGHT_ASSIST, DIAGONAL_ASSIST] : [DIAGONAL_ASSIST, STRAIGHT_ASSIST];
  const eased = within <= first ? 0 : within >= EIGHTH - last ? EIGHTH : ((within - first) / (EIGHTH - first - last)) * EIGHTH;
  return sector * EIGHTH + eased;
}

/** Digital, not analog: a stick that throttled speed made him glide, because the walk cycle has one cadence. */
export function stickVector(dx: number, dy: number, radius: number): Point | null {
  const reach = Math.hypot(dx, dy) / radius;
  if (reach < STICK_DEAD_ZONE) return null;
  const heading = assistHeading(Math.atan2(dy, dx));
  // Rounded so a straight push is exactly straight, with no sliver of drift left in the other axis.
  const tidy = (value: number) => Math.round(value * 1e6) / 1e6 || 0;
  return { x: tidy(Math.cos(heading)), y: tidy(Math.sin(heading)) };
}

export function footClear(grid: Grid, p: Point): boolean {
  // The four corners of the feet, with nothing built to ask: this runs for every step of every walker, every frame.
  const { tile } = grid;
  const tx0 = Math.floor((p.x - FOOT.halfWidth) / tile);
  const tx1 = Math.floor((p.x + FOOT.halfWidth) / tile);
  const ty0 = Math.floor((p.y - FOOT.halfHeight) / tile);
  const ty1 = Math.floor((p.y + FOOT.halfHeight) / tile);
  if (!open(grid, tx0, ty0)) return false;
  if (tx1 !== tx0 && !open(grid, tx1, ty0)) return false;
  if (ty1 === ty0) return true;
  return open(grid, tx0, ty1) && (tx1 === tx0 || open(grid, tx1, ty1));
}

const CLEAR_RINGS = 8;

/** Where to stand once something solid has landed on `at`: the nearest open square that still leads to `out`. */
export function steppedClear(grid: Grid, at: Point, out: Point): Point {
  const [tx, ty] = tileOf(at, grid.tile);
  if (open(grid, tx, ty)) return at;
  const spots: Point[] = [];
  for (let dy = -CLEAR_RINGS; dy <= CLEAR_RINGS; dy++) {
    for (let dx = -CLEAR_RINGS; dx <= CLEAR_RINGS; dx++) {
      if (open(grid, tx + dx, ty + dy)) spots.push({ x: (tx + dx + 0.5) * grid.tile, y: (ty + dy + 0.5) * grid.tile });
    }
  }
  const far = (p: Point) => Math.hypot(p.x - at.x, p.y - at.y);
  // On a tie, the near side: nobody can see him behind a truck.
  spots.sort((a, b) => far(a) - far(b) || b.y - a.y);
  const goal = tileOf(out, grid.tile);
  return spots.find((p) => tilePath(grid, tileOf(p, grid.tile), goal) !== null) ?? spots[0] ?? at;
}

export function wildlifeStep(grid: Grid, from: Point, random: () => number, near = from): Point {
  const start = random() * 2 * Math.PI;
  for (let i = 0; i < 24; i++) {
    const angle = start + i * 2.4;
    const length = (64 + random() * 32) / (1 + Math.floor(i / 8));
    const dx = Math.cos(angle) * length;
    const dy = Math.sin(angle) * length;
    const end = { x: from.x + dx, y: from.y + dy };
    if (Math.hypot(end.x - near.x, end.y - near.y) > 132 || !lineClear(grid, from, end)) continue;
    const steps = Math.ceil(length / 2);
    let fits = true;
    for (let j = 1; j <= steps; j++) {
      if (!footClear(grid, { x: from.x + dx * j / steps, y: from.y + dy * j / steps })) {
        fits = false;
        break;
      }
    }
    if (fits) return end;
  }
  return from;
}

function stepOnce(grid: Grid, from: Point, dir: Point, distance: number): Point {
  const stuck = !footClear(grid, from);
  const fits = (p: Point) => footClear(grid, p) || (stuck && open(grid, ...tileOf(p, grid.tile)));

  const straight = { x: from.x + dir.x * distance, y: from.y + dir.y * distance };
  if (fits(straight)) return straight;
  for (let part = distance / 2; part >= 0.25; part /= 2) {
    const shorter = { x: from.x + dir.x * part, y: from.y + dir.y * part };
    if (fits(shorter)) return shorter;
  }

  const alongX = { x: straight.x, y: from.y };
  const alongY = { x: from.x, y: straight.y };
  const [first, second] = Math.abs(dir.x) >= Math.abs(dir.y) ? [alongX, alongY] : [alongY, alongX];
  if (Math.abs(first === alongX ? dir.x : dir.y) > 0.25 && fits(first)) return first;
  if (Math.abs(second === alongX ? dir.x : dir.y) > 0.25 && fits(second)) return second;

  const horizontal = Math.abs(dir.x) > Math.abs(dir.y);
  const forward = horizontal ? { x: Math.sign(dir.x) * distance, y: 0 } : { x: 0, y: Math.sign(dir.y) * distance };
  const assist = CORNER_ASSIST(grid);
  const lean = horizontal ? dir.y : dir.x;
  // Never eased the other way: a push that slides one way one frame and is eased back the next shuffles a pixel to
  // and fro and shakes the view.
  const side = Math.sign(lean);
  const sides = Math.abs(lean) > 0.25 ? [side] : [-1, 1];
  for (let offset = 1; offset <= assist; offset++) {
    for (const way of sides) {
      const shifted = horizontal ? { x: from.x, y: from.y + way * offset } : { x: from.x + way * offset, y: from.y };
      if (!fits(shifted) || !fits({ x: shifted.x + forward.x, y: shifted.y + forward.y })) continue;
      const nudge = Math.min(distance, offset) * way;
      return horizontal ? { x: from.x, y: from.y + nudge } : { x: from.x + nudge, y: from.y };
    }
  }
  return from;
}

export function steer(grid: Grid, from: Point, dir: Point, distance: number): Point {
  const length = Math.hypot(dir.x, dir.y);
  if (length === 0 || distance <= 0) return from;
  const unit = { x: dir.x / length, y: dir.y / length };
  let at = from;
  for (let left = distance; left > 0; left -= SUBSTEP) at = stepOnce(grid, at, unit, Math.min(SUBSTEP, left));
  return at;
}

export interface Footprint {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export const FOOTPRINT_REACH = 16;

export function footprintOf(tile: number, blocks: readonly (readonly [number, number])[]): Footprint | null {
  if (blocks.length === 0) return null;
  return {
    x0: Math.min(...blocks.map(([tx]) => tx)) * tile,
    y0: Math.min(...blocks.map(([, ty]) => ty)) * tile,
    x1: (Math.max(...blocks.map(([tx]) => tx)) + 1) * tile,
    y1: (Math.max(...blocks.map(([, ty]) => ty)) + 1) * tile,
  };
}

export function distanceToFootprint(p: Point, f: Footprint): number {
  return Math.hypot(Math.max(f.x0 - p.x, 0, p.x - f.x1), Math.max(f.y0 - p.y, 0, p.y - f.y1));
}

function nearestOpen(grid: Grid, from: Point, candidates: readonly Point[]): Point {
  const open = candidates.filter((p) => footClear(grid, p));
  const pool = open.length ? open : candidates;
  const distance = (p: Point) => Math.hypot(p.x - from.x, p.y - from.y);
  return pool.reduce((best, p) => (distance(p) < distance(best) ? p : best));
}

export function approachFootprint(grid: Grid, from: Point, at: Point, f: Footprint): { anchor: Point; face: Point } {
  const gapX = FOOT.halfWidth + 1;
  const gapY = FOOT.halfHeight + 1;
  const alongY = Math.min(Math.max(at.y, f.y0 + FOOT.halfHeight), f.y1 - FOOT.halfHeight);
  const candidates: Point[] = [
    { x: at.x, y: f.y1 + gapY },
    { x: at.x, y: f.y0 - gapY },
    { x: f.x0 - gapX, y: alongY },
    { x: f.x1 + gapX, y: alongY },
  ];
  return { anchor: nearestOpen(grid, from, candidates), face: at };
}

export function approachSpot(grid: Grid, from: Point, at: Point, w: number, h: number): { anchor: Point; face: Point } {
  const dx = w / 2 + 8;
  const dy = Math.min(h / 4, 20) + 8;
  const candidates: Point[] = [
    { x: at.x, y: at.y + dy },
    { x: at.x, y: at.y - dy },
    { x: at.x - dx, y: at.y },
    { x: at.x + dx, y: at.y },
  ];
  return { anchor: nearestOpen(grid, from, candidates), face: at };
}
