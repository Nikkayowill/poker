import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SEATS_IN_PLAY, seatingRefusal } from "@/lib/game/engine";
import { toSnapshot } from "@/lib/game/snapshot";
import { clampBuyIn, TIER_CONFIG } from "@/lib/game/tiers";
import { requireRegisteredProfile } from "@/lib/server/api-auth";
import { catchUpForNewcomer, getStoredGame, persistenceMode } from "@/lib/server/game-store";
import { takeSeat } from "@/lib/server/paid-seat";
import { isBanned } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { SUSPENDED } from "@/lib/server/session-route";
import { findPendingTableInvite, respondToTableInvite } from "@/lib/server/table-invite-store";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

const paramsSchema = z.object({ id: z.string().uuid() });
const bodySchema = z.object({
  action: z.enum(["accept", "decline"]),
  buyIn: z.number().int().positive().optional(),
});

const GUEST_MESSAGE = "Create an account to get table invites.";

/** Accepting redeems the invite into a seat here. The room code never leaves the server. */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const limited = await enforceRateLimit(request, "invites:respond", 30, 60 * 1000);
  if (limited) return limited;

  try {
    const auth = await requireRegisteredProfile(request, GUEST_MESSAGE);
    if (auth.response) return auth.response;
    // Non-null: requireRegisteredProfile 401s without one.
    const token = readSessionToken(request)!;

    const parsedParams = paramsSchema.safeParse(await context.params);
    const parsedBody = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsedParams.success || !parsedBody.success) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    if (parsedBody.data.action === "decline") {
      const declined = await respondToTableInvite(auth.profile.id, parsedParams.data.id, "decline");
      if (declined.status === "not_found") {
        return NextResponse.json({ error: "That invite is no longer open." }, { status: 404 });
      }
      return NextResponse.json(declined);
    }

    if (await isBanned(token)) return NextResponse.json({ error: SUSPENDED }, { status: 403 });

    const pending = await findPendingTableInvite(auth.profile.id, parsedParams.data.id);
    if (!pending) {
      return NextResponse.json({ error: "That invite is no longer open." }, { status: 404 });
    }
    const preview = await getStoredGame(pending.gameId);
    if (!preview || preview.status !== "playing") {
      return NextResponse.json({ error: "That table has finished." }, { status: 410 });
    }
    const wasSeated = preview.seats.some((seat) => seat.ownerToken === token);
    if (!wasSeated && !preview.seats.some((seat) => seat.ownerToken === null)) {
      return NextResponse.json({ error: "That table filled up." }, { status: 409 });
    }
    // Before the invite is used up, so it is still there to answer once the hand is over.
    const { isRegistered } = auth.profile;
    const ready = await catchUpForNewcomer(preview, token, isRegistered);
    if (ready.status !== "playing" || seatingRefusal(ready, token, isRegistered) === SEATS_IN_PLAY) {
      return NextResponse.json({ error: SEATS_IN_PLAY }, { status: 409 });
    }

    const config = TIER_CONFIG[preview.tier];
    const buyIn = clampBuyIn(preview.tier, parsedBody.data.buyIn ?? config.minBuyIn);
    // Re-seating an existing seat costs nothing, so only a genuine sit-down is
    // gated on the balance.
    if (!wasSeated && !auth.profile.unlimitedGold && auth.profile.goldBalance < config.minBuyIn) {
      return NextResponse.json(
        { error: `You need at least ${config.minBuyIn.toLocaleString()} Gold to join this table.` },
        { status: 400 },
      );
    }

    const accepted = await respondToTableInvite(auth.profile.id, parsedParams.data.id, "accept");
    if (accepted.status !== "accepted") {
      return NextResponse.json({ error: "That invite is no longer open." }, { status: 404 });
    }

    // Re-read: claimSeat writes into the state it is given, and a stale copy would let two players hold the same
    // chair.
    const game = await getStoredGame(accepted.gameId);
    if (!game || game.status !== "playing") {
      return NextResponse.json({ error: "That table has finished." }, { status: 410 });
    }

    const refusal = seatingRefusal(game, token, auth.profile.isRegistered);
    if (refusal) return NextResponse.json({ error: refusal }, { status: 403 });
    // takeSeat judges "already seated" on this copy. The player may have left or sat down since the first read, and
    // a stale answer would hand out a free stack or charge for nothing.
    let seated;
    try {
      seated = await takeSeat(game, token, auth.profile, buyIn);
    } catch (claimError) {
      const message = publicErrorMessage(claimError, "Could not take that seat.");
      return NextResponse.json({ error: message }, { status: 409 });
    }

    return NextResponse.json({
      status: "accepted",
      game: toSnapshot(seated.state, token),
      persistence: persistenceMode(),
      profile: seated.profile,
    });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not answer that invite.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
