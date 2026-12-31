import { NextRequest, NextResponse } from "next/server";
import { linkAuthenticatedUser } from "@/lib/server/link-account";
import { withRequestSessionCookie } from "@/lib/server/session";
import { createServerSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  // Not verified here: the password page uses the token only when the player saves.
  const tokenHash = searchParams.get("token_hash");
  if (tokenHash) {
    return NextResponse.redirect(`${origin}/auth/reset-password?${new URLSearchParams({ token_hash: tokenHash })}`);
  }
  const code = searchParams.get("code");
  const authError = searchParams.get("error_description") ?? searchParams.get("error");

  if (!code) {
    console.error("[auth/reset-password/callback] missing code", {
      origin,
      authError,
      paramKeys: [...searchParams.keys()],
    });
    return NextResponse.redirect(`${origin}/?resetError=1`);
  }

  const supabase = await createServerSupabase();
  if (!supabase) {
    console.error("[auth/reset-password/callback] no Supabase config on server");
    return NextResponse.redirect(`${origin}/?resetError=1`);
  }

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.session) {
    console.error("[auth/reset-password/callback] exchangeCodeForSession failed", {
      origin,
      status: error?.status,
      code: error?.code,
      message: error?.message,
    });
    return NextResponse.redirect(`${origin}/?resetError=1`);
  }

  try {
    const result = await linkAuthenticatedUser(data.session.user.id, request);
    return withRequestSessionCookie(
      request,
      NextResponse.redirect(`${origin}/auth/reset-password`),
      result.token,
    );
  } catch (linkError) {
    console.error("[auth/reset-password/callback] linkAuthenticatedUser failed", linkError);
    return NextResponse.redirect(`${origin}/?resetError=1`);
  }
}
