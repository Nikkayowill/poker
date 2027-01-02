import "server-only";
import { NextResponse } from "next/server";
import { hasStackAcresAccess } from "./profile-store";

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
    { error: "StackAcres requires a verified account and beta approval.", locked: true },
    { status: 401 },
  );
}
