"use client";

import { useSyncExternalStore } from "react";
import { DESKTOP_BREAKPOINT_PX } from "@/lib/scene/seat-art";

const QUERY = `(min-width: ${DESKTOP_BREAKPOINT_PX}px)`;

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

export function useDesktopViewport(): boolean {
  return useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
}
