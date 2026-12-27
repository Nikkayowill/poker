import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { withoutSessionCookie } from "@/lib/server/session";

export const runtime = "nodejs";

/** The session cookie is what gameplay routes trust, so signing out must drop it as well as the Supabase session. */
export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "auth:signout", 30, 60 * 1000);
  if (limited) return limited;
  return withoutSessionCookie(NextResponse.json({ ok: true }));
}
