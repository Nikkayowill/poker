import type { StackAcresCrop, StackAcresStock } from "./catalogue";
import { STACKACRES_YIELDS } from "./items";
import type { SoilTile } from "./soil";

const SOIL_ENRICHING_CROPS: readonly StackAcresCrop[] = ["green_bean"];

export const ENRICHED_GROWTH_MULTIPLIER = 0.75;

export const SOIL_ENRICH_USE_LABEL = "Soil helper (next crop grows faster)";

export function enrichesSoil(stock: StackAcresStock): boolean {
  return (SOIL_ENRICHING_CROPS as readonly StackAcresStock[]).includes(stock);
}

export function isSoilEnrichingItem(item: string): boolean {
  return SOIL_ENRICHING_CROPS.some((stock) => STACKACRES_YIELDS[stock].item === item);
}

/** Said as the beans come in: the bed only turns a little greener, which is easy to miss. */
export function enrichedLine(picked: readonly StackAcresStock[]): string | null {
  const beds = picked.filter(enrichesSoil).length;
  if (beds === 0) return null;
  return `The beans fed ${beds === 1 ? "that bed" : `${beds} beds`}. The next crop there grows faster, if it takes 3 days or more.`;
}

export function isSoilTileEnriched(tile: Pick<SoilTile, "enriched">): boolean {
  return tile.enriched === true;
}

export function enrichedGrowthMultiplier(enriched: boolean): number {
  return enriched ? ENRICHED_GROWTH_MULTIPLIER : 1;
}

