import { RestoreFarm } from "./restore-farm";
import { BrowserOnly } from "@/components/shell/browser-only";
import { Lock } from "lucide-react";
import { FloorBackLink } from "@/components/arcade/floor-back-link";
import { StackAcresLogo } from "@/components/brand/stackacres-logo";
import { StackAcresBuy } from "./stackacres-buy";
import { formatStackAcresPrice, type StackAcresOffer } from "./stackacres-offer";

/**
 * The door. There is nothing to type any more: access is granted per player
 * from the admin dashboard, so the only way through is for someone to add you.
 *
 * A server component, unlike the code prompt it replaces -- nothing here
 * submits anything, and the moment access is granted a plain refresh is what
 * re-decides.
 */
export function StackAcresLock({
  offer,
  registered,
}: {
  /** The purchase on sale, or null when it is not set up (the card then only asks for access). */
  offer: StackAcresOffer | null;
  registered: boolean;
}) {
  return (
    <main className="duel-shell ante-shell sa-shell">
      <header className="floor-bar">
        <div className="floor-bar-left">
          <FloorBackLink />
        </div>
      </header>

      <div className="sa-gate">
        <div className={offer ? "sa-gate-card sa-gate-card-offer" : "sa-gate-card"}>
          {!offer && (
            <span className="sa-gate-icon" aria-hidden="true">
              <Lock size={20} />
            </span>
          )}
          {/* Same class the farm's own screen uses for its title, so the door
              and the room behind it are named in one voice. An h1 stays for
              the a11y tree; the visible mark is the logo. */}
          <div className="ante-lobby-heading">
            <h1 className="sr-only">StackAcres</h1>
            <StackAcresLogo
              variant={offer ? "title" : "wordmark"}
              className={offer ? "sa-gate-title-logo" : "sa-heading-logo"}
              alt=""
              aria-hidden="true"
            />
          </div>
          <BrowserOnly fallback={<RestoreFarm registered={registered} />}>
          {offer ? (
            <>
              <div className="sa-gate-price">
                <strong>{formatStackAcresPrice(offer)}</strong>
                <span>One-time purchase</span>
              </div>
              <p className="sa-gate-lede">
                Pay once and the whole game is yours. No microtransactions, no timers to pay
                past, no upsells.
              </p>
              <StackAcresBuy offer={offer} registered={registered} />
            </>
          ) : (
            <p>StackAcres is not open yet. Ask for access and it will be waiting.</p>
          )}
          </BrowserOnly>
        </div>
      </div>
    </main>
  );
}
