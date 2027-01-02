import { STACKACRES_DAY_MS, STACKACRES_HOUR_MS } from "./clock";
import type { QuarrySpecies } from "./hunting";
import habitats from "./deep-woods-habitats.json";

/** Waypoints are in native Deep Woods map pixels, from fresh sign to feeding ground to refuge. */
export const WOODS_HABITATS = habitats;

export const WOODS_HABITAT_IDS = ["warren", "meadow", "wallow"] as const;
export type WoodsHabitat = (typeof WOODS_HABITAT_IDS)[number];
export interface WoodsEncounter {
  habitat: WoodsHabitat;
  period: number;
}

/** Six farm hours. A band stays put through small changes in the clock and across map visits. */
const PERIOD_MS = STACKACRES_DAY_MS / 4;
const SPECIES: Record<WoodsHabitat, readonly (readonly QuarrySpecies[])[]> = {
  warren: [["raccoon", "rabbit"], ["rabbit", "squirrel", "turkey"], ["rabbit", "squirrel", "turkey"], ["rabbit", "fox", "pheasant"]],
  meadow: [["deer", "coyote"], ["deer", "elk", "pheasant"], ["deer", "turkey", "pheasant"], ["deer", "elk", "fox"]],
  wallow: [["boar", "raccoon"], ["raccoon", "bear"], ["bear", "raccoon"], ["boar", "coyote"]],
};

export function woodsPeriod(farmMs: number): number {
  return Math.floor(farmMs / PERIOD_MS);
}

/** Keep the previous band valid briefly so an animal in sight can carry across a clock boundary. */
export function woodsEncounterIsCurrent(encounter: WoodsEncounter, farmMs: number): boolean {
  return encounter.period === woodsPeriod(farmMs) || encounter.period === woodsPeriod(farmMs - STACKACRES_HOUR_MS);
}

export function sameWoodsEncounter(first: WoodsEncounter | undefined, second: WoodsEncounter): boolean {
  return first?.habitat === second.habitat && first.period === second.period;
}

export function woodsQuarry({ habitat, period }: WoodsEncounter): { species: QuarrySpecies; seed: number } {
  const index = WOODS_HABITAT_IDS.indexOf(habitat);
  const pool = SPECIES[habitat][((period % 4) + 4) % 4];
  const day = Math.floor(period / 4);
  const species = pool[(((day + index) % pool.length) + pool.length) % pool.length];
  const seed = (Math.imul(period, 1_664_525) + Math.imul(index + 1, 1_013_904_223)) & 0x7fff_ffff;
  return { species, seed };
}
