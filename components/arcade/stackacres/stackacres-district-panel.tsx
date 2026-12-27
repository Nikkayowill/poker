"use client";

import { isLivestock, type StackAcresStock } from "@/lib/stackacres/catalogue";
import { COOP_FENCE_HINT } from "@/lib/stackacres/empire-buildings";
import type { BuyOption } from "@/lib/stackacres/district-panel";
import { StackAcresIcon } from "./stackacres-icon";
import { STOCK_ICON } from "./stock-icon";

/**
 * Buy outright, Cycle Lease, expand capacity. All that is left of the old
 * district sidebar, which held these buttons plus a row per standing unit.
 * The sidebar is gone; this section now renders inside the Supply Store's
 * Livestock shelf, which is where buying an animal belongs anyway.
 */

export interface StackAcresBuySectionProps {
  options: readonly BuyOption[];
  /** Whether a given action intent has a request in the air -- each button
   *  greys out on its own (`stock:<stock>`, `buy-stock:<stock>`,
   *  `expand-capacity:<stock>`). */
  isPending: (intent: string) => boolean;
  onSeed: (stock: StackAcresStock) => void;
  onBuyOutright: (stock: StackAcresStock) => void;
  onExpand: (stock: StackAcresStock) => void;
}

/** What can be bought in this district. */
export function StackAcresBuySection({ options, isPending, onSeed, onBuyOutright, onExpand }: StackAcresBuySectionProps) {
  return (
    <div className="sa-buy-section" aria-label="Buy">
      {options.map((option) => (
        <div key={option.stock} className="sa-buy-kind">
          <div className="sa-buy-head">
            <span className="sa-buy-kind-name">
              <StackAcresIcon name={STOCK_ICON[option.stock]} size={20} />
              {option.label}
            </span>
            <span className="sa-buy-cap" aria-hidden="true">
              {option.cap === null ? `${option.owned} planted` : `${option.owned} / ${option.cap}`}
            </span>
          </div>
          {option.stock === "hen" && (
            <p className="sa-stock-terms">{COOP_FENCE_HINT} Harvest Wheat for Straw when buying outright.</p>
          )}
          <div className="sa-buy-actions">
            <button
              type="button"
              className="sa-buy-btn is-seed"
              disabled={isPending(`stock:${option.stock}`) || !option.seedAfford}
              title={option.seedReason ?? undefined}
              onClick={() => onSeed(option.stock)}
            >
              {/* A stocked animal runs one cycle and is deleted on collect, so for livestock this is a lease. */}
              <span className="sa-buy-label">
                {isLivestock(option.stock) ? "Cycle Lease" : "Seed one cycle"}
              </span>
              <span className="sa-buy-price">{option.seedCost.toLocaleString()} Gold</span>
            </button>
            {option.outrightCost !== null && (
              <button
                type="button"
                className="sa-buy-btn is-gold"
                disabled={
                  isPending(`buy-stock:${option.stock}`) ||
                  option.atCap ||
                  (option.outrightMaterial !== null && option.outrightMaterial.have < option.outrightMaterial.need)
                }
                title={
                  option.atCap
                    ? option.seedReason ?? undefined
                    : option.outrightMaterial !== null && option.outrightMaterial.have < option.outrightMaterial.need
                      ? `Needs ${option.outrightMaterial.need} Straw.`
                      : undefined
                }
                onClick={() => onBuyOutright(option.stock)}
              >
                <span className="sa-buy-label">Buy outright</span>
                <span className="sa-buy-price">
                  {option.outrightCost.toLocaleString()} Gold
                  {option.outrightMaterial !== null && (
                    <span className={option.outrightMaterial.have >= option.outrightMaterial.need ? undefined : "is-short"}>
                      {" + "}{option.outrightMaterial.need} Straw ({option.outrightMaterial.have})
                    </span>
                  )}
                </span>
              </button>
            )}
            {option.expand && (
              <button
                type="button"
                className="sa-buy-btn is-expand"
                // Short of timber is a refusal the server would make anyway,
                // and the count is right there on the button -- same posture
                // the land-clearing sheet takes. Gold is still left to the
                // server, as everywhere else in this app.
                disabled={
                  isPending(`expand-capacity:${option.stock}`) ||
                  option.expand.timber.have < option.expand.timber.need
                }
                onClick={() => onExpand(option.stock)}
              >
                <span className="sa-buy-label">Expand capacity</span>
                <span className="sa-buy-price">
                  {option.expand.cost.toLocaleString()} Gold
                  {/* A pen slot costs timber too, and it is the one material
                      cost a player pays over and over -- so the button says
                      what is in the barn, not just what the slot wants. */}
                  {option.expand.timber.need > 0 && (
                    <span className={option.expand.timber.have >= option.expand.timber.need ? undefined : "is-short"}>
                      {" + "}
                      {option.expand.timber.need} Wood ({option.expand.timber.have})
                    </span>
                  )}
                </span>
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
