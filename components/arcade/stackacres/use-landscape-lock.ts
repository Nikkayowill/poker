"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { ScreenOrientation } from "@capacitor/screen-orientation";

export function useLandscapeLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    let mounted = true;
    try {
      if (!Capacitor.isNativePlatform()) return;
      void ScreenOrientation.lock({ orientation: "landscape" }).then(() => {
        if (!mounted) {
          try {
            if (Capacitor.isNativePlatform()) void ScreenOrientation.unlock().catch(() => undefined);
          } catch {
            // Ignore a bridge that is already shutting down during route exit.
          }
        }
      }).catch(() => {
        // Some devices, especially resizable tablets, reject orientation locks.
        // The existing StackAcres rotate prompt remains the web/unsupported fallback.
      });
    } catch {
      // Native bridge calls must never break the web route or farm startup.
    }

    return () => {
      mounted = false;
      try {
        if (!Capacitor.isNativePlatform()) return;
        void ScreenOrientation.unlock().catch(() => undefined);
      } catch {
        // Ignore a bridge that is already shutting down during route exit.
      }
    };
  }, [enabled]);
}
