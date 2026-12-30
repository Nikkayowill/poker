"use client";

import { useState } from "react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { HOURLY_RENT, HOME_BLOCKS, HOME_LIMIT, HOME_PAYBACK_DAYS, HOME_PRICE, RENT_HOLDS_HOURS, type CityHome } from "@/lib/stackacres/housing";
import { nameOfTag } from "@/lib/stackacres-td/landmark-names";
import type { FarmActionResult } from "./farm-action-result";
import { SwipeToPay } from "./swipe-to-pay";

interface HousingProps {
  home: CityHome;
  owned: CityHome[];
  /** Homes this player owns on their other farms. */
  elsewhere: number;
  unlocked: boolean;
  gold: number | null;
  busy: boolean;
  onBuy: () => Promise<FarmActionResult>;
  onClose: () => void;
}

export function HousingSheet({ home, owned, elsewhere, unlocked, gold, busy, onBuy, onClose }: HousingProps) {
  const [error, setError] = useState("");
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose, !busy);
  const total = owned.length + elsewhere;
  const block = !unlocked ? HOME_BLOCKS.locked : total >= HOME_LIMIT ? HOME_BLOCKS.limit : gold !== null && gold < HOME_PRICE ? HOME_BLOCKS.funds : null;
  async function buy() {
    setError("");
    const result = await onBuy();
    if (!result.ok) setError(result.message);
  }
  return (
    <div className="sa-sheet-scrim" role="presentation" onMouseDown={onBackdropMouseDown}
      onPointerDown={e => e.stopPropagation()} onPointerUp={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
      <section className="sa-sheet sa-contracts" role="dialog" aria-modal="true" aria-labelledby="sa-home-title">
        <header className="sa-sheet-head">
          <div>
            <p className="sa-clear-kicker">Affordable housing · {total} of {HOME_LIMIT} owned</p>
            <h2 id="sa-home-title">{nameOfTag(`home:${home}`)}</h2>
          </div>
          <button type="button" ref={closeButtonRef} className="sa-sheet-close" onClick={onClose}>Done</button>
        </header>
        <p className="sa-sheet-note">The residents stay. Rent of {HOURLY_RENT} Gold per full real hour goes straight to your wallet. While you&apos;re away it builds up for {RENT_HOLDS_HOURS} real hours.</p>
        <p className="sa-sheet-note">Your rental income is {owned.length * HOURLY_RENT} Gold per real hour on this farm.</p>
        {elsewhere > 0 && <p className="sa-sheet-note">You own {elsewhere} on your other farms. {HOME_LIMIT} is the most across all of them.</p>}
        {owned.includes(home) ? (
          <p className="sa-contracts-note is-paid" role="status">You own this home.</p>
        ) : (
          <>
            <p className="sa-sheet-note">Rent pays the home back in about {HOME_PAYBACK_DAYS} real days if you play every day.</p>
            {gold !== null && <p className="sa-sheet-note">You have {gold.toLocaleString()} Gold.</p>}
            {block && <p className="sa-sheet-note">{block}</p>}
            {error && <p role="alert" className="sa-contracts-note is-refused">{error}</p>}
            {block ? (
              <button type="button" className="sa-cta sa-contracts-ask" disabled>
                Buy for {HOME_PRICE.toLocaleString()} Gold
              </button>
            ) : (
              <SwipeToPay label={`Swipe to buy for ${HOME_PRICE.toLocaleString()}`} busy={busy} onConfirm={() => void buy()} />
            )}
          </>
        )}
      </section>
    </div>
  );
}
