import { NextResponse } from "next/server";
import { z } from "zod";
import {
  joinHeadsUpTable,
  leaveHeadsUpTable,
  readHeadsUpTableById,
  toHeadsUpErrorResponse,
} from "@/lib/server/heads-up-service";
import { refuseStakedEntry } from "@/lib/server/staked-entry";
import { refuse, sessionRoute } from "@/lib/server/session-route";

export const runtime = "nodejs";

const joinSchema = z.object({ action: z.literal("join") });
const leaveSchema = z.object({ action: z.literal("leave") });
const bodySchema = z.discriminatedUnion("action", [joinSchema, leaveSchema]);

export const GET = sessionRoute<{ params: Promise<{ id: string }> }>(
  "heads-up:table:read",
  180,
  toHeadsUpErrorResponse,
  async (request, token, context) => {
    const { id } = await context.params;
    return NextResponse.json(await readHeadsUpTableById(token, id));
  },
);

export const POST = sessionRoute<{ params: Promise<{ id: string }> }>(
  "heads-up:act",
  60,
  toHeadsUpErrorResponse,
  async (request, token, context) => {
    const { id } = await context.params;
    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return refuse("Send an action.", 400);
    }

    const refused = parsed.data.action === "join" ? await refuseStakedEntry(token) : null;
    if (refused) return refused;

    const result = parsed.data.action === "join"
      ? await joinHeadsUpTable(token, id)
      : await leaveHeadsUpTable(token, id);
    return NextResponse.json(result);
  },
);
