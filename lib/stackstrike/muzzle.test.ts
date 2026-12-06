import { describe, expect, it } from "vitest";
import { ENEMIES, STORE_WEAPONS, WEAPONS } from "./content";
import { holdPose, PUMP, RECOIL, RECOIL_ATTACK, SWAP_RAISE } from "./hold";
import { muzzleAt } from "./people";
import { CueLimiter, cuesFor, drawCues, landingCues, type CueContext } from "./audio";
import { addKick, debrisAlpha, dropMagazine, ejectCasing, HELD_HEIGHT, KICK_LIMIT, settleKick, SMOKE, smokePuffs, stepDebris, stepPuff, tracer } from "./gunfx";
import { reloadTimeline, SEAT_AT } from "./reload";
import { createState, NO_INPUT, step, STEP_SECONDS } from "./sim";
import type { Arena, EnemyState, SimState } from "./types";

function field(over: Partial<Arena> = {}): Arena {
  return { width: 1000, height: 1000, walls: [], rooms: [], props: [], spawns: [{ x: 900, y: 900 }], playerSpawn: { x: 100, y: 500 }, ...over };
}

function zombieAt(state: SimState, x: number, y: number): EnemyState {
  const def = ENEMIES.walker;
  state.wave.breakLeft = 1e9;
  const enemy: EnemyState = { id: state.nextId++, defId: "walker", pos: { x, y }, facing: 0, health: def.health, maxHealth: def.health, cooldown: 0, hurt: 0, stagger: 0, strike: 0 };
  state.enemies.push(enemy);
  return enemy;
}

function fireOnce(state: SimState, aim: number): void {
  state.players[0].aim = aim;
  step(state, [{ ...NO_INPUT, aim, fire: true }]);
}

describe("a shot leaves the muzzle", () => {
  it("starts the bullet at the drawn gun and not at the body", () => {
    const state = createState(1, "vanguard", field());
    fireOnce(state, 0);
    const [shot] = state.projectiles;
    const tip = muzzleAt(state.players[0].pos, 0, "pistol");
    expect(Math.hypot(shot.pos.x - state.players[0].pos.x, shot.pos.y - state.players[0].pos.y)).toBeGreaterThan(20);
    expect(shot.pos.x).toBeGreaterThan(tip.x - 1);
  });

  it("reports the shot from the muzzle, where the sparks and flash belong", () => {
    const state = createState(8, "vanguard", field());
    fireOnce(state, 0);
    const event = state.events.find((e) => e.type === "shot");
    expect(event).toEqual({ type: "shot", from: "player", player: 0, pos: muzzleAt(state.players[0].pos, 0, "pistol") });
  });

  it("still hits what the player aimed at, from the offset gun", () => {
    for (const aim of [0, Math.PI, -Math.PI / 2, Math.PI / 2, 0.7, 2.4]) {
      const state = createState(2, "vanguard", field());
      const target = zombieAt(state, state.players[0].pos.x + Math.cos(aim) * 260, state.players[0].pos.y + Math.sin(aim) * 260);
      const before = target.health;
      fireOnce(state, aim);
      for (let i = 0; i < 40 && target.health === before; i += 1) step(state, [NO_INPUT]);
      expect(target.health, `aim ${aim}`).toBeLessThan(before);
    }
  });

  it("hits a zombie standing right at the gun's end", () => {
    const state = createState(3, "vanguard", field());
    const target = zombieAt(state, state.players[0].pos.x + 30, state.players[0].pos.y);
    const before = target.health;
    fireOnce(state, 0);
    step(state, [NO_INPUT]);
    expect(target.health).toBeLessThan(before);
  });

  it("does not let the muzzle poke a bullet through a wall at the shoulder", () => {
    const wall = { x: 140, y: 400, w: 20, h: 200 };
    const state = createState(4, "vanguard", field({ walls: [wall], playerSpawn: { x: 130, y: 500 } }));
    const target = zombieAt(state, 400, 500);
    const before = target.health;
    fireOnce(state, 0);
    for (let i = 0; i < 60; i += 1) step(state, [NO_INPUT]);
    expect(target.health).toBe(before);
    expect(state.projectiles).toHaveLength(0);
  });

  it("sends every shotgun pellet from the muzzle", () => {
    const state = createState(5, "vanguard", field(), ["shotgun"]);
    fireOnce(state, 0);
    expect(state.projectiles).toHaveLength(WEAPONS.shotgun.pellets);
    // The bullets have already flown one step, so each is a step's flight from the muzzle.
    const tip = muzzleAt(state.players[0].pos, 0, "shotgun");
    for (const shot of state.projectiles) expect(Math.hypot(shot.pos.x - tip.x, shot.pos.y - tip.y)).toBeCloseTo(WEAPONS.shotgun.projectileSpeed * STEP_SECONDS, 3);
  });
});

describe("an empty gun", () => {
  it("clicks once a beat while the trigger is held, not every tick", () => {
    const state = createState(6, "vanguard", field());
    state.players[0].ammo[0] = 0;
    state.players[0].reserve[0] = 0;
    let clicks = 0;
    for (let i = 0; i < 60; i += 1) {
      step(state, [{ ...NO_INPUT, fire: true }]);
      clicks += state.events.filter((event) => event.type === "dry").length;
      state.events.length = 0;
    }
    expect(clicks).toBeGreaterThanOrEqual(2);
    expect(clicks).toBeLessThanOrEqual(3);
  });

  it("does not click while a reload will fill it", () => {
    const state = createState(7, "vanguard", field());
    state.players[0].ammo[0] = 0;
    step(state, [{ ...NO_INPUT, fire: true }]);
    expect(state.events.some((event) => event.type === "dry")).toBe(false);
    expect(state.players[0].reloadLeft).toBeGreaterThan(0);
  });
});

describe("the gun in the hands", () => {
  const rest = { weaponId: "pistol", sinceShot: 99, reloadLeft: 0, reloadDuration: 1.4, sinceSwap: 99 };

  it("rests where the hand holds it", () => {
    expect(holdPose(rest)).toEqual({ back: 0, drop: 0, raise: 0 });
  });

  it("starts a shot unmoved, kicks back and up, then settles", () => {
    expect(holdPose({ ...rest, sinceShot: 0 }).back).toBe(0);
    const peak = holdPose({ ...rest, sinceShot: RECOIL_ATTACK });
    expect(peak.back).toBeCloseTo(RECOIL.pistol.back, 5);
    expect(peak.raise).toBeGreaterThan(0);
    expect(holdPose({ ...rest, sinceShot: 0.6 }).back).toBe(0);
  });

  it("kicks the shotgun harder than the pistol, and the pistol harder than the SMG", () => {
    const at = (weaponId: string) => holdPose({ ...rest, weaponId, sinceShot: RECOIL_ATTACK }).back;
    expect(at("shotgun")).toBeGreaterThan(at("pistol"));
    expect(at("pistol")).toBeGreaterThan(at("smg"));
  });

  it("pumps the shotgun after the shot and not the pistol", () => {
    const mid = (PUMP.from + PUMP.to) / 2;
    expect(holdPose({ ...rest, weaponId: "shotgun", sinceShot: mid }).back).toBeGreaterThan(PUMP.travel);
    expect(holdPose({ ...rest, sinceShot: mid }).back).toBeLessThan(0.05);
  });

  it("lowers the muzzle through the middle of a reload and brings it up at the ends", () => {
    const at = (progress: number) => holdPose({ ...rest, reloadLeft: 1.4 * (1 - progress) });
    expect(at(0.5).raise).toBeLessThan(-0.5);
    expect(at(0.5).drop).toBeGreaterThan(3);
    expect(Math.abs(at(0.01).raise)).toBeLessThan(0.05);
    expect(Math.abs(at(0.99).raise)).toBeLessThan(0.05);
  });

  it("raises a new gun from the belt", () => {
    expect(holdPose({ ...rest, sinceSwap: 0 }).raise).toBeLessThan(-0.5);
    expect(holdPose({ ...rest, sinceSwap: SWAP_RAISE }).raise).toBe(0);
  });
});

describe("the gun sounds", () => {
  const ctx = (weaponId: string, extra: Partial<CueContext> = {}): CueContext => ({ weaponId, listener: { x: 0, y: 0 }, blocked: () => false, roll: () => 0.5, ...extra });
  const shot = { type: "shot", from: "player", player: 0, pos: { x: 0, y: 0 } } as const;
  const names = (weaponId: string, extra: Partial<CueContext> = {}) => cuesFor(shot, ctx(weaponId, extra)).map((cue) => cue.name);

  it("gives each gun its own echo off the farm", () => {
    expect(names("pistol")).toContain("tail-pistol");
    expect(names("smg")).toContain("tail-smg");
    expect(names("shotgun")).toContain("tail-shotgun");
  });

  it("keeps the echo under the shot", () => {
    const cues = cuesFor(shot, ctx("pistol"));
    const dry = cues.find((cue) => cue.name.startsWith("shot-"))!;
    const echo = cues.find((cue) => cue.name.startsWith("tail-"))!;
    expect(echo.volume).toBeLessThan(dry.volume);
  });

  it("rings the last rounds of a magazine, and not the rest", () => {
    expect(names("pistol", { ammo: { left: 1, size: 8 } })).toContain("empty-click");
    expect(names("pistol", { ammo: { left: 7, size: 8 } })).not.toContain("empty-click");
    expect(names("smg", { ammo: { left: 4, size: 30 } })).toContain("empty-click");
    expect(names("smg", { ammo: { left: 20, size: 30 } })).not.toContain("empty-click");
  });

  it("clicks on an empty gun", () => {
    expect(cuesFor({ type: "dry", player: 0 }, ctx("pistol")).map((cue) => cue.name)).toEqual(["empty-click"]);
  });

  it("starts each reload recording late enough that its last click is the magazine going in", () => {
    for (const id of Object.keys(WEAPONS)) {
      const duration = WEAPONS[id].reloadDuration;
      const [reload] = cuesFor({ type: "reload", player: 0 }, ctx(id));
      const line = reloadTimeline(id, duration);
      expect(reload.delay, id).toBeCloseTo(line.delay, 5);
      expect(line.seat, id).toBeCloseTo(duration * SEAT_AT, 5);
      expect(line.out, id).toBeLessThan(line.seat);
      // The recording is still playing when the reload ends, or it was cut short.
      expect(line.delay, id).toBeGreaterThanOrEqual(0);
    }
  });

  it("lands a case, a hull and a magazine with a sound each, harder landings louder", () => {
    for (const kind of ["brass", "shell", "mag"] as const) {
      const soft = landingCues(() => 0.5, 0.2, kind)[0];
      const hard = landingCues(() => 0.5, 1, kind)[0];
      expect(soft.name, kind).toMatch(/^casing-/);
      expect(hard.volume, kind).toBeGreaterThan(soft.volume);
    }
    expect(landingCues(() => 0.5, 1, "mag")[0].rate).toBeLessThan(landingCues(() => 0.5, 1, "brass")[0].rate);
  });

  it("has a draw sound for every gun", () => {
    for (const { id } of STORE_WEAPONS) expect(drawCues(id)[0].name).toBe(`draw-${id}`);
  });

  it("does not let ten shots a second stack ten echoes", () => {
    const limiter = new CueLimiter();
    let played = 0;
    for (let i = 0; i < 20; i += 1) if (limiter.allow("tail-smg", i * 0.1)) played += 1;
    expect(played).toBeLessThanOrEqual(5);
  });
});

describe("what a gun throws off", () => {
  const roll = () => 0.5;
  const land = (piece: ReturnType<typeof ejectCasing>) => {
    let hits = 0;
    for (let i = 0; i < 600; i += 1) {
      const speed = stepDebris(piece, 1 / 60);
      if (speed !== null) hits += 1;
    }
    return hits;
  };

  it("throws a case up and to the shooter's right, and it comes down", () => {
    const piece = ejectCasing({ x: 100, y: 100 }, 0, "brass", roll);
    expect(piece.vz).toBeGreaterThan(100);
    expect(piece.vy).toBeGreaterThan(30);
    expect(piece.z).toBeCloseTo(HELD_HEIGHT, 5);
    stepDebris(piece, 1 / 60);
    expect(piece.z).toBeGreaterThan(HELD_HEIGHT - 1);
    land(piece);
    expect(piece.z).toBe(0);
    expect(piece.rest).toBe(true);
  });

  it("throws to the other side when the gun points the other way", () => {
    const right = ejectCasing({ x: 0, y: 0 }, 0, "brass", roll);
    const left = ejectCasing({ x: 0, y: 0 }, Math.PI, "brass", roll);
    expect(Math.sign(right.vy)).toBe(-Math.sign(left.vy));
  });

  it("lands within about half a second and bounces no more than its kind allows", () => {
    const brass = ejectCasing({ x: 0, y: 0 }, 0, "brass", roll);
    let time = 0;
    while (!brass.rest && time < 3) {
      stepDebris(brass, 1 / 60);
      time += 1 / 60;
    }
    expect(time).toBeLessThan(0.9);
    expect(brass.bounces).toBeLessThanOrEqual(2);
    const shell = ejectCasing({ x: 0, y: 0 }, 0, "shell", roll);
    land(shell);
    expect(shell.bounces).toBeLessThanOrEqual(1);
  });

  it("reports each landing once, hardest first", () => {
    const piece = ejectCasing({ x: 0, y: 0 }, 0, "brass", roll);
    const impacts: number[] = [];
    for (let i = 0; i < 600; i += 1) {
      const speed = stepDebris(piece, 1 / 60);
      if (speed !== null) impacts.push(speed);
    }
    expect(impacts.length).toBeGreaterThanOrEqual(1);
    expect(impacts.length).toBeLessThanOrEqual(3);
    for (let i = 1; i < impacts.length; i += 1) expect(impacts[i]).toBeLessThan(impacts[i - 1]);
    for (const speed of impacts) expect(speed).toBeGreaterThan(0);
    expect(Math.max(...impacts)).toBeLessThanOrEqual(1);
  });

  it("lies where it fell, then fades and goes", () => {
    const piece = ejectCasing({ x: 0, y: 0 }, 0, "brass", roll);
    while (!piece.rest) stepDebris(piece, 1 / 60);
    const where = { x: piece.x, y: piece.y };
    expect(debrisAlpha(piece)).toBe(1);
    piece.age = 4.5;
    expect(debrisAlpha(piece)).toBeGreaterThan(0);
    expect(debrisAlpha(piece)).toBeLessThan(1);
    piece.age = 30;
    expect(debrisAlpha(piece)).toBe(0);
    expect(piece.x).toBe(where.x);
  });

  it("drops a magazine that falls from the grip without being thrown", () => {
    const mag = dropMagazine({ x: 50, y: 50 }, 0, roll);
    expect(mag.kind).toBe("mag");
    expect(mag.vz).toBeLessThan(60);
    land(mag);
    expect(mag.rest).toBe(true);
  });

  it("lets smoke drift on along the aim, spread out and die away", () => {
    const [puff] = smokePuffs({ x: 0, y: 0 }, 0, "pistol", roll);
    const first = puff.size;
    for (let i = 0; i < 20; i += 1) stepPuff(puff, 1 / 60);
    expect(puff.x).toBeGreaterThan(0);
    expect(puff.size).toBeGreaterThan(first);
    for (let i = 0; i < 200; i += 1) stepPuff(puff, 1 / 60);
    expect(puff.life).toBeLessThan(0);
  });

  it("leaves more smoke from the shotgun than the pistol, and thins out the SMG", () => {
    expect(smokePuffs({ x: 0, y: 0 }, 0, "shotgun", roll).length).toBeGreaterThan(smokePuffs({ x: 0, y: 0 }, 0, "pistol", roll).length);
    expect(SMOKE.smg.every).toBeGreaterThan(1);
  });

  it("nudges the camera back from the aim, hardest for the shotgun, never past the limit, and lets it settle", () => {
    const kick = { x: 0, y: 0 };
    addKick(kick, 0, "pistol");
    expect(kick.x).toBeLessThan(0);
    const pistol = Math.abs(kick.x);
    const other = { x: 0, y: 0 };
    addKick(other, 0, "shotgun");
    expect(Math.abs(other.x)).toBeGreaterThan(pistol);
    for (let i = 0; i < 50; i += 1) addKick(other, 0, "shotgun");
    expect(Math.hypot(other.x, other.y)).toBeLessThanOrEqual(KICK_LIMIT + 1e-9);
    for (let i = 0; i < 60; i += 1) settleKick(other, 1 / 60);
    expect(other).toEqual({ x: 0, y: 0 });
  });

  it("draws a streak that is brightest at the bullet and fades behind it", () => {
    const parts = tracer({ x: 100, y: 0 }, { x: 900, y: 0 }, false);
    const body = parts.filter((part) => !part.hot);
    for (let i = 1; i < body.length; i += 1) expect(body[i].alpha).toBeGreaterThan(body[i - 1].alpha);
    expect(body[body.length - 1].to.x).toBeCloseTo(100, 5);
    expect(body[0].from.x).toBeLessThan(100);
    const pellet = tracer({ x: 100, y: 0 }, { x: 900, y: 0 }, true);
    expect(pellet[0].from.x).toBeGreaterThan(body[0].from.x);
  });
});
