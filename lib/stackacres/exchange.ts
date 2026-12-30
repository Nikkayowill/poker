/** The UTC day boundary shared by land maintenance, the daily Gold grant and Ante Up. */

export function stackacresExchangeDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}


/**
 * How long until that day turns, as "about 5 real hours". Said instead of "tomorrow", which on the farm is only a night's
 * sleep away.
 */
export function untilNextExchangeDay(now: Date): string {
  const DAY_MS = 86_400_000;
  const hours = Math.ceil((DAY_MS - (now.getTime() % DAY_MS)) / 3_600_000);
  return `about ${hours} real ${hours === 1 ? "hour" : "hours"}`;
}
