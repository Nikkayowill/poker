import { NextResponse } from "next/server";
import { z } from "zod";
import {
  acceptDuelChallenge,
  cancelDuelChallenge,
  toDuelErrorResponse,
} from "@/lib/server/pvp-match-service";
import { refuseStakedEntry } from "@/lib/server/staked-entry";
import { refuse, sessionRoute } from "@/lib/server/session-route";

export const runtime = "nodejs";

const actionSchema = z.object({
  action: z.enum(["accept", "cancel"]),
});

export const POST = sessionRoute<{ params: Promise<{ id: string }> }>(
  "pvp:challenge:respond",
  60,
  toDuelErrorResponse,
  async (request, token, context) => {
    const { id } = await context.params;
    const parsed = actionSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return refuse("Accept or cancel.", 400);
    }

    if (parsed.data.action === "cancel") {
      const result = await cancelDuelChallenge(token, id);
      return NextResponse.json(result);
    }

    // Only the accept path is gated: withdrawing your own escrow is getting your Gold back, and a suspended
    // account must still be able to.
    const refused = await refuseStakedEntry(token);
    if (refused) return refused;
    const result = await acceptDuelChallenge(token, id);
    return NextResponse.json(result);
  },
);
