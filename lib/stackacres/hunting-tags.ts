/**
 * The Hunting Tag: the licence that caps how much big game the woods lose.
 *
 * Bought for Gold at the Supply Store, spent when a deer or boar is taken
 * cleanly, and capped per IN-GAME week (7 game days) so nobody can empty the
 * woods. Rabbits are small game and need no tag. A spooked or aborted shot
 * keeps the tag.
 *
 * WHERE GOLD ENTERS AND LEAVES. Gold leaves the wallet when a tag is bought,
 * once, and never comes back as Gold. What a tag buys is a clean harvest worth
 * more than the tag on average (see ./hunting.ts's yields and the prices in
 * ./machine-items.ts), so hunting pays a modest profit and the weekly cap is
 * what holds it to modest. Nothing here moves Gold on its own.
 *
 * Pure: the game week comes from the game day the server already reads.
 */

/** Gold one tag costs at the Supply Store. */
export const HUNTING_TAG_PRICE = 50;

/** Tags a farmer may buy in one game week. */
export const HUNTING_TAGS_PER_WEEK = 3;

export const GAME_DAYS_PER_WEEK = 7;

/** The game week a game day falls in. Day 1 starts week 1. */
export function gameWeekOf(gameDay: number): number {
  const day = Number.isFinite(gameDay) ? Math.max(1, Math.trunc(gameDay)) : 1;
  return Math.floor((day - 1) / GAME_DAYS_PER_WEEK) + 1;
}

/** Game days until the week turns over, counting today. */
export function daysLeftInWeek(gameDay: number): number {
  const day = Number.isFinite(gameDay) ? Math.max(1, Math.trunc(gameDay)) : 1;
  return GAME_DAYS_PER_WEEK - ((day - 1) % GAME_DAYS_PER_WEEK);
}

/** What is stored: which week the count belongs to, and how many were bought in it. */
export interface TagWeek {
  readonly week: number;
  readonly bought: number;
}

export const NO_TAGS_BOUGHT: TagWeek = { week: 0, bought: 0 };

/** Tags bought so far in `week`. A count from an earlier week is a fresh start. */
export function tagsBoughtIn(stored: TagWeek, week: number): number {
  return stored.week === week ? Math.max(0, stored.bought) : 0;
}

export function tagsLeftIn(stored: TagWeek, week: number): number {
  return Math.max(0, HUNTING_TAGS_PER_WEEK - tagsBoughtIn(stored, week));
}

/** The count after one more tag is bought in `week`, or null when the week's tags are gone. */
export function afterBuyingTag(stored: TagWeek, week: number): TagWeek | null {
  const bought = tagsBoughtIn(stored, week);
  if (bought >= HUNTING_TAGS_PER_WEEK) return null;
  return { week, bought: bought + 1 };
}

export function tagLimitMessage(gameDay: number): string {
  const days = daysLeftInWeek(gameDay);
  return `That's all the tags for this week. New ones go on sale in ${days} game ${days === 1 ? "day" : "days"}.`;
}
