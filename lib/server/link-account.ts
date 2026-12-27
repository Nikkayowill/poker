import "server-only";
import { NextRequest, NextResponse } from "next/server";
import {
  ensureProfile,
  findProfileBySessionToken,
  findSessionByUserId,
  linkProfileToUser,
} from "@/lib/server/profile-store";
import { persistenceMode } from "@/lib/server/game-store";
import { readOrCreateSessionToken, readSessionToken, withRequestSessionCookie } from "@/lib/server/session";
import type { PlayerProfile } from "@/lib/profile/types";

/**
 * Links an authenticated Supabase user to this browser's guest profile, or restores the profile the account
 * already owns.
 */
export async function linkAuthenticatedUser(
  userId: string,
  request: NextRequest,
  existingSession?: { token: string; profile: PlayerProfile } | null,
): Promise<{ profile: PlayerProfile; restored: boolean; token: string }> {
  const existing = existingSession !== undefined ? existingSession : await findSessionByUserId(userId);
  if (existing) {
    return { profile: existing.profile, restored: true, token: existing.token };
  }

  const token = readOrCreateSessionToken(request);
  await ensureProfile(token);
  const profile = await linkProfileToUser(token, userId);
  return { profile, restored: false, token };
}

/**
 * Whether finishing this sign-in would discard guest progress: the account owns a different profile and this
 * browser is playing as its own guest.
 */
export async function findRestoreConflict(
  userId: string,
  request: NextRequest,
): Promise<{ hasConflict: boolean; existing: { token: string; profile: PlayerProfile } | null }> {
  const existing = await findSessionByUserId(userId);
  if (!existing) return { hasConflict: false, existing: null };

  const currentToken = readSessionToken(request);
  if (!currentToken) return { hasConflict: false, existing };

  const currentProfile = await findProfileBySessionToken(currentToken);
  const hasConflict = Boolean(currentProfile && !currentProfile.isRegistered);
  return { hasConflict, existing };
}

export function linkResultResponse(
  request: NextRequest,
  result: { profile: PlayerProfile; restored: boolean; token: string },
): NextResponse {
  return withRequestSessionCookie(request,
    NextResponse.json({
      profile: result.profile,
      restored: result.restored,
      persistence: persistenceMode(),
    }),
    result.token,
  );
}
