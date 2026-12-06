import { describe, expect, it } from "vitest";
import { ENEMIES, HORDE, OPERATORS, PACE } from "./content";
import { crowdLimit, isHoundRound, paceJitter, roundDamage, roundHealth, roundPace, roundSize, spawnInterval, waveMix, waveQueue } from "./waves";

describe("round health", () => {
  it("gives a walker 100 in round 1, 45 more each round to round 9, then 12% more each round", () => {
    expect([1, 2, 3, 9].map((n) => Math.round(roundHealth(n) * 100))).toEqual([100, 145, 190, 460]);
    expect(Math.round(roundHealth(10) * 100)).toBe(515);
    expect(Math.round(roundHealth(15) * 100)).toBe(908);
  });

  it("stays well under Call of Duty's health, which assumes headshots", () => {
    for (const n of [5, 10, 15, 20]) expect(roundHealth(n) * 100).toBeLessThan(((n <= 9 ? 150 + 100 * (n - 1) : 950 * 1.1 ** (n - 9)) * 3) / 4);
  });

  it("slows to 7% a round after round 20, so round 45 is under 9000 and not 27000", () => {
    expect(Math.round(roundHealth(20) * 100)).toBe(1600);
    expect(roundHealth(21) / roundHealth(20)).toBeCloseTo(1.07);
    expect(roundHealth(45) * 100).toBeGreaterThan(8000);
    expect(roundHealth(45) * 100).toBeLessThan(9000);
  });

  it("only ever goes up", () => {
    for (let n = 1; n < 40; n += 1) expect(roundHealth(n + 1)).toBeGreaterThan(roundHealth(n));
  });
});

describe("round size", () => {
  it("doubles for two players, triples for three and so on, so round 19 is over a hundred for two", () => {
    expect(roundSize(19)).toBe(56);
    expect(roundSize(19, 2)).toBe(112);
    expect(roundSize(19, 3)).toBe(168);
    expect(roundSize(19, 4)).toBe(224);
    expect(roundSize(1, 2)).toBe(12);
  });

  it("gives a party the same mix of kinds, scaled, and a queue as long as the round", () => {
    const mix = waveMix(19, 2);
    expect(Object.values(mix).reduce((sum, count) => sum + count, 0)).toBe(112);
    expect(waveQueue(19, () => 0.5, 2)).toHaveLength(112);
  });

  it("lets a party have more zombies alive at once, but by half a player each", () => {
    expect([1, 2, 3, 4].map((n) => crowdLimit(n))).toEqual([24, 36, 48, 60]);
  });

  it("sends zombies in faster for a bigger party, down to the same floor", () => {
    expect(spawnInterval(1, 2)).toBeCloseTo(spawnInterval(1) / 2);
    expect(spawnInterval(30, 4)).toBe(HORDE.spawnDelay.min);
    expect(spawnInterval(40, 4)).toBe(HORDE.spawnDelay.lateMin);
  });

  it("follows Call of Duty's solo crowd: 6, 8, 13, 18, 24, 27, 28, 28, 29 and then the square of the round", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => roundSize(n))).toEqual([6, 8, 13, 18, 24, 27, 28, 28, 29]);
    expect([10, 12, 15, 20].map((n) => roundSize(n))).toEqual([33, 36, 44, 60]);
  });

  it("never shrinks", () => {
    for (let n = 1; n < 40; n += 1) expect(roundSize(n + 1)).toBeGreaterThanOrEqual(roundSize(n));
  });

  it("brings a bigger crowd as the rounds go on", () => {
    const total = (wave: number) => Object.values(waveMix(wave)).reduce((sum, n) => sum + n, 0);
    expect(total(1)).toBeLessThan(total(4));
    expect(total(4)).toBeLessThan(total(9));
  });
});

describe("how hard they bite", () => {
  it("is the plain bite to round 9, then 3% more a round up to 60% more", () => {
    expect([1, 5, 9].map(roundDamage)).toEqual([1, 1, 1]);
    expect(roundDamage(10)).toBeCloseTo(1.03);
    expect(roundDamage(19)).toBeCloseTo(1.3);
    expect(roundDamage(29)).toBeCloseTo(1.6);
    expect(roundDamage(45)).toBeCloseTo(1.6);
  });
});

describe("what comes in", () => {
  it("never lets runners be more than their share of an ordinary round", () => {
    for (const n of [12, 19, 23, 31, 44]) {
      const mix = waveMix(n);
      const total = Object.values(mix).reduce((sum, count) => sum + count, 0);
      expect(mix.runner / total, `round ${n}`).toBeLessThanOrEqual(HORDE.runnerShare + 0.01);
    }
  });

  it("is all walkers at first, then runners from round 3, bloaters from 4 and riot zombies from 8", () => {
    expect(waveMix(1)).toEqual({ walker: 6, runner: 0, bloater: 0, armored: 0, spitter: 0, leaper: 0, screamer: 0, brute: 0, shielder: 0, rotter: 0 });
    expect(waveMix(3).runner).toBeGreaterThan(0);
    expect(waveMix(3).bloater).toBe(0);
    expect(waveMix(4).bloater).toBeGreaterThan(0);
    expect(waveMix(7).armored).toBe(0);
    expect(waveMix(8).armored).toBeGreaterThan(0);
    expect(waveMix(5).spitter).toBe(0);
    expect(waveMix(6).spitter).toBeGreaterThan(0);
  });

  it("brings the new kinds in on their rounds: leapers at 12, screamers 14, brutes 16, shield cops 21, rotters 24", () => {
    const first = (kind: "leaper" | "screamer" | "brute" | "shielder" | "rotter") => [...Array(45).keys()].map((n) => n + 1).find((n) => !isHoundRound(n) && waveMix(n)[kind] > 0);
    expect([first("leaper"), first("screamer"), first("brute"), first("shielder"), first("rotter")]).toEqual([12, 14, 16, 21, 24]);
    const late = waveMix(23);
    expect(late.walker).toBeGreaterThan(0);
    expect(late.runner / roundSize(23)).toBeLessThanOrEqual(HORDE.runnerShare + 0.01);
  });

  it("makes every fifth round a hound round of nothing but sprinters", () => {
    expect(isHoundRound(HORDE.houndEvery)).toBe(true);
    expect(isHoundRound(HORDE.houndEvery * 2)).toBe(true);
    expect(isHoundRound(4)).toBe(false);
    const mix = waveMix(HORDE.houndEvery);
    expect(mix.walker + mix.bloater + mix.armored).toBe(0);
    expect(mix.runner).toBeGreaterThan(0);
  });
});

describe("the pace", () => {
  it("starts relaxed, speeds up every round and then holds", () => {
    expect(spawnInterval(1)).toBeCloseTo(HORDE.spawnDelay.start);
    expect(spawnInterval(5)).toBeLessThan(spawnInterval(2));
    expect(spawnInterval(60)).toBe(HORDE.spawnDelay.lateMin);
  });
});

describe("the queue", () => {
  it("holds exactly the mix, shuffled", () => {
    for (const wave of [1, 4, 8, 10, 12, 16, 23, 30]) {
      const mix = waveMix(wave);
      const queue = waveQueue(wave, () => 0.37);
      expect(queue).toHaveLength(Object.values(mix).reduce((sum, count) => sum + count, 0));
      for (const kind of ["walker", "runner", "bloater", "armored", "spitter", "leaper", "screamer", "brute", "shielder", "rotter"] as const) expect(queue.filter((entry) => entry === kind)).toHaveLength(mix[kind]);
    }
  });

  it("is mixed up, not sorted by kind", () => {
    let n = 0;
    const roll = () => {
      n = (n * 7 + 3) % 11;
      return n / 11;
    };
    const queue = waveQueue(8, roll);
    expect(queue.slice(0, 10).some((kind) => kind !== queue[0])).toBe(true);
  });
});

describe("the pace of the dead", () => {
  it("is flat early, climbs a little each round and stops at the cap", () => {
    expect(roundPace(1)).toBe(1);
    expect(roundPace(PACE.rampStart)).toBe(1);
    expect(roundPace(PACE.rampStart + 2)).toBeCloseTo(1 + 2 * PACE.rampPerRound);
    expect(roundPace(200)).toBeCloseTo(1 + PACE.rampCap);
  });

  it("never lets even the fastest zombie catch a walking player", () => {
    const fastest = Math.max(...Object.values(ENEMIES).filter((def) => !def.boss).map((def) => def.moveSpeed));
    expect(fastest * roundPace(200) * (1 + PACE.jitter)).toBeLessThan(OPERATORS.vanguard.moveSpeed);
  });

  it("gives each zombie a fixed share either side of its kind, and spreads a crowd out", () => {
    const paces = Array.from({ length: 200 }, (_, id) => paceJitter(id + 1));
    expect(Math.min(...paces)).toBeGreaterThanOrEqual(1 - PACE.jitter - 1e-9);
    expect(Math.max(...paces)).toBeLessThanOrEqual(1 + PACE.jitter + 1e-9);
    expect(paceJitter(7)).toBe(paceJitter(7));
    expect(new Set(paces.map((pace) => pace.toFixed(3))).size).toBeGreaterThan(50);
  });
});
