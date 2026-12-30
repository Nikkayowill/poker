/** The harvest supper: one evening a farm year when the whole town sits down together in the square. */

const YEAR_DAYS = 56;
/** The last day of autumn, which is also a market day. */
const SUPPER_DAY = 41;
export const SUPPER_FROM = 17;
export const SUPPER_TO = 21;

/** Farm days until the next supper. Zero on the day. */
export function supperIn(day: number): number {
  const index = ((Math.floor(day) % YEAR_DAYS) + YEAR_DAYS) % YEAR_DAYS;
  return (SUPPER_DAY - index + YEAR_DAYS) % YEAR_DAYS;
}

/** Whether the supper is on right now. Rain puts it off until next year. */
export function supperOn(day: number, hour: number, rainy: boolean): boolean {
  return !rainy && supperIn(day) === 0 && hour >= SUPPER_FROM && hour < SUPPER_TO;
}
