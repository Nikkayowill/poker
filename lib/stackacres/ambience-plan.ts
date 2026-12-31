/**
 * What the farm should sound like at a given hour, as pure numbers. Do not add a continuous noise-floor bed under
 * any name: it has read as wind every time.
 */

import { clamp01 } from "./maths";

export type AmbienceTimeOfDay = "day" | "dusk" | "night";

export const AMBIENCE_BEDS = ["grass", "water", "insects"] as const;
export type AmbienceBed = (typeof AMBIENCE_BEDS)[number];

type AmbienceMix = Readonly<Record<AmbienceBed, number>>;

export type AmbienceCueName =
  | "bird-high"
  | "bird-low"
  | "cricket"
  | "frog"
  | "water-drop"
  | "pigeon-coo"
  | "crow-caw"
  | "owl-hoot"
  | "farm-bell"
  | "straw-rustle"
  | "windmill-creak"
  | "gate-creak"
  | "fridge-hum";

export interface AmbienceCue {
  cue: AmbienceCueName;
  minGapMs: number;
  maxGapMs: number;
  gain: number;
}

const SILENT: AmbienceMix = { grass: 0, water: 0, insects: 0 };

const BASE_MIX: AmbienceMix = { grass: 0, water: 0.22, insects: 0.6 };

function ambienceMix(tod: AmbienceTimeOfDay): AmbienceMix {
  const day = timeBed(tod);
  return {
    grass: clamp01(BASE_MIX.grass * day.grass),
    water: clamp01(BASE_MIX.water * day.water),
    insects: clamp01(BASE_MIX.insects * day.insects),
  };
}

function timeBed(tod: AmbienceTimeOfDay): AmbienceMix {
  switch (tod) {
    case "day":
      return { grass: 1, water: 1, insects: 1 };
    case "dusk":
      return { grass: 1, water: 1, insects: 1 };
    case "night":
      return { grass: 1, water: 1, insects: 0 };
    default:
      return SILENT;
  }
}

function ambienceCues(tod: AmbienceTimeOfDay): AmbienceCue[] {
  const cues: AmbienceCue[] = [];
  const night = tod === "night";
  const dusk = tod === "dusk";
  const day = tod === "day";

  if (night || dusk) {
    cues.push({
      cue: "cricket",
      minGapMs: night ? 1_200 : 2_200,
      maxGapMs: night ? 3_600 : 5_500,
      gain: night ? 0.62 : 0.46,
    });
  }
  if (day || dusk) {
    cues.push({
      cue: "bird-high",
      minGapMs: day ? 1_000 : 1_600,
      maxGapMs: day ? 2_400 : 3_800,
      gain: day ? 0.6 : 0.44,
    });
    cues.push({
      cue: "bird-low",
      minGapMs: day ? 1_500 : 2_500,
      maxGapMs: day ? 4_200 : 6_500,
      gain: 0.44,
    });
    cues.push({ cue: "crow-caw", minGapMs: 9_000, maxGapMs: 22_000, gain: 0.38 });
  }
  if (day) cues.push({ cue: "pigeon-coo", minGapMs: 6_000, maxGapMs: 16_000, gain: 0.38 });
  if (dusk) cues.push({ cue: "farm-bell", minGapMs: 60_000, maxGapMs: 150_000, gain: 0.16 });
  if (night) cues.push({ cue: "owl-hoot", minGapMs: 14_000, maxGapMs: 34_000, gain: 0.4 });

  cues.push({ cue: "windmill-creak", minGapMs: 11_000, maxGapMs: 26_000, gain: 0.24 });
  cues.push({ cue: "gate-creak", minGapMs: 28_000, maxGapMs: 80_000, gain: 0.17 });
  cues.push({ cue: "straw-rustle", minGapMs: 8_000, maxGapMs: 21_000, gain: 0.3 });
  cues.push({ cue: "water-drop", minGapMs: 2_500, maxGapMs: 8_000, gain: 0.28 });
  cues.push({ cue: "frog", minGapMs: night ? 1_800 : 4_000, maxGapMs: night ? 4_500 : 10_000, gain: 0.46 });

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

export function riverBedGain(unlocked: boolean): number {
  return unlocked ? 0.32 : 0;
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

/** How much closer together a storm's drops come than a shower's. */
const STORM_GAP = 0.6;

/** Winter, as the season's number in the farm's calendar. */
const WINTER = 3;

/** `season` is the farm calendar's, 0 for spring to 3 for winter. Winter has no insects: nothing hums or chirps. */
export function roomMix(room: SoundRoom, tod: AmbienceTimeOfDay, falling: Falling = false, season = 0): AmbienceMix {
  if (room !== "outdoors") return SILENT;
  const mix = ambienceMix(tod);
  return falling || season === WINTER ? { ...mix, insects: 0 } : mix;
}

/** The outdoor cues for the season: in winter the crickets are gone and the songbirds sing half as often. Crows and
 *  owls keep their hours. */
function seasonCues(tod: AmbienceTimeOfDay, season: number): AmbienceCue[] {
  const cues = ambienceCues(tod);
  if (season !== WINTER) return cues;
  return cues
    .filter((cue) => cue.cue !== "cricket")
    .map((cue) => (cue.cue === "bird-high" || cue.cue === "bird-low" ? { ...cue, minGapMs: cue.minGapMs * 2, maxGapMs: cue.maxGapMs * 2 } : cue));
}

export function roomCues(room: SoundRoom, tod: AmbienceTimeOfDay, falling: Falling = false, season = 0): AmbienceCue[] {
  if (room === "outdoors") return falling ? fallCues(tod, falling, season) : seasonCues(tod, season);
  const own: AmbienceCue[] = room === "grocery" ? [{ cue: "fridge-hum", minGapMs: 14_000, maxGapMs: 32_000, gain: 0.5 }] : [];
  // A drip off the eaves, so a wet day is still heard from inside. The grocery's flat roof keeps it out, and snow
  // does not drip.
  if (!falling || falling === "snow" || room === "grocery") return own;
  const gap = falling === "storm" ? STORM_GAP : 1;
  return [...own, { cue: "water-drop", minGapMs: 900 * gap, maxGapMs: 2_800 * gap, gain: 0.14 }];
}

/** Sounds with no place in the rain: the singers shelter. */
const QUIET_IN_RAIN: ReadonlySet<AmbienceCueName> = new Set(["bird-high", "bird-low", "crow-caw", "pigeon-coo", "cricket", "owl-hoot", "water-drop"]);

/** Rain as separate drops, two streams of them so they never fall into step. No noise bed: see the top of this file. */
function fallCues(tod: AmbienceTimeOfDay, falling: Falling, season: number): AmbienceCue[] {
  const sheltered = seasonCues(tod, season).filter((cue) => !QUIET_IN_RAIN.has(cue.cue));
  // Snow makes no sound of its own: the birds are in and nothing takes their place.
  if (falling === "snow") return sheltered;
  const gap = falling === "storm" ? STORM_GAP : 1;
  return [
    ...sheltered,
    { cue: "water-drop", minGapMs: 260 * gap, maxGapMs: 620 * gap, gain: 0.3 },
    { cue: "water-drop", minGapMs: 340 * gap, maxGapMs: 900 * gap, gain: 0.2 },
  ];
}

export function roomRiverGain(room: SoundRoom, unlocked: boolean): number {
  return room === "outdoors" ? riverBedGain(unlocked) : 0;
}

export function roomHearsLivestock(room: SoundRoom): boolean {
  return room === "outdoors" || room === "barn";
}
