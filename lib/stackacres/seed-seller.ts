import { STACKACRES_CATALOGUE, type StackAcresCrop } from "./catalogue";
import { calendar, comfortable, regions } from "./regional";

/** Cora sells seed at the market in the city. */

export const SEED_SELLER = "cora";
export const SEED_SELLER_NAME = "Cora";

export const SEED_SELLER_WHERE = "the market or the grocery in town, down the west road, in the daytime";

export const FIRST_VISIT_LINE = "Ray sent you? Wheat is a forgiving crop. It grows without watering. The rest can wait.";

/** Suits the valley's weather this season, so it grows outdoors without losing days. */
export function inSeason(crop: StackAcresCrop, day: number): boolean {
  return comfortable(crop, regions.valley.temperatures[calendar(day).season]);
}

/** Cora's greeting. `settled` is a farmer who has finished Ray's list. */
export function seedSellerLine(open: readonly StackAcresCrop[], day: number, settled: boolean, rainTomorrow: boolean): string {
  if (!settled) return FIRST_VISIT_LINE;
  if (rainTomorrow) return "Rain's due tomorrow. Get your seed in tonight and let the sky do the watering.";
  const now = open.filter((crop) => inSeason(crop, day));
  const { name, date } = calendar(day);
  if (now.length === 0) return `Nothing I have likes ${name} outdoors. A greenhouse won't mind it.`;
  if (now.length === open.length) return `It's ${name}, and everything on the stall will grow outdoors.`;
  // A different pick each day, so the stall is worth another look.
  const pick = STACKACRES_CATALOGUE[now[date % now.length]].label.toLowerCase();
  return `It's good ${name.toLowerCase()} weather for ${pick}. Anything out of season grows slower outdoors.`;
}
