/** The shot: a breath-and-aim ring. The client reports inputs, never outcomes, and the server scores them. */

import { mulberry32 } from "@/lib/seeded-random";
import type { QuarrySpecies, ShotQuality } from "./hunting";

export const AIM_CLOSE_MS = 4200;

export const MIN_AIM_MS = 500;

export const MIN_HOLD_MS = 150;

export const AIM_LATE_GRACE_MS = 250;

export const AIM_TARGET_RADIUS = 0.26;

const BAND_HALF: Readonly<Record<QuarrySpecies, number>> = {
  rabbit: 0.09,
  deer: 0.07,
  boar: 0.055,
};

export const BAND_PER_LEVEL = 0.004;

export const ASSIST_BAND_SCALE = 1.5;

export const PRIME_BASE_SHARE = 0.35;
export const PRIME_PER_LEVEL = 0.03;

export const SWAY_AMPLITUDE = 0.09;
export const SWAY_SKILL_RELIEF = 0.03;
export const STEADY_FACTOR = 0.2;
export const WOBBLE_FACTOR = 1.8;
export const SETTLE_MS = 350;
export const WOBBLE_RAMP_MS = 900;

export const BREATH_BASE_MS = 1800;
export const BREATH_PER_LEVEL_MS = 160;

export interface AimParams {
  readonly species: QuarrySpecies;
  readonly level: number;
  readonly assist: boolean;
  readonly seed: number;
}

export interface AimInput {
  readonly releaseMs: number;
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

export function bandHalfWidth(params: AimParams): number {
  const base = BAND_HALF[params.species] + BAND_PER_LEVEL * clampLevel(params.level);
  return params.assist ? base * ASSIST_BAND_SCALE : base;
}

export function primeShare(params: AimParams): number {
  if (params.assist) return 0;
  return Math.min(0.7, PRIME_BASE_SHARE + PRIME_PER_LEVEL * clampLevel(params.level));
}

export function baseRadiusAt(ms: number): number {
  return Math.max(0, 1 - ms / AIM_CLOSE_MS);
}

export function sweetSpotMs(): number {
  return Math.round((1 - AIM_TARGET_RADIUS) * AIM_CLOSE_MS);
}

export function swayFactor(ms: number, holdStartMs: number | null, level: number): number {
  if (holdStartMs === null || ms <= holdStartMs) return 1;
  const held = ms - holdStartMs;
  if (held < SETTLE_MS) return 1 + (STEADY_FACTOR - 1) * (held / SETTLE_MS);
  const breath = breathMsFor(level);
  if (held <= breath) return STEADY_FACTOR;
  const over = Math.min(1, (held - breath) / WOBBLE_RAMP_MS);
  return STEADY_FACTOR + (WOBBLE_FACTOR - STEADY_FACTOR) * over;
}

export function breathLeft(ms: number, holdStartMs: number | null, level: number): number {
  if (holdStartMs === null || ms <= holdStartMs) return 1;
  return Math.max(0, 1 - (ms - holdStartMs) / breathMsFor(level));
}

function phases(seed: number): [number, number] {
  const random = mulberry32(Math.trunc(seed) >>> 0);
  return [random() * Math.PI * 2, random() * Math.PI * 2];
}

export function swayOffset(params: AimParams, ms: number, holdStartMs: number | null): number {
  const [a, b] = phases(params.seed);
  const t = ms / 1000;
  const wave = 0.7 * Math.sin(2 * Math.PI * 0.9 * t + a) + 0.3 * Math.sin(2 * Math.PI * 2.1 * t + b);
  const relief = 1 - SWAY_SKILL_RELIEF * clampLevel(params.level);
  return SWAY_AMPLITUDE * relief * swayFactor(ms, holdStartMs, params.level) * wave;
}

export function ringRadiusAt(params: AimParams, ms: number, holdStartMs: number | null): number {
  return Math.max(0, baseRadiusAt(ms) + swayOffset(params, ms, holdStartMs));
}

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

export function isCleanShot(zone: AimZone): boolean {
  return zone === "prime" || zone === "clean";
}
