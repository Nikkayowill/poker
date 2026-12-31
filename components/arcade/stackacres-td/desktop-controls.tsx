"use client";

import { useEffect } from "react";
import type { Point } from "@/lib/stackacres-td/movement";
import { closeHudSheet, pressHudKey } from "./hud-keys";
import { TYPED_IN, inputBlocked, watchUi } from "./input-blocked";
import { actionForKey, BINDINGS_CHANGED, isShortcut, movementForKeys, readBindings, hudKeyForKey, toolSlotForKey, viewForKey, type ViewAsk } from "@/lib/stackacres-td/keyboard-controls";

/** The keys round the map that a mouse clicks between strokes of farm work. */
const CLICK_KEYS = ".sa-kit-key, .sa-belt-slot, .sa-fullscreen-toggle, [data-goal] button";

export function StackAcresDesktopControls({ onStick, onUseHeld, onToolKey, onZoom, onCancel, onAbortUse, hidden }: {
  onStick: (point: Point | null) => void;
  onUseHeld: (held: boolean) => void;
  onToolKey: (slot: number) => void;
  /** A step in or out, or back to how the area opened. */
  onZoom: (ask: ViewAsk) => void;
  onCancel: () => void;
  onAbortUse?: () => void;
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
    const release = () => {
      // A cancelled cast must not throw when focus moves into the kit.
      if (using && onAbortUse) {
        using = false;
        onAbortUse();
      }
      held.clear();
      sync();
    };
    const down = (event: KeyboardEvent) => {
      if (event.code === "Escape") {
        if (!event.repeat && !event.defaultPrevented && !inputBlocked()) { release(); onCancel(); }
        return;
      }
      if (hidden || event.defaultPrevented || event.isComposing || isShortcut(event, bindings)) { release(); return; }
      if (inputBlocked()) {
        release();
        // The key that opened the map or the farm menu shuts it again. Never while the player is typing a name.
        const shut = event.repeat || (event.target as Element | null)?.closest?.(TYPED_IN) ? null : hudKeyForKey(event.code, bindings);
        if (shut && closeHudSheet(shut)) event.preventDefault();
        return;
      }
      if ((event.code === "Space" || event.code === "Enter") && (event.target as HTMLElement | null)?.closest?.('button, a, [role="button"]')) return;
      const slot = toolSlotForKey(event.code, bindings);
      if (slot !== null) {
        event.preventDefault();
        if (!event.repeat) onToolKey(slot);
        return;
      }
      const hudKey = hudKeyForKey(event.code, bindings);
      if (hudKey) {
        event.preventDefault();
        if (!event.repeat) {
          // Let go first, as a hand does when a screen comes up.
          release();
          pressHudKey(hudKey);
        }
        return;
      }
      const view = viewForKey(event.code, bindings);
      if (view !== null) {
        event.preventDefault();
        // One press, one step: a held key repeats faster than the view can follow.
        if (!event.repeat) onZoom(view);
        return;
      }
      // Full screen has its own listener, which works on the title and while a cast hides these controls.
      const action = actionForKey(event.code, bindings);
      if (!action || action === "fullscreen") return;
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
    // Space also presses whatever button has the focus. A mouse click on one of these leaves it focused, so hand
    // the focus back; a key pressed from the keyboard (no click count) keeps it.
    const letGo = (event: MouseEvent) => {
      const key = (event.target as Element | null)?.closest?.(CLICK_KEYS);
      if (event.detail > 0 && key instanceof HTMLElement && key === document.activeElement) key.blur();
    };
    const unwatch = watchUi(guard);
    window.addEventListener("click", letGo);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    window.addEventListener(BINDINGS_CHANGED, refresh);
    window.addEventListener("storage", refresh);
    document.addEventListener("visibilitychange", guard);
    document.addEventListener("focusin", guard);
    return () => {
      release();
      unwatch();
      window.removeEventListener("click", letGo);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
      window.removeEventListener(BINDINGS_CHANGED, refresh);
      window.removeEventListener("storage", refresh);
      document.removeEventListener("visibilitychange", guard);
      document.removeEventListener("focusin", guard);
    };
  }, [hidden, onStick, onUseHeld, onToolKey, onZoom, onCancel, onAbortUse]);

  return null;
}
