"use client";

import { useEffect } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

/** The farm already handles document visibility and pagehide on the web. */
export function useBackgroundSaveFlush(enabled: boolean, flush: () => void): void {
  useEffect(() => {
    if (!enabled || !Capacitor.isNativePlatform()) return;
    let disposed = false;
    const subscription = App.addListener("appStateChange", ({ isActive }) => {
      if (!disposed && !isActive) flush();
    }).catch(() => null);
    return () => {
      disposed = true;
      void subscription.then((listener) => listener?.remove()).catch(() => undefined);
    };
  }, [enabled, flush]);
}
