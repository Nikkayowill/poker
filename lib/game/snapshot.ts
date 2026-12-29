/** What one player is allowed to see of a table. Everything a client receives goes through here. */
import { describeHand } from "./evaluator";
import type { GameSnapshot, GameState } from "./types";
import { blindPositions, getLegalActions, seatCardsWereShown } from "./table-rules";

export function toSnapshot(state: GameState, callerToken: string): GameSnapshot {
  const mySeatIndex = state.seats.findIndex((seat) => seat.ownerToken === callerToken);
  // opponentReads is keyed by each human's session token, so it must never
  // leave the server; the bots read it there.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropping the four private fields
  const { deck, hostToken, seats, opponentReads, ...publicState } = state;
  const { small, big } = blindPositions(state);
  return {
    ...publicState,
    isSeated: mySeatIndex !== -1,
    seats: state.seats.map((seat, index) => {
      const isMine = index === mySeatIndex;
      const revealed = isMine || seatCardsWereShown(state, seat);
      // bluffStreak is above zero exactly when a bot is bluffing, and personality says how often it will.
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropping private fields
      const { ownerToken, personality, bluffStreak, ...publicSeat } = seat;
      return {
        ...publicSeat,
        holeCards: seat.holeCards.map((card) => (revealed ? card : null)),
        /** Gated on `revealed` like the cards: a made-hand label describes exactly those cards. */
        handLabel: revealed && seat.holeCards.length > 0
          ? describeHand([...seat.holeCards, ...state.community])
          : null,
        isDealer: seat.position === state.buttonPosition,
        isCurrent: seat.position === state.currentPlayer,
        isSmallBlind: seat.position === small,
        isBigBlind: seat.position === big,
        isMine,
        isOpen: seat.ownerToken === null,
      };
    }),
    legalActions:
      mySeatIndex !== -1 && state.currentPlayer === mySeatIndex ? getLegalActions(state, mySeatIndex) : null,
  };
}
