/** The Hunting Tag: the licence that caps how much big game the woods lose. */

import { QUARRY_CATALOGUE, QUARRY_SPECIES, harvestYield, type QuarrySpecies, type ShotQuality } from "./hunting";
import { machineItemSellPrice } from "./machine-items";

export const HUNTING_TAG_PRICE = 50;

export const HUNTING_TAGS_PER_WEEK = 3;

const GAME_DAYS_PER_WEEK = 7;

export function gameWeekOf(gameDay: number): number {
  const day = Number.isFinite(gameDay) ? Math.max(1, Math.trunc(gameDay)) : 1;
  return Math.floor((day - 1) / GAME_DAYS_PER_WEEK) + 1;
}

export function daysLeftInWeek(gameDay: number): number {
  const day = Number.isFinite(gameDay) ? Math.max(1, Math.trunc(gameDay)) : 1;
  return GAME_DAYS_PER_WEEK - ((day - 1) % GAME_DAYS_PER_WEEK);
}

export interface TagWeek {
  readonly week: number;
  readonly bought: number;
}

export const NO_TAGS_BOUGHT: TagWeek = { week: 0, bought: 0 };

export function tagsBoughtIn(stored: TagWeek, week: number): number {
  return stored.week === week ? Math.max(0, stored.bought) : 0;
}

export function tagsLeftIn(stored: TagWeek, week: number): number {
  return Math.max(0, HUNTING_TAGS_PER_WEEK - tagsBoughtIn(stored, week));
}

export function afterBuyingTag(stored: TagWeek, week: number): TagWeek | null {
  const bought = tagsBoughtIn(stored, week);
  if (bought >= HUNTING_TAGS_PER_WEEK) return null;
  return { week, bought: bought + 1 };
}

export function tagLimitMessage(gameDay: number): string {
  const days = daysLeftInWeek(gameDay);
  return `That's all the tags for this week. New ones go on sale in ${days} game ${days === 1 ? "day" : "days"}.`;
}

/** Gold for everything one animal gives, sold as it is. */
export function quarryGold(species: QuarrySpecies, quality: ShotQuality): number {
  const { item, quantity, pelts } = harvestYield(species, quality);
  return quantity * machineItemSellPrice(item) + pelts * machineItemSellPrice("pelt");
}

/** What a tag can bring in, said where it is sold: an ordinary deer is worth less than the tag. */
export function tagWorthLines(tagPrice: number): string[] {
  const heavy = QUARRY_SPECIES.filter((species) => QUARRY_CATALOGUE[species].heavy);
  const range = (quality: ShotQuality) => {
    const gold = heavy.map((species) => quarryGold(species, quality));
    return `${Math.min(...gold)} to ${Math.max(...gold)}`;
  };
  const deer = quarryGold("deer", "clean");
  return [
    `A deer sells for ${deer} Gold, or ${quarryGold("deer", "prime")} with the prime cut from a heart shot.${deer < tagPrice ? " Without it, the tag costs more than the deer." : ""}`,
    `Boar, elk and bear sell for ${range("clean")}, or ${range("prime")} with it.`,
  ];
}
