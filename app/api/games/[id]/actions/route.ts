import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { applyPlayerAction } from "@/lib/game/engine";
import { toSnapshot } from "@/lib/game/snapshot";
import { isSeatRebuyEligible } from "@/lib/game/rebuy";
import { clampBuyIn } from "@/lib/game/tiers";
import { loadGameWithTimeouts, logTurn, persistenceMode, updateStoredGame } from "@/lib/server/game-store";
import { creditGold, creditGoldByProfileLedgered, ensureProfile, isBanned, spendGold } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { onHandCompleted } from "@/lib/server/hand-completion";
import { settleTournamentIfDecided } from "@/lib/server/tournament-settlement";
import { readSessionToken } from "@/lib/server/session";
import type { PlayerProfile } from "@/lib/profile/types";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("fold") }),
  z.object({ type: z.literal("check") }),
  z.object({ type: z.literal("call") }),
  z.object({ type: z.literal("raise"), amount: z.number().int().positive() }),
  z.object({ type: z.literal("all-in") }),
  z.object({ type: z.literal("next-hand") }),
  z.object({ type: z.literal("leave-seat") }),
  z.object({ type: z.literal("rebuy"), amount: z.number().int().positive() }),
]);

const bodySchema = z.object({
  action: actionSchema,
  expectedVersion: z.number().int().nonnegative().optional(),
});

const paramsSchema = z.object({ id: z.string().uuid() });

async function creditCashOut(ownerToken: string, amount: number, correlationId: string): Promise<PlayerProfile | null> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const owner = await ensureProfile(ownerToken);
      const credited = await creditGoldByProfileLedgered(owner.id, amount, correlationId, "cash_out");
      if (!credited.success) throw new Error("Profile not found.");
      return await ensureProfile(ownerToken);
    } catch (error) {
      console.error("games.cash_out_credit_failed", { correlationId, amount, attempt, error });
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 150 * 2 ** attempt));
    }
  }
  console.error("games.cash_out_lost", { correlationId, amount });
  return null;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const limited = await enforceRateLimit(request, "games:action", 40, 10 * 1000);
  if (limited) return limited;
  try {
    const ownerToken = readSessionToken(request);
    if (!ownerToken) return NextResponse.json({ error: "Your table session expired." }, { status: 401 });
    if (await isBanned(ownerToken)) {
      return NextResponse.json({ error: "Your account has been suspended." }, { status: 403 });
    }
    const raw = await request.json();
    const parsed = bodySchema.safeParse(
      raw && typeof raw === "object" && "action" in raw ? raw : { action: raw },
    );
    if (!parsed.success) return NextResponse.json({ error: "Invalid poker action." }, { status: 400 });
    const paramsParsed = paramsSchema.safeParse(await context.params);
    if (!paramsParsed.success) return NextResponse.json({ error: "Table not found." }, { status: 404 });
    const { id } = paramsParsed.data;
    const game = await loadGameWithTimeouts(id);
    if (!game) return NextResponse.json({ error: "Table not found." }, { status: 404 });

    let profile: PlayerProfile | undefined = (await settleTournamentIfDecided(game, ownerToken)) ?? undefined;

    const actorSeat = game.seats.find((seat) => seat.ownerToken === ownerToken);
    if (game.isPrivate && !actorSeat) {
      return NextResponse.json({ error: "You are not seated at this table." }, { status: 403 });
    }
    // Kept from before the action, because leaving clears the seat's owner.
    const actorSeatId = actorSeat?.id;

    // A retried or double-tapped action carries the version its player saw. Applying it to a newer table would be
    // a second bet, so answer 409 with the current state.
    const { expectedVersion } = parsed.data;
    if (typeof expectedVersion === "number" && expectedVersion !== game.version) {
      return NextResponse.json(
        {
          error: "That action was already applied.",
          stale: true,
          game: toSnapshot(game, ownerToken),
          persistence: persistenceMode(),
          ...(profile ? { profile } : {}),
        },
        { status: 409 },
      );
    }

    let action = parsed.data.action;
    let goldSpent = 0;

    // Read before applying, because vacateSeat clears the seat. Never for a tournament seat: leaving there is a
    // forfeit, and crediting its stack would mint Gold on top of the escrowed pot.
    const cashOutAmount = action.type === "leave-seat" && !game.tournament
      ? game.seats.find((seat) => seat.ownerToken === ownerToken)?.stack ?? 0
      : 0;

    if (action.type === "rebuy") {
      if (game.tournament) {
        return NextResponse.json(
          {
            error: game.tournament.format === "heads_up"
              ? "There are no rebuys in a heads-up match."
              : "This is a Sit & Go -- there's no rebuy.",
          },
          { status: 409 },
        );
      }
      const seat = game.seats.find((candidate) => candidate.ownerToken === ownerToken);
      if (!seat) return NextResponse.json({ error: "You are not seated at this table." }, { status: 403 });
      if (seat.stack > 0) {
        return NextResponse.json({ error: "Your seat still has chips." }, { status: 409 });
      }
      if (!isSeatRebuyEligible(game.status, seat.status)) {
        return NextResponse.json({ error: "Wait for this hand to finish deciding your seat." }, { status: 409 });
      }
      const clamped = clampBuyIn(game.tier, action.amount);
      profile = await spendGold(ownerToken, clamped);
      goldSpent = clamped;
      action = { type: "rebuy", amount: clamped };
    }

    try {
      const wasComplete = game.status === "complete";
      const wasAlreadyDecided = Boolean(game.tournament?.winnerProfileId);
      const updated = applyPlayerAction(game, action, ownerToken);
      logTurn(updated, "player action applied", { action: action.type, expectedVersion });
      await updateStoredGame(updated, action, ownerToken);
      // Only after the departure is durably persisted -- crediting first
      // would pay out a player whose seat never actually got released.
      if (cashOutAmount > 0) {
        // The seat is already released, so a failure here loses the player
        // their chips. Retried under one id so a late retry cannot pay twice.
        const correlationId = `cashout:${updated.id}:${updated.version}:${actorSeatId}`;
        profile = (await creditCashOut(ownerToken, cashOutAmount, correlationId)) ?? profile;
      }
      if (updated.tournament?.winnerProfileId && !wasAlreadyDecided) {
        const settledProfile = await settleTournamentIfDecided(updated, ownerToken);
        if (settledProfile) profile = settledProfile;
      }
      if (!wasComplete && updated.status === "complete") {
        void onHandCompleted(updated).catch((error) => {
          console.error("Could not record hand stats", error);
        });
      }
      return NextResponse.json({
        game: toSnapshot(updated, ownerToken),
        persistence: persistenceMode(),
        ...(cashOutAmount > 0 ? { cashedOut: cashOutAmount } : {}),
        ...(profile ? { profile } : {}),
      });
    } catch (applyError) {
      if (goldSpent > 0) {
        profile = await creditGold(ownerToken, goldSpent).catch((error) => {
          console.error("games.rebuy_refund_failed", { gameId: game.id, amount: goldSpent, error });
          return profile;
        });
      }
      throw applyError;
    }
  } catch (error) {
    const message = publicErrorMessage(error, "That action could not be completed.");
    const status = message.includes("not seated") ? 403 : 409;
    return NextResponse.json({ error: message }, { status });
  }
}
