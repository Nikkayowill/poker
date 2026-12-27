import { NextRequest, NextResponse } from "next/server";
import { removePushSubscription } from "@/lib/server/push-subscription-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

/** By endpoint alone: a service worker calls this with no session, and an endpoint is unique to its device. */
export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "push:unsubscribe", 20, 60 * 1000);
  if (limited) return limited;
  try {
    const token = readSessionToken(request);
    if (!token) return NextResponse.json({ error: "Your profile session expired." }, { status: 401 });

    const body = await request.json().catch(() => null);
    const endpoint = typeof body?.endpoint === "string" ? body.endpoint : null;
    if (!endpoint) return NextResponse.json({ error: "Missing endpoint." }, { status: 400 });

    await removePushSubscription(endpoint);
    return NextResponse.json({ unsubscribed: true });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not remove your subscription.");
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
