"use client";

import { useEffect, useRef } from "react";
import { travelerPortrait } from "@/lib/stackacres/story/travelers";
import type { TutorialScreen } from "@/lib/stackacres/tutorial";

/**
 * What Ray's walk-through puts on screen (lib/stackacres/tutorial.ts). While he is talking the game is held:
 * a sheet over everything takes every tap, and the only way on is his button. While he waits for the player
 * to do something there is one line at the top saying what, and the game is theirs again.
 */
export function StackAcresTutorial({
  screen,
  onNext,
  onSkip,
}: {
  screen: NonNullable<TutorialScreen>;
  onNext: () => void;
  onSkip: () => void;
}) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const dialog = screen.kind === "dialog";
  const text = dialog ? screen.text : null;

  useEffect(() => {
    if (!dialog) return;
    const timer = window.setTimeout(() => buttonRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [dialog, text]);

  if (screen.kind === "task") {
    return (
      <div className="sa-tutorial-task" role="status" aria-live="polite">
        <img src={travelerPortrait("ray", "neutral")} alt="" className="sa-tutorial-task-face" />
        <div className="sa-tutorial-task-words">
          <span className="sa-tutorial-task-step">Ray&apos;s walk-through {screen.progress}</span>
          <strong>{screen.line}</strong>
        </div>
        <button type="button" className="sa-tutorial-skip" onClick={onSkip}>
          Skip
        </button>
      </div>
    );
  }

  return (
    <div className="sa-tutorial-freeze" data-testid="tutorial-dialog">
      <div className="sa-tutorial-card" role="dialog" aria-modal="true" aria-label="Ray">
        <div className="sa-tutorial-head">
          <img src={travelerPortrait("ray", "neutral")} alt="" className="sa-tutorial-portrait" />
          <div>
            <p className="sa-tutorial-name">Ray</p>
            <span className="sa-tutorial-step">Walk-through {screen.progress}</span>
          </div>
        </div>
        <p className="sa-tutorial-line">&ldquo;{screen.text}&rdquo;</p>
        <div className="sa-tutorial-actions">
          <button type="button" className="sa-tutorial-skip" onClick={onSkip}>
            Skip walk-through
          </button>
          <button type="button" ref={buttonRef} className="sa-tutorial-next" onClick={onNext}>
            {screen.button}
          </button>
        </div>
      </div>
    </div>
  );
}
