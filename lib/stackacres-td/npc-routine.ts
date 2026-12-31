/** Where a person on the farm is at any moment of the day, worked out from the clock. */

import { hashString, mulberry32 } from "@/lib/seeded-random";
import type { InstitutionId } from "@/lib/stackacres/institutions";
import type { RevivalStages } from "@/lib/stackacres/revival";
import { gapBetween } from "./elbow-room";
import { findPath, tileKey, type Grid, type Point } from "./movement";
import { gatheringOnDay, type GatheringId } from "@/lib/stackacres/gatherings";
import { VISIT_FROM, VISIT_TO } from "@/lib/stackacres/visitors";

export type Dir = "down" | "up" | "left" | "right";

export type Chore = "idle" | "sit" | "water" | "harvest" | "chop" | "fish";

export interface Spot extends Point {
  facing: Dir;
  chore: Chore;
  ms: number;
  indoors?: boolean;
  seat?: Point;
}

export interface Station {
  area: string;
  spots: Spot[];
  /** Set for a station used on one kind of day only, such as a gathering. It shares ground only with its own kind. */
  on?: string;
}

interface RoutineStep {
  hour: number;
  station: string;
  or?: string[];
  /** Something carried in both hands on the walk there: a piece from the yard-decor sheet. */
  carry?: string;
}

/** Hours of a day given over to something else, from `from` up to `to`. The rest of the day is left as it was. */
export interface Laid {
  from: number;
  to: number;
  steps: RoutineStep[];
}

export interface Routine {
  speed: number;
  steps: RoutineStep[];
  /** A whole day of their own, by day of the week. */
  weekly?: Partial<Record<number, RoutineStep[]>>;
  /** What the town does on a day of the week, laid over whatever day they would have had. */
  outings?: Partial<Record<number, Laid & { dryOnly: boolean }>>;
  rainy?: RoutineStep[];
  revived?: readonly { institution: InstitutionId; atLeast: number; steps: RoutineStep[] }[];
  /** Where and when they join each of the town's gatherings. */
  gatherings?: Partial<Record<GatheringId, { from: number; to: number; station: string }>>;
  /** Where they stand when they walk out to see the farm. The visit is laid over whatever day they would have had. */
  visit?: string;
  /** The hours of their day that change once this chapter of their own story has been heard. */
  settled?: Laid & { chapter: number };
}

/** The day with some of its hours given over to something else. */
export function lay(day: RoutineStep[], over: Laid): RoutineStep[] {
  if (over.from <= 0 && over.to >= 24) return over.steps;
  return [...day.filter((step) => step.hour < over.from || step.hour >= over.to), ...over.steps].sort((a, b) => a.hour - b.hour);
}

/** The day with the town's gathering in it, ending where they always sleep, at their usual hour or when it is over. */
export function gatherDay(day: RoutineStep[], at: { from: number; to: number; station: string }): RoutineStep[] {
  const last = [...day].sort((a, b) => a.hour - b.hour).at(-1)!;
  const after = day.filter((step) => step.hour >= at.to && step.hour < last.hour);
  return [...day.filter((step) => step.hour < at.from), { hour: at.from, station: at.station }, ...after, { hour: Math.max(at.to, last.hour), station: last.station }].sort((a, b) => a.hour - b.hour);
}

const visitOf = (station: string): Laid => ({ from: VISIT_FROM, to: VISIT_TO, steps: [{ hour: VISIT_FROM, station }] });

/**
 * Where someone goes on a day. Their usual day comes first: the one they started with, or the one a repair gave them,
 * with the hours their own story changed laid over it. Market day, church, a gathering or a visit is then laid over
 * that, so none of them undoes what the farmer did for the town or for them.
 */
export function stepsFor(routine: Routine, day?: number, rainy = false, revival?: RevivalStages, chapters = 0, visiting = false): RoutineStep[] {
  if (day === undefined) return routine.steps;
  if (rainy && routine.rainy) return routine.rainy;
  const revived = revival ? routine.revived?.filter((variant) => revival[variant.institution] >= variant.atLeast).at(-1) : undefined;
  const base = revived?.steps ?? routine.steps;
  const usual = routine.settled && chapters >= routine.settled.chapter ? lay(base, routine.settled) : base;
  const weekday = ((Math.floor(day) % 7) + 7) % 7;
  const outing = routine.outings?.[weekday];
  // Rain puts a gathering off for everyone, whether or not they have a rainy day of their own.
  const gathering = rainy ? null : gatheringOnDay(day);
  const at = gathering && routine.gatherings?.[gathering.id];
  if (at) return gatherDay(outing ? lay(usual, outing) : (routine.weekly?.[weekday] ?? usual), at);
  if (outing) return rainy && outing.dryOnly ? usual : lay(usual, outing);
  const weekly = routine.weekly?.[weekday];
  if (weekly) return weekly;
  return visiting && !rainy && routine.visit ? lay(usual, visitOf(routine.visit)) : usual;
}

/** Every kind of day someone can have, for working out when they may be at each of their stations. */
function daysOf(routine: Routine): RoutineStep[][] {
  const bases = [routine.steps, ...(routine.revived ?? []).map((variant) => variant.steps)];
  const usuals = routine.settled ? bases.flatMap((base) => [base, lay(base, routine.settled!)]) : bases;
  const gatherings = Object.values(routine.gatherings ?? {});
  const outings = Object.values(routine.outings ?? {}).flatMap((outing) => outing ?? []);
  const market = outings.find((outing) => outing.dryOnly);
  return [
    ...usuals,
    ...(routine.rainy ? [routine.rainy] : []),
    ...Object.values(routine.weekly ?? {}).map((steps) => steps ?? []),
    ...usuals.flatMap((usual) => [
      ...outings.map((outing) => lay(usual, outing)),
      ...(routine.visit ? [lay(usual, visitOf(routine.visit))] : []),
      ...gatherings.map((at) => gatherDay(market ? lay(usual, market) : (routine.weekly?.[6] ?? usual), at)),
    ]),
  ];
}

export interface AreaExit {
  to: string;
  x: number;
  y: number;
  w: number;
  h: number;
  spawn: Point;
}

export interface AreaMap {
  grid: Grid;
  route?: (from: Point, to: Point) => Point[];
  exits: AreaExit[];
}

export type Doing = "walk" | Chore;

export interface Pose extends Point {
  area: string;
  facing: Dir;
  doing: Doing;
  speed: number;
  indoors?: boolean;
  seat?: Point;
  /** What they have in their hands on this walk. */
  carrying?: string;
}

interface Leg {
  area: string;
  points: Point[];
  length: number;
}

type LoopPart = { kind: "work"; area: string; spot: Spot; ms: number } | { kind: "walk"; leg: Leg; ms: number };

interface StepPlan {
  name: string;
  station: Station;
  speed: number;
  startMs: number;
  endMs: number;
  travel: Leg[];
  travelMs: number;
  loop: LoopPart[];
  loopMs: number;
  carry?: string;
}

export interface DayPlan {
  msPerHour: number;
  firstMs: number;
  dayMs: number;
  steps: StepPlan[];
}

function legLength(points: Point[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return length;
}

function walkLeg(map: AreaMap, area: string, from: Point, to: Point): Leg {
  const path = map.route ? map.route(from, to) : findPath(map.grid, from, to);
  const last = path[path.length - 1];
  const points = [from, ...path];
  if (!last || Math.hypot(last.x - to.x, last.y - to.y) > 0.5) points.push({ x: to.x, y: to.y });
  return { area, points, length: legLength(points) };
}

function doorPoint(map: AreaMap, exit: AreaExit): Point {
  const middle = { x: exit.x + exit.w / 2, y: exit.y + exit.h / 2 };
  const { tile, blocked, width, height } = map.grid;
  let best: Point | null = null;
  let bestDist = Infinity;
  for (let ty = Math.floor(exit.y / tile); ty <= Math.floor((exit.y + exit.h - 1) / tile); ty++) {
    for (let tx = Math.floor(exit.x / tile); tx <= Math.floor((exit.x + exit.w - 1) / tile); tx++) {
      if (tx < 0 || ty < 0 || tx >= width || ty >= height || blocked.has(`${tx},${ty}`)) continue;
      const centre = { x: Math.min(Math.max(tx * tile + tile / 2, exit.x), exit.x + exit.w), y: Math.min(Math.max(ty * tile + tile / 2, exit.y), exit.y + exit.h) };
      const dist = Math.hypot(centre.x - middle.x, centre.y - middle.y);
      if (dist < bestDist) {
        best = centre;
        bestDist = dist;
      }
    }
  }
  return best ?? middle;
}

export function areaRoute(areas: Record<string, AreaMap>, from: string, to: string): AreaExit[] | null {
  if (from === to) return [];
  const came = new Map<string, { area: string; exit: AreaExit } | null>([[from, null]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head];
    for (const exit of areas[here]?.exits ?? []) {
      if (came.has(exit.to) || !areas[exit.to]) continue;
      came.set(exit.to, { area: here, exit });
      if (exit.to === to) {
        const route: AreaExit[] = [];
        for (let at: string = to; came.get(at); at = came.get(at)!.area) route.unshift(came.get(at)!.exit);
        return route;
      }
      queue.push(exit.to);
    }
  }
  return null;
}

/** With no door route, they simply appear at the destination, which reads better than never arriving. */
function travelLegs(areas: Record<string, AreaMap>, fromArea: string, from: Point, toArea: string, to: Point): Leg[] {
  const route = areaRoute(areas, fromArea, toArea);
  if (!route) return [];
  const legs: Leg[] = [];
  let area = fromArea;
  let at = from;
  for (const exit of route) {
    legs.push(walkLeg(areas[area], area, at, doorPoint(areas[area], exit)));
    const back = areas[exit.to].exits.find((door) => door.to === area);
    area = exit.to;
    at = back ? doorPoint(areas[area], back) : exit.spawn;
  }
  legs.push(walkLeg(areas[area], area, at, to));
  return legs;
}

export function daySeed(name: string, day: number): number {
  return hashString(`${name}:${day}`);
}

function visitOrder(count: number, random: (() => number) | null): number[] {
  if (count <= 1 || !random) return Array.from({ length: count }, (_, i) => i);
  const length = count === 2 ? 6 : count * 3;
  const order = [0];
  for (let k = 1; k < length; k++) {
    const last = order[k - 1];
    const choices = Array.from({ length: count }, (_, i) => i).filter((i) => i !== last && (k < length - 1 || i !== 0));
    order.push(choices[Math.floor(random() * choices.length)]);
  }
  return order;
}

function stationLoop(areas: Record<string, AreaMap>, station: Station, speed: number, random: (() => number) | null): LoopPart[] {
  const parts: LoopPart[] = [];
  const { spots, area } = station;
  const order = visitOrder(spots.length, random);
  for (let k = 0; k < order.length; k++) {
    const spot = spots[order[k]];
    parts.push({ kind: "work", area, spot, ms: random ? spot.ms * (0.7 + random() * 0.65) : spot.ms });
    if (order.length > 1) {
      const leg = walkLeg(areas[area], area, spot, spots[order[(k + 1) % order.length]]);
      parts.push({ kind: "walk", leg, ms: (leg.length / speed) * 1000 });
    }
  }
  return parts;
}

function paceAt(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h < 8) return 0.9;
  if (h >= 19) return 0.88;
  return 1;
}

function jitteredHours(hours: number[], random: (() => number) | null): number[] {
  if (!random) return hours;
  return hours.map((hour, i) => {
    const before = i > 0 ? hour - hours[i - 1] : hour + 24 - hours[hours.length - 1];
    const after = i + 1 < hours.length ? hours[i + 1] - hour : hours[0] + 24 - hour;
    const reach = Math.min(1 / 3, before / 4, after / 4);
    return hour + (random() * 2 - 1) * reach;
  });
}

function headingFor(dx: number, dy: number, otherwise: Dir): Dir {
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return otherwise;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
}

function alongLeg(leg: Leg, distance: number, speed: number): Pose {
  let left = Math.max(0, distance);
  for (let i = 1; i < leg.points.length; i++) {
    const a = leg.points[i - 1];
    const b = leg.points[i];
    const gap = Math.hypot(b.x - a.x, b.y - a.y);
    const facing = headingFor(b.x - a.x, b.y - a.y, "down");
    if (left <= gap || i === leg.points.length - 1) {
      const t = gap === 0 ? 1 : Math.min(1, left / gap);
      return { area: leg.area, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, facing, doing: "walk", speed };
    }
    left -= gap;
  }
  const end = leg.points[leg.points.length - 1];
  return { area: leg.area, x: end.x, y: end.y, facing: "down", doing: "walk", speed };
}

function travelPose(legs: Leg[], distance: number, speed: number): Pose | null {
  let left = distance;
  for (const leg of legs) {
    if (left <= leg.length) return alongLeg(leg, left, speed);
    left -= leg.length;
  }
  return null;
}

function standingAt(area: string, spot: Spot): Pose {
  return { area, x: spot.x, y: spot.y, facing: spot.facing, doing: spot.chore, speed: 0, ...(spot.indoors ? { indoors: true } : {}), ...(spot.seat ? { seat: spot.seat } : {}) };
}

function loopPose(step: StepPlan, elapsedMs: number): Pose {
  const { loop, loopMs, station } = step;
  const first = station.spots[0];
  if (loopMs <= 0) return standingAt(station.area, first);
  let t = elapsedMs % loopMs;
  for (const part of loop) {
    if (t < part.ms) {
      if (part.kind === "work") return standingAt(part.area, part.spot);
      return alongLeg(part.leg, (t / part.ms) * part.leg.length, step.speed);
    }
    t -= part.ms;
  }
  return standingAt(station.area, first);
}

function stepPose(step: StepPlan, ms: number): Pose {
  const elapsed = ms - step.startMs;
  if (elapsed < step.travelMs) {
    const pose = travelPose(step.travel, (elapsed / 1000) * step.speed, step.speed);
    if (pose) return step.carry ? { ...pose, carrying: step.carry } : pose;
  }
  return loopPose(step, elapsed - step.travelMs);
}

export function planDay(routine: Routine, stations: Record<string, Station>, areas: Record<string, AreaMap>, msPerHour: number, seed?: number, day?: number, rainy = false, revival?: RevivalStages, chapters = 0, visiting = false): DayPlan {
  const random = seed === undefined ? null : mulberry32(seed);
  const steps = [...stepsFor(routine, day, rainy, revival, chapters, visiting)].sort((a, b) => a.hour - b.hour);
  if (steps.length === 0) throw new Error("a routine needs at least one step");
  for (const step of steps) {
    for (const name of [step.station, ...(step.or ?? [])]) {
      const station = stations[name];
      if (!station) throw new Error(`no station called ${name}`);
      if (!areas[station.area]) throw new Error(`station ${name} is in an unknown area, ${station.area}`);
      if (station.spots.length === 0) throw new Error(`station ${name} has no spots`);
    }
  }
  if (steps[steps.length - 1].or) throw new Error("a day's last step can't have alternatives: the next day starts from it");
  const hours = jitteredHours(steps.map((step) => step.hour), random);
  const keptNames = steps.map((step) => {
    const options = [step.station, ...(step.or ?? [])];
    return random && options.length > 1 ? options[Math.floor(random() * options.length)] : step.station;
  });
  const kept = keptNames.map((name) => stations[name]);
  const dayMs = 24 * msPerHour;
  const firstMs = hours[0] * msPerHour;
  const plans: StepPlan[] = [];
  const lastStation = kept[kept.length - 1];
  let from: Pose = { area: lastStation.area, ...lastStation.spots[0], doing: "idle", speed: 0 };
  for (let i = 0; i < steps.length; i++) {
    const station = kept[i];
    const startMs = hours[i] * msPerHour;
    const endMs = i + 1 < steps.length ? hours[i + 1] * msPerHour : firstMs + dayMs;
    const speed = random ? routine.speed * (0.92 + random() * 0.16) * paceAt(hours[i]) : routine.speed;
    const travel = travelLegs(areas, from.area, from, station.area, station.spots[0]);
    const travelMs = (travel.reduce((sum, leg) => sum + leg.length, 0) / speed) * 1000;
    const loop = stationLoop(areas, station, speed, random);
    const plan: StepPlan = { name: keptNames[i], station, speed, startMs, endMs, travel, travelMs, loop, loopMs: loop.reduce((sum, part) => sum + part.ms, 0), ...(steps[i].carry ? { carry: steps[i].carry } : {}) };
    plans.push(plan);
    from = stepPose(plan, endMs);
  }
  return { msPerHour, firstMs, dayMs, steps: plans };
}

function msAt(plan: DayPlan, hour: number, tail: boolean): number {
  const ms = (((hour % 24) + 24) % 24) * plan.msPerHour;
  return tail || ms < plan.firstMs ? ms + plan.dayMs : ms;
}

function stepAt(plan: DayPlan, ms: number): StepPlan {
  let step = plan.steps[0];
  for (const candidate of plan.steps) if (candidate.startMs <= ms) step = candidate;
  return step;
}

function rest(step: StepPlan): Pose {
  const first = step.station.spots[0];
  return { ...standingAt(step.station.area, first), doing: "idle" };
}

export function poseAt(plan: DayPlan, hour: number): Pose {
  const ms = msAt(plan, hour, false);
  return stepPose(stepAt(plan, ms), ms);
}

/** Before the day's first step it is still the tail of yesterday's plan. */
function planNow(planFor: (day: number) => DayPlan, gameHours: number): { ms: number; step: StepPlan } {
  const day = Math.floor(gameHours / 24);
  const hour = gameHours - day * 24;
  const today = planFor(day);
  const tail = hour * today.msPerHour < today.firstMs;
  const plan = tail ? planFor(day - 1) : today;
  const ms = msAt(plan, hour, tail);
  return { ms, step: stepAt(plan, ms) };
}

export function poseOn(planFor: (day: number) => DayPlan, gameHours: number, still = false): Pose {
  const { ms, step } = planNow(planFor, gameHours);
  return still ? rest(step) : stepPose(step, ms);
}

export function stationNameOn(planFor: (day: number) => DayPlan, gameHours: number): string {
  return planNow(planFor, gameHours).step.name;
}

export interface AreaSpecForRoutines {
  width: number;
  height: number;
  tile: number;
  blocked: [number, number][];
  props: { blocks?: [number, number][] }[];
  exits: AreaExit[];
}

export function areaMapOf(spec: AreaSpecForRoutines): AreaMap {
  const blocked = new Set<string>(spec.blocked.map(([tx, ty]) => `${tx},${ty}`));
  for (const prop of spec.props) for (const [tx, ty] of prop.blocks ?? []) blocked.add(`${tx},${ty}`);
  return { grid: { width: spec.width, height: spec.height, tile: spec.tile, blocked }, exits: spec.exits };
}

const SIDESTEP = 16;
const SIDESTEPS = 5;

/** Steps to the side of someone facing `facing` first, nearest first, then the rows in front of and behind them. */
function sidesteps(facing: Dir, chore: Chore): Point[] {
  const across = facing === "up" || facing === "down";
  const steps: { side: number; row: number }[] = [];
  for (let row = -SIDESTEPS; row <= SIDESTEPS; row++) {
    for (let side = -SIDESTEPS; side <= SIDESTEPS; side++) if (chore !== "fish" || row === 0) steps.push({ side, row });
  }
  steps.sort((a, b) => Math.abs(a.side) + 1.5 * Math.abs(a.row) - Math.abs(b.side) - 1.5 * Math.abs(b.row));
  return steps.map(({ side, row }) => (across ? { x: side * SIDESTEP, y: row * SIDESTEP } : { x: row * SIDESTEP, y: side * SIDESTEP }));
}

interface Hours {
  from: number;
  to: number;
}

/** When someone may be at each of their stations, on any kind of day. A step starts up to 20 minutes either side. */
function stationHours(routine: Routine): Map<string, Hours[]> {
  const hours = new Map<string, Hours[]>();
  const days = daysOf(routine);
  for (const day of days) {
    const steps = [...day].sort((a, b) => a.hour - b.hour);
    steps.forEach((step, i) => {
      const from = step.hour - 1 / 3;
      const to = (steps[i + 1]?.hour ?? 24) + 1 / 3;
      for (const name of [step.station, ...(step.or ?? [])]) hours.set(name, [...(hours.get(name) ?? []), { from, to }]);
      if (i === steps.length - 1) hours.get(step.station)!.push({ from: 0, to: steps[0].hour + 1 / 3 });
    });
  }
  return hours;
}

/** The tiles a few steps' walk from `from`, so nobody is moved to the far side of a wall. */
function strolls(grid: Grid, from: Point): Set<string> {
  const start: [number, number] = [Math.floor(from.x / grid.tile), Math.floor(from.y / grid.tile)];
  const seen = new Set([tileKey(...start)]);
  let edge = [start];
  for (let step = 0; step < SIDESTEPS * 2; step++) {
    const next: [number, number][] = [];
    for (const [x, y] of edge) {
      for (const [tx, ty] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as [number, number][]) {
        const key = tileKey(tx, ty);
        if (tx < 0 || ty < 0 || tx >= grid.width || ty >= grid.height || seen.has(key) || grid.blocked.has(key)) continue;
        seen.add(key);
        next.push([tx, ty]);
      }
    }
    edge = next;
  }
  return seen;
}

/**
 * Everyone's own copy of the stations. Several people use the same bench or shop front, and without this they stand
 * inside one another. Whoever comes first in `routines` keeps the spot, and the rest stand beside it.
 */
export function ownStations(
  routines: Record<string, Routine>,
  stations: Record<string, Station>,
  areas: Record<string, AreaMap>,
  /** Squares closed on one kind of day only, by what is set out for it. Nobody is stood aside onto one. */
  closedOn: (on: string) => readonly { tx: number; ty: number }[] = () => [],
): Map<string, Record<string, Station>> {
  const taken: { who: string; area: string; on?: string; x: number; y: number; hours: Hours[] }[] = [];
  const own = new Map<string, Record<string, Station>>();
  for (const [who, routine] of Object.entries(routines)) {
    const mine: Record<string, Station> = {};
    // An everyday station keeps the hours of everyday days, so adding a gathering moves nobody on any other day.
    const everyday = stationHours({ ...routine, gatherings: undefined });
    for (const [name, onAnyDay] of stationHours(routine)) {
      const station = stations[name];
      const hours = station?.on ? onAnyDay : (everyday.get(name) ?? onAnyDay);
      const base = areas[station?.area]?.grid;
      if (!station || !base) continue;
      const closed = station.on ? closedOn(station.on) : [];
      const grid = closed.length > 0 ? { ...base, blocked: new Set([...base.blocked, ...closed.map(({ tx, ty }) => tileKey(tx, ty))]) } : base;
      // Hours alone can't tell a gathering from an ordinary day: both fill the square at five. They never share a day.
      const others = taken.filter((t) => t.who !== who && t.area === station.area && t.on === station.on && t.hours.some((a) => hours.some((b) => a.from < b.to && b.from < a.to)));
      const free = (p: Point) => others.every((t) => gapBetween(t, p) >= 1);
      const spots = station.spots.map((spot) => {
        if (spot.indoors) return spot;
        let at = spot;
        if (!free(spot)) {
          const near = strolls(grid, spot);
          for (const step of sidesteps(spot.facing, spot.chore)) {
            const beside = { x: spot.x + step.x, y: spot.y + step.y };
            if (!free(beside) || !near.has(tileKey(Math.floor(beside.x / grid.tile), Math.floor(beside.y / grid.tile)))) continue;
            at = { ...spot, ...beside, ...(spot.chore === "sit" ? { chore: "idle", seat: undefined } : {}) };
            break;
          }
        }
        taken.push({ who, area: station.area, on: station.on, x: at.x, y: at.y, hours });
        return at;
      });
      mine[name] = { ...station, spots };
    }
    own.set(who, mine);
  }
  return own;
}
