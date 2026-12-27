"use client";

import { addTrail, reportMessage } from "@/lib/monitoring/monitor";

/**
 * A wrong OAuth redirect never reaches this server, so these reports capture the values from the browser at the
 * moment of the click.
 */

export function reportOAuthStart(callbackUrl: string): void {
  const detail = {
    redirectTarget: callbackUrl,
    origin: window.location.origin,
    href: window.location.href,
    buildSiteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? null,
    hasServiceWorker: Boolean(navigator.serviceWorker?.controller),
  };
  addTrail({ category: "auth", level: "info", message: "oauth.start", data: detail });
  reportMessage("oauth.start", { level: "info", extra: detail });
}

/**
 * This app always asks for the callback route, so a code landing elsewhere means a stale bundle or deployment
 * started the flow.
 */
export function reportStrayAuthCode(exchanged: boolean): void {
  const detail = {
    origin: window.location.origin,
    pathname: window.location.pathname,
    exchanged,
    buildSiteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? null,
    hasServiceWorker: Boolean(navigator.serviceWorker?.controller),
  };
  reportMessage("oauth.stray_code_at_root", {
    level: exchanged ? "warning" : "error",
    extra: detail,
  });
}

