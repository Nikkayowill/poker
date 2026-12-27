/**
 * What a bad layout costs the herd. It delays an animal's return and never debits anything. The nightly roll is
 * fixed per night, so shuffling fences never buys a better one.
 */

import { herdKey, isPlaced, type HerdUnit } from "./herd";
import { isGuarded, type Square } from "./guard-dog";

export type HerdAway = "wandered" | "predator";

export const PEN_TILE_CAP = 36;

export const OPEN_RISK = 0.2;

export const CROWDED_RISK = 0.1;

export const PREDATOR_SHARE = 0.4;

export type HerdShelter = "open" | "pen" | "crowded" | "guarded";

const DAY_MS = 86_400_000;

export function herdNight(nowMs: number): number {
  return Math.floor(nowMs / DAY_MS);
}

export function herdNightStartMs(nowMs: number): number {
  return herdNight(nowMs) * DAY_MS;
}

function unitInterval(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) / 0x1_0000_0000;
}

export function herdNightRoll(unitId: string, night: number): { loss: number; kind: HerdAway } {
  const loss = unitInterval(`${unitId}:${night}:loss`);
  const kind = unitInterval(`${unitId}:${night}:kind`) < PREDATOR_SHARE ? "predator" : "wandered";
  return { loss, kind };
}

const STEPS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function penOf(tx: number, ty: number, fences: ReadonlySet<string>): Set<string> | null {
  const seen = new Set<string>([herdKey(tx, ty)]);
  const queue: Array<readonly [number, number]> = [[tx, ty]];
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const [dx, dy] of STEPS) {
      const key = herdKey(x + dx, y + dy);
      if (seen.has(key) || fences.has(key)) continue;
      seen.add(key);
      if (seen.size > PEN_TILE_CAP) return null;
      queue.push([x + dx, y + dy]);
    }
  }
  return seen;
}

export function herdShelter(
  unit: HerdUnit,
  fences: ReadonlySet<string>,
  placed: readonly HerdUnit[],
  dogs: readonly Square[] = [],
): HerdShelter {
  if (!isPlaced(unit)) return "pen";
  const pen = penOf(unit.mapTx as number, unit.mapTy as number, fences);
  if (!pen) return isGuarded(unit.mapTx as number, unit.mapTy as number, dogs) ? "guarded" : "open";
  let animals = 0;
  for (const other of placed) {
    if (isPlaced(other) && pen.has(herdKey(other.mapTx as number, other.mapTy as number))) animals += 1;
  }
  return animals >= 2 && animals * 2 > pen.size ? "crowded" : "pen";
}

export function herdRisk(shelter: HerdShelter): number {
  if (shelter === "open") return OPEN_RISK;
  if (shelter === "crowded") return CROWDED_RISK;
  return 0;
}

export function herdAway(
  units: readonly HerdUnit[],
  fences: ReadonlySet<string>,
  nowMs: number,
  dogs: readonly Square[] = [],
): Map<string, HerdAway> {
  const away = new Map<string, HerdAway>();
  const placed = units.filter(isPlaced);
  if (placed.length === 0) return away;
  const night = herdNight(nowMs);
  for (const unit of placed) {
    const risk = herdRisk(herdShelter(unit, fences, placed, dogs));
    if (risk === 0) continue;
    const roll = herdNightRoll(unit.id, night);
    if (roll.loss < risk) away.set(unit.id, roll.kind);
  }
  return away;
}

export const HERD_AWAY_MESSAGES: Record<HerdAway, string> = {
  wandered: "That one wandered off in the night. It will be back tomorrow.",
  predator: "Something spooked that one in the night. It will be back tomorrow.",
};
