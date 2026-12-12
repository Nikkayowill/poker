import "server-only";
import type { NextRequest } from "next/server";

/** The one address players use. The apex redirects here. */
export const CANONICAL_ORIGIN = "https://www.stackchips.app";

/**
 * Where Stripe sends the buyer back to. On the production deployment this is
 * always the canonical origin, never whatever Host header the request carried,
 * so a forged Host cannot point a checkout's return link at another site.
 * Previews and local runs keep using the request's own origin so they can still
 * complete a test checkout.
 */
export function checkoutReturnOrigin(request: NextRequest): string {
  return process.env.VERCEL_ENV === "production" ? CANONICAL_ORIGIN : request.nextUrl.origin;
}
