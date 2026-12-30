"use client";

import { useSyncExternalStore } from "react";
import { BINDINGS_CHANGED, keyLabel, readBindings, type ControlAction } from "@/lib/stackacres-td/keyboard-controls";

function subscribe(changed: () => void): () => void {
  window.addEventListener(BINDINGS_CHANGED, changed);
  window.addEventListener("storage", changed);
  return () => {
    window.removeEventListener(BINDINGS_CHANGED, changed);
    window.removeEventListener("storage", changed);
  };
}

/** The key bound to `action` as Settings names it, or nothing if the player has left it unbound. For tooltips. */
export function useKeyLabel(action: ControlAction): string {
  return useSyncExternalStore(subscribe, () => { const code = readBindings()[action]; return code ? keyLabel(code) : ""; }, () => "");
}

/** `name`, with the key that works it in brackets where there is one. */
export function withKey(name: string, key: string): string {
  return key ? `${name} (${key})` : name;
}
