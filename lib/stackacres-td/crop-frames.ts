/** Which picture in the common atlas a crop is drawn with at each stage. */

const DRAWN_CROPS: Readonly<Record<string, string>> = {
  cabbage: "cabbage", carrot: "carrot", corn: "corn", onion: "onion", pepper: "pepper",
  potato: "potato", radish: "radish", tomato: "tomato", wheat: "wheatsheaf",
};

const WITHERED_CROPS: ReadonlySet<string> = new Set(["cabbage", "carrot", "corn", "onion", "pepper", "radish", "tomato", "wheat"]);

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

export function witheredFrame(stock: string): string {
  return WITHERED_CROPS.has(stock) ? `crop_${DRAWN_CROPS[stock]}_withered` : "crop_withered";
}
