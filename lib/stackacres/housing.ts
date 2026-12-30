/** Stable resident ids from the City's home and door tags. */
export const CITY_HOMES = [
  "manager", "gus", "mabel", "priya", "hank", "tomas", "lena",
  "iris", "felix", "sam", "olive", "rhea", "vince", "winnie", "tilly", "hugo", "ned",
] as const;
export type CityHome = (typeof CITY_HOMES)[number];
export const HOME_PRICE = 20_000;
/** The most homes one player can buy, across all of their farms. */
export const HOME_LIMIT = CITY_HOMES.length;

export function isCityHome(id: unknown): id is CityHome {
  return typeof id === "string" && (CITY_HOMES as readonly string[]).includes(id);
}

export const HOME_BLOCKS = {
  locked: "Repair the shelter at the chapel to stage 1 to unlock affordable housing.",
  owned: "You already own this home.",
  funds: "You need more Gold to buy this home.",
  limit: `You own ${HOME_LIMIT} homes across your farms, the most one player can have.`,
};

export const RENT_HOUR_MS = 3_600_000;
export const HOURLY_RENT = 25;
export const RENT_HOLDS_HOURS = 24;

/** Real days of rent that buy a home back, for an owner who opens the game at least once in each. */
export const HOME_PAYBACK_DAYS = Math.ceil(HOME_PRICE / (HOURLY_RENT * RENT_HOLDS_HOURS));
