/**
 * The three cooking games: chopping to a beat, holding the heat steady, and plating in order. Each takes three
 * to five seconds.
 *
 * The browser never sends a score. It sends what the player pressed and when, and the server works the score
 * out here from the same seed the browser drew the round from.
 */

import { mulberry32 } from "@/lib/seeded-random";

export type CookStep = "prep" | "cook" | "plate";
export const COOK_STEPS: readonly CookStep[] = ["prep", "cook", "plate"];

/** The longest list of presses a round can produce. */
export const MAX_PRESSES = 40;
/** A round can't be handed in sooner than this after it was started. */
export const COOK_MIN_MS = 2_500;

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/* ---- chopping: tap as each beat lands ---- */

export const CHOP = { lengthMs: 4_000, beats: 6, windowMs: 260, perfectMs: 60 } as const;

/** When each beat lands, in ms from the start. */
export function chopBeats(seed: number): number[] {
  const random = mulberry32(seed);
  const gap = (CHOP.lengthMs - 1_000) / (CHOP.beats - 1);
  return Array.from({ length: CHOP.beats }, (_, i) => Math.round(700 + i * gap + (i === 0 ? 0 : (random() - 0.5) * gap * 0.5)));
}

/** `presses` are tap times in ms. Each beat takes its nearest unused tap; wild extra taps cost a little. */
export function chopScore(seed: number, presses: readonly number[]): number {
  const left = [...presses];
  let total = 0;
  for (const beat of chopBeats(seed)) {
    let best = -1;
    for (let i = 0; i < left.length; i++) if (best < 0 || Math.abs(left[i] - beat) < Math.abs(left[best] - beat)) best = i;
    if (best < 0) continue;
    const off = Math.abs(left[best] - beat);
    if (off > CHOP.windowMs) continue;
    left.splice(best, 1);
    total += off <= CHOP.perfectMs ? 1 : 1 - (off - CHOP.perfectMs) / (CHOP.windowMs - CHOP.perfectMs) / 1.5;
  }
  return clamp01(total / CHOP.beats - left.length * 0.08);
}

/* ---- heat: hold to raise the needle, let go to drop it, keep it in the band ---- */

export const HEAT = { lengthMs: 4_500, stepMs: 50, band: 0.24, rise: 0.75, fall: 0.6, warmUpMs: 700 } as const;

/** The middle of the band at `ms`, 0 to 1. It drifts, so holding one height isn't enough. */
export function heatTarget(seed: number, ms: number): number {
  const random = mulberry32(seed);
  const phase = random() * Math.PI * 2;
  const pace = 0.9 + random() * 0.5;
  return 0.55 + 0.2 * Math.sin(phase + (ms / 1_000) * pace);
}

/** The needle after one step. */
export function heatStep(level: number, held: boolean): number {
  return clamp01(level + (held ? HEAT.rise : -HEAT.fall) * (HEAT.stepMs / 1_000));
}

/** `presses` are the times the hold changed: down, up, down, up. */
export function heatScore(seed: number, presses: readonly number[]): number {
  let level = 0.3;
  let held = false;
  let next = 0;
  let inside = 0;
  let counted = 0;
  for (let ms = 0; ms < HEAT.lengthMs; ms += HEAT.stepMs) {
    while (next < presses.length && presses[next] <= ms) {
      held = !held;
      next += 1;
    }
    level = heatStep(level, held);
    if (ms < HEAT.warmUpMs) continue;
    counted += 1;
    if (Math.abs(level - heatTarget(seed, ms)) <= HEAT.band / 2) inside += 1;
  }
  return clamp01(inside / counted);
}

/* ---- plating: tap the parts in the order shown ---- */

export const PLATE = { parts: 4, showMs: 1_400, lengthMs: 5_000 } as const;
export const PLATE_PARTS = ["Base", "Main", "Side", "Garnish"] as const;

/** The order to put the parts on, as indexes into PLATE_PARTS. */
export function plateOrder(seed: number): number[] {
  const random = mulberry32(seed);
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** `presses` are the parts tapped, in the order they were. A part out of order counts for nothing. */
export function plateScore(seed: number, presses: readonly number[]): number {
  const order = plateOrder(seed);
  return clamp01(order.filter((part, i) => presses[i] === part).length / PLATE.parts);
}

export function cookScore(step: CookStep, seed: number, presses: readonly number[]): number {
  if (step === "prep") return chopScore(seed, presses);
  return step === "cook" ? heatScore(seed, presses) : plateScore(seed, presses);
}
