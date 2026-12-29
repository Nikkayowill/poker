import { NextResponse } from "next/server";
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
import { refuseStakedEntry } from "@/lib/server/staked-entry";
import { SUSPENDED, refuse, sessionRoute } from "@/lib/server/session-route";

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

export const GET = sessionRoute<{ params: Promise<{ id: string }> }>(
  "cribbage:table:read",
  180,
  toCribbageErrorResponse,
  async (request, token, context) => {
    const { id } = await context.params;
    return NextResponse.json(await readCribbageTableById(token, id));
  },
);

export const POST = sessionRoute<{ params: Promise<{ id: string }> }>(
  "cribbage:act",
  600,
  toCribbageErrorResponse,
  async (request, token, context) => {
    const { id } = await context.params;
    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return refuse("Send an action.", 400);
    }

    const { action } = parsed.data;
    const refused = action === "join" ? await refuseStakedEntry(token) : null;
    if (refused) return refused;
    if ((action === "start" || action === "move") && (await isBanned(token))) {
      return refuse(SUSPENDED, 403);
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
    return NextResponse.json(result);
  },
);
