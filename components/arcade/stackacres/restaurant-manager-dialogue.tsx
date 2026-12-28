"use client";

import { useEffect, useRef } from "react";
import { RESTAURANT_MANAGER, RESTAURANT_MANAGER_NAME } from "@/lib/stackacres/restaurant-manager";
import { StackAcresSpeech } from "./stackacres-speech";

interface RestaurantManagerDialogueProps {
  line: string;
  approved: boolean;
  employee: boolean;
  bakeryOwner: boolean;
  /** Set while the owner has something to sort out before the room can open. */
  fixLabel: string | null;
  onFix: () => void;
  onShift: () => void;
  onDesk: () => void;
  onClose: () => void;
}

export function RestaurantManagerDialogue({ line, approved, employee, bakeryOwner, fixLabel, onFix, onShift, onDesk, onClose }: RestaurantManagerDialogueProps) {
  const first = useRef<HTMLButtonElement | null>(null);
  const desk = <button type="button" className="sa-story-dialogue-no" onClick={onDesk}>
    {employee ? "Shift board" : bakeryOwner ? "Check the till" : "Open the desk"}
  </button>;

  useEffect(() => {
    const timer = window.setTimeout(() => first.current?.focus({ preventScroll: true }), 0);
    return () => window.clearTimeout(timer);
  }, [line, approved, fixLabel]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <section className="sa-story-dialogue-card sa-restaurant-manager-dialogue" role="dialog" aria-label="Restaurant manager">
      <button type="button" className="sa-story-dialogue-close" aria-label="Close" onClick={onClose}>×</button>
      <StackAcresSpeech bare who={RESTAURANT_MANAGER} name={RESTAURANT_MANAGER_NAME} line={line} />
      <div className="sa-story-dialogue-actions">
        {fixLabel ? (
          <>
            <button type="button" className="sa-story-dialogue-yes" ref={first} onClick={onFix}>{fixLabel}</button>
            {bakeryOwner && desk}
            <button type="button" className="sa-story-dialogue-no" onClick={onClose}>I&apos;ll look around</button>
          </>
        ) : !approved ? (
          <>
            <button type="button" className="sa-story-dialogue-yes" ref={first} onClick={onShift}>Work a shift</button>
            {desk}
            <button type="button" className="sa-story-dialogue-no" onClick={onClose}>I&apos;ll look around</button>
          </>
        ) : (
          <>
            <button type="button" className="sa-story-dialogue-yes" ref={first} onClick={onClose}>I&apos;ll get to work</button>
            {desk}
          </>
        )}
      </div>
    </section>
  );
}
