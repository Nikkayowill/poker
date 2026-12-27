import { NextRequest, NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/server/public-error";
import { isCronAuthorized } from "@/lib/server/admin-auth";
import { pruneGameActions } from "@/lib/server/game-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "cron:prune-game-actions", 10, 60 * 1000);
  if (limited) return limited;

  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }
  try {
    const result = await pruneGameActions();
    return NextResponse.json(result);
  } catch (error) {
    const message = publicErrorMessage(error, "Could not prune game_actions.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
