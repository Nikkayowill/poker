"use client";

import { useEffect } from "react";
import { watchUi } from "../stackacres-td/input-blocked";

const MODAL = '[aria-modal="true"]';
const FOCUSABLE = 'button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

/** The sheet on top: the last one in the page that is drawn. */
export function topModal(): HTMLElement | null {
  const open = Array.from(document.querySelectorAll<HTMLElement>(MODAL)).filter((sheet) => sheet.getClientRects().length > 0);
  return open[open.length - 1] ?? null;
}

/** What Tab would stop on inside `within`, in order. */
export function focusable(within: HTMLElement): HTMLElement[] {
  return Array.from(within.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (each) => !each.hasAttribute("disabled") && !each.closest("[inert]") && each.getClientRects().length > 0,
  );
}

/**
 * Keeps the keyboard inside whichever sheet is open, and hands it back afterwards. Without this Tab walked out of
 * an open menu into the keys behind it, and closing a menu left the keyboard nowhere. One watcher for every sheet
 * on the farm, so a new sheet needs nothing of its own. Mount once.
 */
export function useDialogFocus(): void {
  useEffect(() => {
    let byKeyboard = false;
    /** What had the keyboard before any sheet came up, if a key opened it. */
    let opener: HTMLElement | null = null;
    let lastOutside: HTMLElement | null = null;
    let wasOpen = topModal() !== null;

    const onKeyDown = (event: KeyboardEvent) => {
      byKeyboard = true;
      if (event.key !== "Tab" || event.defaultPrevented) return;
      const sheet = topModal();
      if (!sheet) return;
      const stops = focusable(sheet);
      if (stops.length === 0) return;
      const first = stops[0]!;
      const last = stops[stops.length - 1]!;
      const at = document.activeElement;
      const outside = !(at instanceof Node) || !sheet.contains(at);
      if (outside || (event.shiftKey ? at === first : at === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    const onPointerDown = () => {
      byKeyboard = false;
    };
    const onFocusIn = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement && !event.target.closest(MODAL)) lastOutside = event.target;
    };
    const onUiChange = () => {
      const open = topModal() !== null;
      if (open === wasOpen) return;
      wasOpen = open;
      if (open) {
        // A mouse press leaves its button focused too, and handing that back would have Space press it again.
        opener = byKeyboard ? lastOutside : null;
        return;
      }
      const back = opener;
      opener = null;
      const lost = !document.activeElement || document.activeElement === document.body;
      if (back?.isConnected && lost) back.focus({ preventScroll: true });
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("focusin", onFocusIn);
    const unwatch = watchUi(onUiChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("focusin", onFocusIn);
      unwatch();
    };
  }, []);
}
