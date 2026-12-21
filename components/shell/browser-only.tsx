"use client";

import { Capacitor } from "@capacitor/core";
import { useSyncExternalStore, type ReactNode } from "react";

const subscribe = () => () => {};
export function browserPlatform() {
  try {
    return Capacitor.isNativePlatform() ? "native" : "web";
  } catch {
    return "unknown";
  }
}

// Keep browser-only controls unmounted until hydration identifies a browser.
export function BrowserOnly({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const mode = useSyncExternalStore(subscribe, browserPlatform, () => "pending");
  if (mode === "pending") return null;
  return mode === "web" ? children : fallback;
}
