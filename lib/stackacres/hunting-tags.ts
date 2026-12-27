/** The Hunting Tag: the licence that caps how much big game the woods lose. */

export const HUNTING_TAG_PRICE = 50;

export const HUNTING_TAGS_PER_WEEK = 3;

export const GAME_DAYS_PER_WEEK = 7;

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
