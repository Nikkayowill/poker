export interface WaterSpec {
  /** Mask and reflection texels per world unit. Legacy sheets use two. */
  scale?: 1 | 2;
  x: number;
  y: number;
  w: number;
  h: number;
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
