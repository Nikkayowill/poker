"use client";

import { useEffect, useRef } from "react";
import { RESTAURANT_MANAGER, RESTAURANT_MANAGER_NAME } from "@/lib/stackacres/restaurant-manager";
import { StackAcresSpeech } from "./stackacres-speech";
import { useEscape } from "./use-escape";

interface RestaurantManagerDialogueProps {
  line: string;
  approved: boolean;
  busy: boolean;
  workLabel: string | null;
  deskLabel: string;
  /** Set while the owner has something to sort out before the room can open. */
  fixLabel: string | null;
  onFix: () => void;
  onShift: () => void;
  onDesk: () => void;
  onClose: () => void;
}

export function RestaurantManagerDialogue({ line, approved, busy, workLabel, deskLabel, fixLabel, onFix, onShift, onDesk, onClose }: RestaurantManagerDialogueProps) {
  const first = useRef<HTMLButtonElement | null>(null);
  const desk = <button type="button" className="sa-story-dialogue-no" disabled={busy} onClick={onDesk}>
    {deskLabel}
  </button>;

  useEffect(() => {
    const timer = window.setTimeout(() => first.current?.focus({ preventScroll: true }), 0);
    return () => window.clearTimeout(timer);
  }, [line, approved, fixLabel]);

  useEscape(onClose);

  return (
    <section className="sa-story-dialogue-card sa-restaurant-manager-dialogue" role="dialog" aria-label="Restaurant manager">
      <button type="button" className="sa-story-dialogue-close" aria-label="Close" disabled={busy} onClick={onClose}>×</button>
      <StackAcresSpeech bare who={RESTAURANT_MANAGER} name={RESTAURANT_MANAGER_NAME} line={line} />
      <div className="sa-story-dialogue-actions">
        {fixLabel ? (
          <button type="button" className="sa-story-dialogue-yes" ref={first} onClick={onFix}>{fixLabel}</button>
        ) : !approved && workLabel ? (
          <button type="button" className="sa-story-dialogue-yes" disabled={busy} ref={first} onClick={onShift}>{workLabel}</button>
        ) : null}
        {desk}
        <button type="button" className="sa-story-dialogue-no" disabled={busy} onClick={onClose}>
          {approved ? "I'll get to work" : "I'll look around"}
        </button>
      </div>
    </section>
  );
}
