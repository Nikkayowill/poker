import type { SimState } from "./types";

export interface Medal {
  id: string;
  name: string;
  earned: (state: SimState) => boolean;
}

export const MEDALS: readonly Medal[] = [
  { id: "round5", name: "Getting Started", earned: (s) => s.wave.number >= 5 },
  { id: "round10", name: "Dug In", earned: (s) => s.wave.number >= 10 },
  { id: "round15", name: "Hard to Kill", earned: (s) => s.wave.number >= 15 },
  { id: "round20", name: "Legend of the Valley", earned: (s) => s.wave.number >= 20 },
  { id: "knife", name: "Close Quarters", earned: (s) => s.stats.meleeKills >= 10 },
  { id: "sharp", name: "Sharpshooter", earned: (s) => s.stats.precisionKills >= 40 },
  { id: "blast", name: "Fireworks", earned: (s) => s.stats.blastKills >= 10 },
  { id: "spit", name: "Acid Test", earned: (s) => s.stats.spitterKills >= 8 },
  { id: "flawless", name: "Untouchable", earned: (s) => s.stats.bestFlawless >= 3 },
  { id: "chopped", name: "Chopped", earned: (s) => s.stats.packed },
  { id: "perks", name: "Fully Loaded", earned: (s) => s.players.some((player) => player.perks.length >= 3) },
  { id: "reader", name: "Bookworm", earned: (s) => (s.arena.logs?.length ?? 0) > 0 && s.logs.length >= (s.arena.logs?.length ?? 0) },
  { id: "fuses", name: "Lights On", earned: (s) => s.power && s.arena.egg !== undefined },
  { id: "escape", name: "Got Out", earned: (s) => (s.arena.chapter ?? 1) > 1 },
];

const BY_ID = new Map(MEDALS.map((medal) => [medal.id, medal]));

export function medalById(id: string): Medal | undefined {
  return BY_ID.get(id);
}

export function earnedMedals(state: SimState): string[] {
  return MEDALS.filter((medal) => medal.earned(state)).map((medal) => medal.id);
}

/** Unknown ids are kept. */
export function mergeMedals(kept: readonly string[], earned: readonly string[]): string[] {
  const out = [...kept];
  for (const id of earned) if (!out.includes(id)) out.push(id);
  return out;
}
