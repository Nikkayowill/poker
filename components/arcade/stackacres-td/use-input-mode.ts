"use client";

import { useEffect } from "react";

export type InputMode = "mouse" | "touch";

/** The stick and the Use key themselves: a click on one must not take it away from under the pointer. */
const TOUCH_CONTROLS = ".sa-joystick, .sa-use-key";

/**
 * Puts the pointer the player is using now on the page root (`data-sa-input`), for the styles to read.
 * A laptop with a touchscreen switches both ways as they go: a finger brings up the stick and the Use
 * key, a mouse or trackpad puts them away and lays the bag out along the bottom.
 */
export function useInputMode(): void {
  useEffect(() => {
    const root = document.documentElement;
    const set = (mode: InputMode) => {
      if (root.dataset.saInput !== mode) root.dataset.saInput = mode;
    };
    set(window.matchMedia("(pointer: coarse)").matches ? "touch" : "mouse");
    const follow = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") set("touch");
      else if (!(event.target instanceof Element && event.target.closest(TOUCH_CONTROLS))) set("mouse");
    };
    window.addEventListener("pointerdown", follow, true);
    window.addEventListener("pointermove", follow, true);
    return () => {
      window.removeEventListener("pointerdown", follow, true);
      window.removeEventListener("pointermove", follow, true);
      delete root.dataset.saInput;
    };
  }, []);
}
