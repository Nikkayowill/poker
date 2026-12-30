"use client";

import { isLivestock, type StackAcresStock } from "@/lib/stackacres/catalogue";
import type { BuyOption } from "@/lib/stackacres/district-panel";
import { BuyOnce, SWIPE_FROM_GOLD } from "./shop-parts";
import { StackAcresIcon } from "./stackacres-icon";
import { STOCK_ICON } from "./stock-icon";

interface StackAcresBuySectionProps {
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
          {option.gives && (
            <p className="sa-stock-terms">
              {option.gives}
              {option.eats && ` ${option.eats}`}
            </p>
          )}
          {option.keeps && <p className="sa-stock-terms">{option.keeps}</p>}
          {option.home && <p className="sa-build-short">{option.home}</p>}
          <div className="sa-buy-actions">
            <button
              type="button"
              className="sa-buy-btn is-seed"
              disabled={isPending(`stock:${option.stock}`) || !option.seedAfford || option.home !== null}
              onClick={() => onSeed(option.stock)}
            >
              <span className="sa-buy-label">
                {isLivestock(option.stock) ? "Rent for one batch" : "Seed one cycle"}
              </span>
              <span className="sa-buy-price">
                {option.seedCost.toLocaleString()} Gold{option.seedReason && ` · ${option.seedReason}`}
              </span>
            </button>
            {option.outrightCost !== null && option.outrightCost >= SWIPE_FROM_GOLD && option.outrightReason === null && option.home === null ? (
              <BuyOnce what="to keep" price={option.outrightCost} pending={isPending(`buy-stock:${option.stock}`)} onBuy={() => onBuyOutright(option.stock)} />
            ) : option.outrightCost !== null && (
              <button
                type="button"
                className="sa-buy-btn is-gold"
                disabled={isPending(`buy-stock:${option.stock}`) || option.outrightReason !== null || option.home !== null}
                onClick={() => onBuyOutright(option.stock)}
              >
                <span className="sa-buy-label">Buy to keep</span>
                <span className="sa-buy-price">
                  {option.outrightCost.toLocaleString()} Gold{option.outrightReason && ` · ${option.outrightReason}`}
                </span>
              </button>
            )}
            {option.expand && option.expand.cost >= SWIPE_FROM_GOLD && option.expand.reason === null ? (
              <BuyOnce what="room for one more" price={option.expand.cost} pending={isPending(`expand-capacity:${option.stock}`)} onBuy={() => onExpand(option.stock)} />
            ) : option.expand && (
              <button
                type="button"
                className="sa-buy-btn is-expand"
                disabled={
                  isPending(`expand-capacity:${option.stock}`) ||
                  option.expand.reason !== null
                }
                onClick={() => onExpand(option.stock)}
              >
                <span className="sa-buy-label">Make room for one more</span>
                <span className="sa-buy-price">
                  {option.expand.cost.toLocaleString()} Gold
                  {option.expand.timber.need > 0 && (
                    <span className={option.expand.timber.have >= option.expand.timber.need ? undefined : "is-short"}>
                      {" + "}
                      {option.expand.timber.need} Wood ({option.expand.timber.have})
                    </span>
                  )}
                  {option.expand.reason && ` · ${option.expand.reason}`}
                </span>
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
