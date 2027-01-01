import { RestoreFarm } from "./restore-farm";
import { BrowserOnly } from "@/components/shell/browser-only";
import { Lock } from "lucide-react";
import { FloorBackLink } from "@/components/arcade/floor-back-link";
import { StackAcresLogo } from "@/components/brand/stackacres-logo";
import { StackAcresAccount } from "./stackacres-account";
import type { StackAcresOffer } from "./stackacres-offer";
import { StackAcresCookieNotice } from "./stackacres-cookie-notice";
import { StackAcresStorePage } from "./stackacres-store-page";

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
    <main className={offer ? "duel-shell ante-shell sa-shell sa-shop-shell" : "duel-shell ante-shell sa-shell"}>
      <header className="floor-bar">
        <div className="floor-bar-left">
          {farmSite ? <StackAcresAccount className="floor-back" /> : <FloorBackLink />}
        </div>
      </header>

      {offer ? (
        <StackAcresStorePage offer={offer} registered={registered} farmSite={farmSite} />
      ) : (
        <div className="sa-gate">
          <div className="sa-gate-card">
            <span className="sa-gate-icon" aria-hidden="true">
              <Lock size={20} />
            </span>
            <div className="ante-lobby-heading">
              <h1 className="sr-only">StackAcres</h1>
              <StackAcresLogo variant="wordmark" className="sa-heading-logo" alt="" aria-hidden="true" />
            </div>
            <BrowserOnly fallback={<RestoreFarm registered={registered} />}>
              <p>StackAcres is not open yet. Ask for access and it will be waiting.</p>
            </BrowserOnly>
            <StackAcresCookieNotice farmSite={farmSite} />
          </div>
        </div>
      )}
    </main>
  );
}
