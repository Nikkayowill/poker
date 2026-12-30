import type { HudKey } from "@/lib/stackacres-td/keyboard-controls";
import { topModal } from "./focus-moves";

const SELECTORS: Readonly<Record<HudKey, string>> = { kit: ".sa-kit-key", map: ".htp-trigger", menu: ".sa-music-toggle" };

/**
 * Presses one of the keys round the map for a keyboard or a controller. It goes through the key itself, so whatever
 * the key guards (a cast in the air hides the kit) is guarded here too. Says whether there was a key to press.
 */
export function pressHudKey(which: HudKey): boolean {
  const key = document.querySelector<HTMLElement>(SELECTORS[which]);
  if (!key || key.matches(":disabled, .is-away") || key.getClientRects().length === 0) return false;
  key.click();
  return true;
}

/** The cross that shuts what `which` opened, while it is the sheet on top. The kit shuts from its own key. */
const CLOSERS: Readonly<Partial<Record<HudKey, string>>> = {
  map: '[aria-modal="true"] [aria-label="Close the map"]',
  menu: '.sa-music-toggle[aria-expanded="true"]',
};

/**
 * Shuts the map or the farm menu if that is what is open, so the key that opened it also closes it. Says whether
 * it did, and leaves every other sheet alone: a stray M in the shop must not close the shop.
 */
export function closeHudSheet(which: HudKey): boolean {
  const mark = CLOSERS[which];
  const sheet = topModal();
  if (!mark || !sheet || !document.querySelector(mark)) return false;
  const cross = which === "map" ? sheet.querySelector<HTMLElement>('[aria-label="Close the map"]') : sheet.querySelector<HTMLElement>(".modal-close, .sa-sheet-close, .sa-store-close");
  if (!cross) return false;
  cross.click();
  return true;
}
