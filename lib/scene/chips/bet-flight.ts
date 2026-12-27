import type { ChipMoveKind } from "./chip-motion";

export interface BetFlight {
  id: string;
  slot: number;
  amount: number;
  kind: ChipMoveKind;
}

export interface BetFlightContext {
  allIn: boolean;
  previousHighBet: number;
  streetBet: number;
}

export function betFlightKind(context: BetFlightContext): ChipMoveKind {
  if (context.allIn) return "all_in";
  if (context.streetBet > context.previousHighBet) {
    return context.previousHighBet > 0 ? "raise" : "bet";
  }
  return "call";
}
