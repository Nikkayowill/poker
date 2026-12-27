import { NextRequest, NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/server/public-error";
import { isCronAuthorized } from "@/lib/server/admin-auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { rolloverSeasonIfDue } from "@/lib/server/stats-store";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "cron:rollover-season", 10, 60 * 1000);
  if (limited) return limited;

  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }
  try {
    const closedSeasonId = await rolloverSeasonIfDue();
    return NextResponse.json({ rolledOver: closedSeasonId !== null, closedSeasonId });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not roll over the season.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
