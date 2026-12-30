/**
 * How the farm's animals live: what each one wants to do next, and how a herd
 * moves as a herd.
 *
 * Two layers, both pure (no Phaser, no clock of their own, the RNG is handed in):
 *
 * - LIVING. Left alone, an animal grazes, ambles, chews lying down, sleeps at
 *   night and shelters from rain. It reacts to the farmer by what is true of it:
 *   a hungry one comes to the near side of its pen and asks, one that trusts him
 *   trots over when he has not looked in on it today, a shy one keeps its
 *   distance. A temper derived from its id shades all of that, so a pen of three
 *   sheep is three sheep. A young one keeps by its mother, lies down when she does and has its mad
 *   five minutes.
 * - ROUND-UP. While the farmer is rounding them up, every animal answers pressure
 *   the way stock really does: it has a flight zone, moves away from whoever is
 *   inside it, bunches with its own kind when pushed and drifts to a stop when
 *   the pressure comes off. The bell calls the ones that trust him. A guard dog
 *   works the far side of the herd.
 *
 * NOTHING HERE IS A RULE OF THE GAME. Where an animal wanders is presentation:
 * the server knows one square per animal (./herd.ts) and nothing else. A round-up
 * ends by asking the server to settle animals on squares, and it checks each one.
 *
 * Mutates the animals it is given: this runs every frame on a phone, so it
 * allocates next to nothing per step beyond the few cues it returns.
 */

import { clearance, inTheWay, lookToward, stepRound, type Body, type BodyShape } from "./body-room";
import type { StackAcresLivestock } from "./catalogue";
import { clamp } from "./maths";

interface HerdPoint {
  x: number;
  y: number;
}

interface HerdBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/* ------------------------------------------------------------------ */
/* Temper                                                              */
/* ------------------------------------------------------------------ */

export const HERD_TEMPERS = ["bold", "shy", "greedy", "lazy", "curious"] as const;

export type HerdTemper = (typeof HERD_TEMPERS)[number];

/** One line for the Animals sheet, in what you would see it do. */
export const TEMPER_LINES: Readonly<Record<HerdTemper, string>> = {
  bold: "Bold. Leads the way and minds nobody.",
  shy: "Shy. Move slowly and give it room.",
  greedy: "Greedy. First to you when it's hungry.",
  lazy: "Lazy. Happiest lying down.",
  curious: "Curious. Comes to see what you're doing.",
};

/** An animal's temper, from its id alone: the same on every screen, nothing stored. */
export function temperOf(unitId: string): HerdTemper {
  let hash = 0x811c9dc5;
  const text = `${unitId}:temper`;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return HERD_TEMPERS[hash % HERD_TEMPERS.length];
}

/* ------------------------------------------------------------------ */
/* Kinds                                                               */
/* ------------------------------------------------------------------ */

interface HerdKindProfile {
  /** Map px a second at an amble, and flat out. */
  readonly amble: number;
  readonly run: number;
  /** How near the farmer or the dog comes before this kind moves off, in a round-up. */
  readonly flightZone: number;
  /** Room it keeps between itself and the next one. */
  readonly room: number;
  /** How hard a frightened one bunches with its own kind. Sheep most, hogs barely. */
  readonly bunching: number;
  /** The ground its body takes up, which nobody else walks through. */
  readonly shape: BodyShape;
}

const HEN: BodyShape = { side: [7, 4], end: [6, 5] };
const SMALL: BodyShape = { side: [13, 7], end: [8, 11] };
const COW: BodyShape = { side: [21, 10], end: [10, 18] };
/** The farmer, as the herd walks round him. */
const FARMER: BodyShape = { side: [8, 9], end: [8, 9] };
const DOG: BodyShape = { side: [9, 5], end: [6, 7] };

export const HERD_KINDS: Readonly<Record<StackAcresLivestock, HerdKindProfile>> = {
  hen: { amble: 16, run: 46, flightZone: 34, room: 11, bunching: 0.25, shape: HEN },
  pig: { amble: 14, run: 58, flightZone: 54, room: 17, bunching: 1, shape: SMALL },
  cattle: { amble: 11, run: 46, flightZone: 46, room: 25, bunching: 0.6, shape: COW },
  hog: { amble: 13, run: 52, flightZone: 42, room: 18, bunching: 0.3, shape: SMALL },
  steer: { amble: 11, run: 48, flightZone: 48, room: 25, bunching: 0.6, shape: COW },
};

/* ------------------------------------------------------------------ */
/* The animal                                                          */
/* ------------------------------------------------------------------ */

type HerdAct = "stand" | "graze" | "amble" | "rest" | "sleep" | "beg" | "greet" | "drive";

/** What an animal's bubble says. The scene owns the pictures. */
export type HerdCue = "hungry" | "ready" | "love" | "asleep" | "startled" | "settled";

export interface HerdAnimal {
  readonly id: string;
  readonly kind: StackAcresLivestock;
  readonly temper: HerdTemper;
  shape: BodyShape;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Which way it is looking. Never zero-length. */
  facing: HerdPoint;
  act: HerdAct;
  /** When the act it is on runs out, in the scene's own ms. */
  until: number;
  target: HerdPoint | null;
  /** The middle of the square it was set down on, or of the yard it keeps to. */
  home: HerdPoint;
  /** Where it may wander while nobody is rounding it up. */
  roam: HerdBox;
  hungry: boolean;
  ready: boolean;
  /** Looked in on today (./barn.ts). */
  tended: boolean;
  /** Days in a row it has been looked after, 0 when the streak has lapsed. */
  trust: number;
  /** Who a young one keeps by, while she is on the farm. Null once it is grown. */
  motherId: string | null;
  /** How much quicker than an amble this walk is. */
  pace: number;
  /** It started this walk inside somebody, so it may push past them to get out. */
  squeezes: boolean;
  /** Before this it does not set off after her again. */
  followAfter: number;
  /** Not before this does it look again for its own kind to lie down by. */
  gatherAfter: number;
  /** Before this it will not come over to greet him again. */
  greetAfter: number;
  /** Before this it shows no new bubble. */
  cueAfter: number;
  /** Hemmed in: it stands until then rather than shuffle against them, or look for room again. */
  waitUntil: number;
  /** How hard it is being driven, 0 to 1. The one in front of it feels that too, which is how a herd moves as one. */
  pressed: number;
}

interface NewHerdAnimal {
  id: string;
  kind: StackAcresLivestock;
  at: HerdPoint;
  roam: HerdBox;
}

export function newHerdAnimal({ id, kind, at, roam }: NewHerdAnimal): HerdAnimal {
  return {
    id,
    kind,
    temper: temperOf(id),
    shape: HERD_KINDS[kind].shape,
    x: at.x,
    y: at.y,
    vx: 0,
    vy: 0,
    facing: { x: 1, y: 0 },
    act: "stand",
    until: 0,
    target: null,
    home: { x: at.x, y: at.y },
    roam,
    hungry: false,
    ready: false,
    tended: true,
    trust: 0,
    motherId: null,
    pace: 1,
    squeezes: false,
    followAfter: 0,
    gatherAfter: 0,
    greetAfter: 0,
    cueAfter: 0,
    waitUntil: 0,
    pressed: 0,
  };
}

/** The ground an animal takes up when it stands `size` of a grown one of its kind. */
export function shapeAt(kind: StackAcresLivestock, size: number): BodyShape {
  const { side, end } = HERD_KINDS[kind].shape;
  return size >= 1 ? HERD_KINDS[kind].shape : { side: [side[0] * size, side[1] * size], end: [end[0] * size, end[1] * size] };
}

/** What the bell does to an animal: how readily it answers, 0 to 1. Trust earns it. */
export function bellPull(animal: Pick<HerdAnimal, "trust" | "temper" | "hungry">): number {
  const earned = 0.35 + Math.min(7, animal.trust) * 0.07;
  const temper = animal.temper === "greedy" ? 0.2 : animal.temper === "curious" ? 0.12 : animal.temper === "lazy" ? -0.12 : 0;
  return Math.max(0.2, Math.min(1, earned + temper + (animal.hungry ? 0.15 : 0)));
}

/* ------------------------------------------------------------------ */
/* The scene around them                                               */
/* ------------------------------------------------------------------ */

export interface HerdDog {
  readonly id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Which way it is looking, turned over a few frames. Never zero-length. */
  facing: HerdPoint;
  /** Hemmed in, it stands until then rather than bounce between two ways out. */
  waitUntil: number;
}

export function newHerdDog(id: string, at: HerdPoint): HerdDog {
  return { id, x: at.x, y: at.y, vx: 0, vy: 0, facing: { x: 0, y: 1 }, waitUntil: 0 };
}

export interface RoundUp {
  /** Where the bell was last rung from, and when it stops ringing in their ears. */
  bell: HerdPoint | null;
  bellUntil: number;
  /** The animals being moved. Everyone else keeps living. */
  readonly ids: ReadonlySet<string>;
  readonly dogs: HerdDog[];
  /** How well the dogs know the job, 0 to 1 (`dogSkill`). Absent is a dog on its first day. */
  readonly skill?: number;
}

/** Round-ups a dog works before it is as good as it gets. */
const DOG_LEARNS_OVER = 10;

export function dogSkill(roundUps: number): number {
  return Math.max(0, Math.min(1, roundUps / DOG_LEARNS_OVER));
}

export interface HerdSurroundings {
  now: number;
  /** Hour of the farm day, 0 to 24. */
  hour: number;
  raining: boolean;
  farmer: HerdPoint;
  /** Map px a second he is moving at. */
  farmerSpeed: number;
  /** The animal he is on his way to: it waits for him. */
  heldId: string | null;
  open: (x: number, y: number) => boolean;
  roundUp: RoundUp | null;
}

interface HerdCueEvent {
  id: string;
  cue: HerdCue;
}

/** He is close enough to touch it, so it stands and looks at him and a tap lands. */
const STAND_REACH = 30;
/** How far off an animal notices him coming. */
const GREET_REACH = 96;
const BEG_REACH = 130;
/** A greedy one smells you coming from this much further off, and hurries. */
const GREEDY_NOSE = 1.6;
const GREET_AGAIN_MS = 25_000;
/** Bubbles are a glance, not a siren. */
const CUE_EVERY_MS = 9_000;
/** Days of care before an animal comes over of its own accord. A curious one does it from the first. */
const GREET_TRUST = 3;
/** A young one lets its mother get this far past touching before it goes after her. */
const STRAYS = 24;
/** The longest one walk lasts, so one that cannot get there gives up. */
const AMBLE_MS = 12_000;
/** With no room to be had, how long before it looks again. */
const CROWDED_AGAIN_MS = 900;
const FOLLOW_EVERY_MS = 1_200;
/** It trots after her rather than ambles, and runs when it plays. */
const TROT = 1.9;
const FRISK = 2.8;

/** How long before one that has gone to its own kind looks round for them again. */
const GATHER_EVERY_MS = 25_000;
const GATHER_AT_NIGHT_MS = 60_000;
/** From how far off it will go and join them, in map px. */
const GATHER_REACH = 220;
/** The rings it looks for a place in round the one they gather by, in map px past touching. */
const GATHER_RINGS = [3, 15, 27] as const;

/** Evening, night or rain: a herd draws in then, and nobody strolls far. */
function drawsIn(around: HerdSurroundings): boolean {
  return around.raining || around.hour >= 19.5 || isNight(around.hour);
}

function isNight(hour: number): boolean {
  return hour >= 21 || hour < 5.5;
}

function face(a: HerdAnimal, dx: number, dy: number): void {
  const d = Math.hypot(dx, dy);
  if (d < 0.01) return;
  a.facing.x = dx / d;
  a.facing.y = dy / d;
}

function begin(a: HerdAnimal, act: HerdAct, until: number): void {
  a.act = act;
  a.until = until;
  a.pace = 1;
  a.squeezes = false;
  if (act !== "amble" && act !== "greet" && act !== "beg") a.target = null;
}

/**
 * Whether it may step from one point to the next. Both squares beside a diagonal step have to be open too, or it
 * would slip between two fence pieces that only touch at a corner, out of a pen the server counts as closed.
 */
function canStep(fromX: number, fromY: number, x: number, y: number, open: HerdSurroundings["open"]): boolean {
  return open(x, y) && open(x, fromY) && open(fromX, y);
}

/** `open`, for a step taken from wherever it is standing at the time of asking. */
function openFrom(a: { x: number; y: number }, open: HerdSurroundings["open"]): HerdSurroundings["open"] {
  return (x, y) => canStep(a.x, a.y, x, y, open);
}

export function clearWalk(from: HerdPoint, to: HerdPoint, open: HerdSurroundings["open"]): boolean {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 4);
  let px = from.x;
  let py = from.y;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    if (!canStep(px, py, x, y, open)) return false;
    px = x;
    py = y;
  }
  return true;
}

/** How far round it looks for somewhere to stand, in map px. */
const UNSTICK_REACH = 48;

/**
 * Something was put down on top of it: a fence, a building. No step from there is allowed, so it would stand in it
 * for ever. It is moved to the closest open ground, on the side nearest home.
 */
function unstick(a: HerdAnimal, open: HerdSurroundings["open"]): void {
  if (open(a.x, a.y)) return;
  for (let reach = 4; reach <= UNSTICK_REACH; reach += 4) {
    let best: HerdPoint | null = null;
    for (let turn = 0; turn < 16; turn++) {
      const x = a.x + Math.cos((turn * Math.PI) / 8) * reach;
      const y = a.y + Math.sin((turn * Math.PI) / 8) * reach;
      if (!open(x, y)) continue;
      if (!best || Math.hypot(x - a.home.x, y - a.home.y) < Math.hypot(best.x - a.home.x, best.y - a.home.y)) best = { x, y };
    }
    if (best) {
      Object.assign(a, { x: best.x, y: best.y, vx: 0, vy: 0, target: null });
      return;
    }
  }
}

function inside(box: HerdBox, x: number, y: number): boolean {
  return x >= box.x + 4 && y >= box.y + 4 && x <= box.x + box.w - 4 && y <= box.y + box.h - 4;
}

function crowdedAt(herd: readonly HerdAnimal[], self: HerdAnimal, x: number, y: number): boolean {
  const [w, d] = self.shape.side;
  for (const other of herd) {
    if (other === self) continue;
    const ox = other.target?.x ?? other.x;
    const oy = other.target?.y ?? other.y;
    // Side by side needs the full width of both. One behind another needs less: bodies are wider than they are deep.
    if (Math.abs(ox - x) < (w + other.shape.side[0]) * 0.95 && Math.abs(oy - y) < d + other.shape.side[1]) return true;
  }
  return false;
}

/** Somewhere to amble to: near where it stands, leaning toward its own kind, in its own ground, with a clear walk. */
function pickSpot(a: HerdAnimal, herd: readonly HerdAnimal[], around: HerdSurroundings, random: () => number, reach: number): HerdPoint | null {
  let mx = 0;
  let my = 0;
  let mates = 0;
  for (const other of herd) {
    if (other === a || other.kind !== a.kind) continue;
    if (Math.hypot(other.x - a.x, other.y - a.y) > 120) continue;
    mx += other.x;
    my += other.y;
    mates += 1;
  }
  for (let tries = 0; tries < 8; tries++) {
    const angle = random() * Math.PI * 2;
    const d = 12 + random() * reach;
    let x = a.x + Math.cos(angle) * d;
    let y = a.y + Math.sin(angle) * d * 0.8;
    if (mates > 0) {
      const lean = 0.18 * HERD_KINDS[a.kind].bunching;
      x += (mx / mates - x) * lean;
      y += (my / mates - y) * lean;
    }
    if (!inside(a.roam, x, y) || !around.open(x, y) || crowdedAt(herd, a, x, y)) continue;
    if (!clearWalk(a, { x, y }, around.open)) continue;
    return { x, y };
  }
  return null;
}

/** The nearest open spot of its own ground to a point: where a penned animal meets him. */
function nearSideOf(a: HerdAnimal, to: HerdPoint, open: HerdSurroundings["open"], stopShort: number): HerdPoint | null {
  const dx = to.x - a.x;
  const dy = to.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d <= stopShort + 2) return null;
  // As far along the straight line to him as its ground and the fences let it go.
  let last: HerdPoint | null = null;
  const steps = Math.ceil((d - stopShort) / 4);
  for (let i = 1; i <= steps; i++) {
    const t = ((d - stopShort) * (i / steps)) / d;
    const x = a.x + dx * t;
    const y = a.y + dy * t;
    if (!inside(a.roam, x, y) || !canStep(last?.x ?? a.x, last?.y ?? a.y, x, y, open)) break;
    last = { x, y };
  }
  return last && Math.hypot(last.x - a.x, last.y - a.y) > 5 ? last : null;
}

/**
 * Where to lie down with its own kind, or null when it is with them, or there is nobody it can walk to. They all
 * gather by the first of them in id order, who stays put, so two never set off after each other.
 */
function placeAmong(a: HerdAnimal, herd: readonly HerdAnimal[], open: HerdSurroundings["open"]): HerdPoint | null {
  let first: HerdAnimal = a;
  let clear: HerdAnimal = a;
  for (const other of herd) {
    if (other.kind !== a.kind || other.motherId !== null || other.id >= a.id) continue;
    if (Math.hypot(other.x - a.x, other.y - a.y) > GATHER_REACH) continue;
    if (other.id < first.id) first = other;
    if (other.id < clear.id && clearWalk(a, other, open)) clear = other;
  }
  // One it can walk straight to, before one behind a tree or a fence, where there may still be a place on this side.
  if (clear !== a) first = clear;
  if (first === a) return null;
  const touching = a.shape.side[0] + first.shape.side[0];
  if (Math.hypot(first.x - a.x, first.y - a.y) <= touching + GATHER_RINGS[2] + 4) return null;
  const toward = Math.atan2(a.y - first.y, a.x - first.x);
  for (const ring of GATHER_RINGS) {
    // The side it comes from first, then round either way.
    for (let turn = 0; turn < 12; turn++) {
      const angle = toward + ((turn % 2 === 0 ? 1 : -1) * Math.ceil(turn / 2) * Math.PI) / 6;
      const x = first.x + Math.cos(angle) * (touching + ring);
      const y = first.y + Math.sin(angle) * (touching + ring) * 0.8;
      if (inside(a.roam, x, y) && !crowdedAt(herd, a, x, y) && clearWalk(a, { x, y }, open)) return { x, y };
    }
  }
  // They are past the edge of its own ground: as near as that lets it come.
  const near = nearSideOf(a, first, open, touching + GATHER_RINGS[0]);
  return near && Math.hypot(near.x - a.x, near.y - a.y) > 12 && !crowdedAt(herd, a, near.x, near.y) ? near : null;
}

function lying(a: HerdAnimal): boolean {
  return a.act === "rest" || a.act === "sleep";
}

/** Where a young one goes to be beside its mother again, or null when it is there, or can get no nearer. */
function besideMother(a: HerdAnimal, mother: HerdAnimal, open: HerdSurroundings["open"]): HerdPoint | null {
  const touching = a.shape.side[0] + mother.shape.side[0];
  if (Math.hypot(mother.x - a.x, mother.y - a.y) < touching + STRAYS) return null;
  return nearSideOf(a, mother, open, touching + 4);
}

/** How much space it would have at (x, y), from whoever is closest: 1 is touching, 0 is on top of them. */
function spaceAt(a: HerdAnimal, herd: readonly HerdAnimal[], x: number, y: number): number {
  let least = Number.POSITIVE_INFINITY;
  for (const other of herd) if (other !== a) least = Math.min(least, clearance(a, other, x, y));
  return least;
}

/** Stood in somebody's space with nowhere picked to go: the spot its own ground has that gives it the most room. */
function stepClear(a: HerdAnimal, herd: readonly HerdAnimal[], open: HerdSurroundings["open"]): HerdPoint | null {
  let best: HerdPoint | null = null;
  let most = spaceAt(a, herd, a.x, a.y) + 0.1;
  for (let turn = 0; turn < 8; turn++) {
    for (let reach = 8; reach <= 40; reach += 8) {
      const x = a.x + Math.cos((turn * Math.PI) / 4) * reach;
      const y = a.y + Math.sin((turn * Math.PI) / 4) * reach;
      if (!inside(a.roam, x, y)) break;
      const room = Math.min(1, spaceAt(a, herd, x, y));
      if (room <= most || !clearWalk(a, { x, y }, open)) continue;
      best = { x, y };
      most = room;
    }
  }
  return best;
}

function cue(a: HerdAnimal, what: HerdCue, now: number, out: HerdCueEvent[]): void {
  if (now < a.cueAfter) return;
  a.cueAfter = now + CUE_EVERY_MS;
  out.push({ id: a.id, cue: what });
}

/** The way round it takes past somebody: its own, so two that meet do not mirror each other for ever. */
function sideOf(id: string): 1 | -1 {
  return id.charCodeAt(id.length - 1) % 2 === 0 ? 1 : -1;
}

/** Walks it toward its target, round whoever is in the way; true once it is there or stopped by something. One that
 *  `squeezes` goes past them when there is no way round, because he is stood there waiting for it. */
function walk(a: HerdAnimal, bodies: readonly Body[], speed: number, dt: number, open: HerdSurroundings["open"], squeezes = false): boolean {
  const target = a.target;
  if (!target) return true;
  const dx = target.x - a.x;
  const dy = target.y - a.y;
  const left = Math.hypot(dx, dy);
  const step = Math.min(left, speed * dt);
  const stop = () => {
    a.vx = 0;
    a.vy = 0;
    a.target = null;
    return true;
  };
  if (left < 0.5) return stop();
  const wx = (dx / left) * step;
  const wy = (dy / left) * step;
  const step1 = openFrom(a, open);
  const taken = stepRound(a, bodies, wx, wy, step1, sideOf(a.id)) ?? (squeezes ? stepRound(a, [], wx, wy, step1, sideOf(a.id), 1) : null);
  if (!taken) return stop();
  a.x += taken.x;
  a.y += taken.y;
  if (left <= speed * dt && taken.x === wx && taken.y === wy) return stop();
  a.vx = taken.x / dt;
  a.vy = taken.y / dt;
  lookToward(a.facing, taken.x, taken.y, dt);
  return false;
}

function live(a: HerdAnimal, herd: readonly HerdAnimal[], bodies: readonly Body[], around: HerdSurroundings, dt: number, random: () => number, out: HerdCueEvent[]): void {
  const { now, farmer } = around;
  const kind = HERD_KINDS[a.kind];
  const dx = farmer.x - a.x;
  const dy = farmer.y - a.y;
  const near = Math.hypot(dx, dy);

  // He is on his way to this one: it meets him, as near as its fence lets it, so he can always reach it.
  if (around.heldId === a.id && near >= STAND_REACH) {
    if (!a.target) a.target = nearSideOf(a, farmer, around.open, 20);
    a.act = "greet";
    a.until = now + 1500;
    if (walk(a, bodies, kind.run * 0.5, dt, around.open, true)) lookToward(a.facing, dx, dy, dt);
    return;
  }

  // He is right here: stand still and look at him, so what he reaches for is there. At night, if he is only
  // standing about, it goes to sleep beside him like any other night.
  const quietNight = isNight(around.hour) && around.heldId !== a.id && (a.act === "sleep" || around.farmerSpeed < 5);
  if (near < STAND_REACH && !quietNight) {
    a.vx = 0;
    a.vy = 0;
    lookToward(a.facing, dx, dy, dt);
    begin(a, "stand", now + 1200);
    if (a.hungry) cue(a, "hungry", now, out);
    else if (a.ready) cue(a, "ready", now, out);
    else if (!a.tended && a.trust >= GREET_TRUST) cue(a, "love", now, out);
    return;
  }

  // Hungry beats everything but sleep: over to the near side to ask, and a bubble while he is about.
  const greedy = a.temper === "greedy";
  if (a.hungry && near < BEG_REACH * (greedy ? GREEDY_NOSE : 1) && a.act !== "beg") {
    a.target = nearSideOf(a, farmer, around.open, 26);
    begin(a, "beg", now + 2600 + random() * 1600);
  } else if (
    !a.hungry && !a.tended && now >= a.greetAfter && near < GREET_REACH && !isNight(around.hour) &&
    a.act !== "greet" && a.temper !== "shy" && (a.trust >= GREET_TRUST || a.temper === "curious")
  ) {
    a.greetAfter = now + GREET_AGAIN_MS;
    a.target = nearSideOf(a, farmer, around.open, 22);
    begin(a, "greet", now + 4200);
  }

  if (a.act === "beg" || a.act === "greet") {
    const arrived = walk(a, bodies, a.act === "greet" ? kind.run * 0.62 : kind.amble * (a.temper === "greedy" ? 3 : 1.9), dt, around.open);
    if (arrived) {
      lookToward(a.facing, dx, dy, dt);
      cue(a, a.act === "beg" ? "hungry" : "love", now, out);
    }
    if (now >= a.until) begin(a, "stand", now + 500 + random() * 900);
    return;
  }

  if (a.act === "amble") {
    if (walk(a, bodies, kind.amble * a.pace * (a.temper === "lazy" ? 0.8 : 1), dt, around.open, a.squeezes) || now >= a.until) begin(a, "stand", now + 700 + random() * 2200);
    return;
  }

  a.vx = 0;
  a.vy = 0;
  // Stood in another one's space, as two set down on squares side by side are: one of them wanders off.
  // Lying down it stays put, unless there is nobody else to do the moving.
  if (now >= a.waitUntil) {
    for (const other of herd) {
      if (other === a || (lying(a) && !lying(other)) || (other.id < a.id && lying(a) === lying(other)) || other.vx !== 0 || other.vy !== 0 || clearance(a, other) > 0.75) continue;
      const spot = pickSpot(a, herd, around, random, 30) ?? stepClear(a, herd, around.open);
      if (spot) {
        a.target = spot;
        begin(a, "amble", now + AMBLE_MS);
        a.squeezes = true;
        return;
      }
      a.waitUntil = now + CROWDED_AGAIN_MS;
      break;
    }
  }
  // Its mother has moved off: up and after her, whatever it was doing.
  const mother = a.motherId === null ? undefined : herd.find((other) => other.id === a.motherId);
  if (mother && now >= a.followAfter && a.act !== "sleep") {
    a.followAfter = now + FOLLOW_EVERY_MS;
    const spot = besideMother(a, mother, around.open);
    if (spot) {
      a.target = spot;
      begin(a, "amble", now + AMBLE_MS);
      a.pace = TROT;
      return;
    }
  }
  if (now < a.until) return;

  // The light going, or rain coming on: over to its own kind before it settles.
  const drawnIn = drawsIn(around);
  if (drawnIn && a.motherId === null && now >= a.gatherAfter) {
    // Asleep too: its mate may have settled further off since. Seldom, so one that can get no nearer still rests.
    a.gatherAfter = now + (isNight(around.hour) ? GATHER_AT_NIGHT_MS : GATHER_EVERY_MS);
    const spot = placeAmong(a, herd, around.open);
    if (spot) {
      a.target = spot;
      begin(a, "amble", now + AMBLE_MS);
      a.pace = 1.4;
      return;
    }
  }

  // Done with what it was doing. Bed at night, cover in the rain, otherwise whatever suits its temper.
  if (isNight(around.hour)) {
    if (a.act !== "sleep") cue(a, "asleep", now, out);
    begin(a, "sleep", now + 9_000 + random() * 9_000);
    return;
  }
  if (a.ready && near < BEG_REACH) cue(a, "ready", now, out);
  const resting = (a.temper === "lazy" ? 0.36 : 0.16) + (around.raining ? 0.22 : 0);
  const grazing = a.temper === "greedy" ? 0.5 : 0.36;
  if (a.motherId !== null && !around.raining && random() < 0.3) {
    const spot = pickSpot(a, herd, around, random, 40);
    if (spot) {
      a.target = spot;
      begin(a, "amble", now + AMBLE_MS);
      a.pace = FRISK;
      return;
    }
  }
  const roll = mother?.act === "rest" && random() < 0.6 ? 0 : random();
  if (roll < resting) {
    begin(a, "rest", now + 6_000 + random() * 9_000);
  } else if (roll < resting + grazing) {
    begin(a, "graze", now + 2_500 + random() * 4_500);
  } else if (roll < 0.93) {
    const spot = pickSpot(a, herd, around, random, drawnIn ? 14 : a.temper === "bold" || a.temper === "curious" ? 60 : 44);
    if (spot) {
      a.target = spot;
      begin(a, "amble", now + AMBLE_MS);
    } else begin(a, "graze", now + 1_500 + random() * 2_000);
  } else {
    const turn = random() * Math.PI * 2;
    face(a, Math.cos(turn), Math.sin(turn));
    begin(a, "stand", now + 1_500 + random() * 3_000);
  }
}

/* ------------------------------------------------------------------ */
/* Rounding up                                                         */
/* ------------------------------------------------------------------ */

/** Standing still beside a herd is still pressure, only less of it. */
const STILL_PRESSURE = 0.45;
/** Farmer speed that counts as walking at them. */
const PUSH_SPEED = 60;
const FLOCK_REACH = 120;
/** How fast a velocity comes round to what the animal wants: weight, more or less. */
const TURN_RATE = 5.5;
/** Come this near the bell, it has arrived. */
const BELL_RING = 32;
/** Bodies this many times their own room apart leave each other alone. */
const ELBOW_ROOM = 1.4;
/** How long one that has walked up against somebody stands before it tries again. */
const WAITS_MS = 300;
const DOG_ZONE = 40;
const DOG_SPEED = 92;

/** How hard something at distance `d` pushes on an animal whose zone is `zone`: 0 at the edge, 1 on top of it. */
export function pressureAt(d: number, zone: number): number {
  if (d >= zone) return 0;
  const t = 1 - d / zone;
  return t * (2 - t);
}

/** It has come up behind somebody who is stood nearer the bell: there is no more getting to him. */
function waitingBehind(a: HerdAnimal, herd: readonly HerdAnimal[], bell: HerdPoint): boolean {
  const mine = Math.hypot(bell.x - a.x, bell.y - a.y);
  // Once it has stopped it takes more of a gap to bring it on again.
  const reach = a.vx === 0 && a.vy === 0 ? 1.5 : 1.12;
  for (const other of herd) {
    if (other === a || other.vx !== 0 || other.vy !== 0) continue;
    if (Math.hypot(bell.x - other.x, bell.y - other.y) >= mine) continue;
    if ((other.x - a.x) * (bell.x - a.x) + (other.y - a.y) * (bell.y - a.y) <= 0) continue;
    if (clearance(a, other) < reach) return true;
  }
  return false;
}

function drive(a: HerdAnimal, herd: readonly HerdAnimal[], bodies: readonly Body[], around: HerdSurroundings, up: RoundUp, dt: number): void {
  const kind = HERD_KINDS[a.kind];
  const zone = kind.flightZone * (a.temper === "shy" ? 1.3 : a.temper === "bold" ? 0.78 : a.temper === "lazy" ? 0.88 : 1);
  if (around.now < a.waitUntil) {
    a.act = "drive";
    a.target = null;
    return;
  }
  let wx = 0;
  let wy = 0;
  let fear = 0;

  const push = (fx: number, fy: number, reach: number, force: number) => {
    const dx = a.x - fx;
    const dy = a.y - fy;
    const d = Math.hypot(dx, dy) || 0.01;
    const p = pressureAt(d, reach) * force;
    if (p <= 0) return;
    wx += (dx / d) * p;
    wy += (dy / d) * p;
    fear = Math.max(fear, p);
  };

  const called = up.bell !== null && around.now < up.bellUntil;
  if (called && up.bell) {
    const dx = up.bell.x - a.x;
    const dy = up.bell.y - a.y;
    const d = Math.hypot(dx, dy) || 0.01;
    const pull = d < (a.vx === 0 && a.vy === 0 ? BELL_RING + 10 : BELL_RING) || waitingBehind(a, herd, up.bell) ? 0 : bellPull(a);
    wx += (dx / d) * pull;
    wy += (dy / d) * pull;
    fear = Math.max(fear, pull * 0.8);
    // Come to him, it stops and looks at him.
    if (pull === 0) {
      a.pressed = 0;
      a.vx = 0;
      a.vy = 0;
      a.act = "drive";
      a.target = null;
      lookToward(a.facing, dx, dy, dt);
      return;
    }
  } else {
    // The bell means come: while it rings, the farmer is not something to run from.
    push(around.farmer.x, around.farmer.y, zone, STILL_PRESSURE + (1 - STILL_PRESSURE) * clamp(around.farmerSpeed / PUSH_SPEED, 0, 1));
  }
  for (const dog of up.dogs) push(dog.x, dog.y, DOG_ZONE * (1 + 0.25 * (up.skill ?? 0)), 0.9);

  let cx = 0;
  let cy = 0;
  let ax = 0;
  let ay = 0;
  let mates = 0;
  let sx = 0;
  let sy = 0;
  let leaned = 0;
  for (const other of herd) {
    if (other === a) continue;
    const dx = other.x - a.x;
    const dy = other.y - a.y;
    const d = Math.hypot(dx, dy) || 0.01;
    const near = clearance(a, other) / ELBOW_ROOM;
    if (near < 1) {
      const shove = (1 - near) * (1 + 2 * other.pressed);
      sx -= (dx / d) * shove;
      sy -= (dy / d) * shove;
      leaned = Math.max(leaned, other.pressed);
    }
    if (other.kind !== a.kind || d > FLOCK_REACH || !up.ids.has(other.id)) continue;
    cx += dx;
    cy += dy;
    ax += other.vx;
    ay += other.vy;
    mates += 1;
  }
  if (mates > 0) {
    const d = Math.hypot(cx, cy) || 0.01;
    // Pushed, they close up. Left alone, they only drift together.
    const together = kind.bunching * (0.12 + 0.5 * fear);
    if (d / mates > kind.room * 1.2) {
      wx += (cx / d) * together;
      wy += (cy / d) * together;
    }
    const v = Math.hypot(ax, ay);
    if (v > 1) {
      wx += (ax / v) * 0.22 * fear * kind.bunching;
      wy += (ay / v) * 0.22 * fear * kind.bunching;
    }
  }
  wx += sx * 1.1;
  wy += sy * 1.1;

  // Fades as it passes from one to the next, so the far side of a big herd is moved less than the near side.
  a.pressed = called ? 0 : Math.max(fear, leaned * 0.85);

  const want = Math.hypot(wx, wy);
  // It takes more to set one off than to keep it going, or it would shuffle on the spot.
  const speed = want < (a.vx === 0 && a.vy === 0 ? 0.2 : 0.1) ? 0 : kind.run * clamp(0.25 + want * 0.85, 0, 1);
  const tx = want > 0 ? (wx / want) * speed : 0;
  const ty = want > 0 ? (wy / want) * speed : 0;
  const blend = Math.min(1, TURN_RATE * dt);
  a.vx += (tx - a.vx) * blend;
  a.vy += (ty - a.vy) * blend;
  if (speed === 0 && Math.hypot(a.vx, a.vy) < 5) {
    a.vx = 0;
    a.vy = 0;
  }
  if (a.vx !== 0 || a.vy !== 0) {
    const fromX = a.x;
    const fromY = a.y;
    const step = openFrom(a, around.open);
    const taken = stepRound(a, bodies, a.vx * dt, a.vy * dt, step, sideOf(a.id));
    if (taken) {
      a.x += taken.x;
      a.y += taken.y;
    } else {
      // A fence, or a corner: along it, unless that is through somebody.
      slide(a, dt, step);
      const { x, y } = a;
      a.x = fromX;
      a.y = fromY;
      if (inTheWay(a, bodies, x, y)) {
        a.vx = 0;
        a.vy = 0;
        a.waitUntil = around.now + WAITS_MS;
      } else {
        a.x = x;
        a.y = y;
      }
    }
    lookToward(a.facing, a.x - fromX, a.y - fromY, dt);
  }
  a.act = "drive";
  a.target = null;
}

/** Moves by its velocity, sliding along whatever it runs into and turning out of a corner rather than sticking in it. */
function slide(body: { x: number; y: number; vx: number; vy: number }, dt: number, open: HerdSurroundings["open"]): void {
  const x = body.x + body.vx * dt;
  const y = body.y + body.vy * dt;
  if (open(x, y)) {
    body.x = x;
    body.y = y;
    return;
  }
  if (open(x, body.y)) {
    body.x = x;
    body.vy = 0;
    return;
  }
  if (open(body.x, y)) {
    body.y = y;
    body.vx = 0;
    return;
  }
  const { vx, vy } = body;
  for (const side of [1, -1]) {
    const px = -vy * side;
    const py = vx * side;
    if (open(body.x + px * dt, body.y + py * dt)) {
      body.x += px * dt;
      body.y += py * dt;
      body.vx = px;
      body.vy = py;
      return;
    }
  }
  body.vx = 0;
  body.vy = 0;
}

/**
 * A dog at work. One that strays from the bunch is fetched back to it; with the
 * bunch together the dog holds the far side from the farmer, so the herd is
 * between the two of them and comes on toward him.
 */
function stepDog(dog: HerdDog, index: number, herd: readonly HerdAnimal[], bodies: readonly Body[], around: HerdSurroundings, up: RoundUp, dt: number): void {
  let mx = 0;
  let my = 0;
  let count = 0;
  for (const a of herd) {
    if (!up.ids.has(a.id)) continue;
    mx += a.x;
    my += a.y;
    count += 1;
  }
  if (count === 0) {
    dog.vx = 0;
    dog.vy = 0;
    return;
  }
  if (around.now < dog.waitUntil) return;
  mx /= count;
  my /= count;
  let stray: HerdAnimal | null = null;
  let furthest = 0;
  for (const a of herd) {
    if (!up.ids.has(a.id)) continue;
    const d = Math.hypot(a.x - mx, a.y - my);
    if (d > furthest) {
      furthest = d;
      stray = a;
    }
  }
  const spread = 26 + 12 * Math.sqrt(count);
  let gx: number;
  let gy: number;
  if (stray && furthest > spread) {
    const d = furthest || 1;
    gx = stray.x + ((stray.x - mx) / d) * 24;
    gy = stray.y + ((stray.y - my) / d) * 24;
  } else {
    const dx = mx - around.farmer.x;
    const dy = my - around.farmer.y;
    const d = Math.hypot(dx, dy) || 1;
    // A second dog takes the shoulder rather than standing on the first.
    const swing = index === 0 ? 0 : 0.9;
    const ux = (dx / d) * Math.cos(swing) - (dy / d) * Math.sin(swing);
    const uy = (dx / d) * Math.sin(swing) + (dy / d) * Math.cos(swing);
    gx = mx + ux * (spread + 14);
    gy = my + uy * (spread + 14);
  }
  // The far side of a herd by a fence is over it. As near as the ground goes, or it would run at the fence for ever.
  for (let i = 0; i < 12 && !around.open(gx, gy); i++) {
    gx += (mx - gx) * 0.15;
    gy += (my - gy) * 0.15;
  }
  // Out and round, never through the middle of them.
  const cut = Math.hypot(dog.x - mx, dog.y - my);
  let hx = gx - dog.x;
  let hy = gy - dog.y;
  const left = Math.hypot(hx, hy);
  if (cut < spread + 8 && left > 30) {
    const ox = (dog.x - mx) / (cut || 1);
    const oy = (dog.y - my) / (cut || 1);
    hx = hx / left + ox * 1.1;
    hy = hy / left + oy * 1.1;
  }
  const h = Math.hypot(hx, hy) || 1;
  const speed = left < 6 ? 0 : Math.min(DOG_SPEED * (1 + 0.25 * (up.skill ?? 0)), left * 3.2);
  const blend = Math.min(1, 7 * dt);
  dog.vx += ((hx / h) * speed - dog.vx) * blend;
  dog.vy += ((hy / h) * speed - dog.vy) * blend;
  if (Math.hypot(dog.vx, dog.vy) < 3) {
    dog.vx = 0;
    dog.vy = 0;
  }
  // Round them, not through them.
  const taken = stepRound({ x: dog.x, y: dog.y, facing: dog.facing, shape: DOG }, bodies, dog.vx * dt, dog.vy * dt, around.open, index % 2 === 0 ? 1 : -1);
  if (!taken) {
    dog.vx = 0;
    dog.vy = 0;
    dog.waitUntil = around.now + WAITS_MS;
    return;
  }
  dog.x += taken.x;
  dog.y += taken.y;
  lookToward(dog.facing, taken.x, taken.y, dt);
}

/* ------------------------------------------------------------------ */
/* One step                                                            */
/* ------------------------------------------------------------------ */

/** The longest slice one step takes. A tab coming back is not a stampede. */
const HERD_MAX_STEP_MS = 100;
/** A round-up is steered in slices no longer than this, so a slow phone's long frames do not overshoot and swing back. */
const DRIVE_SLICE_MS = 34;

/** Advances every animal, and the dogs at work, by `dtMs`. Returns the bubbles to show. */
export function stepHerd(herd: readonly HerdAnimal[], around: HerdSurroundings, dtMs: number, random: () => number = Math.random): HerdCueEvent[] {
  const ms = clamp(dtMs, 0, HERD_MAX_STEP_MS);
  const out: HerdCueEvent[] = [];
  if (ms === 0) return out;
  const slices = around.roundUp ? Math.ceil(ms / DRIVE_SLICE_MS) : 1;
  for (let i = 0; i < slices; i++) stepOnce(herd, around, ms / slices / 1000, random, out);
  return out;
}

function stepOnce(herd: readonly HerdAnimal[], around: HerdSurroundings, dt: number, random: () => number, out: HerdCueEvent[]): void {
  const up = around.roundUp;
  const bodies: Body[] = [...herd, { x: around.farmer.x, y: around.farmer.y, facing: { x: 0, y: 1 }, shape: FARMER }];
  if (up) up.dogs.forEach((dog, i) => stepDog(dog, i, herd, bodies, around, up, dt));
  for (const a of herd) {
    unstick(a, around.open);
    if (up?.ids.has(a.id)) {
      if (a.act !== "drive") cue(a, "startled", around.now, out);
      drive(a, herd, bodies, around, up, dt);
      continue;
    }
    // Let go of after a round-up: stand a moment, then carry on living.
    if (a.act === "drive") {
      a.pressed = 0;
      a.vx = 0;
      a.vy = 0;
      begin(a, "stand", around.now + 600 + random() * 1200);
    }
    live(a, herd, bodies, around, dt, random, out);
  }
}

/** How far apart two animals can stand and still be in one bunch: a step or two between them. */
const BUNCH_REACH = 46;

/** The biggest bunch among the animals being moved: each within a step or two of another one in it. */
export function largestBunch(herd: readonly HerdAnimal[], ids: ReadonlySet<string>): { together: number; total: number } {
  const loose = herd.filter((a) => ids.has(a.id));
  const total = loose.length;
  let together = 0;
  while (loose.length > together) {
    const bunch = [loose.pop() as HerdAnimal];
    for (let i = 0; i < bunch.length; i++) {
      for (let j = loose.length - 1; j >= 0; j--) {
        if (Math.hypot(loose[j].x - bunch[i].x, loose[j].y - bunch[i].y) <= BUNCH_REACH) bunch.push(...loose.splice(j, 1));
      }
    }
    together = Math.max(together, bunch.length);
  }
  return { together, total };
}
