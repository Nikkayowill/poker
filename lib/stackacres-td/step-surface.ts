/** What is underfoot, for the sound of a step. */
export const STEP_SURFACES = ["grass", "dirt", "stone", "wood"] as const;
export type StepSurface = (typeof STEP_SURFACES)[number];

const GREY_BELOW = 0.22;
const GRASS_FROM = 62;
const RUG_FROM = 240;

export function surfaceOfColour(r: number, g: number, b: number, indoor: boolean): StepSurface {
  const max = Math.max(r, g, b);
  const spread = max - Math.min(r, g, b);
  if (max === 0 || spread / max < GREY_BELOW) return "stone";
  const hue = max === r ? (60 * (g - b)) / spread : max === g ? 120 + (60 * (b - r)) / spread : 240 + (60 * (r - g)) / spread;
  if (indoor) return hue >= GRASS_FROM && hue < RUG_FROM ? "stone" : "wood";
  return hue >= GRASS_FROM ? "grass" : "dirt";
}
