import "server-only";
import { claimSeat, createGame } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import type { PlayerProfile } from "@/lib/profile/types";
import { createStoredGame, persistSeatClaim } from "./game-store";
import { creditGold, spendGold } from "./profile-store";

/** A cash-table seat costs its buy-in up front. If the seat is then not saved, the Gold goes back. */
async function paying<T>(
  token: string,
  buyIn: number,
  logKey: string,
  take: (profile: PlayerProfile) => Promise<T>,
): Promise<T> {
  const profile = await spendGold(token, buyIn);
  try {
    return await take(profile);
  } catch (error) {
    await creditGold(token, buyIn).catch((refundError) => {
      console.error(logKey, { profileId: profile.id, buyIn, error: refundError });
    });
    throw error;
  }
}

/** Sits a player at an existing table. Free for someone already seated there. */
export async function takeSeat(
  game: GameState,
  token: string,
  profile: PlayerProfile,
  buyIn: number,
  logKey: string,
): Promise<{ state: GameState; profile: PlayerProfile }> {
  const claim = async (payer: PlayerProfile) => {
    // claimSeat writes into `game`, so the version is read first.
    const beforeVersion = game.version;
    const { state, seatIndex } = claimSeat(game, token, payer, buyIn);
    if (state.version !== beforeVersion) await persistSeatClaim(state, state.seats[seatIndex].id);
    return { state, profile: payer };
  };
  return game.seats.some((seat) => seat.ownerToken === token) ? claim(profile) : paying(token, buyIn, logKey, claim);
}

/** Deals a new cash table with the player in it. */
export async function openTable(
  token: string,
  options: { isPrivate?: boolean; tier: GameState["tier"]; buyIn: number },
  logKey: string,
): Promise<{ state: GameState; profile: PlayerProfile }> {
  return paying(token, options.buyIn, logKey, async (profile) => {
    const state = createGame(token, profile.displayName, profile, options);
    await createStoredGame(state);
    return { state, profile };
  });
}
