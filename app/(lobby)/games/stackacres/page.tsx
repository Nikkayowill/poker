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

/**
 * Mirrors ChronoDevPanel's own client-side gate exactly. Checked HERE, on the
 * server, so a production build never puts the panel's component output --
 * or an import of its module -- in the RSC payload for this page at all, on
 * top of ChronoDevPanel.tsx's own belt-and-suspenders check of the same two
 * variables client-side. See lib/server/chrono-delorean.ts's header for why
 * the harness always gates on both NODE_ENV and an explicit opt-in.
 */
const CHRONO_DELOREAN_PANEL_ENABLED =
  process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_CHRONO_DELOREAN_ENABLED === "1";

/**
 * Dev-only: skip `tokenHasStackAcresAccess` locally, so a stock `pnpm dev`
 * checkout can open the farm without an admin flipping `homestead_access` on
 * a profile first -- normally the only way through the lock (see
 * `tokenHasStackAcresAccess`'s own header). Same fail-closed posture as every
 * other gate on this page: an explicit opt-in on top of `NODE_ENV`, off by
 * default, automatically inert in production regardless of this value.
 *
 * Does not touch `hasStackAcresAccess`/`setStackAcresAccess` or their
 * `homestead_access` column -- this only changes what `allowed` resolves to
 * on this one page render, so it works the same in memory mode and against a
 * real dev Supabase project, and grants nothing any API route would honor.
 */
const STACKACRES_DEV_BYPASS_ACCESS =
  process.env.NODE_ENV !== "production" && process.env.STACKACRES_DEV_BYPASS_ACCESS === "1";

export const metadata: Metadata = {
  // Route, modules and name now all read StackAcres -- see
  // components/brand/stackacres-logo.tsx for the mark itself.
  title: "StackAcres",
  robots: { index: false, follow: false },
  // Its own manifest and icon, so "Add to Home Screen" from here opens the farm, not the StackChips menu.
  manifest: "/stackacres.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "StackAcres" },
  icons: { apple: "/icons/stackacres-180.png" },
};

/**
 * On the floor, open to whoever an admin has let in.
 *
 * The tile is visible to everyone, so this page does not answer 404 -- hiding
 * a route the arcade openly advertises would only make a locked door look like
 * a bug. It renders the "ask for access" card instead, and the API behind it
 * refuses independently, so this is a courtesy rather than the lock.
 *
 * Reading the cookie makes this page dynamic, which it needs to be anyway: a
 * cached locked page served to someone who has been granted access would shut
 * them out of their own farm.
 */
export default async function StackAcresPage() {
  const store = await cookies();
  const token = readSessionTokenFromCookies((name) => store.get(name)?.value);
  const allowed = STACKACRES_DEV_BYPASS_ACCESS || (token ? await tokenHasStackAcresAccess(token) : await stackAcresFree());

  const profile = allowed ? null : token ? await findProfileBySessionToken(token) : null;
  // Only offered when the price is actually set up in Stripe; otherwise the
  // door stays the old "ask for access" card.
  const price = allowed ? null : await resolveStackAcresPrice("live").catch(() => null);
  const offer = price ? { unitAmount: price.unitAmount, currency: price.currency } : null;

  /**
   * `.sa-theme` is where the farm's whole visual world is declared (the
   * material tokens, the radii, the lift depths -- see
   * app/styles/52-stackacres.css), and the two font variables put Baloo 2 and
   * Pixelify Sans behind `--font-sa-display` and `--font-sa-pixel`.
   *
   * It wraps the page rather than living on `.sa-shell` because two of the
   * farm's own screens are not inside `.sa-shell`: the tap-to-play splash
   * replaces it outright, and the store sheet and Ray's welcome are
   * `position: fixed`. Custom properties and `font-family` both inherit
   * through `display: contents`, so this wrapper themes all of them while
   * adding no box of its own to a layout that is measured in dvh.
   */
  return (
    <div className={`sa-theme ${stackAcresDisplay.variable} ${stackAcresPixel.variable}`}>
      {allowed ? <StackAcresFarmDynamic /> : <StackAcresLock offer={offer} registered={profile?.isRegistered ?? false} />}
      {/* `.sa-theme` above is `display: contents` (see its own comment) and
          generates no box of its own, so ChronoDevPanel is a SIBLING of
          StackAcresFarm here, not nested inside a box this wrapper could
          anchor "position: absolute" to -- it anchors to the nearest actual
          positioned ancestor further up the app shell, or the initial
          containing block absent one, which is fine for a dev-only overlay
          that only needs to sit in a corner of the screen. */}
      {allowed && CHRONO_DELOREAN_PANEL_ENABLED && <ChronoDevPanel />}
    </div>
  );
}
