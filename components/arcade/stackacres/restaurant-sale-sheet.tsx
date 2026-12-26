"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { RestaurantState } from "@/lib/stackacres/restaurant";
import type { Venue } from "@/lib/stackacres/restaurant-menu";
import { MAX_PAID_ORDERS, ORDER_WAGE, QUALITY_TIP } from "@/lib/stackacres/restaurant-shift";
import type { Action } from "@/lib/stackacres/farm-actions";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";
import type { ContractActionResult } from "./TownContractsModal";

/** The board outside the restaurant while it's for sale: what it costs, and the key that buys it. */
export function RestaurantSaleSheet({
  venue,
  state,
  onWork,
  price,
  gold,
  unlimitedGold,
  act,
  onClose,
}: {
  venue: Venue;
  state: RestaurantState | null;
  onWork: () => void;
  price: number;
  gold: number;
  unlimitedGold: boolean;
  act: (action: Action) => Promise<ContractActionResult>;
  onClose: () => void;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const short = unlimitedGold ? 0 : Math.max(0, price - gold);

  const bakery = venue === "bakery";
  const wages = state?.till.takings ?? 0;
  const order = state?.shift.tickets[0];
  const choose = async (action: "restaurant-work" | "restaurant-buy" | "restaurant-collect") => {
    if (busy) return;
    setBusy(true);
    setRefused(null);
    const result = await act({ action });
    setBusy(false);
    if (!result.ok) setRefused(result.message);
    else if (action === "restaurant-work") onWork();
    else if (action === "restaurant-buy") onClose();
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
        <div className="sa-store-panel">
          <p className="sa-grocery-intro">
            Cook and serve up to {MAX_PAID_ORDERS} orders a day with ingredients supplied.
            Earn {ORDER_WAGE} Gold per delivery and up to {QUALITY_TIP} more for quality.
          </p>
          <div className="sa-restaurant-picks">
            <button type="button" className="sa-cta" disabled={busy || order?.step === "eat"} onClick={() => void choose("restaurant-work")}>
              {order?.step === "eat" ? "Guest eating…" : order ? "Resume order" : "Work a shift"}
            </button>
            {wages > 0 && (
              <button type="button" className="sa-cta" disabled={busy} onClick={() => void choose("restaurant-collect")}>
                Collect {wages} Gold
              </button>
            )}
          </div>
          <p className="sa-grocery-till-amount">
            <StackAcresPixelIcon name="coin" />
            <strong>{price.toLocaleString()}</strong>
          </p>
          <p className="sa-grocery-intro">
            {bakery ? "Breakfast 6–10 AM and tea noon–4 PM." : "Lunch 11 AM–2 PM and dinner 5–10 PM."} Buy the business to set menus, supply the kitchen and hire staff.
          </p>
          {refused && (
            <p className="sa-grocery-said is-bad" role="alert">
              {refused}
            </p>
          )}
          <button type="button" className="sa-cta sa-grocery-empty" disabled={busy || short > 0 || wages > 0} onClick={() => void choose("restaurant-buy")}>
            {wages > 0 ? "Collect wages first" : short > 0 ? `Need ${short.toLocaleString()} more Gold` : "Buy it"}
          </button>
        </div>
      </section>
    </div>
  );
}
