import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { findRestoreConflict, linkAuthenticatedUser, linkResultResponse } from "@/lib/server/link-account";
import { createServerSupabase } from "@/lib/supabase/server";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

/**
 * Called after email/password sign-in, and after the player confirms a restore the OAuth callback deferred.
 * Ordinary Google sign-in links in the callback itself.
 */
export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "auth:link", 20, 60 * 1000);
  if (limited) return limited;

  const supabase = await createServerSupabase();
  if (!supabase) {
    return NextResponse.json(
      { error: "Accounts are unavailable in local demo mode." },
      { status: 503 },
    );
  }

  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      return NextResponse.json({ error: "Sign-in could not be verified." }, { status: 401 });
    }

    // The farm asks before it lets an account take the place of a guest on this browser.
    if (request.nextUrl.searchParams.get("ask") === "1") {
      const check = await findRestoreConflict(data.user.id, request);
      if (check.hasConflict) return NextResponse.json({ conflict: true });
    }

    const result = await linkAuthenticatedUser(data.user.id, request);
    return linkResultResponse(request, result);
  } catch (error) {
    const message = publicErrorMessage(error, "Could not save your progress.");
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
