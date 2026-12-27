import type { Metadata } from "next";
import { cookies } from "next/headers";
import { StackAcresFarmDynamic } from "@/components/arcade/stackacres/stackacres-farm-dynamic";
import { stackAcresDisplay, stackAcresPixel } from "@/components/arcade/stackacres/stackacres-font";
import { StackAcresLock } from "@/components/arcade/stackacres/stackacres-lock";
import { ChronoDevPanel } from "@/components/dev/ChronoDevPanel";
import { tokenHasStackAcresAccess } from "@/lib/server/stackacres-access";
import { findProfileBySessionToken } from "@/lib/server/profile-store";
import { readSessionTokenFromCookies } from "@/lib/server/session";
import { stackAcresFree } from "@/lib/server/stackacres-launch";
import { resolveStackAcresPrice } from "@/lib/server/stripe";

const CHRONO_DELOREAN_PANEL_ENABLED =
  process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_CHRONO_DELOREAN_ENABLED === "1";

const STACKACRES_DEV_BYPASS_ACCESS =
  process.env.NODE_ENV !== "production" && process.env.STACKACRES_DEV_BYPASS_ACCESS === "1";

export const metadata: Metadata = {
  title: "StackAcres",
  robots: { index: false, follow: false },
  manifest: "/stackacres.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "StackAcres" },
  icons: { apple: "/icons/stackacres-180.png" },
};

/** A courtesy, not the lock: the API behind this page refuses players without access on its own. */
export default async function StackAcresPage() {
  const store = await cookies();
  const token = readSessionTokenFromCookies((name) => store.get(name)?.value);
  const allowed = STACKACRES_DEV_BYPASS_ACCESS || (token ? await tokenHasStackAcresAccess(token) : await stackAcresFree());

  const profile = allowed ? null : token ? await findProfileBySessionToken(token) : null;
  // Only offered when the price is actually set up in Stripe; otherwise the
  // door stays the old "ask for access" card.
  const price = allowed ? null : await resolveStackAcresPrice("live").catch(() => null);
  const offer = price ? { unitAmount: price.unitAmount, currency: price.currency } : null;

  return (
    <div className={`sa-theme ${stackAcresDisplay.variable} ${stackAcresPixel.variable}`}>
      {allowed ? <StackAcresFarmDynamic /> : <StackAcresLock offer={offer} registered={profile?.isRegistered ?? false} />}
      {allowed && CHRONO_DELOREAN_PANEL_ENABLED && <ChronoDevPanel />}
    </div>
  );
}
