import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRegisteredProfile } from "@/lib/server/api-auth";
import { getArchivedHand } from "@/lib/server/hand-archive-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

const paramsSchema = z.object({
  gameId: z.string().uuid(),
  hand: z.coerce.number().int().positive(),
});

/**
 * A hand the caller did not play is a 404, not a 403: that it exists is not theirs to learn. The store redacts
 * hole cards.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ gameId: string; hand: string }> },
) {
  const limited = await enforceRateLimit(request, "history:read", 120, 60 * 1000);
  if (limited) return limited;

  try {
    const auth = await requireRegisteredProfile(
      request,
      "Create an account to keep and review your hand history.",
      "Sign in to review your hand history.",
    );
    if (auth.response) return auth.response;

    const parsed = paramsSchema.safeParse(await context.params);
    if (!parsed.success) {
      return NextResponse.json({ error: "Hand not found." }, { status: 404 });
    }

    const hand = await getArchivedHand(auth.profile.id, parsed.data.gameId, parsed.data.hand);
    if (!hand) return NextResponse.json({ error: "Hand not found." }, { status: 404 });

    return NextResponse.json({ hand });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not load that hand.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
