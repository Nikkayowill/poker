/** The pen fence's geometry. */

import { ISO_K } from "./iso";

export const FENCE_BAY = 16;

export const FENCE_BAY_DROP = (FENCE_BAY * ISO_K) / 2;

export const FENCE_POST_W = 3.8;

export const FENCE_POST_H = 13;

export const FENCE_RAIL_AT = [4.6, 9.4] as const;

export const FENCE_RAIL_T = 2.5;

export const FENCE_CAP_H = FENCE_POST_W / 4;

export interface FenceBox {
  w: number;
  h: number;
  footX: number;
  footY: number;
  ax: number;
  ay: number;
}

export const FENCE_BOX: FenceBox = (() => {
  const w = FENCE_BAY + FENCE_POST_W;
  const h = FENCE_CAP_H + FENCE_POST_H + FENCE_BAY_DROP;
  const footX = FENCE_POST_W / 2;
  const footY = FENCE_CAP_H + FENCE_POST_H;
  return { w, h, footX, footY, ax: footX / w, ay: footY / h };
})();

export function bayFitsDistrict(edge: number): boolean {
  return edge > 0 && edge % FENCE_BAY === 0;
}
