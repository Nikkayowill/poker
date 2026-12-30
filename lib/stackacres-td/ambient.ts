/** The farm's ambient critters: who is out at which hour, and the small rules each one moves by. */

type Critter = "butterflies" | "dragonfly" | "birds" | "leaves" | "fish" | "fireflies";

/** Winter, as the season's number in the farm's calendar. */
const WINTER = 3;

/** Who is out at this hour. Rain sends everything with wings to cover; the fish still rise. Winter has no
 *  butterflies, dragonflies or fireflies at all, and the birds stay. */
export function activeCritters(hour: number, rainy = false, season = 0): Set<Critter> {
  const h = ((hour % 24) + 24) % 24;
  const out = new Set<Critter>();
  if (h >= 7 && h < 19) {
    out.add("butterflies");
    out.add("dragonfly");
    out.add("birds");
  }
  if (h >= 6 && h < 20.5) out.add("leaves");
  if (h >= 6 && h < 21) out.add("fish");
  if (h >= 20.5 || h < 5) out.add("fireflies");
  if (rainy) for (const flier of ["butterflies", "dragonfly", "birds", "fireflies"] as const) out.delete(flier);
  if (season === WINTER) for (const insect of ["butterflies", "dragonfly", "fireflies"] as const) out.delete(insect);
  return out;
}

export const BUTTERFLIES = 3;
export const FIREFLIES = 7;
export const BIRD_EVERY: readonly [number, number] = [20_000, 50_000];
export const FISH_EVERY: readonly [number, number] = [12_000, 30_000];
export const LEAF_EVERY: readonly [number, number] = [2_500, 6_000];

export type Tile = readonly [number, number];
export const tileId = ([tx, ty]: Tile) => `${tx},${ty}`;

export function nearbyTile(allowed: ReadonlySet<string>, from: Tile, reach: number, random: () => number): Tile | null {
  const options: Tile[] = [];
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      if (dx === 0 && dy === 0) continue;
      const tile: Tile = [from[0] + dx, from[1] + dy];
      if (allowed.has(tileId(tile))) options.push(tile);
    }
  }
  return options.length === 0 ? null : options[Math.floor(random() * options.length)];
}

export function between([lo, hi]: readonly [number, number], random: () => number): number {
  return lo + random() * (hi - lo);
}

export function fireflyAlpha(msIntoCycle: number, onMs: number, offMs: number): number {
  const t = ((msIntoCycle % (onMs + offMs)) + onMs + offMs) % (onMs + offMs);
  if (t < onMs) return 1;
  const fade = (t - onMs) / Math.min(400, offMs);
  if (fade < 1 / 3) return 0.6;
  if (fade < 2 / 3) return 0.3;
  return 0;
}

export function leafFall(ageMs: number, drop: number): { dx: number; dy: number; landed: boolean; alpha: number } {
  const fallMs = (drop / 7) * 1000;
  const t = Math.min(ageMs, fallMs);
  const dx = Math.round((t / 1000) * 3 + Math.sin(t / 420) * 3);
  const dy = Math.round((t / 1000) * 7);
  if (ageMs < fallMs) return { dx, dy, landed: false, alpha: 1 };
  const resting = ageMs - fallMs;
  const alpha = resting < 1500 ? 1 : resting < 1900 ? 0.6 : resting < 2300 ? 0.3 : 0;
  return { dx, dy, landed: true, alpha };
}

const FISH_FRAME_MS = 140;
export function fishFrame(ageMs: number, frames: number): number | null {
  const i = Math.floor(ageMs / FISH_FRAME_MS);
  return i < frames ? i : null;
}

/** How far from the bulb a moth strays, in pixels. */
export const MOTH_REACH = 9;

/** Where a moth is round a lamp just now, measured from the bulb: a lazy loop with a quick flutter on top. */
export function mothAt(seed: number, timeMs: number): { dx: number; dy: number } {
  const t = timeMs / 1000;
  const loop = MOTH_REACH - 3;
  return {
    dx: Math.cos(t * 1.7 + seed) * loop + Math.sin(t * 7.3 + seed * 2) * 1.5,
    dy: Math.sin(t * 2.3 + seed * 1.3) * loop * 0.6 + Math.cos(t * 9.1 + seed) * 1.5,
  };
}

/** How many of a lamp's moths have gathered, from none to 1: they come as it reaches full strength, and not in rain. */
export function mothsOut(lamps: number, rainy: boolean): number {
  return rainy ? 0 : Math.max(0, Math.min(1, (lamps - 0.7) / 0.2));
}

/**
 * How thick the morning mist lies on the water, from none to 1: it gathers before first light, is thickest as the sun
 * comes up and has burned off by breakfast. Rain beats it flat.
 */
export function mistAt(hour: number, rainy = false): number {
  if (rainy) return 0;
  const h = ((hour % 24) + 24) % 24;
  if (h < MIST.gathers || h >= MIST.gone) return 0;
  if (h < MIST.thick) return (h - MIST.gathers) / (MIST.thick - MIST.gathers);
  if (h < MIST.lifts) return 1;
  return 1 - (h - MIST.lifts) / (MIST.gone - MIST.lifts);
}

const MIST = { gathers: 4.25, thick: 5.25, lifts: 6.75, gone: 8 };

/** One wisp's share of that through its own life, so it swells and thins away and is never seen to appear or jump. */
export function wispAlpha(age: number, life: number): number {
  if (age <= 0 || age >= life) return 0;
  return Math.sin((Math.PI * age) / life);
}

/** One tile in this many collects a puddle when it rains. */
const PUDDLE_ONE_IN = 15;
/** Snow lies more widely than water stands, and frost more widely still. */
const DRIFT_ONE_IN = 6;
const RIME_ONE_IN = 3;

/**
 * Whether something lies on this tile and where in it: rain in a puddle, snow in a drift, frost in a patch of rime.
 * The same tile always answers the same, so a puddle is still there when the farmer walks away and comes back.
 * `null` for the tiles left bare. Every tile that holds a puddle holds a drift too, so rain turning to snow covers
 * what was already wet.
 */
export function puddleOn(tx: number, ty: number, lying: "puddle" | "drift" | "rime" | boolean = "puddle"): { dx: number; dy: number; wide: boolean } | null {
  let h = (Math.imul(tx | 0, 374761393) + Math.imul(ty | 0, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = (h ^ (h >>> 13)) >>> 0;
  const kind = lying === true ? "drift" : lying === false ? "puddle" : lying;
  const puddle = h % PUDDLE_ONE_IN === 0;
  const here =
    kind === "puddle" ? puddle : kind === "drift" ? puddle || (h >>> 4) % DRIFT_ONE_IN === 0 : (h >>> 6) % RIME_ONE_IN === 0;
  if (!here) return null;
  return { dx: (h >>> 8) % 3, dy: 4 + ((h >>> 12) % 5), wide: ((h >>> 16) & 1) === 1 };
}

const EMBER_LIFE_MS = 1500;
const EMBER_RISE = 18;

/**
 * A spark off a fire: where it is above the flames and how bright, as it climbs, drifts and goes out. Each `seed` runs
 * its own clock, so a fire's sparks leave one after another.
 */
export function emberAt(seed: number, timeMs: number): { dx: number; dy: number; alpha: number } {
  const life = EMBER_LIFE_MS * (0.8 + 0.4 * (((seed * 7.13) % 1) + 1) % 1);
  const t = ((timeMs + seed * 617) % life) / life;
  return {
    dx: Math.sin(seed * 4.1 + t * 5) * (1 + t * 3),
    dy: -t * EMBER_RISE,
    alpha: t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85,
  };
}

/** How many game hours the puddles take to dry once the rain has stopped: about a minute and a half of play. */
const PUDDLES_DRY_HOURS = 2.5;

/**
 * How much water still stands in the puddles, from none to 1. Full while it rains. A wet day ends as the next begins,
 * at `wakeHour`, and the puddles it left dry through that morning.
 */
export function puddlesStanding(raining: boolean, rainedYesterday: boolean, hour: number, wakeHour: number): number {
  if (raining) return 1;
  if (!rainedYesterday) return 0;
  const since = (((hour - wakeHour) % 24) + 24) % 24;
  return Math.max(0, 1 - since / PUDDLES_DRY_HOURS);
}

/** How hard it is raining just now, from a light patter to a full shower: rain comes in waves and never stops. */
export function showerAt(timeMs: number): number {
  const wave = 0.5 + 0.5 * Math.sin(timeMs / 13_000) * Math.sin(timeMs / 5_300 + 1.3);
  return 0.55 + 0.45 * wave;
}
