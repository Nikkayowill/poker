import type { HudKey } from "@/lib/stackacres-td/keyboard-controls";
import { topModal } from "./focus-moves";

const SELECTORS: Readonly<Record<HudKey, string>> = { kit: ".sa-kit-key, .sa-toolbelt.is-desktop .sa-belt-bag", map: ".htp-trigger", menu: ".sa-music-toggle" };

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

/** The sheet each key opens, and the cross that shuts it. The kit is no sheet, and shuts from its own key. */
const SHEETS: Readonly<Partial<Record<HudKey, { sheet: string; cross: string }>>> = {
  map: { sheet: ':has([aria-label="Close the map"])', cross: '[aria-label="Close the map"]' },
  menu: { sheet: ".sa-journal-modal", cross: ".modal-close" },
};

/**
 * Shuts the map or the farm menu if that is the sheet on top, so the key that opened it also closes it. Says
 * whether it did, and leaves every other sheet alone: a stray M in the shop, or a J with something open over the
 * farm menu, must not close what the player is looking at.
 */
export function closeHudSheet(which: HudKey): boolean {
  const mine = SHEETS[which];
  const top = topModal();
  if (!mine || !top?.matches(mine.sheet)) return false;
  const cross = top.querySelector<HTMLElement>(mine.cross);
  if (!cross) return false;
  cross.click();
  return true;
}
