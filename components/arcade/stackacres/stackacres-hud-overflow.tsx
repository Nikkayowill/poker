"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";

/** The same farm tools and resource counts on touch and desktop. */
export function StackAcresHudOverflow({ children, onReturnHome }: { children: ReactNode; onReturnHome?: () => void }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const close = useCallback(() => setOpen(false), []);

  // Pointer-down rather than click, same reasoning as the nav menu: a click
  // listener fires after whatever was pressed outside has already acted.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return;
      close();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open, close]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        rootRef.current?.querySelector("button")?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, close]);

  // The popover is anchored under the button with plain CSS, not a projected
  // position -- a rotation can leave it pointing at nothing until the layout
  // settles, so closing is the honest fix, same call the nav menu makes.
  useEffect(() => {
    if (!open) return;
    window.addEventListener("orientationchange", close);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("orientationchange", close);
      window.removeEventListener("resize", close);
    };
  }, [open, close]);

  return (
    <div className="sa-hud-more" ref={rootRef}>
      <button
        type="button"
        className={clsx("sa-music-toggle", "sa-hud-more-btn", { "is-open": open })}
        aria-controls="sa-farm-menu"
        aria-expanded={open}
        aria-label="More"
        title="More — Objectives and farm tools"
        onClick={() => setOpen((value) => !value)}
      >
        <StackAcresPixelIcon name="more" />
      </button>
      {/* Keep the sound preference mounted so mute is restored on farm entry. */}
      <div
        id="sa-farm-menu"
        hidden={!open}
        className={open ? "sa-hud-more-popover" : undefined}
        role="group"
        aria-label="Farm menu"
        onClick={(event) => {
          const button = (event.target as Element).closest("button");
          if (button && !button.hasAttribute("aria-pressed")) close();
        }}
      >
        {children}
        {onReturnHome && (
          <button
            type="button"
            className="sa-hud-more-home"
            onClick={onReturnHome}
          >
            <StackAcresPixelIcon name="back" />
            <span>Return to home screen</span>
          </button>
        )}
      </div>
    </div>
  );
}
