"use client";

import clsx from "clsx";
import { useFuse, useFuseDigit } from "./use-fuse";

const RADIUS = 15;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function SeatTimer({
  startedAt,
  deadlineAt,
  large = false,
}: {
  startedAt: string | null;
  deadlineAt: string | null;
  large?: boolean;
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
      className={clsx("seat-timer", large && "seat-timer-large")}
      role="timer"
      // Replaced by useFuseDigit on its first frame; this is what a screen
      // reader gets in the gap before it, and if scripting never runs.
      aria-label="Time to act"
      style={{ ["--fuse-circumference" as string]: CIRCUMFERENCE }}
    >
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
      <b ref={digitRef as React.RefObject<HTMLElement>} aria-hidden="true" />
    </span>
  );
}
