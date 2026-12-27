import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { STAKES_TIERS } from "@/lib/game/tiers";
import {
  openHeadsUpInvite,
  openHeadsUpQuickPlay,
  readMyHeadsUpTable,
  readPendingHeadsUpInviteFor,
  toHeadsUpErrorResponse,
} from "@/lib/server/heads-up-service";
import { ensureProfile, isBanned } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readOrCreateSessionToken, withRequestSessionCookie } from "@/lib/server/session";

export const runtime = "nodejs";

const quickPlaySchema = z.object({
  action: z.literal("quick-play"),
  tier: z.enum(STAKES_TIERS),
});
const inviteSchema = z.object({
  action: z.literal("invite"),
  tier: z.enum(STAKES_TIERS),
  friendProfileId: z.string().uuid(),
});
const bodySchema = z.discriminatedUnion("action", [quickPlaySchema, inviteSchema]);

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "heads-up:read", 120, 60 * 1000);
  if (limited) return limited;

  const token = readOrCreateSessionToken(request);
  try {
    const mine = await readMyHeadsUpTable(token);
    const invites = mine.table ? [] : await readPendingHeadsUpInviteFor((await ensureProfile(token)).id);
    return withRequestSessionCookie(
      request,
      NextResponse.json({ table: mine.table, invites, profile: mine.profile }),
      token,
    );
  } catch (error) {
    return withRequestSessionCookie(request, toHeadsUpErrorResponse(error), token);
  }
}

export async function POST(request: NextRequest) {
  // Every accepted call here escrows Gold, same posture as cribbage:open.
  const limited = await enforceRateLimit(request, "heads-up:open", 30, 60 * 1000);
  if (limited) return limited;

  const token = readOrCreateSessionToken(request);
  try {
    if (await isBanned(token)) {
      return withRequestSessionCookie(
        request,
        NextResponse.json({ error: "Your account has been suspended." }, { status: 403 }),
        token,
      );
    }
    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return withRequestSessionCookie(
        request,
        NextResponse.json({ error: "Choose a stakes tier to play heads-up." }, { status: 400 }),
        token,
      );
    }

    const result = parsed.data.action === "quick-play"
      ? await openHeadsUpQuickPlay(token, parsed.data.tier)
      : await openHeadsUpInvite(token, parsed.data.tier, parsed.data.friendProfileId);
    return withRequestSessionCookie(request, NextResponse.json(result), token);
  } catch (error) {
    return withRequestSessionCookie(request, toHeadsUpErrorResponse(error), token);
  }
}
