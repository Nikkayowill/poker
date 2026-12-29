import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toSnapshot } from "@/lib/game/snapshot";
import {
  advanceStoredGameWithTimeouts,
  getStoredGame,
  persistenceMode,
} from "@/lib/server/game-store";
import { isBanned } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { settleTournamentIfDecided } from "@/lib/server/tournament-settlement";
import { publicErrorMessage } from "@/lib/server/public-error";
import type { PlayerProfile } from "@/lib/profile/types";

export const runtime = "nodejs";

const paramsSchema = z.object({ id: z.string().uuid() });

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const limited = await enforceRateLimit(request, "games:advance", 120, 60 * 1000);
  if (limited) return limited;

  try {
    const ownerToken = readSessionToken(request);
    if (!ownerToken) {
      return NextResponse.json({ error: "Your table session expired." }, { status: 401 });
    }
    if (await isBanned(ownerToken)) {
      return NextResponse.json({ error: "Your account has been suspended." }, { status: 403 });
    }

    const paramsParsed = paramsSchema.safeParse(await context.params);
    if (!paramsParsed.success) {
      return NextResponse.json({ error: "Table not found." }, { status: 404 });
    }

    const game = await getStoredGame(paramsParsed.data.id);
    if (!game) return NextResponse.json({ error: "Table not found." }, { status: 404 });
    if (!game.seats.some((seat) => seat.ownerToken === ownerToken)) {
      return NextResponse.json(
        { error: "Only a seated player can advance the table clock." },
        { status: 403 },
      );
    }

    const wasAlreadyFinished = Boolean(game.tournament?.winnerProfileId);
    const advanced = await advanceStoredGameWithTimeouts(game);
    let profile: PlayerProfile | undefined;
    if (!wasAlreadyFinished) {
      profile = (await settleTournamentIfDecided(advanced, ownerToken)) ?? undefined;
    }
    const deadline = Date.parse(advanced.turnDeadlineAt ?? advanced.nextHandAt ?? "");
    const retryAfterMs = Number.isFinite(deadline)
      ? Math.max(0, deadline - Date.now())
      : null;

    return NextResponse.json({
      game: toSnapshot(advanced, ownerToken),
      persistence: persistenceMode(),
      retryAfterMs,
      ...(profile ? { profile } : {}),
    });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not advance the table.");
    return NextResponse.json({ error: message }, { status: 409 });
  }
}
