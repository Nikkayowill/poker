"use client";

import { useEffect, useRef, useState } from "react";
import { GOAL_NOTE_ID, type RayNote } from "@/lib/stackacres/ray-guide";
import { rayPortrait } from "@/lib/stackacres/ray-portrait";
import styles from "./goal-tag.module.css";

export function StackAcresGoalTag({ note, onGuide, onRead, onSeen, onNext, reply, onPractice }: {
  note: RayNote;
  onGuide: () => void;
  onRead?: () => void;
  onSeen: (id: string) => void;
  onNext?: () => void;
  reply?: string;
  onPractice?: () => void;
}) {
  const [open, setOpen] = useState(note.automatic);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let left = 8000;
    const timer = window.setInterval(() => {
      const element = panel.current;
      if (!element || document.hidden || element.contains(document.activeElement)) return;
      const box = element.getBoundingClientRect();
      if (!element.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))) return;
      if (left === 8000 && note.automatic) onSeen(note.id);
      left -= 250;
      if (left <= 0) {
        setOpen(false);
        onRead?.();
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [open, onRead, onSeen, note.id, note.automatic]);

  function close() {
    setOpen(false);
    if (note.automatic) onSeen(note.id);
    onRead?.();
  }

  return (
    <div className={styles.goal} data-testid="ray-hud" data-goal={note.id}>
      <button type="button" className={styles.tag} aria-expanded={open} onClick={() => open ? close() : setOpen(true)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- native pixel portrait */}
        <img src={rayPortrait("neutral")} alt="" width={24} height={24} />
        <span>{note.label}</span>
      </button>
      {open && (
        <div ref={panel} id={GOAL_NOTE_ID} className={styles.note}>
          <span role="status" onClick={close}>{note.text}</span>{" "}
          {onPractice && <button type="button" onClick={onPractice}>Practice free</button>}
          {onNext && <button type="button" onClick={onNext}>{reply}</button>}
          <button type="button" onClick={() => { close(); onGuide(); }}>{onRead ? "People" : "Farm guide"}</button>
        </div>
      )}
    </div>
  );
}
