/**
 * Every Gold figure the economy model reads, taken from the game's own modules. A what-if override changes this
 * copy only; the game's rules are never written to.
 */
import { CROP_FULL_PAY_GOLD, CROP_PAY_AFTER_PERCENT } from "@/lib/stackacres/crop-pay";
import { STACKACRES_CATALOGUE, STACKACRES_CROPS, STACKACRES_FEED } from "@/lib/stackacres/catalogue";
import { EMPIRE_BUILDINGS } from "@/lib/stackacres/empire-buildings";
import { STACKACRES_TOOL_TIER_DEFS } from "@/lib/stackacres/equipment";
import { GREENHOUSE_BUILD_GOLD } from "@/lib/stackacres/greenhouse";
import { STACKACRES_EQUIPMENT_DEFS } from "@/lib/stackacres/hoes";
import { HOME_PRICE, HOURLY_RENT } from "@/lib/stackacres/housing";
import { HUNTING_TAG_PRICE } from "@/lib/stackacres/hunting-tags";
import { HOMESTEAD_CAT_GOLD } from "@/lib/stackacres/pets";
import { LOUNGE_PRICE } from "@/lib/stackacres/lounge";
import { MACHINE_CATALOGUE } from "@/lib/stackacres/machines";
import { ALL_MACHINE_ITEM_IDS, machineItemSellPrice } from "@/lib/stackacres/machine-items";
import { stackacresStockPrice } from "@/lib/stackacres/market";
import { MARKET_PRICE } from "@/lib/stackacres/market-deal";
import { REVIVAL_STAGES } from "@/lib/stackacres/revival";
import { SPRINKLER_CAP } from "@/lib/stackacres/sprinklers";
import { priceFor } from "@/lib/stackacres/restaurant";
import { stackacresCapacityPrice } from "@/lib/stackacres/catalogue";

export type Prices = Record<string, number>;

export function authoritativePrices(): Prices {
  const prices: Prices = {};
  for (const item of ALL_MACHINE_ITEM_IDS) prices[`sell.${item}`] = machineItemSellPrice(item);
  for (const [stock, def] of Object.entries(STACKACRES_CATALOGUE)) prices[`seed.${stock}`] = def.seedCost;
  for (const stock of ["hen", "pig", "cattle", "hog", "steer"] as const) {
    prices[`capacity.${stock}`] = stackacresCapacityPrice(stock);
  }
  for (const stock of ["hen", "pig", "cattle"] as const) prices[`own.${stock}`] = stackacresStockPrice(stock);
  for (const [id, def] of Object.entries(STACKACRES_FEED)) prices[`feed.${id}`] = def.cost;
  for (const [kind, def] of Object.entries(MACHINE_CATALOGUE)) prices[`machine.${kind}`] = def.placeCost;
  for (const [kind, def] of Object.entries(EMPIRE_BUILDINGS)) prices[`building.${kind}`] = def.gold;
  for (const [tier, def] of Object.entries(STACKACRES_TOOL_TIER_DEFS)) if (def.price !== null) prices[`tool.${tier}`] = def.price;
  for (const [kind, def] of Object.entries(STACKACRES_EQUIPMENT_DEFS)) prices[`equipment.${kind}`] = def.gold;
  prices["price.greenhouse"] = GREENHOUSE_BUILD_GOLD;
  prices["price.market"] = MARKET_PRICE;
  prices["price.restaurant"] = priceFor("restaurant");
  prices["price.bakery"] = priceFor("bakery");
  prices["price.lounge"] = LOUNGE_PRICE;
  prices["price.home"] = HOME_PRICE;
  for (const [id, stages] of Object.entries(REVIVAL_STAGES)) stages.forEach(({ cost }, i) => { prices[`repair.${id}.${i + 1}`] = cost.gold; });
  prices["rent.hourly"] = HOURLY_RENT;
  prices["price.huntingTag"] = HUNTING_TAG_PRICE;
  prices["price.cat"] = HOMESTEAD_CAT_GOLD;
  // A rule rather than a price, here so a what-if can change it the same way.
  prices["rule.sprinklerCap"] = SPRINKLER_CAP;
  // Crop Gold a real day the town pays in full, and the share of the price after that. 0 turns the limit off.
  prices["rule.cropFullGold"] = CROP_FULL_PAY_GOLD;
  prices["rule.cropShareAfter"] = CROP_PAY_AFTER_PERCENT / 100;
  return prices;
}

/** `name=value` pairs from the command line. An unknown name is an error, so a typo never passes silently. */
export function withOverrides(base: Prices, overrides: Readonly<Record<string, number>>): Prices {
  const next = { ...base };
  for (const [key, value] of Object.entries(overrides)) {
    if (!(key in base)) throw new Error(`Unknown price "${key}". Run with --list-prices to see the names.`);
    if (!Number.isFinite(value) || value < 0) throw new Error(`The price for "${key}" must be zero or more.`);
    next[key] = value;
  }
  return next;
}

export const cropIds = STACKACRES_CROPS;
