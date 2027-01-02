/**
 * The stalk: a band of wild animals living in the woods, and getting near them.
 *
 * It plays on the real map with the real joystick, and it has one rule a player
 * finds without being told: MOVE WHILE THEIR HEADS ARE DOWN, FREEZE WHEN ONE
 * LOOKS UP. Everything else is that rule getting richer.
 *
 * - SIGHT. Far in front of a raised head, short behind it or while it feeds. A
 *   still figure is nearly invisible, and a tree between the two hides most of him.
 * - HEARING. A walk carries, a creep barely does. Rain covers both.
 * - SCENT. Upwind of them, they know. Coming in with the wind in his face is
 *   the difference between a good stalk and a lucky one.
 *
 * Each kind leans on a different sense, so each is stalked differently: deer
 * see, rabbits hear, boar smell. One of them keeps watch at a time. One animal
 * taking fright takes the rest with it. They settle once more further on; the
 * second time they are gone, and nothing is hurt.
 *
 * PRESENTATION, NOT RULES. The server chose what the woods hold and when the
 * hunt ends (`startStackAcresHunt`, `finishStackAcresHunt`), and it settles the
 * shot itself (./hunt-shot.ts). This sim only decides how near and how calm the
 * animal is when he draws. The server takes that score on the browser's word,
 * within 0 to 100: it cannot replay a stalk, which is every frame of a walk on
 * the map against dice thrown in the browser. A bound by time was worked out on
 * 2026-12-29 and buys nothing: a band may stand 62 px from him at the start, so
 * the best score is honestly reachable in under a second. What limits a
 * dishonest hunter is what limits an honest one: the energy and the tag.
 *
 * Pure: no Phaser, no clock, the RNG handed in. It mutates the band it is given,
 * because it runs every frame on a phone.
 */

import { clearance, inTheWay, lookToward, stepRound, type Body } from "./body-room";
import { bearingOf, trailWind } from "./hunt-wind";
import type { HuntingWeapon, QuarrySpecies } from "./hunting";
import { clamp } from "./maths";

export interface BandPoint {
  x: number;
  y: number;
}

/** How each kind notices him, in map px and alarm a second. */
interface Senses {
  /** How far it sees a walking man with its head up. */
  readonly sight: number;
  /** How far it hears a full walk. */
  readonly hearing: number;
  /** How far down the wind it smells him. */
  readonly scent: number;
  readonly walk: number;
  readonly run: number;
  /** How long every head stays down between looks, in ms: at least, and as much again at most. */
  readonly feeds: number;
  /** How long a look lasts, in the same way. */
  readonly looks: number;
}

const SENSES: Readonly<Record<QuarrySpecies, Senses>> = {
  rabbit: { sight: 180, hearing: 330, scent: 70, walk: 22, run: 132, feeds: 1_300, looks: 900 },
  // Small and busy: heads are never down for long.
  squirrel: { sight: 190, hearing: 240, scent: 50, walk: 26, run: 120, feeds: 1_200, looks: 800 },
  // Birds see everything and smell nothing.
  turkey: { sight: 260, hearing: 230, scent: 0, walk: 16, run: 112, feeds: 1_800, looks: 1_200 },
  pheasant: { sight: 220, hearing: 260, scent: 0, walk: 18, run: 140, feeds: 1_500, looks: 1_000 },
  // Poor eyes, good ears.
  raccoon: { sight: 200, hearing: 320, scent: 140, walk: 14, run: 90, feeds: 2_200, looks: 1_100 },
  fox: { sight: 210, hearing: 320, scent: 160, walk: 24, run: 134, feeds: 1_500, looks: 1_200 },
  coyote: { sight: 230, hearing: 300, scent: 200, walk: 22, run: 136, feeds: 1_700, looks: 1_300 },
  deer: { sight: 250, hearing: 220, scent: 130, walk: 15, run: 118, feeds: 2_000, looks: 1_300 },
  boar: { sight: 165, hearing: 300, scent: 200, walk: 14, run: 104, feeds: 2_000, looks: 1_300 },
  elk: { sight: 240, hearing: 230, scent: 180, walk: 13, run: 110, feeds: 2_100, looks: 1_400 },
  // Short-sighted, with the best nose in the woods.
  bear: { sight: 210, hearing: 260, scent: 260, walk: 12, run: 100, feeds: 2_200, looks: 1_200 },
};

/** Who is in a band. The first is the one a hunter hopes for. */
const BANDS: Readonly<Record<QuarrySpecies, readonly { young?: boolean; antlers?: boolean }[]>> = {
  rabbit: [{}, {}, {}, { young: true }],
  squirrel: [{}, {}, {}],
  turkey: [{}, {}, {}, {}],
  pheasant: [{}, {}, {}],
  raccoon: [{}, {}, {}],
  fox: [{}, {}],
  coyote: [{}, {}, {}],
  deer: [{ antlers: true }, {}, {}, { young: true }],
  boar: [{}, {}, { young: true }, { young: true }],
  elk: [{ antlers: true }, {}, {}, { young: true }],
  bear: [{}, { young: true }],
};

/** How long a grown one is on the map, nose to tail in px. A young one is about two thirds of it. */
const LENGTH: Readonly<Record<QuarrySpecies, number>> = {
  rabbit: 10, squirrel: 7, turkey: 12, pheasant: 11, raccoon: 10, fox: 15, coyote: 16, deer: 28, boar: 19, elk: 30, bear: 23,
};

/** These keep closer together. */
const SMALL: ReadonlySet<QuarrySpecies> = new Set(["rabbit", "squirrel", "pheasant", "raccoon"]);
/** These come at him if he puts them up from too close. */
const CHARGERS: ReadonlySet<QuarrySpecies> = new Set(["boar", "bear"]);

type BandAct = "graze" | "look" | "walk" | "rest" | "run" | "gone";

export interface BandAnimal {
  readonly id: number;
  readonly species: QuarrySpecies;
  readonly young: boolean;
  readonly antlers: boolean;
  x: number;
  y: number;
  facing: 1 | -1;
  act: BandAct;
  until: number;
  /** When its head came up. */
  since: number;
  /** 0 calm, 1 off. */
  alarm: number;
  path: BandPoint[];
  /** The ground it takes up, which the rest go round. */
  readonly body: Body & { readonly facing: BandPoint };
  /** How long somebody has been stood in its way, in ms. */
  held: number;
}

export interface Track extends BandPoint {
  /** The way it was going, radians. */
  readonly angle: number;
  /** A dropping or a rubbed patch now and then, not only feet. */
  readonly sign: boolean;
}

export interface Band {
  readonly species: QuarrySpecies;
  readonly animals: BandAnimal[];
  /** The way the wind blows, a unit vector, and how hard, 0 to 1. */
  readonly wind: { x: number; y: number; force: number };
  /** Where they are feeding, then where they go if they are put up. */
  readonly spots: readonly BandPoint[];
  /** Times they have been put up and settled again. */
  moved: number;
  phase: "feeding" | "running" | "gone";
  runUntil: number;
  /** The trail from where he started. */
  tracks: Track[];
  /** How far along it he can read. */
  read: number;
  /** The highest alarm since they last settled, for the score. */
  peak: number;
  /** One warning per scare, until the whole group settles. */
  warned: boolean;
  /** When the next head comes up. */
  nextLook: number;
  /** What gave him away the last time they ran. */
  gaveAway: Sense | null;
}

export interface BandSurroundings {
  readonly now: number;
  readonly farmer: BandPoint;
  /** Map px a second. */
  readonly speed: number;
  readonly night: boolean;
  readonly raining: boolean;
  readonly open: (x: number, y: number) => boolean;
  /** Something solid stands between the two. */
  readonly hidden: (from: BandPoint, to: BandPoint) => boolean;
  /** A walk from one point to the other, or null. */
  readonly route: (from: BandPoint, to: BandPoint) => BandPoint[] | null;
}

export type Sense = "sight" | "sound" | "scent";

export type BandEvent = "looked" | "fled" | "settled" | "gone" | "charge";

const dist = (a: BandPoint, b: BandPoint) => Math.hypot(a.x - b.x, a.y - b.y);

/** Within this, in map px, a nearer animal is an easier shot. Past it, it is as far as it gets. */
const CLOSE_REACH = 125;
/**
 * How much of a walk he goes at, by how far off the nearest one is. He follows a
 * trail at a fair pace and drops to a creep by himself as he nears them, so a
 * tapped walk stalks as well as a gentle stick does.
 */
export function huntingPace(nearest: number): number {
  return 0.34 + 0.54 * clamp((nearest - 165) / 60, 0, 1);
}
/** Closer than this he can make out an animal among the trees; past it there are only its tracks. */
export const PICKED_OUT = 178;
/** A boar or bear this close when it takes fright comes the wrong way. */
const CHARGE_REACH = 58;

/* ------------------------------------------------------------------ */
/* Setting out                                                         */
/* ------------------------------------------------------------------ */

const TRACK_STEP = 13;
/** Prints he can make out ahead of the last one he reached. */
const TRACK_SIGHT = 7;

/** Prints along a walk, wandering a little either side of it. Rain washes some out. */
export function tracksAlong(path: readonly BandPoint[], random: () => number, raining: boolean): Track[] {
  const tracks: Track[] = [];
  let carry = TRACK_STEP;
  let washedOut = false;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const len = dist(a, b);
    if (len === 0) continue;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    for (; carry <= len; carry += TRACK_STEP) {
      const t = carry / len;
      const side = tracks.length % 2 === 0 ? 2.5 : -2.5;
      // Even a downpour leaves a print within one step of the missing one.
      washedOut = raining && !washedOut && random() < 0.4;
      const track = {
        x: a.x + (b.x - a.x) * t - Math.sin(angle) * side + (random() - 0.5) * 2,
        y: a.y + (b.y - a.y) * t + Math.cos(angle) * side + (random() - 0.5) * 2,
        angle,
        sign: random() < 0.12,
      };
      if (!washedOut) tracks.push(track);
    }
    carry -= len;
  }
  return tracks;
}

export interface HuntApproach {
  readonly bearing: number;
  readonly facing: 1 | -1;
  readonly opening: "graze" | "walk" | "look";
}

export function approachOf(animal: BandAnimal, farmer: BandPoint): HuntApproach {
  const { act, facing } = animal;
  return { bearing: bearingOf(farmer, animal), facing, opening: act === "walk" || act === "look" ? act : "graze" };
}

interface NewBand {
  readonly seed?: number;
  readonly species: QuarrySpecies;
  /** One place to feed, and one or none to run to. */
  readonly spots: readonly BandPoint[];
  readonly tracks: Track[];
  readonly now: number;
  readonly open: (x: number, y: number) => boolean;
}

function scatter(at: BandPoint, i: number, species: QuarrySpecies, open: NewBand["open"], random: () => number): BandPoint {
  const room = SMALL.has(species) ? 18 : 24;
  for (let tries = 0; tries < 12; tries++) {
    const angle = (i / 4 + random() * 0.2) * Math.PI * 2;
    const d = i === 0 ? random() * 5 : room * (0.9 + random() * 0.7);
    const p = { x: at.x + Math.cos(angle) * d * 1.25, y: at.y + Math.sin(angle) * d * 0.8 };
    if (open(p.x, p.y)) return p;
  }
  return { ...at };
}

export function newBand({ seed, species, spots, tracks, now, open }: NewBand, random: () => number): Band {
  const angle = random() * Math.PI * 2;
  return {
    species,
    animals: BANDS[species].map(({ young = false, antlers = false }, id) => {
      const at = scatter(spots[0], id, species, open, random);
      const facing = random() < 0.5 ? 1 : -1;
      const long = LENGTH[species] * (young ? 0.66 : 1);
      return {
        id,
        species,
        young,
        antlers,
        ...at,
        facing,
        act: "graze",
        since: now,
        until: now + random() * 2_600,
        alarm: 0,
        path: [],
        held: 0,
        body: { ...at, facing: { x: facing, y: 0 }, shape: { side: [long * 0.46, long * 0.22], end: [long * 0.27, long * 0.42] } },
      };
    }),
    wind: seed !== undefined ? trailWind(seed) : { x: Math.cos(angle), y: Math.sin(angle), force: 0.35 + random() * 0.65 },
    spots,
    moved: 0,
    phase: "feeding",
    runUntil: 0,
    tracks,
    read: TRACK_SIGHT,
    peak: 0,
    warned: false,
    gaveAway: null,
    nextLook: now + SENSES[species].feeds,
  };
}

/* ------------------------------------------------------------------ */
/* What they notice                                                    */
/* ------------------------------------------------------------------ */

/** How much a figure shows, by how fast it is going: a still one hardly at all. */
export function showing(speed: number): number {
  return 0.015 + 0.985 * clamp(speed / 60, 0, 1) ** 1.15;
}

/** How fast one animal's alarm is climbing, a second. 0 when it has noticed nothing. */
export function noticing(a: BandAnimal, band: Band, around: BandSurroundings): number {
  const by = sensing(a, band, around);
  return by.sight + by.sound + by.scent;
}

/** What gives him away most to this one, for telling him why it ran. */
export function gaveAwayBy(a: BandAnimal, band: Band, around: BandSurroundings): Sense {
  const by = sensing(a, band, around);
  if (by.scent > by.sight && by.scent > by.sound) return "scent";
  return by.sound > by.sight ? "sound" : "sight";
}

function sensing(a: BandAnimal, band: Band, around: BandSurroundings): Record<Sense, number> {
  const senses = SENSES[a.species];
  const { farmer, speed } = around;
  const dx = farmer.x - a.x;
  const dy = farmer.y - a.y;
  const d = Math.hypot(dx, dy) || 0.01;
  const by = { sight: 0, sound: 0, scent: 0 };

  // A head on its way up has not picked him out yet, which is his moment to stop.
  const headUp = a.act === "look" && around.now - a.since > HEAD_UP_MS;
  const ahead = dx * a.facing > -8;
  const sight = senses.sight * (headUp ? 1 : a.act === "walk" ? 0.55 : 0.2) * (ahead ? 1 : 0.6) * (around.night ? 0.6 : 1);
  if (d < sight) by.sight = showing(speed) * (1 - d / sight) * (headUp ? 7.5 : 3.4) * (around.hidden(a, farmer) ? BEHIND_A_TREE : 1);

  const hearing = senses.hearing * clamp(speed / 60, 0, 1.2) ** 2.4 * (around.raining ? 0.55 : 1) * (around.night ? 1.15 : 1);
  if (d < hearing) by.sound = (1 - d / hearing) * 1.7;

  // The wind carries him to them when it blows from him toward them.
  const down = (-dx * band.wind.x - dy * band.wind.y) / d;
  if (down > 0.55 && d < senses.scent) by.scent = ((down - 0.55) / 0.45) * band.wind.force * (1 - d / senses.scent) * 0.55;
  return by;
}

/** What they can make of him through the trees, beside what they see in the open. */
const BEHIND_A_TREE = 0.3;
/** From the head starting up to its seeing him. */
const HEAD_UP_MS = 420;
/** Alarm settles this fast when there is nothing to it, a second. */
const CALMING = 0.2;
/** Past this it stops what it is doing and looks. */
export const LOOK_AT = 0.34;

/* ------------------------------------------------------------------ */
/* One step                                                            */
/* ------------------------------------------------------------------ */

function turn(a: BandAnimal, dx: number): void {
  if (Math.abs(dx) > 0.4) a.facing = dx > 0 ? 1 : -1;
}

/** Near enough to a corner of its path to make for the next one. */
const CORNER = 7;
/** Somebody is stood on the corner: this near will do. */
const CROWDED_CORNER = 26;
/** Held up this long, it pushes past: between two trees there may be no way round, and it is running for its life. */
const PATIENCE_MS = 350;

/**
 * The ones it gives way to on the run. Making for the same corner, that is whoever is nearer it, so the first of them
 * gives way to nobody and they never all stop. On the last stretch each has a spot of its own, and minds everybody.
 */
function aheadOf(a: BandAnimal, animals: readonly BandAnimal[]): Body[] {
  const corner = a.path[0];
  return animals.flatMap((other) => {
    if (other === a) return [];
    if (a.path.length > 1 && other.path.length > a.path.length) return [];
    if (a.path.length > 1 && other.path.length === a.path.length) {
      const mine = dist(a, corner);
      const theirs = dist(other, corner);
      if (theirs > mine || (theirs === mine && other.id > a.id)) return [];
    }
    return [other.body];
  });
}

/** Follows its path, round the others and never through them; true once it has no more to walk. */
function follow(a: BandAnimal, bodies: readonly Body[], speed: number, dt: number, open: BandSurroundings["open"]): boolean {
  const step = speed * dt;
  const { body } = a;
  while (a.path.length > 1 && dist(a, a.path[0]) < CORNER) a.path.shift();
  if (a.path.length === 0) return true;
  const to = a.path[0];
  const dx = to.x - a.x;
  const dy = to.y - a.y;
  const d = Math.hypot(dx, dy);
  const last = d <= step;
  const go = last ? 1 : step / d;
  const straight = { x: dx * go, y: dy * go };
  // Its path is known to be clear of the trees, so on that line only the others can stop it.
  const taken = a.held < PATIENCE_MS && inTheWay(body, bodies, a.x + straight.x, a.y + straight.y)
    ? stepRound(body, bodies, straight.x, straight.y, open, a.id % 2 === 0 ? 1 : -1)
    : straight;
  if (!taken) {
    a.held += dt * 1_000;
    if (d < CROWDED_CORNER) a.path.shift();
    return a.path.length === 0;
  }
  a.x += taken.x;
  a.y += taken.y;
  body.x = a.x;
  body.y = a.y;
  // Pushing past, it is clear of them before it minds them again.
  if (a.held < PATIENCE_MS || bodies.every((other) => other === body || clearance(body, other) >= 1)) a.held = 0;
  turn(a, dx);
  lookToward(body.facing, taken.x, taken.y, dt);
  if (last && taken === straight) a.path.shift();
  return a.path.length === 0;
}

function putUp(band: Band, around: BandSurroundings, random: () => number, events: BandEvent[]): void {
  const next = band.spots[band.moved + 1];
  band.phase = "running";
  const nearest = band.animals.filter((a) => !a.young).reduce((a, b) => (dist(a, around.farmer) <= dist(b, around.farmer) ? a : b));
  const charge = CHARGERS.has(band.species) && dist(nearest, around.farmer) < CHARGE_REACH;
  band.runUntil = around.now + (next && !charge ? 9_000 : 2_600);
  for (const a of band.animals) {
    a.act = "run";
    a.alarm = 1;
    a.path = [];
    if (charge && a === nearest) {
      // Past him, not into him.
      const dx = around.farmer.x - a.x;
      const dy = around.farmer.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      a.path = [{ x: around.farmer.x - (dy / d) * 10, y: around.farmer.y + (dx / d) * 10 }, { x: a.x + (dx / d) * 260, y: a.y + (dy / d) * 260 }];
      continue;
    }
    if (next && !charge) {
      const to = scatter(next, a.id, a.species, around.open, random);
      a.path = around.route(a, to) ?? around.route(a, next) ?? [];
    }
    if (a.path.length === 0) {
      const dx = a.x - around.farmer.x;
      const dy = a.y - around.farmer.y;
      const away = Math.atan2(dy, dx) + (random() - 0.5) * 0.7;
      a.path = [{ x: a.x + Math.cos(away) * 300, y: a.y + Math.sin(away) * 300 }];
    }
  }
  events.push(charge ? "charge" : "fled");
}

/** Advances the band by `dtMs` and says what happened. */
export function stepBand(band: Band, around: BandSurroundings, dtMs: number, random: () => number = Math.random): BandEvent[] {
  const events: BandEvent[] = [];
  if (band.phase === "gone") return events;
  const dt = clamp(dtMs, 0, 100) / 1_000;
  const { now, farmer } = around;
  const bodies = band.animals.map((a) => Object.assign(a.body, { x: a.x, y: a.y }));

  // A track below this index could not read the trail any further than it is read already.
  for (let i = band.tracks.length - 1; i >= Math.max(0, band.read - TRACK_SIGHT); i--) {
    if (dist(band.tracks[i], farmer) > 40) continue;
    band.read = Math.max(band.read, i + 1 + TRACK_SIGHT);
    break;
  }

  if (band.phase === "running") {
    let still = true;
    for (const a of band.animals) {
      if (!follow(a, aheadOf(a, band.animals), SENSES[a.species].run * (a.young ? 0.92 : 1), dt, around.open)) still = false;
    }
    if (!still && now < band.runUntil) return events;
    const next = band.spots[band.moved + 1];
    const reached = next !== undefined && band.animals.some((a) => dist(a, next) < 70);
    if (!reached) {
      band.phase = "gone";
      for (const a of band.animals) a.act = "gone";
      events.push("gone");
      return events;
    }
    band.moved += 1;
    band.phase = "feeding";
    band.peak = 0;
    band.warned = false;
    for (const a of band.animals) {
      a.path = [];
      a.act = "look";
      a.alarm = 0.3;
      a.since = now;
      a.until = now + 1_400 + random() * 1_400;
      turn(a, farmer.x - a.x);
    }
    events.push("settled");
    return events;
  }

  let off = false;
  // One keeps watch at a time, and the rest feed: a rhythm he can read, whichever kind it is. Only a noise or a
  // glimpse of him brings another head up with it.
  if (!band.animals.some((a) => a.act === "look") && now >= band.nextLook) {
    const watch = band.animals.filter((a) => !a.young);
    const a = watch[Math.floor(random() * watch.length)];
    a.act = "look";
    a.since = now;
    a.path = [];
    a.until = now + SENSES[a.species].looks * (1 + random());
    if (random() < 0.5) turn(a, farmer.x - a.x);
  }
  for (const a of band.animals) {
    const rate = noticing(a, band, around);
    a.alarm = clamp(a.alarm + (rate > 0.1 ? rate : -CALMING) * dt, 0, 1);
    band.peak = Math.max(band.peak, a.alarm);
    if (a.alarm >= 1) {
      if (!off) band.gaveAway = gaveAwayBy(a, band, around);
      off = true;
    }

    // Warn even if a sentry already has its head up. It keeps watching,
    // so continuing to walk cannot restart the grace period.
    if (!band.warned && a.alarm > LOOK_AT && !off) {
      band.warned = true;
      events.push("looked");
      turn(a, farmer.x - a.x);
    }
    if (a.alarm > LOOK_AT && a.act !== "look") {
      a.act = "look";
      a.since = now;
      a.path = [];
      a.until = now + 1_300 + random() * 700;
      turn(a, farmer.x - a.x);
      continue;
    }
    if (a.act === "walk" && !follow(a, bodies, SENSES[a.species].walk, dt, around.open)) continue;
    if (now < a.until) continue;
    // It is still looking at him while the alarm is up. Then back to its own business.
    if (a.act === "look" && a.alarm > LOOK_AT * 0.7) {
      a.until = now + 500;
      continue;
    }
    if (a.act === "look") band.nextLook = Math.max(band.nextLook, now + SENSES[a.species].feeds * (1 + random()));
    const roll = random();
    if (roll > 0.78) {
      const home = band.spots[band.moved];
      const angle = random() * Math.PI * 2;
      const to = { x: home.x + Math.cos(angle) * 34 * random() * 1.3, y: home.y + Math.sin(angle) * 26 * random() * 1.3 };
      const path = around.open(to.x, to.y) && band.animals.every((b) => b === a || dist(b, to) > 14) ? around.route(a, to) : null;
      if (path && path.length > 0) {
        a.act = "walk";
        a.path = path;
        a.until = 0;
        continue;
      }
    }
    a.act = "graze";
    a.until = now + 1_700 + random() * 2_600;
  }
  if (band.warned && band.animals.every((a) => a.alarm < LOOK_AT * 0.7)) band.warned = false;
  if (off) putUp(band, around, random, events);
  return events;
}

/* ------------------------------------------------------------------ */
/* Settling to shoot                                                   */
/* ------------------------------------------------------------------ */

/** How far off he can shoot at one. An arrow wants him much nearer than a bullet. */
export const SHOT_REACH: Readonly<Record<HuntingWeapon, number>> = { bow: 100, rifle: PICKED_OUT + 70 };

/**
 * The weapon key picks the closest adult in the clear. A direct tap still lets him inspect any animal.
 * Nothing tells him to. Which one to take, and whether to, is his business.
 */
export function inSight(band: Band, farmer: BandPoint, hidden: (animal: BandAnimal, farmer: BandPoint) => boolean, weapon: HuntingWeapon): BandAnimal | null {
  if (band.phase !== "feeding") return null;
  let best: BandAnimal | null = null;
  let closest = SHOT_REACH[weapon];
  for (const a of band.animals) {
    if (a.young) continue;
    const d = dist(a, farmer);
    if (d <= closest && !hidden(a, farmer)) {
      best = a;
      closest = d;
    }
  }
  return best;
}

/**
 * How well the stalk went, 0 to 100: how near he got, less what it noticed and
 * whether they had to be found twice. It sets how close and calm the animal is
 * in the shot (./hunt-shot.ts) and is part of the verdict.
 */
export function stalkScore(band: Band, animal: BandAnimal, farmer: BandPoint): number {
  const close = clamp(1 - (dist(animal, farmer) - 40) / (CLOSE_REACH - 40), 0, 1);
  return Math.round(clamp(48 + 52 * close - 26 * animal.alarm - 24 * band.peak - 14 * band.moved, 0, 100));
}
