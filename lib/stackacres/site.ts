/**
 * StackAcres' own site: the same app and server as StackChips, opened at its own address.
 *
 * To change the address, change FARM_HOST here (or set NEXT_PUBLIC_STACKACRES_SITE_HOST in Vercel and redeploy), then
 * follow docs/stackacres-own-site.md. Nothing happens at the address until it is added in Vercel.
 */
const FARM_HOST = "farm.stackchips.app";

export const STACKACRES_SITE_HOST =
  process.env.NEXT_PUBLIC_STACKACRES_SITE_HOST?.trim().toLowerCase() || FARM_HOST;
export const STACKACRES_SITE_ORIGIN = `https://${STACKACRES_SITE_HOST}`;
export const STACKCHIPS_ORIGIN = "https://www.stackchips.app";
export const STACKACRES_COOKIE_NOTICE = "stackacres_cookie_notice";

/** Opens the account panel at the farm's own address. */
export const STACKACRES_SITE_SIGN_IN = "/?signin=1";

export const STACKACRES_TITLE = "StackAcres: Grow a farm that feeds a town";
export const STACKACRES_DESCRIPTION =
  "StackAcres is a pixel art farming game you play in your browser. Name your animals, breed family lines, cook, fish, and help Granddaddy Ray feed the town.";

/** "hay" is the proposed hay bale logo. "chips" is the one the farm has today. Only the farm's own site reads this. */
const LOGO: keyof typeof SITE_ART = "hay";

const SITE_ART = {
  hay: {
    favicon: "/stackacres-site/favicon-64.png",
    apple: "/stackacres-site/icon-180.png",
    icon192: "/stackacres-site/icon-192.png",
    icon512: "/stackacres-site/icon-512.png",
    maskable: "/stackacres-site/icon-512-maskable.png",
    preview: "/stackacres-site/link-preview.png",
    stacked: { src: "/stackacres-site/logo-stacked.png", width: 186, height: 71 },
  },
  chips: {
    favicon: "/icons/stackacres-192.png",
    apple: "/icons/stackacres-180.png",
    icon192: "/icons/stackacres-192.png",
    icon512: "/icons/stackacres-512.png",
    maskable: "/icons/stackacres-512-maskable.png",
    preview: "/stackacres-site/link-preview-lake.jpg",
    stacked: { src: "/brand/stackacres/lockup-stacked.png", width: 186, height: 67 },
  },
} as const;

export const STACKACRES_SITE_ART = SITE_ART[LOGO];

export function isStackAcresSiteHost(host: string | null | undefined): boolean {
  return host?.trim().toLowerCase() === STACKACRES_SITE_HOST;
}

/** The other one of the two addresses, or null when `origin` is neither. */
export function siblingOrigin(origin: string | null | undefined): string | null {
  if (origin === STACKACRES_SITE_ORIGIN) return STACKCHIPS_ORIGIN;
  if (origin === STACKCHIPS_ORIGIN) return STACKACRES_SITE_ORIGIN;
  return null;
}

type HostRule = { source: string; destination: string; has: { type: "host"; value: string }[] };

const onFarmSite = [{ type: "host" as const, value: STACKACRES_SITE_HOST.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") }];

/** Next checks these before any page or file, so the farm's address never serves the poker lobby. */
export function stackAcresSiteRewrites(): HostRule[] {
  const rewrite = (source: string, destination: string) => ({ source, destination, has: onFarmSite });
  return [
    rewrite("/", "/games/stackacres"),
    rewrite("/robots.txt", "/stackacres-site/robots.txt"),
    rewrite("/sitemap.xml", "/stackacres-site/sitemap.xml"),
    rewrite("/manifest.webmanifest", "/stackacres-site/manifest.webmanifest"),
    rewrite("/favicon.ico", STACKACRES_SITE_ART.favicon),
    rewrite("/splash/:file", "/stackacres-site/splash/:file"),
  ];
}

/** Every other page belongs to StackChips and opens there. API calls, sign-in returns and files stay put. */
export function stackAcresSiteRedirects(): (HostRule & { permanent: boolean })[] {
  return [
    { source: "/games/stackacres", destination: "/", has: onFarmSite, permanent: false },
    {
      source: "/:page((?!api/|auth/|_next/|_vercel/|\\.well-known/|.*\\.[a-z0-9]+$).+)",
      destination: `${STACKCHIPS_ORIGIN}/:page`,
      has: onFarmSite,
      permanent: false,
    },
  ];
}
