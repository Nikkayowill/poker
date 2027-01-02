"use client";

import { useEffect, useSyncExternalStore } from "react";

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

function watchControls(changed: () => void) {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-sa-input", "data-sa-pad"] });
  return () => observer.disconnect();
}

export function useDesktopBelt(): boolean {
  return useSyncExternalStore(watchControls, () => {
    const { saInput, saPad } = document.documentElement.dataset;
    return !saPad && (saInput ? saInput === "mouse" : !window.matchMedia("(pointer: coarse)").matches);
  }, () => false);
}
