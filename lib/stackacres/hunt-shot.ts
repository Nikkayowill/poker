/**
 * The shot: a scoped rifle on a live animal.
 *
 * The stalk (./hunt-band.ts) ends with the farmer settling down to shoot. He
 * raises the scope, finds the animal, reads the range, holds his breath and
 * squeezes the trigger. The animal has not stopped living: it feeds, looks up,
 * takes a few steps.
 *
 * Four things move the bullet, and each can be seen and answered:
 *
 * - BREATH. The scope wanders as he breathes. Holding it steadies the picture
 *   for a while, then it shakes worse than before.
 * - RANGE. Past 100 yards the bullet drops. The marks under the crosshair are
 *   where to hold at 150 and 200.
 * - WIND. It carries the bullet the way the grass leans.
 * - THE ANIMAL. The bullet takes a moment to arrive, so a walking one is led.
 *
 * THE BOW is the same hunt up close. No scope: he draws, holds and looses,
 * the arrow is slower and falls much further, and a full draw held too long
 * starts to shake. Its pins are the range marks.
 *
 * THE CLEAN SHOT IS THE ONLY GOOD ONE. A bullet through the heart (prime), the
 * lungs or the spine (clean) pays. Anywhere else on the animal wounds, which is
 * a bad shot, and so is any hit on a young one: nothing comes home for either.
 * Nothing is drawn bleeding. A clean miss leaves one more round, on an animal
 * that is now listening. Two and it is gone.
 *
 * WHAT IS HIT IS WHAT IS DRAWN. The bullet is tested against the pixels of the
 * very frame on screen when it arrives, then against what lies under them
 * (./hunt-anatomy.ts).
 *
 * PURE AND DETERMINISTIC, like the kitchen's rounds (./restaurant-cooking.ts).
 * The server replays the approach, whistle and shots against the hunt seed.
 * The browser reports what the hands did, never what was hit.
 *
 * `Arrow` and `arrows` are what the action has always called a shot on the
 * wire. For a rifle, `pressMs` is when he began holding his breath (the same
 * as `releaseMs` if he never did) and `releaseMs` is the trigger. For a bow,
 * `pressMs` is when the draw began and `releaseMs` the loose.
 *
 * Distances across the animal are sprite pixels: a grown buck is about 105
 * long. x runs along the ground from the middle of the clearing and y up from
 * the grass. Range is in yards.
 */

import { mulberry32 } from "@/lib/seeded-random";
import { heartOf, kindFor, lungsOf, partAt, solid, within, type Organ, type Part } from "./hunt-anatomy";
import type { HuntApproach } from "./hunt-band";
import { DIRECTIONS, windFor } from "./hunt-wind";
import type { SpriteKind } from "./hunt-sprites";
import type { Miss, ShotFoul } from "./hunt-words";
import type { HuntingWeapon, QuarrySpecies, ShotQuality } from "./hunting";
import { clamp, smoothstep } from "./maths";

/** Raising the rifle: no shot can go before this. */
export const RAISE_MS = 350;
/** Working the bolt, before the next round can go. */
export const BOLT_MS = 1_200;
/** How long the animal gives him before it wanders out of the clearing. */
export const AIM_WINDOW_MS = 30_000;
/** After a miss, the second chance: how long it stands listening before it goes. */
export const SECOND_CHANCE_MS = 8_000;
export const MAX_ARROWS = 2;
/** The bound it takes when a bullet goes past. */
export const STARTLE_MS = 620;

/** A bow has to be drawn this long before there is an arrow to loose. */
export const DRAW_MS = 600;

/** A held breath takes this long to steady the picture. */
export const SETTLE_MS = 450;
const BREATH_BASE_MS = 2_600;
const BREATH_PER_LEVEL_MS = 170;
const WOBBLE_RAMP_MS = 1_400;
const STEADY = 0.12;

/**
 * Each is sighted in at `zero` yards: nearer than that there is nothing to allow for. Fall and full-wind drift are per
 * 100 yards, and `speed` is ms a yard.
 */
const BALLISTICS: Readonly<Record<HuntingWeapon, { zero: number; drop: number; drift: number; speed: number }>> = {
  bow: { zero: 20, drop: 100, drift: 24, speed: 14 },
  rifle: { zero: 100, drop: 13, drift: 6, speed: 1.05 },
};
/** Where the marks to hold at are, past the sighting-in range. */
export const HOLD_MARKS: Readonly<Record<HuntingWeapon, readonly number[]>> = { bow: [30, 40], rifle: [150, 200] };
/** How far the hand wanders before breath and skill, in art px. A rifle's grows with range; a bow's arm is its arm. */
const BOW_WANDER = 14;

export interface HuntPick {
  readonly stalk: number;
  readonly young: boolean;
  readonly antlers: boolean;
  readonly approach?: HuntApproach;
}

export interface ShotParams {
  readonly species: QuarrySpecies;
  readonly weapon: HuntingWeapon;
  /** Hunting level, 0 to 10. */
  readonly level: number;
  /** Easy aim: a wider mark and a steadier hand, but no prime cut. */
  readonly assist: boolean;
  readonly seed: number;
  /** How well the stalk went, 0 to 100. A good one is a closer, calmer animal. */
  readonly stalk: number;
  /** A fawn, calf or cub and the like: smaller, and never one to shoot. */
  readonly young?: boolean;
  readonly approach?: HuntApproach;
  /** A buck or a bull, whose outline differs from a doe's or a cow's. */
  readonly antlers?: boolean;
}

/** One shot, as the hands fired it. */
export interface Arrow {
  /** A single whistle, timed from opening the view. Only the first shot carries it. */
  readonly callMs?: number;
  /** Ms after the view opened that he began holding his breath, and that he fired. */
  readonly pressMs: number;
  readonly releaseMs: number;
  /** Where he was holding the crosshair, before the sway. */
  readonly x: number;
  readonly y: number;
}

type QuarryAct = "graze" | "look" | "walk" | "startle" | "listen" | "gone";

interface QuarryAt {
  readonly act: QuarryAct;
  /** Where its middle is. */
  readonly x: number;
  readonly facing: 1 | -1;
  /** 0 to 1 through the act it is on. */
  readonly through: number;
  /** Head height, 0 in the grass to 1 up. */
  readonly head: number;
}

interface Beat {
  readonly act: "graze" | "look" | "walk";
  readonly from: number;
  readonly to: number;
  readonly x0: number;
  readonly x1: number;
  readonly facing: 1 | -1;
}

/** Where a bullet went: the heart, another clean kill, the rest of the animal, or past. */
type ShotZone = ShotQuality | "bad" | "miss";

/** The drawing a bullet went into and where, for the shot report. */
export interface Spot {
  readonly kind: SpriteKind;
  readonly frame: string;
  readonly x: number;
  readonly y: number;
}

export interface ArrowResult {
  readonly zone: ShotZone;
  /** Where it arrived. */
  readonly x: number;
  readonly y: number;
  readonly arriveMs: number;
  /** 0 to 100, how near the heart. 0 on a miss. */
  readonly accuracy: number;
  readonly miss: Miss | null;
  readonly part: Part | null;
  readonly spot: Spot | null;
}

export interface ShotResult {
  readonly zone: ShotZone;
  /** 0 to 100. Nothing for a miss or a foul. */
  readonly score: number;
  readonly miss: Miss | null;
  readonly foul: ShotFoul | null;
  readonly part: Part | null;
  readonly spot: Spot | null;
}

const clampLevel = (level: number) => clamp(Number.isFinite(level) ? Math.trunc(level) : 0, 0, 10);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const near = (p: ShotParams) => clamp(Number.isFinite(p.stalk) ? p.stalk : 0, 0, 100) / 100;

/* ------------------------------------------------------------------ */
/* The mark                                                            */
/* ------------------------------------------------------------------ */

/** How far each kind ranges across the clearing, and how close it is shot, beside a deer. */
const STATURE: Readonly<Record<QuarrySpecies, { span: number; range: number }>> = {
  rabbit: { span: 0.52, range: 0.75 },
  squirrel: { span: 0.45, range: 0.65 },
  turkey: { span: 0.6, range: 0.85 },
  pheasant: { span: 0.55, range: 0.75 },
  raccoon: { span: 0.55, range: 0.75 },
  fox: { span: 0.85, range: 0.85 },
  coyote: { span: 0.95, range: 0.95 },
  deer: { span: 1, range: 1 },
  boar: { span: 1, range: 1 },
  elk: { span: 1, range: 1.1 },
  bear: { span: 0.9, range: 1 },
};

/** Include the full stride and a half sprite at the edge of a close bow shot. */
export function clearingHalfWidth(p: ShotParams, spriteWidth: number): number {
  return 170 * STATURE[p.species].span + spriteWidth / 2;
}

/** A surer hand has a little more room for error, and easy aim a lot. */
const growOf = (p: ShotParams) => (p.assist ? 1.45 : 1) * (1 + 0.012 * clampLevel(p.level));
export const spriteOf = (p: ShotParams): SpriteKind => kindFor(p.species, p);
/** The lungs, which is the mark to hold on, and the heart inside them. */
export const markFor = (p: ShotParams): Organ => lungsOf(spriteOf(p), growOf(p));
export const heartFor = (p: ShotParams): Organ => heartOf(spriteOf(p), growOf(p));

/* ------------------------------------------------------------------ */
/* The animal                                                          */
/* ------------------------------------------------------------------ */

// Travel and pace are in sprite pixels and pixels per second before scaling. The pause after
// a miss is time spent listening before it starts edging away, in ms.
const HABITS = {
  dart:   { feed: 0.78, watch: 0.75, travel: 40, pace: 58, move: 0.74, pause: 2_600 },
  peck:   { feed: 0.85, watch: 1.15, travel: 28, pace: 25, move: 0.56, pause: 2_000 },
  prowl:  { feed: 0.72, watch: 1.1, travel: 74, pace: 39, move: 0.88, pause: 1_300 },
  browse: { feed: 1, watch: 1, travel: 55, pace: 26, move: 0.58, pause: 2_300 },
  root:   { feed: 1.25, watch: 0.85, travel: 38, pace: 18, move: 0.65, pause: 2_900 },
};
const HABIT: Record<QuarrySpecies, keyof typeof HABITS> = {
  rabbit: "dart", squirrel: "dart", turkey: "peck", pheasant: "peck",
  fox: "prowl", coyote: "prowl", deer: "browse", elk: "browse",
  raccoon: "root", boar: "root", bear: "root",
};

export const CALL_REACTION_MS = 280;

/** A whistle trades the rest of the wait for one brief, predictable stop. */
export function aimDeadline(p: ShotParams, callMs?: number): number {
  if (callMs === undefined) return AIM_WINDOW_MS;
  const pause = HABITS[HABIT[p.species]].pause;
  return Math.min(AIM_WINDOW_MS, callMs + CALL_REACTION_MS + 1_000 + pause / 2);
}

/** A raised head normally precedes a move. Sometimes it just listens and feeds
 * again. It turns during the look so a player can see which way to lead. */
export function quarryBeats(p: ShotParams): Beat[] {
  const random = mulberry32((Math.trunc(p.seed) ^ 0x51ab1e) >>> 0);
  const span = STATURE[p.species].span;
  const habit = HABITS[HABIT[p.species]];
  const calm = near(p);
  const beats: Beat[] = [];
  let at = 0;
  let x = (random() - 0.5) * 240 * span;
  let facing: 1 | -1 = random() < 0.5 ? 1 : -1;
  facing = p.approach?.facing ?? facing;
  const add = (act: Beat["act"], ms: number, to = x) => {
    beats.push({ act, from: at, to: at + ms, x0: x, x1: to, facing });
    at += ms;
    x = to;
  };
  // Keep a stride or raised head across the cut. Frame the shot with
  // room ahead of a moving animal instead of making it turn at the edge.
  const opening = p.approach?.opening ?? (calm < 0.45 ? "look" : "graze");
  if (opening !== "graze") {
    const distance = habit.travel * (0.6 + random() * 0.4) * span;
    if (p.approach) x = clamp(x + facing * distance, -170 * span, 170 * span) - facing * distance;
    else if (Math.abs(x + facing * distance) > 170 * span) facing = facing === 1 ? -1 : 1;
    if (opening === "look") add("look", 850 + habit.watch * random() * 700);
    add("walk", distance / (habit.pace * span) * 1_000, x + facing * distance);
  }
  while (at < AIM_WINDOW_MS) {
    const feed = habit.feed * (mix(1_500, 2_500, calm) + random() * 1_300);
    const firstFeed = calm < 0.45 ? 600 : 1_500 + feed * 0.55;
    add("graze", at === 0 ? firstFeed : feed);
    if (at >= AIM_WINDOW_MS) break;
    const move = random() < habit.move - 0.18 * calm;
    const far = habit.travel * (0.65 + random() * 0.7) * span;
    if (move && Math.abs(x + facing * far) > 170 * span) facing = facing === 1 ? -1 : 1;
    add("look", habit.watch * (mix(1_500, 1_000, calm) + random() * 700));
    if (move && at < AIM_WINDOW_MS) add("walk", far / (habit.pace * span) * 1_000, x + facing * far);
  }
  return beats;
}

/** Heads take a moment to come up and go down. */
const HEAD_MS = 320;

/**
 * The animal at `ms`. `startledMs` is when an arrow went past it, or null.
 * `beats` is `quarryBeats(p)`, passed in so a frame does not work it out again.
 */
export function quarryAt(p: ShotParams, beats: readonly Beat[], ms: number, startledMs: number | null, callMs?: number): QuarryAt {
  if (startledMs !== null && ms >= startledMs) {
    const was = quarryAt(p, beats, startledMs, null, callMs);
    const away = was.x > 0 ? -1 : 1;
    const span = STATURE[p.species].span;
    const since = ms - startledMs;
    const landed = was.x + away * 90 * span;
    if (since < STARTLE_MS) {
      const t = since / STARTLE_MS;
      return { act: "startle", x: mix(was.x, landed, t), facing: away, through: t, head: 1 };
    }
    const listening = since - STARTLE_MS;
    if (listening < SECOND_CHANCE_MS) {
      const pause = HABITS[HABIT[p.species]].pause;
      if (listening < pause) return { act: "listen", x: landed, facing: away, through: listening / pause, head: 1 };
      const t = (listening - pause) / (SECOND_CHANCE_MS - pause);
      return { act: "walk", x: landed + away * 34 * span * smoothstep(t), facing: away, through: t, head: 1 };
    }
    return { act: "gone", x: landed + away * (34 + (listening - SECOND_CHANCE_MS) * 0.22) * span, facing: away, through: ((listening - SECOND_CHANCE_MS) / 480) % 1, head: 1 };
  }
  if (callMs !== undefined && ms >= callMs + CALL_REACTION_MS && callMs + CALL_REACTION_MS < AIM_WINDOW_MS) {
    const stop = callMs + CALL_REACTION_MS;
    const was = quarryAt(p, beats, stop, null);
    const deadline = aimDeadline(p, callMs);
    const elapsed = ms - deadline;
    if (elapsed > 0) {
      return { act: "gone", x: was.x + was.facing * elapsed * 0.22 * STATURE[p.species].span, facing: was.facing, through: (elapsed / 480) % 1, head: 1 };
    }
    return { act: "listen", x: was.x, facing: was.facing, through: (ms - stop) / (deadline - stop), head: mix(was.head, 1, smoothstep(clamp((ms - stop) / 180, 0, 1))) };
  }
  if (ms > AIM_WINDOW_MS) {
    // Leave from where it actually was, even halfway through a stride.
    const end = quarryAt(p, beats, AIM_WINDOW_MS, null);
    const elapsed = ms - AIM_WINDOW_MS;
    return { act: "gone", x: end.x + end.facing * elapsed * 0.08 * STATURE[p.species].span, facing: end.facing, through: (elapsed / 900) % 1, head: 0.72 };
  }
  for (let i = 0; i < beats.length; i++) {
    const beat = beats[i];
    if (ms >= beat.to && i < beats.length - 1) continue;
    const through = clamp((ms - beat.from) / (beat.to - beat.from), 0, 1);
    const want = beat.act === "graze" ? 0 : beat.act === "look" ? 1 : 0.72;
    const before = beats[i - 1]?.act;
    const had = before === undefined ? want : before === "graze" ? 0 : before === "look" ? 1 : 0.72;
    const head = mix(had, want, clamp((ms - beat.from) / HEAD_MS, 0, 1));
    // Hops start and stop sharply. A longer stride holds a steady pace.
    const travel = beat.act === "walk" && HABIT[p.species] === "dart" ? smoothstep(through) : through;
    return { act: beat.act, x: mix(beat.x0, beat.x1, travel), facing: beat.facing, through, head };
  }
  return { act: "gone", x: 0, facing: 1, through: 0, head: 1 };
}

/* ------------------------------------------------------------------ */
/* The rifle                                                           */
/* ------------------------------------------------------------------ */

export function breathMsFor(level: number): number {
  return BREATH_BASE_MS + BREATH_PER_LEVEL_MS * clampLevel(level);
}

/** Breath left on a hold: 1 at first, 0 when it runs out. */
export function breathAt(heldMs: number, level: number): number {
  return clamp(1 - (heldMs - SETTLE_MS) / breathMsFor(level), 0, 1);
}

/** The shake, before it is scaled: all of it while breathing, little on a held breath, worse once it is spent. */
export function shakeAt(heldMs: number, level: number): number {
  if (heldMs <= 0) return 1;
  if (heldMs < SETTLE_MS) return mix(1, STEADY, heldMs / SETTLE_MS);
  const over = heldMs - SETTLE_MS - breathMsFor(level);
  return over <= 0 ? STEADY : mix(STEADY, 1.8, clamp(over / WOBBLE_RAMP_MS, 0, 1));
}

/** Where the crosshair really is, off where he is holding it. The slow part is his breathing. */
export function swayAt(p: ShotParams, ms: number, heldMs: number): { x: number; y: number } {
  const random = mulberry32((Math.trunc(p.seed) ^ 0x5a17) >>> 0);
  const [a, b, c, d] = [random(), random(), random(), random()].map((v) => v * Math.PI * 2);
  const t = ms / 1_000;
  // The scope's grows with range, so it wanders by the same amount on screen however far off the animal is.
  const wander = p.weapon === "bow" ? BOW_WANDER : 9 * (rangeFor(p) / 150);
  const size = wander * mix(1.15, 0.8, near(p)) * (1 - 0.035 * clampLevel(p.level)) * (p.assist ? 0.55 : 1) * shakeAt(heldMs, p.level);
  return {
    x: size * (0.6 * Math.sin(1.1 * t + a) + 0.18 * Math.sin(5.3 * t + b)),
    y: size * (0.8 * Math.sin(1.55 * t + c) + 0.14 * Math.sin(7.1 * t + d)),
  };
}

export { windFor };

/** How far off the animal stands. A good stalk is a nearer one, and a rabbit is shot closer than a deer. */
export function rangeFor(p: ShotParams): number {
  const random = mulberry32((Math.trunc(p.seed) ^ 0x4a4e) >>> 0);
  if (p.weapon === "bow") return Math.round((mix(44, 22, near(p)) + (random() - 0.5) * 6) * STATURE[p.species].range);
  const yards = mix(215, 90, near(p)) + (random() - 0.5) * 30;
  return Math.round((yards * STATURE[p.species].range) / 5) * 5;
}

/** How far the bullet falls below the crosshair by `yards`. Also where the reticle's marks sit. */
export function dropAt(weapon: HuntingWeapon, yards: number): number {
  return (BALLISTICS[weapon].drop * Math.max(0, yards - BALLISTICS[weapon].zero)) / 100;
}

/** From the trigger to the animal. */
export function flightMsFor(p: ShotParams): number {
  return Math.round(rangeFor(p) * BALLISTICS[p.weapon].speed);
}

/** How far a wind of `wind` (-1 to 1) carries the bullet by `yards`. Also where the reticle's wind marks sit. */
export function driftAt(weapon: HuntingWeapon, wind: number, yards: number): number {
  return (wind * BALLISTICS[weapon].drift * yards) / 100;
}

/** How far the wind carries a bullet by the time it arrives. */
export function driftFor(p: ShotParams, releaseMs: number): number {
  return driftAt(p.weapon, windFor(p.seed, releaseMs, p.approach?.bearing), rangeFor(p));
}

/** The drawing that shows what it is doing, for every moment it can be hit. */
export function frameFor(at: QuarryAt, ms: number): string {
  if (at.act === "walk" || at.act === "gone") return `walk${Math.floor(ms / 190) % 4}`;
  if (at.head >= 0.65) return "graze0";
  if (at.head >= 0.3) return "graze1";
  return Math.floor(ms / 520) % 2 === 0 ? "graze2" : "graze3";
}

export function resolveArrow(p: ShotParams, beats: readonly Beat[], arrow: Arrow, startledMs: number | null, callMs = arrow.callMs): ArrowResult {
  const held = arrow.releaseMs - arrow.pressMs;
  const sway = swayAt(p, arrow.releaseMs, held);
  const arriveMs = arrow.releaseMs + flightMsFor(p);
  const x = arrow.x + sway.x + driftFor(p, arrow.releaseMs);
  const y = arrow.y + sway.y - dropAt(p.weapon, rangeFor(p));
  const at = quarryAt(p, beats, arriveMs, startledMs, callMs);
  // Once it leaves, even a perfectly placed shot misses. A direction would
  // tell the player to change their aim when only an earlier shot could land.
  if (at.act === "gone") return { x, y, arriveMs, zone: "miss", accuracy: 0, miss: "late", part: null, spot: null };
  const kind = spriteOf(p);
  const frame = frameFor(at, arriveMs);
  // Forward of the animal's middle, whichever way it faces.
  const along = (x - at.x) * at.facing;
  const landed = { x, y, arriveMs, miss: null };
  if (at.act !== "startle" && solid(kind, frame, along, y)) {
    const part = partAt(kind, along, y, growOf(p));
    const spot = { kind, frame, x: along, y };
    if (part === "heart") return { ...landed, zone: p.assist ? "clean" : "prime", accuracy: Math.round(100 - 10 * within(heartFor(p), along, y)), part, spot };
    if (part === "lungs") return { ...landed, zone: "clean", accuracy: Math.round(90 - 30 * within(markFor(p), along, y)), part, spot };
    if (part === "spine") return { ...landed, zone: "clean", accuracy: 60, part, spot };
    return { ...landed, zone: "bad", accuracy: 0, part, spot };
  }
  const mark = markFor(p);
  const dx = along - mark.x;
  const dy = y - mark.y;
  const miss: Miss = Math.abs(dx / mark.rx) > Math.abs(dy / mark.ry) ? (dx > 0 ? "ahead" : "behind") : dy > 0 ? "high" : "low";
  return { ...landed, zone: "miss", accuracy: 0, miss, part: null, spot: null };
}

/* ------------------------------------------------------------------ */
/* The whole shot, as the server replays it                            */
/* ------------------------------------------------------------------ */

export interface ShotResult {
  readonly zone: ShotZone;
  /** 0 to 100. Nothing for a miss or a foul. */
  readonly score: number;
  readonly miss: Miss | null;
  readonly foul: ShotFoul | null;
}

const SECOND_ARROW_COST = 20;
/** The clearing is this wide and tall, so the crosshair stops here and an aim past it is refused. */
export const AIM_REACH = 340;
/** A shot on a hunt begun less than this long ago is refused, so the trigger waits it out. */
export const HUNT_MIN_STALK_MS = 2_000;

/** Why these shots are not ones a pair of hands fired, or null. */
export function arrowsProblem(p: ShotParams, arrows: readonly Arrow[]): string | null {
  if (arrows.length === 0 || arrows.length > MAX_ARROWS) return "That shot doesn't add up.";
  const a = p.approach;
  if (a && (!Number.isInteger(a.bearing) || a.bearing < 0 || a.bearing >= DIRECTIONS ||
      (a.facing !== -1 && a.facing !== 1) || !["walk", "look", "graze"].includes(a.opening))) return "That approach doesn't add up.";
  let earliest = RAISE_MS;
  for (const [index, { pressMs, releaseMs, x, y, callMs }] of arrows.entries()) {
    if (callMs !== undefined && (index !== 0 || !Number.isInteger(callMs) || callMs < 0 || callMs > releaseMs || callMs + CALL_REACTION_MS >= AIM_WINDOW_MS)) return "That whistle doesn't add up.";
    if (![pressMs, releaseMs, x, y].every(Number.isFinite)) return "That shot doesn't add up.";
    if (pressMs < 0 || pressMs > releaseMs || releaseMs < earliest) return "That shot came too fast.";
    if (p.weapon === "bow" && releaseMs - pressMs < DRAW_MS) return "That shot came too fast.";
    if (releaseMs > AIM_WINDOW_MS + SECOND_CHANCE_MS + 2_000) return "That shot took too long.";
    if (Math.abs(x) > AIM_REACH || Math.abs(y) > AIM_REACH) return "That shot doesn't add up.";
    earliest = releaseMs + BOLT_MS;
  }
  return null;
}

/** Plays the shots out. The first one to land ends it. */
export function resolveArrows(p: ShotParams, arrows: readonly Arrow[]): ShotResult {
  const beats = quarryBeats(p);
  let startled: number | null = null;
  let last: ArrowResult | null = null;
  for (const [i, arrow] of arrows.entries()) {
    last = resolveArrow(p, beats, arrow, startled, arrows[0].callMs);
    if (last.zone !== "miss") {
      const foul: ShotFoul | null = p.young ? "young" : last.zone === "bad" ? "wounded" : null;
      const { zone, part, spot } = last;
      return { zone, score: foul ? 0 : Math.max(1, last.accuracy - i * SECOND_ARROW_COST), miss: null, foul, part, spot };
    }
    // A shot that arrived after it left cannot startle it back into view.
    if (last.miss === "late") break;
    startled ??= last.arriveMs;
  }
  return { zone: "miss", score: 0, miss: last?.miss ?? null, foul: null, part: null, spot: null };
}
