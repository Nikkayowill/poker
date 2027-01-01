import { BrowserOnly } from "@/components/shell/browser-only";
import { StackAcresLogo } from "@/components/brand/stackacres-logo";
import { RestoreFarm } from "./restore-farm";
import { StackAcresCookieNotice } from "./stackacres-cookie-notice";
import { StackAcresBuy } from "./stackacres-buy";
import { formatStackAcresPrice, type StackAcresOffer } from "./stackacres-offer";
import { STORE_FACTS, STORE_GROW_LINE, STORE_HERO, STORE_PITCH, STORE_TOUR, type StoreShot } from "@/lib/stackacres/store-page";

/** A picture of the game as it is played: taken at phone size, with the buttons a player sees. */
function Shot({ shot, eager = false, sizes }: { shot: StoreShot; eager?: boolean; sizes: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- pixel art at two fixed sizes; next/image would resample it
    <img
      className="sa-shop-shot"
      src={`/stackacres-site/store/${shot.file}-1280.webp`}
      srcSet={`/stackacres-site/store/${shot.file}-640.webp 640w, /stackacres-site/store/${shot.file}-1280.webp 1280w`}
      sizes={sizes}
      width={1280}
      height={591}
      alt={shot.alt}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      decoding="async"
    />
  );
}

/**
 * The page a visitor decides on. It shows the game before it names the price: what the farm looks like, what there
 * is to do, and what the money does and does not buy.
 */
export function StackAcresStorePage({
  offer,
  registered,
  farmSite = false,
}: {
  offer: StackAcresOffer;
  registered: boolean;
  farmSite?: boolean;
}) {
  const price = formatStackAcresPrice(offer);
  return (
    <div className="sa-shop">
      <section className="sa-shop-hero" aria-labelledby="sa-shop-title">
        <figure className="sa-shop-frame sa-shop-hero-shot">
          <Shot shot={STORE_HERO} eager sizes="(max-width: 640px) 100vw, 58vw" />
          <figcaption>{STORE_GROW_LINE}</figcaption>
        </figure>
        <div className="sa-gate-card sa-gate-card-offer sa-shop-buy" id="buy">
          <h1 id="sa-shop-title" className="sr-only">StackAcres</h1>
          <StackAcresLogo variant="title" className="sa-gate-title-logo" alt="" aria-hidden="true" />
          <p className="sa-shop-pitch">{STORE_PITCH}</p>
          <BrowserOnly fallback={<RestoreFarm registered={registered} />}>
            <div className="sa-gate-price">
              <strong>{price}</strong>
              <span>One-time purchase</span>
            </div>
            <StackAcresBuy offer={offer} registered={registered} />
          </BrowserOnly>
          <StackAcresCookieNotice farmSite={farmSite} />
        </div>
      </section>

      <section className="sa-shop-section" aria-labelledby="sa-shop-tour">
        <h2 id="sa-shop-tour">What you do in StackAcres</h2>
        <ul className="sa-shop-tour">
          {STORE_TOUR.map((stop) => (
            <li key={stop.file}>
              <figure className="sa-shop-frame">
                <Shot shot={stop} sizes="(max-width: 640px) 100vw, 46vw" />
              </figure>
              <h3>{stop.title}</h3>
              <p>{stop.line}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="sa-shop-section" aria-labelledby="sa-shop-facts">
        <h2 id="sa-shop-facts">Good to know</h2>
        <ul className="sa-shop-facts">
          {STORE_FACTS.map((fact) => (
            <li key={fact.title}>
              <strong>{fact.title}</strong>
              <span>{fact.line}</span>
            </li>
          ))}
        </ul>
        <BrowserOnly>
          <a className="sa-cta sa-shop-again" href="#buy">Get StackAcres for {price}</a>
        </BrowserOnly>
      </section>
    </div>
  );
}
