import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";
import { findSessionByUserId, rotateSessionToken } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken, withRequestSessionCookie } from "@/lib/server/session";
import { createServerSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";

// Supabase hashes with bcrypt, which reads no further than 72 bytes.
const MAX_PASSWORD_BYTES = 72;
const bodySchema = z.object({
  password: z.string().min(MIN_PASSWORD_LENGTH).refine((value) => Buffer.byteLength(value) <= MAX_PASSWORD_BYTES),
});

/**
 * Saves a new password and signs out every other browser. The password goes first: a thief who still knew the old
 * one could otherwise sign straight back in and collect the new session.
 */
export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "auth:password", 10, 60 * 1000);
  if (limited) return limited;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: `Use between ${MIN_PASSWORD_LENGTH} and 72 characters.` }, { status: 400 });
  }

  try {
    const supabase = await createServerSupabase();
    if (!supabase) return NextResponse.json({ error: "Accounts are unavailable right now." }, { status: 503 });
    const { data, error: userError } = await supabase.auth.getUser();
    if (userError || !data.user || data.user.is_anonymous) {
      return NextResponse.json({ error: "That link has expired. Ask for a new one." }, { status: 401 });
    }
    const userId = data.user.id;

    // "same_password" is also what a second try gets when the first one failed after this point, so carry on, but
    // say so: whoever else knows this password can still sign in.
    const { error: passwordError } = await supabase.auth.updateUser({ password: parsed.data.password });
    const samePassword = passwordError?.code === "same_password";
    if (passwordError && !samePassword) {
      if (passwordError.code === "weak_password") {
        return NextResponse.json({ error: passwordError.message }, { status: 400 });
      }
      if (passwordError.code === "reauthentication_needed") {
        return NextResponse.json({ error: "Sign out, then use Forgot password to set a new one." }, { status: 403 });
      }
      throw passwordError;
    }

    const { error: signOutError } = await supabase.auth.signOut({ scope: "others" });
    if (signOutError) throw signOutError;

    const before = await findSessionByUserId(userId);
    const token = before ? await rotateSessionToken(userId) : null;
    const response = NextResponse.json({ saved: true, samePassword });
    // A browser playing as a guest keeps its guest: that cookie is the only thing holding their progress.
    return token && readSessionToken(request) === before?.token
      ? withRequestSessionCookie(request, response, token)
      : response;
  } catch (error) {
    console.error("auth.password_change_failed", { message: error instanceof Error ? error.message : "unknown" });
    return NextResponse.json({ error: "Could not finish saving your password. Please try again." }, { status: 503 });
  }
}
