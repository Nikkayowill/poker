import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join, relative, sep } from "node:path";
import { OLD_ADDRESS_REDIRECT } from "./lib/stackdead/old-name";
import {
  STACKACRES_SITE_ORIGIN,
  STACKCHIPS_ORIGIN,
  stackAcresSiteRedirects,
  stackAcresSiteRewrites,
} from "./lib/stackacres/site";

// Next's dev mode needs eval() and a page opened over the local network.
const isDev = process.env.NODE_ENV !== "production";

// This machine's own network addresses, so a phone on the same Wi-Fi can open the dev server.
const lanHosts = isDev
  ? Object.values(networkInterfaces()).flat().flatMap((at) => (at?.family === "IPv4" && !at.internal ? [at.address] : []))
  : [];

// A short hash of every file of the farm map's art, so the map can ask for each as `file?v=<hash>` and browsers can
// keep the answer (lib/stackacres-td/art-version.ts). Production builds only: the dev server serves art that is being
// edited. STACKACRES_ART_VERSIONS=1 turns it on in dev, to test it.
const versionArt = !isDev || process.env.STACKACRES_ART_VERSIONS === "1";
function artVersions(): Record<string, string> {
  const root = join(process.cwd(), "public", "stackacres-td");
  const versions: Record<string, string> = {};
  const walk = (folder: string) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const at = join(folder, entry.name);
      if (entry.isDirectory()) walk(at);
      else versions[relative(root, at).split(sep).join("/")] = createHash("sha1").update(readFileSync(at)).digest("hex").slice(0, 8);
    }
  };
  walk(root);
  return versions;
}

// Only this project's Supabase host, not all of *.supabase.co, so injected script cannot send data to someone else's.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseHost = supabaseUrl ? new URL(supabaseUrl).host : null;
const supabaseImgSrc = supabaseHost ? ` https://${supabaseHost}` : "";
const supabaseConnectSrc = supabaseHost ? ` https://${supabaseHost} wss://${supabaseHost}` : "";

// The bot check on the sign-in form (components/auth/turnstile-widget.tsx).
const turnstileOrigin = "https://challenges.cloudflare.com";

// Events go straight to Sentry: a tunnel through this app would bill a function call for each one.
const sentryIngestOrigin = "https://*.ingest.us.sentry.io";

// The canonical origin. Players land on www; the apex redirects there.
const siteOrigin = STACKCHIPS_ORIGIN;

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${turnstileOrigin}${isDev ? " 'unsafe-eval'" : ""}`,
  // 'unsafe-inline' stays so pages can be served statically: a nonce would force a server render per visit. This still
  // blocks inline handlers such as <img onerror=...>, the usual shape of injected HTML.
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${supabaseImgSrc}`,
  "font-src 'self' data:",
  // Sentry's session-replay integration compresses events in a Worker
  "worker-src 'self' blob:",
  // The farm's own address and www carry a player between them (app/api/site-link).
  `connect-src 'self' ${STACKCHIPS_ORIGIN} ${STACKACRES_SITE_ORIGIN}${supabaseConnectSrc} ${sentryIngestOrigin} ${turnstileOrigin}${isDev ? " ws:" : ""}`,
  `frame-src 'self' ${turnstileOrigin}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "manifest-src 'self'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

// Only the avatar route uses sharp and only the share image uses @vercel/og, but Next copies both into every page
// function, about 21 MB each time.
//
// These globs must match files, never directories: pnpm symlinks directories inside @img, and Turbopack panics on one.
const sharpFiles = [
  "node_modules/.pnpm/**/@img/**",
  "node_modules/.pnpm/**/sharp/**",
  "node_modules/.pnpm/@img+*/**",
  "node_modules/.pnpm/sharp@*/**",
];

// The version must match package.json (lib/profile/image.test.ts checks). Extensions are listed because of the symlinks.
const sharpRuntimeFiles = [
  "node_modules/.pnpm/sharp@0.35.5*/node_modules/**/*.js",
  "node_modules/.pnpm/sharp@0.35.5*/node_modules/**/*.cjs",
  "node_modules/.pnpm/sharp@0.35.5*/node_modules/**/*.mjs",
  "node_modules/.pnpm/sharp@0.35.5*/node_modules/**/*.json",
  "node_modules/.pnpm/sharp@0.35.5*/node_modules/**/*.node",
  "node_modules/.pnpm/sharp@0.35.5*/node_modules/**/*.so.*",
];

const ogFiles = ["node_modules/**/next/dist/compiled/@vercel/og/**"];

const nextConfig: NextConfig = {
  reactStrictMode: false,
  poweredByHeader: false,
  // The dev "N" badge sits bottom-left, right on the farm's Use key, and Playwright's clicks land on it.
  devIndicators: process.env.E2E_NO_DEV_INDICATORS === "1" ? false : undefined,
  allowedDevOrigins: [...lanHosts, ...(process.env.STACKACRES_PRACTICE_HOSTS?.split(",") ?? [])],
  outputFileTracingExcludes: {
    "**": [...sharpFiles, ...ogFiles],
  },
  outputFileTracingIncludes: {
    "/api/profile/avatar": sharpRuntimeFiles,
  },
  env: { NEXT_PUBLIC_STACKACRES_ART_VERSIONS: versionArt ? JSON.stringify(artVersions()) : "" },
  async rewrites() {
    return { beforeFiles: stackAcresSiteRewrites(), afterFiles: [], fallback: [] };
  },
  async redirects() {
    return [OLD_ADDRESS_REDIRECT, ...stackAcresSiteRedirects()];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Origin-Agent-Cluster", value: "?1" },
          { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: [
              "camera=()",
              "microphone=()",
              "geolocation=()",
              "payment=()",
              "usb=()",
              "bluetooth=()",
              "serial=()",
              "hid=()",
              "midi=()",
              "display-capture=()",
              "browsing-topics=()",
            ].join(", "),
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
      {
        // Vercel sends `Access-Control-Allow-Origin: *` with static files. This replaces it, so no other site can read them.
        source: "/((?!api/).*)",
        headers: [{ key: "Access-Control-Allow-Origin", value: siteOrigin }],
      },
      ...(versionArt
        ? [{
            // Only a request that names the file's hash: that address changes when the file does, so its answer
            // can be kept for good. The same file asked for plainly is still checked every time.
            source: "/stackacres-td/:path*",
            has: [{ type: "query" as const, key: "v" }],
            headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
          }]
        : []),
      {
        // Pages and images stay embeddable, so share cards and email logos still load.
        source: "/api/:path*",
        headers: [{ key: "Cross-Origin-Resource-Policy", value: "same-origin" }],
      },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  org: "river-room",
  project: "riverroom-nextjs",
  silent: !process.env.CI,
  widenClientFileUpload: true,
  webpack: {
    // Cron check-ins need Sentry's Node SDK, which this app does not ship.
    automaticVercelMonitors: false,
    treeshake: {
      removeDebugLogging: true,
    },
  },
});

