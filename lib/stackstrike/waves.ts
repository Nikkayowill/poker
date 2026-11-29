import { HORDE } from "./content";

/**
 * What each round sends in, after Call of Duty's solo zombies. The crowd is
 * 6, 8, 13, 18, 24, 27, 28, 28 and 29 for the first nine rounds and then
 * grows with the square of the round, as it does there. Health follows the same
 * shape at about half the size, since a top-down thumb cannot place a headshot
 * the way a controller can: a walker has 100 in round 1, 45 more every round up
 * to round 9, then 12% more every round. Every fifth round is a hound round: a
 * pack of sprinters, and the last one down drops Max Ammo. `horde` is the
 * difficulty's crowd size.
 */
export interface WaveMix {
  walker: number;
  runner: number;
  bloater: number;
  armored: number;
}

const OPENING_ROUNDS = [6, 8, 13, 18, 24, 27, 28, 28, 29];

/** How many zombies a round has before the difficulty scales it. */
export function roundSize(wave: number): number {
  const n = Math.max(1, Math.floor(wave));
  return n <= OPENING_ROUNDS.length ? OPENING_ROUNDS[n - 1] : 24 + Math.floor(0.09 * n * n);
}

export function isHoundRound(wave: number): boolean {
  return wave > 0 && wave % HORDE.houndEvery === 0;
}

/** Health of a walker in `wave`: 100, 145, 190 ... 460 in round 9, then 12% more a round. */
function walkerHealth(wave: number): number {
  return wave <= 9 ? 100 + 45 * (wave - 1) : 460 * 1.12 ** (wave - 9);
}

/** Health of a zombie in `wave`, as a multiple of its round 1 health. */
export function roundHealth(wave: number): number {
  const n = Math.max(1, Math.floor(wave));
  return walkerHealth(n) / 100;
}

export function waveMix(wave: number, horde: number): WaveMix {
  const n = Math.max(1, Math.floor(wave));
  const total = Math.max(1, Math.round(roundSize(n) * horde));
  if (isHoundRound(n)) return { walker: 0, runner: Math.round(total * 0.6), bloater: 0, armored: 0 };
  const runner = n >= 3 ? Math.floor(total * Math.min(0.6, 0.08 * (n - 2))) : 0;
  const bloater = n >= 4 ? Math.floor(total * 0.07) : 0;
  const armored = n >= 8 ? Math.floor(total * 0.06) : 0;
  return { walker: Math.max(1, total - runner - bloater - armored), runner, bloater, armored };
}

/** Seconds between zombies coming into the yard: slow in round 1, quicker every round. */
export function spawnInterval(wave: number): number {
  const { start, factor, min } = HORDE.spawnDelay;
  return Math.max(min, start * factor ** Math.max(0, wave - 1));
}

/** A shuffled list of zombie kinds for the round. */
export function waveQueue(wave: number, horde: number, roll: () => number): string[] {
  const mix = waveMix(wave, horde);
  const queue: string[] = [
    ...Array<string>(mix.walker).fill("walker"),
    ...Array<string>(mix.runner).fill("runner"),
    ...Array<string>(mix.bloater).fill("bloater"),
    ...Array<string>(mix.armored).fill("armored"),
  ];
  for (let i = queue.length - 1; i > 0; i -= 1) {
    const j = Math.floor(roll() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  return queue;
}
