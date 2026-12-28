import { NextRequest, NextResponse } from "next/server";
import { findProfileBySessionToken } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken, withoutSessionCookie } from "@/lib/server/session";
import { askingSibling, readableBy } from "@/lib/server/site-link";
import { createServerSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";

/**
 * Sent by the other address when a player signs out there. A guest is left alone: this cookie is the only thing
 * holding their farm, and an account can always sign in again.
 */
export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "site-link:signout", 30, 60 * 1000);
  if (limited) return limited;

  const sibling = askingSibling(request);
  if (!sibling) return NextResponse.json({ error: "Not available." }, { status: 403 });

  try {
    const token = readSessionToken(request);
    const player = token ? await findProfileBySessionToken(token) : null;
    if (player && !player.isRegistered) return readableBy(NextResponse.json({ signedOut: false }), sibling);
    const supabase = await createServerSupabase();
    await supabase?.auth.signOut({ scope: "local" }).catch(() => {});
    return readableBy(withoutSessionCookie(NextResponse.json({ signedOut: true })), sibling);
  } catch {
    return readableBy(NextResponse.json({ error: "Could not sign out." }, { status: 503 }), sibling);
  }
}
