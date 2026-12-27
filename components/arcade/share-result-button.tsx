"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import clsx from "clsx";
import { selectSound } from "@/lib/audio/ui-sounds";

const TOAST_MS = 2400;

type ShareOutcome = "shared" | "copied" | "failed";

export function ShareResultButton({ text, title }: { text: string; title: string }) {
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null);
  const timer = useRef<number | null>(null);

  const announce = useCallback((next: ShareOutcome) => {
    setOutcome(next);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOutcome(null), TOAST_MS);
  }, []);

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  const share = useCallback(async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text });
        announce("shared");
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      announce("copied");
    } catch {
      announce("failed");
    }
  }, [announce, text, title]);

  return (
    <div className="puzzle-share">
      <button type="button" className="puzzle-share-button" onClick={() => { selectSound(); void share(); }}>
        {outcome === "copied" || outcome === "shared"
          ? <Check size={16} aria-hidden="true" />
          : <Share2 size={16} aria-hidden="true" />}
        Share with friends
      </button>

      <p className={clsx("puzzle-toast", outcome && "puzzle-toast-on")} role="status" aria-live="polite">
        {outcome === "shared" && "Shared."}
        {outcome === "copied" && (
          <>
            <Copy size={12} aria-hidden="true" /> Copied — paste it anywhere.
          </>
        )}
        {outcome === "failed" && "Could not copy. Select the grid above instead."}
      </p>
    </div>
  );
}
