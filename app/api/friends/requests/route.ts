import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRegisteredProfile } from "@/lib/server/api-auth";
import { sendFriendRequest } from "@/lib/server/friends-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

const bodySchema = z.object({ profileId: z.string().uuid() });

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "friends:request", 10, 60 * 1000);
  if (limited) return limited;

  try {
    const auth = await requireRegisteredProfile(request, "Create an account to add friends.");
    if (auth.response) return auth.response;

    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid player." }, { status: 400 });
    }

    const result = await sendFriendRequest(auth.profile.id, parsed.data.profileId);

    if (result.status === "unknown_profile") {
      return NextResponse.json({ error: "That player no longer exists." }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (error) {
    const message = publicErrorMessage(error, "Could not send that friend request.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
