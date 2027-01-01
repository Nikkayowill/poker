import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { StackAcresCookieNotice } from "@/components/arcade/stackacres/stackacres-cookie-notice";
import { StackAcresFarmDynamic } from "@/components/arcade/stackacres/stackacres-farm-dynamic";
import { stackAcresDisplay, stackAcresPixel } from "@/components/arcade/stackacres/stackacres-font";
import { StackAcresLock } from "@/components/arcade/stackacres/stackacres-lock";
import { StackAcresSiteEntry } from "@/components/arcade/stackacres/stackacres-site-entry";
import { StackAcresSounds } from "@/components/arcade/stackacres/stackacres-sounds";
import { ChronoDevPanel } from "@/components/dev/ChronoDevPanel";
import { tokenHasStackAcresAccess } from "@/lib/server/stackacres-access";
import { findProfileBySessionToken } from "@/lib/server/profile-store";
import { readSessionTokenFromCookies } from "@/lib/server/session";
import { stackAcresFree } from "@/lib/server/stackacres-launch";
import { resolveStackAcresPrice } from "@/lib/server/stripe";
import {
  isStackAcresSiteHost,
  STACKACRES_COOKIE_NOTICE,
  STACKACRES_DESCRIPTION,
  STACKACRES_SITE_ART,
  STACKACRES_SITE_ORIGIN,
  STACKACRES_TITLE,
} from "@/lib/stackacres/site";

const CHRONO_DELOREAN_PANEL_ENABLED =
  process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_CHRONO_DELOREAN_ENABLED === "1";

const STACKACRES_DEV_BYPASS_ACCESS =
  process.env.NODE_ENV !== "production" && process.env.STACKACRES_DEV_BYPASS_ACCESS === "1";

/** The page inside StackChips: found from the lobby, kept out of search. */
const LOBBY_METADATA: Metadata = {
  title: "StackAcres",
  robots: { index: false, follow: false },
  manifest: "/stackacres.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "StackAcres" },
  icons: { apple: "/icons/stackacres-180.png" },
};

const PREVIEW = { url: STACKACRES_SITE_ART.preview, width: 1200, height: 630, alt: "StackAcres, a pixel art farming game" };

/** The same page at the farm's own address, with its own name in search, in shared links and on the home screen. */
const SITE_METADATA: Metadata = {
  metadataBase: new URL(STACKACRES_SITE_ORIGIN),
  title: STACKACRES_TITLE,
  description: STACKACRES_DESCRIPTION,
  robots: { index: true, follow: true },
  alternates: { canonical: "/" },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "StackAcres" },
  icons: { icon: STACKACRES_SITE_ART.favicon, apple: STACKACRES_SITE_ART.apple },
  openGraph: {
    title: STACKACRES_TITLE,
    description: STACKACRES_DESCRIPTION,
    url: "/",
    siteName: "StackAcres",
    type: "website",
    images: [PREVIEW],
  },
  twitter: { card: "summary_large_image", title: STACKACRES_TITLE, description: STACKACRES_DESCRIPTION, images: [PREVIEW] },
};

const STRUCTURED_DATA = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "VideoGame",
  name: "StackAcres",
  url: STACKACRES_SITE_ORIGIN,
  image: `${STACKACRES_SITE_ORIGIN}${STACKACRES_SITE_ART.preview}`,
  description: STACKACRES_DESCRIPTION,
  genre: "Farming",
  gamePlatform: "Web browser",
});

async function openedOnOwnSite(): Promise<boolean> {
  return isStackAcresSiteHost((await headers()).get("host"));
}

export async function generateMetadata(): Promise<Metadata> {
  return (await openedOnOwnSite()) ? SITE_METADATA : LOBBY_METADATA;
}

/** A courtesy, not the lock: the API behind this page refuses players without access on its own. */
export default async function StackAcresPage() {
  const store = await cookies();
  const token = readSessionTokenFromCookies((name) => store.get(name)?.value);
  const allowed = STACKACRES_DEV_BYPASS_ACCESS || (token ? await tokenHasStackAcresAccess(token) : await stackAcresFree());

  const ownSite = await openedOnOwnSite();
  const profile = token && (ownSite || !allowed) ? await findProfileBySessionToken(token) : null;
  // Only offered when the price is actually set up in Stripe; otherwise the
  // door stays the old "ask for access" card.
  const price = allowed ? null : await resolveStackAcresPrice("live").catch(() => null);
  const offer = price ? { unitAmount: price.unitAmount, currency: price.currency } : null;

  const farm = allowed
    ? <StackAcresFarmDynamic />
    : <StackAcresLock offer={offer} registered={profile?.isRegistered ?? false} farmSite={ownSite} />;

  return (
    <div className={`sa-theme ${ownSite ? "sa-own-site " : ""}${stackAcresDisplay.variable} ${stackAcresPixel.variable}`}>
      <StackAcresSounds />
      <StackAcresCookieNotice acknowledged={store.get(STACKACRES_COOKIE_NOTICE)?.value === "1"} farmSite={ownSite} />
      {ownSite && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: STRUCTURED_DATA }} />}
      {ownSite ? <StackAcresSiteEntry known={profile !== null}>{farm}</StackAcresSiteEntry> : farm}
      {allowed && CHRONO_DELOREAN_PANEL_ENABLED && <ChronoDevPanel />}
    </div>
  );
}
