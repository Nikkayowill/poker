/** Who is on the grocery floor at a given hour. */

import { WAKE_HOUR } from "@/lib/stackacres/clock";
import type { Job } from "./work-board";

export const MARKET_HOURS = { opens: WAKE_HOUR, closes: 22 };

export function marketOpen(hour: number): boolean {
  return hour >= MARKET_HOURS.opens && hour < MARKET_HOURS.closes;
}

interface Rostered {
  name: string;
  job: Job;
}

interface Hours {
  opens: number;
  closes: number;
}

const PEAKS = [12.5, 18] as const;

export function rushShape(hour: number): number {
  return Math.max(...PEAKS.map((peak) => Math.exp(-(((hour - peak) / 1.2) ** 2))));
}

const SETUP_HOURS = 0.5;
const CLOSING_HOURS = 1;
const LEAD_HOURS = 0.5;
const MIN_CASHIERS = 2;

function wanted(job: Job, crew: number, busy: number): number {
  if (crew === 0) return 0;
  const least = job === "cashier" ? Math.min(MIN_CASHIERS, crew) : 1;
  return least + Math.round((crew - least) * busy);
}

export function onDuty(crew: readonly Rostered[], hour: number, { opens, closes }: Hours = MARKET_HOURS): Set<string> {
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
    take("stocker", 1);
    take("cashier", 1);
  } else if (h >= closes && h < closes + CLOSING_HOURS) {
    take("stocker", 1);
  }
  return out;
}
