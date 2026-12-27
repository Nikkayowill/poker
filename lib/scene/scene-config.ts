export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Here to break an import cycle between chip-layer.ts and chip-space.ts. */
export const CHIP_RADIUS = 0.14;

export const MAX_PIXEL_RATIO = 2;
