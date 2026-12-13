/**
 * The pouch of radish seed Ray hands a new player, once, so the first loop needs no shop.
 * Radish is the one 1-day crop, so the first loop closes on the first night's sleep. With it come
 * a few carrots from his own cellar: his walk-through (./tutorial.ts) ends the first loop with a
 * sale in town, and the radishes are still growing.
 * Wheat arrives as the reward for Ray's first quest; later crop seeds open
 * through buildings and the seed seller (./seed-seller.ts).
 */

import type { StackAcresCrop } from "./catalogue";

export const STARTER_SEED_CROP: StackAcresCrop = "radish";
export const STARTER_SEED_COUNT = 3;
export const STARTER_CARROT_COUNT = 3;

/** The secret-ledger key the grant is claimed under. One claim per farm, for good. */
export const STARTER_SEEDS_LEDGER_KEY = "starter_seeds_claimed";
