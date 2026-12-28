import type { StackAcresStock } from "@/lib/stackacres/catalogue";
import { FISH_SPECIES, type FishSpecies } from "@/lib/stackacres/fishing";
import { DISH_IDS, type DishId } from "@/lib/stackacres/restaurant-menu";
import type { PainterName } from "./stackacres-art";

export const STOCK_ICON: Readonly<Record<StackAcresStock, PainterName>> = {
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
const FISH_ASSET = Object.fromEntries(FISH_SPECIES.map((species) => [`ico-fish-${species}`, `fish-${species}`])) as Record<`ico-fish-${FishSpecies}`, `fish-${FishSpecies}`>;

/** The cooking game's own pictures, shrunk (art/stackacres-td/dish_icons.py). */
const DISH_ASSET = Object.fromEntries(DISH_IDS.map((dish) => [`ico-dish-${dish}`, `dish-${dish}`])) as Record<`ico-dish-${DishId}`, `dish-${DishId}`>;

/** LimeZu Farm assets. Crops missing here keep their icon in stackacres-art.ts. */
export const LIMEZU_PRODUCE_ASSET = {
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
  ...DISH_ASSET,
} as const;

export type LimezuIconName = keyof typeof LIMEZU_PRODUCE_ASSET;

export const LIMEZU_SEED_ASSET = {
  "ico-carrot": "seed-carrot",
  "ico-corn": "seed-corn",
  "ico-onion": "seed-onion",
  "ico-lettuce": "seed-lettuce",
  "ico-radish": "seed-radish",
  "ico-tomato": "seed-tomato",
  "ico-pepper": "seed-pepper",
  "ico-wheat": "seed-wheat",
};
