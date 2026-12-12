"use client";

import { ChevronsRight } from "lucide-react";
import { useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";

/** How far along the track a release has to be to count as a purchase. */
const COMMIT_AT = 0.85;

/**
 * A slide-to-pay control for phones. Drag the thumb across and let go past the
 * end to start checkout; let go early and it springs back. A tap does nothing,
 * so a stray thumb cannot buy anything.
 *
 * The thumb is a real button. A keyboard or screen reader "click" has no
 * pointer travel (`detail === 0`), and that is treated as the whole gesture.
 */
export function SwipeToPay({
  label,
  busy,
  onConfirm,
}: {
  label: string;
  busy: boolean;
  onConfirm: () => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ startX: number; travel: number } | null>(null);
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (busy || !track || !thumb) return;
    const travel = track.clientWidth - thumb.offsetWidth - 2 * thumbInset(track);
    if (travel <= 0) return;
    thumb.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, travel };
    setDragging(true);
  };

  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current) return;
    setProgress(clamp01((event.clientX - current.startX) / current.travel));
  };

  const release = (event: PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current) return;
    drag.current = null;
    setDragging(false);
    const reached = clamp01((event.clientX - current.startX) / current.travel);
    if (event.type === "pointerup" && reached >= COMMIT_AT) {
      onConfirm();
    }
    // Busy parks the thumb at the end through the class; this is what it
    // returns to if checkout fails and the control comes back.
    setProgress(0);
  };

  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.detail === 0 && !busy) onConfirm();
  };

  return (
    <div
      ref={trackRef}
      className={`sa-swipe${busy ? " is-busy" : ""}${dragging ? " is-dragging" : ""}`}
      style={{ "--sa-swipe-p": progress } as CSSProperties}
    >
      <span className="sa-swipe-label" aria-hidden="true">
        {busy ? "One moment..." : label}
      </span>
      <button
        ref={thumbRef}
        type="button"
        className="sa-swipe-thumb"
        aria-label={label}
        disabled={busy}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onClick={onClick}
      >
        <ChevronsRight size={26} aria-hidden="true" />
      </button>
    </div>
  );
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function thumbInset(track: HTMLElement): number {
  return Number.parseFloat(getComputedStyle(track).getPropertyValue("--sa-swipe-inset")) || 0;
}
