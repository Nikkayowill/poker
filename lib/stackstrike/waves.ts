import { DAMAGE_RAMP, HORDE, PACE } from "./content";

export interface WaveMix {
  walker: number;
  runner: number;
  bloater: number;
  armored: number;
  spitter: number;
  leaper: number;
  screamer: number;
  brute: number;
  shielder: number;
  rotter: number;
}

const NEWCOMERS = {
  leaper: { from: 12, share: 0.08 },
  screamer: { from: 14, share: 0.03 },
  brute: { from: 16, share: 0.04 },
  shielder: { from: 21, share: 0.07 },
  rotter: { from: 24, share: 0.06 },
} as const;

const NO_NEWCOMERS = { leaper: 0, screamer: 0, brute: 0, shielder: 0, rotter: 0 };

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
  if (isHoundRound(n)) return { walker: 0, runner: Math.round(total * 0.6), bloater: 0, armored: 0, spitter: 0, ...NO_NEWCOMERS };
  const runner = n >= 3 ? Math.floor(total * Math.min(HORDE.runnerShare, 0.08 * (n - 2))) : 0;
  const bloater = n >= 4 ? Math.floor(total * 0.07) : 0;
  const armored = n >= 8 ? Math.floor(total * 0.06) : 0;
  const spitter = n >= 6 ? Math.floor(total * 0.07) : 0;
  const newcomer = (kind: keyof typeof NEWCOMERS): number => (n >= NEWCOMERS[kind].from ? Math.max(1, Math.floor(total * NEWCOMERS[kind].share)) : 0);
  const fresh = { leaper: newcomer("leaper"), screamer: newcomer("screamer"), brute: newcomer("brute"), shielder: newcomer("shielder"), rotter: newcomer("rotter") };
  const others = runner + bloater + armored + spitter + fresh.leaper + fresh.screamer + fresh.brute + fresh.shielder + fresh.rotter;
  return { walker: Math.max(1, total - others), runner, bloater, armored, spitter, ...fresh };
}

export function spawnInterval(wave: number, players = 1): number {
  const { start, factor, min, lateMin, lateFrom } = HORDE.spawnDelay;
  return Math.max(wave > lateFrom ? lateMin : min, (start * factor ** Math.max(0, wave - 1)) / Math.max(1, Math.floor(players)));
}

export function waveQueue(wave: number, roll: () => number, players = 1): string[] {
  const mix = waveMix(wave, players);
  const queue: string[] = [
    ...Array<string>(mix.walker).fill("walker"),
    ...Array<string>(mix.runner).fill("runner"),
    ...Array<string>(mix.bloater).fill("bloater"),
    ...Array<string>(mix.armored).fill("armored"),
    ...Array<string>(mix.spitter).fill("spitter"),
    ...Array<string>(mix.leaper).fill("leaper"),
    ...Array<string>(mix.screamer).fill("screamer"),
    ...Array<string>(mix.brute).fill("brute"),
    ...Array<string>(mix.shielder).fill("shielder"),
    ...Array<string>(mix.rotter).fill("rotter"),
  ];
  for (let i = queue.length - 1; i > 0; i -= 1) {
    const j = Math.floor(roll() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  return queue;
}
