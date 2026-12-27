/**
 * The shot: drawing the bow on a live animal.
 *
 * The stalk (./hunt-band.ts) ends with the farmer settling to aim, and the
 * hunt closes in on the animal he picked. It has not stopped living: it feeds,
 * looks up, takes a few steps. He holds to draw, drags to aim, and lets go.
 *
 * Four things move the arrow, and each can be seen and answered:
 *
 * - THE DRAW. Let go early and the arrow drops short.
 * - BREATH. A full draw steadies for a while, then shakes. Wait too long and it
 *   gets worse, not better.
 * - WIND. It pushes the arrow the way the grass leans.
 * - THE ANIMAL. The arrow takes a moment to arrive, so a walking one is led.
 *
 * ETHICAL BY RULE. An arrow lands in the heart (prime), in the lungs (clean) or
 * it goes wide. There is no wounding: anything that is not a clean kill is a
 * miss, and the animal bolts unhurt. One miss leaves one more chance, on an
 * animal that is now listening. Two and it is gone.
 *
 * PURE AND DETERMINISTIC, like the kitchen's rounds (./restaurant-cooking.ts).
 * Where the animal stands at any moment, the shake and the wind all come from
 * the hunt's seed, so the server replays the reported arrows and reaches the
 * answer the player saw. The browser reports what the hands did, never what
 * was hit.
 *
 * Distances are the animal rig's own units (components/arcade/stackacres-td/
 * quarry-rig.ts): a grown deer is about 104 long. x runs along the ground from
 * the middle of the view and y up from the grass.
 */

import { mulberry32 } from "@/lib/seeded-random";
import type { HuntingWeapon, QuarrySpecies, ShotQuality } from "./hunting";

/** From a press to a full draw. */
export const DRAW_MS = 750;
/** Letting go before this eases the string back down: no arrow, no cost. */
export const LET_DOWN_MS = 260;
/** How long the animal gives him before it wanders out of the clearing. */
export const AIM_WINDOW_MS = 16_000;
/** After a miss, the second chance: how long it stands listening before it goes. */
export const SECOND_CHANCE_MS = 5_200;
export const MAX_ARROWS = 2;
/** The bound it takes when an arrow goes past. */
export const STARTLE_MS = 620;

const BREATH_BASE_MS = 2_300;
const BREATH_PER_LEVEL_MS = 170;
const WOBBLE_RAMP_MS = 1_400;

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
}

/** One arrow, as the hands loosed it. */
export interface Arrow {
  /** Ms after the view opened that the finger went down and came up. */
  readonly pressMs: number;
  readonly releaseMs: number;
  /** Where he was aiming, before the shake: rig units. */
  readonly x: number;
  readonly y: number;
}

export type QuarryAct = "graze" | "look" | "walk" | "startle" | "listen" | "gone";

export interface QuarryAt {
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

export type Miss = "high" | "low" | "ahead" | "behind";

export interface ArrowResult {
  readonly zone: ShotQuality | "miss";
  /** Where it arrived. */
  readonly x: number;
  readonly y: number;
  readonly arriveMs: number;
  /** 0 to 100, how near the heart. 0 on a miss. */
  readonly accuracy: number;
  readonly miss: Miss | null;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const clampLevel = (level: number) => clamp(Number.isFinite(level) ? Math.trunc(level) : 0, 0, 10);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const near = (p: ShotParams) => clamp(Number.isFinite(p.stalk) ? p.stalk : 0, 0, 100) / 100;

/* ------------------------------------------------------------------ */
/* The mark                                                            */
/* ------------------------------------------------------------------ */

interface Vitals {
  /** Middle of the heart and lungs, forward of the animal's own middle, and up from its feet. */
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
}

const VITALS: Readonly<Record<QuarrySpecies, Vitals>> = {
  deer: { x: 14, y: 50, rx: 15, ry: 11.5 },
  boar: { x: 14, y: 38, rx: 15, ry: 12 },
  rabbit: { x: 5, y: 16.5, rx: 8.6, ry: 6.8 },
};

/** How far the ground it covers, and everything else measured in rig units, shrinks for a small animal seen closer. */
export const RIG_SPAN: Readonly<Record<QuarrySpecies, number>> = { deer: 1, boar: 1, rabbit: 0.52 };

/** Share of the mark, from its middle, that is the heart. */
export const PRIME_SHARE = 0.42;
const PRIME_PER_LEVEL = 0.015;

export function primeShareFor(p: ShotParams): number {
  return p.assist ? 0 : PRIME_SHARE + PRIME_PER_LEVEL * clampLevel(p.level);
}

/** The clean mark on this animal, from its own middle. */
export function markFor(p: ShotParams): Vitals {
  const v = VITALS[p.species];
  const grow = (p.assist ? 1.45 : 1) * (1 + 0.012 * clampLevel(p.level));
  return { ...v, rx: v.rx * grow, ry: v.ry * grow };
}

/* ------------------------------------------------------------------ */
/* The animal                                                          */
/* ------------------------------------------------------------------ */

/** What the animal does if nobody shoots, from the hunt's seed. */
export function quarryBeats(p: ShotParams): Beat[] {
  const random = mulberry32((Math.trunc(p.seed) ^ 0x51ab1e) >>> 0);
  const span = RIG_SPAN[p.species];
  const beats: Beat[] = [];
  let at = 0;
  let x = (random() - 0.5) * 50 * span;
  let facing: 1 | -1 = random() < 0.5 ? 1 : -1;
  // It is always feeding when the view opens, so the first look is never at a raised head.
  let act: Beat["act"] = "graze";
  // A calmer animal feeds longer between looks and walks less.
  const calm = near(p);
  while (at < AIM_WINDOW_MS) {
    const roll = random();
    let ms: number;
    let to = x;
    if (act === "graze") ms = mix(1_500, 2_500, calm) + roll * 1_300;
    else if (act === "look") ms = mix(1_500, 1_000, calm) + roll * 700;
    else {
      const far = (34 + roll * 42) * span;
      // Turns back rather than walk out of the clearing.
      if (Math.abs(x + facing * far) > 88 * span) facing = facing === 1 ? -1 : 1;
      to = x + facing * far;
      ms = (Math.abs(to - x) / (38 * span)) * 1_000;
    }
    beats.push({ act, from: at, to: at + ms, x0: x, x1: to, facing });
    at += ms;
    x = to;
    const next = random();
    act = act === "graze" ? (next < mix(0.6, 0.45, calm) ? "look" : "walk") : act === "look" ? (next < 0.7 ? "graze" : "walk") : "graze";
  }
  return beats;
}

/** Heads take a moment to come up and go down. */
const HEAD_MS = 320;

/**
 * The animal at `ms`. `startledMs` is when an arrow went past it, or null.
 * `beats` is `quarryBeats(p)`, passed in so a frame does not work it out again.
 */
export function quarryAt(p: ShotParams, beats: readonly Beat[], ms: number, startledMs: number | null): QuarryAt {
  if (startledMs !== null && ms >= startledMs) {
    const was = quarryAt(p, beats, startledMs, null);
    const away = was.x > 0 ? -1 : 1;
    const span = RIG_SPAN[p.species];
    const since = ms - startledMs;
    const landed = was.x + away * 84 * span;
    if (since < STARTLE_MS) {
      const t = since / STARTLE_MS;
      return { act: "startle", x: mix(was.x, landed, t), facing: away, through: t, head: 1 };
    }
    const listening = since - STARTLE_MS;
    if (listening < SECOND_CHANCE_MS) {
      // It creeps on a little as it listens, so the second arrow still has to be led.
      const t = listening / SECOND_CHANCE_MS;
      return { act: "listen", x: landed + away * 26 * span * t, facing: away, through: t, head: 1 };
    }
    return { act: "gone", x: landed + away * (26 + (listening - SECOND_CHANCE_MS) * 0.22) * span, facing: away, through: ((listening - SECOND_CHANCE_MS) / 480) % 1, head: 1 };
  }
  for (let i = 0; i < beats.length; i++) {
    const beat = beats[i];
    if (ms >= beat.to && i < beats.length - 1) continue;
    const through = clamp((ms - beat.from) / (beat.to - beat.from), 0, 1);
    const want = beat.act === "graze" ? 0 : beat.act === "look" ? 1 : 0.72;
    const before = beats[i - 1]?.act;
    const had = before === undefined || before === "graze" ? 0 : before === "look" ? 1 : 0.72;
    const head = mix(had, want, clamp((ms - beat.from) / HEAD_MS, 0, 1));
    if (ms > AIM_WINDOW_MS) {
      const span = RIG_SPAN[p.species];
      return { act: "gone", x: beat.x1 + beat.facing * (ms - AIM_WINDOW_MS) * 0.08 * span, facing: beat.facing, through: ((ms - AIM_WINDOW_MS) / 900) % 1, head: 0.72 };
    }
    return { act: beat.act, x: mix(beat.x0, beat.x1, through), facing: beat.facing, through, head };
  }
  return { act: "gone", x: 0, facing: 1, through: 0, head: 1 };
}

/* ------------------------------------------------------------------ */
/* The bow                                                             */
/* ------------------------------------------------------------------ */

/** How far the string is back, 0 to 1. */
export function drawAt(heldMs: number): number {
  const t = clamp(heldMs / DRAW_MS, 0, 1);
  return 1 - (1 - t) * (1 - t);
}

export function breathMsFor(level: number): number {
  return BREATH_BASE_MS + BREATH_PER_LEVEL_MS * clampLevel(level);
}

/** Breath left once the draw is full: 1 at first, 0 when the arms start to go. */
export function breathAt(heldMs: number, level: number): number {
  return clamp(1 - (heldMs - DRAW_MS) / breathMsFor(level), 0, 1);
}

/** The shake, before it is scaled: settling as the draw fills, still on a full breath, growing once it is spent. */
export function shakeAt(heldMs: number, level: number): number {
  const drawn = drawAt(heldMs);
  const settled = mix(1, 0.22, drawn);
  const over = heldMs - DRAW_MS - breathMsFor(level);
  return over <= 0 ? settled : mix(0.22, 1.7, clamp(over / WOBBLE_RAMP_MS, 0, 1));
}

/** Where the arrowhead really points, off where he is aiming. */
export function swayAt(p: ShotParams, ms: number, heldMs: number): { x: number; y: number } {
  const random = mulberry32((Math.trunc(p.seed) ^ 0x5a17) >>> 0);
  const [a, b, c, d] = [random(), random(), random(), random()].map((v) => v * Math.PI * 2);
  const t = ms / 1_000;
  const size =
    15 * mix(1.15, 0.72, near(p)) * (1 - 0.035 * clampLevel(p.level)) * (p.assist ? 0.55 : 1) * shakeAt(heldMs, p.level) * RIG_SPAN[p.species];
  return {
    x: size * (0.72 * Math.sin(2.6 * t + a) + 0.28 * Math.sin(6.9 * t + b)),
    y: size * 0.8 * (0.7 * Math.sin(3.4 * t + c) + 0.3 * Math.sin(8.3 * t + d)),
  };
}

/** The wind in this clearing, -1 (hard to the left) to 1. Never dead calm, so there is always something to read. */
export function windFor(seed: number): number {
  const random = mulberry32((Math.trunc(seed) ^ 0x71d) >>> 0);
  const strength = 0.2 + random() * 0.8;
  return random() < 0.5 ? -strength : strength;
}

/** From the string to the animal. */
export function flightMsFor(p: ShotParams): number {
  return Math.round(mix(470, 270, near(p)) * (p.weapon === "longbow" ? 0.78 : 1));
}

/** How far the wind carries an arrow by the time it arrives. */
export function driftFor(p: ShotParams): number {
  return windFor(p.seed) * mix(17, 7, near(p)) * (p.weapon === "longbow" ? 0.8 : 1) * RIG_SPAN[p.species];
}

/** Where one arrow goes, and what it finds there. */
export function resolveArrow(p: ShotParams, beats: readonly Beat[], arrow: Arrow, startledMs: number | null): ArrowResult {
  const held = arrow.releaseMs - arrow.pressMs;
  const span = RIG_SPAN[p.species];
  const sway = swayAt(p, arrow.releaseMs, held);
  const arriveMs = arrow.releaseMs + flightMsFor(p);
  const x = arrow.x + sway.x + driftFor(p);
  const y = arrow.y + sway.y - (1 - drawAt(held)) * 60 * span;
  const at = quarryAt(p, beats, arriveMs, startledMs);
  const mark = markFor(p);
  const dx = (x - (at.x + mark.x * at.facing)) * at.facing;
  const dy = y - mark.y;
  const off = Math.hypot(dx / mark.rx, dy / mark.ry);
  if (off <= 1 && at.act !== "gone" && at.act !== "startle") {
    const zone: ShotQuality = off < primeShareFor(p) ? "prime" : "clean";
    return { zone, x, y, arriveMs, accuracy: Math.round(100 - 45 * off), miss: null };
  }
  const miss: Miss = Math.abs(dx / mark.rx) > Math.abs(dy / mark.ry) ? (dx > 0 ? "ahead" : "behind") : dy > 0 ? "high" : "low";
  return { zone: "miss", x, y, arriveMs, accuracy: 0, miss };
}

/* ------------------------------------------------------------------ */
/* The whole shot, as the server replays it                            */
/* ------------------------------------------------------------------ */

export interface ShotResult {
  readonly zone: ShotQuality | "miss";
  /** 0 to 100. A second arrow is worth less than a first. */
  readonly score: number;
  readonly miss: Miss | null;
}

const SECOND_ARROW_COST = 20;
/** The view is this wide and tall, so an aim outside it is not one a finger made. */
const AIM_REACH = 260;

/** Why these arrows are not ones a pair of hands loosed, or null. */
export function arrowsProblem(p: ShotParams, arrows: readonly Arrow[]): string | null {
  if (arrows.length === 0 || arrows.length > MAX_ARROWS) return "That shot doesn't add up.";
  let earliest = 0;
  for (const { pressMs, releaseMs, x, y } of arrows) {
    if (![pressMs, releaseMs, x, y].every(Number.isFinite)) return "That shot doesn't add up.";
    if (pressMs < earliest || releaseMs - pressMs < LET_DOWN_MS) return "That shot came too fast.";
    if (releaseMs > AIM_WINDOW_MS + SECOND_CHANCE_MS + 2_000) return "That shot took too long.";
    if (Math.abs(x) > AIM_REACH || Math.abs(y) > AIM_REACH) return "That shot doesn't add up.";
    earliest = releaseMs + flightMsFor(p);
  }
  return null;
}

/** Plays the arrows out. The first one to land ends it. */
export function resolveArrows(p: ShotParams, arrows: readonly Arrow[]): ShotResult {
  const beats = quarryBeats(p);
  let startled: number | null = null;
  let last: ArrowResult | null = null;
  for (const [i, arrow] of arrows.entries()) {
    last = resolveArrow(p, beats, arrow, startled);
    if (last.zone !== "miss") return { zone: last.zone, score: Math.max(1, last.accuracy - i * SECOND_ARROW_COST), miss: null };
    startled ??= last.arriveMs;
  }
  return { zone: "miss", score: 0, miss: last?.miss ?? null };
}

export const MISS_WORDS: Readonly<Record<Miss, string>> = {
  high: "Over its back.",
  low: "Fell short.",
  ahead: "In front of it.",
  behind: "Behind it. Lead it a little.",
};

/* ------------------------------------------------------------------ */
/* The verdict                                                         */
/* ------------------------------------------------------------------ */

/** The hunt's one number: the approach and the arrow, the arrow counting for more. */
export function huntScore(stalk: number, shot: number): number {
  return Math.round(clamp(stalk, 0, 100) * 0.4 + clamp(shot, 0, 100) * 0.6);
}
