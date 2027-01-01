"use client";

/** Small pieces the town shops and Cora's seed stall share: a shelf label, a Gold price, and the buy-several control. */

import { useId, useState, type ReactNode } from "react";
import type { PainterName } from "./stackacres-art";
import { StackAcresIcon } from "./stackacres-icon";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";
import { contain } from "./sheet-scrim";
import { SwipeToPay } from "./swipe-to-pay";

export function StoreShelf({ icon, children }: { icon: PainterName; children: ReactNode }) {
  return (
    <p className="sa-group-label sa-shelf">
      <span className="sa-shelf-badge" aria-hidden="true">
        <StackAcresIcon name={icon} size={22} />
      </span>
      {children}
    </p>
  );
}

export type StoreTab = "livestock" | "feed" | "equipment" | "hunting";

export const STORE_TABS: { id: StoreTab; label: string; icon: PainterName }[] = [
  { id: "livestock", label: "Livestock", icon: "ico-egg" },
  { id: "feed", label: "Feed", icon: "ico-feed" },
  { id: "equipment", label: "Tools", icon: "ico-scythe" },
  { id: "hunting", label: "Hunting", icon: "ico-rifle" },
];

export function StoreCost({ amount }: { amount: number }) {
  return (
    <span className="sa-store-cost">
      <StackAcresPixelIcon name="coin" />
      {amount.toLocaleString()}
      <span className="sr-only"> Gold</span>
    </span>
  );
}

/** From this many Gold up, one stray tap must not spend it. */
export const SWIPE_FROM_GOLD = 10_000;

/** A key that pays Gold: a tap when it is cheap, a swipe when it is not. While it can't be pressed it is a plain key. */
export function PayKey({ price, tap, swipe, disabled = false, busy = false, quiet = false, onPay }: {
  price: number;
  /** What the plain key says, and what the swipe says. */
  tap: ReactNode;
  swipe: string;
  disabled?: boolean;
  busy?: boolean;
  /** Drawn as a second choice beside a main key. */
  quiet?: boolean;
  onPay: () => void;
}) {
  if (disabled || price < SWIPE_FROM_GOLD) {
    return <button type="button" className={quiet ? "sa-sheet-close" : "sa-cta"} disabled={disabled || busy} onClick={contain(onPay)}>{tap}</button>;
  }
  return <div className="sa-buy-swipe"><SwipeToPay label={swipe} busy={busy} onConfirm={onPay} /></div>;
}

/** Buys one thing the player can already pay for. */
export function BuyOnce({ price, pending, what, onBuy }: { price: number; pending: boolean; what?: string; onBuy: () => void }) {
  const buy = what ? `buy ${what}` : "buy";
  return (
    <PayKey
      price={price}
      busy={pending}
      tap={pending ? "Buying…" : what ? `Buy ${what}` : "Buy"}
      swipe={`Swipe to ${buy} for ${price.toLocaleString()} Gold`}
      onPay={onBuy}
    />
  );
}

export function BuyQuantityControls({
  unitPrice,
  maxQuantity,
  gold,
  pending,
  noun,
  onBuy,
}: {
  noun: string;
  unitPrice: number;
  maxQuantity: number;
  gold: number;
  pending: boolean;
  onBuy: (quantity: number) => void;
}) {
  const [quantity, setQuantity] = useState(1);
  const summaryId = useId();
  const clamped = Math.min(Math.max(1, quantity), maxQuantity);
  const cost = unitPrice * clamped;
  const balance = gold - cost;
  // Let shoppers price a larger order without silently reducing what they selected.
  const affordable = unitPrice > 0 ? Math.min(maxQuantity, Math.floor(gold / unitPrice)) : maxQuantity;
  const items = `${clamped} ${noun}${clamped === 1 ? "" : "s"}`;
  return (
    <div className="sa-buy-qty-row sa-shop-order">
      <div className="sa-qty-stepper" role="group" aria-label="Quantity">
        <button
          type="button"
          className="sa-qty-btn"
          disabled={pending || clamped <= 1}
          aria-label="Decrease quantity"
          onClick={() => setQuantity((q) => Math.max(1, Math.min(maxQuantity, q) - 1))}
        >
          −
        </button>
        <span className="sa-qty-value" aria-live="polite">{clamped}</span>
        <button
          type="button"
          className="sa-qty-btn"
          disabled={pending || clamped >= maxQuantity}
          aria-label="Increase quantity"
          onClick={() => setQuantity((q) => Math.min(maxQuantity, Math.max(1, q) + 1))}
        >
          +
        </button>
      </div>
      <button
        type="button"
        className="sa-cta"
        disabled={pending || balance < 0}
        aria-label={`Buy ${clamped}, ${cost.toLocaleString()} Gold`}
        aria-describedby={summaryId}
        onClick={() => onBuy(clamped)}
      >
        <span>Buy {items}</span>
        <StoreCost amount={cost} />
      </button>
      <div id={summaryId} className="sa-shop-balance" role="status" data-short={!pending && balance < 0}>
        {pending ? "Buying…" : (
          <>
            <strong>{balance < 0 ? `Need ${(-balance).toLocaleString()} more Gold` : `${balance.toLocaleString()} Gold left`}</strong>
            {affordable > 0 && <span>Max {affordable}</span>}
          </>
        )}
      </div>
    </div>
  );
}
