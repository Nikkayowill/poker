import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { displayNameSchema } from "@/lib/profile/display-name";
import { createGame, toSnapshot } from "@/lib/game/engine";
import { CHEAPEST_TIER, STAKES_TIERS, type StakesTier } from "@/lib/game/tiers";
import {
  createStoredGame,
  findOpenPublicGame,
  getStoredGame,
  persistenceMode,
} from "@/lib/server/game-store";
import { withBuyIn } from "@/lib/server/gold-moves";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { withRequestSessionCookie } from "@/lib/server/session";
import { resolvePlayerForTableEntry, takeSeat } from "@/lib/server/table-entry";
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
    const tierEntry = resolveTierEntry(
      request,
      token,
      tier,
      resolved.profile,
      parsed.data.buyIn,
      (config) => `You need at least ${config.minBuyIn.toLocaleString()} Gold to play ${config.label} stakes.`,
    );
    if (tierEntry instanceof NextResponse) return tierEntry;
    const { buyIn } = tierEntry;

    let seated: Awaited<ReturnType<typeof takeSeat>> | null = null;
    for (let attempt = 0; attempt < MAX_CLAIM_ATTEMPTS && !seated; attempt += 1) {
      const openGameId = await findOpenPublicGame(tier);
      if (!openGameId) break;
      const loaded = await getStoredGame(openGameId);
      if (!loaded) continue;
      // Someone else took the chair first, and the buy-in is already back: look for another table.
      seated = await takeSeat(loaded, token, resolved.profile, buyIn).catch(() => null);
    }

    if (!seated) {
      const opened = await withBuyIn(resolved.profile, buyIn, "table_buy_in", async (host) => {
        const created = createGame(token, host.displayName, host, { isPrivate: false, tier, buyIn });
        await createStoredGame(created);
        return created;
      });
      seated = { game: opened.result, profile: opened.profile };
    }

    const response = NextResponse.json({
      game: toSnapshot(seated.game, token),
      persistence: persistenceMode(),
      profile: seated.profile,
    });
    return withRequestSessionCookie(request, response, token);
  } catch (error) {
    const message = publicErrorMessage(error, "Could not find you a table.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
