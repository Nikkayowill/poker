import { describe, expect, it } from "vitest";
import { ARENA, BOX, ENEMIES, WEAPONS } from "./content";
import { createState, gunSlots, interactionFor, NO_INPUT, step, STEP_SECONDS } from "./sim";
import type { Arena, EnemyState, PlayerInput, SimState } from "./types";

const press: PlayerInput = { ...NO_INPUT, interact: true };

/** A bare field with a secret room in one corner: the portal at (300,300), the room's floor at (600..1000, 600..800). */
function room(over: Partial<Arena> = {}): Arena {
  return {
    width: 1200,
    height: 1000,
    walls: [],
    rooms: [],
    props: [],
    spawns: [{ x: 1100, y: 100 }],
    playerSpawn: { x: 100, y: 100 },
    secret: {
      rect: { x: 600, y: 600, w: 400, h: 200 },
      portal: { x: 300, y: 300 },
      portalRoom: "any",
      arrive: { x: 700, y: 700 },
      back: { x: 640, y: 700 },
      returnTo: { x: 300, y: 360 },
      box: { pos: { x: 900, y: 700 }, face: { x: 900, y: 650 } },
      boxCost: BOX.cost,
      guns: BOX.guns,
    },
    ...over,
  };
}

function run(state: SimState, seconds: number, input: PlayerInput = NO_INPUT): void {
  for (let i = 0; i < Math.round(seconds / STEP_SECONDS); i += 1) step(state, [input]);
}

function quiet(guns: string[] = ["pistol"], arena: Arena = room()): SimState {
  const state = createState(5, "vanguard", arena, guns);
  state.wave.breakLeft = 1e9;
  return state;
}

function zombie(state: SimState, defId: string, x: number, y: number): EnemyState {
  const def = ENEMIES[defId];
  const enemy: EnemyState = { id: state.nextId++, defId, pos: { x, y }, facing: 0, health: def.health, maxHealth: def.health, cooldown: 0, hurt: 0, stagger: 0, strike: 0 };
  state.enemies.push(enemy);
  return enemy;
}

function fire(state: SimState, x: number, y: number, seconds = 0.5): void {
  const aim = Math.atan2(y - state.players[0].pos.y, x - state.players[0].pos.x);
  run(state, seconds, { ...NO_INPUT, aim, fire: true });
}

describe("the portal", () => {
  it("opens only once the Foreman is dead, in the ring", () => {
    const state = quiet();
    state.players[0].pos = { x: 300, y: 320 };
    expect(interactionFor(state, state.players[0])).toBeNull();
    state.egg.stage = "done";
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "portal", id: "in" });
  });

  it("takes the player into the room and back, and the zombies outside do not move while they are in it", () => {
    const state = quiet();
    state.egg.stage = "done";
    const walker = zombie(state, "walker", 300, 900);
    state.players[0].pos = { x: 300, y: 320 };
    step(state, [press]);
    expect(state.secret).toBe(true);
    expect(state.players[0].pos).toEqual({ x: 700, y: 700 });
    step(state, [NO_INPUT]);
    const before = { ...walker.pos };
    run(state, 3);
    expect(walker.pos).toEqual(before);
    state.players[0].pos = { x: 650, y: 700 };
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "portal", id: "back" });
    step(state, [press]);
    expect(state.secret).toBe(false);
    expect(state.players[0].pos).toEqual({ x: 300, y: 360 });
  });
});

describe("the mystery box", () => {
  const inRoom = (guns: string[] = ["pistol"]): SimState => {
    const state = quiet(guns);
    state.secret = true;
    state.players[0].pos = { x: 900, y: 640 };
    state.players[0].points = 5000;
    return state;
  };

  it("charges for a spin, then holds a gun out to be taken free", () => {
    const state = inRoom();
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "box", cost: BOX.cost, affordable: true });
    step(state, [press]);
    expect(state.players[0].points).toBe(5000 - BOX.cost);
    expect(state.box?.rolling).toBeGreaterThan(0);
    step(state, [NO_INPUT]);
    // Pressing while it spins does nothing.
    expect(interactionFor(state, state.players[0])?.affordable).toBe(false);
    run(state, BOX.spinSeconds + 0.1);
    expect(state.box?.rolling).toBe(0);
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "box", cost: 0, affordable: true });
    const gun = state.box!.gun;
    step(state, [press]);
    expect(state.players[0].points).toBe(5000 - BOX.cost);
    expect(state.players[0].weaponIds).toContain(gun);
    expect(state.players[0].ammo[state.players[0].weaponIndex]).toBe(WEAPONS[gun].magazineSize);
    expect(state.box).toBeNull();
  });

  it("will not spin without the points", () => {
    const state = inRoom();
    state.players[0].points = BOX.cost - 1;
    step(state, [press]);
    expect(state.box).toBeNull();
    expect(state.players[0].points).toBe(BOX.cost - 1);
  });

  it("takes the gun back if nobody takes it", () => {
    const state = inRoom();
    step(state, [press]);
    run(state, BOX.spinSeconds + BOX.offerSeconds + 0.5);
    expect(state.box).toBeNull();
    expect(state.players[0].weaponIds).toEqual(["pistol"]);
  });

  it("never gives a gun the player already holds, and only ever the five", () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 40; seed += 1) {
      const state = inRoom(["pistol", "m4"]);
      state.rng = seed;
      step(state, [press]);
      expect(state.box!.gun).not.toBe("m4");
      seen.add(state.box!.gun);
    }
    expect([...seen].sort()).toEqual(["boomstick", "flamethrower", "laserbeamer", "mrfreeze"]);
  });

  it("replaces the gun in hand when both slots are full, and takes a third slot with Mule Kick", () => {
    const full = inRoom(["pistol", "smg"]);
    step(full, [press]);
    run(full, BOX.spinSeconds + 0.1);
    step(full, [press]);
    expect(full.players[0].weaponIds).toHaveLength(2);
    expect(full.players[0].weaponIds).not.toContain("pistol");

    const mule = inRoom(["pistol", "smg"]);
    mule.players[0].perks = ["mule"];
    expect(gunSlots(mule.players[0])).toBe(3);
    step(mule, [press]);
    run(mule, BOX.spinSeconds + 0.1);
    step(mule, [press]);
    expect(mule.players[0].weaponIds).toHaveLength(3);
    expect(mule.players[0].weaponIds.slice(0, 2)).toEqual(["pistol", "smg"]);
  });
});

describe("the plant gate", () => {
  it("is free, but shut until the generator runs", () => {
    const door = ARENA.doors!.find((entry) => entry.id === "d3")!;
    expect(door.cost).toBe(0);
    const state = createState(1);
    state.players[0].pos = { x: door.rect.x + door.rect.w / 2, y: door.rect.y + door.rect.h / 2 + 10 };
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "door", locked: "power", affordable: false });
    state.power = true;
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "door", cost: 0, affordable: true });
  });
});

describe("the five special guns", () => {
  it("are not for sale and cannot be taken to Chop Shop", () => {
    for (const id of BOX.guns) expect(WEAPONS[id].special, id).toBe(true);
    expect(Object.values(WEAPONS).filter((gun) => gun.special)).toHaveLength(5);
  });

  it("Laserbeamer melts through a whole line of zombies", () => {
    const state = quiet(["laserbeamer"]);
    state.players[0].pos = { x: 100, y: 500 };
    const line = [0, 1, 2, 3].map((n) => zombie(state, "walker", 200 + n * 60, 500));
    fire(state, 1000, 500, 0.4);
    expect(line.filter((enemy) => enemy.health < enemy.maxHealth).length).toBe(4);
  });

  it("Boom Stick throws three waves in a fan that go on through what they hit", () => {
    const state = quiet(["boomstick"]);
    state.players[0].pos = { x: 100, y: 500 };
    const near = zombie(state, "walker", 200, 500);
    step(state, [{ ...NO_INPUT, aim: 0, fire: true }]);
    expect(state.projectiles).toHaveLength(3);
    const angles = state.projectiles.map((shot) => Math.atan2(shot.vel.y, shot.vel.x));
    expect(Math.max(...angles) - Math.min(...angles)).toBeGreaterThan(0.5);
    run(state, 0.35);
    expect(near.health).toBeLessThanOrEqual(0);
    expect(state.projectiles).toHaveLength(3);
  });

  it("Mr. Freeze stops a zombie, and swapping guns shatters whatever it froze", () => {
    const state = quiet(["mrfreeze", "pistol"]);
    state.players[0].pos = { x: 100, y: 500 };
    const walker = zombie(state, "walker", 220, 500);
    fire(state, 220, 500, 0.3);
    expect(walker.frozen).toBeGreaterThan(0);
    const at = { ...walker.pos };
    run(state, 0.5);
    expect(walker.pos).toEqual(at);
    step(state, [{ ...NO_INPUT, selectWeapon: 1 }]);
    expect(state.enemies).toHaveLength(0);
    expect(state.kills).toBe(1);
  });

  it("Mr. Freeze does not freeze the Foreman", () => {
    const state = quiet(["mrfreeze"]);
    state.players[0].pos = { x: 100, y: 500 };
    const foreman = zombie(state, "foreman", 220, 500);
    foreman.act = { mode: "walk", left: 0, nextRoar: 99, nextCharge: 99, heading: 0, struck: false, phase: 0 };
    fire(state, 220, 500, 0.2);
    expect(foreman.frozen ?? 0).toBe(0);
  });

  it("Flamethrower sets zombies alight and they keep burning after the flame stops", () => {
    const state = quiet(["flamethrower"]);
    state.players[0].pos = { x: 100, y: 500 };
    const walker = zombie(state, "walker", 190, 500);
    fire(state, 190, 500, 0.15);
    expect(walker.burning).toBeGreaterThan(0);
    const hurt = walker.health;
    run(state, 1);
    expect(walker.health).toBeLessThan(hurt);
  });

  it("M4 bends its shot to a zombie's head when the aim is close", () => {
    const state = quiet(["m4"]);
    state.players[0].pos = { x: 100, y: 500 };
    const walker = zombie(state, "walker", 400, 500);
    // Aimed a little wide of the zombie: a plain gun would miss.
    const aim = Math.atan2(500 - 500, 400 - 100) + 0.12;
    run(state, 0.4, { ...NO_INPUT, aim, fire: true });
    expect(walker.health).toBeLessThan(walker.maxHealth);
  });
});
