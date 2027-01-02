import { NextRequest, NextResponse } from "next/server";
import { betaSpotsFilled } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";

// Public aggregate only. No session lookup or profile data on the title screen.
export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "farm:spots", 60, 60_000);
  if (limited) return limited;
  try {
    return NextResponse.json({ filled: await betaSpotsFilled() }, {
      headers: { "Cache-Control": "public, max-age=0, s-maxage=10" },
    });
  } catch {
    return NextResponse.json({ error: "Beta count unavailable." }, { status: 503 });
  }
}
