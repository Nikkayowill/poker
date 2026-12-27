import { NextRequest, NextResponse } from "next/server";
import { DAILY_GOLD_GRANT, ensureProfile } from "@/lib/server/profile-store";
import { dailyGrantFor, streakMultiplier, utcDayKey } from "@/lib/progression/streak";
import { getProgression } from "@/lib/server/progression-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "progression:read", 60, 60 * 1000);
  if (limited) return limited;

  try {
    const token = readSessionToken(request);
    if (!token) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });

    const profile = await ensureProfile(token);
    const now = new Date();
    const progression = await getProgression(profile.id, now);

    const claimedToday = progression.lastClaimDay === utcDayKey(now);
    const nextStreak = Math.max(1, progression.streak + 1);

    return NextResponse.json({
      progression,
      daily: {
        baseGrant: DAILY_GOLD_GRANT,
        claimedToday,
        streak: progression.streak,
        multiplier: streakMultiplier(Math.max(1, progression.streak)),
        nextAmount: dailyGrantFor(DAILY_GOLD_GRANT, nextStreak),
      },
    });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not load your progress.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
