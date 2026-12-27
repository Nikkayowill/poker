"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { SmilePlus } from "lucide-react";
import { REACTIONS, type ReactionId } from "@/lib/game/reaction-channel";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";

export function ReactionEmote({ reactionId }: { reactionId: ReactionId }) {
  if (reactionId === "nice_hand") {
    return <span className="reaction-art reaction-art-nice-hand" aria-hidden="true">👏</span>;
  }
  if (reactionId === "lucky") {
    return <span className="reaction-art reaction-art-lucky" aria-hidden="true">♣</span>;
  }
  const face = reactionId === "angry" ? "╲╱" : reactionId === "facepalm" ? "•‿•" : reactionId === "tired" ? "﹏﹏" : "⊙﹏⊙";
  return <span className={`reaction-art reaction-art-${reactionId}`} aria-hidden="true">{face}</span>;
}

export function ReactionButton({
  onSend,
  disabled,
  trigger,
  activeReaction,
}: {
  onSend: (reactionId: ReactionId) => void;
  disabled: boolean;
  trigger?: ReactNode;
  activeReaction?: ReactionId | null;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const panelId = useId();

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return;
      close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("orientationchange", close);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("orientationchange", close);
      window.removeEventListener("resize", close);
    };
  }, [open, close]);

  const pick = (reactionId: ReactionId) => {
    selectSound();
    onSend(reactionId);
    close();
  };

  return (
    <div className="reaction-launcher" ref={rootRef}>
      <button
        type="button"
        className={`reaction-trigger${trigger ? " reaction-trigger-custom" : ""}`}
        aria-label="Send a reaction"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        disabled={disabled}
        onClick={() => { tapSound(); setOpen((current) => !current); }}
      >
        {trigger ? (
          <span className="reaction-avatar-stage">
            {trigger}
            {activeReaction && (
              <span className={`reaction-avatar-emote reaction-emote-${activeReaction}`} aria-hidden="true">
                <ReactionEmote reactionId={activeReaction} />
              </span>
            )}
          </span>
        ) : <SmilePlus size={15} />}
      </button>
      {open && (
        <>
          <div className="reaction-scrim" onClick={close} aria-hidden="true" />
          <div id={panelId} role="menu" aria-label="Reactions" className="reaction-panel">
            {REACTIONS.map((reaction) => (
              <button
                key={reaction.id}
                type="button"
                role="menuitem"
                className="reaction-option"
                aria-label={reaction.label}
                title={reaction.label}
                onClick={() => pick(reaction.id)}
              >
                <ReactionEmote reactionId={reaction.id} />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
