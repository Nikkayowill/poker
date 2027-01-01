/**
 * What the farm should sound like at a given hour, as pure numbers. Do not add a continuous noise-floor bed under
 * any name: it has read as wind every time.
 */

import { clamp01 } from "./maths";

export type AmbienceTimeOfDay = "day" | "dusk" | "night";

export type AmbienceCueName = "chick" | "duck" | "bee" | "horse" | "hog" | "place-water" | "rustle" | "windmill-creak" | "gate-creak";

export interface AmbienceCue {
  cue: AmbienceCueName;
  minGapMs: number;
  maxGapMs: number;
  gain: number;
}

function ambienceCues(tod: AmbienceTimeOfDay): AmbienceCue[] {
  const cues: AmbienceCue[] = [
    { cue: "windmill-creak", minGapMs: 14_000, maxGapMs: 34_000, gain: 0.24 },
    { cue: "gate-creak", minGapMs: 28_000, maxGapMs: 80_000, gain: 0.3 },
    { cue: "rustle", minGapMs: 9_000, maxGapMs: 24_000, gain: 0.3 },
    { cue: "place-water", minGapMs: 6_000, maxGapMs: 18_000, gain: 0.25 },
  ];
  if (tod === "night") return cues;
  const day = tod === "day";
  cues.push({ cue: "chick", minGapMs: day ? 3_500 : 6_000, maxGapMs: day ? 9_000 : 15_000, gain: 0.3 });
  cues.push({ cue: "duck", minGapMs: 16_000, maxGapMs: 44_000, gain: 0.26 });
  if (day) {
    cues.push({ cue: "bee", minGapMs: 9_000, maxGapMs: 26_000, gain: 0.45 });
    cues.push({ cue: "horse", minGapMs: 60_000, maxGapMs: 150_000, gain: 0.2 });
    cues.push({ cue: "hog", minGapMs: 45_000, maxGapMs: 120_000, gain: 0.2 });
  }
  return cues;
}

export function livestockCue(
  count: number,
  tod: AmbienceTimeOfDay,
): { minGapMs: number; maxGapMs: number; gain: number } | null {
  if (count <= 0) return null;
  const restfulness = tod === "night" ? 2.1 : tod === "dusk" ? 1.35 : 1;
  const herd = Math.sqrt(count);
  return {
    minGapMs: Math.round((7_000 / herd) * restfulness),
    maxGapMs: Math.round((22_000 / herd) * restfulness),
    gain: clamp01(0.3 + Math.min(count, 6) * 0.015),
  };
}

export function rollGapMs(cue: { minGapMs: number; maxGapMs: number }, random: () => number): number {
  const span = Math.max(0, cue.maxGapMs - cue.minGapMs);
  return cue.minGapMs + random() * span;
}

export type SoundRoom = "outdoors" | "house" | "barn" | "workshop" | "grocery";

const ROOMS: Readonly<Record<string, SoundRoom>> = {
  farmhouse: "house",
  barn: "barn",
  workshop: "workshop",
  grocery: "grocery",
  gym: "house",
  restaurant: "house",
  postoffice: "house",
  elevator: "barn",
  generalstore: "house",
  salebarn: "barn",
};

export function roomOf(area: string): SoundRoom {
  return ROOMS[area] ?? "outdoors";
}

export function roomMusicGain(room: SoundRoom): number {
  if (room === "outdoors") return 1;
  return room === "grocery" ? 0.3 : 0.45;
}

export const SPEAKER_DUCK = { depth: 0.5, backMs: 900 } as const;

/** What is coming down, for the ear: nothing, ordinary rain (`true` means the same), a storm, or snow. */
export type Falling = boolean | "rain" | "storm" | "snow";

/** Winter, as the season's number in the farm's calendar. */
const WINTER = 3;

export function roomCues(room: SoundRoom, tod: AmbienceTimeOfDay, falling: Falling = false, season = 0): AmbienceCue[] {
  if (room !== "outdoors") return [];
  // Rainy Day + FX already supplies the rainfall, and the animals shelter from it. Bees are in for the winter.
  return ambienceCues(tod).filter(({ cue }) => !(falling && QUIET_IN_RAIN.has(cue)) && !(season === WINTER && cue === "bee"));
}

const QUIET_IN_RAIN: ReadonlySet<AmbienceCueName> = new Set(["chick", "duck", "bee", "horse", "hog", "place-water"]);

export function roomHearsLivestock(room: SoundRoom): boolean {
  return room === "outdoors" || room === "barn";
}
