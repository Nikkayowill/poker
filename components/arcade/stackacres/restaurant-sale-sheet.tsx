"use client";

import { BAKERY_BREAD_PRICE } from "@/lib/stackacres/town-trade";
import { useState } from "react";
import { X } from "lucide-react";
import { nextPaidOrder, type RestaurantState } from "@/lib/stackacres/restaurant";
import type { Venue } from "@/lib/stackacres/restaurant-menu";
import { EMPLOYEE_PATIENCE, MAX_PAID_ORDERS, ORDER_WAGE, QUALITY_TIP } from "@/lib/stackacres/restaurant-shift";
import type { Action } from "@/lib/stackacres/farm-actions";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";
import { ChefBookPanel } from "./restaurant-review";
import { BakeryBook } from "./bakery-book";
import { SwipeToPay } from "./swipe-to-pay";
import type { FarmActionResult } from "./farm-action-result";

export function RestaurantSaleSheet({
  venue,
  state,
  onEnter,
  price,
  gold,
  unlimitedGold,
  act,
  onClose,
}: {
  venue: Venue;
  state: RestaurantState | null;
  /** Steps inside, to work or as the new owner. */
  onEnter: () => void;
  price: number;
  gold: number;
  unlimitedGold: boolean;
  act: (action: Action) => Promise<FarmActionResult>;
  onClose: () => void;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const short = unlimitedGold ? 0 : Math.max(0, price - gold);

  const [loaves, setLoaves] = useState(0);
  const bakery = venue === "bakery";
  const wages = state?.till.takings ?? 0;
  const order = state?.shift.tickets.find(t => bakery || t.step !== "eat");
  const done = state?.shift.employee && !order && !nextPaidOrder(state, state.shift.at);
  const choose = async (action: "buy-bakery-bread" | "restaurant-work" | "restaurant-buy" | "restaurant-collect") => {
    if (busy) return;
    setBusy(true);
    setRefused(null);
    const result = await act({ action });
    setBusy(false);
    if (!result.ok) setRefused(result.message);
    else if (action === "buy-bakery-bread") setLoaves(n => n + 1);
    else if (action !== "restaurant-collect") onEnter();
  };

  return (
    <div className="sa-store-scrim" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="sa-store-card sa-restaurant-sale" role="dialog" aria-modal="true" aria-label={`The ${venue} is for sale`}>
        <header className="sa-store-head">
          <h2>{bakery ? "The Bakery" : "The Restaurant"}</h2>
          <button ref={closeButtonRef} type="button" className="sa-store-close" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <div className="sa-store-panel sa-sale-ways">
          <div>
            {bakery && <>
              <button type="button" className="sa-cta" disabled={busy || (!unlimitedGold && gold < BAKERY_BREAD_PRICE)} onClick={() => void choose("buy-bakery-bread")}>
                Buy Bread · {BAKERY_BREAD_PRICE} Gold
              </button>
              {loaves > 0 && <p role="status">Added {loaves} Bread to your Items.</p>}
            </>}
            <p className="sa-grocery-intro">
              Cook and serve up to {MAX_PAID_ORDERS} orders a farm day, which is 15 real minutes, with ingredients supplied. Each has {EMPLOYEE_PATIENCE / 60_000} minutes.
              Earn {ORDER_WAGE} Gold per delivery and up to {QUALITY_TIP} more for quality.
            </p>
            <div className="sa-restaurant-picks">
              <button type="button" className="sa-cta" disabled={busy || done || order?.step === "eat"} onClick={() => void choose("restaurant-work")}>
                {done ? "More orders next farm day" : order?.step === "eat" ? "Finishing order…" : order ? "Resume order" : "Work a shift"}
              </button>
              {wages > 0 && (
                <button type="button" className="sa-cta" disabled={busy} onClick={() => void choose("restaurant-collect")}>
                  Collect {wages} Gold
                </button>
              )}
            </div>
          </div>
          <div>
            <h3 className="sa-sale-own">
              Own it for <StackAcresPixelIcon name="coin" /> {price.toLocaleString()}
            </h3>
            <p className="sa-grocery-intro">
              {bakery
                ? "Keep your recipes, upgrades and regulars. Set the menu and supply your own fridge. Case pickups sell without a cook. You keep sales after staff wages. Open 6–10 AM and noon–4 PM."
                : "Set the menu, supply the kitchen and hire staff. Opens 11 AM–2 PM and 5–10 PM."}
            </p>
            <p className="sa-grocery-note">
              Buying it ends paid shifts here, worth up to {MAX_PAID_ORDERS * (ORDER_WAGE + QUALITY_TIP)} Gold a farm day. You supply the food and keep the sales.
            </p>
            {refused && (
              <p className="sa-grocery-said is-bad" role="alert">
                {refused}
              </p>
            )}
            {wages > 0 || short > 0 ? (
              <button type="button" className="sa-cta sa-grocery-empty" disabled>
                {wages > 0 ? "Collect wages first" : `Need ${short.toLocaleString()} more Gold`}
              </button>
            ) : (
              <SwipeToPay label={`Swipe to buy for ${price.toLocaleString()}`} busy={busy} onConfirm={() => void choose("restaurant-buy")} />
            )}
          </div>
          {!bakery && <ChefBookPanel book={state?.shift.chef} />}
          {bakery && state && <BakeryBook state={state} busy={busy}/>}
        </div>
      </section>
    </div>
  );
}
