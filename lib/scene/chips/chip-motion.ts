import { clamp, type FlightVariance } from "./chip-spec";

export interface SpringFeel {
  overshoot: number;
  decay: number;
}

export const FEEL_SETTLE: SpringFeel = { overshoot: 0.06, decay: 7.0 };

export const FEEL_THROW: SpringFeel = { overshoot: 0.12, decay: 7.2 };

export const FEEL_PUSH: SpringFeel = { overshoot: 0.03, decay: 8.0 };

export const FEEL_DROP: SpringFeel = { overshoot: 0.05, decay: 7.5 };

export function springCurve(t: number, feel: SpringFeel = FEEL_SETTLE): number {
  if (!Number.isFinite(t) || t <= 0) return 0;
  if (t >= 1) return 1;
  const overshoot = clamp(feel.overshoot, 0.005, 0.5);
  const decay = clamp(feel.decay, 1, 20);
  const omega = (decay * Math.PI) / -Math.log(overshoot);
  return 1 - Math.exp(-decay * t) * (Math.cos(omega * t) + (decay / omega) * Math.sin(omega * t));
}

export const ARC_FRACTION = 0.72;

export function arcLift(t: number): number {
  const local = clamp(t, 0, 1) / ARC_FRACTION;
  if (local >= 1) return 0;
  return Math.sin(Math.PI * Math.pow(local, 0.85));
}

export function hasLanded(t: number): boolean {
  return t >= ARC_FRACTION;
}

export const SQUASH_AMOUNT = 0.04;

export const STRETCH_AMOUNT = 0.02;
const STRETCH_FRACTION = 0.12;

export interface Deformation {
  scaleX: number;
  scaleY: number;
}

const NO_DEFORMATION: Deformation = { scaleX: 1, scaleY: 1 };

export function deformation(t: number): Deformation {
  if (!Number.isFinite(t) || t <= 0 || t >= 1) return NO_DEFORMATION;

  if (t < STRETCH_FRACTION) {
    const amp = Math.sin((Math.PI * t) / STRETCH_FRACTION);
    return { scaleX: 1 - STRETCH_AMOUNT * amp, scaleY: 1 + STRETCH_AMOUNT * amp };
  }

  if (t < ARC_FRACTION) return NO_DEFORMATION;
  const p = clamp((t - ARC_FRACTION) / (1 - ARC_FRACTION), 0, 1);
  const amp = Math.sin(Math.PI * Math.pow(p, 0.6));
  return { scaleX: 1 + SQUASH_AMOUNT * amp, scaleY: 1 - SQUASH_AMOUNT * amp };
}

function driftEnvelope(t: number, phase: number): number {
  const x = clamp(t, 0, 1);
  if (x <= 0 || x >= 1) return 0;
  const p = clamp(phase, 0.1, 0.9);
  return Math.sin(Math.PI * Math.pow(x, Math.log(0.5) / Math.log(p)));
}

export function flightDrift(t: number, variance: FlightVariance): { x: number; y: number } {
  const envelope = driftEnvelope(t, variance.driftPhase);
  return { x: variance.driftXPx * envelope, y: variance.driftYPx * envelope };
}

export function flightRoll(t: number, variance: FlightVariance): number {
  return variance.rollRad * Math.sin(Math.PI * clamp(t, 0, 1));
}

export type ChipMoveKind = "call" | "bet" | "raise" | "all_in" | "sweep" | "payout" | "drop";

export interface MotionProfile {
  /** Launch to parked, in milliseconds. */
  durationMs: number;
  /** Apex of the throw arc, in chip radii. */
  arcPeakRadii: number;
  staggerMs: number;
  feel: SpringFeel;
}

export const MOTION: Record<ChipMoveKind, MotionProfile> = {
  call: { durationMs: 200, arcPeakRadii: 1.6, staggerMs: 18, feel: FEEL_SETTLE },
  bet: { durationMs: 250, arcPeakRadii: 2.2, staggerMs: 18, feel: FEEL_SETTLE },
  raise: { durationMs: 300, arcPeakRadii: 2.6, staggerMs: 18, feel: FEEL_SETTLE },
  all_in: { durationMs: 620, arcPeakRadii: 4.0, staggerMs: 26, feel: FEEL_THROW },
  sweep: { durationMs: 350, arcPeakRadii: 3.0, staggerMs: 12, feel: FEEL_PUSH },
  payout: { durationMs: 400, arcPeakRadii: 3.0, staggerMs: 16, feel: FEEL_PUSH },
  drop: { durationMs: 180, arcPeakRadii: 0, staggerMs: 14, feel: FEEL_DROP },
};

export function sprayDurationMs(chipCount: number, profile: MotionProfile): number {
  if (chipCount <= 0) return 0;
  return (chipCount - 1) * profile.staggerMs + profile.durationMs;
}
