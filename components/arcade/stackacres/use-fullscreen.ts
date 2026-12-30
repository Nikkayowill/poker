"use client";

import { useEffect, useSyncExternalStore } from "react";
import { actionForKey, isShortcut, readBindings } from "@/lib/stackacres-td/keyboard-controls";
import { activatesControl } from "../stackacres-td/input-blocked";

/** Chromium's keyboard lock. Missing from the DOM types and from Firefox and Safari. */
type KeyboardLock = { lock?: (keys: string[]) => Promise<void>; unlock?: () => void };
const keyboardLock = () => (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;

/** Safari before 16.4, and some iPads since, know full screen only by its older names. */
type OldDocument = Document & { webkitFullscreenEnabled?: boolean; webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
type OldElement = HTMLElement & { webkitRequestFullscreen?: () => void };
const CHANGES = ["fullscreenchange", "webkitfullscreenchange"] as const;
const FINE_POINTER = "(any-pointer: fine)";

const allowed = () => (document.fullscreenEnabled ?? (document as OldDocument).webkitFullscreenEnabled) === true;
const current = () => document.fullscreenElement ?? (document as OldDocument).webkitFullscreenElement ?? null;

/**
 * Full screen is offered to anyone with a mouse or trackpad whose browser allows it. Phones get the whole screen by
 * adding the farm to the home screen, and iPhone Safari has no full screen to ask for.
 */
const offered = () => allowed() && window.matchMedia(FINE_POINTER).matches;
const isOn = () => current() !== null;
const never = () => false;

function subscribe(changed: () => void): () => void {
  for (const type of CHANGES) document.addEventListener(type, changed);
  // A mouse plugged into a tablet, or taken away again.
  const pointer = window.matchMedia(FINE_POINTER);
  pointer.addEventListener?.("change", changed);
  return () => {
    for (const type of CHANGES) document.removeEventListener(type, changed);
    pointer.removeEventListener?.("change", changed);
  };
}

function leave(): void {
  try {
    if (document.exitFullscreen) void Promise.resolve(document.exitFullscreen()).catch(() => undefined);
    else (document as OldDocument).webkitExitFullscreen?.();
  } catch {
    // Already out, or the browser took it back first.
  }
}

/** Must be called from a press or a key: browsers refuse it at any other time. */
export function toggleFullscreen(): void {
  if (isOn()) {
    leave();
    return;
  }
  if (!offered()) return;
  // The whole page, not the map alone, so every menu and sheet is still drawn.
  const page = document.documentElement as OldElement;
  try {
    if (!page.requestFullscreen) {
      page.webkitRequestFullscreen?.();
      return;
    }
    // Older browsers answer with nothing at all where newer ones give a promise.
    void Promise.resolve(page.requestFullscreen({ navigationUI: "hide" })).then(
      // Where the browser allows it, a tap of Escape goes on closing menus and holding it leaves full screen.
      () => keyboardLock()?.lock?.(["Escape"])?.catch(() => undefined),
      () => undefined,
    );
  } catch {
    // Refused. The page stays as it is and the key still reads "Full screen".
  }
}

export function useFullscreen(): { offered: boolean; on: boolean } {
  return {
    offered: useSyncExternalStore(subscribe, offered, never),
    on: useSyncExternalStore(subscribe, isOn, never),
  };
}

/** The keyboard shortcut, and coming out of full screen when the player leaves the farm. Mount once. */
export function useFullscreenKey(): void {
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.repeat || event.defaultPrevented || event.isComposing || activatesControl(event)) return;
      if ((event.target as Element | null)?.closest?.('input, textarea, select, [contenteditable="true"], [role="textbox"]')) return;
      // At the stove F turns the pan, whether or not the stage still has the focus.
      if (event.code === "KeyF" && document.querySelector(".sa-kitchen-heat-stage")) return;
      const bindings = readBindings();
      if (isShortcut(event, bindings) || actionForKey(event.code, bindings) !== "fullscreen") return;
      if (!isOn() && !offered()) return;
      event.preventDefault();
      toggleFullscreen();
    };
    const onChange = () => {
      if (!isOn()) keyboardLock()?.unlock?.();
    };
    window.addEventListener("keydown", down);
    for (const type of CHANGES) document.addEventListener(type, onChange);
    return () => {
      window.removeEventListener("keydown", down);
      for (const type of CHANGES) document.removeEventListener(type, onChange);
      if (isOn()) leave();
    };
  }, []);
}
