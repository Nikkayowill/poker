"use client";

import { useEffect } from "react";
import { menuStep } from "@/lib/stackacres-td/gamepad-controls";
import { watchPad } from "../stackacres-td/gamepad-poll";
import { sendKey } from "../stackacres-td/synthetic-keys";
import { coveringUi } from "../stackacres-td/input-blocked";
import { TIMED_GAME, moveFocus, topModal, type Way } from "../stackacres-td/focus-moves";

/** A stick held over gives a first step at once, then this long before it runs on. */
const FIRST_REPEAT_MS = 380;
const NEXT_REPEAT_MS = 130;

/** The screen a controller is steering: the open sheet, or else the title, the opening or whatever covers the farm. */
function screenInHand(): HTMLElement | null {
  const covers = coveringUi();
  if (covers.length === 0) return null;
  return topModal() ?? (covers[covers.length - 1] as HTMLElement);
}

function sendEscape(): void {
  sendKey("keydown", "Escape", "Escape");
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
    let held: Element | null = null;
    let lastScreen: HTMLElement | null = null;

    const move = (screen: HTMLElement, way: Way) => {
      // In a timed kitchen game the stick must not wander off the key being hammered. Where the game has a key
      // for each hand (chopping, kneading), left and right are those two keys.
      const game = document.activeElement?.closest<HTMLElement>(TIMED_GAME);
      if (game) {
        const keys = game.querySelectorAll<HTMLElement>(".sa-cook-key");
        const key = keys.length === 2 && (way === "left" || way === "right") ? keys[way === "left" ? 0 : 1] : null;
        if (key) {
          key.focus();
          sendKey("keydown", " ", "Space", key);
          sendKey("keyup", " ", "Space", key);
        }
        return;
      }
      // Focus given by a script shows no ring of its own. The stylesheet draws the cursor while a controller is in
      // the hand (gamepad-poll.ts sets that).
      moveFocus(screen, way);
    };

    return watchPad((read) => {
      const screen = screenInHand();
      // First, and whatever is on screen now: a key held when its game ended must still come up. Then the click,
      // as a keyboard's Space gives one when it comes up, and only if the button is still there to take it.
      if (held && !read.use) {
        const key = held;
        held = null;
        sendKey("keyup", " ", "Space", key);
        // Only a button takes a click. The bakery's decorating board is a drawing that listens for the key, and a
        // click sent to it would land at no place in particular.
        if (key instanceof HTMLElement && key.isConnected && screen?.contains(key)) key.click();
      }
      const fresh = screen !== lastScreen;
      lastScreen = screen;
      if (!screen) {
        heading = null;
        return;
      }
      // A screen with nothing lit (the title, a sheet that took no focus) gets its cursor as soon as the controller
      // is touched.
      const unlit = read.active && !screen.contains(document.activeElement);
      if (unlit) move(screen, "down");
      // The press that opened this screen is not also a press on whatever it opens with the focus on.
      // Nor is the press that first lit a button a press of that button: the player has not seen where it is yet.
      const pressed = fresh || unlit ? [] : read.pressed;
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
      for (const button of pressed) {
        if (button === "cancel") sendEscape();
        else if (button === "kit") {
          // At the stove X turns the pan, as F does.
          const stove = document.activeElement?.closest<HTMLElement>(".sa-kitchen-heat-stage");
          if (stove) sendKey("keydown", "f", "KeyF");
        }
        else if (button === "use") {
          // A is the Space key to whatever is lit: down now, up when A comes up. A button that is tapped answers
          // the click that follows, and one that is held (pouring, heating, chopping) answers the key itself.
          const lit = document.activeElement;
          if (lit && lit !== document.body && screen.contains(lit)) {
            sendKey("keydown", " ", "Space", lit);
            held = lit;
          } else move(screen, "down");
        }
      }
    });
  }, []);
}
