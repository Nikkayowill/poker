import { RestoreFarm } from "./restore-farm";
import { BrowserOnly } from "@/components/shell/browser-only";
import { Lock } from "lucide-react";
import { FloorBackLink } from "@/components/arcade/floor-back-link";
import { StackAcresLogo } from "@/components/brand/stackacres-logo";
import { StackAcresAccount } from "./stackacres-account";
import { StackAcresBuy } from "./stackacres-buy";
import { formatStackAcresPrice, type StackAcresOffer } from "./stackacres-offer";

export function StackAcresLock({
  offer,
  registered,
  farmSite = false,
}: {
  offer: StackAcresOffer | null;
  registered: boolean;
  farmSite?: boolean;
}) {
  return (
    <main className="duel-shell ante-shell sa-shell">
      <header className="floor-bar">
        <div className="floor-bar-left">
          {farmSite ? <StackAcresAccount className="floor-back" /> : <FloorBackLink />}
        </div>
      </header>

      <div className="sa-gate">
        <div className={offer ? "sa-gate-card sa-gate-card-offer" : "sa-gate-card"}>
          {!offer && (
            <span className="sa-gate-icon" aria-hidden="true">
              <Lock size={20} />
            </span>
          )}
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
