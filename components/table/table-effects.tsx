"use client";

import { useEffect, useState } from "react";
import type { Card } from "@/lib/game/types";
import { PlayingCard } from "./playing-card";

export function MuckDrift({
  id,
  seatId,
  cards,
  isMine,
  tableWrapRef,
  potRef,
  seatRefs,
  onDone,
}: {
  id: string;
  seatId: string;
  cards: Array<Card | null>;
  isMine: boolean;
  tableWrapRef: React.RefObject<HTMLDivElement | null>;
  potRef: React.RefObject<HTMLDivElement | null>;
  seatRefs: React.RefObject<Record<string, HTMLElement | null>>;
  onDone: (id: string) => void;
}) {
  const [layout, setLayout] = useState<{ originX: number; originY: number; dx: number; dy: number } | null>(null);

  useEffect(() => {
    const wrapRect = tableWrapRef.current?.getBoundingClientRect();
    const potRect = potRef.current?.getBoundingClientRect();
    const seatEl = seatRefs.current[seatId];
    if (!wrapRect || !potRect || !seatEl) {
      onDone(id);
      return;
    }
    const seatRect = seatEl.getBoundingClientRect();
    setLayout({
      originX: seatRect.left + seatRect.width / 2 - wrapRect.left,
      originY: seatRect.top + seatRect.height / 2 - wrapRect.top,
      dx: potRect.left + potRect.width / 2 - (seatRect.left + seatRect.width / 2),
      dy: potRect.top + potRect.height / 2 - (seatRect.top + seatRect.height / 2),
    });
    const timer = window.setTimeout(() => onDone(id), 560);
    return () => window.clearTimeout(timer);
    // One-shot: a self-contained event keyed by its own id, not something
    // that should react to later layout changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!layout) return null;

  return (
    <div
      className="muck-drift"
      style={{
        left: `${layout.originX}px`,
        top: `${layout.originY}px`,
        "--muck-dx": `${layout.dx}px`,
        "--muck-dy": `${layout.dy}px`,
      } as React.CSSProperties}
      aria-hidden="true"
    >
      {cards.map((card, index) => (
        <span className="muck-drift-card" key={index}>
          <PlayingCard card={card} small={!isMine} large={isMine} />
        </span>
      ))}
    </div>
  );
}
