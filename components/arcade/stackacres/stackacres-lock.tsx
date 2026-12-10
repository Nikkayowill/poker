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
 *
 * It does show the visitor their own player id. That is the string the
 * dashboard's search box matches, so it is the one useful thing this screen
 * can hand someone who has to go and ask.
 */
export function StackAcresLock({
  playerId,
  offer,
  registered,
}: {
  playerId: string | null;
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
          {offer ? (
            <>
              <span className="sa-gate-tag">Paid game</span>
              <p className="sa-gate-lede">A farm of crops and livestock, yours to build.</p>
              <div className="sa-gate-price">
                <strong>{formatStackAcresPrice(offer)}</strong>
                <span>One-time purchase</span>
              </div>
              <div className="sa-gate-pitch">
                <h2>No microtransactions. Ever.</h2>
                <p>
                  Many farming games sell you shortcuts, like cutting grow times in half.
                  StackAcres does not. You pay once and the whole game is yours.
                </p>
                <ul>
                  <li>No timers to pay your way past</li>
                  <li>No boosts or gem packs</li>
                  <li>No subscription</li>
                </ul>
                <p className="sa-gate-fine">
                  I will not upsell your account. If the price ever goes up, it is for new buyers, not you.
                </p>
              </div>
              <StackAcresBuy offer={offer} registered={registered} />
            </>
          ) : (
            <p>
              A farm of crops and livestock. It is still being built, so it opens one player at a
              time — ask for access and it will be here waiting.
            </p>
          )}
          {playerId && (
            <p className="sa-gate-id">
              Your player ID
              <code>{playerId}</code>
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
