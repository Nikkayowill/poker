import "server-only";

import { createHmac } from "crypto";
import { castTier, rollBite, type Bite, type FishingDepth, type FishingWater } from "@/lib/stackacres/fishing";

/**
 * Which fish is on the line, worked out the same way twice.
 *
 * The browser has to know at the BITE, because the fight draws that fish and is as hard as that fish is.
 * But a landed fish is only paid out later, by `catch-fish`. Rolling at the bite and trusting the browser to
 * say what it was would let it name a marlin; rolling fresh each time would let a player drop every fish
 * until a legendary one came up, because losing a fish costs nothing.
 *
 * So nothing is rolled or stored. The fish is a function of the farmer's Fishing XP, the couple of minutes the
 * bite fell in, and the cast itself, under a server-only key. Landing a fish moves the XP and so moves on to
 * the next one. Losing it does not: throw the same cast again and the same fish is still down there.
 *
 * The cast is left out of the key on purpose. One roll is read against that cast's odds, so asking about every
 * kind of cast in turn only ever says what throwing far with bait already does: it never buys extra rolls.
 */

/** A bite holds for this long before the water moves on. */
export const BITE_WINDOW_MS = 2 * 60_000;

export interface CastReport {
  readonly water: FishingWater;
  readonly depth?: FishingDepth;
  readonly night: boolean;
  readonly bait: boolean;
  /** The power bar, 0 to 1. */
  readonly cast: number;
}

/** Numbers in 0..1 off a keyed hash of `seed`. */
function keyedRandom(seed: string): () => number {
  const secret = process.env.SESSION_SECRET ?? "stackacres-local";
  const digest = createHmac("sha256", secret).update(`stackacres-bite:${seed}`).digest();
  let at = 0;
  return () => {
    const value = digest.readUInt32BE((at % 8) * 4);
    at += 1;
    return value / 2 ** 32;
  };
}

export function biteFor(profileId: string, fishingXp: number, report: CastReport, hookedAt: number): Bite {
  const tier = castTier(report.cast);
  const window = Math.floor(hookedAt / BITE_WINDOW_MS);
  const random = keyedRandom([profileId, fishingXp, window].join(":"));
  return rollBite(random, { water: report.water, depth: report.depth, night: report.night, bait: report.bait, cast: tier });
}

/**
 * The bite time a landing may claim: this window or the one before it, which leaves at least two minutes to land a
 * fish. Any older and a script could save up bites and land only the best.
 */
export function settledHookedAt(claimed: number | undefined, now: number): number {
  return claimed !== undefined && claimed <= now
    && Math.floor(now / BITE_WINDOW_MS) - Math.floor(claimed / BITE_WINDOW_MS) <= 1 ? claimed : now;
}
