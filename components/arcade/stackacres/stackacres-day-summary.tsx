"use client";

import { useEffect, useRef } from "react";

export interface StackAcresDaySummaryData {
  watered: number;
  ready: number;
  truckGold: number;
  groceryGold: number;
  wages: number;
}

/** "+40", "-40", or a plain "0" on a day nothing moved. */
function signed(gold: number): string {
  return gold > 0 ? `+${gold.toLocaleString()}` : gold < 0 ? gold.toLocaleString() : "0";
}

export function StackAcresDaySummary({ data, onClose }: { data: StackAcresDaySummaryData; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const net = data.truckGold + data.groceryGold - data.wages;

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="sa-day-summary-scrim" role="presentation">
      <section className="sa-day-summary" role="dialog" aria-modal="true" aria-labelledby="sa-day-summary-title">
        <p className="sa-day-summary-kicker">The farm settles in</p>
        <h2 id="sa-day-summary-title">Good night, farmer</h2>
        <p className="sa-day-summary-subtitle">Here&apos;s how today turned out.</p>
        <div className="sa-day-summary-lines">
          <SummaryLine label="Crops watered" value={String(data.watered)} />
          <SummaryLine label="Crops ready to harvest" value={String(data.ready)} />
          <SummaryLine label="Supply Truck Gold" value={signed(data.truckGold)} positive={data.truckGold > 0} />
          <SummaryLine label="Grocery Store sales" value={signed(data.groceryGold)} positive={data.groceryGold > 0} />
          <SummaryLine label="Earl / staff wages" value={signed(-data.wages)} negative={data.wages > 0} />
        </div>
        <div className={`sa-day-summary-net ${net >= 0 ? "is-positive" : "is-negative"}`}>
          <span>Net daily Gold</span>
          <strong>{signed(net)}</strong>
        </div>
        <button ref={closeRef} type="button" className="sa-cta" onClick={onClose}>Wake up</button>
      </section>
    </div>
  );
}

function SummaryLine({ label, value, positive, negative }: { label: string; value: string; positive?: boolean; negative?: boolean }) {
  return (
    <div className="sa-day-summary-line">
      <span>{label}</span>
      <strong className={positive ? "is-positive" : negative ? "is-negative" : undefined}>{value}</strong>
    </div>
  );
}
