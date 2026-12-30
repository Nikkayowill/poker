"use client";

import { useEffect, useSyncExternalStore } from "react";
import { actionForKey, isShortcut, readBindings } from "@/lib/stackacres-td/keyboard-controls";

/** Chromium's keyboard lock. Missing from the DOM types and from Firefox and Safari. */
type KeyboardLock = { lock?: (keys: string[]) => Promise<void>; unlock?: () => void };
const keyboardLock = () => (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;

/**
 * Full screen is offered to anyone with a mouse or trackpad whose browser allows it. Phones get the whole screen by
 * adding the farm to the home screen, and iPhone Safari has no full screen to ask for.
 */
const offered = () => !!document.fullscreenEnabled && window.matchMedia("(any-pointer: fine)").matches;
const isOn = () => !!document.fullscreenElement;
const never = () => false;

function subscribe(changed: () => void): () => void {
  document.addEventListener("fullscreenchange", changed);
  return () => document.removeEventListener("fullscreenchange", changed);
}

/** Must be called from a press or a key: browsers refuse it at any other time. */
export function toggleFullscreen(): void {
  if (document.fullscreenElement) {
    void document.exitFullscreen().catch(() => undefined);
  } else if (offered()) {
    // The whole page, not the map alone, so every menu and sheet is still drawn.
    void document.documentElement.requestFullscreen({ navigationUI: "hide" }).then(
      // Where the browser allows it, a tap of Escape goes on closing menus and holding it leaves full screen.
      () => keyboardLock()?.lock?.(["Escape"]).catch(() => undefined),
      () => undefined,
    );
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
      if (event.repeat || event.defaultPrevented || event.isComposing) return;
      if ((event.target as Element | null)?.closest?.('input, textarea, select, [contenteditable="true"], [role="textbox"]')) return;
      // At the stove F turns the pan, whether or not the stage still has the focus.
      if (event.code === "KeyF" && document.querySelector(".sa-kitchen-heat-stage")) return;
      const bindings = readBindings();
      if (isShortcut(event, bindings) || actionForKey(event.code, bindings) !== "fullscreen") return;
      event.preventDefault();
      toggleFullscreen();
    };
    const onChange = () => {
      if (!document.fullscreenElement) keyboardLock()?.unlock?.();
    };
    window.addEventListener("keydown", down);
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      window.removeEventListener("keydown", down);
      document.removeEventListener("fullscreenchange", onChange);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, []);
}
