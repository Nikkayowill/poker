import { NextRequest, NextResponse } from "next/server";
import { isAllowedPushEndpoint, isValidPushKey } from "@/lib/push/endpoint";
import { ensureProfile } from "@/lib/server/profile-store";
import { savePushSubscription } from "@/lib/server/push-subscription-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "push:subscribe", 20, 60 * 1000);
  if (limited) return limited;
  try {
    const token = readSessionToken(request);
    if (!token) return NextResponse.json({ error: "Your profile session expired." }, { status: 401 });

    const body = await request.json().catch(() => null);
    const endpoint = typeof body?.endpoint === "string" ? body.endpoint : null;
    const p256dh = typeof body?.p256dh === "string" ? body.p256dh : null;
    const auth = typeof body?.auth === "string" ? body.auth : null;
    if (!endpoint || !p256dh || !auth) {
      return NextResponse.json({ error: "Missing subscription details." }, { status: 400 });
    }
    if (!isAllowedPushEndpoint(endpoint) || !isValidPushKey(p256dh) || !isValidPushKey(auth)) {
      return NextResponse.json({ error: "That isn't a supported push subscription." }, { status: 400 });
    }

    const profile = await ensureProfile(token);
    await savePushSubscription(profile.id, { endpoint, p256dh, auth }, request.headers.get("user-agent"));
    return NextResponse.json({ subscribed: true });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not save your subscription.");
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
