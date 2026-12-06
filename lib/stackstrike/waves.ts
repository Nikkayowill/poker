import { HORDE, PACE } from "./content";

/**
 * What each round sends in, after Call of Duty's solo zombies. The crowd is
 * 6, 8, 13, 18, 24, 27, 28, 28 and 29 for the first nine rounds and then
 * grows with the square of the round, as it does there. Health follows the same
 * shape at about half the size, since a top-down thumb cannot place a headshot
 * the way a controller can: a walker has 100 in round 1, 45 more every round up
 * to round 9, then 12% more every round. Every fifth round is a hound round: a
 * pack of sprinters, and the last one down drops Max Ammo. There is no difficulty
 * setting: the game gets harder by itself, round by round.
 */
export interface WaveMix {
  walker: number;
  runner: number;
  bloater: number;
  armored: number;
  spitter: number;
}

const OPENING_ROUNDS = [6, 8, 13, 18, 24, 27, 28, 28, 29];

/** How many zombies a round has for one player. */
function soloRoundSize(wave: number): number {
  const n = Math.max(1, Math.floor(wave));
  return n <= OPENING_ROUNDS.length ? OPENING_ROUNDS[n - 1] : 24 + Math.floor(0.09 * n * n);
}

/** How many zombies a round has: the solo crowd for every player in the run, so two players face double. */
export function roundSize(wave: number, players = 1): number {
  return soloRoundSize(wave) * Math.max(1, Math.floor(players));
}

/**
 * How many zombies may be alive at once. It grows with the party, but by half a player's worth each, since a
 * crowd twice the size on screen would be more than a phone can draw. The rest of the round waits its turn.
 */
export function crowdLimit(players = 1): number {
  return Math.round(HORDE.maxAlive * (1 + 0.5 * (Math.max(1, Math.floor(players)) - 1)));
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

/** How much faster than its kind a zombie walks in `wave`: 1 early on, then a few percent more each round up to a cap. */
export function roundPace(wave: number): number {
  const n = Math.max(1, Math.floor(wave));
  return 1 + Math.min(PACE.rampCap, Math.max(0, n - PACE.rampStart) * PACE.rampPerRound);
}

/** One zombie's own pace, a fixed share either side of its kind's, from its id: no dice, so a run replays the same. */
export function paceJitter(id: number): number {
  const slot = (Math.imul(id, 2654435761) >>> 0) % 1000;
  return 1 + (slot / 999 - 0.5) * 2 * PACE.jitter;
}

export function waveMix(wave: number, players = 1): WaveMix {
  const n = Math.max(1, Math.floor(wave));
  const total = Math.max(1, roundSize(n, players));
  if (isHoundRound(n)) return { walker: 0, runner: Math.round(total * 0.6), bloater: 0, armored: 0, spitter: 0 };
  const runner = n >= 3 ? Math.floor(total * Math.min(0.6, 0.08 * (n - 2))) : 0;
  const bloater = n >= 4 ? Math.floor(total * 0.07) : 0;
  const armored = n >= 8 ? Math.floor(total * 0.06) : 0;
  const spitter = n >= 6 ? Math.floor(total * 0.07) : 0;
  return { walker: Math.max(1, total - runner - bloater - armored - spitter), runner, bloater, armored, spitter };
}

/** Seconds between zombies coming into the yard: slow in round 1, quicker every round, and quicker again for each player so a bigger round does not drag. */
export function spawnInterval(wave: number, players = 1): number {
  const { start, factor, min } = HORDE.spawnDelay;
  return Math.max(min, (start * factor ** Math.max(0, wave - 1)) / Math.max(1, Math.floor(players)));
}

/** A shuffled list of zombie kinds for the round. */
export function waveQueue(wave: number, roll: () => number, players = 1): string[] {
  const mix = waveMix(wave, players);
  const queue: string[] = [
    ...Array<string>(mix.walker).fill("walker"),
    ...Array<string>(mix.runner).fill("runner"),
    ...Array<string>(mix.bloater).fill("bloater"),
    ...Array<string>(mix.armored).fill("armored"),
    ...Array<string>(mix.spitter).fill("spitter"),
  ];
  for (let i = queue.length - 1; i > 0; i -= 1) {
    const j = Math.floor(roll() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  return queue;
}
