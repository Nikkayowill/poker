"use client";

import { useEffect } from "react";

/** The keys round the map. Nothing that spends Gold belongs here. */
const HUD_KEYS = ".sa-kit-key, .sa-belt-slot, .sa-music-toggle, .htp-trigger, .sa-clock, .sa-field-hunt, [data-goal] button";
const SLOP_PX = 12;
/** Long enough for a browser that does send the click to have sent it. */
const CLICK_WAIT_MS = 80;
/** How long a late click from the browser is taken to belong to a press this already answered. */
const LATE_CLICK_MS = 350;

/**
 * Lets the second thumb press a button while the first holds the stick. Browsers differ on whether a finger that is
 * not the first one down makes a click, and on how soon. So this presses the key itself when no click has come, and
 * then swallows the browser's own click if it turns up late: either way one tap is one press.
 */
export function useSecondFingerTap(): void {
  useEffect(() => {
    const downs = new Map<number, { key: HTMLElement; x: number; y: number }>();
    const clicked = new WeakMap<EventTarget, number>();
    const pressed = new WeakMap<EventTarget, number>();
    const timers = new Set<number>();
    const keyOf = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>(HUD_KEYS) : null);

    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== "touch" || event.isPrimary) return;
      const key = keyOf(event.target);
      if (key) downs.set(event.pointerId, { key, x: event.clientX, y: event.clientY });
    };
    const onUp = (event: PointerEvent) => {
      const down = downs.get(event.pointerId);
      if (!down) return;
      downs.delete(event.pointerId);
      if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > SLOP_PX) return;
      const at = performance.now();
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        if ((clicked.get(down.key) ?? -1) >= at || !down.key.isConnected) return;
        pressed.set(down.key, performance.now());
        down.key.click();
      }, CLICK_WAIT_MS);
      timers.add(timer);
    };
    const onCancel = (event: PointerEvent) => downs.delete(event.pointerId);
    const onClick = (event: MouseEvent) => {
      const key = keyOf(event.target);
      if (!key) return;
      // A click made by a finger or a mouse counts its presses; the one made above, or by a keyboard, counts none.
      const fromPointer = event.detail > 0;
      const answered = pressed.get(key);
      if (fromPointer && answered !== undefined && performance.now() - answered < LATE_CLICK_MS) {
        pressed.delete(key);
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (fromPointer) clicked.set(key, performance.now());
    };

    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onCancel, true);
    window.addEventListener("click", onClick, true);
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onCancel, true);
      window.removeEventListener("click", onClick, true);
    };
  }, []);
}
