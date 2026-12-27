import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { displayNameSchema } from "@/lib/profile/display-name";
import { createGame, toSnapshot } from "@/lib/game/engine";
import { CHEAPEST_TIER, STAKES_TIERS, type StakesTier } from "@/lib/game/tiers";
import { createStoredGame, persistenceMode } from "@/lib/server/game-store";
import { withBuyIn } from "@/lib/server/gold-moves";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { withRequestSessionCookie } from "@/lib/server/session";
import { resolvePlayerForTableEntry } from "@/lib/server/table-entry";
import { resolveTierEntry } from "@/lib/server/tier-entry";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

const bodySchema = z.object({
  name: displayNameSchema.optional(),
  isPrivate: z.boolean().optional(),
  tier: z.enum(STAKES_TIERS).optional(),
  buyIn: z.number().int().positive().optional(),
});

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "games:create", 10, 5 * 60 * 1000);
  if (limited) return limited;
  try {
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a name between 1 and 18 characters." }, { status: 400 });
    }
    const tier: StakesTier = parsed.data.tier ?? CHEAPEST_TIER;
    const resolved = await resolvePlayerForTableEntry(request, parsed.data.name);
    if (resolved instanceof NextResponse) return resolved;
    const { token: hostToken } = resolved;
    const tierEntry = resolveTierEntry(
      request,
      hostToken,
      tier,
      resolved.profile,
      parsed.data.buyIn,
      (config) => `You need at least ${config.minBuyIn.toLocaleString()} Gold to play ${config.label} stakes.`,
    );
    if (tierEntry instanceof NextResponse) return tierEntry;
    const { buyIn } = tierEntry;

    const { result: game, profile } = await withBuyIn(resolved.profile, buyIn, "table_buy_in", async (host) => {
      const created = createGame(hostToken, host.displayName, host, { isPrivate: parsed.data.isPrivate, tier, buyIn });
      await createStoredGame(created);
      return created;
    });

    const response = NextResponse.json({
      game: toSnapshot(game, hostToken),
      persistence: persistenceMode(),
      profile,
    });
    return withRequestSessionCookie(request, response, hostToken);
  } catch (error) {
    const message = publicErrorMessage(error, "Could not create the table.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
