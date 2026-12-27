import { STACKACRES_SITE_ORIGIN, STACKCHIPS_ORIGIN } from "@/lib/stackacres/site";

const OAUTH_CALLBACK_PATH = "/auth/callback";
const PASSWORD_RESET_CALLBACK_PATH = "/auth/reset-password/callback";
const PRODUCTION_SITE_ORIGIN = STACKCHIPS_ORIGIN;

function normalizedHttpOrigin(origin: string): string {
  const parsedOrigin = new URL(origin);
  if (parsedOrigin.protocol !== "http:" && parsedOrigin.protocol !== "https:") {
    throw new Error("OAuth callbacks require an HTTP(S) origin.");
  }

  return parsedOrigin.origin;
}

function isLocalDevelopmentOrigin(origin: string): boolean {
  const { hostname, protocol } = new URL(origin);
  return (
    protocol === "http:" &&
    (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]")
  );
}

/**
 * Production sign-in always returns to the canonical host, whatever NEXT_PUBLIC_SITE_URL says. The
 * farm's own address returns to itself. Localhost only from a loopback origin.
 */
export function oauthSiteOrigin(
  browserOrigin: string | undefined =
    typeof window !== "undefined" ? window.location.origin : undefined,
): string {
  if (browserOrigin) {
    const normalizedBrowserOrigin = normalizedHttpOrigin(browserOrigin);
    if (isLocalDevelopmentOrigin(normalizedBrowserOrigin)) {
      return normalizedBrowserOrigin;
    }
    if (normalizedBrowserOrigin === STACKACRES_SITE_ORIGIN) return STACKACRES_SITE_ORIGIN;
  }

  return PRODUCTION_SITE_ORIGIN;
}

export function oauthCallbackUrl(origin: string = oauthSiteOrigin()): string {
  return new URL(OAUTH_CALLBACK_PATH, normalizedHttpOrigin(origin)).toString();
}

export function passwordResetCallbackUrl(origin: string = oauthSiteOrigin()): string {
  return new URL(PASSWORD_RESET_CALLBACK_PATH, normalizedHttpOrigin(origin)).toString();
}
