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

export function useBrowserPlatform() {
  return useSyncExternalStore(subscribe, browserPlatform, () => "pending" as const);
}

// Keep browser-only controls unmounted until hydration identifies a browser.
export function BrowserOnly({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const mode = useBrowserPlatform();
  if (mode === "pending") return null;
  return mode === "web" ? children : fallback;
}

// True until a browser is confirmed, so store entries never flash in the native app.
export function useHidePurchases() {
  return useSyncExternalStore(subscribe, browserPlatform, () => "pending") !== "web";
}
