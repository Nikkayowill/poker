import type { HudKey } from "@/lib/stackacres-td/keyboard-controls";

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
