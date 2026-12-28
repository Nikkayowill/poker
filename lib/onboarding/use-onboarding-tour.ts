"use client";

import "driver.js/dist/driver.css";
import { useEffect, useRef } from "react";
import type { Driver, DriveStep } from "driver.js";
import type { PlayerProfile } from "@/lib/profile/types";

export function useOnboardingTour(
  profile: PlayerProfile | null,
  steps: DriveStep[],
  enabled: boolean,
  look?: { popoverClass: string; overlayColor: string },
): void {
  const firedRef = useRef(false);
  const tourRef = useRef<Driver | null>(null);

  // The overlay is drawn over the whole page by driver.js, so React never takes it down with the screen it is about.
  useEffect(() => () => tourRef.current?.destroy(), []);
  useEffect(() => {
    if (enabled || !tourRef.current?.isActive()) return;
    if (steps.some((step) => document.querySelector(step.element as string))) return;
    // Everything it points at is gone (a phone turned upright). Not finished, so it may open again.
    tourRef.current.destroy();
    firedRef.current = false;
  }, [enabled, steps]);

  useEffect(() => {
    if (!enabled || !profile || profile.onboardingTourCompletedAt || firedRef.current) return;
    if (steps.length === 0) return;
    if (steps.some((step) => !document.querySelector(step.element as string))) return;

    firedRef.current = true;
    let cancelled = false;

    const complete = () => {
      fetch("/api/profile/onboarding", { method: "POST" }).catch(() => {
      });
    };

    import("driver.js").then(({ driver }) => {
      if (cancelled) return;
      tourRef.current = driver({
        showProgress: true,
        allowClose: true,
        overlayColor: look?.overlayColor ?? "#0a0512",
        popoverClass: look?.popoverClass,
        doneBtnText: "Done",
        // A quick dismissal can beat the first highlight. Driver skips onDestroyed
        // in that case because it has no active element yet.
        onDestroyStarted: (_element, _step, { driver: tour }) => {
          complete();
          tour.destroy();
        },
        steps,
      });
      tourRef.current.drive();
    });

    return () => {
      cancelled = true;
    };
  }, [enabled, profile, steps, look]);
}
