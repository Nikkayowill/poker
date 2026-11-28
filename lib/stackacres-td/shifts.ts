/**
 * Who is on the grocery floor at a given hour.
 *
 * The crew follows the store's own customer curve (`rushShape`, also used by work-store.ts): a light crew
 * while it is quiet, more brought in a little ahead of the lunch and dinner rushes, and a closing hand.
 * People are taken in the order they were hired. Only what the room shows; the money is the server's.
 */

import type { Job } from "./work-board";

export interface Rostered {
  name: string;
  job: Job;
}

/** Hours of the day (0 to 24) the shop opens and closes by. */
export interface Hours {
  opens: number;
  closes: number;
}

/** The two rushes in the day, lunch and dinner, as hours of the day. */
const PEAKS = [12.5, 18] as const;

/** 0 off-peak to 1 at the height of the lunch and dinner rushes. */
export function rushShape(hour: number): number {
  return Math.max(...PEAKS.map((peak) => Math.exp(-(((hour - peak) / 1.2) ** 2))));
}

/** Staff arrive this long (hours) before the doors open, to set up. */
export const SETUP_HOURS = 0.5;
/** A closing hand stays this long (hours) after the doors shut. */
export const CLOSING_HOURS = 1;
/** Staff are brought in this long (hours) ahead of the shoppers. */
const LEAD_HOURS = 0.5;
/** The fewest cashiers on while the shop is open. */
const MIN_CASHIERS = 2;

/** How many of a job's crew of `crew` are wanted while open, with `busy` 0 to 1. */
function wanted(job: Job, crew: number, busy: number): number {
  if (crew === 0) return 0;
  const least = job === "cashier" ? Math.min(MIN_CASHIERS, crew) : 1;
  return least + Math.round((crew - least) * busy);
}

/** The names of the crew on the floor at `hour` (0 to 24). With nobody hired the set is empty. */
export function onDuty(crew: readonly Rostered[], hour: number, { opens, closes }: Hours = { opens: 7, closes: 21 }): Set<string> {
  const h = ((hour % 24) + 24) % 24;
  const out = new Set<string>();
  const team = (job: Job) => crew.filter((member) => member.job === job);
  const take = (job: Job, count: number) => {
    for (const member of team(job).slice(0, count)) out.add(member.name);
  };
  if (h >= opens && h < closes) {
    const busy = Math.max(rushShape(h), rushShape(h + LEAD_HOURS));
    for (const job of ["cashier", "produce", "stocker"] as const) take(job, wanted(job, team(job).length, busy));
  } else if (h >= opens - SETUP_HOURS && h < opens) {
    // Getting ready: one stocker filling shelves and one cashier opening a till.
    take("stocker", 1);
    take("cashier", 1);
  } else if (h >= closes && h < closes + CLOSING_HOURS) {
    // Clearing up after the last shopper.
    take("stocker", 1);
  }
  return out;
}
