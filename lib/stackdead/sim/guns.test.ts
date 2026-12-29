import { describe, expect, it } from "vitest";
import { ENEMIES, GRENADES, MELEE, POINTS, PRECISION, SPREAD_BLOOM, WEAPONS } from "../content";
import { createState, interactionFor, NO_INPUT, step, STEP_SECONDS } from ".";
import type { EnemyState, PlayerInput, SimEvent, SimState } from "../types";
import { field, run, zombie, noWaves, startFirstWave, press } from "./test-kit";

/** Fires one pistol shot along `aim` at a zombie `gap` pixels beyond the player's edge and returns what that did. */
function pistolShot(gap: number, aimOff = 0, defId = "walker"): { state: SimState; target: EnemyState } {
  const state = createState(300, field({ playerSpawn: { x: 100, y: 500 } }));
  state.players[0].health = state.players[0].maxHealth = 1e9;
  const target = zombie(state, defId, 100 + state.players[0].radius + gap + ENEMIES[defId].radius, 500 + aimOff);
  target.cooldown = 1e9;
  // Held still, or it would drift off the line of fire as it walks.
  target.stagger = 10;
  // One shot, then let it fly.
  step(state, [{ ...NO_INPUT, aim: 0, fire: true }]);
  run(state, 0.5);
  return { state, target };
}

describe("spread", () => {
  /** The angles, off the aim, of every bullet in the air. */
  const offAim = (state: SimState, aim: number): number[] => state.projectiles.map((shot) => Math.atan2(shot.vel.y, shot.vel.x) - aim);

  it("sends the first shot of a burst exactly where it was aimed", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const state = noWaves(createState(seed, field()));
      state.players[0].weaponIds = ["smg"];
      state.players[0].ammo = [30];
      state.players[0].reserve = [120];
      step(state, [{ ...NO_INPUT, aim: 0.7, fire: true }]);
      expect(offAim(state, 0.7)[0]).toBeCloseTo(0, 9);
    }
  });

  it("opens up while an automatic gun is held, never past its spread", () => {
    const state = noWaves(createState(3, field()));
    state.players[0].weaponIds = ["smg"];
    state.players[0].ammo = [30];
    state.players[0].reserve = [120];
    const off: number[] = [];
    for (let n = 0; n < 60; n += 1) {
      const before = state.shotsFired;
      step(state, [{ ...NO_INPUT, aim: 0, fire: true }]);
      if (state.shotsFired > before) off.push(Math.atan2(state.projectiles.at(-1)!.vel.y, state.projectiles.at(-1)!.vel.x));
    }
    expect(off.length).toBeGreaterThan(6);
    expect(Math.abs(off[0])).toBeLessThan(1e-9);
    const settled = off.slice(SPREAD_BLOOM.shots).map(Math.abs);
    expect(Math.max(...settled)).toBeGreaterThan(0.005);
    expect(Math.max(...off.map(Math.abs))).toBeLessThanOrEqual(WEAPONS.smg.spread / 2 + 1e-9);
  });

  it("is dead accurate again once the trigger has rested", () => {
    const state = noWaves(createState(4, field()));
    state.players[0].weaponIds = ["smg"];
    state.players[0].ammo = [30];
    state.players[0].reserve = [120];
    run(state, 0.6, { ...NO_INPUT, aim: 0, fire: true });
    run(state, 0.5);
    state.projectiles = [];
    step(state, [{ ...NO_INPUT, aim: 0, fire: true }]);
    expect(offAim(state, 0)[0]).toBeCloseTo(0, 9);
  });

  it("keeps a shotgun's full cone even on its first shot", () => {
    const state = noWaves(createState(5, field()));
    state.players[0].weaponIds = ["shotgun"];
    state.players[0].ammo = [6];
    state.players[0].reserve = [54];
    step(state, [{ ...NO_INPUT, aim: 0, fire: true }]);
    const off = offAim(state, 0);
    expect(off).toHaveLength(WEAPONS.shotgun.pellets);
    expect(Math.max(...off.map(Math.abs))).toBeGreaterThan(0.02);
  });
});

describe("ammo", () => {
  it("is carried as a magazine and a reserve, and a reload moves rounds from one to the other", () => {
    const state = noWaves(createState(50, field()));
    run(state, 3, { ...NO_INPUT, fire: true });
    expect(state.shotsFired).toBeGreaterThanOrEqual(WEAPONS.pistol.magazineSize);
    run(state, WEAPONS.pistol.reloadDuration + 0.3);
    expect(state.players[0].ammo[0]).toBeGreaterThan(0);
    expect(state.players[0].reserve[0]).toBeLessThan(WEAPONS.pistol.reserve);
    expect(state.players[0].ammo[0] + state.players[0].reserve[0] + state.shotsFired).toBe(WEAPONS.pistol.magazineSize + WEAPONS.pistol.reserve);
  });

  it("runs dry: with nothing left it does not fire", () => {
    const state = noWaves(createState(51, field()));
    state.players[0].ammo[0] = 0;
    state.players[0].reserve[0] = 0;
    run(state, 2, { ...NO_INPUT, fire: true });
    expect(state.shotsFired).toBe(0);
    expect(state.players[0].reloadLeft).toBe(0);
  });

  it("is filled up by Max Ammo", () => {
    const state = noWaves(createState(52, field()));
    state.players[0].ammo[0] = 1;
    state.players[0].reserve[0] = 3;
    state.pickups.push({ id: 600, kind: "maxammo", pos: { ...state.players[0].pos }, left: 10 });
    step(state, [NO_INPUT]);
    expect(state.players[0].ammo[0]).toBe(WEAPONS.pistol.magazineSize);
    expect(state.players[0].reserve[0]).toBe(WEAPONS.pistol.reserve);
    expect(state.events.some((event) => event.type === "maxammo")).toBe(true);
  });
});

describe("precision hits", () => {
  const pistol = WEAPONS.pistol;

  it("multiply a shot that runs through the middle of a zombie", () => {
    const { target } = pistolShot(200);
    expect(target.maxHealth - target.health).toBeCloseTo(pistol.damage * pistol.precision, 5);
  });

  it("do not apply to a shot at the edge of a zombie that comes from afar", () => {
    const { target } = pistolShot(200, ENEMIES.walker.radius * 0.85);
    expect(target.maxHealth - target.health).toBeCloseTo(pistol.damage, 5);
  });

  it("apply to any shot that lands from up close, even off centre", () => {
    const { target } = pistolShot(PRECISION.closeRange * 0.8, ENEMIES.walker.radius * 0.85);
    expect(target.maxHealth - target.health).toBeCloseTo(pistol.damage * pistol.precision, 5);
  });

  it("pay the precision kill: a round 1 walker is worth 100, as in Call of Duty", () => {
    const { state } = pistolShot(200);
    expect(state.kills).toBe(1);
    expect(state.players[0].points - POINTS.start).toBe(ENEMIES.walker.score + POINTS.precisionBonus);
  });

  it("pay the plain score for a kill that was not precise", () => {
    const state = createState(301, field({ playerSpawn: { x: 100, y: 500 } }));
    const target = zombie(state, "walker", 400, 500 + ENEMIES.walker.radius * 0.85);
    target.health = 1;
    target.cooldown = 1e9;
    const earned = state.players[0].points;
    state.projectiles.push({ id: 900, owner: 0, pos: { x: 300, y: 500 }, vel: { x: 900, y: 0 }, damage: 40, travelled: 100, maxRange: 700, precision: 2.5, knockback: 0, stagger: 0, tint: 0xffe066 });
    run(state, 0.3);
    expect(state.kills).toBe(1);
    expect(state.players[0].points - earned).toBe(ENEMIES.walker.score);
  });
});

describe("the knife", () => {
  function knifeScene(gap: number, defId = "walker", aim = 0) {
    const state = createState(310, field({ playerSpawn: { x: 100, y: 500 } }));
    state.players[0].health = state.players[0].maxHealth = 1e9;
    const target = zombie(state, defId, 100 + state.players[0].radius + gap + ENEMIES[defId].radius, 500);
    target.cooldown = 1e9;
    step(state, [{ ...NO_INPUT, aim, melee: true }]);
    return { state, target };
  }

  it("kills a round 1 walker in one blow and pays 130", () => {
    const { state } = knifeScene(MELEE.reach - 2);
    expect(state.kills).toBe(1);
    expect(state.players[0].points - POINTS.start).toBe(ENEMIES.walker.score + POINTS.meleeBonus);
    expect(state.events.some((event) => event.type === "melee" && event.hit)).toBe(true);
  });

  it("reaches no further than a few pixels past a zombie's bite", () => {
    const { target, state } = knifeScene(MELEE.reach + 6);
    expect(target.health).toBe(target.maxHealth);
    expect(state.events.some((event) => event.type === "melee" && !event.hit)).toBe(true);
  });

  it("swings at what is in front and misses what is behind", () => {
    const { target } = knifeScene(4, "walker", Math.PI);
    expect(target.health).toBe(target.maxHealth);
  });

  it("is not stopped by armor", () => {
    const { target } = knifeScene(4, "armored");
    expect(target.maxHealth - target.health).toBe(MELEE.damage);
  });

  it("shoves the zombie back and leaves it reeling", () => {
    const { state, target } = knifeScene(4, "armored");
    const before = target.pos.x;
    expect(target.stagger).toBeGreaterThan(0);
    run(state, 0.1);
    expect(target.pos.x).toBeGreaterThanOrEqual(before);
  });

  it("cannot swing again until it has recovered", () => {
    const state = createState(311, field({ playerSpawn: { x: 100, y: 500 } }));
    noWaves(state);
    step(state, [{ ...NO_INPUT, melee: true }]);
    step(state, [{ ...NO_INPUT, melee: true }]);
    expect(state.events.some((event) => event.type === "melee")).toBe(false);
    run(state, MELEE.cooldown);
    step(state, [{ ...NO_INPUT, melee: true }]);
    expect(state.events.some((event) => event.type === "melee")).toBe(true);
  });
});

describe("stagger", () => {
  it("holds a zombie still and stops its bite while it reels from a shotgun blast", () => {
    const state = createState(320, field({ playerSpawn: { x: 100, y: 500 } }), ["shotgun"]);
    const target = zombie(state, "walker", 220, 500);
    target.health = target.maxHealth = 1e6;
    step(state, [{ ...NO_INPUT, aim: 0, fire: true }]);
    run(state, 0.2);
    expect(target.stagger).toBeGreaterThan(0);
    const at = { ...target.pos };
    run(state, 0.1);
    expect(target.pos).toEqual(at);
    expect(state.damageTaken).toBe(0);
  });
});

describe("frag grenades", () => {
  const throwIt: PlayerInput = { ...NO_INPUT, grenade: true };
  const open = (): SimState => noWaves(createState(60, field()));

  it("starts with a couple, and a throw uses one and sets it rolling along the aim", () => {
    const state = open();
    expect(state.players[0].grenades).toBe(GRENADES.start);
    step(state, [{ ...throwIt, aim: 0 }]);
    expect(state.players[0].grenades).toBe(GRENADES.start - 1);
    expect(state.grenades).toHaveLength(1);
    expect(state.grenades[0].vel.x).toBeGreaterThan(0);
    expect(state.events.some((event) => event.type === "throw")).toBe(true);
  });

  it("waits out the cooldown between throws and cannot throw with none left", () => {
    const state = open();
    step(state, [throwIt]);
    step(state, [throwIt]);
    expect(state.grenades).toHaveLength(1);
    run(state, GRENADES.cooldown + 0.1);
    step(state, [throwIt]);
    expect(state.grenades).toHaveLength(2);
    run(state, GRENADES.cooldown + 0.1);
    expect(state.players[0].grenades).toBe(0);
    step(state, [throwIt]);
    expect(state.grenades.length).toBeLessThanOrEqual(2);
    expect(state.players[0].grenades).toBe(0);
  });

  it("slows to a stop a throw's length away and goes off when the fuse runs out", () => {
    const state = open();
    step(state, [{ ...throwIt, aim: 0 }]);
    run(state, GRENADES.fuse - 0.2);
    const landed = state.grenades[0].pos.x - state.players[0].pos.x;
    expect(landed).toBeGreaterThan(150);
    expect(landed).toBeLessThan(GRENADES.throwSpeed / GRENADES.drag + 20);
    const events: SimEvent[] = [];
    for (let i = 0; i < 30; i += 1) {
      step(state, [NO_INPUT]);
      events.push(...state.events);
    }
    expect(events.filter((event) => event.type === "blast")).toHaveLength(1);
    expect(state.grenades).toHaveLength(0);
  });

  it("kills a walker caught in the blast, hurts the far edge less, and leaves one out of reach alone", () => {
    const state = open();
    state.players[0].pos = { x: 100, y: 500 };
    state.grenades.push({ id: 900, owner: 0, pos: { x: 500, y: 500 }, vel: { x: 0, y: 0 }, fuse: STEP_SECONDS / 2, spin: 0 });
    const centre = zombie(state, "walker", 500, 500);
    const edge = zombie(state, "armored", 500 + GRENADES.blastRadius - 10, 500);
    const far = zombie(state, "walker", 500 + GRENADES.blastRadius + 60, 500);
    edge.health = edge.maxHealth = 1000;
    const edgeHealth = edge.health;
    step(state, [NO_INPUT]);
    expect(state.enemies).not.toContain(centre);
    expect(edge.health).toBeLessThan(edgeHealth);
    expect(edge.health).toBeGreaterThan(0);
    expect(far.health).toBe(far.maxHealth);
    expect(state.kills).toBe(1);
  });

  it("hurts the thrower who stays close and sets off a barrel next to it", () => {
    const state = noWaves(createState(61, field({ barrels: [{ x: 540, y: 500 }] })));
    state.players[0].pos = { x: 500, y: 540 };
    state.grenades.push({ id: 901, owner: 0, pos: { x: 500, y: 500 }, vel: { x: 0, y: 0 }, fuse: STEP_SECONDS / 2, spin: 0 });
    const before = state.players[0].health;
    step(state, [NO_INPUT]);
    expect(state.barrels).toHaveLength(0);
    expect(state.players[0].health).toBeLessThan(before);
    expect(state.players[0].health).toBeGreaterThan(0);
  });

  it("bounces off a wall instead of passing through", () => {
    const state = noWaves(createState(62, field({ walls: [{ x: 300, y: 0, w: 40, h: 1000 }] })));
    state.players[0].pos = { x: 200, y: 500 };
    step(state, [{ ...throwIt, aim: 0 }]);
    run(state, 1);
    const g = state.grenades[0];
    expect(g.pos.x).toBeLessThan(300);
  });

  it("is never handed out: a new round and Max Ammo leave the pack as it is", () => {
    const state = createState(63, field());
    state.players[0].grenades = 1;
    startFirstWave(state);
    step(state, [NO_INPUT]);
    expect(state.players[0].grenades).toBe(1);
    state.wave.queue = [];
    state.enemies = [];
    state.wave.breakLeft = STEP_SECONDS / 2;
    step(state, [NO_INPUT]);
    expect(state.players[0].grenades).toBe(1);
  });

  describe("at a frag crate", () => {
    const crate = { id: "g1", pos: { x: 300, y: 300 }, face: { x: 300, y: 240 }, room: "all" };
    const atCrate = (): SimState => {
      const state = noWaves(createState(64, field({ grenadeBuys: [crate] })));
      state.players[0].pos = { ...crate.pos };
      return state;
    };

    it("sells one for the price and takes the points", () => {
      const state = atCrate();
      state.players[0].points = GRENADES.cost + 10;
      expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "grenade", cost: GRENADES.cost, affordable: true });
      step(state, [press]);
      expect(state.players[0].grenades).toBe(GRENADES.start + 1);
      expect(state.players[0].points).toBe(10);
    });

    it("sells nothing without the points", () => {
      const state = atCrate();
      state.players[0].points = GRENADES.cost - 1;
      expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "grenade", affordable: false });
      step(state, [press]);
      expect(state.players[0].grenades).toBe(GRENADES.start);
      expect(state.players[0].points).toBe(GRENADES.cost - 1);
    });

    it("stops at the most the pack holds, and keeps the points", () => {
      expect(GRENADES.carry).toBe(10);
      const state = atCrate();
      state.players[0].points = 100000;
      state.players[0].grenades = GRENADES.carry;
      expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "grenade", affordable: false });
      step(state, [press]);
      expect(state.players[0].grenades).toBe(GRENADES.carry);
      expect(state.players[0].points).toBe(100000);
    });
  });
});
