"use client";

import { useEffect } from "react";

/** The farm, its title and the account sheet over it. The shop window and the legal pages keep the browser's zoom. */
const GAME = ".sa-shell:not(.sa-shop-shell), .sa-play-screen, .sa-account-overlay";

/**
 * Stops a pinch from zooming the whole page while the farm is up. The site asks for that in its viewport tag, which
 * Safari on iPhone and iPad has ignored since iOS 10. A zoomed page pushes the keys off the screen, and the map
 * takes every drag for itself, so there is no way to pan back. Safari alone sends these gesture events; elsewhere
 * `touch-action` in the stylesheet does the same job. Two fingers on the map still zoom the map.
 */
export function usePageZoomGuard(): void {
  useEffect(() => {
    const stop = (event: Event) => {
      if (event.target instanceof Element && event.target.closest(GAME)) event.preventDefault();
    };
    const options = { passive: false } as const;
    document.addEventListener("gesturestart", stop, options);
    document.addEventListener("gesturechange", stop, options);
    return () => {
      document.removeEventListener("gesturestart", stop);
      document.removeEventListener("gesturechange", stop);
    };
  }, []);
}
