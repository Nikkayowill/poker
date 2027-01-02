import "server-only";

import { createHmac } from "crypto";
import { castTier, rollBite, type Bite, type FishingDepth, type FishingWater } from "@/lib/stackacres/fishing";

/**
 * Which fish is on the line, worked out the same way twice.
 *
 * The browser has to know at the BITE, because the fight draws that fish and is as hard as that fish is.
 * But a landed fish is only paid out later, by `catch-fish`. Rolling at the bite and trusting the browser to
 * say what it was would let it name a marlin.
 *
 * So the fish is a function of the farmer's Fishing XP, the couple of minutes the bite fell in, and the cast
 * itself, under a server-only key. Landing a fish moves the XP and so moves on to the next one. Losing it does
 * not: throw the same cast again and the same fish is still down there.
 *
 * Seeing the fish is what costs the energy (`payForCast` in ./stackacres/fishing-and-food.ts), and the cast is
 * held to the water, depth, bait, power and minute it was paid for. Asking was once free, and a script could ask
 * until a rare fish came up and land only that.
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
  // The same chain as the site ticket: an empty or missing SESSION_SECRET must not leave bites keyed by a constant
  // anyone can read in the repository.
  const secret = process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "stackacres-local";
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
