import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { claimSeat, seatingRefusal, toSnapshot } from "@/lib/game/engine";
import { clampBuyIn, TIER_CONFIG } from "@/lib/game/tiers";
import { requireRegisteredProfile } from "@/lib/server/api-auth";
import { getStoredGame, persistenceMode, persistSeatClaim } from "@/lib/server/game-store";
import { creditGold, isBanned, spendGold } from "@/lib/server/profile-store";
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

    // Judged on the copy being written. The player may have left or sat down since the first read, and a stale
    // answer here hands out a free stack or charges for nothing.
    const alreadySeated = game.seats.some((seat) => seat.ownerToken === token);
    let profile = auth.profile;
    const refusal = seatingRefusal(game, token, profile.isRegistered);
    if (refusal) return NextResponse.json({ error: refusal }, { status: 403 });
    if (!alreadySeated) profile = await spendGold(token, buyIn);

    let state;
    let seatIndex;
    try {
      const beforeVersion = game.version;
      ({ state, seatIndex } = claimSeat(game, token, profile, buyIn));
      if (state.version !== beforeVersion) {
        await persistSeatClaim(state, state.seats[seatIndex].id);
      }
    } catch (claimError) {
      if (!alreadySeated) {
        profile = await creditGold(token, buyIn).catch((error) => {
          console.error("invites.accept_refund_failed", { gameId: game.id, profileId: profile.id, buyIn, error });
          return profile;
        });
      }
      const message = publicErrorMessage(claimError, "Could not take that seat.");
      return NextResponse.json({ error: message }, { status: 409 });
    }

    return NextResponse.json({
      status: "accepted",
      game: toSnapshot(state, token),
      persistence: persistenceMode(),
      profile,
    });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not answer that invite.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
