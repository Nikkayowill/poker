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
 *   sheep is three sheep.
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
 * allocates nothing per step beyond the few cues it returns.
 */

import type { StackAcresLivestock } from "./catalogue";

export interface HerdPoint {
  x: number;
  y: number;
}

export interface HerdBox {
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
  greedy: "Greedy. First to the trough, every time.",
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

export interface HerdKindProfile {
  /** Map px a second at an amble, and flat out. */
  readonly amble: number;
  readonly run: number;
  /** How near the farmer or the dog comes before this kind moves off, in a round-up. */
  readonly flightZone: number;
  /** Room it keeps between itself and the next one. */
  readonly room: number;
  /** How hard a frightened one bunches with its own kind. Sheep most, hogs barely. */
  readonly bunching: number;
}

export const HERD_KINDS: Readonly<Record<StackAcresLivestock, HerdKindProfile>> = {
  hen: { amble: 16, run: 46, flightZone: 34, room: 11, bunching: 0.25 },
  pig: { amble: 14, run: 58, flightZone: 54, room: 17, bunching: 1 },
  cattle: { amble: 11, run: 46, flightZone: 46, room: 25, bunching: 0.6 },
  hog: { amble: 13, run: 52, flightZone: 42, room: 18, bunching: 0.3 },
  steer: { amble: 11, run: 48, flightZone: 48, room: 25, bunching: 0.6 },
};

/* ------------------------------------------------------------------ */
/* The animal                                                          */
/* ------------------------------------------------------------------ */

export type HerdAct = "stand" | "graze" | "amble" | "rest" | "sleep" | "beg" | "greet" | "drive";

/** What an animal's bubble says. The scene owns the pictures. */
export type HerdCue = "hungry" | "ready" | "love" | "asleep" | "startled" | "settled";

export interface HerdAnimal {
  readonly id: string;
  readonly kind: StackAcresLivestock;
  readonly temper: HerdTemper;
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
  /** Before this it will not come over to greet him again. */
  greetAfter: number;
  /** Before this it shows no new bubble. */
  cueAfter: number;
}

export interface NewHerdAnimal {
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
    greetAfter: 0,
    cueAfter: 0,
  };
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
}

export interface RoundUp {
  /** Where the bell was last rung from, and when it stops ringing in their ears. */
  bell: HerdPoint | null;
  bellUntil: number;
  /** The animals being moved. Everyone else keeps living. */
  readonly ids: ReadonlySet<string>;
  readonly dogs: HerdDog[];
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

export interface HerdCueEvent {
  id: string;
  cue: HerdCue;
}

/** He is close enough to touch it, so it stands and looks at him and a tap lands. */
export const STAND_REACH = 30;
/** How far off an animal notices him coming. */
const GREET_REACH = 96;
const BEG_REACH = 130;
const GREET_AGAIN_MS = 25_000;
/** Bubbles are a glance, not a siren. */
const CUE_EVERY_MS = 9_000;
/** Days of care before an animal comes over of its own accord. A curious one does it from the first. */
export const GREET_TRUST = 3;

export function isNight(hour: number): boolean {
  return hour >= 21 || hour < 5.5;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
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
  if (act !== "amble" && act !== "greet" && act !== "beg") a.target = null;
}

function clearWalk(from: HerdPoint, to: HerdPoint, open: HerdSurroundings["open"]): boolean {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 4);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!open(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t)) return false;
  }
  return true;
}

function inside(box: HerdBox, x: number, y: number): boolean {
  return x >= box.x + 4 && y >= box.y + 4 && x <= box.x + box.w - 4 && y <= box.y + box.h - 4;
}

function crowdedAt(herd: readonly HerdAnimal[], self: HerdAnimal, x: number, y: number): boolean {
  const own = HERD_KINDS[self.kind].room;
  for (const other of herd) {
    if (other === self) continue;
    const room = Math.max(own, HERD_KINDS[other.kind].room);
    const ox = other.target?.x ?? other.x;
    const oy = other.target?.y ?? other.y;
    // Side by side needs the full room. One behind another needs less: bodies are wider than they are deep.
    if (Math.abs(ox - x) < room && Math.abs(oy - y) < room * 0.6) return true;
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
    if (!inside(a.roam, x, y) || !open(x, y)) break;
    last = { x, y };
  }
  return last && Math.hypot(last.x - a.x, last.y - a.y) > 5 ? last : null;
}

function cue(a: HerdAnimal, what: HerdCue, now: number, out: HerdCueEvent[]): void {
  if (now < a.cueAfter) return;
  a.cueAfter = now + CUE_EVERY_MS;
  out.push({ id: a.id, cue: what });
}

/** Walks it toward its target; true once it is there or stopped by something. */
function walk(a: HerdAnimal, speed: number, dt: number, open: HerdSurroundings["open"]): boolean {
  const target = a.target;
  if (!target) return true;
  const dx = target.x - a.x;
  const dy = target.y - a.y;
  const left = Math.hypot(dx, dy);
  const step = speed * dt;
  if (left <= step || left < 0.5) {
    a.x = target.x;
    a.y = target.y;
    a.vx = 0;
    a.vy = 0;
    a.target = null;
    return true;
  }
  const x = a.x + (dx / left) * step;
  const y = a.y + (dy / left) * step;
  if (!open(x, y)) {
    a.vx = 0;
    a.vy = 0;
    a.target = null;
    return true;
  }
  a.x = x;
  a.y = y;
  a.vx = (dx / left) * speed;
  a.vy = (dy / left) * speed;
  face(a, dx, dy);
  return false;
}

function live(a: HerdAnimal, herd: readonly HerdAnimal[], around: HerdSurroundings, dt: number, random: () => number, out: HerdCueEvent[]): void {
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
    if (walk(a, kind.run * 0.5, dt, around.open)) face(a, dx, dy);
    return;
  }

  // He is right here: stand still and look at him, so what he reaches for is there. At night, if he is only
  // standing about, it goes to sleep beside him like any other night.
  const quietNight = isNight(around.hour) && around.heldId !== a.id && (a.act === "sleep" || around.farmerSpeed < 5);
  if (near < STAND_REACH && !quietNight) {
    a.vx = 0;
    a.vy = 0;
    face(a, dx, dy);
    begin(a, "stand", now + 1200);
    if (a.hungry) cue(a, "hungry", now, out);
    else if (a.ready) cue(a, "ready", now, out);
    else if (!a.tended && a.trust >= GREET_TRUST) cue(a, "love", now, out);
    return;
  }

  // Hungry beats everything but sleep: over to the near side to ask, and a bubble while he is about.
  if (a.hungry && near < BEG_REACH && a.act !== "beg") {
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
    const arrived = walk(a, a.act === "greet" ? kind.run * 0.62 : kind.amble * 1.9, dt, around.open);
    if (arrived) {
      face(a, dx, dy);
      cue(a, a.act === "beg" ? "hungry" : "love", now, out);
    }
    if (now >= a.until) begin(a, "stand", now + 500 + random() * 900);
    return;
  }

  if (a.act === "amble") {
    if (walk(a, kind.amble * (a.temper === "lazy" ? 0.8 : 1), dt, around.open)) begin(a, "stand", now + 700 + random() * 2200);
    return;
  }

  a.vx = 0;
  a.vy = 0;
  if (now < a.until) return;

  // Done with what it was doing. Bed at night, cover in the rain, otherwise whatever suits its temper.
  if (isNight(around.hour)) {
    if (a.act !== "sleep") cue(a, "asleep", now, out);
    begin(a, "sleep", now + 9_000 + random() * 9_000);
    return;
  }
  if (a.ready && near < BEG_REACH) cue(a, "ready", now, out);
  const resting = (a.temper === "lazy" ? 0.36 : 0.16) + (around.raining ? 0.22 : 0);
  const grazing = a.temper === "greedy" ? 0.5 : 0.36;
  const roll = random();
  if (roll < resting) {
    begin(a, "rest", now + 6_000 + random() * 9_000);
  } else if (roll < resting + grazing) {
    begin(a, "graze", now + 2_500 + random() * 4_500);
  } else if (roll < 0.93) {
    const spot = pickSpot(a, herd, around, random, a.temper === "bold" || a.temper === "curious" ? 60 : 44);
    if (spot) {
      a.target = spot;
      begin(a, "amble", Number.POSITIVE_INFINITY);
      face(a, spot.x - a.x, spot.y - a.y);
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
const DOG_ZONE = 40;
const DOG_SPEED = 92;

/** How hard something at distance `d` pushes on an animal whose zone is `zone`: 0 at the edge, 1 on top of it. */
export function pressureAt(d: number, zone: number): number {
  if (d >= zone) return 0;
  const t = 1 - d / zone;
  return t * (2 - t);
}

function drive(a: HerdAnimal, herd: readonly HerdAnimal[], around: HerdSurroundings, up: RoundUp, dt: number): void {
  const kind = HERD_KINDS[a.kind];
  const zone = kind.flightZone * (a.temper === "shy" ? 1.3 : a.temper === "bold" ? 0.78 : a.temper === "lazy" ? 0.88 : 1);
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
    const pull = d < 30 ? 0 : bellPull(a);
    wx += (dx / d) * pull;
    wy += (dy / d) * pull;
    fear = Math.max(fear, pull * 0.8);
  } else {
    // The bell means come: while it rings, the farmer is not something to run from.
    push(around.farmer.x, around.farmer.y, zone, STILL_PRESSURE + (1 - STILL_PRESSURE) * clamp(around.farmerSpeed / PUSH_SPEED, 0, 1));
  }
  for (const dog of up.dogs) push(dog.x, dog.y, DOG_ZONE, 0.9);

  let cx = 0;
  let cy = 0;
  let ax = 0;
  let ay = 0;
  let mates = 0;
  let sx = 0;
  let sy = 0;
  for (const other of herd) {
    if (other === a) continue;
    const dx = other.x - a.x;
    const dy = other.y - a.y;
    const d = Math.hypot(dx, dy) || 0.01;
    const room = (kind.room + HERD_KINDS[other.kind].room) / 2;
    if (d < room) {
      sx -= (dx / d) * (1 - d / room);
      sy -= (dy / d) * (1 - d / room);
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
  wx += sx * 0.9;
  wy += sy * 0.9;

  const want = Math.hypot(wx, wy);
  const speed = want < 0.08 ? 0 : kind.run * clamp(0.25 + want * 0.85, 0, 1);
  const tx = want > 0 ? (wx / want) * speed : 0;
  const ty = want > 0 ? (wy / want) * speed : 0;
  const blend = Math.min(1, TURN_RATE * dt);
  a.vx += (tx - a.vx) * blend;
  a.vy += (ty - a.vy) * blend;
  if (Math.hypot(a.vx, a.vy) < 2) {
    a.vx = 0;
    a.vy = 0;
  }
  slide(a, dt, around.open);
  if (a.vx !== 0 || a.vy !== 0) face(a, a.vx, a.vy);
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
export function stepDog(dog: HerdDog, index: number, herd: readonly HerdAnimal[], around: HerdSurroundings, up: RoundUp, dt: number): void {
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
  const speed = left < 6 ? 0 : Math.min(DOG_SPEED, left * 3.2);
  const blend = Math.min(1, 7 * dt);
  dog.vx += ((hx / h) * speed - dog.vx) * blend;
  dog.vy += ((hy / h) * speed - dog.vy) * blend;
  if (Math.hypot(dog.vx, dog.vy) < 3) {
    dog.vx = 0;
    dog.vy = 0;
  }
  slide(dog, dt, around.open);
}

/* ------------------------------------------------------------------ */
/* One step                                                            */
/* ------------------------------------------------------------------ */

/** The longest slice one step takes. A tab coming back is not a stampede. */
export const HERD_MAX_STEP_MS = 100;

/** Advances every animal, and the dogs at work, by `dtMs`. Returns the bubbles to show. */
export function stepHerd(herd: readonly HerdAnimal[], around: HerdSurroundings, dtMs: number, random: () => number = Math.random): HerdCueEvent[] {
  const dt = clamp(dtMs, 0, HERD_MAX_STEP_MS) / 1000;
  const out: HerdCueEvent[] = [];
  if (dt === 0) return out;
  const up = around.roundUp;
  if (up) up.dogs.forEach((dog, i) => stepDog(dog, i, herd, around, up, dt));
  for (const a of herd) {
    if (up?.ids.has(a.id)) {
      if (a.act !== "drive") cue(a, "startled", around.now, out);
      drive(a, herd, around, up, dt);
      continue;
    }
    // Let go of after a round-up: stand a moment, then carry on living.
    if (a.act === "drive") {
      a.vx = 0;
      a.vy = 0;
      begin(a, "stand", around.now + 600 + random() * 1200);
    }
    live(a, herd, around, dt, random, out);
  }
  return out;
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
