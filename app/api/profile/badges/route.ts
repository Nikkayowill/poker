import { NextRequest, NextResponse } from "next/server";
import type { ProfileBadgesPayload } from "@/lib/badges/types";
import { getProfileBadges } from "@/lib/server/badge-store";
import { ensureProfile } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "profile:badges:read", 60, 60 * 1000);
  if (limited) return limited;

  try {
    const token = readSessionToken(request);
    if (!token) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });

    const profile = await ensureProfile(token);
    const badges = await getProfileBadges(profile.id);

    const payload: ProfileBadgesPayload = { badges };
    return NextResponse.json(payload);
  } catch (error) {
    const message = publicErrorMessage(error, "Could not load your badges.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
