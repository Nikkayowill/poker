export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

const TILT_DEG = 38;
export const TILT_SIN = Math.sin((TILT_DEG * Math.PI) / 180);

/** Here to break an import cycle between chip-layer.ts and chip-space.ts. */
export const CHIP_RADIUS = 0.14;

export const MAX_PIXEL_RATIO = 2;
