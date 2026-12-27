/**
 * One picture per stock, shared by everything that names one.
 *
 * It lived in stackacres-radial-menu.tsx until the seed ring was replaced by the
 * belt's seed wheel (stackacres-seed-wheel.tsx); the table outlived the menu it
 * was written for, so it moved out here rather than being copied.
 */

import type { StackAcresStock } from "@/lib/stackacres/catalogue";
import { FISH_SPECIES } from "@/lib/stackacres/fishing";
import type { PainterName } from "./stackacres-art";

/** Which painter stands for a stock, matching the sidebar's own buy rows so the
 *  same thing is never two pictures. The seed wheel and the belt's own seed
 *  pouch both read it, rather than keeping a second copy of the same table. */
export const STOCK_ICON: Readonly<Record<StackAcresStock, PainterName>> = {
  // All 16 crops.
  bell_pepper: "ico-bell_pepper",
  broccoli: "ico-broccoli",
  cabbage: "ico-cabbage",
  carrot: "ico-carrot",
  celery: "ico-celery",
  corn: "ico-corn",
  eggplant: "ico-eggplant",
  green_bean: "ico-green_bean",
  lettuce: "ico-lettuce",
  onion: "ico-onion",
  pepper: "ico-pepper",
  potato: "ico-potato",
  radish: "ico-radish",
  spinach: "ico-spinach",
  tomato: "ico-tomato",
  wheat: "ico-wheat",
  hen: "hen",
  pig: "sheep",
  cattle: "cow",
  hog: "hog",
  steer: "ox",
};

/** Every fish's own picture (art/stackacres-td/fishing/fish_art.py). */
const FISH_ASSET: Readonly<Partial<Record<PainterName, string>>> = Object.fromEntries(FISH_SPECIES.map((species) => [`ico-fish-${species}`, `fish-${species}`]));

/** LimeZu Farm assets used by the shared chrome icon component. Missing crops
 * deliberately stay on their existing painter rather than becoming guesses. */
export const LIMEZU_PRODUCE_ASSET: Readonly<Partial<Record<PainterName, string>>> = {
  "ico-carrot": "crop-carrot",
  "ico-corn": "crop-corn",
  "ico-onion": "crop-onion",
  "ico-lettuce": "crop-lettuce",
  "ico-radish": "crop-radish",
  "ico-tomato": "crop-tomato",
  "ico-pepper": "crop-pepper",
  "ico-wheat": "crop-wheat",
  "ico-cheese": "food-cheese",
  "ico-egg": "food-egg",
  "ico-flour": "food-grain",
  "ico-meat": "food-meat",
  "ico-cloth": "product-wool",
  "ico-fleece": "product-wool",
  "ico-milk": "tool-milk",
  ...FISH_ASSET,
};

export const LIMEZU_SEED_ASSET: Readonly<Partial<Record<PainterName, string>>> = {
  "ico-carrot": "seed-carrot",
  "ico-corn": "seed-corn",
  "ico-onion": "seed-onion",
  "ico-lettuce": "seed-lettuce",
  "ico-radish": "seed-radish",
  "ico-tomato": "seed-tomato",
  "ico-pepper": "seed-pepper",
  "ico-wheat": "seed-wheat",
};
