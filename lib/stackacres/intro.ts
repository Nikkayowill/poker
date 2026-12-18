/**
 * The slot for a short intro a new farm sees once, before the farm comes up: two or three still panels
 * with a line each and a Skip button (components/arcade/stackacres/stackacres-intro.tsx).
 *
 * Empty for now, so nobody is owed it. Add panels here and it plays; nothing else needs to change.
 */

export interface IntroPanel {
  /** A picture under public/, drawn full screen behind the words. */
  readonly image: string;
  readonly text: string;
}

export const INTRO_PANELS: readonly IntroPanel[] = [];

/** Whether this visit plays the intro: a new farm, or anyone with `?intro=1`, and only when there are panels. */
export function introOwed(input: { newFarm: boolean; replay: boolean; off: boolean; panels?: readonly IntroPanel[] }): boolean {
  const panels = input.panels ?? INTRO_PANELS;
  return panels.length > 0 && (input.replay || (input.newFarm && !input.off));
}
