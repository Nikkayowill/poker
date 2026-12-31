/** What a seed put in an ordinary outdoor bed today would do. Cora's stall and the seed picker both read it. */
import { STACKACRES_CATALOGUE, type StackAcresCrop } from "./catalogue";
import { STACKACRES_YIELDS } from "./items";
import { outdoorDays } from "./regional";
import { inSeason } from "./seed-seller";
import { dayCount } from "./units";
import { cropStress } from "./weather";

/** Weather this hard on a crop over its whole growing time takes one from the harvest. The server sows by it too. */
const HURTS_AT = 4;

export function weatherHurts(farmId: string, crop: StackAcresCrop, day: number, days: number): boolean {
  return cropStress(farmId, crop, day, days) >= HURTS_AT;
}

export interface PlantingOutlook {
  days: number;
  inSeason: boolean;
  /** Days longer than the same seed would take in its season. */
  slower: number;
  /** Bad weather is due to take one from the harvest. Never so for a crop that gives only one. */
  losesOne: boolean;
}

export function plantingOutlook(farmId: string, crop: StackAcresCrop, day: number): PlantingOutlook {
  const days = outdoorDays(crop, day);
  return {
    days,
    inSeason: inSeason(crop, day),
    slower: days - STACKACRES_CATALOGUE[crop].growDays!,
    losesOne: STACKACRES_YIELDS[crop].quantity > 1 && weatherHurts(farmId, crop, day, days),
  };
}

/** The one thing worth knowing before planting it, in a word, or null when there is nothing against it. */
export function plantingWarning(outlook: PlantingOutlook): string | null {
  if (outlook.losesOne) return "risky";
  return outlook.slower > 0 ? "slow" : null;
}

/** The same, said in full. */
export function plantingLine(outlook: PlantingOutlook): string {
  const parts = [`Ready in ${dayCount(outlook.days)}`];
  if (outlook.slower > 0) parts.push(`${dayCount(outlook.slower)} longer than in season`);
  if (outlook.losesOne) parts.push("bad weather will take one");
  return `${parts.join(", ")}.`;
}
