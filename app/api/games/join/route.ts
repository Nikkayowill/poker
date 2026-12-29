import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { displayNameSchema } from "@/lib/profile/display-name";
import { SEATS_IN_PLAY, seatingRefusal } from "@/lib/game/engine";
import { toSnapshot } from "@/lib/game/snapshot";
import { catchUpForNewcomer, findGameByRoomCode, getStoredGame, persistenceMode } from "@/lib/server/game-store";
import { takeSeat } from "@/lib/server/paid-seat";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { withRequestSessionCookie } from "@/lib/server/session";
import { resolvePlayerForTableEntry } from "@/lib/server/table-entry";
import { resolveTierEntry } from "@/lib/server/tier-entry";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

const bodySchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{6}$/, "Room codes are 6 characters."),
  name: displayNameSchema.optional(),
  buyIn: z.number().int().positive().optional(),
});

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "games:join", 20, 60 * 1000);
  if (limited) return limited;
  try {
    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter the 6-character room code." }, { status: 400 });
    }
    const gameId = await findGameByRoomCode(parsed.data.code);
    if (!gameId) return NextResponse.json({ error: "That room code doesn't match a table." }, { status: 404 });
    const stored = await getStoredGame(gameId);
    if (!stored) return NextResponse.json({ error: "That room code doesn't match a table." }, { status: 404 });

    const resolved = await resolvePlayerForTableEntry(request, parsed.data.name);
    if (resolved instanceof NextResponse) return resolved;
    const { token } = resolved;
    const { profile } = resolved;

    const loaded = await catchUpForNewcomer(stored, token, profile.isRegistered);
    const alreadySeated = loaded.seats.some((seat) => seat.ownerToken === token);
    const refusal = seatingRefusal(loaded, token, profile.isRegistered);
    if (refusal === SEATS_IN_PLAY) {
      return NextResponse.json({ error: refusal, handInPlay: true }, { status: 409 });
    }
    if (refusal) return NextResponse.json({ error: refusal }, { status: 403 });
    const tierEntry = resolveTierEntry(
      request,
      token,
      loaded.tier,
      profile,
      parsed.data.buyIn,
      (config) => `You need at least ${config.minBuyIn.toLocaleString()} Gold to join this table.`,
      alreadySeated,
    );
    if (tierEntry instanceof NextResponse) return tierEntry;
    const { buyIn } = tierEntry;
    const seated = await takeSeat(loaded, token, profile, buyIn);

    const response = NextResponse.json({
      game: toSnapshot(seated.state, token),
      persistence: persistenceMode(),
      profile: seated.profile,
    });
    return withRequestSessionCookie(request, response, token);
  } catch (error) {
    const message = publicErrorMessage(error, "Could not join that table.");
    const status = message.includes("full") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
