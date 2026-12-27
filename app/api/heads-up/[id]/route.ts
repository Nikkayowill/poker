import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  joinHeadsUpTable,
  leaveHeadsUpTable,
  readHeadsUpTableById,
  toHeadsUpErrorResponse,
} from "@/lib/server/heads-up-service";
import { isBanned } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readOrCreateSessionToken, withRequestSessionCookie } from "@/lib/server/session";

export const runtime = "nodejs";

const joinSchema = z.object({ action: z.literal("join") });
const leaveSchema = z.object({ action: z.literal("leave") });
const bodySchema = z.discriminatedUnion("action", [joinSchema, leaveSchema]);

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const limited = await enforceRateLimit(request, "heads-up:table:read", 180, 60 * 1000);
  if (limited) return limited;

  const token = readOrCreateSessionToken(request);
  try {
    const { id } = await context.params;
    return withRequestSessionCookie(
      request,
      NextResponse.json(await readHeadsUpTableById(token, id)),
      token,
    );
  } catch (error) {
    return withRequestSessionCookie(request, toHeadsUpErrorResponse(error), token);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const limited = await enforceRateLimit(request, "heads-up:act", 60, 60 * 1000);
  if (limited) return limited;

  const token = readOrCreateSessionToken(request);
  try {
    const { id } = await context.params;
    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return withRequestSessionCookie(request, NextResponse.json({ error: "Send an action." }, { status: 400 }), token);
    }

    if (parsed.data.action === "join" && (await isBanned(token))) {
      return withRequestSessionCookie(
        request,
        NextResponse.json({ error: "Your account has been suspended." }, { status: 403 }),
        token,
      );
    }

    const result = parsed.data.action === "join"
      ? await joinHeadsUpTable(token, id)
      : await leaveHeadsUpTable(token, id);
    return withRequestSessionCookie(request, NextResponse.json(result), token);
  } catch (error) {
    return withRequestSessionCookie(request, toHeadsUpErrorResponse(error), token);
  }
}
