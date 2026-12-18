"use client";

import { useEffect, useRef, useState } from "react";
import type { IntroPanel } from "@/lib/stackacres/intro";

/**
 * The intro's panels (lib/stackacres/intro.ts), one at a time over black. A tap, Enter or Space moves on,
 * Skip or Escape ends it, and the last panel's tap ends it too.
 */
export function StackAcresIntro({ panels, onDone }: { panels: readonly IntroPanel[]; onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const root = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, []);
  const panel = panels[index];
  if (!panel) return null;
  const next = () => (index + 1 < panels.length ? setIndex(index + 1) : onDone());
  return (
    <div
      ref={root}
      className="sa-intro"
      tabIndex={0}
      onClick={next}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          next();
        } else if (event.key === "Escape") onDone();
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a full-screen still */}
      <img key={panel.image} src={panel.image} alt="" className="sa-intro-image" />
      <p className="sa-intro-text" aria-live="polite">
        {panel.text}
      </p>
      <button
        type="button"
        className="sa-intro-skip"
        onClick={(event) => {
          event.stopPropagation();
          onDone();
        }}
      >
        Skip
      </button>
    </div>
  );
}
