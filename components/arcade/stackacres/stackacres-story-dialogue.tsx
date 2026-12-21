"use client";

import { useEffect, useRef } from "react";
import type { TravelerId } from "@/lib/stackacres/story/travelers";
import type { StoryChoice, StoryDialogueNode } from "@/lib/stackacres/story/dialogue";
import { StackAcresSpeech } from "./stackacres-speech";

/**
 * One traveler's card in the dialog dock (stackacres-dialog-dock.tsx): their
 * speech box and whatever buttons the current node carries, closed by its own
 * close button or Escape, or when the view moves away.
 *
 * Unlike the gift dialogue's two phases, there is only one node shape here
 * (`StoryDialogueNode`, lib/stackacres/story/dialogue.ts): a line, a
 * vibrate pattern already played by the hook, and a row of choices where at
 * most one commits. This component never decides what the line says or
 * what a button does -- it renders whatever node `useStackAcresStory`
 * handed it and calls back on a press.
 */
export interface StackAcresStoryDialogueProps {
  traveler: TravelerId;
  node: StoryDialogueNode;
  busy: boolean;
  onChoose: (choice: StoryChoice) => void;
  onClose: () => void;
}

export function StackAcresStoryDialogue({ traveler, node, busy, onChoose, onClose }: StackAcresStoryDialogueProps) {
  const firstRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => firstRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [node.id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="sa-story-dialogue-card" role="dialog" aria-label={node.speakerName}>
      <button type="button" className="sa-story-dialogue-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
      <StackAcresSpeech bare who={traveler} name={node.speakerName} line={node.dialogueText} />
      <div className="sa-story-dialogue-actions">
        {node.choices.map((choice, i) => (
          <button
            key={choice.label}
            type="button"
            className={choice.commits ? "sa-story-dialogue-yes" : "sa-story-dialogue-no"}
            ref={i === 0 ? firstRef : undefined}
            disabled={busy}
            onClick={() => onChoose(choice)}
          >
            {choice.label}
          </button>
        ))}
      </div>
    </div>
  );
}
