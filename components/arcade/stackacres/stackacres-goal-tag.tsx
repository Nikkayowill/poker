"use client";

import { useEffect, useRef, useState } from "react";
import { GOAL_NOTE_ID, type FarmGoal } from "@/lib/stackacres/goal";
import { rayPortrait } from "@/lib/stackacres/ray-portrait";
import styles from "./goal-tag.module.css";

const READ_MS = 8000;
const TICK_MS = 250;

/** Nothing lies over the note: no sheet, letter, tour or film. */
function inView(note: HTMLElement): boolean {
  const box = note.getBoundingClientRect();
  const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  return top !== null && note.contains(top);
}

/** What to do next, beside the Map button. The how-to under it opens by itself when the step changes, then folds away. */
export function StackAcresGoalTag({ goal, onSeeList }: { goal: FarmGoal; onSeeList: () => void }) {
  const [open, setOpen] = useState(true);
  const [step, setStep] = useState(goal.id);
  const note = useRef<HTMLDivElement>(null);
  if (step !== goal.id) {
    setStep(goal.id);
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    let left = READ_MS;
    const timer = window.setInterval(() => {
      if (!note.current || document.hidden || note.current.contains(document.activeElement) || !inView(note.current)) return;
      left -= TICK_MS;
      if (left <= 0) setOpen(false);
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [open, step]);

  return (
    <div className={styles.goal} data-testid="farm-goal" data-goal={goal.id}>
      <button
        key={goal.id}
        type="button"
        className={styles.tag}
        aria-expanded={open}
        aria-label={`Next: ${goal.label}`}
        onClick={() => setOpen((was) => !was)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a small pixel portrait */}
        <img src={rayPortrait("neutral")} alt="" width={24} height={24} />
        <span>{goal.label}</span>
      </button>
      {open && (
        // It can lie over a stove or a workbench, so a tap anywhere on it puts it away.
        <div ref={note} id={GOAL_NOTE_ID} data-tap="close" className={styles.note} onClick={() => setOpen(false)}>
          <span role="status">{goal.hint}</span>{" "}
          <button type="button" aria-label={goal.opens ? "Open the Farm Board" : "See the whole list"} onClick={() => { setOpen(false); onSeeList(); }}>{goal.opens ? "Farm Board" : "Full list"}</button>
        </div>
      )}
    </div>
  );
}
