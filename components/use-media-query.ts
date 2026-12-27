"use client";

import { useCallback, useSyncExternalStore } from "react";
import { DESKTOP_BREAKPOINT_PX } from "@/lib/scene/seat-art";

/** `onServer` is the answer while rendering without a viewport, before hydration. */
function useMediaQuery(query: string, onServer: boolean): boolean {
  const subscribe = useCallback((onChange: () => void) => {
    const list = window.matchMedia(query);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => onServer);
}

export const useDesktopViewport = () => useMediaQuery(`(min-width: ${DESKTOP_BREAKPOINT_PX}px)`, true);
export const useLandscape = () => useMediaQuery("(orientation: landscape)", true);
export const usePhoneViewport = () => useMediaQuery("(max-width: 600px)", false);
export const useTightLandscape = () => useMediaQuery("(max-height: 500px) and (orientation: landscape)", false);
