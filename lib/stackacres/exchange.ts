/** The UTC day boundary shared by land maintenance, the daily Gold grant and Ante Up. */

export function stackacresExchangeDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

