import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isCrossOriginMutation, isSiblingSignOut } from "@/lib/server/request-origin";
import { readSupabasePublicKey, readSupabaseUrl } from "@/lib/supabase/public-env";

/**
 * Vercel's fixed alias for the project. No player uses it, but a monitor hits it every minute, so it is answered
 * before anything costs money. Never widen this to the per-deployment preview domains.
 */
const UNUSED_PROJECT_ALIAS_HOST = "poker-navy-six.vercel.app";

/** API bodies are small JSON. The two larger ones are a photo upload and a Stripe event. */
const MAX_API_BODY_BYTES = 128 * 1024;
const LARGER_BODY_LIMITS: Record<string, number> = {
  "/api/profile/avatar": 2 * 1024 * 1024 + 64 * 1024,
  "/api/stripe/webhook": 1024 * 1024,
};

function isOversizedApiBody(request: NextRequest): boolean {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (!Number.isFinite(declared)) return true;
  return declared > (LARGER_BODY_LIMITS[request.nextUrl.pathname] ?? MAX_API_BODY_BYTES);
}

/**
 * Runs before every dynamic request: refuses oversized and cross-origin API calls, stops responses being cached, and
 * on pages refreshes the Supabase auth cookie, which a Server Component cannot write.
 */
export async function proxy(request: NextRequest) {
  if (request.headers.get("host") === UNUSED_PROJECT_ALIAS_HOST) {
    return new NextResponse("ok", { status: 200, headers: { "Cache-Control": "no-store" } });
  }

  if (request.nextUrl.pathname.startsWith("/api/") && isOversizedApiBody(request)) {
    return NextResponse.json(
      { error: "Request is too large." },
      { status: 413, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  if (
    request.nextUrl.pathname.startsWith("/api/")
    && isCrossOriginMutation(request)
    && !isSiblingSignOut(request)
  ) {
    return NextResponse.json(
      { error: "Cross-origin requests are not allowed." },
      { status: 403, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  let response = NextResponse.next({ request });
  if (
    request.nextUrl.pathname.startsWith("/api/")
    || request.nextUrl.pathname === "/auth/callback"
    || request.nextUrl.pathname === "/auth/reset-password/callback"
  ) {
    // Snapshots hold the caller's own hole cards.
    response.headers.set("Cache-Control", "private, no-store");
  }

  // These check their own session, so a refresh here would only add an Auth request to every fold and call.
  if (
    request.nextUrl.pathname.startsWith("/api/")
    || request.nextUrl.pathname === "/auth/callback"
    || request.nextUrl.pathname === "/auth/reset-password/callback"
  ) {
    return response;
  }

  const url = readSupabaseUrl();
  const key = readSupabasePublicKey();
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  // getUser, not getSession: only it contacts Supabase and rewrites the cookie. Capped, because a stalled auth server
  // would otherwise hang every page. Past the cap the page loads with the cookie it already had.
  const REFRESH_TIMEOUT_MS = 3_000;
  await Promise.race([
    supabase.auth.getUser().catch(() => {}),
    new Promise<void>((resolve) => setTimeout(resolve, REFRESH_TIMEOUT_MS)),
  ]);

  return response;
}

export const config = {
  matcher: [
    // Leaves out static files and the pages that never read a session. /rewards does read one.
    "/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icon.svg|icon-192.png|icon-512.png|apple-icon.png|sounds/|avatars/|legal/|store|leaderboard|collection|about|help|how-to-play|robots.txt|sitemap.xml|opengraph-image).*)",
  ],
};
