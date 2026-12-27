import { NextRequest, NextResponse } from "next/server";
import { completeOnboardingTour, ensureProfile } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "profile:onboarding:complete", 20, 60 * 1000);
  if (limited) return limited;

  try {
    const token = readSessionToken(request);
    if (!token) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });

    await completeOnboardingTour(token);
    const profile = await ensureProfile(token);
    return NextResponse.json({ profile });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not save your tour progress.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
