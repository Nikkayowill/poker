import { hashString, mulberry32 } from "@/lib/seeded-random";
import type { StackAcresUnitSnapshot } from "./units";
import { calendar, comfortable, regions, type Region } from "./regional";
import type { StackAcresCrop } from "./catalogue";

export const RAIN_CHANCE = 0.18;

export function isRainyDay(profileId: string, growingDay: number): boolean {
  if (!profileId || !Number.isFinite(growingDay)) return false;
  return mulberry32(hashString(`rain:${profileId}:${growingDay}`))() < RAIN_CHANCE;
}

export function cropsRainMissed(
  units: readonly Pick<StackAcresUnitSnapshot, "id" | "state" | "housedIn">[],
  isGuess: (id: string) => boolean,
): string[] {
  return units.filter((unit) => unit.state === "dry" && unit.housedIn !== "greenhouse" && !isGuess(unit.id)).map((unit) => unit.id);
}

export function rainyDaysAround(profileId: string, growingDay: number): number[] {
  return [growingDay - 1, growingDay, growingDay + 1].filter((day) => isRainyDay(profileId, day));
}

export function forecast(profileId: string, day: number, region: Region = "valley") {
  const front = mulberry32(hashString(region + ":" + Math.floor(day / 3)))();
  const daily = mulberry32(hashString(region + ":day:" + day))();
  const rain = isRainyDay(region === "valley" ? profileId : region, day);
  const temperature = regions[region].temperatures[calendar(day).season]
    + Math.round((front - 0.5) * 16 + (daily - 0.5) * 4) - (rain ? 2 : 0);
  const condition = rain && daily > 0.68 ? "Storm" : temperature <= 0 ? "Frost"
    : temperature >= 30 ? "Heatwave" : rain ? "Rain" : "Fair";
  return { temperature, condition, rain };
}

export function cropStress(profileId: string, crop: StackAcresCrop, day: number, days: number) {
  let stress = 0;
  for (let i = 0; i < days; i++) {
    const { condition, temperature } = forecast(profileId, day + i);
    const severe = condition === "Storm" || (!comfortable(crop, temperature) &&
      (condition === "Heatwave" || condition === "Frost"));
    stress = Math.min(5, Math.max(0, stress + (severe ? 2 : comfortable(crop, temperature) ? -1 : 0)));
  }
  return stress;
}

export function retainsWater(stock: string | undefined, day: number) {
  if (stock !== "cabbage" && stock !== "celery" && stock !== "broccoli" && stock !== "potato") return false;
  const today = forecast("", day).temperature;
  return today > 0 && today <= 16 && forecast("", day + 1).temperature < 24;
}
