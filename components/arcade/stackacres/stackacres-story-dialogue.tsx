"use client";

import { useEffect, useRef } from "react";
import type { TravelerId } from "@/lib/stackacres/story/travelers";
import type { StoryChoice, StoryDialogueNode } from "@/lib/stackacres/story/dialogue";
import { StackAcresSpeech } from "./stackacres-speech";

interface StackAcresStoryDialogueProps {
  traveler: TravelerId;
  node: StoryDialogueNode;
  busy: boolean;
  onChoose: (choice: StoryChoice) => void;
  onClose: () => void;
}

export function StackAcresStoryDialogue({ traveler, node, busy, onChoose, onClose }: StackAcresStoryDialogueProps) {
  const firstRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => firstRef.current?.focus({ preventScroll: true }), 0);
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
