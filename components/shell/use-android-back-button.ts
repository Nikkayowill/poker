"use client";

/**
 * Makes the Android hardware back button act like in-app back. Unhandled, Capacitor's WebView exits the app on the
 * first press.
 */

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";

export function useAndroidBackButton() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let cancelled = false;
    let remove: (() => void) | undefined;

    void import("@capacitor/app").then(async ({ App }) => {
      if (cancelled) return;
      const handle = await App.addListener("backButton", () => {
        if (pathname === "/") {
          void App.exitApp();
          return;
        }
        router.back();
      });
      if (cancelled) {
        void handle.remove();
        return;
      }
      remove = () => void handle.remove();
    });

    return () => {
      cancelled = true;
      remove?.();
    };
  }, [pathname, router]);
}
