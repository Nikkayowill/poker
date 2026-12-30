"use client";

import { useEffect, useRef } from "react";
import { useEscape } from "./use-escape";

export interface StackAcresDaySummaryData {
  watered: number;
  ready: number;
  earned: number;
  spent: number;
  /** What went up today, and the Gold in it, kept apart from the day's spending. */
  built: string[];
  invested: number;
}

export const NEW_DAY: Readonly<StackAcresDaySummaryData> = { watered: 0, ready: 0, earned: 0, spent: 0, built: [], invested: 0 };

/** "+40", "-40", or a plain "0" on a day nothing moved. */
function signed(gold: number): string {
  return gold > 0 ? `+${gold.toLocaleString()}` : gold < 0 ? gold.toLocaleString() : "0";
}

export function StackAcresDaySummary({ data, onClose }: { data: StackAcresDaySummaryData; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const net = data.earned - data.spent;

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
  }, []);
  useEscape(onClose);

  return (
    <div className="sa-day-summary-scrim" role="presentation">
      <section className="sa-day-summary" role="dialog" aria-modal="true" aria-labelledby="sa-day-summary-title">
        <p className="sa-day-summary-kicker">The farm settles in</p>
        <h2 id="sa-day-summary-title">Good night, farmer</h2>
        <p className="sa-day-summary-subtitle">Here&apos;s how today turned out.</p>
        <div className="sa-day-summary-lines">
          {/* The tally is this visit's, so after a reload or a day of rain a 0 would be wrong. */}
          {data.watered > 0 && <SummaryLine label="Crops watered" value={String(data.watered)} />}
          <SummaryLine label="Crops ready to harvest" value={String(data.ready)} />
          {data.built.length > 0 && <SummaryLine label="Built" value={data.built.join(", ")} positive />}
          {data.invested > 0 && <SummaryLine label="Gold put into the farm" value={data.invested.toLocaleString()} />}
          {data.earned > 0 && <SummaryLine label="Gold earned" value={signed(data.earned)} positive />}
          {data.spent > 0 && <SummaryLine label="Gold spent" value={signed(-data.spent)} negative />}
        </div>
        {data.earned > 0 && data.spent > 0 && (
          <div className={`sa-day-summary-net ${net >= 0 ? "is-positive" : "is-negative"}`}>
            <span>Over the day</span>
            <strong>{signed(net)}</strong>
          </div>
        )}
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
