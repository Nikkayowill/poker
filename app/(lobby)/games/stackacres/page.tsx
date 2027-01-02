import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { StackAcresFarmDynamic } from "@/components/arcade/stackacres/stackacres-farm-dynamic";
import { stackAcresDisplay, stackAcresPixel } from "@/components/arcade/stackacres/stackacres-font";
import { StackAcresSiteEntry } from "@/components/arcade/stackacres/stackacres-site-entry";
import { StackAcresSounds } from "@/components/arcade/stackacres/stackacres-sounds";
import { ChronoDevPanel } from "@/components/dev/ChronoDevPanel";
import { findProfileBySessionToken } from "@/lib/server/profile-store";
import { readSessionTokenFromCookies } from "@/lib/server/session";
import {
  isStackAcresSiteHost,
  STACKACRES_DESCRIPTION,
  STACKACRES_SITE_ART,
  STACKACRES_SITE_ORIGIN,
  STACKACRES_TITLE,
} from "@/lib/stackacres/site";

const CHRONO_DELOREAN_PANEL_ENABLED =
  process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_CHRONO_DELOREAN_ENABLED === "1";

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

/** The title is public. Play checks the account before offering saves, and
 * every game endpoint independently enforces verified beta membership. */
export default async function StackAcresPage() {
  const ownSite = await openedOnOwnSite();
  const store = await cookies();
  const token = readSessionTokenFromCookies((name) => store.get(name)?.value);
  const player = token && (ownSite || CHRONO_DELOREAN_PANEL_ENABLED) ? await findProfileBySessionToken(token) : null;
  const farm = <StackAcresFarmDynamic />;

  return (
    <div className={`sa-theme ${ownSite ? "sa-own-site " : ""}${stackAcresDisplay.variable} ${stackAcresPixel.variable}`}>
      <StackAcresSounds />
      {ownSite && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: STRUCTURED_DATA }} />}
      {ownSite ? <StackAcresSiteEntry known={player !== null}>{farm}</StackAcresSiteEntry> : farm}
      {player?.stackacresAccess && CHRONO_DELOREAN_PANEL_ENABLED && <ChronoDevPanel />}
    </div>
  );
}
