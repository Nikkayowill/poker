"use client";

import { useEffect, useRef, useState } from "react";
import type { Point } from "@/lib/stackacres-td/movement";
import { actionForKey, BINDINGS_CHANGED, keyLabel, movementForKeys, readBindings } from "@/lib/stackacres-td/keyboard-controls";
import { StackAcresKeyboardSettings } from "./keyboard-settings";
import styles from "./desktop-controls.module.css";

const BLOCKING_UI = '[role="dialog"], [aria-modal="true"], .sa-play-screen, .sa-opening';
function inputBlocked() {
  return !!document.querySelector(BLOCKING_UI) || !!document.activeElement?.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]');
}
const DIRECTIONS = [
  { name: "up", symbol: "↑", x: 0, y: -1 },
  { name: "left", symbol: "←", x: -1, y: 0 },
  { name: "down", symbol: "↓", x: 0, y: 1 },
  { name: "right", symbol: "→", x: 1, y: 0 },
] as const;

export function StackAcresDesktopControls({ onStick, onUseHeld, hidden }: {
  onStick: (point: Point | null) => void;
  onUseHeld: (held: boolean) => void;
  hidden: boolean;
}) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hint, setHint] = useState("WASD / ↑←↓→ · E to use");
  const opener = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const pointer = useRef<{ id: number; point: Point } | null>(null);
  const releaseInput = useRef(() => {});
  const syncInput = useRef(() => {});

  useEffect(() => {
    let bindings = readBindings();
    const held = new Set<string>();
    let using = false;
    let moving = false;
    const updateHint = () => setHint(`${[bindings.up, bindings.left, bindings.down, bindings.right].map(keyLabel).join(" ")} / ↑←↓→ · ${keyLabel(bindings.use)} to use`);
    updateHint();
    const sync = () => {
      const point = pointer.current?.point ?? movementForKeys(held, bindings);
      if (point || moving) onStick(point);
      moving = point !== null;
      const nextUse = [...held].some((code) => actionForKey(code, bindings) === "use");
      if (using !== nextUse) onUseHeld(nextUse);
      using = nextUse;
    };
    syncInput.current = sync;
    const release = () => { held.clear(); pointer.current = null; sync(); };
    releaseInput.current = release;
    const down = (event: KeyboardEvent) => {
      if (hidden || settingsOpen || event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || inputBlocked()) { release(); return; }
      // Preserve Space/Enter activation for focused buttons and links.
      if ((event.code === "Space" || event.code === "Enter") && (event.target as HTMLElement | null)?.closest?.('button, a, [role="button"]')) return;
      if (!actionForKey(event.code, bindings)) return;
      event.preventDefault();
      if (event.repeat) return;
      held.add(event.code);
      sync();
    };
    const up = (event: KeyboardEvent) => {
      if (!held.delete(event.code)) return;
      event.preventDefault();
      sync();
    };
    const refresh = () => { release(); bindings = readBindings(); updateHint(); };
    const guard = () => { if (document.hidden || inputBlocked()) release(); };
    // Dialogs can open without moving focus. Stop a held walk immediately.
    const observer = new MutationObserver(guard);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["role", "aria-modal"] });
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    window.addEventListener(BINDINGS_CHANGED, refresh);
    window.addEventListener("storage", refresh);
    document.addEventListener("visibilitychange", guard);
    document.addEventListener("focusin", guard);
    return () => {
      release();
      observer.disconnect();
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
      window.removeEventListener(BINDINGS_CHANGED, refresh);
      window.removeEventListener("storage", refresh);
      document.removeEventListener("visibilitychange", guard);
      document.removeEventListener("focusin", guard);
    };
  }, [hidden, settingsOpen, onStick, onUseHeld]);

  useEffect(() => {
    if (settingsOpen) closeButton.current?.focus();
  }, [settingsOpen]);
  const close = () => { setSettingsOpen(false); requestAnimationFrame(() => opener.current?.focus()); };

  return <>
    <div className={styles.controls} hidden={hidden || settingsOpen} aria-label="Desktop movement controls">
      <div className={styles.pad}>
        {DIRECTIONS.map((direction) => <button key={direction.name} type="button" className={styles[direction.name]} aria-label={`Move ${direction.name}`} title={`Hold to move ${direction.name}`}
          onPointerDown={(event) => {
            if (event.button !== 0 || pointer.current || inputBlocked()) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            pointer.current = { id: event.pointerId, point: { x: direction.x, y: direction.y } };
            syncInput.current();
          }}
          onPointerUp={(event) => { if (pointer.current?.id === event.pointerId) { releaseInput.current(); } }}
          onPointerCancel={() => { releaseInput.current(); }}
          onLostPointerCapture={() => { releaseInput.current(); }}
          onKeyDown={(event) => { if ((event.key === " " || event.key === "Enter") && !event.repeat && !inputBlocked()) { event.preventDefault(); event.stopPropagation(); pointer.current = { id: -1, point: { x: direction.x, y: direction.y } }; syncInput.current(); } }}
          onKeyUp={(event) => { if (event.key === " " || event.key === "Enter") releaseInput.current(); }}
          onBlur={() => releaseInput.current()}>{direction.symbol}</button>)}
      </div>
      <button ref={opener} type="button" className={styles.settings} onClick={() => { releaseInput.current(); onStick(null); setSettingsOpen(true); }}>Controls settings</button>
      <small>{hint}</small>
    </div>
    {settingsOpen && <div className="profile-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section className="profile-modal htp-modal" role="dialog" aria-modal="true" aria-labelledby="sa-controls-title" onKeyDown={(event) => {
        if (event.key === "Escape") { event.stopPropagation(); close(); }
        if (event.key === "Tab") {
          const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
          const first = buttons[0], last = buttons[buttons.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        }
      }}>
        <header className="profile-modal-header"><h2 id="sa-controls-title">Controls settings</h2><button type="button" ref={closeButton} className="modal-close" aria-label="Close controls settings" onClick={close}>×</button></header>
        <div className="htp-body"><StackAcresKeyboardSettings /></div>
      </section>
    </div>}
  </>;
}
