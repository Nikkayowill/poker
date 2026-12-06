import type { SimState } from "./types";

/**
 * Medals are small goals that live on the player's own device: a round reached, a way of killing, a thing found.
 * Each one is a plain check on the run so far, so the same list works live (a toast when it is earned) and at
 * the end of the run (the card lists them). They carry no reward; they are for the player.
 */
export interface Medal {
  id: string;
  name: string;
  /** What it takes, in a line. */
  blurb: string;
  earned: (state: SimState) => boolean;
}

export const MEDALS: readonly Medal[] = [
  { id: "round5", name: "Getting Started", blurb: "Reach round 5", earned: (s) => s.wave.number >= 5 },
  { id: "round10", name: "Dug In", blurb: "Reach round 10", earned: (s) => s.wave.number >= 10 },
  { id: "round15", name: "Hard to Kill", blurb: "Reach round 15", earned: (s) => s.wave.number >= 15 },
  { id: "round20", name: "Legend of the Valley", blurb: "Reach round 20", earned: (s) => s.wave.number >= 20 },
  { id: "knife", name: "Close Quarters", blurb: "10 knife kills in one run", earned: (s) => s.stats.meleeKills >= 10 },
  { id: "sharp", name: "Sharpshooter", blurb: "40 precision kills in one run", earned: (s) => s.stats.precisionKills >= 40 },
  { id: "blast", name: "Fireworks", blurb: "10 kills by explosion in one run", earned: (s) => s.stats.blastKills >= 10 },
  { id: "spit", name: "Acid Test", blurb: "Put down 8 spitters in one run", earned: (s) => s.stats.spitterKills >= 8 },
  { id: "flawless", name: "Untouchable", blurb: "Finish 3 rounds in a row without a scratch", earned: (s) => s.stats.bestFlawless >= 3 },
  { id: "chopped", name: "Chopped", blurb: "Upgrade a gun at the Chop Shop", earned: (s) => s.stats.packed },
  { id: "perks", name: "Fully Loaded", blurb: "Own every perk at once", earned: (s) => s.players.some((player) => player.perks.length >= 3) },
  { id: "reader", name: "Bookworm", blurb: "Read every note", earned: (s) => (s.arena.logs?.length ?? 0) > 0 && s.logs.length >= (s.arena.logs?.length ?? 0) },
  { id: "fuses", name: "Lights On", blurb: "Run the generator", earned: (s) => s.power && s.arena.egg !== undefined },
  { id: "escape", name: "Got Out", blurb: "Leave the valley on the bus", earned: (s) => s.status === "won" || (s.arena.chapter ?? 1) > 1 },
];

const BY_ID = new Map(MEDALS.map((medal) => [medal.id, medal]));

export function medalById(id: string): Medal | undefined {
  return BY_ID.get(id);
}

/** Every medal the run has earned so far. */
export function earnedMedals(state: SimState): string[] {
  return MEDALS.filter((medal) => medal.earned(state)).map((medal) => medal.id);
}

/** Adds what a run earned to what was already kept: no repeats, the order they were first earned in, unknown ids left alone. */
export function mergeMedals(kept: readonly string[], earned: readonly string[]): string[] {
  const out = [...kept];
  for (const id of earned) if (!out.includes(id)) out.push(id);
  return out;
}
