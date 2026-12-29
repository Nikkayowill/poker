"use client";

import type { MouseEvent, ReactNode, SyntheticEvent } from "react";

/** Stops a press from reaching the map underneath, then runs the handler. */
export function contain<E extends SyntheticEvent>(handler?: (event: E) => void) {
  return (event: E) => {
    event.stopPropagation();
    handler?.(event);
  };
}

/** The dimmed backdrop behind a farm sheet. Nothing pressed, dragged or scrolled on it reaches the map. */
export function SheetScrim({
  onBackdropMouseDown,
  children,
}: {
  onBackdropMouseDown: (event: MouseEvent<HTMLDivElement>) => void;
  children: ReactNode;
}) {
  return (
    <div
      className="sa-sheet-scrim"
      role="presentation"
      onMouseDown={contain(onBackdropMouseDown)}
      onPointerDown={contain()}
      onPointerUp={contain()}
      onPointerMove={contain()}
      onTouchStart={contain()}
      onTouchMove={contain()}
      onClick={contain()}
      onWheel={contain()}
    >
      {children}
    </div>
  );
}

/** Time left as minutes and seconds, "4:05". */
export function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
