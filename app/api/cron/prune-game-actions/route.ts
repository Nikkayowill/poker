import { NextRequest, NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/server/public-error";
import { isCronAuthorized } from "@/lib/server/admin-auth";
import { pruneGameActions } from "@/lib/server/game-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

/**
 * Deletes game_actions rows past the 30-day retention window, in bounded
 * batches (see prune_game_actions in the migration for why). Scheduled in
 * vercel.json to run daily; safe to call more often or by hand -- an empty
 * table just returns { deleted: 0 }.
 */
export async function GET(request: NextRequest) {
  // Same posture as the other cron routes: a tight per-IP cap, purely to
  // blunt a flood of guesses at CRON_SECRET.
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
