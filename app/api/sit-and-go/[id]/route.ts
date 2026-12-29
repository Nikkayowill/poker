import { NextResponse } from "next/server";
import { z } from "zod";
import {
  joinSitAndGoTable,
  leaveSitAndGoTable,
  readSitAndGoTableById,
  toSitAndGoErrorResponse,
} from "@/lib/server/sit-and-go-service";
import { refuseStakedEntry } from "@/lib/server/staked-entry";
import { refuse, sessionRoute } from "@/lib/server/session-route";

export const runtime = "nodejs";

const joinSchema = z.object({ action: z.literal("join") });
const leaveSchema = z.object({ action: z.literal("leave") });

const bodySchema = z.discriminatedUnion("action", [joinSchema, leaveSchema]);

export const GET = sessionRoute<{ params: Promise<{ id: string }> }>(
  "sit-and-go:table:read",
  180,
  toSitAndGoErrorResponse,
  async (request, token, context) => {
    const { id } = await context.params;
    return NextResponse.json(await readSitAndGoTableById(token, id));
  },
);

export const POST = sessionRoute<{ params: Promise<{ id: string }> }>(
  "sit-and-go:act",
  60,
  toSitAndGoErrorResponse,
  async (request, token, context) => {
    const { id } = await context.params;
    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return refuse("Send an action.", 400);
    }

    const refused = parsed.data.action === "join" ? await refuseStakedEntry(token) : null;
    if (refused) return refused;

    const result = await (async () => {
      switch (parsed.data.action) {
        case "join":
          return joinSitAndGoTable(token, id);
        case "leave":
          return leaveSitAndGoTable(token, id);
      }
    })();
    return NextResponse.json(result);
  },
);
