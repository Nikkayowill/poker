"use client";

import { useEffect, useRef } from "react";
import { RESTAURANT_MANAGER, RESTAURANT_MANAGER_NAME } from "@/lib/stackacres/restaurant-manager";
import { StackAcresSpeech } from "./stackacres-speech";

interface RestaurantManagerDialogueProps {
  line: string;
  approved: boolean;
  employee: boolean;
  onShift: () => void;
  onNeeds: () => void;
  onDesk: () => void;
  onClose: () => void;
}

export function RestaurantManagerDialogue({ line, approved, employee, onShift, onNeeds, onDesk, onClose }: RestaurantManagerDialogueProps) {
  const first = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => first.current?.focus({ preventScroll: true }), 0);
    return () => window.clearTimeout(timer);
  }, [line, approved]);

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
        {!approved ? (
          <>
            <button type="button" className="sa-story-dialogue-yes" ref={first} onClick={onShift}>Ask for a shift</button>
            <button type="button" className="sa-story-dialogue-no" onClick={onNeeds}>What needs doing?</button>
            <button type="button" className="sa-story-dialogue-no" onClick={onClose}>I&apos;ll look around</button>
          </>
        ) : (
          <>
            <button type="button" className="sa-story-dialogue-yes" ref={first} onClick={onClose}>I&apos;ll get to work</button>
            <button type="button" className="sa-story-dialogue-no" onClick={onDesk}>{employee ? "Shift board" : "Open the manager's desk"}</button>
            {!employee && <button type="button" className="sa-story-dialogue-no" onClick={onClose}>Goodbye</button>}
          </>
        )}
      </div>
    </section>
  );
}
