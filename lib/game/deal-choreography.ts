const DEAL_LEAD_MS = 80;

const DEAL_STEP_MS = 60;


export function dealDelayMs(
  slot: number,
  cardIndex: number,
  seatCount: number,
): number {
  const sequence = cardIndex * Math.max(1, seatCount) + slot;
  return DEAL_LEAD_MS + sequence * DEAL_STEP_MS;
}
