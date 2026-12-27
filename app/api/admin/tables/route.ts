import { NextRequest, NextResponse } from "next/server";
import { archiveStaleGames, countActiveGames } from "@/lib/server/game-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { isAdminAuthorized } from "@/lib/server/admin-auth";
import { recordAdminAction } from "@/lib/server/admin-audit";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "admin:tables", 20, 60 * 1000);
  if (limited) return limited;
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  try {
    const counts = await countActiveGames();
    return NextResponse.json(counts);
  } catch (error) {
    const message = publicErrorMessage(error, "Could not count active tables.");
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

const MAX_SWEEP_ROUNDS = 40;

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "admin:tables:sweep", 5, 60 * 1000);
  if (limited) return limited;
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  try {
    let total = 0;
    for (let round = 0; round < MAX_SWEEP_ROUNDS; round += 1) {
      const archived = await archiveStaleGames();
      total += archived;
      if (archived === 0) break;
    }
    await recordAdminAction(request, "tables.sweep", null, { archived: total });
    return NextResponse.json({ archived: total });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not sweep stale tables.");
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
