import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { afterResponse } from "./after-response";
import { ensureProfile, isBanned, recordSeenIp, updateProfile } from "./profile-store";
import { getClientIp } from "./rate-limit";
import { readOrCreateSessionToken, withRequestSessionCookie } from "./session";
import type { PlayerProfile } from "@/lib/profile/types";

/** Every route that seats a player must come through here: it holds the ban check. */
export async function resolvePlayerForTableEntry(
  request: NextRequest,
  name: string | undefined,
): Promise<{ token: string; profile: PlayerProfile } | NextResponse> {
  const token = readOrCreateSessionToken(request);
  let profile = await ensureProfile(token, name);
  if (name && name !== profile.displayName) {
    profile = await updateProfile(token, {
      displayName: name,
      avatarPreset: profile.avatarPreset,
      accent: profile.accent,
    });
  }
  if (await isBanned(token)) {
    return withRequestSessionCookie(request,
      NextResponse.json({ error: "Your account has been suspended." }, { status: 403 }),
      token,
    );
  }
  const ip = getClientIp(request);
  afterResponse("seen_ip", () => recordSeenIp(token, ip));
  return { token, profile };
}
