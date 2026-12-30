"use client";

import { useEffect, useSyncExternalStore } from "react";

/** Which thumb walks him. The stick sits on that side and the keys on the other. */
export type Side = "left" | "right";

const STORAGE_KEY = "stackacres.stick-side.v1";
const CHANGED = "stackacres-stick-side-changed";

/** The stick's side as saved on this browser. Left unless the player has moved it. */
export function readStickSide(): Side {
  try {
    return localStorage.getItem(STORAGE_KEY) === "right" ? "right" : "left";
  } catch {
    return "left";
  }
}

export function saveStickSide(side: Side): void {
  try {
    if (side === "left") localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, side);
  } catch {
    // Not remembered. It still holds until the page is closed.
  }
  apply(side);
  window.dispatchEvent(new Event(CHANGED));
}

/** The stylesheet mirrors the thumb controls from this (67-stackacres-mobile-polish.css). */
function apply(side: Side): void {
  const root = document.documentElement;
  if (side === "right") root.dataset.saStick = "right";
  else delete root.dataset.saStick;
}

function subscribe(changed: () => void): () => void {
  window.addEventListener(CHANGED, changed);
  window.addEventListener("storage", changed);
  return () => {
    window.removeEventListener(CHANGED, changed);
    window.removeEventListener("storage", changed);
  };
}

const hasTouch = () => navigator.maxTouchPoints > 0;
const never = () => false;
const leftOnServer = (): Side => "left";

/** The saved side, and whether this device has a screen to touch at all. */
export function useStickSide(): { side: Side; offered: boolean } {
  return {
    side: useSyncExternalStore(subscribe, readStickSide, leftOnServer),
    offered: useSyncExternalStore(subscribe, hasTouch, never),
  };
}

/** Keeps the page in step with the saved side while the farm is up. Mount once. */
export function useStickSideOnPage(): void {
  useEffect(() => {
    const sync = () => apply(readStickSide());
    sync();
    const stop = subscribe(sync);
    return () => {
      stop();
      delete document.documentElement.dataset.saStick;
    };
  }, []);
}
