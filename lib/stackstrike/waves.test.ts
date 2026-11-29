import { describe, expect, it } from "vitest";
import { HORDE } from "./content";
import { isHoundRound, roundHealth, roundSize, spawnInterval, waveMix, waveQueue } from "./waves";

describe("round health", () => {
  it("gives a walker 100 in round 1, 45 more each round to round 9, then 12% more each round", () => {
    expect([1, 2, 3, 9].map((n) => Math.round(roundHealth(n) * 100))).toEqual([100, 145, 190, 460]);
    expect(Math.round(roundHealth(10) * 100)).toBe(515);
    expect(Math.round(roundHealth(15) * 100)).toBe(908);
  });

  it("stays well under Call of Duty's health, which assumes headshots", () => {
    for (const n of [5, 10, 15, 20]) expect(roundHealth(n) * 100).toBeLessThan(((n <= 9 ? 150 + 100 * (n - 1) : 950 * 1.1 ** (n - 9)) * 3) / 4);
  });

  it("only ever goes up", () => {
    for (let n = 1; n < 40; n += 1) expect(roundHealth(n + 1)).toBeGreaterThan(roundHealth(n));
  });
});

describe("round size", () => {
  it("follows Call of Duty's solo crowd: 6, 8, 13, 18, 24, 27, 28, 28, 29 and then the square of the round", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].map(roundSize)).toEqual([6, 8, 13, 18, 24, 27, 28, 28, 29]);
    expect([10, 12, 15, 20].map(roundSize)).toEqual([33, 36, 44, 60]);
  });

  it("never shrinks", () => {
    for (let n = 1; n < 40; n += 1) expect(roundSize(n + 1)).toBeGreaterThanOrEqual(roundSize(n));
  });

  it("scales with the difficulty's crowd", () => {
    const total = (horde: number) => Object.values(waveMix(7, horde)).reduce((sum, n) => sum + n, 0);
    expect(total(0.8)).toBeLessThan(total(1));
    expect(total(1)).toBeLessThan(total(1.25));
  });
});

describe("what comes in", () => {
  it("is all walkers at first, then runners from round 3, bloaters from 4 and riot zombies from 8", () => {
    expect(waveMix(1, 1)).toEqual({ walker: 6, runner: 0, bloater: 0, armored: 0 });
    expect(waveMix(3, 1).runner).toBeGreaterThan(0);
    expect(waveMix(3, 1).bloater).toBe(0);
    expect(waveMix(4, 1).bloater).toBeGreaterThan(0);
    expect(waveMix(7, 1).armored).toBe(0);
    expect(waveMix(8, 1).armored).toBeGreaterThan(0);
  });

  it("makes every fifth round a hound round of nothing but sprinters", () => {
    expect(isHoundRound(HORDE.houndEvery)).toBe(true);
    expect(isHoundRound(HORDE.houndEvery * 2)).toBe(true);
    expect(isHoundRound(4)).toBe(false);
    const mix = waveMix(HORDE.houndEvery, 1);
    expect(mix.walker + mix.bloater + mix.armored).toBe(0);
    expect(mix.runner).toBeGreaterThan(0);
  });
});

describe("the pace", () => {
  it("starts relaxed, speeds up every round and then holds", () => {
    expect(spawnInterval(1)).toBeCloseTo(HORDE.spawnDelay.start);
    expect(spawnInterval(5)).toBeLessThan(spawnInterval(2));
    expect(spawnInterval(60)).toBe(HORDE.spawnDelay.min);
  });
});

describe("the queue", () => {
  it("holds exactly the mix, shuffled", () => {
    for (const wave of [1, 4, 8, 10]) {
      const mix = waveMix(wave, 1);
      const queue = waveQueue(wave, 1, () => 0.37);
      expect(queue).toHaveLength(mix.walker + mix.runner + mix.bloater + mix.armored);
      for (const kind of ["walker", "runner", "bloater", "armored"] as const) expect(queue.filter((entry) => entry === kind)).toHaveLength(mix[kind]);
    }
  });

  it("is mixed up, not sorted by kind", () => {
    let n = 0;
    const roll = () => {
      n = (n * 7 + 3) % 11;
      return n / 11;
    };
    const queue = waveQueue(8, 1, roll);
    expect(queue.slice(0, 10).some((kind) => kind !== queue[0])).toBe(true);
  });
});
