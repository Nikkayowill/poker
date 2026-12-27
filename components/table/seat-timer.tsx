"use client";

import clsx from "clsx";
import { useFuse, useFuseDigit } from "./use-fuse";

const RADIUS = 15;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function SeatTimer({
  startedAt,
  deadlineAt,
  large = false,
  pill = false,
  children,
}: {
  startedAt: string | null;
  deadlineAt: string | null;
  large?: boolean;
  pill?: boolean;
  children?: React.ReactNode;
}) {
  const fuseRef = useFuse(startedAt, deadlineAt);
  const digitRef = useFuseDigit(startedAt, deadlineAt);

  const deadline = Date.parse(deadlineAt ?? "");
  const started = Date.parse(startedAt ?? "");
  if (!Number.isFinite(deadline) || !Number.isFinite(started)) return null;
  if (deadline - started <= 0) return null;

  return (
    <span
      ref={fuseRef as React.RefObject<HTMLSpanElement>}
      className={clsx("seat-timer", large && "seat-timer-large", pill && "seat-timer-pill")}
      role="timer"
      // Replaced by useFuseDigit on its first frame; this is what a screen
      // reader gets in the gap before it, and if scripting never runs.
      aria-label="Time to act"
      style={{ ["--fuse-circumference" as string]: pill ? 1 : CIRCUMFERENCE }}
    >
      {pill ? (
        <svg viewBox="0 0 120 30" preserveAspectRatio="none" aria-hidden="true">
          <rect className="seat-timer-track" x="1" y="1" width="118" height="28" rx="14" pathLength="1" />
          <rect
            className="seat-timer-fuse"
            x="1"
            y="1"
            width="118"
            height="28"
            rx="14"
            pathLength="1"
            strokeDasharray="1"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 36 36" aria-hidden="true">
          <circle className="seat-timer-track" cx="18" cy="18" r={RADIUS} />
          <circle
            className="seat-timer-fuse"
            cx="18"
            cy="18"
            r={RADIUS}
            strokeDasharray={CIRCUMFERENCE}
          />
        </svg>
      )}
      {children}
      <b ref={digitRef as React.RefObject<HTMLElement>} aria-hidden="true" />
    </span>
  );
}
