"use client";

import Image from "next/image";
import { X } from "lucide-react";
import { useState } from "react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { kitchenJobToday, nextPaidOrder, type RestaurantState } from "@/lib/stackacres/restaurant";
import { guestName, QUALITY_MARK, review, STATIONS, type ChefBook } from "@/lib/stackacres/restaurant-chef";
import { COOK_STEPS } from "@/lib/stackacres/restaurant-cooking";
import { DISH_IDS, dishLabel } from "@/lib/stackacres/restaurant-menu";
import { ORDER_WAGE, orderWage, type Ticket } from "@/lib/stackacres/restaurant-shift";

function Stars({ count }: { count: number }) {
  return <span className="sa-chef-stars" aria-label={`${count} of 3 stars`}>{"★".repeat(count)}<i>{"☆".repeat(3 - count)}</i></span>;
}

export function ChefBookPanel({ book }: { book?: ChefBook }) {
  const total = Object.values(book?.best ?? {}).reduce((sum, n) => sum + n, 0);
  return (
    <details className="sa-chef-book">
      <summary>Chef’s book · ★ {total}/{DISH_IDS.length * 3} · Best streak {book?.longest ?? 0}</summary>
      <p>Deliver in 60s, average 65% and hit 85% at the guest’s favorite station. Each goal earns a star.</p>
      <p>Two stars keep your streak alive. Two in a row reveal the first plating step. Three stars on a dish reveal its first two steps forever.</p>
      <ul>
        {DISH_IDS.map(dish => (
          <li key={dish}>
            <Image src={`/stackacres/kitchen/${dish}.webp`} width={36} height={36} alt="" unoptimized />
            <span>{dishLabel(dish)}<br/><Stars count={book?.best[dish] ?? 0} /></span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function RestaurantReview({ state, ticket, servedAt, now, onClose, onNext }: {
  state: RestaurantState;
  ticket: Ticket;
  servedAt: number;
  now: number;
  onClose: () => void;
  onNext: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose, !busy);
  const { chef } = state.shift;
  const { stars, quality, quick, request, focus } = review(ticket, servedAt);
  const wage = orderWage(ticket);
  const next = kitchenJobToday(state.shift, now) === "hired" && nextPaidOrder(state, now);
  return (
    <div className="sa-store-scrim" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="sa-store-card sa-chef-review" role="dialog" aria-modal="true" aria-label="Guest review">
        <header className="sa-store-head">
          <h2>{guestName(ticket.guest)} · {dishLabel(ticket.dish)}</h2>
          <button ref={closeButtonRef} type="button" className="sa-store-close" aria-label="Back to the floor" disabled={busy} onClick={onClose}><X size={16} /></button>
        </header>
        <div className="sa-store-panel">
          <div className="sa-chef-grade">
            <Image src={`/stackacres/kitchen/${ticket.dish}.webp`} width={92} height={92} alt="" unoptimized />
            <div>
              <Stars count={stars} />
              <strong>{wage} Gold wage to collect · {chef?.streak ?? 0} in a row</strong>
              <span>{stars === 3 ? "Mastered! Two plating clues unlocked." : (chef?.streak ?? 0) >= 2 ? "On a roll! First plating clue unlocked." : stars >= 2 ? "One more two-star order unlocks a clue." : "Aim for two stars to start a streak."}</span>
            </div>
          </div>
          <div className="sa-chef-marks">
            {COOK_STEPS.map(step => <span key={step}>{STATIONS[step]} <b>{Math.round((ticket.scores[step] ?? 0) * 100)}%</b></span>)}
          </div>
          <div className="sa-chef-marks">
            <span>{quick ? "★" : "☆"} {Math.ceil((servedAt - ticket.orderedAt) / 1000)}s<br /><small>Goal 60s</small></span>
            <span>{quality >= QUALITY_MARK ? "★" : "☆"} Average {Math.round(quality * 100)}%<br /><small>Goal 65% · +{wage - ORDER_WAGE} Gold</small></span>
            <span>{request ? "★" : "☆"} {STATIONS[focus]} {Math.round((ticket.scores[focus] ?? 0) * 100)}%<br /><small>Guest request · goal 85%</small></span>
          </div>
          {next && <button type="button" className="sa-cta" disabled={busy}
            onClick={async () => { setBusy(true); await onNext(); setBusy(false); }}>
            Next · {dishLabel(next.dish)}
          </button>}
          <button type="button" className="sa-restaurant-pick" disabled={busy} onClick={onClose}>
            {next ? "Back to the floor" : "Shift complete · Back to the floor"}
          </button>
        </div>
      </section>
    </div>
  );
}
