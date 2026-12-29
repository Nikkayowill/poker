import { NextResponse, type NextRequest } from "next/server";
import { stackAcresActionGate } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { stackacresLocked } from "@/lib/server/stackacres-access";

/**
 * The checks every farm write makes before it reads the body: the rate limit, a session, access to the farm, and
 * that the account is not suspended. Answers the session token, or the refusal to send back.
 */
export async function farmWriteGate(
  request: NextRequest,
  limit: { key: string; perMinute: number },
): Promise<{ token: string } | { refusal: Response }> {
  const limited = await enforceRateLimit(request, limit.key, limit.perMinute, 60 * 1000);
  if (limited) return { refusal: limited };
  const token = readSessionToken(request);
  if (!token) return { refusal: stackacresLocked() };
  const gate = await stackAcresActionGate(token);
  if (!gate.access) return { refusal: stackacresLocked() };
  if (gate.banned) return { refusal: NextResponse.json({ error: "This account can't do that." }, { status: 403 }) };
  return { token };
}
