/**
 * A townsperson's fishing, beat by beat: cast, wait for a bite, and then either land a fish or lose it, rest a
 * moment and cast again.
 */

import { fishInWater, type FishSpecies } from "@/lib/stackacres/fishing";

/** The people who fish do it off the City's banks and pier. */
const TOWN_FISH = fishInWater("harbour");

type AnglingPhase = "cast" | "wait" | "bite" | "reel" | "show" | "lose" | "rest";

const ANGLE_CAST_MS = 440;
const ANGLE_WAIT_MS: readonly [number, number] = [4000, 10_000];
const ANGLE_BITE_MS = 900;
const ANGLE_REEL_MS = 440;
const ANGLE_SHOW_MS = 1700;
const ANGLE_LOSE_MS = 700;
const ANGLE_REST_MS: readonly [number, number] = [1200, 2800];
const ANGLE_CATCH_CHANCE = 0.55;
const ANGLE_REACH: readonly [number, number] = [34, 52];

export interface Angling {
  phase: AnglingPhase;
  since: number;
  until: number;
  hooked: boolean;
  species: FishSpecies;
  reach: number;
}

function between(range: readonly [number, number], random: () => number): number {
  return range[0] + random() * (range[1] - range[0]);
}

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
