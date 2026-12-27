import type { GameSnapshot, PlayerAction, PublicSeat } from "./types";

/** A client-side prediction of the player's own action. Never authoritative. */
export function applyOptimisticAction(
  game: GameSnapshot | null,
  action: PlayerAction,
): GameSnapshot | null {
  if (!game) return game;
  const legal = game.legalActions;
  const mySeatIndex = game.seats.findIndex((seat) => seat.isMine);
  if (!legal || mySeatIndex === -1) return game;
  const mySeat = game.seats[mySeatIndex];

  const commit = (paid: number): PublicSeat => {
    const stack = mySeat.stack - paid;
    return {
      ...mySeat,
      streetBet: mySeat.streetBet + paid,
      committed: mySeat.committed + paid,
      stack,
      status: stack <= 0 ? "all-in" : mySeat.status,
    };
  };

  let nextSeat: PublicSeat;
  let paid: number;
  switch (action.type) {
    case "fold":
      nextSeat = { ...mySeat, status: "folded" };
      paid = 0;
      break;
    case "call":
      paid = legal.callAmount;
      nextSeat = commit(paid);
      break;
    case "raise":
      paid = Math.max(0, Math.min(action.amount, legal.maxRaiseTo) - mySeat.streetBet);
      nextSeat = commit(paid);
      break;
    case "all-in":
      paid = legal.maxRaiseTo - mySeat.streetBet;
      nextSeat = commit(paid);
      break;
    default:
      return game;
  }

  const seats = game.seats.slice();
  seats[mySeatIndex] = nextSeat;
  return { ...game, seats, pot: game.pot + paid, legalActions: null };
}
