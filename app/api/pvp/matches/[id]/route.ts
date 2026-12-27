import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  playDuelMove,
  readDuelMatchById,
  resignDuelMatch,
  toDuelErrorResponse,
} from "@/lib/server/pvp-match-service";
import { isBanned } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readOrCreateSessionToken, withRequestSessionCookie } from "@/lib/server/session";

export const runtime = "nodejs";

/**
 * `version` pins a move to the state the player was looking at, so a retry cannot move twice. The service checks
 * the caller is one of the two players.
 */
const moveSchema = z.object({
  action: z.literal("move"),
  version: z.number().int().positive(),
  move: z.unknown(),
});

const resignSchema = z.object({
  action: z.literal("resign"),
});

const bodySchema = z.discriminatedUnion("action", [moveSchema, resignSchema]);

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const limited = await enforceRateLimit(request, "pvp:match:read", 180, 60 * 1000);
  if (limited) return limited;

  const token = readOrCreateSessionToken(request);
  try {
    const { id } = await context.params;
    return withRequestSessionCookie(
      request,
      NextResponse.json(await readDuelMatchById(token, id)),
      token,
    );
  } catch (error) {
    return withRequestSessionCookie(request, toDuelErrorResponse(error), token);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const limited = await enforceRateLimit(request, "pvp:match:act", 600, 60 * 1000);
  if (limited) return limited;

  const token = readOrCreateSessionToken(request);
  try {
    const { id } = await context.params;
    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return withRequestSessionCookie(
        request,
        NextResponse.json({ error: "Send a move." }, { status: 400 }),
        token,
      );
    }

    if (parsed.data.action === "move" && (await isBanned(token))) {
      return withRequestSessionCookie(
        request,
        NextResponse.json({ error: "Your account has been suspended." }, { status: 403 }),
        token,
      );
    }

    const result = parsed.data.action === "resign"
      ? await resignDuelMatch(token, id)
      : await playDuelMove(token, {
        matchId: id,
        version: parsed.data.version,
        move: parsed.data.move,
      });
    return withRequestSessionCookie(request, NextResponse.json(result), token);
  } catch (error) {
    return withRequestSessionCookie(request, toDuelErrorResponse(error), token);
  }
}
