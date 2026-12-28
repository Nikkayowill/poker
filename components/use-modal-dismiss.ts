"use client";

import { useEffect, useLayoutEffect, useRef, type MouseEvent } from "react";

export function useModalDismiss(onClose: () => void, canDismiss = true) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const focused = useRef<HTMLButtonElement | null>(null);
  const latest = useRef({ onClose, canDismiss });
  useLayoutEffect(() => {
    latest.current = { onClose, canDismiss };
  });

  // Once per close button. Callers pass a new `onClose` every render, and focusing on each one took it from
  // whatever the player was typing in.
  useEffect(() => {
    if (focused.current === closeButtonRef.current) return;
    focused.current = closeButtonRef.current;
    closeButtonRef.current?.focus({ preventScroll: true });
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && latest.current.canDismiss) latest.current.onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const onBackdropMouseDown = (event: MouseEvent) => {
    if (event.currentTarget === event.target && canDismiss) onClose();
  };

  return { closeButtonRef, onBackdropMouseDown };
}
