import type { PublicSeat } from "./types";

export function isBotAway(seat: PublicSeat): boolean {
  return seat.status === "out" && seat.reseatEligibleAt !== null;
}

export function isChallengeableSeat(seat: PublicSeat): boolean {
  return !seat.isMine && seat.isHuman && seat.profileId !== null;
}
