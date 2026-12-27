import "server-only";
import { NextRequest, NextResponse } from "next/server";
import type { PlayerProfile } from "@/lib/profile/types";
import { ensureProfile } from "./profile-store";
import { readSessionToken } from "./session";

/** No session is "sign in" (401); a guest session is "create an account" (403). */
export async function requireRegisteredProfile(
  request: NextRequest,
  guestMessage: string,
  signedOutMessage = "Sign in to continue.",
): Promise<{ profile: PlayerProfile; response?: never } | { profile?: never; response: NextResponse }> {
  const token = readSessionToken(request);
  if (!token) {
    return { response: NextResponse.json({ error: signedOutMessage }, { status: 401 }) };
  }

  const profile = await ensureProfile(token);
  if (!profile.isRegistered) {
    return { response: NextResponse.json({ error: guestMessage }, { status: 403 }) };
  }
  return { profile };
}
