"use client";

import { Check } from "lucide-react";
import clsx from "clsx";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import {
  FIRST_DAYS_ITEMS,
  RAY_LETTER,
  firstDaysComplete,
  firstDaysDone,
  type FirstDaysState,
} from "@/lib/stackacres/first-days";
import { rayPortrait } from "@/lib/stackacres/ray-portrait";

/** Ray's letter (lib/stackacres/first-days.ts), opened from the doorstep or the Objectives sheet. */
export function StackAcresRayLetter({ onClose }: { onClose: () => void }) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  return (
    <div className="sa-letter-backdrop" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="sa-letter" role="dialog" aria-modal="true" aria-labelledby="sa-letter-title" data-testid="ray-letter">
        <header className="sa-letter-head">
          {/* eslint-disable-next-line @next/next/no-img-element -- a 64px pixel portrait */}
          <img src={rayPortrait("happy")} alt="" className="sa-letter-portrait" />
          <div>
            <h2 id="sa-letter-title">A letter from Ray</h2>
            <p>Left on the step by the front door</p>
          </div>
        </header>
        <div className="sa-letter-body">
          {RAY_LETTER.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          <p className="sa-letter-sign">Ray</p>
        </div>
        <button ref={closeButtonRef} type="button" className="sa-letter-close" onClick={onClose}>
          Put it away
        </button>
      </section>
    </div>
  );
}

/** The first-days list at the top of the Objectives sheet. Ticks itself off; nothing on it has to be done. */
export function FirstDaysCard({
  state,
  onReadLetter,
  onHide,
}: {
  state: FirstDaysState;
  onReadLetter: () => void;
  onHide: () => void;
}) {
  const complete = firstDaysComplete(state);
  return (
    <section className="sa-journal-card sa-first-days" aria-labelledby="sa-first-days-title" data-testid="first-days">
      <div className="sa-first-days-head">
        {/* eslint-disable-next-line @next/next/no-img-element -- a 40px pixel portrait */}
        <img src={rayPortrait(complete ? "happy" : "neutral")} alt="" className="sa-first-days-face" />
        <div>
          <h3 id="sa-first-days-title">First days</h3>
          <p>{complete ? "You've got the hang of it." : "Ray's list. Any order, or none at all."}</p>
        </div>
      </div>
      <ul className="sa-first-days-list">
        {FIRST_DAYS_ITEMS.map((item) => {
          const done = firstDaysDone(state, item.id);
          return (
            <li key={item.id} className={clsx(done && "is-done")}>
              <i className="sa-first-days-tick" aria-hidden="true">
                {done && <Check size={12} strokeWidth={3} />}
              </i>
              <strong>
                {item.label}
                <span className="sr-only">{done ? " (done)" : ""}</span>
              </strong>
              {item.id === "letter" && !done ? (
                <button type="button" onClick={onReadLetter}>
                  Read it now
                </button>
              ) : (
                <span>{item.hint}</span>
              )}
            </li>
          );
        })}
      </ul>
      <div className="sa-first-days-actions">
        <button type="button" onClick={onHide}>
          {complete ? "Put the list away" : "Hide this list"}
        </button>
      </div>
    </section>
  );
}
