export const OAUTH_CALLBACK_PATH = "/auth/callback";
export const PASSWORD_RESET_CALLBACK_PATH = "/auth/reset-password/callback";
export const PRODUCTION_SITE_ORIGIN = "https://www.stackchips.app";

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
 * Production sign-in always returns to the canonical host, whatever NEXT_PUBLIC_SITE_URL says. Localhost only from
 * a loopback origin.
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
  }

  return PRODUCTION_SITE_ORIGIN;
}

export function oauthCallbackUrl(origin: string = oauthSiteOrigin()): string {
  return new URL(OAUTH_CALLBACK_PATH, normalizedHttpOrigin(origin)).toString();
}

export function passwordResetCallbackUrl(origin: string = oauthSiteOrigin()): string {
  return new URL(PASSWORD_RESET_CALLBACK_PATH, normalizedHttpOrigin(origin)).toString();
}
