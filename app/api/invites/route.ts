import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRegisteredProfile } from "@/lib/server/api-auth";
import { getStoredGame } from "@/lib/server/game-store";
import { sendPushToProfile } from "@/lib/server/push-service";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { createTableInvite } from "@/lib/server/table-invite-store";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

const bodySchema = z.object({
  profileId: z.string().uuid(),
  gameId: z.string().uuid(),
});

const GUEST_MESSAGE = "Create an account to invite players to your table.";

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "invites:send", 10, 60 * 1000);
  if (limited) return limited;

  try {
    const auth = await requireRegisteredProfile(request, GUEST_MESSAGE);
    if (auth.response) return auth.response;

    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid invite." }, { status: 400 });
    }

    // createTableInvite does not check that the inviter sits at this table. Only the request holds the session
    // token that proves it.
    const token = readSessionToken(request);
    const game = token ? await getStoredGame(parsed.data.gameId) : null;
    if (!game || !game.seats.some((seat) => seat.ownerToken === token)) {
      return NextResponse.json(
        { error: "Sit down at the table before inviting anyone to it." },
        { status: 403 },
      );
    }

    const result = await createTableInvite(auth.profile.id, parsed.data.profileId, parsed.data.gameId);

    if (result.status === "unknown_profile") {
      return NextResponse.json({ error: "That player no longer exists." }, { status: 404 });
    }
    if (result.status === "sent") {
      // After the answer: a slow push service must not hold up the invite.
      after(() => sendPushToProfile(parsed.data.profileId, {
        title: `${auth.profile.displayName} invited you to a table`,
        body: `Blinds ${game.smallBlind.toLocaleString()}/${game.bigBlind.toLocaleString()}. The invite lasts 5 minutes.`,
        url: "/",
      }).catch((error) => console.error("invites.push_failed", { inviteId: result.inviteId, error })));
    }
    return NextResponse.json(result);
  } catch (error) {
    const message = publicErrorMessage(error, "Could not send that invite.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
