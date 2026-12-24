"use client";

import { useEffect, useRef } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import type { PluginListenerHandle } from "@capacitor/core";

/** Flushes queued farm intents when the native app backgrounds or the web tab hides. */
export function useBackgroundSaveFlush(enabled: boolean, flush: () => void): void {
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let nativeListener: PluginListenerHandle | null = null;
    const flushNow = () => {
      try {
        flushRef.current();
      } catch {
        // A lifecycle callback must not crash the native shell or browser tab.
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") flushNow();
    };

    let native = false;
    try {
      native = Capacitor.isNativePlatform();
    } catch {
      native = false;
    }

    if (native) {
      try {
        void App.addListener("appStateChange", ({ isActive }) => {
          if (!isActive) flushNow();
        }).then((listener) => {
          if (disposed) {
            try {
              if (Capacitor.isNativePlatform()) void listener.remove().catch(() => undefined);
            } catch {
              // The bridge may already be gone as the app closes.
            }
          }
          else nativeListener = listener;
        }).catch(() => undefined);
      } catch {
        // Keep gameplay available if an older native shell lacks this plugin.
      }
    } else {
      document.addEventListener("visibilitychange", onVisibilityChange);
    }

    return () => {
      disposed = true;
      if (nativeListener) {
        try {
          if (Capacitor.isNativePlatform()) void nativeListener.remove().catch(() => undefined);
        } catch {
          // The bridge may already be gone as the route exits.
        }
      }
      if (!native) document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [enabled]);
}
