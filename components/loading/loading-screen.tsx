"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { X } from "lucide-react";
import { StackChipsLogo } from "@/components/brand/stackchips-logo";
import { useMinHoldFade } from "@/components/loading/use-min-hold-fade";

const MIN_VISIBLE_MS = 450;
const FADE_MS = 350;
const PROGRESS_TICK_MS = 120;
const PROGRESS_CEILING = 92;
const PROGRESS_EASE = 0.06;

export function LoadingScreen({ active = true, error }: { active?: boolean; error?: string | null }) {
  const phase = useMinHoldFade(active, { minMs: MIN_VISIBLE_MS, fadeMs: FADE_MS });
  const [progress, setProgress] = useState(0);
  const doneRef = useRef(false);

  useEffect(() => {
    if (phase === "hidden") {
      doneRef.current = false;
      const timer = window.setTimeout(() => setProgress(0), 0);
      return () => window.clearTimeout(timer);
    }
    if (!active) {
      doneRef.current = true;
      const timer = window.setTimeout(() => setProgress(100), 0);
      return () => window.clearTimeout(timer);
    }
    doneRef.current = false;
    const timer = setInterval(() => {
      setProgress((current) => {
        if (doneRef.current) return current;
        return current + (PROGRESS_CEILING - current) * PROGRESS_EASE;
      });
    }, PROGRESS_TICK_MS);
    return () => clearInterval(timer);
  }, [phase, active]);

  if (phase === "hidden") return null;

  const displayProgress = Math.round(progress);

  return (
    <div
      className={clsx("app-loading-screen", phase === "hiding" && "app-loading-screen-hiding")}
      role="status"
      aria-live="polite"
    >
      <StackChipsLogo className="app-loading-logo" />
      <div
        className="app-loading-bar-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={displayProgress}
      >
        <div className="app-loading-bar-fill" style={{ width: `${progress}%` }} />
      </div>
      <p className="app-loading-percent">{displayProgress}%</p>
      {error && <p className="app-loading-error"><X size={14} aria-hidden="true" /> {error}</p>}
    </div>
  );
}
