/** What takes the farm's controls away while it is up: a dialog, the title, the opening film, or the rotate screen. */
const BLOCKING_UI = 'dialog[open], [role="dialog"], [aria-modal="true"], .sa-play-screen, .sa-opening, .sa-rotate';

export function coveringUi(): Element[] {
  return Array.from(document.querySelectorAll(BLOCKING_UI));
}

/** Anything a player types or picks in with the keyboard, where a key press is theirs and not the farm's. */
export const TYPED_IN = 'input, textarea, select, [contenteditable="true"], [role="textbox"]';

/**
 * The same for a controller. A focused tick box or radio is not typing: counted as that, one left every button dead,
 * with no screen up for the pad to close.
 */
export function padBlocked(): boolean {
  const focused = document.activeElement;
  return coveringUi().length > 0 || (!focused?.matches('input[type="checkbox"], input[type="radio"]') && !!focused?.closest(TYPED_IN));
}

export function inputBlocked(): boolean {
  return coveringUi().length > 0 || !!document.activeElement?.closest(TYPED_IN);
}

/** Calls `changed` whenever a screen may have come up or gone. Returns the call that stops watching. */
export function watchUi(changed: () => void): () => void {
  const observer = new MutationObserver(changed);
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["role", "aria-modal", "open"] });
  return () => observer.disconnect();
}

/**
 * Calls `onCovered` once something new comes up over the farm. A thumb that was already down stays captured by the
 * control under the new screen, and would keep walking the farmer behind it. Returns the call that stops watching.
 */
export function watchForCover(onCovered: () => void): () => void {
  const before = new Set(coveringUi());
  return watchUi(() => {
    if (coveringUi().some((element) => !before.has(element))) onCovered();
  });
}
