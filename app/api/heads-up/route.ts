import { NextResponse } from "next/server";
import { z } from "zod";
import { STAKES_TIERS } from "@/lib/game/tiers";
import {
  openHeadsUpInvite,
  openHeadsUpQuickPlay,
  readMyHeadsUpTable,
  readPendingHeadsUpInviteFor,
  toHeadsUpErrorResponse,
} from "@/lib/server/heads-up-service";
import { ensureProfile } from "@/lib/server/profile-store";
import { refuseStakedEntry } from "@/lib/server/staked-entry";
import { refuse, sessionRoute } from "@/lib/server/session-route";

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

export const GET = sessionRoute(
  "heads-up:read",
  120,
  toHeadsUpErrorResponse,
  async (request, token) => {
    const mine = await readMyHeadsUpTable(token);
    const invites = mine.table ? [] : await readPendingHeadsUpInviteFor((await ensureProfile(token)).id);
    return NextResponse.json({ table: mine.table, invites, profile: mine.profile });
  },
);

// Every accepted call here escrows Gold, same posture as cribbage:open.
export const POST = sessionRoute(
  "heads-up:open",
  30,
  toHeadsUpErrorResponse,
  async (request, token) => {
    const refused = await refuseStakedEntry(token);
    if (refused) return refused;
    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return refuse("Choose a stakes tier to play heads-up.", 400);
    }

    const result = parsed.data.action === "quick-play"
      ? await openHeadsUpQuickPlay(token, parsed.data.tier)
      : await openHeadsUpInvite(token, parsed.data.tier, parsed.data.friendProfileId);
    return NextResponse.json(result);
  },
);
