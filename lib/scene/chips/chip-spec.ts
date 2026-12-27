/** Chips are sized in pixels, not world units, so they stay readable at every camera fit. */

export const CHIP_DRAW_SCALE = 1.12;

export const WALL_RATIO = 0.5;

export const MIN_WALL_PX = 3;
export const MAX_WALL_PX = 4;

export const MIN_RADIUS_PX = MIN_WALL_PX / WALL_RATIO;
export const MAX_RADIUS_PX = 17;

export function stackPitchPx(wallPx: number): number {
  return wallPx;
}

/**
 * Solved once per fit and used by layout and painter alike; if only the painter clamped, columns would overlap on
 * a phone.
 */
export function solveChipWorldRadius(baseWorldRadius: number, pixelsPerUnit: number): number {
  if (!Number.isFinite(pixelsPerUnit) || pixelsPerUnit <= 0) return baseWorldRadius * CHIP_DRAW_SCALE;
  const wanted = baseWorldRadius * CHIP_DRAW_SCALE * pixelsPerUnit;
  return clamp(wanted, MIN_RADIUS_PX, MAX_RADIUS_PX) / pixelsPerUnit;
}

export interface ChipMetrics {
  radiusPx: number;
  faceRadiusPx: number;
  wallPx: number;
  pitchPx: number;
}

export function chipMetrics(
  pixelsPerUnit: number,
  squash: number,
  worldRadius: number,
  sizeVariance = 1,
): ChipMetrics {
  const raw = worldRadius * pixelsPerUnit * sizeVariance;
  const radiusPx = clamp(Number.isFinite(raw) ? raw : MIN_RADIUS_PX, MIN_RADIUS_PX, MAX_RADIUS_PX);
  const wallPx = clamp(radiusPx * WALL_RATIO, MIN_WALL_PX, MAX_WALL_PX);
  return {
    radiusPx,
    faceRadiusPx: radiusPx * clamp(squash, 0.15, 1),
    wallPx,
    pitchPx: stackPitchPx(wallPx),
  };
}

export function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

export interface ChipMaterial {
  body: number;
  spot: number;
  inlay: number;
  ink: number;
}

export const CHIP_MATERIALS: Record<number, ChipMaterial> = {
  1: { body: 0xd9d3c3, spot: 0x4a6f9c, inlay: 0xe9e4d6, ink: 0x2f2a20 },
  5: { body: 0x9e2b2f, spot: 0xe6ddcb, inlay: 0xb13a3e, ink: 0xf3ece0 },
  25: { body: 0x1f6a48, spot: 0xe6ddcb, inlay: 0x2a7e57, ink: 0xf3ece0 },
  100: { body: 0x1b1c1f, spot: 0xb99a4e, inlay: 0x26282c, ink: 0xe6d59a },
};

export function chipMaterial(denomination: number): ChipMaterial {
  return CHIP_MATERIALS[denomination] ?? CHIP_MATERIALS[1];
}

export function shade(color: number, amount: number): number {
  const clamped = clamp(amount, -1, 1);
  const toward = clamped >= 0 ? 255 : 0;
  const mix = (channel: number) => Math.round(channel + (toward - channel) * Math.abs(clamped));
  return (mix((color >> 16) & 0xff) << 16) | (mix((color >> 8) & 0xff) << 8) | mix(color & 0xff);
}

export function css(color: number): string {
  return `#${(color >>> 0).toString(16).padStart(6, "0")}`;
}

export function rgba(color: number, alpha: number): string {
  return `rgba(${(color >> 16) & 0xff}, ${(color >> 8) & 0xff}, ${color & 0xff}, ${clamp(alpha, 0, 1)})`;
}

export const INSERT_COUNT = 8;

export const FACE = {
  bevel: 0.93,
  insertOuter: 0.97,
  insertInner: 0.74,
  groove: 0.7,
  inlay: 0.55,
  rosetteOuter: 0.42,
  rosetteInner: 0.32,
} as const;

export const NUMERAL_MIN_RADIUS_PX = 7;

export const ROSETTE_MIN_RADIUS_PX = MIN_RADIUS_PX;

export function hash01(seed: number, salt: number): number {
  const x = Math.sin(seed * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function signed(seed: number, salt: number): number {
  return hash01(seed, salt) * 2 - 1;
}

export interface ChipVariance {
  spinRad: number;
  tiltRad: number;
  slidePx: number;
  sizeScale: number;
}

export const MAX_TILT_DEG = 2;
export const MAX_SLIDE_PX = 0.5;
export const SIZE_VARIANCE = 0.03;

export function chipVariance(seed: number): ChipVariance {
  return {
    spinRad: hash01(seed, 1) * Math.PI * 2,
    tiltRad: (signed(seed, 2) * MAX_TILT_DEG * Math.PI) / 180,
    slidePx: signed(seed, 3) * MAX_SLIDE_PX,
    sizeScale: 1 + signed(seed, 4) * SIZE_VARIANCE,
  };
}

export interface FlightVariance {
  rollRad: number;
  driftXPx: number;
  driftYPx: number;
  driftPhase: number;
}

export const MAX_ROLL_DEG = 8;
export const MAX_DRIFT_X_PX = 4;
export const MAX_DRIFT_Y_PX = 3;

export function flightVariance(seed: number): FlightVariance {
  return {
    rollRad: (signed(seed, 5) * MAX_ROLL_DEG * Math.PI) / 180,
    driftXPx: signed(seed, 6) * MAX_DRIFT_X_PX,
    driftYPx: signed(seed, 7) * MAX_DRIFT_Y_PX,
    driftPhase: 0.35 + hash01(seed, 8) * 0.3,
  };
}
