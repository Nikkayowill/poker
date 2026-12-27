"use client";

import { useEffect } from "react";

type InputMode = "mouse" | "touch";

/** The stick and the Use key themselves: a click on one must not take it away from under the pointer. */
const TOUCH_CONTROLS = ".sa-joystick, .sa-use-key";

export function useInputMode(): void {
  useEffect(() => {
    const root = document.documentElement;
    const set = (mode: InputMode) => {
      if (root.dataset.saInput !== mode) root.dataset.saInput = mode;
    };
    set(window.matchMedia("(pointer: coarse)").matches ? "touch" : "mouse");
    const follow = (event: PointerEvent) => {
      // The bag shifts over by one key when Cast disappears. Keep it under
      // the pointer so a hybrid device can't send its click to the water.
      if (event.target instanceof Element && event.target.closest(".sa-cast-gear > .sa-kit-key")) return;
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
