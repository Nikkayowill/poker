import { NextRequest, NextResponse } from "next/server";
import { cosmetics } from "@/lib/cosmetics/catalog";
import { listOwnedCosmetics } from "@/lib/server/cosmetics-store";
import { ensureProfile } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { getLifetimeStats } from "@/lib/server/stats-store";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "cosmetics:list", 60, 60 * 1000);
  if (limited) return limited;
  try {
    const token = readSessionToken(request);
    if (!token) {
      return NextResponse.json({
        cosmetics: cosmetics.filter((item) => !item.adminOnly),
        owned: [],
        equipped: null,
        profile: null,
        stats: null,
      });
    }
    const profile = await ensureProfile(token);
    const [owned, stats] = await Promise.all([
      listOwnedCosmetics(profile.id, { adminBadge: profile.adminBadge }),
      getLifetimeStats(profile.id),
    ]);
    return NextResponse.json({
      cosmetics: profile.adminBadge ? cosmetics : cosmetics.filter((item) => !item.adminOnly),
      owned,
      equipped: profile.equipped,
      profile,
      stats: stats ?? { handsWon: 0, totalChipsWon: 0 },
    });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not load the collection.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
