"use client";

import { useEffect, useRef, useState } from "react";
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

export function StackAcresRayLetter({ onClose }: { onClose: () => void }) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  const body = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  // The jobs are at the foot of the letter, below the fold on a phone, so the button turns the page until they show.
  useEffect(() => {
    const box = body.current;
    if (!box) return;
    const look = () => setMore(box.scrollTop + box.clientHeight < box.scrollHeight - 12);
    const watcher = new ResizeObserver(look);
    watcher.observe(box);
    box.addEventListener("scroll", look, { passive: true });
    return () => {
      watcher.disconnect();
      box.removeEventListener("scroll", look);
    };
  }, []);
  const readOn = () => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    body.current?.scrollBy({ top: body.current.clientHeight * 0.85, behavior: calm ? "auto" : "smooth" });
  };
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
        <div ref={body} className="sa-letter-body">
          {RAY_LETTER.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          <p className="sa-letter-sign">Ray</p>
        </div>
        <button ref={closeButtonRef} type="button" className="sa-letter-close" onClick={more ? readOn : onClose}>
          {more ? "Read on" : "Put it away"}
        </button>
      </section>
    </div>
  );
}

export function FirstDaysCard({
  state,
  nextStep,
  onReadLetter,
  onHide,
}: {
  state: FirstDaysState;
  nextStep: string | null;
  onReadLetter: () => void;
  onHide: () => void;
}) {
  const complete = firstDaysComplete(state);
  const leftFirst = [...FIRST_DAYS_ITEMS].sort((a, b) => Number(firstDaysDone(state, a.id)) - Number(firstDaysDone(state, b.id)));
  return (
    <section className="sa-journal-card sa-first-days" aria-labelledby="sa-first-days-title" data-testid="first-days">
      <div className="sa-first-days-head">
        {/* eslint-disable-next-line @next/next/no-img-element -- a 40px pixel portrait */}
        <img src={rayPortrait(complete ? "happy" : "neutral")} alt="" className="sa-first-days-face" />
        <div>
          <h3 id="sa-first-days-title">First days</h3>
          <p>{complete ? `You've got the hang of it.${nextStep ? ` Next: ${nextStep}` : ""}` : "Ray's list. Any order, or none at all."}</p>
        </div>
      </div>
      <ul className="sa-first-days-list">
        {leftFirst.map((item) => {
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
