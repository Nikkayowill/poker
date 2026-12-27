"use client";

import { useEffect, useRef } from "react";

export function useFuse(startedAt: string | null, deadlineAt: string | null) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const deadline = Date.parse(deadlineAt ?? "");
    const started = Date.parse(startedAt ?? "");
    const total = deadline - started;
    if (!Number.isFinite(deadline) || !Number.isFinite(started) || total <= 0) {
      element.style.removeProperty("--fuse-duration");
      element.style.removeProperty("--fuse-delay");
      return;
    }

    const elapsed = Math.max(0, Math.min(total, Date.now() - started));
    element.style.setProperty("--fuse-duration", `${total}ms`);
    element.style.setProperty("--fuse-delay", `-${elapsed}ms`);
  }, [startedAt, deadlineAt]);

  return ref;
}

export function useFuseDigit(startedAt: string | null, deadlineAt: string | null) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const deadline = Date.parse(deadlineAt ?? "");
    if (!Number.isFinite(deadline)) return;

    let frame = 0;
    let shown = -1;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      if (seconds !== shown) {
        shown = seconds;
        const element = ref.current;
        if (element) {
          element.textContent = String(seconds);
          element.parentElement?.setAttribute("aria-label", `${seconds} seconds to act`);
        }
      }
      if (seconds > 0) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [startedAt, deadlineAt]);

  return ref;
}
