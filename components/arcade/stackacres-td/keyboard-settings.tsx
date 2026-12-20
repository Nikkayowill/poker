"use client";

import { useEffect, useState } from "react";
import { BINDINGS_CHANGED, BINDINGS_STORAGE_KEY, CONTROL_LABELS, DEFAULT_BINDINGS, isBindableKey, keyLabel, readBindings, type ControlAction } from "@/lib/stackacres-td/keyboard-controls";

export function StackAcresKeyboardSettings() {
  const [bindings, setBindings] = useState(DEFAULT_BINDINGS);
  const [editing, setEditing] = useState<ControlAction | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const refresh = () => setBindings(readBindings());
    refresh();
    window.addEventListener(BINDINGS_CHANGED, refresh);
    return () => window.removeEventListener(BINDINGS_CHANGED, refresh);
  }, []);
  const save = (next: typeof bindings) => {
    try {
      localStorage.setItem(BINDINGS_STORAGE_KEY, JSON.stringify(next));
      setBindings(next);
      setEditing(null);
      setMessage("Controls saved on this browser.");
      window.dispatchEvent(new Event(BINDINGS_CHANGED));
    } catch { setMessage("This browser could not save your controls."); }
  };
  return (
    <section aria-label="Keyboard controls">
      <h3>Keyboard controls</h3>
      <p>Arrow keys always move. Choose a control, then press a letter, number or Space. Escape cancels.</p>
      {(Object.keys(CONTROL_LABELS) as ControlAction[]).map((action) => (
        <button key={action} type="button" className="sa-settings-row" aria-label={`${CONTROL_LABELS[action]}: ${keyLabel(bindings[action])}`} onClick={() => { setEditing(action); setMessage(""); }} onBlur={() => setEditing(null)}
          onKeyDown={(event) => {
            if (editing !== action) return;
            if (event.key === "Tab") { setEditing(null); return; }
            event.preventDefault();
            event.stopPropagation();
            if (event.key === "Escape") { setEditing(null); return; }
            if (event.repeat) return;
            if (event.ctrlKey || event.metaKey || event.altKey || !isBindableKey(event.code)) { setMessage("Choose a letter, number or Space."); return; }
            const conflict = (Object.keys(bindings) as ControlAction[]).find((key) => key !== action && bindings[key] === event.code);
            if (conflict) { setMessage(`That key is already assigned to ${CONTROL_LABELS[conflict].toLowerCase()}.`); return; }
            save({ ...bindings, [action]: event.code });
          }}>
          <span className="sa-settings-row-label">{CONTROL_LABELS[action]}</span>
          <span className="sa-settings-row-value">{editing === action ? "Press a key…" : keyLabel(bindings[action])}</span>
        </button>
      ))}
      <button type="button" className="sa-settings-row" onClick={() => save({ ...DEFAULT_BINDINGS })}>Reset controls</button>
      <p role="status">{message}</p>
    </section>
  );
}
