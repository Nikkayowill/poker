import { NextRequest, NextResponse } from "next/server";
import { findRestoreConflict, linkAuthenticatedUser } from "@/lib/server/link-account";
import { withRequestSessionCookie } from "@/lib/server/session";
import { createServerSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";

/**
 * Exchanges the OAuth code and links the account entirely on the server, so no PKCE verifier depends on browser
 * storage.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const authError = searchParams.get("error_description") ?? searchParams.get("error");

  if (!code) {
    console.error("[auth/callback] missing code", {
      origin,
      authError,
      paramKeys: [...searchParams.keys()],
    });
    return NextResponse.redirect(`${origin}/?authError=1`);
  }

  const supabase = await createServerSupabase();
  if (!supabase) {
    console.error("[auth/callback] no Supabase config on server");
    return NextResponse.redirect(`${origin}/?authError=1`);
  }

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.session) {
    console.error("[auth/callback] exchangeCodeForSession failed", {
      origin,
      status: error?.status,
      code: error?.code,
      message: error?.message,
    });
    return NextResponse.redirect(`${origin}/?authError=1`);
  }

  try {
    // This browser holds guest progress and the account already owns a different profile. Linking here would
    // silently discard the guest, so the client asks first and then calls POST /api/auth/link.
    const restoreCheck = await findRestoreConflict(data.session.user.id, request);
    if (restoreCheck.hasConflict) {
      return NextResponse.redirect(`${origin}/?restoreConfirm=1`);
    }

    // exchangeCodeForSession already wrote the Supabase cookies through next/headers; only the gameplay cookie is
    // added here.
    const result = await linkAuthenticatedUser(data.session.user.id, request, restoreCheck.existing);
    return withRequestSessionCookie(request, NextResponse.redirect(`${origin}/?entered=1`), result.token);
  } catch (linkError) {
    console.error("[auth/callback] linkAuthenticatedUser failed", linkError);
    return NextResponse.redirect(`${origin}/?authError=1`);
  }
}
