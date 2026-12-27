import { DAMAGE_RAMP, HORDE, PACE } from "./content";

/** The order `waveQueue` lists them in before its shuffle, so changing it changes every seeded run. */
const KINDS = ["walker", "runner", "bloater", "armored", "spitter", "leaper", "screamer", "brute", "shielder", "rotter"] as const;

type WaveMix = Record<(typeof KINDS)[number], number>;

const NEWCOMERS = {
  leaper: { from: 12, share: 0.08 },
  screamer: { from: 14, share: 0.03 },
  brute: { from: 16, share: 0.04 },
  shielder: { from: 21, share: 0.07 },
  rotter: { from: 24, share: 0.06 },
} as const;

const OPENING_ROUNDS = [6, 8, 13, 18, 24, 27, 28, 28, 29];

function soloRoundSize(wave: number): number {
  const n = Math.max(1, Math.floor(wave));
  return n <= OPENING_ROUNDS.length ? OPENING_ROUNDS[n - 1] : 24 + Math.floor(0.09 * n * n);
}

export function roundSize(wave: number, players = 1): number {
  return soloRoundSize(wave) * Math.max(1, Math.floor(players));
}

/** Half a player's worth each: a crowd twice the size is more than a phone can draw. */
export function crowdLimit(players = 1): number {
  return Math.round(HORDE.maxAlive * (1 + 0.5 * (Math.max(1, Math.floor(players)) - 1)));
}

export function isHoundRound(wave: number): boolean {
  return wave > 0 && wave % HORDE.houndEvery === 0;
}

/** Round 45 is near 8700, not the 27000 Call of Duty asks of far stronger guns. */
function walkerHealth(wave: number): number {
  if (wave <= 9) return 100 + 45 * (wave - 1);
  if (wave <= 20) return 460 * 1.12 ** (wave - 9);
  return 460 * 1.12 ** 11 * 1.07 ** (wave - 20);
}

export function roundDamage(wave: number): number {
  const n = Math.max(1, Math.floor(wave));
  return 1 + Math.min(DAMAGE_RAMP.cap, Math.max(0, n - DAMAGE_RAMP.start) * DAMAGE_RAMP.perRound);
}

export function roundHealth(wave: number): number {
  const n = Math.max(1, Math.floor(wave));
  return walkerHealth(n) / 100;
}

export function roundPace(wave: number): number {
  const n = Math.max(1, Math.floor(wave));
  return 1 + Math.min(PACE.rampCap, Math.max(0, n - PACE.rampStart) * PACE.rampPerRound);
}

/** From the id, not a roll, so a run replays the same. */
export function paceJitter(id: number): number {
  const slot = (Math.imul(id, 2654435761) >>> 0) % 1000;
  return 1 + (slot / 999 - 0.5) * 2 * PACE.jitter;
}

export function waveMix(wave: number, players = 1): WaveMix {
  const n = Math.max(1, Math.floor(wave));
  const total = Math.max(1, roundSize(n, players));
  const mix = Object.fromEntries(KINDS.map((kind) => [kind, 0])) as WaveMix;
  if (isHoundRound(n)) return { ...mix, runner: Math.round(total * 0.6) };
  if (n >= 3) mix.runner = Math.floor(total * Math.min(HORDE.runnerShare, 0.08 * (n - 2)));
  if (n >= 4) mix.bloater = Math.floor(total * 0.07);
  if (n >= 8) mix.armored = Math.floor(total * 0.06);
  if (n >= 6) mix.spitter = Math.floor(total * 0.07);
  for (const kind of Object.keys(NEWCOMERS) as (keyof typeof NEWCOMERS)[]) {
    if (n >= NEWCOMERS[kind].from) mix[kind] = Math.max(1, Math.floor(total * NEWCOMERS[kind].share));
  }
  mix.walker = Math.max(1, total - KINDS.reduce((sum, kind) => sum + mix[kind], 0));
  return mix;
}

export function spawnInterval(wave: number, players = 1): number {
  const { start, factor, min, lateMin, lateFrom } = HORDE.spawnDelay;
  return Math.max(wave > lateFrom ? lateMin : min, (start * factor ** Math.max(0, wave - 1)) / Math.max(1, Math.floor(players)));
}

export function waveQueue(wave: number, roll: () => number, players = 1): string[] {
  const mix = waveMix(wave, players);
  const queue: string[] = KINDS.flatMap((kind) => Array<string>(mix[kind]).fill(kind));
  for (let i = queue.length - 1; i > 0; i -= 1) {
    const j = Math.floor(roll() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  return queue;
}
