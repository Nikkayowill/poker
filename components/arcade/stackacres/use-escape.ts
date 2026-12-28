"use client";

import { useEffect, useRef } from "react";

/** Closes a farm card, sheet or dialogue on the Escape key, for as long as it is mounted and `enabled`. */
export function useEscape(onClose: () => void, enabled = true): void {
  // Callers pass a new function on most renders, and the farm renders every second while anything grows.
  // Reading it through a ref keeps one listener for the card's whole life.
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") latest.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}
