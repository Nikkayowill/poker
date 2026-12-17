/**
 * Which picture in the common atlas a crop is drawn with at each stage.
 *
 * The cabbage, carrot, corn, onion, pepper, potato, radish, tomato and wheat are drawn at every stage, and the
 * ones from the LimeZu Farm pack also have their own withered drawing. The rest grow
 * as the generic plant and ripen into their own drawing
 * (the shipped crops atlas), so a ripe crop always shows what it
 * is. ./crop-frames.test.ts checks every name here is really in the atlas.
 */

/** Drawn at every stage, under the name each has in the atlas. Wheat's is the sheaf. */
const DRAWN_CROPS: Readonly<Record<string, string>> = {
  cabbage: "cabbage", carrot: "carrot", corn: "corn", onion: "onion", pepper: "pepper",
  potato: "potato", radish: "radish", tomato: "tomato", wheat: "wheatsheaf",
};

/** The crops with their own withered drawing; potato has none, so it shares the generic one. */
const WITHERED_CROPS: ReadonlySet<string> = new Set(["cabbage", "carrot", "corn", "onion", "pepper", "radish", "tomato", "wheat"]);

/** Drawn only once ripe. */
const RIPE_DRAWN: ReadonlySet<string> = new Set([
  "eggplant", "bell_pepper", "green_bean", "lettuce", "broccoli", "spinach", "celery",
]);

export type CropStage = 0 | 1 | 2;

export function cropFrame(stock: string, stage: CropStage): string {
  const drawn = DRAWN_CROPS[stock];
  if (drawn) return `crop_${drawn}_${stage}`;
  if (stage === 2 && RIPE_DRAWN.has(stock)) return `crop_${stock}_2`;
  return `crop_generic_${stage}`;
}

/** What a crop the player let die is drawn as. */
export function witheredFrame(stock: string): string {
  return WITHERED_CROPS.has(stock) ? `crop_${DRAWN_CROPS[stock]}_withered` : "crop_withered";
}
