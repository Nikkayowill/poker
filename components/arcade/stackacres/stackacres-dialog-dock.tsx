"use client";

import { Children, type ReactNode } from "react";
import type { Gesture, SpeakerId } from "@/lib/stackacres/speech";
import { StackAcresSpeech } from "./stackacres-speech";

export const DOCK_MAX = 2;

export interface DockCard {
  key: string;
  who?: SpeakerId;
  name: string;
  line: string;
  gesture?: { kind: Gesture; nonce: number } | null;
  choices?: readonly { label: string; pick: () => void }[];
  onClose?: () => void;
}

export function StackAcresDialogDock({ cards, children }: { cards: readonly DockCard[]; children?: ReactNode }) {
  const waiting = Children.toArray(children);
  const room = Math.max(0, DOCK_MAX - waiting.length);
  const shown = room > 0 ? cards.slice(-room) : [];
  if (waiting.length === 0 && shown.length === 0) return null;
  return (
    <div className="sa-dock">
      {waiting}
      {shown.map((card) => (
        <section key={card.key} className="sa-dock-card" aria-label={card.name} data-dock-card={card.key}>
          <span key={card.line} className="sa-dock-shine" aria-hidden="true" />
          {card.onClose && (
            <button type="button" className="sa-dock-close" aria-label="Close" onClick={card.onClose}>
              ×
            </button>
          )}
          <StackAcresSpeech bare who={card.who} name={card.name} line={card.line} gesture={card.gesture} />
          {card.choices && card.choices.length > 0 && (
            <div className="sa-dock-choices">
              {card.choices.map((choice) => (
                <button key={choice.label} type="button" className="sa-dock-choice" onClick={choice.pick}>
                  {choice.label}
                </button>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
