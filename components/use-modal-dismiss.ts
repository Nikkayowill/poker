"use client";

import { useEffect, useRef, type MouseEvent } from "react";

export function useModalDismiss(onClose: () => void, canDismiss = true) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    closeButtonRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && canDismiss) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, canDismiss]);

  const onBackdropMouseDown = (event: MouseEvent) => {
    if (event.currentTarget === event.target && canDismiss) onClose();
  };

  return { closeButtonRef, onBackdropMouseDown };
}
