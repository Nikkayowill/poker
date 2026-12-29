/**
 * The lake's moving film of light and its foam. The sheet numbers must match the shipped water-film export;
 * water.test.ts checks them.
 */

import { smoothstep } from "../stackacres/maths";

export const FILM_FRAMES = 10;
const FILM_FRAME_MS = 200;
export const FILM_SIZE = 128;
export const FILM_COLUMNS = 5;
export const FILM_OPACITY = 0.30;
const FILM_DRIFT_MS = 333;
const FOAM_SWAP_MS = 1000;

export interface WaterSpec {
  /** Mask and reflection texels per world unit. Legacy sheets use two. */
  scale?: 1 | 2;
  x: number;
  y: number;
  w: number;
  h: number;
}

export function filmFrame(ms: number): number {
  return Math.floor(ms / FILM_FRAME_MS) % FILM_FRAMES;
}

export function filmFrameMix(ms: number): number {
  const t = (ms % FILM_FRAME_MS) / FILM_FRAME_MS;
  return smoothstep(t);
}

export function foamMix(ms: number): number {
  const turn = ms / FOAM_SWAP_MS;
  const t = Math.min(1, Math.max(0, (turn - Math.floor(turn) - 0.75) / 0.25));
  const eased = smoothstep(t);
  return Math.floor(turn) % 2 === 0 ? eased : 1 - eased;
}

export function filmDrift(ms: number): number {
  return Math.floor(ms / FILM_DRIFT_MS) % FILM_SIZE;
}

export function filmSheetSize(): { width: number; height: number } {
  return { width: FILM_COLUMNS * FILM_SIZE, height: Math.ceil(FILM_FRAMES / FILM_COLUMNS) * FILM_SIZE };
}

export interface ReflectSource {
  texture: string;
  frame: string | number;
  x: number;
  y: number;
  scale: number;
  foot: number;
}

export const REFLECT_PROBES: readonly number[] = [-1, 2, 5, 9];

export function mirrorAnchorY(sourceTop: number, foot: number): number {
  return 2 * foot - sourceTop;
}
