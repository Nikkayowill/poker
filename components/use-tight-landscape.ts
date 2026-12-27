"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(max-height: 500px) and (orientation: landscape)";

function clientSnapshot(): boolean {
  return window.matchMedia(QUERY).matches;
}

function serverSnapshot(): boolean {
  return false;
}

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function useTightLandscape(): boolean {
  return useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
}
