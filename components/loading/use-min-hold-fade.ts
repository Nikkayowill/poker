"use client";

import { useEffect, useState } from "react";
import { phaseOnDeactivate, remainingHoldMs, type FadePhase } from "@/lib/loading/min-hold-fade";

export type { FadePhase };

export interface MinHoldFadeOptions {
  minMs?: number;
  /** How long "hiding" lasts before settling to "hidden" -- must match the
   *  CSS transition duration the consumer applies to its own hiding class. */
  fadeMs?: number;
}

const DEFAULT_MIN_MS = 450;
const DEFAULT_FADE_MS = 350;

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useMinHoldFade(active: boolean, opts: MinHoldFadeOptions = {}): FadePhase {
  const minMs = opts.minMs ?? DEFAULT_MIN_MS;
  const fadeMs = opts.fadeMs ?? DEFAULT_FADE_MS;

  const [phase, setPhase] = useState<FadePhase>(active ? "visible" : "hidden");
  // When the current "visible" phase began. Only ever written from an
  // effect, so nothing here reads the clock during render.
  const [shownAt, setShownAt] = useState<number | null>(null);

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => {
      setShownAt(Date.now());
      setPhase("visible");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [active]);

  useEffect(() => {
    if (active) return;
    const timer = window.setTimeout(() => {
      setPhase((current) => {
        if (current === "hidden") return current;
        const elapsed = shownAt === null ? minMs : Date.now() - shownAt;
        return phaseOnDeactivate(elapsed, minMs, prefersReducedMotion());
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [active, shownAt, minMs]);

  useEffect(() => {
    if (active || phase !== "visible") return;
    const elapsed = shownAt === null ? minMs : Date.now() - shownAt;
    const timer = window.setTimeout(() => {
      setPhase((current) => (current === "visible" ? phaseOnDeactivate(minMs, minMs, prefersReducedMotion()) : current));
    }, remainingHoldMs(elapsed, minMs));
    return () => window.clearTimeout(timer);
  }, [active, phase, shownAt, minMs]);

  useEffect(() => {
    if (phase !== "hiding") return;
    const timer = window.setTimeout(() => setPhase("hidden"), fadeMs);
    return () => window.clearTimeout(timer);
  }, [phase, fadeMs]);

  return phase;
}
