import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isCrossOriginMutation, isSiblingSignOut } from "@/lib/server/request-origin";
import { readSupabasePublicKey, readSupabaseUrl } from "@/lib/supabase/public-env";

/**
 * Refreshes the Supabase auth cookie before it expires.
 *
 * getUser() (not getSession()) is what actually contacts Supabase and
 * rewrites the cookie with a refreshed token when the current one is close
 * to expiry. Route Handlers and Server Components can read cookies but a
 * Server Component can't write them, so without this running first on every
 * request, a session would silently go stale for any player who only ever
 * renders Server Components.
 */
/*
 * Vercel assigns every project a stable *.vercel.app alias in addition to the
 * per-deployment hash domains (poker-<hash>-<team>.vercel.app, used to review
 * preview builds) and the real custom domain. Nobody legitimately visits this
 * one -- players use www.stackchips.app -- but something (most likely an
 * external uptime monitor pointed at it instead of the real domain) has been
 * hitting its root path every 60 seconds around the clock, each one paying
 * for a full page render plus the Supabase auth round-trip below. Short-
 * circuit it before either cost is paid. This is scoped to this exact
 * hostname on purpose -- it must never match the per-deployment preview
 * domains, which still need the real app for review.
 */
const UNUSED_PROJECT_ALIAS_HOST = "poker-navy-six.vercel.app";

/*
 * Browser API bodies are small JSON intents except the avatar upload, which
 * the route itself caps at 2 MiB. Stripe's webhook gets more room because an
 * event's size isn't ours to choose. Refusing anything larger here means a
 * flood of big bodies never gets parsed by a route. A body with no
 * Content-Length still meets Vercel's own 4.5MB request limit.
 */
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

export async function middleware(request: NextRequest) {
  if (request.nextUrl.hostname === UNUSED_PROJECT_ALIAS_HOST) {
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
    // Snapshots contain caller-filtered hole cards and every API may receive
    // an ambient credential. Never let a browser or shared intermediary reuse
    // one caller's response for another.
    response.headers.set("Cache-Control", "private, no-store");
  }

  /*
   * Gameplay APIs authorize the HttpOnly StackChips session themselves and
   * never inspect a Supabase access token. Calling auth.getUser() here added
   * an external Auth request to every fold, call, clock tick and snapshot for
   * no security benefit. Auth routes validate/refresh through their own
   * createServerSupabase client, and the OAuth callback and its password-
   * reset counterpart both perform their own code exchange, so all three
   * paths are self-contained too.
   */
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

  /*
   * getUser() is a real network call to Supabase's auth server, made on every
   * rendered page view. Without a cap on it, a stall there -- Supabase having
   * a bad moment, or this edge region having a bad moment reaching it -- blocks
   * this function from ever returning, and Vercel's own routing middleware has
   * a hard invocation timeout: once it fires, the entire app is unreachable,
   * not just the cookie refresh. (This is exactly what a MIDDLEWARE_INVOCATION_
   * TIMEOUT looks like from the outside: every page stuck loading, nothing
   * gets in.) Racing it against a timeout means the worst case past
   * REFRESH_TIMEOUT_MS is a request that goes through with an unrefreshed
   * cookie -- that player's session might expire a little sooner than usual --
   * instead of the whole site going down with it. `.catch` covers the other
   * failure shape, a rejected call (a real network error, not just a slow
   * one), the same way.
   */
  const REFRESH_TIMEOUT_MS = 3_000;
  await Promise.race([
    supabase.auth.getUser().catch(() => {}),
    new Promise<void>((resolve) => setTimeout(resolve, REFRESH_TIMEOUT_MS)),
  ]);

  return response;
}

export const config = {
  matcher: [
    /*
     * Every dynamic request reaches the cheap origin/API fast path above.
     * Supabase refreshes only continue for rendered pages that actually read
     * a server-side session. Static/marketing pages (legal, store, leaderboard,
     * collection, about, help, how-to-play) never touch cookies() or a
     * Supabase server client, so routing them through auth.getUser() was a
     * pure round-trip tax on every load with nothing downstream to consume
     * the refreshed cookie. /rewards is left out of this list on purpose --
     * unlike those, it fetches /api/profile client-side to show a real Gold
     * balance and claim states, the same as /challenges does.
     * robots.txt/sitemap.xml/opengraph-image are crawler-fetched constants
     * with no session to refresh either -- same reasoning, added when those
     * routes were added rather than left to inherit the slow path by default.
     */
    "/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icon.svg|icon-192.png|icon-512.png|apple-icon.png|sounds/|avatars/|legal/|store|leaderboard|collection|about|help|how-to-play|robots.txt|sitemap.xml|opengraph-image).*)",
  ],
};
