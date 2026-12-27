/**
 * A townsperson's fishing, beat by beat: cast, wait for a bite, and then either land a fish or lose it, rest
 * a moment and cast again. Pure timing and chance, with the random source a parameter; the scene's
 * angler-rig.ts draws it on the sprite. Nothing here touches the player's catches or Gold: it is only the
 * town going about its day.
 */

import { fishInWater, type FishSpecies } from "@/lib/stackacres/fishing";

/** The people who fish do it off the City's banks and pier. */
const TOWN_FISH = fishInWater("harbour");

export type AnglingPhase = "cast" | "wait" | "bite" | "reel" | "show" | "lose" | "rest";

/** The swing, the same four frames the farmer's cast uses. */
export const ANGLE_CAST_MS = 440;
/** How long a line sits quiet before something takes it. */
export const ANGLE_WAIT_MS: readonly [number, number] = [4000, 10_000];
/** The bite: the float is under and the rod twitches. A hooked fish is reeled in after it, a lost one is gone by its end. */
export const ANGLE_BITE_MS = 900;
export const ANGLE_REEL_MS = 440;
/** A landed fish held up. */
export const ANGLE_SHOW_MS = 1700;
/** A fish that got away: the line comes back empty. */
export const ANGLE_LOSE_MS = 700;
/** Standing a moment before the next cast. */
export const ANGLE_REST_MS: readonly [number, number] = [1200, 2800];
/** How often a bite is a fish on the hook. */
export const ANGLE_CATCH_CHANCE = 0.55;
/** How far out the float lands, in map px from them. */
export const ANGLE_REACH: readonly [number, number] = [34, 52];

export interface Angling {
  phase: AnglingPhase;
  /** When the phase began and when it ends, in scene ms. */
  since: number;
  until: number;
  /** Whether the bite is a fish on the hook (settled when the line goes quiet, read at the bite). */
  hooked: boolean;
  species: FishSpecies;
  /** How far out this cast's float lands. */
  reach: number;
}

function between(range: readonly [number, number], random: () => number): number {
  return range[0] + random() * (range[1] - range[0]);
}

/** A fresh cast beginning at `now`. */
export function startAngling(now: number, random: () => number): Angling {
  return {
    phase: "cast",
    since: now,
    until: now + ANGLE_CAST_MS,
    hooked: random() < ANGLE_CATCH_CHANCE,
    species: TOWN_FISH[Math.floor(random() * TOWN_FISH.length)],
    reach: between(ANGLE_REACH, random),
  };
}

function enter(a: Angling, phase: AnglingPhase, now: number, ms: number): Angling {
  return { ...a, phase, since: now, until: now + ms };
}

/** The same fishing, moved on to whichever phase `now` has reached (one step: a long stall just carries on from there). */
export function advanceAngling(a: Angling, now: number, random: () => number): Angling {
  if (now < a.until) return a;
  const at = a.until;
  switch (a.phase) {
    case "cast":
      return enter(a, "wait", at, between(ANGLE_WAIT_MS, random));
    case "wait":
      return enter(a, "bite", at, ANGLE_BITE_MS);
    case "bite":
      return a.hooked ? enter(a, "reel", at, ANGLE_REEL_MS) : enter(a, "lose", at, ANGLE_LOSE_MS);
    case "reel":
      return enter(a, "show", at, ANGLE_SHOW_MS);
    case "show":
    case "lose":
      return enter(a, "rest", at, between(ANGLE_REST_MS, random));
    case "rest":
      return startAngling(at, random);
  }
}
