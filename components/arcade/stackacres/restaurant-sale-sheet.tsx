"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { Action } from "@/lib/stackacres/farm-actions";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";
import type { ContractActionResult } from "./TownContractsModal";

/** The board outside the restaurant while it's for sale: what it costs, and the key that buys it. */
export function RestaurantSaleSheet({
  price,
  gold,
  unlimitedGold,
  act,
  onClose,
}: {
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

  const buy = async () => {
    setBusy(true);
    setRefused(null);
    const result = await act({ action: "restaurant-buy" });
    setBusy(false);
    if (result.ok) onClose();
    else setRefused(result.message);
  };

  return (
    <div className="sa-store-scrim" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="sa-store-card sa-restaurant-sale" role="dialog" aria-modal="true" aria-label="The restaurant is for sale">
        <header className="sa-store-head">
          <h2>For sale: the Restaurant</h2>
          <button ref={closeButtonRef} type="button" className="sa-store-close" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <div className="sa-store-panel">
          <p className="sa-grocery-till-amount">
            <StackAcresPixelIcon name="coin" />
            <strong>{price.toLocaleString()}</strong>
          </p>
          <p className="sa-grocery-intro">
            Open for lunch and dinner every day. You hire the staff, set the menu, fill the fridge and furnish the room. It comes with two tables
            and a small kitchen.
          </p>
          {refused && (
            <p className="sa-grocery-said is-bad" role="alert">
              {refused}
            </p>
          )}
          <button type="button" className="sa-cta sa-grocery-empty" disabled={busy || short > 0} onClick={() => void buy()}>
            {busy ? "Buying…" : short > 0 ? `Need ${short.toLocaleString()} more Gold` : "Buy it"}
          </button>
        </div>
      </section>
    </div>
  );
}
