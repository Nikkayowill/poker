import "server-only";
import type { NextRequest } from "next/server";
import { isStackAcresSiteHost, STACKACRES_SITE_ORIGIN, STACKCHIPS_ORIGIN } from "@/lib/stackacres/site";

/**
 * Production always uses the canonical origin, so a forged Host cannot redirect a checkout's return. Previews use
 * the request's own. The farm's own address is the one other place it may name.
 */
export function checkoutReturnOrigin(request: NextRequest): string {
  if (process.env.VERCEL_ENV !== "production") return request.nextUrl.origin;
  return isStackAcresSiteHost(request.headers.get("host")) ? STACKACRES_SITE_ORIGIN : STACKCHIPS_ORIGIN;
}
