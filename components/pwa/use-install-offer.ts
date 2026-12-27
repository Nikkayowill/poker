"use client";

import { useEffect, useState } from "react";
import { installPlatform, type InstallPlatform } from "@/lib/pwa/platform";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export interface InstallOffer {
  /** Null until the platform has actually been read, so nothing renders on a
   *  guess during the first paint. */
  platform: InstallPlatform | null;
  installed: boolean;
  canPrompt: boolean;
  /** Resolves to what the player chose, or null if there was nothing to
   *  prompt with. Chromium allows one replay per captured event. */
  promptInstall: () => Promise<"accepted" | "dismissed" | null>;
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches
    || (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function useInstallOffer(): InstallOffer {
  const [platform, setPlatform] = useState<InstallPlatform | null>(null);
  // Starts true so an already-installed session never flashes a banner it is
  // about to remove; the effect below corrects it a tick later.
  const [installed, setInstalled] = useState(true);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setInstalled(isStandalone());
      setPlatform(installPlatform(window.navigator.userAgent, window.navigator.maxTouchPoints));
    }, 0);

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const promptInstall = async () => {
    if (!deferred) return null;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    if (outcome === "accepted") setInstalled(true);
    return outcome;
  };

  return {
    platform,
    installed,
    canPrompt: deferred !== null,
    promptInstall,
  };
}
