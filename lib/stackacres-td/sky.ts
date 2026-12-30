/**
 * How the day's forecast looks on the map. The forecast itself (rain, temperature, storms, frost, heatwaves, the four
 * seasons) is worked out in `lib/stackacres/weather.ts` and already decides how crops fare; nothing here changes it.
 * This only says what the player sees of it.
 */

import type { Daylight } from "./daylight";

/** What is falling or hanging over the valley today. Snow is rain on a day at or below freezing. */
export type Sky = "fair" | "rain" | "storm" | "snow" | "frost" | "heat";

export interface Forecast {
  temperature: number;
  condition: string;
}

/** The sky for a day, from whether the server says it rains and what the forecast calls it. */
export function skyOf(rainy: boolean, { temperature, condition }: Forecast): Sky {
  if (rainy) return condition === "Storm" ? "storm" : temperature <= 0 ? "snow" : "rain";
  if (condition === "Frost") return "frost";
  if (condition === "Heatwave") return "heat";
  return "fair";
}

const SKIES: readonly Sky[] = ["fair", "rain", "storm", "snow", "frost", "heat"];

/**
 * Today's sky, the season and yesterday's sky as one word for the map, such as `storm:2:fair`, and back again.
 * Yesterday matters for what is still lying about this morning. Anything unknown is a fair spring after a fair day.
 */
export function skyKey(sky: Sky, season: number, before: Sky = "fair"): string {
  return `${sky}:${season}:${before}`;
}

export function readSkyKey(key: string): { sky: Sky; season: number; before: Sky } {
  const [sky, season, before] = key.split(":");
  const index = Number(season);
  const known = (word: string | undefined): Sky => ((SKIES as readonly string[]).includes(word ?? "") ? (word as Sky) : "fair");
  return { sky: known(sky), season: Number.isInteger(index) && index >= 0 && index <= 3 ? index : 0, before: known(before) };
}

/** What a day under this sky leaves lying for the next morning, if anything. */
export function lyingAfter(sky: Sky): Lying | null {
  return fallOf(sky)?.lies ?? null;
}

/** What falls from each sky, if anything. */
/** What the weather leaves on the ground: water in puddles, snow in drifts, or a rime of frost on the grass. */
export type Lying = "puddle" | "drift" | "rime";

export interface Fall {
  kind: "rain" | "snow";
  /** How many drops there are beside ordinary rain. */
  density: number;
  /** How fast they come down, in map pixels a second. */
  speed: number;
  /** How far they are blown sideways for each pixel fallen. */
  slant: number;
  /** How dark the cloud is, as the alpha of the grey laid over the map. */
  cloud: number;
  /** What it leaves lying on the ground: rain stands in puddles, snow gathers in small drifts. */
  lies: Lying;
  /** How many streaks of wind cross the view at once. Only a storm has any. */
  gusts: number;
}

export const RAIN_FALL: Fall = { kind: "rain", density: 1, speed: 230, slant: -0.165, cloud: 0.2, lies: "puddle", gusts: 0 };
/** A storm drives harder and at more of a slant, under a darker sky. */
const STORM_FALL: Fall = { kind: "rain", density: 1.5, speed: 300, slant: -0.36, cloud: 0.3, lies: "puddle", gusts: 4 };
/** Snow comes down slowly and nearly straight, under a pale sky. */
const SNOW_FALL: Fall = { kind: "snow", density: 0.85, speed: 34, slant: -0.25, cloud: 0.1, lies: "drift", gusts: 0 };

/** What falls from a sky, or `null` from a dry one. The same sky always gives the same object, so two can be told
 *  apart by asking whether they are the same one. */
export function fallOf(sky: Sky): Fall | null {
  return sky === "rain" ? RAIN_FALL : sky === "storm" ? STORM_FALL : sky === "snow" ? SNOW_FALL : null;
}

export type Grade = Pick<Daylight, "r" | "g" | "b">;

export const NO_GRADE: Grade = { r: 1, g: 1, b: 1 };

/**
 * The cast each season gives the light outdoors: a few parts in a hundred and no more, so the same yard reads warmer
 * in autumn and colder in winter without looking filtered.
 */
const SEASON_GRADE: readonly Grade[] = [
  NO_GRADE,
  { r: 1, g: 0.99, b: 0.96 },
  { r: 1, g: 0.965, b: 0.91 },
  { r: 0.95, g: 0.98, b: 1 },
];

/** What a sky adds to that: hard light in a heatwave, a thin cold light over frost and under snow, dusk under a storm. */
const SKY_GRADE: Readonly<Record<Sky, Grade>> = {
  fair: NO_GRADE,
  rain: NO_GRADE,
  storm: { r: 0.9, g: 0.91, b: 0.95 },
  snow: { r: 1.06, g: 1.07, b: 1.1 },
  frost: { r: 0.96, g: 0.99, b: 1 },
  heat: { r: 1, g: 0.965, b: 0.89 },
};

/** The cast of this sky in this season, as what each channel of the light is multiplied by. */
export function gradeOf(sky: Sky, season: number): Grade {
  const of = SEASON_GRADE[season] ?? NO_GRADE;
  const by = SKY_GRADE[sky];
  return { r: of.r * by.r, g: of.g * by.g, b: of.b * by.b };
}

/** Part of the way from one cast to another, for a sky that turns over a few seconds. */
export function mixGrade(from: Grade, to: Grade, t: number): Grade {
  const mix = (a: number, b: number) => a + (b - a) * t;
  return { r: mix(from.r, to.r), g: mix(from.g, to.g), b: mix(from.b, to.b) };
}

/** A light with a cast laid on it. No channel is pushed past white. */
export function castOn(light: Daylight, grade: Grade): Daylight {
  return {
    r: Math.min(1, light.r * grade.r),
    g: Math.min(1, light.g * grade.g),
    b: Math.min(1, light.b * grade.b),
    lamps: light.lamps,
  };
}

/** The light outdoors under this sky in this season. No channel is pushed past white. */
export function gradedLight(light: Daylight, sky: Sky, season: number): Daylight {
  return castOn(light, gradeOf(sky, season));
}

/** How strong the sun's shafts are beside a fair day: hard in a heatwave, thin in winter. */
export function sunStrength(sky: Sky, season: number): number {
  return (sky === "heat" ? 1.35 : 1) * (season === 3 ? 0.7 : 1);
}

/** How often leaves come down beside a calm spring day: autumn sheds, in winter there are few left to fall, and a
 *  storm tears them off in any season. */
export function leafFallRate(season: number, sky: Sky = "fair"): number {
  return ([1, 1, 3, 0.3][season] ?? 1) * (sky === "storm" ? 2.5 : 1);
}

/** What colour the falling leaves are turned, as a tint: gold in autumn, brown in winter, their own green otherwise. */
export function leafTint(season: number): number | null {
  return season === 2 ? 0xf0a040 : season === 3 ? 0xb08858 : null;
}

/** Whether frost lies on the grass at this hour: on a frosty or snowy day, from before dawn until mid-morning. */
export function frostLying(sky: Sky, hour: number): number {
  if (sky !== "frost" && sky !== "snow") return 0;
  const h = ((hour % 24) + 24) % 24;
  if (h >= 4 && h < 8.5) return 1;
  if (h >= 8.5 && h < 10) return 1 - (h - 8.5) / 1.5;
  if (h >= 3 && h < 4) return h - 3;
  return 0;
}

/** Whether breath shows in the air: on any day cold enough for frost or snow. */
export function breathShows(sky: Sky): boolean {
  return sky === "frost" || sky === "snow";
}

/** How far the lamps are turned up at midday under each wet sky: a storm is dark enough to light most of the town,
 *  and snow throws back enough light that few are needed. */
export function gloomOf(sky: Sky): number {
  return sky === "storm" ? 0.65 : sky === "snow" ? 0.3 : 0.4;
}

/** How hard the chimneys smoke beside a mild day: fires are banked up in the cold and let out in the heat. */
export function smokeRate(sky: Sky, season: number): number {
  if (sky === "heat") return 0;
  if (sky === "frost" || sky === "snow") return 1.8;
  return [1, 0.5, 1, 1.5][season] ?? 1;
}

/** The mark the farm clock wears. */
export type SkyMark = "storm" | "rain" | "snow" | "moon" | "frost" | "heat" | "sun";

/**
 * Which mark that is. Anything falling shows by day and night alike. A dry sky is the sun or the moon, and frost and
 * heat are marked by day, when they matter to the crops in front of the farmer.
 */
export function skyMark(sky: Sky, night: boolean): SkyMark {
  if (sky === "storm" || sky === "rain" || sky === "snow") return sky;
  if (night) return "moon";
  return sky === "frost" || sky === "heat" ? sky : "sun";
}

/** Whether a boot raises dust from bare earth: in a heatwave, when the ground has baked dry. */
export function groundIsDusty(sky: Sky): boolean {
  return sky === "heat";
}

/** How long the day is beside spring's: longer in summer, shorter in autumn, shortest in winter. */
const DAY_LENGTH = [1, 1.08, 0.96, 0.86] as const;

/**
 * The hour the sun keeps in this season, for anything that follows the light and not the clock. Noon is noon all
 * year; the hours either side are drawn in or let out about it, so a winter dusk comes more than an hour sooner and a
 * summer one half an hour later. Midnight stays night. The farm's own clock, and everything that runs to it, is not
 * touched: shops open and people rise at the same hours all year.
 */
export function sunHour(hour: number, season: number): number {
  const h = ((hour % 24) + 24) % 24;
  const warped = 12 + (h - 12) / (DAY_LENGTH[season] ?? 1);
  return ((warped % 24) + 24) % 24;
}

/** How thick the morning mist lies beside spring's: thin in summer, heaviest in autumn. */
export function mistiness(season: number): number {
  return [1, 0.5, 1.35, 1.15][season] ?? 1;
}

/** How many butterflies and fireflies there are beside an ordinary count: butterflies crowd the spring, fireflies the
 *  summer nights, and autumn thins both. Winter has neither. */
export function insectsAbout(season: number): { butterflies: number; fireflies: number } {
  return (
    [
      { butterflies: 1.5, fireflies: 0.7 },
      { butterflies: 1, fireflies: 1.6 },
      { butterflies: 0.5, fireflies: 0.5 },
      { butterflies: 0, fireflies: 0 },
    ][season] ?? { butterflies: 1, fireflies: 1 }
  );
}
