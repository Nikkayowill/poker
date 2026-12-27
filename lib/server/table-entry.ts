import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { claimSeat } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { getStoredGame, persistSeatClaim } from "./game-store";
import { withBuyIn } from "./gold-moves";
import { ensureProfile, isBanned, recordSeenIp, updateProfile } from "./profile-store";
import { getClientIp } from "./rate-limit";
import { readOrCreateSessionToken, withRequestSessionCookie } from "./session";
import type { PlayerProfile } from "@/lib/profile/types";

/** Every route that seats a player must come through here: it holds the ban check. */
export async function resolvePlayerForTableEntry(
  request: NextRequest,
  name: string | undefined,
): Promise<{ token: string; profile: PlayerProfile } | NextResponse> {
  const token = readOrCreateSessionToken(request);
  let profile = await ensureProfile(token, name);
  if (name && name !== profile.displayName) {
    profile = await updateProfile(token, {
      displayName: name,
      avatarPreset: profile.avatarPreset,
      accent: profile.accent,
    });
  }
  if (await isBanned(token)) {
    return withRequestSessionCookie(request,
      NextResponse.json({ error: "Your account has been suspended." }, { status: 403 }),
      token,
    );
  }
  void recordSeenIp(token, getClientIp(request)).catch(() => {});
  return { token, profile };
}

/**
 * Seats a player and saves it, for one buy-in. Someone already seated is handed their own seat back and pays nothing.
 * `game` must be the copy to write, freshly read: claimSeat changes it.
 */
export async function takeSeat(
  game: GameState,
  token: string,
  profile: PlayerProfile,
  buyIn: number,
): Promise<{ game: GameState; profile: PlayerProfile }> {
  const claim = async (player: PlayerProfile): Promise<GameState> => {
    const before = game.version;
    const { state, seatIndex } = claimSeat(game, token, player, buyIn);
    if (state.version === before) return state;
    try {
      await persistSeatClaim(state, state.seats[seatIndex].id);
      return state;
    } catch (error) {
      // The save may have landed with only its answer lost. Then the seat is theirs, and a refund would make it free.
      const stored = await getStoredGame(state.id).catch(() => null);
      if (stored?.seats.some((seat) => seat.ownerToken === token)) return stored;
      throw error;
    }
  };

  if (game.seats.some((seat) => seat.ownerToken === token)) return { game: await claim(profile), profile };
  const { result, profile: charged } = await withBuyIn(profile, buyIn, "table_buy_in", claim);
  return { game: result, profile: charged };
}
