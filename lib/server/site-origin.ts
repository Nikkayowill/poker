import "server-only";
import type { NextRequest } from "next/server";

export const CANONICAL_ORIGIN = "https://www.stackchips.app";

/**
 * Production always uses the canonical origin, so a forged Host cannot redirect a checkout's return. Previews use
 * the request's own.
 */
export function checkoutReturnOrigin(request: NextRequest): string {
  return process.env.VERCEL_ENV === "production" ? CANONICAL_ORIGIN : request.nextUrl.origin;
}
