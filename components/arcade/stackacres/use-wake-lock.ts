"use client";

import { useEffect } from "react";
import { padInHand } from "@/lib/stackacres/haptics";
import { shouldStayAwake } from "@/lib/stackacres/wake";

/** The browser's hold on the screen. Missing from older DOM types, and from older Safari altogether. */
type Sentinel = { release: () => Promise<void>; addEventListener: (type: "release", listener: () => void) => void };
type WakeLock = { request: (kind: "screen") => Promise<Sentinel> };

const INPUTS = ["pointerdown", "keydown"] as const;
const CHECK_MS = 5_000;
const ASK_AGAIN_MS = 30_000;

/**
 * Keeps a phone's screen on while the farm is being played. Waiting for a bite or watching the kitchen takes no
 * touches, and a phone set to lock after half a minute went dark in the middle of both. The hold is dropped when
 * the tab is hidden (the browser does that itself) and after a few minutes with no press, so a phone put down
 * still sleeps. Where the browser has no such thing, or refuses (low battery), nothing changes.
 */
export function useWakeLock(playing: boolean): void {
  useEffect(() => {
    const wakeLock = (navigator as Navigator & { wakeLock?: WakeLock }).wakeLock;
    if (!playing || !wakeLock) return;
    let lastInput = performance.now();
    let held: Sentinel | null = null;
    let asking = false;
    let stopped = false;
    let refusedAt = Number.NEGATIVE_INFINITY;

    const settle = () => {
      if (stopped) return;
      const now = performance.now();
      // A controller makes no events to hear. One in the hand counts as a press just now.
      if (padInHand(now)) lastInput = now;
      if (!shouldStayAwake(now, lastInput, document.visibilityState === "visible")) {
        const letting = held;
        held = null;
        void letting?.release().catch(() => undefined);
        return;
      }
      // A browser that said no (low battery, a setting) is not asked again on every press.
      if (held || asking || now - refusedAt < ASK_AGAIN_MS) return;
      asking = true;
      wakeLock.request("screen").then(
        (sentinel) => {
          asking = false;
          if (stopped) {
            void sentinel.release().catch(() => undefined);
            return;
          }
          held = sentinel;
          // The browser takes it back when the tab is hidden. It is asked for again when the tab returns.
          sentinel.addEventListener("release", () => {
            if (held === sentinel) held = null;
          });
        },
        () => {
          asking = false;
          refusedAt = performance.now();
        },
      );
    };
    const onInput = () => {
      lastInput = performance.now();
      if (!held) settle();
    };
    // Looked at again every few seconds: to let go once the time has run out, and to take hold again for a
    // controller, whose presses are not heard as they happen.
    const timer = window.setInterval(settle, CHECK_MS);

    settle();
    for (const type of INPUTS) window.addEventListener(type, onInput, { capture: true, passive: true });
    document.addEventListener("visibilitychange", settle);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      for (const type of INPUTS) window.removeEventListener(type, onInput, { capture: true });
      document.removeEventListener("visibilitychange", settle);
      void held?.release().catch(() => undefined);
      held = null;
    };
  }, [playing]);
}
