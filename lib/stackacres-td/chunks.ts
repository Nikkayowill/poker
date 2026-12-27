/**
 * What a felled tree or broken rock leaves on the ground, and how it gets to the farmer. The server already paid
 * for it when the thing came down, so a chunk he walks away from still comes to him.
 */

export interface Point {
  x: number;
  y: number;
}

export type FallSide = -1 | 1;

export const FELL_MS = 720;

export function fallSide(farmerX: number, trunkX: number): FallSide {
  return farmerX > trunkX + 2 ? -1 : 1;
}

export function fallAngle(t: number, side: FallSide): number {
  const k = Math.max(0, Math.min(1, t));
  return side * (Math.PI / 2) * k * k;
}

export type ChunkKind = "wood" | "stone";

export const CHUNKS_PER_BREAK: Readonly<Record<"tree" | "scrub" | "rock", number>> = {
  tree: 3,
  scrub: 2,
  rock: 3,
};

export function chunkRests(count: number, fell: FallSide | null): Point[] {
  const rests: Point[] = [];
  for (let i = 0; i < count; i++) {
    if (fell !== null) {
      rests.push({ x: fell * (9 + i * 9), y: i % 2 === 0 ? 3 : -1 });
    } else {
      const angle = -Math.PI / 2 + ((i + 0.5) / count) * Math.PI * 2;
      rests.push({ x: Math.round(Math.cos(angle) * 11), y: Math.round(Math.sin(angle) * 5) + 3 });
    }
  }
  return rests;
}

export const HOPS: readonly { ms: number; height: number }[] = [
  { ms: 320, height: 9 },
  { ms: 200, height: 4 },
  { ms: 130, height: 1.8 },
];

export const SETTLE_MS = HOPS.reduce((sum, hop) => sum + hop.ms, 0);

export const MAGNET_DELAY_MS = SETTLE_MS + 250;

export const CHUNK_STAGGER_MS = 70;

export function chunkAt(from: Point, rest: Point, ms: number): { ground: Point; lift: number } {
  const first = HOPS[0].ms;
  const k = Math.max(0, Math.min(1, ms / first));
  const ground = { x: from.x + (rest.x - from.x) * k, y: from.y + (rest.y - from.y) * k };
  let start = 0;
  for (const hop of HOPS) {
    if (ms < start + hop.ms) {
      const t = (ms - start) / hop.ms;
      return { ground, lift: 4 * hop.height * t * (1 - t) };
    }
    start += hop.ms;
  }
  return { ground, lift: 0 };
}

export const MAGNET_REACH = 32;

export const CHUNK_WAIT_MS = 15_000;

export const MAGNET_ACCEL = 720;
export const MAGNET_TOP_SPEED = 150;

export const COLLECT_RADIUS = 4;

export function inMagnetReach(chunk: Point, farmer: Point): boolean {
  return Math.abs(chunk.x - farmer.x) <= MAGNET_REACH && Math.abs(chunk.y - farmer.y) <= MAGNET_REACH;
}

export interface Flight {
  at: Point;
  speed: number;
}

export function flyToward(flight: Flight, target: Point, dtMs: number): Flight & { arrived: boolean } {
  const dt = Math.max(0, dtMs) / 1000;
  const speed = Math.min(MAGNET_TOP_SPEED, flight.speed + MAGNET_ACCEL * dt);
  const dx = target.x - flight.at.x;
  const dy = target.y - flight.at.y;
  const distance = Math.hypot(dx, dy);
  const step = speed * dt;
  if (distance <= Math.max(COLLECT_RADIUS, step)) return { at: { ...target }, speed, arrived: true };
  return { at: { x: flight.at.x + (dx / distance) * step, y: flight.at.y + (dy / distance) * step }, speed, arrived: false };
}
