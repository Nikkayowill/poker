export const DEAL_LEAD_MS = 80;

export const DEAL_STEP_MS = 60;

export const DEAL_FLIGHT_MS = 500;

export function dealDelayMs(
  slot: number,
  cardIndex: number,
  seatCount: number,
): number {
  const sequence = cardIndex * Math.max(1, seatCount) + slot;
  return DEAL_LEAD_MS + sequence * DEAL_STEP_MS;
}

export function dealSettledByMs(seatCount: number, cardsPerSeat = 2): number {
  const lastSequence = Math.max(0, cardsPerSeat * Math.max(1, seatCount) - 1);
  return DEAL_LEAD_MS + lastSequence * DEAL_STEP_MS + DEAL_FLIGHT_MS;
}
