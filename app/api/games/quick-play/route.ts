import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { displayNameSchema } from "@/lib/profile/display-name";
import { claimSeat, createGame, seatingRefusal, toSnapshot } from "@/lib/game/engine";
import { CHEAPEST_TIER, STAKES_TIERS, type StakesTier } from "@/lib/game/tiers";
import {
  createStoredGame,
  findOpenPublicGame,
  getStoredGame,
  persistenceMode,
  persistSeatClaim,
} from "@/lib/server/game-store";
import { creditGold, spendGold } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { withRequestSessionCookie } from "@/lib/server/session";
import { resolvePlayerForTableEntry } from "@/lib/server/table-entry";
import { resolveTierEntry } from "@/lib/server/tier-entry";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

const bodySchema = z.object({
  name: displayNameSchema.optional(),
  tier: z.enum(STAKES_TIERS).optional(),
  buyIn: z.number().int().positive().optional(),
});

const MAX_CLAIM_ATTEMPTS = 4;

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "games:quick-play", 10, 60 * 1000);
  if (limited) return limited;
  try {
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a name between 1 and 18 characters." }, { status: 400 });
    }
    const tier: StakesTier = parsed.data.tier ?? CHEAPEST_TIER;
    const resolved = await resolvePlayerForTableEntry(request, parsed.data.name);
    if (resolved instanceof NextResponse) return resolved;
    const { token } = resolved;
    let profile = resolved.profile;
    const tierEntry = resolveTierEntry(
      request,
      token,
      tier,
      profile,
      parsed.data.buyIn,
      (config) => `You need at least ${config.minBuyIn.toLocaleString()} Gold to play ${config.label} stakes.`,
    );
    if (tierEntry instanceof NextResponse) return tierEntry;
    const { buyIn } = tierEntry;

    let joined = null;
    const skip = new Set<string>();
    for (let attempt = 0; attempt < MAX_CLAIM_ATTEMPTS && !joined; attempt += 1) {
      const openGameId = await findOpenPublicGame(tier, skip);
      if (!openGameId) break;
      const loaded = await getStoredGame(openGameId);
      if (!loaded) continue;
      if (loaded.seats.some((seat) => seat.ownerToken === token)) {
        joined = loaded;
        break;
      }
      if (seatingRefusal(loaded, token, profile.isRegistered)) {
        skip.add(openGameId);
        continue;
      }
      profile = await spendGold(token, buyIn);
      try {
        const beforeVersion = loaded.version;
        const { state, seatIndex } = claimSeat(loaded, token, profile, buyIn);
        if (state.version !== beforeVersion) {
          await persistSeatClaim(state, state.seats[seatIndex].id);
        }
        joined = state;
      } catch {
        profile = await creditGold(token, buyIn).catch((error) => {
          console.error("games.quick_play_claim_refund_failed", { profileId: profile.id, buyIn, error });
          return profile;
        });
      }
    }

    const game = joined ?? await (async () => {
      profile = await spendGold(token, buyIn);
      try {
        const created = createGame(token, profile.displayName, profile, { isPrivate: false, tier, buyIn });
        await createStoredGame(created);
        return created;
      } catch (createError) {
        profile = await creditGold(token, buyIn).catch((error) => {
          console.error("games.quick_play_create_refund_failed", { profileId: profile.id, buyIn, error });
          return profile;
        });
        throw createError;
      }
    })();

    const response = NextResponse.json({
      game: toSnapshot(game, token),
      persistence: persistenceMode(),
      profile,
    });
    return withRequestSessionCookie(request, response, token);
  } catch (error) {
    const message = publicErrorMessage(error, "Could not find you a table.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
