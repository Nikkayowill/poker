"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(orientation: landscape)";

function clientSnapshot(): boolean {
  return window.matchMedia(QUERY).matches;
}

/** The server has no viewport; the table only mounts after hydration, so it reads the real value. */
function serverSnapshot(): boolean {
  return true;
}

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function useLandscape(): boolean {
  return useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
}
