import { siblingOrigin } from "@/lib/stackacres/site";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

interface OriginCheckRequest {
  method: string;
  headers: Pick<Headers, "get">;
  nextUrl: { origin: string; protocol: string };
}

/** Not `nextUrl.origin`: Next's dev server reports localhost whatever host the request arrived on. */
function lastForwarded(request: OriginCheckRequest, header: string): string | null {
  const raw = request.headers.get(header);
  if (!raw) return null;
  const parts = raw.split(",").map((part) => part.trim()).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : null;
}

export function addressedOrigin(request: OriginCheckRequest): string {
  const host = lastForwarded(request, "x-forwarded-host") ?? request.headers.get("host");
  if (!host) return request.nextUrl.origin;

  const protocol = lastForwarded(request, "x-forwarded-proto")
    ?? request.nextUrl.protocol.replace(/:$/, "");
  return `${protocol}://${host}`;
}

/**
 * Second line behind SameSite cookies. No Origin header is allowed, for server-to-server callers such as Stripe
 * and Vercel Cron.
 */
export function isCrossOriginMutation(request: OriginCheckRequest): boolean {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return false;

  // Page script cannot set Fetch Metadata, so it covers browsers that omit Origin.
  if (request.headers.get("sec-fetch-site") === "cross-site") return true;

  const supplied = request.headers.get("origin");
  if (!supplied) return false;
  if (supplied === "null") return true;

  try {
    return new URL(supplied).origin !== addressedOrigin(request);
  } catch {
    return true;
  }
}

const SIBLING_SIGN_OUT_PATH = "/api/site-link/signout";

/**
 * The one write the farm's address and www.stackchips.app accept from each other: signing out. The route checks the
 * caller again.
 */
export function isSiblingSignOut(request: OriginCheckRequest & { nextUrl: { pathname: string } }): boolean {
  return request.nextUrl.pathname === SIBLING_SIGN_OUT_PATH
    && siblingOrigin(request.headers.get("origin")) === addressedOrigin(request);
}
