import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ALL_SOUNDS,
  cuesFor,
  FADE_IN,
  FADE_OUT,
  CueLimiter,
  Groaner,
  PAIN_CHANCE,
  voiceRate,
  HEARING_RANGE,
  HUNT_HOLD,
  hearing,
  MUFFLE,
  MUSIC_TRACKS,
  MusicDirector,
  pick,
  playerStep,
  readStrain,
  voiceOf,
  SOUND_GROUPS,
  StepCounter,
  StreamGate,
  type CueContext,
  type MusicInput,
} from "./audio";
import { STORE_WEAPONS } from "./content";
import type { SimEvent } from "./types";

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

  it("has a gun sound and a reload for every weapon", () => {
    for (const id of STORE_WEAPONS.map((gun) => gun.id)) {
      expect(SOUND_GROUPS[`shot-${id}` as keyof typeof SOUND_GROUPS], id).toBeDefined();
      expect(ALL_SOUNDS, id).toContain(`reload-${id}`);
    }
  });

  it("makes an upgraded gun lower, louder and ringing, and a packed gun a fanfare", () => {
    const plain = cuesFor({ type: "shot", from: "player", player: 0, pos: { x: 0, y: 0 } }, ctx());
    const packed = cuesFor({ type: "shot", from: "player", player: 0, pos: { x: 0, y: 0 } }, ctx({ shot: { rate: 0.8, volume: 1.2 } }));
    expect(packed[0].rate).toBeLessThan(plain[0].rate);
    expect(packed[0].volume).toBeGreaterThan(plain[0].volume);
    expect(packed.length).toBeGreaterThan(plain.length);
    expect(cuesFor({ type: "pack", player: 0, pos: { x: 0, y: 0 }, name: "Dead Eye" }, ctx()).length).toBeGreaterThan(1);
    expect(cuesFor({ type: "perk", player: 0, pos: { x: 0, y: 0 }, perk: "tap", name: "Double Tap" }, ctx()).length).toBeGreaterThan(1);
    expect(cuesFor({ type: "power", pos: { x: 0, y: 0 } }, ctx()).length).toBeGreaterThan(1);
    expect(cuesFor({ type: "log", id: "a", title: "A", text: "b", first: true }, ctx()).length).toBe(1);
    expect(cuesFor({ type: "fuse", pos: { x: 0, y: 0 }, have: 1, of: 3 }, ctx()).length).toBeGreaterThan(1);
    expect(cuesFor({ type: "lockdown", seconds: 60 }, ctx()).length).toBeGreaterThan(1);
    expect(cuesFor({ type: "eggdone", pos: { x: 0, y: 0 } }, ctx()).length).toBeGreaterThan(1);
  });

  it("picks every take of a group across a range of rolls and never runs off the end", () => {
    const seen = new Set<string>();
    for (let roll = 0; roll < 1; roll += 0.01) seen.add(pick("shot-pistol", roll));
    expect(seen.size).toBe(SOUND_GROUPS["shot-pistol"].length);
    expect(pick("kill", 0.999999)).toBe("kill-2");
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
  it("fires the held gun, and racks a shotgun a moment later", () => {
    const shot: SimEvent = { type: "shot", from: "player", player: 0, pos: { x: 0, y: 0 } };
    expect(cuesFor(shot, ctx({ weaponId: "pistol" })).map((c) => c.name)[0]).toBe("shot-pistol-2");
    expect(cuesFor(shot, ctx({ weaponId: "smg" }))[0].name).toMatch(/^shot-smg/);
    const shotgun = cuesFor(shot, ctx({ weaponId: "shotgun" }));
    expect(shotgun[0].name).toBe("shot-shotgun-2");
    const rack = shotgun.find((c) => c.name === "shotgun-rack");
    expect(rack).toBeDefined();
    expect(rack!.delay).toBeGreaterThan(0.3);
  });

  it("makes the shotgun the loudest of your guns", () => {
    const shot: SimEvent = { type: "shot", from: "player", player: 0, pos: { x: 0, y: 0 } };
    const level = (weaponId: string) => cuesFor(shot, ctx({ weaponId }))[0].volume;
    expect(level("shotgun")).toBeGreaterThan(level("smg"));
    expect(level("smg")).toBeGreaterThanOrEqual(level("pistol"));
  });

  it("always plays the sound of being hit, but not a zombie hit from across the building", () => {
    expect(cuesFor({ type: "hit", pos: { x: 3000, y: 0 }, target: "player" }, ctx())[0].name).toMatch(/^hit-player/);
    expect(cuesFor({ type: "hit", pos: { x: 3000, y: 0 }, target: "enemy" }, ctx())).toEqual([]);
  });

  it("gives the boss's rise, roar, charge and fall, and the way out, each a sound of their own", () => {
    const at = { x: 0, y: 0 };
    const events: SimEvent[] = [
      { type: "bossrise", pos: at, title: "THE FOREMAN" },
      { type: "roar", pos: at },
      { type: "charge", pos: at, heading: 0 },
      { type: "slamwind", pos: at, radius: 150 },
      { type: "slam", pos: at, radius: 150 },
      { type: "bossdown", pos: at, title: "THE FOREMAN", last: true },
      { type: "won" },
    ];
    for (const event of events) expect(cuesFor(event, ctx()).length, event.type).toBeGreaterThan(0);
  });

  it("makes a roar low and keeps it audible even from across the map, since it matters", () => {
    const near = cuesFor({ type: "roar", pos: { x: 0, y: 0 } }, ctx());
    const far = cuesFor({ type: "roar", pos: { x: 3000, y: 0 } }, ctx());
    expect(near[0].rate ?? 1).toBeLessThan(0.7);
    expect(far[0].volume).toBeGreaterThanOrEqual(0.5);
  });

  it("sounds a low swell when a round starts, and a bell when it is survived", () => {
    expect(cuesFor({ type: "wave", number: 2 }, ctx()).map((c) => c.name)).toEqual(["round-start"]);
    expect(cuesFor({ type: "waveclear", number: 3 }, ctx()).map((c) => c.name)).toEqual(["round-end"]);
  });

  it("makes a barrel blast a deep boom that is still felt from across the building", () => {
    const near = cuesFor({ type: "barrel", pos: { x: -50, y: 0 } }, ctx())[0];
    const far = cuesFor({ type: "barrel", pos: { x: 5000, y: 0 } }, ctx())[0];
    expect(near.name).toMatch(/^shot-shotgun/);
    expect(near.rate).toBeLessThan(0.7);
    expect(far.volume).toBeGreaterThan(0);
    expect(far.volume).toBeLessThan(near.volume);
  });

  it("makes a nuke a deep shotgun boom", () => {
    const [boom] = cuesFor({ type: "nuke", pos: { x: 0, y: 0 } }, ctx());
    expect(boom.name).toMatch(/^shot-shotgun/);
    expect(boom.rate).toBeLessThan(0.7);
    expect(boom.volume).toBe(1);
  });

  it("gives every kind of event a sound or says why not", () => {
    const events: SimEvent[] = [
      { type: "shot", from: "player", player: 0, pos: { x: 0, y: 0 } },
      { type: "hit", pos: { x: 0, y: 0 }, target: "enemy" },
      { type: "wall", pos: { x: 10, y: 0 } },
      { type: "kill", by: 0, id: 1, pos: { x: 10, y: 0 }, defId: "walker", points: 100, how: "body" },
      { type: "reload", player: 0 },
      { type: "pickup", pos: { x: 0, y: 0 }, kind: "nuke" },
      { type: "pickup", pos: { x: 0, y: 0 }, kind: "instakill" },
      { type: "wave", number: 1 },
      { type: "nuke", pos: { x: 0, y: 0 } },
      { type: "maxammo" },
      { type: "carpenter" },
      { type: "board", pos: { x: 10, y: 0 }, kind: "tear" },
      { type: "board", pos: { x: 10, y: 0 }, kind: "gone" },
      { type: "board", pos: { x: 10, y: 0 }, kind: "fix" },
      { type: "buy", player: 0, pos: { x: 10, y: 0 }, what: "gun" },
      { type: "denied", player: 0, pos: { x: 10, y: 0 } },
      { type: "barrel", pos: { x: 0, y: 0 } },
      { type: "burst", pos: { x: 10, y: 0 }, radius: 110 },
      { type: "waveclear", number: 1 },
      { type: "dead" },
    ];
    for (const event of events) {
      const cues = cuesFor(event, ctx());
      expect(cues.length, event.type).toBeGreaterThan(0);
      for (const c of cues) {
        expect(ALL_SOUNDS).toContain(c.name);
        expect(c.volume).toBeGreaterThan(0);
        expect(c.volume).toBeLessThanOrEqual(1);
        expect(c.rate).toBeGreaterThan(0.5);
        expect(c.rate).toBeLessThan(1.4);
      }
    }
  });

  it("plays a power-up pickup as the big chime", () => {
    expect(cuesFor({ type: "pickup", pos: { x: 0, y: 0 }, kind: "nuke" }, ctx())[0].name).toBe("pickup-main");
    expect(cuesFor({ type: "pickup", pos: { x: 0, y: 0 }, kind: "instakill" }, ctx())[0].name).toBe("pickup-main");
  });

  it("hears boards torn off a far window faintly or not at all, but always hears its own rebuilding", () => {
    expect(cuesFor({ type: "board", pos: { x: 5000, y: 0 }, kind: "tear" }, ctx())).toEqual([]);
    expect(cuesFor({ type: "board", pos: { x: 5000, y: 0 }, kind: "fix" }, ctx()).length).toBeGreaterThan(0);
    expect(cuesFor({ type: "board", pos: { x: 100, y: 0 }, kind: "tear" }, ctx()).length).toBeGreaterThan(0);
  });

  it("clicks when a purchase is refused", () => {
    expect(cuesFor({ type: "denied", player: 0, pos: { x: 0, y: 0 } }, ctx())[0].name).toBe("empty-click");
  });
});

describe("the guns that are not firearms", () => {
  const shot: SimEvent = { type: "shot", from: "player", player: 0, pos: { x: 0, y: 0 } };
  const special = { rate: 1, volume: 1 };

  it("sound like themselves, never like a bullet, with no echo off the barn and no ping", () => {
    for (const [weaponId, group] of [["laserbeamer", "beam-fire"], ["mrfreeze", "ice-fire"], ["flamethrower", "flame-fire"]] as const) {
      const cues = cuesFor(shot, ctx({ weaponId, shot: special, ammo: { left: 1, size: 100 } }));
      expect(cues, weaponId).toHaveLength(1);
      expect((SOUND_GROUPS[group] as readonly string[]).includes(cues[0].name), weaponId).toBe(true);
    }
  });

  it("a firearm still gets its echo and the others are not touched", () => {
    expect(cuesFor(shot, ctx({ weaponId: "pistol" })).length).toBeGreaterThan(1);
  });

  it("the laser says so when it overheats, with a sound of its own", () => {
    expect(cuesFor({ type: "overheat" }, ctx({ weaponId: "laserbeamer" })).map((cue) => cue.name)).toEqual(["beam-overheat"]);
  });

  it("the flame and ice guns refill from a tank, not a magazine", () => {
    for (const weaponId of ["flamethrower", "mrfreeze"]) {
      expect(cuesFor({ type: "reload", player: 0 }, ctx({ weaponId })).map((cue) => cue.name), weaponId).toEqual(["tank-refill"]);
    }
  });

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

  it("keeps your own steps quiet and soft", () => {
    const step = playerStep(() => 0.4);
    expect(step.name).toMatch(/^step-soft/);
    expect(step.volume).toBeLessThan(0.6);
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

  it("brings a heartbeat in as the player gets hurt, and speeds it up", () => {
    const quiet = run(new MusicDirector(), 5, calm);
    expect(quiet.heartSlow).toBe(0);
    expect(quiet.heartFast).toBe(0);
    const wary = run(new MusicDirector(), 5, { ...calm, strain: 0.4 });
    expect(wary.heartSlow).toBeGreaterThan(0.3);
    const nearly = run(new MusicDirector(), 5, { ...calm, strain: 0.97 });
    expect(nearly.heartFast).toBeGreaterThan(0.5);
    expect(nearly.heartSlow).toBeLessThan(wary.heartSlow);
  });

  it("dips the music when the run ends, and stops the heart", () => {
    const dead = run(new MusicDirector(), 6, { hunted: true, strain: 1, ending: "dead" });
    expect(dead.fight).toBeLessThan(0.2);
    expect(dead.heartFast).toBe(0);
    expect(dead.heartSlow).toBe(0);
  });

  it("lets the calm track carry on when the player gets out, with no fight music or heartbeat", () => {
    const won = run(new MusicDirector(), 6, { hunted: false, strain: 0.8, ending: "won" });
    expect(won.calm).toBeGreaterThan(0.5);
    expect(won.fight).toBe(0);
    expect(won.heartFast).toBe(0);
    expect(won.heartSlow).toBe(0);
  });

  it("only ever asks for levels from 0 to 1", () => {
    const director = new MusicDirector();
    for (let i = 0; i < 600; i += 1) {
      const mix = director.update(1 / 30, { hunted: i % 90 < 30, strain: (i % 70) / 70, ending: "none" });
      for (const value of Object.values(mix)) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
    }
  });

  it("reads how hurt the player is", () => {
    expect(readStrain(100, 100)).toBe(0);
    expect(readStrain(25, 100)).toBeCloseTo(0.75);
    expect(readStrain(0, 100)).toBe(1);
    expect(readStrain(150, 100)).toBe(0);
    expect(readStrain(10, 0)).toBe(0);
  });
});

describe("the dead", () => {
  it("growls or snarls as one rears back to bite, so the bite is heard coming", () => {
    const names = cuesFor({ type: "bitewind", id: 1, defId: "walker", pos: { x: 10, y: 0 }, angle: 0, seconds: 0.3 }, ctx()).map((c) => c.name);
    expect(names.some((n) => n.startsWith("zombie-groan") || n.startsWith("zombie-snarl"))).toBe(true);
  });

  it("gives each zombie a voice of its own that stays the same", () => {
    const pitches = new Set(Array.from({ length: 30 }, (_, id) => voiceOf(id).pitch));
    expect(pitches.size).toBeGreaterThan(20);
    expect(voiceOf(7)).toEqual(voiceOf(7));
    expect(voiceOf(undefined).pitch).toBe(1);
    for (let id = 0; id < 200; id += 1) {
      expect(voiceOf(id).pitch).toBeGreaterThanOrEqual(0.86);
      expect(voiceOf(id).pitch).toBeLessThanOrEqual(1.14);
    }
  });

  it("pitches the same zombie's cry the same way each time it is hit", () => {
    const cry = (roll: number) => cuesFor({ type: "hit", pos: { x: 100, y: 0 }, target: "enemy", id: 4 }, ctx({ roll: () => roll })).find((c) => c.name.startsWith("zombie-pain"))?.rate ?? 0;
    expect(Math.abs(cry(0.1) - cry(0.2))).toBeLessThan(0.02);
    const other = cuesFor({ type: "hit", pos: { x: 100, y: 0 }, target: "enemy", id: 5 }, ctx({ roll: () => 0.1 })).find((c) => c.name.startsWith("zombie-pain"))?.rate ?? 0;
    expect(Math.abs(cry(0.1) - other)).toBeGreaterThan(0.02);
  });

  it("makes a bullet that lands sound wet, and cries out more often for a shot to the head", () => {
    const hit = (precision: boolean, roll: number) => cuesFor({ type: "hit", pos: { x: 100, y: 0 }, target: "enemy", precision }, ctx({ roll: () => roll })).map((c) => c.name);
    expect(hit(false, 0.5).some((n) => n.startsWith("gore"))).toBe(true);
    expect(hit(false, PAIN_CHANCE + 0.1).some((n) => n.startsWith("zombie-pain"))).toBe(false);
    expect(hit(true, PAIN_CHANCE + 0.1).some((n) => n.startsWith("zombie-pain"))).toBe(true);
  });

  it("makes the knife swish through the air, and thud into a zombie when it lands", () => {
    const miss = cuesFor({ type: "melee", player: 0, pos: { x: 0, y: 0 }, aim: 0, hit: false }, ctx()).map((c) => c.name);
    expect(miss).toHaveLength(1);
    expect(miss[0]).toMatch(/^knife-swing/);
    const landed = cuesFor({ type: "melee", player: 0, pos: { x: 0, y: 0 }, aim: 0, hit: true }, ctx());
    expect(landed.map((c) => c.name).some((n) => n.startsWith("knife-hit"))).toBe(true);
    expect(landed.find((c) => c.name.startsWith("knife-hit"))?.delay).toBeGreaterThan(0);
    for (const cue of [...landed, ...cuesFor({ type: "melee", player: 0, pos: { x: 0, y: 0 }, aim: 0, hit: false }, ctx())]) expect(cue.name).not.toBe("swap");
  });

  it("leaves the wet sound to the hit, so a kill in the same frame is not cut short by the limiter", () => {
    const kill = cuesFor({ type: "kill", by: 0, id: 1, pos: { x: 100, y: 0 }, defId: "walker", points: 60, how: "body" }, ctx());
    expect(kill.some((c) => c.name.startsWith("gore"))).toBe(false);
  });

  it("is silent for a zombie that rears back too far away to hear", () => {
    expect(cuesFor({ type: "bitewind", id: 1, defId: "walker", pos: { x: 99999, y: 0 }, angle: 0, seconds: 0.3 }, ctx())).toEqual([]);
  });

  it("makes no sound of its own when a bite comes down: the hit does that", () => {
    expect(cuesFor({ type: "bite", id: 1, pos: { x: 0, y: 0 }, angle: 0, hit: false }, ctx())).toEqual([]);
  });

  it("snarls when one bites you, on top of the hit", () => {
    const names = cuesFor({ type: "hit", pos: { x: 0, y: 0 }, target: "player" }, ctx()).map((c) => c.name);
    expect(names[0]).toMatch(/^hit-player/);
    expect(names.some((n) => n.startsWith("zombie-snarl"))).toBe(true);
  });

  it("cries out for some bullets that land and not all of them", () => {
    const hit = (roll: number) => cuesFor({ type: "hit", pos: { x: 100, y: 0 }, target: "enemy" }, ctx({ roll: () => roll })).map((c) => c.name);
    expect(hit(PAIN_CHANCE - 0.01).some((n) => n.startsWith("zombie-pain"))).toBe(true);
    expect(hit(PAIN_CHANCE + 0.2).some((n) => n.startsWith("zombie-pain"))).toBe(false);
  });

  it("gives a kill a last breath pitched to the zombie's size, and nothing when it is out of earshot", () => {
    const die = (defId: string, x = 100) => cuesFor({ type: "kill", by: 0, id: 1, pos: { x, y: 0 }, defId, points: 60, how: "body" }, ctx()).find((c) => c.name.startsWith("zombie-die"));
    expect(die("bloater")?.rate).toBeLessThan(die("walker")?.rate ?? 0);
    expect(die("runner")?.rate).toBeGreaterThan(die("walker")?.rate ?? 99);
    expect(die("walker", HEARING_RANGE + 50)).toBeUndefined();
    expect(voiceRate("something-new")).toBe(1);
  });

  it("makes boards crack when torn and knock when put back", () => {
    const board = (kind: "tear" | "fix" | "gone") => cuesFor({ type: "board", pos: { x: 100, y: 0 }, kind }, ctx()).map((c) => c.name);
    expect(board("fix")[0]).toMatch(/^plank-knock/);
    expect(board("tear")[0]).toMatch(/^plank-crack/);
    expect(board("gone")[0]).toMatch(/^plank-crack/);
  });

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
