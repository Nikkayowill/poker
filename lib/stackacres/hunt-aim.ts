/**
 * The shot: a breath-and-aim ring.
 *
 * Once the stalk has the farmer in bow range of a grown animal and it has
 * not noticed him, tapping it opens a ring that closes in on the animal and
 * sways. Holding steadies the breath and calms the sway; letting go in the
 * green band takes a clean shot. Letting go in the red aborts. The shot is
 * never fired, nothing is wounded, and the animal is spooked.
 *
 * Pure and renderer-free, the same split ./fishing-gauge.ts keeps against its
 * Phaser scene. It is also DETERMINISTIC: the ring's radius at any moment is
 * a function of the attempt's seed, the time since the ring opened and when
 * the hold began, so the server replays a reported release and reaches the
 * same answer the player saw. The client reports inputs, never outcomes.
 *
 * Difficulty comes from the SIZE of the green band, not from how fast the
 * ring closes: a ring that speeds up as it shrinks punishes touch players
 * for reading the screen. The ring speed is one constant. Hunting skill
 * widens the band a little, steadies the sway and lengthens the breath.
 * Assist mode widens it a lot and gives up the prime cut.
 */

import { mulberry32 } from "@/lib/seeded-random";
import type { QuarrySpecies, ShotQuality } from "./hunting";

/** How long the ring takes to close from the edge to the animal. */
export const AIM_CLOSE_MS = 4200;

/** The shortest a ring may be open before a release counts. */
export const MIN_AIM_MS = 500;

/** The shortest hold a reported hold may have. */
export const MIN_HOLD_MS = 150;

/** A ring left to close is let go this long after it reaches the animal. */
export const AIM_LATE_GRACE_MS = 250;

/** The ring radius the green band is centred on, as a share of the starting radius. */
export const AIM_TARGET_RADIUS = 0.26;

/** Green band half-width, in the same units, by species. */
const BAND_HALF: Readonly<Record<QuarrySpecies, number>> = {
  rabbit: 0.09,
  deer: 0.07,
  boar: 0.055,
};

/** Half-width each Hunting level adds. */
export const BAND_PER_LEVEL = 0.004;

/** How much wider assist mode makes the band. */
export const ASSIST_BAND_SCALE = 1.5;

/** The share of the band, from its centre, that counts as a prime shot. */
export const PRIME_BASE_SHARE = 0.35;
export const PRIME_PER_LEVEL = 0.03;

/** Sway, in ring-radius units, before any steadying. */
export const SWAY_AMPLITUDE = 0.09;
/** Each Hunting level takes this share off the sway. */
export const SWAY_SKILL_RELIEF = 0.03;
/** What a held breath multiplies the sway by. */
export const STEADY_FACTOR = 0.2;
/** What a breath held too long multiplies it by. */
export const WOBBLE_FACTOR = 1.8;
/** A held breath takes this long to settle the sway. */
export const SETTLE_MS = 350;
/** A spent breath takes this long to reach the full wobble. */
export const WOBBLE_RAMP_MS = 900;

/** How long a breath lasts, before Hunting skill. */
export const BREATH_BASE_MS = 1800;
export const BREATH_PER_LEVEL_MS = 160;

export interface AimParams {
  readonly species: QuarrySpecies;
  /** Hunting level, 0 to 10. */
  readonly level: number;
  readonly assist: boolean;
  /** Fixes the sway's phase so the server and the browser draw the same wave. */
  readonly seed: number;
}

export interface AimInput {
  /** Milliseconds after the ring opened that the finger came up. */
  readonly releaseMs: number;
  /** Milliseconds after the ring opened that the hold began, or null if never held. */
  readonly holdStartMs: number | null;
}

export type AimZone = "prime" | "clean" | "early" | "late";

export type AimResult =
  | { readonly ok: true; readonly zone: AimZone; readonly radius: number; readonly quality: ShotQuality | null }
  | { readonly ok: false; readonly reason: string };

function clampLevel(level: number): number {
  return Math.max(0, Math.min(10, Number.isFinite(level) ? Math.trunc(level) : 0));
}

export function breathMsFor(level: number): number {
  return BREATH_BASE_MS + BREATH_PER_LEVEL_MS * clampLevel(level);
}

/** Half the width of the green band. */
export function bandHalfWidth(params: AimParams): number {
  const base = BAND_HALF[params.species] + BAND_PER_LEVEL * clampLevel(params.level);
  return params.assist ? base * ASSIST_BAND_SCALE : base;
}

/** The share of the band that is prime. Assist mode has none. */
export function primeShare(params: AimParams): number {
  if (params.assist) return 0;
  return Math.min(0.7, PRIME_BASE_SHARE + PRIME_PER_LEVEL * clampLevel(params.level));
}

/** The ring's radius with no sway: 1 at the edge, 0 on the animal. */
export function baseRadiusAt(ms: number): number {
  return Math.max(0, 1 - ms / AIM_CLOSE_MS);
}

/** When the ring is at the centre of the green band. */
export function sweetSpotMs(): number {
  return Math.round((1 - AIM_TARGET_RADIUS) * AIM_CLOSE_MS);
}

/** What the sway is multiplied by `ms` into the ring, given when the hold began. */
export function swayFactor(ms: number, holdStartMs: number | null, level: number): number {
  if (holdStartMs === null || ms <= holdStartMs) return 1;
  const held = ms - holdStartMs;
  if (held < SETTLE_MS) return 1 + (STEADY_FACTOR - 1) * (held / SETTLE_MS);
  const breath = breathMsFor(level);
  if (held <= breath) return STEADY_FACTOR;
  const over = Math.min(1, (held - breath) / WOBBLE_RAMP_MS);
  return STEADY_FACTOR + (WOBBLE_FACTOR - STEADY_FACTOR) * over;
}

/** Breath left, 1 when it has just been caught and 0 when it is spent. 1 when not held. */
export function breathLeft(ms: number, holdStartMs: number | null, level: number): number {
  if (holdStartMs === null || ms <= holdStartMs) return 1;
  return Math.max(0, 1 - (ms - holdStartMs) / breathMsFor(level));
}

function phases(seed: number): [number, number] {
  const random = mulberry32(Math.trunc(seed) >>> 0);
  return [random() * Math.PI * 2, random() * Math.PI * 2];
}

/** The sway offset at `ms`, in ring-radius units. */
export function swayOffset(params: AimParams, ms: number, holdStartMs: number | null): number {
  const [a, b] = phases(params.seed);
  const t = ms / 1000;
  const wave = 0.7 * Math.sin(2 * Math.PI * 0.9 * t + a) + 0.3 * Math.sin(2 * Math.PI * 2.1 * t + b);
  const relief = 1 - SWAY_SKILL_RELIEF * clampLevel(params.level);
  return SWAY_AMPLITUDE * relief * swayFactor(ms, holdStartMs, params.level) * wave;
}

/** The ring radius a player sees at `ms`, sway included. */
export function ringRadiusAt(params: AimParams, ms: number, holdStartMs: number | null): number {
  return Math.max(0, baseRadiusAt(ms) + swayOffset(params, ms, holdStartMs));
}

/** Whether a reported input is one a hand could have made. */
export function aimInputProblem(input: AimInput): string | null {
  const { releaseMs, holdStartMs } = input;
  if (!Number.isFinite(releaseMs) || releaseMs < MIN_AIM_MS) return "That shot came too fast.";
  if (releaseMs > AIM_CLOSE_MS + AIM_LATE_GRACE_MS + 1_000) return "That shot took too long.";
  if (holdStartMs !== null) {
    if (!Number.isFinite(holdStartMs) || holdStartMs < 0) return "That hold doesn't add up.";
    if (releaseMs - holdStartMs < MIN_HOLD_MS) return "That hold was too short.";
  }
  return null;
}

/**
 * Where a release lands. The server calls this with the reported input and
 * the attempt's own parameters; the scene calls it with the same numbers to
 * decide what to show.
 */
export function resolveAim(params: AimParams, input: AimInput): AimResult {
  const problem = aimInputProblem(input);
  if (problem) return { ok: false, reason: problem };
  if (input.releaseMs > AIM_CLOSE_MS + AIM_LATE_GRACE_MS) {
    return { ok: true, zone: "late", radius: 0, quality: null };
  }
  const radius = ringRadiusAt(params, input.releaseMs, input.holdStartMs);
  const half = bandHalfWidth(params);
  const off = radius - AIM_TARGET_RADIUS;
  if (Math.abs(off) > half) {
    return { ok: true, zone: off > 0 ? "early" : "late", radius, quality: null };
  }
  const prime = Math.abs(off) <= half * primeShare(params);
  return { ok: true, zone: prime ? "prime" : "clean", radius, quality: prime ? "prime" : "clean" };
}

/** Whether a zone is a clean harvest. Anything else spooks the animal. */
export function isCleanShot(zone: AimZone): boolean {
  return zone === "prime" || zone === "clean";
}
