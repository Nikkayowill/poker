import type { GameStatus, SeatStatus } from "./types";

/** The one rule for whether a zero-stack seat can rebuy, shared by the engine, the route and the UI. */
export function isSeatRebuyEligible(gameStatus: GameStatus, seatStatus: SeatStatus): boolean {
  return !(gameStatus === "playing" && seatStatus !== "out");
}
