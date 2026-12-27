import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  acceptDuelChallenge,
  cancelDuelChallenge,
  toDuelErrorResponse,
} from "@/lib/server/pvp-match-service";
import { isBanned } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readOrCreateSessionToken, withRequestSessionCookie } from "@/lib/server/session";

export const runtime = "nodejs";

const actionSchema = z.object({
  action: z.enum(["accept", "cancel"]),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const limited = await enforceRateLimit(request, "pvp:challenge:respond", 60, 60 * 1000);
  if (limited) return limited;

  const token = readOrCreateSessionToken(request);
  try {
    const { id } = await context.params;
    const parsed = actionSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return withRequestSessionCookie(
        request,
        NextResponse.json({ error: "Accept or cancel." }, { status: 400 }),
        token,
      );
    }

    if (parsed.data.action === "cancel") {
      const result = await cancelDuelChallenge(token, id);
      return withRequestSessionCookie(request, NextResponse.json(result), token);
    }

    // Only the accept path is ban-gated: withdrawing your own escrow is
    // getting your Gold back, and a suspended account must still be able to.
    if (await isBanned(token)) {
      return withRequestSessionCookie(
        request,
        NextResponse.json({ error: "Your account has been suspended." }, { status: 403 }),
        token,
      );
    }
    const result = await acceptDuelChallenge(token, id);
    return withRequestSessionCookie(request, NextResponse.json(result), token);
  } catch (error) {
    return withRequestSessionCookie(request, toDuelErrorResponse(error), token);
  }
}
