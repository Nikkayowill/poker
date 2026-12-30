/** What takes the farm's controls away while it is up: a dialog, the title, the opening film, or the rotate screen. */
const BLOCKING_UI = 'dialog[open], [role="dialog"], [aria-modal="true"], .sa-play-screen, .sa-opening, .sa-rotate';

export function coveringUi(): Element[] {
  return Array.from(document.querySelectorAll(BLOCKING_UI));
}

export function inputBlocked(): boolean {
  return coveringUi().length > 0
    || !!document.activeElement?.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]');
}

/** Enter (including the number pad) and Space belong to the focused control before any farm shortcut. */
export function activatesControl(event: KeyboardEvent): boolean {
  return (event.key === "Enter" || event.key === " ")
    && event.target instanceof Element && !!event.target.closest('button, a, [role="button"]');
}

/**
 * Calls `onCovered` once something new comes up over the farm. A thumb that was already down stays captured by the
 * control under the new screen, and would keep walking the farmer behind it. Returns the call that stops watching.
 */
export function watchForCover(onCovered: () => void): () => void {
  const before = new Set(coveringUi());
  const observer = new MutationObserver(() => {
    if (coveringUi().some((element) => !before.has(element))) onCovered();
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["role", "aria-modal", "open"] });
  return () => observer.disconnect();
}
