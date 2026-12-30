/**
 * The light over the top-down farm at a given game hour: a multiply tint for the whole view and how strongly
 * windows and lamps glow.
 */

import { smoothstep } from "../stackacres/maths";

export interface Daylight {
  r: number;
  g: number;
  b: number;
  lamps: number;
}

interface Key extends Daylight {
  hour: number;
}

const NIGHT = { r: 0.54, g: 0.6, b: 0.86, lamps: 1 };
const DAY = { r: 1, g: 0.99, b: 0.95, lamps: 0 };

const KEYS: readonly Key[] = [
  { hour: 0, ...NIGHT },
  { hour: 4.5, ...NIGHT },
  { hour: 6, r: 0.92, g: 0.78, b: 0.84, lamps: 0.45 },
  { hour: 7.5, ...DAY },
  { hour: 16, ...DAY },
  { hour: 17.25, r: 1, g: 0.94, b: 0.82, lamps: 0 },
  { hour: 18.4, r: 1, g: 0.85, b: 0.71, lamps: 0.1 },
  { hour: 19.5, r: 0.82, g: 0.7, b: 0.86, lamps: 0.55 },
  { hour: 21, ...NIGHT },
  { hour: 24, ...NIGHT },
];

const ease = smoothstep;

export function daylightAt(hour: number): Daylight {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].hour <= h) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = ease((h - a.hour) / (b.hour - a.hour));
  const mix = (x: number, y: number) => x + (y - x) * t;
  return { r: mix(a.r, b.r), g: mix(a.g, b.g), b: mix(a.b, b.b), lamps: mix(a.lamps, b.lamps) };
}

const INDOOR_DAY: Daylight = { r: 1, g: 0.98, b: 0.94, lamps: 0.15 };
/** Lamplight, not moonlight: from the street the same room's windows glow amber. */
const INDOOR_NIGHT: Daylight = { r: 0.84, g: 0.72, b: 0.66, lamps: 1 };

export function indoorDaylightAt(hour: number): Daylight {
  const t = daylightAt(hour).lamps;
  const mix = (x: number, y: number) => x + (y - x) * t;
  return {
    r: mix(INDOOR_DAY.r, INDOOR_NIGHT.r),
    g: mix(INDOOR_DAY.g, INDOOR_NIGHT.g),
    b: mix(INDOOR_DAY.b, INDOOR_NIGHT.b),
    lamps: mix(INDOOR_DAY.lamps, INDOOR_NIGHT.lamps),
  };
}

/** The same hour under rain clouds: cooler, a little darker, and dim enough that lamps are lit. */
export function overcastAt(light: Daylight, lamps = OVERCAST_LAMPS): Daylight {
  return { r: light.r * 0.82, g: light.g * 0.87, b: light.b * 0.97, lamps: Math.max(light.lamps, lamps) };
}

const OVERCAST_LAMPS = 0.4;

/** A room on a wet day: the windows let in grey light, so it is a shade dimmer and the lamps are on low. */
export function indoorOvercastAt(light: Daylight): Daylight {
  return { r: light.r * 0.93, g: light.g * 0.94, b: light.b * 0.98, lamps: Math.max(light.lamps, INDOOR_OVERCAST_LAMPS) };
}

const INDOOR_OVERCAST_LAMPS = 0.45;

export function brightness(light: Daylight): number {
  return 0.299 * light.r + 0.587 * light.g + 0.114 * light.b;
}

export function tintColor(light: Daylight): number {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  return (c(light.r) << 16) | (c(light.g) << 8) | c(light.b);
}

export interface Sunlight {
  rays: number;
  clouds: number;
  canopy: number;
}

interface SunKey extends Sunlight {
  hour: number;
}

const SUN_KEYS: readonly SunKey[] = [
  { hour: 0, rays: 0, clouds: 0, canopy: 0 },
  { hour: 6, rays: 0, clouds: 0, canopy: 0 },
  { hour: 7.5, rays: 0.7, clouds: 0.6, canopy: 0.7 },
  { hour: 9, rays: 0.85, clouds: 1, canopy: 1 },
  { hour: 12.5, rays: 0.2, clouds: 1, canopy: 0.7 },
  { hour: 16.5, rays: 0.7, clouds: 1, canopy: 1 },
  { hour: 18.5, rays: 0.5, clouds: 0.5, canopy: 0.5 },
  { hour: 20, rays: 0, clouds: 0, canopy: 0 },
  { hour: 24, rays: 0, clouds: 0, canopy: 0 },
];

export function sunlightAt(hour: number): Sunlight {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < SUN_KEYS.length - 2 && SUN_KEYS[i + 1].hour <= h) i++;
  const a = SUN_KEYS[i];
  const b = SUN_KEYS[i + 1];
  const t = ease((h - a.hour) / (b.hour - a.hour));
  const mix = (x: number, y: number) => x + (y - x) * t;
  return { rays: mix(a.rays, b.rays), clouds: mix(a.clouds, b.clouds), canopy: mix(a.canopy, b.canopy) };
}

/** How much further the evening must draw in, once a light's own moment has come, before it is fully on. */
const LIGHTING_UP = 0.15;

/**
 * When in the evening one light comes on, as the `lamps` level it waits for, somewhere from `early` to `late`. It is
 * fixed by where the light stands, so a town lights up window by window, the same way every night, and goes dark in
 * the same order at dawn.
 */
export function lightsAt(x: number, y: number, early: number, late: number): number {
  let h = (Math.imul(Math.round(x), 374761393) + Math.imul(Math.round(y), 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = (h ^ (h >>> 13)) >>> 0;
  return early + (h / 4294967296) * (late - early);
}

/** How brightly a light that comes on at `wake` burns when the lamps stand at `lamps`: off, coming on, or lit. */
export function litLevel(lamps: number, wake: number): number {
  return Math.max(0, Math.min(1, (lamps - wake) / LIGHTING_UP));
}

/** How far apart, in hours, the first and last of the night's fittings switch on, and off again in the morning. */
const SWITCH_SPREAD = { on: 0.75, off: 0.5 };

/**
 * The hours one fitting keeps. Something that is only out by day keeps the hours it was given. Something lit through
 * the night, a street lamp or a shop sign, switches on a little after its neighbours and off a little before, by where
 * it stands, so a street does not come on at a stroke.
 */
export function ownHours([from, to]: readonly [number, number], x: number, y: number): [number, number] {
  if (from <= to) return [from, to];
  return [from + lightsAt(x, y, 0, SWITCH_SPREAD.on), to - lightsAt(y, x, 0, SWITCH_SPREAD.off)];
}

/** One room in this many keeps a light on all night. */
const NIGHT_OWLS = 6;
/** How long a room takes to go dark or come on, in hours: about five minutes. */
const SWITCHING = 0.08;

/**
 * When the people in a room turn in and get up, by where the room is: to bed between half past ten and half past one,
 * up between five and half past six. `null` is a night owl whose light never goes out.
 */
export function bedtimeAt(x: number, y: number): { bed: number; rise: number } | null {
  const turn = lightsAt(x, y, 0, 1);
  if (Math.floor(turn * 997) % NIGHT_OWLS === 0) return null;
  return { bed: 22.5 + turn * 3, rise: 5 + lightsAt(y, x, 0, 1.5) };
}

/** Whether a room's light is on at this hour, from 0 to 1 while it is being switched: off from bed until rising. */
export function awakeAt(hour: number, sleeps: { bed: number; rise: number } | null): number {
  if (!sleeps) return 1;
  // Hours counted on from noon, so the night is one unbroken stretch.
  const since = (((hour - 12) % 24) + 24) % 24;
  const bed = sleeps.bed - 12;
  const rise = sleeps.rise + 12;
  if (since <= bed) return 1;
  if (since < bed + SWITCHING) return 1 - (since - bed) / SWITCHING;
  if (since < rise) return 0;
  return Math.min(1, (since - rise) / SWITCHING);
}

/** How long the weather takes to turn, in milliseconds: rain comes on and clears over this, never at a stroke. */
export const WEATHER_TURN_MS = 6000;

/** Part of the way from one light to another: `t` of 0 is the first, 1 the second. */
export function mixLight(from: Daylight, to: Daylight, t: number): Daylight {
  const mix = (a: number, b: number) => a + (b - a) * t;
  return { r: mix(from.r, to.r), g: mix(from.g, to.g), b: mix(from.b, to.b), lamps: mix(from.lamps, to.lamps) };
}

/** One frame's step of something easing between 0 and 1 over `overMs`, towards `on`. */
export function easedTowards(level: number, on: boolean, deltaMs: number, overMs: number): number {
  const step = Math.max(0, deltaMs) / overMs;
  return on ? Math.min(1, level + step) : Math.max(0, level - step);
}
