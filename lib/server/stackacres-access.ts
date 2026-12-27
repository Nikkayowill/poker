import "server-only";
import { NextResponse } from "next/server";
import { hasStackAcresAccess } from "./profile-store";

/**
 * Access is the `profiles.homestead_access` flag, set in the admin dashboard and false by default. The check costs
 * a database read, so it runs after the rate limiter, and before any session is minted.
 */

export async function tokenHasStackAcresAccess(token: string | null): Promise<boolean> {
  if (!token) return false;
  return hasStackAcresAccess(token);
}

/**
 * 401 rather than 404: the arcade floor already shows the game, and the body lets the client offer "ask for
 * access".
 */
export function stackacresLocked(): NextResponse {
  return NextResponse.json(
    { error: "The StackAcres is not open to you yet.", locked: true },
    { status: 401 },
  );
}
