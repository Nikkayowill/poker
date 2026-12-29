/**
 * The three cooking games: chopping to a beat, holding the heat steady, and plating in order. The browser never
 * sends a score.
 */

import { BAKED_DISHES, type DishId } from "./restaurant-menu";
import { mulberry32 } from "@/lib/seeded-random";
import { clamp01 } from "./maths";

export type CookStep = "prep" | "cook" | "plate";
export const COOK_STEPS: readonly CookStep[] = ["prep", "cook", "plate"];

export const MAX_PRESSES = 64;


export const CHOP = { lengthMs: 4_000, beats: 6, windowMs: 260, perfectMs: 60 } as const;

export function chopBeats(seed: number): number[] {
  const random = mulberry32(seed);
  const gap = (CHOP.lengthMs - 1_000) / (CHOP.beats - 1);
  return Array.from({ length: CHOP.beats }, (_, i) => Math.round(700 + i * gap + (i === 0 ? 0 : (random() - 0.5) * gap * 0.5)));
}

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

export const HEAT = { lengthMs: 7_000, stepMs: 50, band: 0.24, rise: 0.75, fall: 0.6, warmUpMs: 700 } as const;

export function heatTarget(seed: number, ms: number, dish?: DishId): number {
  const random = mulberry32(seed);
  const phase = random() * Math.PI * 2;
  const pace = 0.9 + random() * 0.5;
  const t = ms / 1_000;
  const wave = Math.sin(phase + t * pace);
  switch (dish && cookingStyle(dish)) {
    case "oven": return 0.4 + 0.04 * t + 0.09 * wave; // Build heat gradually.
    case "pot": return 0.42 + 0.23 * Math.max(0, 1 - t / 3) + 0.1 * wave; // Boil, then simmer.
    case "bowl": return 0.47 + 0.18 * Math.sin(phase + t * 1.65);
    default: return 0.55 + 0.2 * wave;
  }
}

export function heatStep(level: number, held: boolean): number {
  return clamp01(level + (held ? HEAT.rise : -HEAT.fall) * (HEAT.stepMs / 1_000));
}

export function heatScore(seed: number, presses: readonly number[], dish?: DishId): number {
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
    if (Math.abs(level - heatTarget(seed, ms, dish)) <= HEAT.band / 2) inside += 1;
  }
  return clamp01(inside / counted);
}

export const PLATE = { parts: 4, showMs: 1_400, lengthMs: 5_000 } as const;
export const COOK_MIN_MS: Record<CookStep, number> = { prep: CHOP.lengthMs, cook: HEAT.lengthMs, plate: 2_500 };
export const PLATE_PARTS = ["Base", "Main", "Side", "Garnish"] as const;

export function plateOrder(seed: number): number[] {
  const random = mulberry32(seed);
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export function plateScore(seed: number, presses: readonly number[]): number {
  const order = plateOrder(seed);
  return clamp01(order.filter((part, i) => presses[i] === part).length / PLATE.parts);
}

// After recall, bank the plate or risk a quick finishing touch. A bullseye
// can rescue a swapped pair. The fifth input is elapsed time since recall.
export const FINISH = { lengthMs: 2600, passMs: 1100, radius: 0.14, center: 0.065 } as const;

export function finishTarget(seed: number): number {
  return 0.25 + mulberry32(seed)() * 0.5;
}

export function finishPosition(ms: number): number {
  return 1 - Math.abs(1 - (ms / FINISH.passMs) % 2);
}

export function platingScore(seed: number, presses: readonly number[]): number {
  const parts = presses.slice(0, PLATE.parts);
  if (new Set(parts).size !== parts.length || parts.some(part => !Number.isInteger(part) || part < 0 || part >= PLATE.parts)) return 0;
  const base = plateScore(seed, parts) * 0.8;
  if (presses.length <= PLATE.parts) return base;
  const ms = presses[PLATE.parts];
  if (presses.length !== PLATE.parts + 1 || !Number.isInteger(ms) || ms < 0 || ms > FINISH.lengthMs) return 0;
  const off = Math.abs(finishPosition(ms) - finishTarget(seed));
  return clamp01(base + (off <= FINISH.center ? 0.6 : off <= FINISH.radius ? 0.25 : -0.2));
}

export const SECONDARY = 10_000;
export const TURN_WINDOW = 530;

export function turnTimes(seed: number) {
  const random = mulberry32(seed);
  return [1800, 3900, 5800].map((at) => at + Math.round(450 * random()));
}

export function foldSides(seed: number) {
  const random = mulberry32(seed);
  return chopBeats(seed).map((_, i) => i === 0 ? 0 : i === 1 ? 1 : Math.round(random()));
}

export function cookingStyle(dish: DishId) {
  if (BAKED_DISHES.includes(dish)) return "oven";
  if (dish === "salad" || dish === "coleslaw") return "bowl";
  return dish === "fish_fry" ? "pan" : "pot";
}

export function cookScore(step: CookStep, seed: number, presses: readonly number[], dish?: DishId, service = false): number {
  if (step === "plate") return service ? platingScore(seed, presses) : plateScore(seed, presses);
  if (step === "prep") {
    if (!dish || cookingStyle(dish) !== "oven") return chopScore(seed, presses);
    const beats = chopBeats(seed);
    const sides = foldSides(seed);
    const times = presses.map((press) => {
      const ms = press % SECONDARY;
      const nearest = beats.reduce((a, b) => Math.abs(a - ms) < Math.abs(b - ms) ? a : b);
      return sides[beats.indexOf(nearest)] === Math.floor(press / SECONDARY) ? ms : Infinity;
    });
    return chopScore(seed, times);
  }
  const heat = heatScore(seed, presses.filter((ms) => ms < SECONDARY), service ? dish : undefined);
  const turns = presses.filter((ms) => ms >= SECONDARY).map((ms) => ms - SECONDARY);
  const targets = turnTimes(seed);
  const hits = targets.filter((target) => turns.some((ms) => Math.abs(ms - target) <= TURN_WINDOW)).length;
  const precision = clamp01((hits - (turns.length - hits) * 0.5) / targets.length);
  return heat * 0.65 + precision * 0.35;
}

/** A round's score, 0 to 1, in a word. The kitchen's and the hunt's. */
export function verdictWord(score: number): string {
  return score >= 0.9 ? "Perfect" : score >= 0.65 ? "Well done" : score >= 0.35 ? "Not bad" : "It'll do";
}
