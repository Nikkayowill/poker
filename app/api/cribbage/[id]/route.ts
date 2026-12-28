import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  joinCribbageTable,
  leaveCribbageTable,
  playCribbageMove,
  readCribbageTableById,
  resignCribbageTable,
  startCribbageTableAsHost,
  toCribbageErrorResponse,
} from "@/lib/server/cribbage-service";
import { isBanned } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readOrCreateSessionToken, withRequestSessionCookie } from "@/lib/server/session";
import { refuseStakedEntry } from "@/lib/server/staked-entry";
import { SUSPENDED, refuse } from "@/lib/server/session-route";

export const runtime = "nodejs";

/** `version` pins a move to the state the player was looking at, so a retry cannot move twice. */

const joinSchema = z.object({ action: z.literal("join") });
const startSchema = z.object({ action: z.literal("start") });
const leaveSchema = z.object({ action: z.literal("leave") });
const moveSchema = z.object({
  action: z.literal("move"),
  version: z.number().int().positive(),
  move: z.unknown(),
});
const resignSchema = z.object({ action: z.literal("resign") });

const bodySchema = z.discriminatedUnion("action", [
  joinSchema,
  startSchema,
  leaveSchema,
  moveSchema,
  resignSchema,
]);

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const limited = await enforceRateLimit(request, "cribbage:table:read", 180, 60 * 1000);
  if (limited) return limited;

  const token = readOrCreateSessionToken(request);
  try {
    const { id } = await context.params;
    return withRequestSessionCookie(
      request,
      NextResponse.json(await readCribbageTableById(token, id)),
      token,
    );
  } catch (error) {
    return withRequestSessionCookie(request, toCribbageErrorResponse(error), token);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const limited = await enforceRateLimit(request, "cribbage:act", 600, 60 * 1000);
  if (limited) return limited;

  const token = readOrCreateSessionToken(request);
  try {
    const { id } = await context.params;
    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return withRequestSessionCookie(
        request,
        NextResponse.json({ error: "Send an action." }, { status: 400 }),
        token,
      );
    }

    const { action } = parsed.data;
    const refused = action === "join" ? await refuseStakedEntry(token) : null;
    if (refused) return withRequestSessionCookie(request, refused, token);
    if ((action === "start" || action === "move") && (await isBanned(token))) {
      return withRequestSessionCookie(request, refuse(SUSPENDED, 403), token);
    }

    const result = await (async () => {
      switch (parsed.data.action) {
        case "join":
          return joinCribbageTable(token, id);
        case "start":
          return startCribbageTableAsHost(token, id);
        case "leave":
          return leaveCribbageTable(token, id);
        case "move":
          return playCribbageMove(token, { tableId: id, version: parsed.data.version, move: parsed.data.move });
        case "resign":
          return resignCribbageTable(token, id);
      }
    })();
    return withRequestSessionCookie(request, NextResponse.json(result), token);
  } catch (error) {
    return withRequestSessionCookie(request, toCribbageErrorResponse(error), token);
  }
}
