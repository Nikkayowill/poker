import { DEALER_ART_SRC, DEALER_BOX } from "./dealer-art.generated";

export { DEALER_ART_SRC };

export const DEALER_SLOT = {
  height: 1.06,
  crown: 0.02,
} as const;

export function dealerSlotBox(dealer: { x: number; y: number; shoulderPx: number }): {
  left: number;
  top: number;
  width: number;
} {
  const height = dealer.shoulderPx * DEALER_SLOT.height;
  const width = height * (DEALER_BOX.width / DEALER_BOX.height);
  return {
    left: dealer.x - width / 2,
    top: dealer.y - height * DEALER_SLOT.crown,
    width,
  };
}
