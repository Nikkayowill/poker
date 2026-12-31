import { describe, expect, it } from "vitest";
import { STACKACRES_STOCK } from "./catalogue";
import { EMPIRE_BUILDINGS } from "./empire-buildings";
import { FRIENDSHIP_NPCS, KEEPSAKE_CATALOGUE } from "./friendship";
import { GROCERY_ITEM_KINDS } from "./grocery-layout";
import { HOUSE_ITEM_KINDS } from "./house-layout";
import { ALL_MACHINE_ITEM_IDS } from "./machine-items";
import { MACHINE_KINDS } from "./machines";
import { RESTAURANT_ITEM_KINDS } from "./restaurant-layout";
import { DISH_IDS } from "./restaurant-menu";

/**
 * Names that saved farms already hold. A reader drops a name it doesn't know, and the next write makes that
 * permanent, so renaming or removing one takes the thing away from whoever owns it. Add new names here when they
 * ship. To retire one, first migrate the saved rows that hold it, then take it off this list in the same change.
 */
const SAVED = {
  stock: [
    "lettuce", "spinach", "radish", "onion", "carrot", "potato", "cabbage", "broccoli", "pepper", "bell_pepper",
    "celery", "green_bean", "tomato", "corn", "eggplant", "wheat", "hen", "pig", "cattle", "hog", "steer",
  ],
  goods: [
    "eggs", "wool", "milk", "lettuce", "spinach", "radish", "onion", "carrot", "potato", "cabbage", "broccoli",
    "pepper", "bell_pepper", "celery", "green_bean", "tomato", "corn", "eggplant", "wheat", "bluegill", "perch",
    "trout", "bass", "carp", "walleye", "catfish", "pike", "eel", "koi", "sturgeon", "herring", "mackerel",
    "flounder", "striped_bass", "snapper", "pufferfish", "squid", "tuna", "marlin", "meat", "prime_venison", "pelt",
    "hunting_tag", "wood", "stone", "straw", "flour", "cheese", "cloth", "cake", "bread", "stew", "salad",
    "cattle_feed", "biscuits", "pot_pie", "coleslaw", "wool_blanket", "meat_pie", "venison_stew", "cured_pelt",
    "fish_fry", "fish_chowder", "catfish_stew",
  ],
  machines: [
    "mill", "dairy", "loom", "oven", "stew_pot", "counter", "feed_silo", "barn",
  ],
  furniture: [
    "bed", "bed-blue", "bed-green", "bunk-bed", "crib", "nightstand", "wardrobe", "wardrobe-wide", "cupboard",
    "vanity", "sideboard", "mirror", "sofa", "armchair", "wood-chair", "stool", "bench", "coffee-table",
    "table-big", "bookcase", "fireplace", "wood-stove", "stove", "fridge", "counter", "sink", "table",
    "table-check", "chair", "bathtub", "toilet", "bath-sink", "washer", "laundry", "plant-small", "plant-tall",
    "plant-bushy", "palm", "vase", "floor-lamp", "clock", "globe", "screen", "aquarium", "rod-rack", "dollhouse",
    "christmas-tree", "nutcracker", "rug-blue", "rug-red", "rug-purple", "rug-orange", "rug-round", "rug-pink",
    "rug-green", "mat-red", "bath-mat", "window", "window-red", "curtain-brown", "curtain-red", "painting-sunset",
    "painting-field", "painting-fish", "map", "utensils", "tools", "wreath", "stocking",
  ],
  restaurantPieces: [
    "host-stand", "table-wood", "table-check", "table-rose", "table-linen", "table-wine", "chair-oak", "chair-dark",
    "booth-tan", "booth-lilac", "stove", "prep-board", "pass-counter", "topiary", "cactus", "palm", "ivy", "lamp",
    "flowers", "box-red", "box-violet", "box-herbs", "topiary-trio", "bread-stand", "bread-rack", "pastry-case",
    "bottle-shelf", "fish-tank", "hearth", "piano", "painting", "botanical", "seascape", "chalk-menu",
    "wall-lights", "bunting", "lanterns", "rug-red", "rug-gold", "rug-green", "rug-beige",
  ],
  marketPieces: [
    "lane", "gondola", "produce", "fridge", "wallshelf", "pantry", "bulk", "bakery", "fern", "flowerbox", "topiary",
    "fig", "floorlamp", "clock", "bench", "barrel", "carts", "rug-large", "rug-small", "rug-gold",
  ],
  buildings: [
    "apple-tree", "lemon-tree", "peach-tree", "orange-tree", "banana-tree", "shade-tree", "cypress", "swing-tree",
    "potted-apple", "potted-orange", "round-bush", "topiary", "flower-box", "sunflower-pot", "flower-bucket",
    "hedge-bear", "hedge-elephant", "hay-bale", "hay-pile", "log-pile", "feed-sacks", "bucket", "crate", "milk-can",
    "clay-pot", "stone-well", "water-trough", "hay-trough", "wood-sign", "cow-sign", "chalk-sign", "cheese-rack",
    "garden-cart", "watering-can", "birdhouse", "garden-shed", "park-bench", "lamp-post", "camp-lantern",
    "campfire", "cooking-fire", "picnic-table", "picnic-blanket", "camp-chair", "tent", "signpost", "notice-board",
    "washing-line", "swing-set", "sandbox", "stone-basin", "fountain", "water-maiden", "angel-statue",
    "small-statue", "stone-column", "scarecrow", "woodshed", "stall", "tractor", "silo", "coop", "barn", "pen",
    "greenhouse", "fence", "doghouse",
  ],
  people: [
    "ivy", "ray", "pierre", "ada", "bruno", "dev", "elsie", "gemma", "jonah", "kiko", "rhea", "vince", "yusuf",
    "luis", "pablo", "quinn", "maya", "uma",
  ],
  keepsakes: [
    "pressed_seed_packet", "grafted_cutting", "hand_drawn_seed_chart", "hyperdense_bloom",
  ],
  dishes: [
    "salad", "coleslaw", "stew", "bread", "pot_pie", "meat_pie", "venison_stew", "fish_fry", "fish_chowder",
    "catfish_stew", "biscuits", "cake",
  ],
};

const KNOWN: Record<keyof typeof SAVED, readonly string[]> = {
  stock: STACKACRES_STOCK,
  goods: ALL_MACHINE_ITEM_IDS,
  machines: MACHINE_KINDS,
  furniture: HOUSE_ITEM_KINDS,
  restaurantPieces: RESTAURANT_ITEM_KINDS,
  marketPieces: GROCERY_ITEM_KINDS,
  buildings: Object.keys(EMPIRE_BUILDINGS),
  people: FRIENDSHIP_NPCS,
  keepsakes: Object.keys(KEEPSAKE_CATALOGUE),
  dishes: DISH_IDS,
};

describe("older farms", () => {
  it.each(Object.keys(SAVED) as (keyof typeof SAVED)[])("still know every one of their %s", (kind) => {
    expect(SAVED[kind].filter((name) => !KNOWN[kind].includes(name))).toEqual([]);
  });
});
