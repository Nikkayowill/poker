import "server-only";
import { NextResponse } from "next/server";
import { ensureProfile, isBanned } from "./profile-store";
import { SUSPENDED, refuse } from "./session-route";

export const GUEST_STAKE_REFUSAL = "Create an account to play other players for Gold.";

/**
 * Why this session may not put Gold up against other players, or null if it may. Guests are refused because every
 * new guest starts with free Gold, which could be handed to another account by losing on purpose.
 */
export async function refuseStakedEntry(token: string): Promise<NextResponse | null> {
  if (await isBanned(token)) return refuse(SUSPENDED, 403);
  if (!(await ensureProfile(token)).isRegistered) return refuse(GUEST_STAKE_REFUSAL, 403);
  return null;
}
