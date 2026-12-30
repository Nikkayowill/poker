"use client";

import { useEffect } from "react";
import { nearestThatWay } from "@/lib/stackacres-td/gamepad-controls";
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

export type Way = "up" | "down" | "left" | "right";

/** Moves the focus to the nearest stop that way inside `screen`. Says whether there was one to move to. */
export function moveFocus(screen: HTMLElement, way: Way): boolean {
  const stops = focusable(screen);
  const from = stops.indexOf(document.activeElement as HTMLElement);
  const next = stops[nearestThatWay(stops.map((stop) => stop.getBoundingClientRect()), from, way)];
  if (!next || next === stops[from]) return false;
  next.focus();
  next.scrollIntoView({ block: "nearest", inline: "nearest" });
  return true;
}

const ARROWS: Readonly<Record<string, Way>> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
/** The timed kitchen games. Their keys answer a press of Space, not a click, and the focus must stay on them. */
export const TIMED_GAME = ".sa-cook-round, .sa-kitchen-heat-stage";
/**
 * Things the browser itself moves with the arrow keys. A row of tabs is not here: where it handles an arrow it says
 * so by claiming the key, and the directions it leaves alone still walk out of the row.
 */
const OWNS_ARROWS = `input, select, textarea, [contenteditable="true"], [role="slider"], [role="textbox"], [role="menuitem"], [role="option"], ${TIMED_GAME}`;

/**
 * Keeps the keyboard inside whichever sheet is open, lets the arrow keys walk its buttons, and hands the keyboard
 * back afterwards. Without this Tab walked out of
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
      if (event.defaultPrevented) return;
      const sheet = topModal();
      if (!sheet) return;
      const way = ARROWS[event.key];
      if (way && !event.altKey && !event.ctrlKey && !event.metaKey && !(event.target instanceof Element && event.target.closest(OWNS_ARROWS))) {
        // With nothing farther that way, the arrow is left to scroll the sheet as it always has.
        if (moveFocus(sheet, way)) event.preventDefault();
        return;
      }
      if (event.key !== "Tab") return;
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
