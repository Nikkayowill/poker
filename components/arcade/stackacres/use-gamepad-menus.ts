"use client";

import { useEffect } from "react";
import { menuStep } from "@/lib/stackacres-td/gamepad-controls";
import { watchPad } from "../stackacres-td/gamepad-poll";
import { coveringUi } from "../stackacres-td/input-blocked";
import { TIMED_GAME, moveFocus, topModal, type Way } from "./use-dialog-focus";

/** A stick held over gives a first step at once, then this long before it runs on. */
const FIRST_REPEAT_MS = 380;
const NEXT_REPEAT_MS = 130;

/** The screen a controller is steering: the open sheet, or else the title, the opening or whatever covers the farm. */
function screenInHand(): HTMLElement | null {
  const covers = coveringUi();
  if (covers.length === 0) return null;
  return topModal() ?? (covers[covers.length - 1] as HTMLElement);
}

/** A key going down or coming up on `target`, for games that count presses and holds, not clicks. */
function sendKey(target: HTMLElement, type: "keydown" | "keyup", key: string): void {
  target.dispatchEvent(new KeyboardEvent(type, { key, code: key === " " ? "Space" : `Key${key.toUpperCase()}`, bubbles: true, cancelable: true }));
}

function sendEscape(): void {
  (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
}

/**
 * Menus by controller: the stick or the direction pad moves to the nearest button that way, A presses the lit one and
 * B closes, wherever a screen is up over the farm. It moves the ordinary keyboard focus, so the lit button is the
 * one a keyboard would show and a sheet needs nothing of its own. Mount once.
 */
export function useGamepadMenus(): void {
  useEffect(() => {
    let heading: ReturnType<typeof menuStep> = null;
    let nextAt = 0;
    let held: HTMLElement | null = null;

    const move = (screen: HTMLElement, way: Way) => {
      // In a timed kitchen game the stick must not wander off the key being hammered.
      if (document.activeElement?.closest(TIMED_GAME)) return;
      moveFocus(screen, way);
      // Focus given by a script shows no ring unless the last input was a key, and the ring is the cursor here.
      // The stylesheet draws one while this is set (67-stackacres-mobile-polish.css).
      document.documentElement.dataset.saPad = "";
    };

    // A mouse, a finger or a key takes over from the controller, and the browser's own ring rules with it.
    const handBack = (event?: Event) => {
      // The key presses this sends for the controller are not a keyboard taking over.
      if (event && !event.isTrusted) return;
      delete document.documentElement.dataset.saPad;
    };
    window.addEventListener("pointerdown", handBack, true);
    window.addEventListener("keydown", handBack, true);
    const stop = watchPad((read) => {
      // First, and whatever is on screen now: a key held when its game ended must still come up.
      if (held && !read.use) {
        sendKey(held, "keyup", " ");
        held = null;
      }
      const screen = screenInHand();
      if (!screen) {
        heading = null;
        return;
      }
      const now = performance.now();
      const pushed = menuStep(read.stick);
      if (pushed !== heading) {
        heading = pushed;
        nextAt = now + FIRST_REPEAT_MS;
        if (pushed) move(screen, pushed);
      } else if (pushed && now >= nextAt) {
        nextAt = now + NEXT_REPEAT_MS;
        move(screen, pushed);
      }
      for (const button of read.pressed) {
        if (button === "cancel") sendEscape();
        else if (button === "kit") {
          // At the stove X turns the pan, as F does.
          const stove = document.activeElement?.closest<HTMLElement>(".sa-kitchen-heat-stage");
          if (stove) sendKey(document.activeElement as HTMLElement, "keydown", "f");
        }
        else if (button === "use") {
          const lit = document.activeElement;
          if (lit instanceof HTMLElement && lit.closest(TIMED_GAME)) {
            // Held for as long as A is, since some of these games heat while the key is down.
            sendKey(lit, "keydown", " ");
            held = lit;
          } else if (lit instanceof HTMLElement && screen.contains(lit)) lit.click();
          else move(screen, "down");
        }
      }
    });
    return () => {
      stop();
      window.removeEventListener("pointerdown", handBack, true);
      window.removeEventListener("keydown", handBack, true);
      handBack();
    };
  }, []);
}
