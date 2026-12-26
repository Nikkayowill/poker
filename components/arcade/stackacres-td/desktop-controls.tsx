"use client";

import { useEffect } from "react";
import type { Point } from "@/lib/stackacres-td/movement";
import { actionForKey, BINDINGS_CHANGED, isShortcut, movementForKeys, readBindings, toolSlotForKey } from "@/lib/stackacres-td/keyboard-controls";

const BLOCKING_UI = '[role="dialog"], [aria-modal="true"], .sa-play-screen, .sa-opening';
function inputBlocked() {
  return !!document.querySelector(BLOCKING_UI) || !!document.activeElement?.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]');
}
/** The keyboard, with nothing drawn on screen. Keys are changed under Settings on the title screen. */
export function StackAcresDesktopControls({ onStick, onUseHeld, onToolKey, onCancel, hidden }: {
  onStick: (point: Point | null) => void;
  onUseHeld: (held: boolean) => void;
  onToolKey: (slot: number) => void;
  onCancel: () => void;
  hidden: boolean;
}) {
  useEffect(() => {
    let bindings = readBindings();
    const held = new Set<string>();
    let using = false;
    let moving = false;
    const sync = () => {
      const point = movementForKeys(held, bindings);
      if (point || moving) onStick(point);
      moving = point !== null;
      const nextUse = [...held].some((code) => actionForKey(code, bindings) === "use");
      if (using !== nextUse) onUseHeld(nextUse);
      using = nextUse;
    };
    const release = () => { held.clear(); sync(); };
    const down = (event: KeyboardEvent) => {
      // Escape works through a cast, which hides the rest. A sheet or dialog keeps its own Escape.
      if (event.code === "Escape") {
        if (!event.repeat && !event.defaultPrevented && !inputBlocked()) { release(); onCancel(); }
        return;
      }
      if (hidden || event.defaultPrevented || event.isComposing || isShortcut(event, bindings) || inputBlocked()) { release(); return; }
      // Preserve Space/Enter activation for focused buttons and links.
      if ((event.code === "Space" || event.code === "Enter") && (event.target as HTMLElement | null)?.closest?.('button, a, [role="button"]')) return;
      const slot = toolSlotForKey(event.code, bindings);
      if (slot !== null) {
        event.preventDefault();
        if (!event.repeat) onToolKey(slot);
        return;
      }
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
    const refresh = () => { release(); bindings = readBindings(); };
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
  }, [hidden, onStick, onUseHeld, onToolKey, onCancel]);

  return null;
}
