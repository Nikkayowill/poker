import { NextRequest, NextResponse } from "next/server";
import { dailyGrantFor } from "@/lib/progression/streak";
import { claimDailyGold, DAILY_GOLD_GRANT, ensureProfile } from "@/lib/server/profile-store";
import { persistenceMode } from "@/lib/server/game-store";
import { getProgression, recordDailyClaim } from "@/lib/server/progression-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "profile:gold:claim", 10, 60 * 1000);
  if (limited) return limited;
  try {
    const token = readSessionToken(request);
    if (!token) return NextResponse.json({ error: "Your profile session expired." }, { status: 401 });

    const profile = await ensureProfile(token);
    if (!profile.isRegistered) {
      return NextResponse.json(
        { error: "Save your progress to claim daily Gold." },
        { status: 403 },
      );
    }

    // Streak first, then the credit: recording is idempotent for the day, and claim_daily_gold is what stops a
    // second claim. Reversed, a crash between them pays the multiplier without recording the day.
    const streak = await recordDailyClaim(profile.id);
    const amount = dailyGrantFor(DAILY_GOLD_GRANT, streak);

    const credited = await claimDailyGold(token, amount);
    return NextResponse.json({
      profile: credited,
      persistence: persistenceMode(),
      // What the player just earned and where it leaves them, so the menu can
      // say "day 4 · x1.75" instead of only showing a number going up.
      claim: { amount, streak, baseGrant: DAILY_GOLD_GRANT },
      progression: await getProgression(profile.id),
    });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not claim your daily Gold.");
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
