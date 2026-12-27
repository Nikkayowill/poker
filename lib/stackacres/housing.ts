/** Stable resident ids from the City's home and door tags. */
export const CITY_HOMES = ["manager", "gus", "mabel", "priya", "hank", "tomas", "lena"] as const;
export type CityHome = (typeof CITY_HOMES)[number];
export const HOME_PRICE = 20_000;

export function isCityHome(id: unknown): id is CityHome {
  return typeof id === "string" && (CITY_HOMES as readonly string[]).includes(id);
}

export const HOME_BLOCKS = {
  locked: "Repair the shelter at the chapel to stage 1 to unlock affordable housing.",
  owned: "You already own this home.",
  funds: "You need more Gold to buy this home.",
};

/** Real elapsed hours only. Sleeping on the farm cannot accelerate rent. */
export const RENT_HOUR_MS = 3_600_000;
export const HOURLY_RENT = 25;
/** A house holds this many unpaid hours, the same day's limit as the grocery till. */
export const RENT_HOLDS_HOURS = 24;
