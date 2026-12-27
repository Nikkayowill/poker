import { NextRequest, NextResponse } from "next/server";
import { requireRegisteredProfile } from "@/lib/server/api-auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { getPendingTableInvites, TABLE_INVITE_TTL_MS } from "@/lib/server/table-invite-store";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

const POLL_LIMIT_PER_MINUTE = 120;

const GUEST_MESSAGE = "Create an account to get table invites.";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "invites:pending", POLL_LIMIT_PER_MINUTE, 60 * 1000);
  if (limited) return limited;

  try {
    const auth = await requireRegisteredProfile(request, GUEST_MESSAGE);
    if (auth.response) return auth.response;

    const invites = await getPendingTableInvites(auth.profile.id);

    return NextResponse.json({ invites, ttlMs: TABLE_INVITE_TTL_MS });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not load your invites.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
