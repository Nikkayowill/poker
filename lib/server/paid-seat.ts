import "server-only";
import { claimSeat, createGame } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import type { PlayerProfile } from "@/lib/profile/types";
import { createStoredGame, persistSeatClaim } from "./game-store";
import { chargeBuyIn, refundBuyIn } from "./table-gold";

/** A cash-table seat costs its buy-in up front. If the seat is then not saved, the Gold goes back. */
async function paying<T>(
  profile: PlayerProfile,
  amount: number,
  take: (payer: PlayerProfile) => Promise<T>,
): Promise<T> {
  const buyIn = await chargeBuyIn(profile, amount);
  try {
    return await take(buyIn.profile);
  } catch (error) {
    await refundBuyIn(buyIn);
    throw error;
  }
}

/** Sits a player at an existing table. Free for someone already seated there. */
export async function takeSeat(
  game: GameState,
  token: string,
  profile: PlayerProfile,
  buyIn: number,
): Promise<{ state: GameState; profile: PlayerProfile }> {
  const claim = async (payer: PlayerProfile) => {
    // claimSeat writes into `game`, so the version is read first.
    const beforeVersion = game.version;
    const { state, seatIndex } = claimSeat(game, token, payer, buyIn);
    if (state.version !== beforeVersion) await persistSeatClaim(state, state.seats[seatIndex].id);
    return { state, profile: payer };
  };
  return game.seats.some((seat) => seat.ownerToken === token) ? claim(profile) : paying(profile, buyIn, claim);
}

/** Deals a new cash table with the player in it. */
export async function openTable(
  token: string,
  profile: PlayerProfile,
  options: { isPrivate?: boolean; tier: GameState["tier"]; buyIn: number },
): Promise<{ state: GameState; profile: PlayerProfile }> {
  return paying(profile, options.buyIn, async (payer) => {
    const state = createGame(token, payer.displayName, payer, options);
    await createStoredGame(state);
    return { state, profile: payer };
  });
}
