"use client";

import { useEffect } from "react";
import { liftFor } from "@/lib/stackacres/keyboard-room";

const TYPED_IN = 'input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="submit"]), textarea, [contenteditable="true"]';
const SHEET = '[aria-modal="true"]';
/** Less than this is a browser bar sliding away, not a keyboard. */
const KEYBOARD_MIN_PX = 120;
/**
 * Keeps the field being typed in above a phone's keyboard. The farm fills the screen and never scrolls, so on a
 * sideways phone the keyboard came up over the name it was asked for. This lifts the open sheet by just enough,
 * and puts everything back when the keyboard goes. Mount once.
 */
export function useKeyboardRoom(): void {
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    let lifted: HTMLElement | null = null;
    let frame = 0;

    const putBack = () => {
      if (!lifted) return;
      lifted.style.translate = "";
      lifted = null;
      // Safari slides the whole page up for a keyboard and can leave it there.
      if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
    };
    const settle = () => {
      const field = document.activeElement;
      const keyboard = window.innerHeight - view.height;
      const typing = field instanceof HTMLElement && field.matches(TYPED_IN);
      // A pinched page also has a small view. That is not a keyboard.
      if (!typing || view.scale !== 1 || keyboard < KEYBOARD_MIN_PX) {
        putBack();
        return;
      }
      const sheet = field.closest<HTMLElement>(SHEET);
      if (!sheet) return;
      if (lifted && lifted !== sheet) putBack();
      // Measured where it rests, so a second pass does not add to the first.
      sheet.style.translate = "";
      if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
      const lift = liftFor(field.getBoundingClientRect(), view.height);
      sheet.style.translate = lift === 0 ? "" : `0 ${lift}px`;
      lifted = sheet;
    };
    const soon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(settle);
    };

    view.addEventListener("resize", soon);
    document.addEventListener("focusin", soon);
    document.addEventListener("focusout", soon);
    return () => {
      cancelAnimationFrame(frame);
      view.removeEventListener("resize", soon);
      document.removeEventListener("focusin", soon);
      document.removeEventListener("focusout", soon);
      putBack();
    };
  }, []);
}
