"use client";

import { isLivestock, type StackAcresStock } from "@/lib/stackacres/catalogue";
import { COOP_FENCE_HINT } from "@/lib/stackacres/empire-buildings";
import { COOP_BELT_FENCE_HINT } from "@/lib/stackacres/fences";
import type { BuyOption } from "@/lib/stackacres/district-panel";
import { StackAcresIcon } from "./stackacres-icon";
import { STOCK_ICON } from "./stock-icon";

export interface StackAcresBuySectionProps {
  options: readonly BuyOption[];
  isPending: (intent: string) => boolean;
  onSeed: (stock: StackAcresStock) => void;
  onBuyOutright: (stock: StackAcresStock) => void;
  onExpand: (stock: StackAcresStock) => void;
}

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
            <p className="sa-stock-terms">{COOP_FENCE_HINT} {COOP_BELT_FENCE_HINT} Harvest Wheat for the coop’s bedding Straw.</p>
          )}
          <div className="sa-buy-actions">
            <button
              type="button"
              className="sa-buy-btn is-seed"
              disabled={isPending(`stock:${option.stock}`) || !option.seedAfford}
              title={option.seedReason ?? undefined}
              onClick={() => onSeed(option.stock)}
            >
              <span className="sa-buy-label">
                {isLivestock(option.stock) ? "Cycle Lease" : "Seed one cycle"}
              </span>
              <span className="sa-buy-price">{option.seedCost.toLocaleString()} Gold</span>
            </button>
            {option.outrightCost !== null && (
              <button
                type="button"
                className="sa-buy-btn is-gold"
                disabled={isPending(`buy-stock:${option.stock}`) || option.atCap}
                title={option.atCap ? option.seedReason ?? undefined : undefined}
                onClick={() => onBuyOutright(option.stock)}
              >
                <span className="sa-buy-label">Buy outright</span>
                <span className="sa-buy-price">
                  {option.outrightCost.toLocaleString()} Gold
                </span>
              </button>
            )}
            {option.expand && (
              <button
                type="button"
                className="sa-buy-btn is-expand"
                disabled={
                  isPending(`expand-capacity:${option.stock}`) ||
                  option.expand.timber.have < option.expand.timber.need
                }
                onClick={() => onExpand(option.stock)}
              >
                <span className="sa-buy-label">Expand capacity</span>
                <span className="sa-buy-price">
                  {option.expand.cost.toLocaleString()} Gold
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
