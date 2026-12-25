/**
 * What is underfoot, for the sound of a step.
 *
 * Read off the ground picture itself, a square at a time, so a map that is
 * redrawn needs no list kept in step with it. Anything laid on top of the
 * picture (a hoed bed, a cobble path, the dock) is the scene's to say first.
 *
 * Pure and renderer-free, same split as ./swing.ts.
 */
export const STEP_SURFACES = ["grass", "dirt", "stone", "wood"] as const;
export type StepSurface = (typeof STEP_SURFACES)[number];

/** Less colour than this and the ground is paving, tile or road. */
const GREY_BELOW = 0.22;
/** The hues, in degrees, that are grass. Browns sit below them; the sea sits above and nobody walks on it. */
const GRASS_FROM = 62;
/** Indoors nothing is grass: greens and blues are shop tiles, and from here up it is a rug on the boards. */
const RUG_FROM = 240;

/** The surface a square's average colour (0-255) means. Brown is earth outdoors and floorboards indoors. */
export function surfaceOfColour(r: number, g: number, b: number, indoor: boolean): StepSurface {
  const max = Math.max(r, g, b);
  const spread = max - Math.min(r, g, b);
  if (max === 0 || spread / max < GREY_BELOW) return "stone";
  const hue = max === r ? (60 * (g - b)) / spread : max === g ? 120 + (60 * (b - r)) / spread : 240 + (60 * (r - g)) / spread;
  if (indoor) return hue >= GRASS_FROM && hue < RUG_FROM ? "stone" : "wood";
  return hue >= GRASS_FROM ? "grass" : "dirt";
}
