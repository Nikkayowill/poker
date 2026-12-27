import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRegisteredProfile } from "@/lib/server/api-auth";
import { getFriendsOverview, removeFriend } from "@/lib/server/friends-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

const GUEST_MESSAGE = "Create an account to add friends.";

const targetSchema = z.object({ profileId: z.string().uuid() });

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "friends:read", 120, 60 * 1000);
  if (limited) return limited;

  try {
    const auth = await requireRegisteredProfile(request, GUEST_MESSAGE);
    if (auth.response) return auth.response;

    return NextResponse.json(await getFriendsOverview(auth.profile.id));
  } catch (error) {
    const message = publicErrorMessage(error, "Could not load your friends.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const limited = await enforceRateLimit(request, "friends:mutate", 30, 60 * 1000);
  if (limited) return limited;

  try {
    const auth = await requireRegisteredProfile(request, GUEST_MESSAGE);
    if (auth.response) return auth.response;

    const parsed = targetSchema.safeParse({
      profileId: request.nextUrl.searchParams.get("profileId") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid player." }, { status: 400 });
    }

    const removed = await removeFriend(auth.profile.id, parsed.data.profileId);
    return NextResponse.json({ removed });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not remove that friend.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
