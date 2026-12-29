"use client";

import { Children, type ReactNode } from "react";
import type { Gesture, SpeakerId } from "@/lib/stackacres/speech";
import { StackAcresSpeech } from "./stackacres-speech";

export const DOCK_MAX = 2;

interface DockChoice { label: string; pick: () => void }

export interface DockCard {
  key: string;
  who?: SpeakerId;
  name: string;
  line: string;
  gesture?: { kind: Gesture; nonce: number } | null;
  choices?: readonly DockChoice[];
  onClose?: () => void;
}

export function StackAcresDialogDock({ cards, children, rayChoice }: {
  cards: readonly DockCard[];
  children?: ReactNode;
  rayChoice?: DockChoice;
}) {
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
          {(card.choices?.length || (card.who === "ray" && rayChoice)) ? (
            <div className="sa-dock-choices">
              {card.choices?.map((choice) => (
                <button key={choice.label} type="button" className="sa-dock-choice" onClick={choice.pick}>
                  {choice.label}
                </button>
              ))}
              {card.who === "ray" && rayChoice && (
                <button type="button" className="sa-dock-choice" onClick={() => { card.onClose?.(); rayChoice.pick(); }}>
                  {rayChoice.label}
                </button>
              )}
            </div>
          ) : null}
        </section>
      ))}
    </div>
  );
}
