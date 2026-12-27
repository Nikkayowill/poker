import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALL_SOUNDS, cuesFor, FADE_IN, FADE_OUT, CueLimiter, Groaner, HEARING_RANGE, HUNT_HOLD, hearing, MUFFLE, MUSIC_TRACKS, MusicDirector, StepCounter, StreamGate, type CueContext, type MusicInput } from "./audio";

const walkers = (count: number, at = 200) => Array.from({ length: count }, (_, i) => ({ pos: { x: at + i * 10, y: 0 }, defId: "walker" }));

const ctx = (over: Partial<CueContext> = {}): CueContext => ({
  weaponId: "pistol",
  listener: { x: 0, y: 0 },
  blocked: () => false,
  roll: () => 0.5,
  ...over,
});

describe("the sound files", () => {
  it("has a file for every sound the code can ask for, and no unlisted ones", () => {
    const manifest = JSON.parse(readFileSync("public/stackstrike/audio/manifest.json", "utf8")) as { sfx: string[]; music: string[] };
    expect([...manifest.sfx].sort()).toEqual([...ALL_SOUNDS].sort());
    expect([...manifest.music].sort()).toEqual([...MUSIC_TRACKS].sort());
    for (const name of ALL_SOUNDS) expect(existsSync(`public/stackstrike/audio/${name}.wav`), name).toBe(true);
    for (const name of MUSIC_TRACKS) expect(existsSync(`public/stackstrike/audio/${name}.mp3`), name).toBe(true);
  });
});

describe("hearing", () => {
  it("is loudest close up and silent past the range", () => {
    const here = { x: 0, y: 0 };
    expect(hearing(here, { x: 0, y: 0 }, false).gain).toBe(1);
    expect(hearing(here, { x: 300, y: 0 }, false).gain).toBeGreaterThan(hearing(here, { x: 600, y: 0 }, false).gain);
    expect(hearing(here, { x: HEARING_RANGE + 1, y: 0 }, false).gain).toBe(0);
  });

  it("muffles a sound behind a wall", () => {
    const open = hearing({ x: 0, y: 0 }, { x: 200, y: 0 }, false).gain;
    expect(hearing({ x: 0, y: 0 }, { x: 200, y: 0 }, true).gain).toBeCloseTo(open * MUFFLE);
  });

  it("puts a sound on the side it comes from", () => {
    expect(hearing({ x: 0, y: 0 }, { x: -300, y: 0 }, false).pan).toBeLessThan(-0.3);
    expect(hearing({ x: 0, y: 0 }, { x: 300, y: 0 }, false).pan).toBeGreaterThan(0.3);
    expect(Math.abs(hearing({ x: 0, y: 0 }, { x: 5000, y: 0 }, false).pan)).toBeLessThanOrEqual(0.75);
  });
});

describe("what an event sounds like", () => {
  it("always plays the sound of being hit, but not a zombie hit from across the building", () => {
    expect(cuesFor({ type: "hit", pos: { x: 3000, y: 0 }, target: "player" }, ctx())[0].name).toMatch(/^hit-player/);
    expect(cuesFor({ type: "hit", pos: { x: 3000, y: 0 }, target: "enemy" }, ctx())).toEqual([]);
  });
});

describe("the guns that are not firearms", () => {
  it("let one shot sound through per beat while the trigger is held, and every shot of any other gun", () => {
    const gate = new StreamGate();
    const heard = [0, 0.03, 0.06, 0.09, 0.12, 0.15, 0.18, 0.21].filter((time) => gate.allows("laserbeamer", time));
    expect(heard).toEqual([0, 0.12]);
    const other = new StreamGate();
    expect([0, 0.01, 0.02].every((time) => other.allows("pistol", time))).toBe(true);
  });
});

describe("footsteps", () => {
  it("counts a step each stride, carrying the remainder", () => {
    const steps = new StepCounter(40);
    expect(steps.advance(30)).toBe(0);
    expect(steps.advance(30)).toBe(1);
    expect(steps.advance(100)).toBe(3);
    expect(steps.advance(0.5)).toBe(0);
    steps.reset();
    expect(steps.advance(39)).toBe(0);
  });
});

describe("the music", () => {
  const calm: MusicInput = { hunted: false, strain: 0, ending: "none" };
  const run = (director: MusicDirector, seconds: number, input: MusicInput) => {
    let mix = director.update(0, input);
    for (let t = 0; t < seconds; t += 1 / 30) mix = director.update(1 / 30, input);
    return mix;
  };

  it("starts silent and brings the calm track in", () => {
    const director = new MusicDirector();
    expect(director.update(0, calm).calm).toBe(0);
    const mix = run(director, FADE_IN + 0.2, calm);
    expect(mix.calm).toBe(1);
    expect(mix.fight).toBe(0);
  });

  it("swaps to the fight track while a wave is on, and holds it a while after", () => {
    const director = new MusicDirector();
    run(director, 3, calm);
    const chased = run(director, FADE_OUT + 0.3, { ...calm, hunted: true });
    expect(chased.fight).toBe(1);
    expect(chased.calm).toBe(0);
    const justAfter = run(director, HUNT_HOLD - 1, calm);
    expect(justAfter.fight).toBeGreaterThan(0.9);
    const later = run(director, 8, calm);
    expect(later.fight).toBe(0);
    expect(later.calm).toBe(1);
  });

  it("does not drop the fight track for a one-second lull", () => {
    const director = new MusicDirector();
    run(director, 3, { ...calm, hunted: true });
    run(director, 1, calm);
    const back = run(director, 2, { ...calm, hunted: true });
    expect(back.fight).toBe(1);
  });

  it("dips the music when the run ends, and stops the heart", () => {
    const dead = run(new MusicDirector(), 6, { hunted: true, strain: 1, ending: "dead" });
    expect(dead.fight).toBeLessThan(0.2);
    expect(dead.heartFast).toBe(0);
    expect(dead.heartSlow).toBe(0);
  });
});

describe("the dead", () => {
  it("groans now and then, from the zombie that made it, and never when none are near", () => {
    const groaner = new Groaner();
    const heard: string[] = [];
    for (let t = 0; t < 30; t += 0.1) heard.push(...groaner.update(0.1, walkers(3), ctx({ roll: Math.random })).map((c) => c.name));
    expect(heard.length).toBeGreaterThan(3);
    expect(heard.every((n) => n.startsWith("zombie-groan"))).toBe(true);

    const quiet = new Groaner();
    let count = 0;
    for (let t = 0; t < 30; t += 0.1) count += quiet.update(0.1, walkers(3, HEARING_RANGE + 500), ctx({ roll: Math.random })).length;
    expect(count).toBe(0);
  });

  it("groans more often in a crowd, but never faster than a few a second", () => {
    const count = (n: number) => {
      const groaner = new Groaner();
      let total = 0;
      for (let t = 0; t < 60; t += 0.05) total += groaner.update(0.05, walkers(n), ctx({ roll: () => 0.5 })).length;
      return total;
    };
    expect(count(12)).toBeGreaterThan(count(1));
    expect(count(40)).toBeLessThanOrEqual(60 / 0.7 + 1);
  });

  it("keeps a spray of fire from turning one cry into a buzz", () => {
    const limiter = new CueLimiter();
    expect(limiter.allow("zombie-pain-1", 1)).toBe(true);
    expect(limiter.allow("zombie-pain-3", 1.05)).toBe(false);
    expect(limiter.allow("zombie-pain-3", 1.3)).toBe(true);
    expect(limiter.allow("shot-smg-1", 1.3)).toBe(true);
    expect(limiter.allow("shot-smg-1", 1.3)).toBe(true);
  });
});
