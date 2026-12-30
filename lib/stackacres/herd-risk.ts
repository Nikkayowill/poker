/**
 * What a bad layout costs the herd. It delays an animal's return and never debits anything. The nightly roll is
 * fixed per night, so shuffling fences never buys a better one.
 */

import { hashString } from "@/lib/seeded-random";
import { FAR_FIELD_MAP_X } from "./far-field-ground";
import { herdKey, isPlaced, type HerdUnit } from "./herd";
import { isGuarded, type Square } from "./guard-dog";

export type HerdAway = "wandered" | "predator";

export const PEN_TILE_CAP = 36;

export const OPEN_RISK = 0.2;

export const CROWDED_RISK = 0.1;

const PREDATOR_SHARE = 0.4;

type HerdShelter = "open" | "pen" | "crowded" | "guarded";

const DAY_MS = 86_400_000;

function herdNight(nowMs: number): number {
  return Math.floor(nowMs / DAY_MS);
}

function unitInterval(text: string): number {
  return hashString(text) / 0x1_0000_0000;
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

/** The ground it can reach, or null past `cap` squares. */
export function penOf(tx: number, ty: number, fences: ReadonlySet<string>, cap = PEN_TILE_CAP): Set<string> | null {
  const seen = new Set<string>([herdKey(tx, ty)]);
  const queue: Array<readonly [number, number]> = [[tx, ty]];
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const [dx, dy] of STEPS) {
      const key = herdKey(x + dx, y + dy);
      if (seen.has(key) || fences.has(key)) continue;
      seen.add(key);
      if (seen.size > cap) return null;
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

export type HerdMoved = Required<Pick<HerdUnit, "movedOn" | "movedLost">>;

const dayOf = (nowMs: number) => new Date(nowMs).toISOString().slice(0, 10);

/** What to remember of moving an animal. One that was missing stays so, however often it is moved that day. */
export function herdMoved(unit: HerdUnit, missing: boolean, nowMs: number): HerdMoved {
  const movedOn = dayOf(nowMs);
  return { movedOn, movedLost: missing || (unit.movedOn === movedOn && unit.movedLost === true) };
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
  const today = dayOf(nowMs);
  for (const unit of placed) {
    // Neither a fence nor a dog can go on the Far Field, so nothing wanders off from there.
    if ((unit.mapTx as number) >= FAR_FIELD_MAP_X) continue;
    // Nothing wanders off on the day it arrives: the player has not had a night to fence it in.
    if (unit.startedAt !== undefined && herdNight(Date.parse(unit.startedAt)) === night) continue;
    // Nor on the day it is moved, unless it had gone already.
    if (unit.movedOn === today && !unit.movedLost) continue;
    const risk = herdRisk(herdShelter(unit, fences, placed, dogs));
    if (risk === 0) continue;
    const roll = herdNightRoll(unit.id, night);
    if (roll.loss < risk) away.set(unit.id, roll.kind);
  }
  return away;
}

const AWAY_WHY: Record<HerdAway, string> = {
  wandered: "wandered off in the night",
  predator: "got spooked in the night and ran",
};

/** The roll lasts a real day, not a farm one, so the wait is told in real hours. */
export function herdAwayLine(name: string, kind: HerdAway, nowMs: number): string {
  const hours = Math.ceil(((herdNight(nowMs) + 1) * DAY_MS - nowMs) / 3_600_000);
  return `${name} ${AWAY_WHY[kind]}. Fence in its spot, marked with a question mark on the farm, or if its pen is crowded give it two squares an animal, and it comes straight home. Otherwise it's back within ${hours === 1 ? "the hour" : `${hours} hours`}.`;
}
