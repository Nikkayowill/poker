import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRegisteredProfile } from "@/lib/server/api-auth";
import { redeemFriendInviteCode } from "@/lib/server/friends-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

const bodySchema = z.object({ code: z.string().trim().min(1).max(32) });

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "friends:invite-code:redeem", 10, 60 * 1000);
  if (limited) return limited;

  try {
    const auth = await requireRegisteredProfile(request, "Create an account to add friends.");
    if (auth.response) return auth.response;

    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter an invite code." }, { status: 400 });
    }

    const result = await redeemFriendInviteCode(auth.profile.id, parsed.data.code);

    if (result.status === "invalid_code") {
      return NextResponse.json({ error: "That invite code isn't valid." }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (error) {
    const message = publicErrorMessage(error, "Could not add that friend.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
