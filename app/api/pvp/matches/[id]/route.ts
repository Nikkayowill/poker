import { NextResponse } from "next/server";
import { z } from "zod";
import {
  playDuelMove,
  readDuelMatchById,
  resignDuelMatch,
  toDuelErrorResponse,
} from "@/lib/server/pvp-match-service";
import { isBanned } from "@/lib/server/profile-store";
import { SUSPENDED, refuse, sessionRoute } from "@/lib/server/session-route";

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

export const GET = sessionRoute<{ params: Promise<{ id: string }> }>(
  "pvp:match:read",
  180,
  toDuelErrorResponse,
  async (request, token, context) => {
    const { id } = await context.params;
    return NextResponse.json(await readDuelMatchById(token, id));
  },
);

export const POST = sessionRoute<{ params: Promise<{ id: string }> }>(
  "pvp:match:act",
  600,
  toDuelErrorResponse,
  async (request, token, context) => {
    const { id } = await context.params;
    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return refuse("Send a move.", 400);
    }

    if (parsed.data.action === "move" && (await isBanned(token))) {
      return refuse(SUSPENDED, 403);
    }

    const result = parsed.data.action === "resign"
      ? await resignDuelMatch(token, id)
      : await playDuelMove(token, {
        matchId: id,
        version: parsed.data.version,
        move: parsed.data.move,
      });
    return NextResponse.json(result);
  },
);
