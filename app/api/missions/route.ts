import { NextRequest, NextResponse } from "next/server";
import { getMissionsView } from "@/lib/server/mission-store";
import { ensureProfile } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "missions:read", 60, 60 * 1000);
  if (limited) return limited;

  try {
    const token = readSessionToken(request);
    if (!token) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });

    const profile = await ensureProfile(token);
    const missions = await getMissionsView(profile.id);

    return NextResponse.json(missions);
  } catch (error) {
    const message = publicErrorMessage(error, "Could not load your missions.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
