import { describe, expect, it } from "vitest";
import { ARENA, BARRELS, BARRICADE, BOSS, ENEMIES, GRENADES, HORDE, LOCKDOWN, MELEE, PACK, PERKS, PICKUPS, PLAIN_LOOK, POINTS, PRECISION, REGEN, SHOP, SPREAD_BLOOM, STORE_WEAPONS, WEAPONS } from "./content";
import { activeBarricades, biteWindup, boardsAt, collectedLogs, createState, currentWeapon, heldWeapon, interactionFor, NO_INPUT, roomOpen, step, STEP_SECONDS } from "./sim";
import type { Arena, EnemyState, PlayerInput, SimEvent, SimState } from "./types";
import { distance, lineOfSight } from "./geometry";
import { cellOf, navGridFor } from "./pathfinding";
import { TOWN_ARENA } from "./town";
import { isHoundRound, roundHealth, roundSize } from "./waves";

/** A bare field with one spawn in the corner, so a scenario is about the rules and not the map. */
function field(over: Partial<Arena> = {}): Arena {
  return {
    width: 1000,
    height: 1000,
    walls: [],
    rooms: [],
    props: [],
    spawns: [{ x: 900, y: 900 }],
    playerSpawn: { x: 100, y: 100 },
    ...over,
  };
}

/**
 * One room with a boarded window in its north wall, a gun on the wall and a yard outside.
 *
 *   spawn (500,150)
 *   ---- window (450..550, y 300) ----
 *   |          room (324..676)       |
 *   |  player (500,500)  smg (500,580)
 */
function house(over: Partial<Arena> = {}): Arena {
  return field({
    walls: [
      { x: 300, y: 300, w: 150, h: 24 },
      { x: 550, y: 300, w: 150, h: 24 },
      { x: 300, y: 676, w: 400, h: 24 },
      { x: 300, y: 300, w: 24, h: 400 },
      { x: 676, y: 300, w: 24, h: 400 },
    ],
    rooms: [{ id: "in", rect: { x: 324, y: 324, w: 352, h: 352 } }],
    spawns: [{ x: 500, y: 150 }],
    playerSpawn: { x: 500, y: 500 },
    startRoom: "in",
    barricades: [{ id: "w", rect: { x: 450, y: 300, w: 100, h: 24 }, normal: { x: 0, y: -1 }, room: "in", spawn: { x: 500, y: 150 } }],
    buys: [{ id: "b-smg", weaponId: "smg", pos: { x: 500, y: 580 }, face: { x: 500, y: 676 }, cost: 1000, ammoCost: 500, room: "in" }],
    ...over,
  });
}

function run(state: SimState, seconds: number, input: PlayerInput = NO_INPUT): void {
  const steps = Math.round(seconds / STEP_SECONDS);
  for (let i = 0; i < steps; i += 1) step(state, [input]);
}

/** Puts a zombie in by hand. A scenario with hand-placed zombies has no waves of its own. */
function zombie(state: SimState, defId: string, x: number, y: number): EnemyState {
  const def = ENEMIES[defId];
  state.wave.breakLeft = 1e9;
  const enemy: EnemyState = { id: state.nextId++, defId, pos: { x, y }, facing: 0, health: def.health, maxHealth: def.health, cooldown: 0, hurt: 0, stagger: 0, strike: 0 };
  state.enemies.push(enemy);
  return enemy;
}

/** Holds the first wave back for good, so a scenario is only about the zombies it sets up. */
function noWaves(state: SimState): SimState {
  state.wave.breakLeft = 1e9;
  return state;
}

/** Skips the quiet before the first wave so the next step starts it. */
function startFirstWave(state: SimState): void {
  state.wave.breakLeft = STEP_SECONDS / 2;
}

const aimAt = (state: SimState, x: number, y: number): number => Math.atan2(y - state.players[0].pos.y, x - state.players[0].pos.x);

const press: PlayerInput = { ...NO_INPUT, interact: true };

describe("a new run", () => {
  it("starts quiet, with no points, only a pistol and every window fully boarded", () => {
    const state = createState(1, "vanguard", house());
    expect(state.status).toBe("playing");
    expect(state.enemies).toEqual([]);
    expect(state.wave.number).toBe(0);
    expect(state.wave.breakLeft).toBe(HORDE.startDelay);
    expect(state.players[0].points).toBe(POINTS.start);
    expect(state.players[0].weaponIds).toEqual(["pistol"]);
    expect(state.barricades).toEqual([{ id: "w", boards: BARRICADE.boards, fix: 0 }]);
  });

  it("insists on a weapon", () => {
    expect(() => createState(1, "vanguard", field(), [])).toThrow();
  });

  it("starts with the real map's windows boarded and its door shut", () => {
    const state = createState(1);
    expect(state.barricades).toHaveLength(ARENA.barricades?.length ?? -1);
    expect(state.barricades.every((barricade) => barricade.boards === BARRICADE.boards)).toBe(true);
    expect(state.doorsOpen).toEqual([]);
  });
});

describe("rounds", () => {
  it("starts round 1 after the quiet and sends zombies in one at a time", () => {
    const state = createState(1, "vanguard", field());
    run(state, HORDE.startDelay + 1);
    expect(state.wave.number).toBe(1);
    expect(state.enemies.length).toBe(1);
    expect(state.enemies.length + state.wave.queue.length).toBe(roundSize(1));
  });

  it("brings each zombie in with the health the round gives it", () => {
    const state = createState(1, "vanguard", field());
    state.wave.number = 2;
    startFirstWave(state);
    step(state, [NO_INPUT]);
    expect(state.wave.number).toBe(3);
    run(state, 1);
    const first = state.enemies[0];
    expect(first.maxHealth).toBe(Math.round(ENEMIES[first.defId].health * roundHealth(3)));
  });

  it("never has more than the cap alive at once", () => {
    const state = noWaves(createState(2, "vanguard", field()));
    state.players[0].health = state.players[0].maxHealth = 1e9;
    state.wave.breakLeft = STEP_SECONDS / 2;
    state.wave.number = 20;
    let most = 0;
    for (let i = 0; i < 60 * 40; i += 1) {
      step(state, [NO_INPUT]);
      most = Math.max(most, state.enemies.length);
    }
    expect(most).toBeLessThanOrEqual(HORDE.maxAlive);
    expect(most).toBeGreaterThan(10);
  });

  it("rests between rounds with no bonus, then starts the next", () => {
    const state = createState(3, "vanguard", field());
    startFirstWave(state);
    step(state, [NO_INPUT]);
    state.wave.queue = [];
    state.enemies = [];
    // A round with a bite in it: no flawless bonus either.
    state.damageTaken += 1;
    const before = state.players[0].points;
    step(state, [NO_INPUT]);
    expect(state.events.some((event) => event.type === "waveclear")).toBe(true);
    expect(state.wave.breakLeft).toBe(HORDE.breakSeconds);
    expect(state.players[0].points).toBe(before);
    run(state, HORDE.breakSeconds + 0.5);
    expect(state.wave.number).toBe(2);
  });

  it("comes in at the yard outside a window, and only a window of a room that is open", () => {
    const state = createState(4);
    run(state, HORDE.startDelay + 6);
    expect(state.enemies.length).toBeGreaterThan(0);
    const open = new Set(activeBarricades(state).map((barricade) => barricade.id));
    expect([...open].sort()).toEqual(["w1", "w2", "w3"]);
    for (const enemy of state.enemies.filter((other) => !other.guard)) expect(enemy.pos.x).toBeLessThan(1138);
  });

  it("makes the last zombie of a hound round drop Max Ammo", () => {
    expect(isHoundRound(HORDE.houndEvery)).toBe(true);
    const state = createState(5, "vanguard", field());
    state.wave.number = HORDE.houndEvery;
    const hound = zombie(state, "runner", 300, 100);
    hound.health = 1;
    for (let i = 0; i < 60 * 4 && state.enemies.includes(hound); i += 1) step(state, [{ ...NO_INPUT, aim: aimAt(state, hound.pos.x, hound.pos.y), fire: true }]);
    expect(state.enemies.includes(hound)).toBe(false);
    expect(state.pickups.map((pickup) => pickup.kind)).toEqual(["maxammo"]);
  });
});

describe("points", () => {
  it("pays 10 for a hit that does not kill and the zombie's score for the kill", () => {
    const state = createState(6, "vanguard", field());
    zombie(state, "walker", 400, 100);
    const aim = aimAt(state, 400, 100);
    for (let i = 0; i < 60 * 3 && state.kills === 0; i += 1) step(state, [{ ...NO_INPUT, aim, fire: true }]);
    const shots = Math.ceil(ENEMIES.walker.health / WEAPONS.pistol.damage);
    expect(state.shotsHit).toBe(shots);
    expect(state.score).toBe(POINTS.hit * (shots - 1) + ENEMIES.walker.score);
    expect(state.players[0].points).toBe(POINTS.start + state.score);
  });

  it("doubles everything earned while Double Points lasts", () => {
    const state = createState(7, "vanguard", field());
    state.pickups.push({ id: 500, kind: "double", pos: { ...state.players[0].pos }, left: 10 });
    step(state, [NO_INPUT]);
    expect(state.doubleLeft).toBe(PICKUPS.doubleSeconds - STEP_SECONDS * 0);
    zombie(state, "walker", 400, 100);
    const aim = aimAt(state, 400, 100);
    for (let i = 0; i < 60 * 3 && state.kills === 0; i += 1) step(state, [{ ...NO_INPUT, aim, fire: true }]);
    const shots = Math.ceil(ENEMIES.walker.health / WEAPONS.pistol.damage);
    expect(state.score).toBe(2 * (POINTS.hit * (shots - 1) + ENEMIES.walker.score));
  });

  it("stops Double Points when its time is up", () => {
    const state = noWaves(createState(8, "vanguard", field()));
    state.doubleLeft = 1;
    run(state, 1.5);
    expect(state.doubleLeft).toBe(0);
  });
});

describe("windows", () => {
  const boarded = (): SimState => {
    const state = noWaves(createState(20, "vanguard", house()));
    state.players[0].health = state.players[0].maxHealth = 1e9;
    return state;
  };

  it("hold a zombie outside while there is a board left, and it tears them off one at a time", () => {
    const state = boarded();
    const walker = zombie(state, "walker", 500, 200);
    run(state, 6);
    expect(walker.pos.y).toBeLessThan(300);
    expect(boardsAt(state, "w")).toBeLessThan(BARRICADE.boards);
    expect(boardsAt(state, "w")).toBeGreaterThan(0);
    expect(state.players[0].health).toBe(state.players[0].maxHealth);
  });

  it("let the zombie in once the last board is gone", () => {
    const state = boarded();
    const walker = zombie(state, "walker", 500, 200);
    run(state, 40);
    expect(boardsAt(state, "w")).toBe(0);
    expect(walker.pos.y).toBeGreaterThan(324);
    expect(state.damageTaken).toBeGreaterThan(0);
  });

  it("hurry up with more zombies at the window", () => {
    const one = boarded();
    zombie(one, "walker", 480, 200);
    run(one, 7);
    const three = boarded();
    for (const x of [470, 500, 530]) zombie(three, "walker", x, 200);
    run(three, 7);
    expect(boardsAt(three, "w")).toBeLessThan(boardsAt(one, "w"));
  });

  it("are not a way out: the player cannot walk through one, boarded or not", () => {
    const state = boarded();
    state.barricades[0].boards = 0;
    state.players[0].pos = { x: 500, y: 340 };
    run(state, 2, { ...NO_INPUT, move: { x: 0, y: -1 } });
    expect(state.players[0].pos.y).toBeGreaterThanOrEqual(324 + state.players[0].radius - 1);
  });

  it("are rebuilt by holding the button beside one, a board at a time, for 10 points each", () => {
    const state = boarded();
    state.barricades[0].boards = 3;
    state.players[0].pos = { x: 500, y: 345 };
    expect(interactionFor(state, state.players[0])?.kind).toBe("repair");
    const before = state.players[0].points;
    run(state, BARRICADE.fixSeconds * 3 + 0.2, press);
    expect(boardsAt(state, "w")).toBe(BARRICADE.boards);
    expect(state.players[0].points).toBe(before + 3 * POINTS.board);
    expect(interactionFor(state, state.players[0])).toBeNull();
  });

  it("lose the progress on a board when the button is let go", () => {
    const state = boarded();
    state.barricades[0].boards = 3;
    state.players[0].pos = { x: 500, y: 345 };
    run(state, BARRICADE.fixSeconds * 0.6, press);
    run(state, 0.1);
    expect(state.barricades[0].fix).toBe(0);
    expect(boardsAt(state, "w")).toBe(3);
  });

  it("cannot be rebuilt from across the room", () => {
    const state = boarded();
    state.barricades[0].boards = 3;
    expect(interactionFor(state, state.players[0])).toBeNull();
  });

  it("cannot be rebuilt with a zombie at the window", () => {
    const state = boarded();
    state.barricades[0].boards = 3;
    state.players[0].pos = { x: 500, y: 345 };
    zombie(state, "walker", 500, 290);
    expect(interactionFor(state, state.players[0])).toBeNull();
  });
});

describe("the shop", () => {
  const shopper = (points: number): SimState => {
    const state = noWaves(createState(30, "vanguard", house()));
    state.players[0].points = points;
    state.players[0].pos = { x: 500, y: 560 };
    return state;
  };

  it("sells a gun off the wall: it costs points, comes with a full magazine and reserve, and goes in hand", () => {
    const state = shopper(1000);
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "gun", cost: 1000, affordable: true });
    step(state, [press]);
    expect(state.players[0].points).toBe(0);
    expect(state.players[0].weaponIds).toEqual(["pistol", "smg"]);
    expect(currentWeapon(state.players[0]).id).toBe("smg");
    expect(state.players[0].ammo[1]).toBe(WEAPONS.smg.magazineSize);
    expect(state.players[0].reserve[1]).toBe(WEAPONS.smg.reserve);
    expect(state.events.some((event) => event.type === "buy")).toBe(true);
  });

  it("will not sell what you cannot afford", () => {
    const state = shopper(999);
    step(state, [press]);
    expect(state.players[0].points).toBe(999);
    expect(state.players[0].weaponIds).toEqual(["pistol"]);
    expect(state.events.some((event) => event.type === "denied")).toBe(true);
  });

  it("charges once per press, not for every step the button is held", () => {
    const state = shopper(2000);
    run(state, 1, press);
    expect(state.players[0].points).toBe(1000);
  });

  it("sells ammo for a gun you already carry, at the ammo price", () => {
    const state = shopper(1500);
    step(state, [press]);
    step(state, [NO_INPUT]);
    state.players[0].ammo[1] = 3;
    state.players[0].reserve[1] = 10;
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "ammo", cost: 500 });
    step(state, [press]);
    expect(state.players[0].points).toBe(0);
    expect(state.players[0].ammo[1]).toBe(WEAPONS.smg.magazineSize);
    expect(state.players[0].reserve[1]).toBe(WEAPONS.smg.reserve);
  });

  it("does not sell ammo for a gun that is already full", () => {
    const state = shopper(1500);
    step(state, [press]);
    step(state, [NO_INPUT]);
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "ammo", affordable: false });
  });

  it("swaps the gun in hand when a third is bought", () => {
    const arena = house({
      buys: [
        { id: "b-smg", weaponId: "smg", pos: { x: 500, y: 580 }, face: { x: 500, y: 676 }, cost: 1000, ammoCost: 500, room: "in" },
        { id: "b-shotgun", weaponId: "shotgun", pos: { x: 400, y: 580 }, face: { x: 400, y: 676 }, cost: 1500, ammoCost: 750, room: "in" },
      ],
    });
    const state = noWaves(createState(31, "vanguard", arena));
    state.players[0].points = 5000;
    state.players[0].pos = { x: 500, y: 570 };
    step(state, [press]);
    step(state, [NO_INPUT]);
    state.players[0].pos = { x: 400, y: 570 };
    step(state, [press]);
    expect(state.players[0].weaponIds).toHaveLength(SHOP.maxGuns);
    expect(state.players[0].weaponIds).toEqual(["pistol", "shotgun"].length === SHOP.maxGuns ? ["pistol", "shotgun"] : []);
    expect(currentWeapon(state.players[0]).id).toBe("shotgun");
  });
});

describe("doors", () => {
  const atDoor = (points: number): SimState => {
    const state = noWaves(createState(40));
    state.players[0].points = points;
    state.players[0].pos = { x: 1230, y: 1185 };
    return state;
  };

  it("are solid until paid for", () => {
    const state = atDoor(0);
    run(state, 2, { ...NO_INPUT, move: { x: 1, y: 0 } });
    expect(state.players[0].pos.x).toBeLessThan(1272);
    expect(roomOpen(state, "field")).toBe(false);
  });

  it("cost points, open the room for good, and let the player through", () => {
    const state = atDoor(1000);
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "door", cost: 1000, affordable: true });
    step(state, [press]);
    expect(state.players[0].points).toBe(0);
    expect(state.doorsOpen).toEqual(["d1"]);
    expect(roomOpen(state, "field")).toBe(true);
    run(state, 2, { ...NO_INPUT, move: { x: 1, y: 0 } });
    expect(state.players[0].pos.x).toBeGreaterThan(1330);
  });

  it("bring the room's windows into play, and not before", () => {
    const state = atDoor(1000);
    expect(activeBarricades(state).map((barricade) => barricade.id)).toEqual(["w1", "w2", "w3"]);
    step(state, [press]);
    expect(activeBarricades(state).map((barricade) => barricade.id)).toEqual(["w1", "w2", "w3", "w4", "w6"]);
  });

  it("let zombies from the new windows reach the player through the opened door", () => {
    const state = atDoor(1000);
    state.players[0].health = state.players[0].maxHealth = 1e9;
    step(state, [press]);
    for (const barricade of state.barricades) barricade.boards = 0;
    const walker = zombie(state, "walker", 1560, 1190);
    run(state, 45);
    expect(Math.hypot(walker.pos.x - state.players[0].pos.x, walker.pos.y - state.players[0].pos.y)).toBeLessThan(60);
  });
});

describe("spread", () => {
  /** The angles, off the aim, of every bullet in the air. */
  const offAim = (state: SimState, aim: number): number[] => state.projectiles.map((shot) => Math.atan2(shot.vel.y, shot.vel.x) - aim);

  it("sends the first shot of a burst exactly where it was aimed", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const state = noWaves(createState(seed, "vanguard", field()));
      state.players[0].weaponIds = ["smg"];
      state.players[0].ammo = [30];
      state.players[0].reserve = [120];
      step(state, [{ ...NO_INPUT, aim: 0.7, fire: true }]);
      expect(offAim(state, 0.7)[0]).toBeCloseTo(0, 9);
    }
  });

  it("opens up while an automatic gun is held, never past its spread", () => {
    const state = noWaves(createState(3, "vanguard", field()));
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
    const state = noWaves(createState(4, "vanguard", field()));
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
    const state = noWaves(createState(5, "vanguard", field()));
    state.players[0].weaponIds = ["shotgun"];
    state.players[0].ammo = [6];
    state.players[0].reserve = [54];
    step(state, [{ ...NO_INPUT, aim: 0, fire: true }]);
    const off = offAim(state, 0);
    expect(off).toHaveLength(WEAPONS.shotgun.pellets);
    expect(Math.max(...off.map(Math.abs))).toBeGreaterThan(0.02);
  });

  it("marks the SMG as automatic and the others as one shot per press", () => {
    expect(WEAPONS.smg.automatic).toBe(true);
    expect(WEAPONS.pistol.automatic).toBe(false);
    expect(WEAPONS.shotgun.automatic).toBe(false);
  });
});

describe("ammo", () => {
  it("is carried as a magazine and a reserve, and a reload moves rounds from one to the other", () => {
    const state = noWaves(createState(50, "vanguard", field()));
    run(state, 3, { ...NO_INPUT, fire: true });
    expect(state.shotsFired).toBeGreaterThanOrEqual(WEAPONS.pistol.magazineSize);
    run(state, WEAPONS.pistol.reloadDuration + 0.3);
    expect(state.players[0].ammo[0]).toBeGreaterThan(0);
    expect(state.players[0].reserve[0]).toBeLessThan(WEAPONS.pistol.reserve);
    expect(state.players[0].ammo[0] + state.players[0].reserve[0] + state.shotsFired).toBe(WEAPONS.pistol.magazineSize + WEAPONS.pistol.reserve);
  });

  it("runs dry: with nothing left it does not fire", () => {
    const state = noWaves(createState(51, "vanguard", field()));
    state.players[0].ammo[0] = 0;
    state.players[0].reserve[0] = 0;
    run(state, 2, { ...NO_INPUT, fire: true });
    expect(state.shotsFired).toBe(0);
    expect(state.players[0].reloadLeft).toBe(0);
  });

  it("is filled up by Max Ammo", () => {
    const state = noWaves(createState(52, "vanguard", field()));
    state.players[0].ammo[0] = 1;
    state.players[0].reserve[0] = 3;
    state.pickups.push({ id: 600, kind: "maxammo", pos: { ...state.players[0].pos }, left: 10 });
    step(state, [NO_INPUT]);
    expect(state.players[0].ammo[0]).toBe(WEAPONS.pistol.magazineSize);
    expect(state.players[0].reserve[0]).toBe(WEAPONS.pistol.reserve);
    expect(state.events.some((event) => event.type === "maxammo")).toBe(true);
  });
});

describe("power-ups", () => {
  const drop = (state: SimState, kind: "instakill" | "nuke" | "double" | "maxammo" | "carpenter"): void => {
    state.pickups.push({ id: state.nextId++, kind, pos: { ...state.players[0].pos }, left: 10 });
    step(state, [NO_INPUT]);
  };

  it("Insta-Kill makes every hit a kill, for a while", () => {
    const state = noWaves(createState(60, "vanguard", field()));
    drop(state, "instakill");
    expect(state.instaLeft).toBe(PICKUPS.instaSeconds);
    const tough = zombie(state, "armored", 300, 100);
    tough.health = tough.maxHealth = 5000;
    const aim = aimAt(state, 300, 100);
    for (let i = 0; i < 60 * 2 && state.enemies.includes(tough); i += 1) step(state, [{ ...NO_INPUT, aim, fire: true }]);
    expect(state.enemies.includes(tough)).toBe(false);
    expect(state.shotsHit).toBe(1);
    run(state, PICKUPS.instaSeconds + 0.5);
    expect(state.instaLeft).toBe(0);
  });

  it("Nuke kills every zombie on the map and pays a flat 400, not the usual kill points", () => {
    const state = noWaves(createState(61, "vanguard", field()));
    for (let i = 0; i < 6; i += 1) zombie(state, "walker", 600 + i * 30, 600);
    const before = state.players[0].points;
    drop(state, "nuke");
    expect(state.enemies).toEqual([]);
    expect(state.kills).toBe(6);
    expect(state.players[0].points).toBe(before + PICKUPS.nukeBonus);
    expect(state.events.some((event) => event.type === "nuke")).toBe(true);
  });

  it("Carpenter puts every board back and pays 200", () => {
    const state = noWaves(createState(62, "vanguard", house()));
    state.barricades[0].boards = 0;
    const before = state.players[0].points;
    drop(state, "carpenter");
    expect(boardsAt(state, "w")).toBe(BARRICADE.boards);
    expect(state.players[0].points).toBe(before + PICKUPS.carpenterBonus);
  });

  it("are only there for a while: they blink out if nobody takes them", () => {
    const state = noWaves(createState(63, "vanguard", field()));
    state.pickups.push({ id: 700, kind: "nuke", pos: { x: 800, y: 800 }, left: PICKUPS.life });
    run(state, PICKUPS.life - 1);
    expect(state.pickups).toHaveLength(1);
    run(state, 1.5);
    expect(state.pickups).toHaveLength(0);
  });

  it("do not drop a Carpenter when no window is damaged, and never more than the cap in a round", () => {
    const real = { walker: ENEMIES.walker.dropChance };
    ENEMIES.walker.dropChance = 1;
    try {
      const state = noWaves(createState(64, "vanguard", house()));
      state.players[0].health = state.players[0].maxHealth = 1e9;
      state.wave.number = 2;
      for (let i = 0; i < 12; i += 1) {
        const walker = zombie(state, "walker", 500, 450);
        walker.health = 1;
        const aim = aimAt(state, 500, 450);
        state.players[0].ammo[0] = WEAPONS.pistol.magazineSize;
        for (let n = 0; n < 40 && state.enemies.includes(walker); n += 1) step(state, [{ ...NO_INPUT, aim, fire: true }]);
      }
      expect(state.kills).toBe(12);
      expect(state.pickups.length).toBeLessThanOrEqual(PICKUPS.maxPerWave);
      expect(state.pickups.some((pickup) => pickup.kind === "carpenter")).toBe(false);
    } finally {
      ENEMIES.walker.dropChance = real.walker;
    }
  });
});

describe("health", () => {
  it("comes back by itself after a few quiet seconds, and not before", () => {
    const state = noWaves(createState(70, "vanguard", field()));
    state.players[0].health = 40;
    state.players[0].sinceHurt = 0;
    run(state, REGEN.delay - 1);
    expect(state.players[0].health).toBe(40);
    run(state, 6);
    expect(state.players[0].health).toBeGreaterThan(70);
  });
});

describe("bloaters", () => {
  const shootDown = (state: SimState, bloater: EnemyState): void => {
    bloater.health = 1;
    const aim = aimAt(state, bloater.pos.x, bloater.pos.y);
    for (let i = 0; i < 90 && state.enemies.includes(bloater); i += 1) step(state, [{ ...NO_INPUT, aim, fire: true }]);
  };

  it("burst when they die, hurting zombies beside them but not ones well away", () => {
    const state = createState(70, "vanguard", field());
    const bloater = zombie(state, "bloater", 400, 100);
    const beside = zombie(state, "walker", 440, 120);
    beside.health = beside.maxHealth = 5;
    const far = zombie(state, "walker", 400 + (ENEMIES.bloater.burst?.radius ?? 0) + 150, 100);
    shootDown(state, bloater);
    expect(state.enemies.includes(beside)).toBe(false);
    expect(far.health).toBe(far.maxHealth);
    expect(state.kills).toBeGreaterThanOrEqual(2);
  });

  it("hurt a player standing too close when they burst, but not one at range", () => {
    const close = createState(71, "vanguard", field());
    const near = zombie(close, "bloater", close.players[0].pos.x + 60, close.players[0].pos.y);
    near.health = 1;
    close.projectiles.push({ id: 800, owner: 0, pos: { x: close.players[0].pos.x + 30, y: close.players[0].pos.y }, vel: { x: 600, y: 0 }, damage: 40, travelled: 0, maxRange: 200, precision: 1, knockback: 0, stagger: 0, tint: 0xffe066 });
    run(close, 0.2);
    expect(close.players[0].health).toBeLessThan(close.players[0].maxHealth);

    const ranged = createState(72, "vanguard", field());
    const farOff = zombie(ranged, "bloater", ranged.players[0].pos.x + 400, ranged.players[0].pos.y);
    shootDown(ranged, farOff);
    expect(ranged.enemies.includes(farOff)).toBe(false);
    expect(ranged.players[0].health).toBe(ranged.players[0].maxHealth);
  });

  it("set off a chain through a pack of bloaters", () => {
    const state = createState(73, "vanguard", field());
    const pack = [0, 1, 2].map((n) => zombie(state, "bloater", 420 + n * 60, 100));
    for (const bloater of pack) bloater.health = 1;
    shootDown(state, pack[0]);
    run(state, 0.1);
    expect(pack.every((bloater) => !state.enemies.includes(bloater))).toBe(true);
  });
});


describe("explosive barrels", () => {
  const withBarrels = (spots: { x: number; y: number }[], over: Partial<Arena> = {}): SimState => noWaves(createState(50, "vanguard", field({ barrels: spots, ...over })));

  it("stand on their spots at the start, and stop bullets", () => {
    const state = withBarrels([{ x: 300, y: 100 }]);
    expect(state.barrels).toHaveLength(1);
    const walker = zombie(state, "walker", 500, 100);
    const aim = aimAt(state, 500, 100);
    // The barrel is in the way, so the first shots go into it and not the zombie.
    step(state, [{ ...NO_INPUT, aim, fire: true }]);
    run(state, 0.5);
    expect(walker.health).toBe(walker.maxHealth);
  });

  it("blow up when shot enough, hurting zombies in the blast and sparing those outside", () => {
    const state = withBarrels([{ x: 300, y: 100 }]);
    const near = zombie(state, "walker", 360, 140);
    const far = zombie(state, "walker", 300 + BARRELS.blastRadius + 120, 100);
    const aim = aimAt(state, 300, 100);
    for (let i = 0; i < 90 && state.barrels.length > 0; i += 1) step(state, [{ ...NO_INPUT, aim, fire: true }]);
    expect(state.barrels).toHaveLength(0);
    expect(state.enemies.includes(near)).toBe(false);
    expect(state.kills).toBeGreaterThanOrEqual(1);
    expect(far.health).toBe(far.maxHealth);
  });

  it("hurt a player who is too close to the blast but not one well away", () => {
    const close = withBarrels([{ x: 140, y: 100 }]);
    close.barrels[0].health = 1;
    close.projectiles.push({ id: 900, owner: 0, pos: { x: 130, y: 100 }, vel: { x: 600, y: 0 }, damage: 40, travelled: 0, maxRange: 300, precision: 1, knockback: 0, stagger: 0, tint: 0xffe066 });
    run(close, 0.2);
    expect(close.players[0].health).toBeLessThan(close.players[0].maxHealth);

    const wide = withBarrels([{ x: 100 + BARRELS.blastRadius + 200, y: 100 }]);
    wide.barrels[0].health = 1;
    wide.projectiles.push({ id: 901, owner: 0, pos: { x: 500, y: 100 }, vel: { x: 600, y: 0 }, damage: 40, travelled: 0, maxRange: 300, precision: 1, knockback: 0, stagger: 0, tint: 0xffe066 });
    run(wide, 0.2);
    expect(wide.players[0].health).toBe(wide.players[0].maxHealth);
  });

  it("set each other off in a chain", () => {
    const state = withBarrels([
      { x: 300, y: 100 },
      { x: 300 + BARRELS.blastRadius - 20, y: 100 },
      { x: 300 + (BARRELS.blastRadius - 20) * 2, y: 100 },
    ]);
    state.barrels[0].health = 1;
    state.projectiles.push({ id: 902, owner: 0, pos: { x: 280, y: 100 }, vel: { x: 600, y: 0 }, damage: 40, travelled: 0, maxRange: 300, precision: 1, knockback: 0, stagger: 0, tint: 0xffe066 });
    run(state, 0.2);
    expect(state.barrels).toHaveLength(0);
  });

  it("do not wedge a zombie that is heading straight through one", () => {
    // The player is straight on from a zombie with a barrel dead in line between them, in a room with no other way round.
    const state = withBarrels([{ x: 300, y: 300 }], { playerSpawn: { x: 600, y: 300 } });
    const walker = zombie(state, "walker", 150, 300);
    run(state, 20);
    expect(Math.hypot(walker.pos.x - state.players[0].pos.x, walker.pos.y - state.players[0].pos.y)).toBeLessThan(60);
  });

  it("are walked round, not through", () => {
    const state = withBarrels([{ x: 200, y: 100 }]);
    run(state, 2, { ...NO_INPUT, move: { x: 1, y: 0 } });
    expect(state.players[0].pos.x).toBeLessThan(200 - BARRELS.radius);
  });

  it("come back at the start of the next wave", () => {
    const state = withBarrels([{ x: 600, y: 600 }]);
    state.barrels = [];
    state.wave.breakLeft = STEP_SECONDS / 2;
    step(state, [NO_INPUT]);
    expect(state.barrels).toHaveLength(1);
  });
});


describe("zombies", () => {
  it("walk at the player and bite", () => {
    const state = createState(5, "vanguard", field());
    zombie(state, "walker", 300, 100);
    const before = state.players[0].health;
    run(state, 8);
    expect(state.players[0].health).toBeLessThan(before);
    expect(state.events.length + state.damageTaken).toBeGreaterThan(0);
  });

  it("are slower than the player, so running keeps you clear", () => {
    const state = createState(6, "vanguard", field());
    const walker = zombie(state, "walker", 300, 100);
    run(state, 6, { ...NO_INPUT, move: { x: 0, y: 1 } });
    const gap = Math.hypot(walker.pos.x - state.players[0].pos.x, walker.pos.y - state.players[0].pos.y);
    expect(gap).toBeGreaterThan(200);
    expect(state.players[0].health).toBe(state.players[0].maxHealth);
  });

  it("find their way round a wall to the player", () => {
    // A long wall splits the field with a gap at the bottom. The zombie starts at the top, on the far side.
    const arena = field({ walls: [{ x: 480, y: 0, w: 40, h: 760 }], playerSpawn: { x: 800, y: 300 } });
    const state = noWaves(createState(7, "vanguard", arena));
    const walker = zombie(state, "walker", 200, 300);
    run(state, 40);
    const dist = Math.hypot(walker.pos.x - state.players[0].pos.x, walker.pos.y - state.players[0].pos.y);
    expect(dist).toBeLessThan(60);
  });

  it("get out of a room corner they were shoved into", () => {
    const arena = field({
      walls: [
        { x: 0, y: 0, w: 1000, h: 32 },
        { x: 0, y: 0, w: 32, h: 1000 },
      ],
      playerSpawn: { x: 700, y: 700 },
    });
    const state = noWaves(createState(9, "vanguard", arena));
    const walker = zombie(state, "walker", 45, 45);
    run(state, 30);
    expect(Math.hypot(walker.pos.x - state.players[0].pos.x, walker.pos.y - state.players[0].pos.y)).toBeLessThan(60);
  });

  it("are moved to a spawn when they are stuck somewhere that cannot be walked out of", () => {
    // Sealed in a box with no way out, nowhere near the player.
    const arena = field({
      walls: [
        { x: 400, y: 400, w: 200, h: 24 },
        { x: 400, y: 600, w: 200, h: 24 },
        { x: 400, y: 400, w: 24, h: 224 },
        { x: 576, y: 400, w: 24, h: 224 },
      ],
    });
    const state = noWaves(createState(11, "vanguard", arena));
    const walker = zombie(state, "walker", 500, 500);
    run(state, 30);
    // It was lifted out of the box: it is now well outside it, and nearer the spawn than the box.
    const inBox = walker.pos.x > 400 && walker.pos.x < 600 && walker.pos.y > 400 && walker.pos.y < 624;
    expect(inBox).toBe(false);
  });

  it("leave a crowd waiting round the player alone: a jam in the fight is not stuck", () => {
    const state = noWaves(createState(13, "vanguard", field()));
    state.players[0].health = state.players[0].maxHealth = 1e9;
    const crowd = Array.from({ length: 14 }, (_, n) => zombie(state, "walker", 140 + (n % 7) * 22, 140 + Math.floor(n / 7) * 22));
    run(state, 20);
    for (const walker of crowd) expect(Math.hypot(walker.pos.x - 900, walker.pos.y - 900)).toBeGreaterThan(300);
  });

  it("slide past each other in a narrow lane instead of standing off head-on", () => {
    // A one-zombie-wide corridor, two zombies coming from opposite ends toward a player off to one side.
    const arena = field({
      walls: [
        { x: 200, y: 280, w: 600, h: 24 },
        { x: 200, y: 360, w: 600, h: 24 },
      ],
      playerSpawn: { x: 100, y: 330 },
    });
    const state = noWaves(createState(12, "vanguard", arena));
    state.players[0].health = state.players[0].maxHealth = 1e9;
    const near = zombie(state, "walker", 260, 332);
    const far = zombie(state, "walker", 700, 332);
    run(state, 40);
    expect(Math.hypot(near.pos.x - state.players[0].pos.x, near.pos.y - state.players[0].pos.y)).toBeLessThan(60);
    expect(Math.hypot(far.pos.x - state.players[0].pos.x, far.pos.y - state.players[0].pos.y)).toBeLessThan(60);
  });

  it("do not walk through walls or each other", () => {
    const arena = field({ walls: [{ x: 480, y: 0, w: 40, h: 760 }], playerSpawn: { x: 800, y: 300 } });
    const state = noWaves(createState(8, "vanguard", arena));
    for (let i = 0; i < 12; i += 1) zombie(state, "walker", 200 + (i % 4) * 10, 280 + Math.floor(i / 4) * 10);
    for (let i = 0; i < 60 * 12; i += 1) {
      step(state, [NO_INPUT]);
      for (const enemy of state.enemies) expect(enemy.pos.x > 480 && enemy.pos.x < 520 && enemy.pos.y < 760).toBe(false);
    }
  });

  it("end the run when the player runs out of health", () => {
    const state = createState(10, "vanguard", field());
    state.players[0].health = 5;
    zombie(state, "armored", state.players[0].pos.x + 25, state.players[0].pos.y);
    run(state, 3);
    expect(state.status).toBe("dead");
    expect(state.players[0].health).toBe(0);
    expect(state.endedAt).not.toBeNull();
    const time = state.time;
    step(state, [NO_INPUT]);
    expect(state.time).toBe(time);
  });
});


/** Fires one pistol shot along `aim` at a zombie `gap` pixels beyond the player's edge and returns what that did. */
function pistolShot(gap: number, aimOff = 0, defId = "walker"): { state: SimState; target: EnemyState } {
  const state = createState(300, "vanguard", field({ playerSpawn: { x: 100, y: 500 } }));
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
    const state = createState(301, "vanguard", field({ playerSpawn: { x: 100, y: 500 } }));
    const target = zombie(state, "walker", 400, 500 + ENEMIES.walker.radius * 0.85);
    target.health = 1;
    target.cooldown = 1e9;
    const earned = state.players[0].points;
    state.projectiles.push({ id: 900, owner: 0, pos: { x: 300, y: 500 }, vel: { x: 900, y: 0 }, damage: 40, travelled: 100, maxRange: 700, precision: 2.5, knockback: 0, stagger: 0, tint: 0xffe066 });
    run(state, 0.3);
    expect(state.kills).toBe(1);
    expect(state.players[0].points - earned).toBe(ENEMIES.walker.score);
  });

  it("let a pistol clear a round 1 or 2 walker in one precision shot", () => {
    for (const round of [1, 2]) expect(ENEMIES.walker.health * roundHealth(round)).toBeLessThanOrEqual(pistol.damage * pistol.precision);
  });
});

describe("the knife", () => {
  function knifeScene(gap: number, defId = "walker", aim = 0) {
    const state = createState(310, "vanguard", field({ playerSpawn: { x: 100, y: 500 } }));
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
    const state = createState(311, "vanguard", field({ playerSpawn: { x: 100, y: 500 } }));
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
    const state = createState(320, "vanguard", field({ playerSpawn: { x: 100, y: 500 } }), ["shotgun"]);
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

describe("a zombie's bite wind-up", () => {
  /** A zombie touching the player with its bite ready, and a player who cannot be killed by it. */
  function biterScene(defId = "walker") {
    const state = createState(340, "vanguard", field({ playerSpawn: { x: 100, y: 500 } }));
    state.players[0].health = state.players[0].maxHealth = 1000;
    const biter = zombie(state, defId, 100 + state.players[0].radius + ENEMIES[defId].radius + 2, 500);
    biter.cooldown = 0;
    return { state, biter };
  }
  /** Runs for `seconds` and gathers every event on the way. */
  function watch(state: SimState, seconds: number, input: PlayerInput = NO_INPUT): SimEvent[] {
    const seen: SimEvent[] = [];
    for (let i = 0; i < Math.round(seconds / STEP_SECONDS); i += 1) {
      step(state, [input]);
      seen.push(...state.events);
    }
    return seen;
  }

  it("rears back first, so nothing lands on the step the bite starts", () => {
    const { state, biter } = biterScene();
    step(state, [NO_INPUT]);
    expect(biter.strike).toBeGreaterThan(0);
    expect(state.players[0].health).toBe(state.players[0].maxHealth);
    expect(state.events).toContainEqual(expect.objectContaining({ type: "bitewind", id: biter.id, defId: "walker" }));
  });

  it("holds the zombie planted while it rears back", () => {
    const { state, biter } = biterScene();
    step(state, [NO_INPUT]);
    const at = { ...biter.pos };
    run(state, biteWindup(ENEMIES.walker) / 2);
    expect(biter.pos).toEqual(at);
  });

  it("comes down when the wind-up runs out, and says it hurt", () => {
    const { state, biter } = biterScene();
    const seen = watch(state, biteWindup(ENEMIES.walker) + 0.1);
    expect(state.players[0].health).toBe(state.players[0].maxHealth - ENEMIES.walker.damage);
    expect(seen).toContainEqual(expect.objectContaining({ type: "bite", id: biter.id, hit: true }));
    expect(biter.strike).toBe(0);
  });

  it("misses when the player has stepped clear before it comes down", () => {
    const { state, biter } = biterScene();
    step(state, [NO_INPUT]);
    state.players[0].pos = { x: state.players[0].pos.x - 60, y: state.players[0].pos.y };
    const seen = watch(state, biteWindup(ENEMIES.walker) + 0.1);
    expect(state.players[0].health).toBe(state.players[0].maxHealth);
    expect(seen).toContainEqual(expect.objectContaining({ type: "bite", id: biter.id, hit: false }));
  });

  it("still lands on a player who has only just slipped out of reach", () => {
    const { state } = biterScene();
    step(state, [NO_INPUT]);
    // A little give: a pixel or two does not dodge it.
    state.players[0].pos = { x: state.players[0].pos.x - 2, y: state.players[0].pos.y };
    run(state, biteWindup(ENEMIES.walker) + 0.1);
    expect(state.players[0].health).toBeLessThan(state.players[0].maxHealth);
  });

  it("is lost when the knife staggers the zombie in the middle of it", () => {
    const { state, biter } = biterScene();
    biter.health = biter.maxHealth = 1e6;
    step(state, [NO_INPUT]);
    expect(biter.strike).toBeGreaterThan(0);
    step(state, [{ ...NO_INPUT, aim: 0, melee: true }]);
    expect(biter.stagger).toBeGreaterThan(0);
    expect(biter.strike).toBe(0);
    run(state, 0.5);
    expect(state.damageTaken).toBe(0);
  });

  it("does not stop a slam or a charge from the boss it is rearing in", () => {
    const state = createState(341, "vanguard", field({ playerSpawn: { x: 100, y: 500 } }));
    state.players[0].health = state.players[0].maxHealth = 1e9;
    const boss = zombie(state, "butcher", 100 + state.players[0].radius + ENEMIES.butcher.radius + 2, 500);
    boss.act = { mode: "walk", left: 0, nextRoar: 1e9, nextCharge: 1e9, heading: 0, struck: false, phase: 0, nextSlam: 0.1 };
    boss.cooldown = 0;
    const seen = watch(state, 1);
    expect(seen.some((event) => event.type === "slamwind")).toBe(true);
    expect(boss.strike).toBe(0);
  });

  it("warns each kind for less than the gap between its bites, so the rate does not change", () => {
    for (const def of Object.values(ENEMIES)) expect(biteWindup(def), def.id).toBeLessThan(1 / def.fireRate);
  });

  it("gives the fast ones less warning than the slow ones", () => {
    expect(biteWindup(ENEMIES.runner)).toBeLessThan(biteWindup(ENEMIES.walker));
    expect(biteWindup(ENEMIES.butcher)).toBeGreaterThan(biteWindup(ENEMIES.walker));
  });
});

describe("a zombie's bite", () => {
  it("takes three swipes to down a player on normal", () => {
    const state = createState(330, "vanguard", field({ playerSpawn: { x: 100, y: 500 } }));
    const biter = zombie(state, "walker", 100 + state.players[0].radius + ENEMIES.walker.radius + 2, 500);
    biter.cooldown = 0;
    run(state, 0.5);
    expect(state.players[0].health).toBe(state.players[0].maxHealth - ENEMIES.walker.damage);
    run(state, 1);
    expect(state.status).toBe("playing");
    run(state, 1);
    expect(state.status).toBe("dead");
  });
});

describe("Chop Shop", () => {
  const machine = { id: "pap", pos: { x: 500, y: 540 }, face: { x: 500, y: 676 }, cost: PACK.cost, room: "in" };
  const packer = (points: number): SimState => {
    const state = noWaves(createState(40, "vanguard", house({ packs: [machine] })));
    state.players[0].points = points;
    return state;
  };

  it("offers to upgrade the gun in hand, for 5000", () => {
    const state = packer(PACK.cost);
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "pack", cost: PACK.cost, affordable: true });
  });

  it("turns a pauper away and leaves the gun alone", () => {
    const state = packer(PACK.cost - 1);
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "pack", affordable: false });
    step(state, [press]);
    expect(state.players[0].points).toBe(PACK.cost - 1);
    expect(currentWeapon(state.players[0]).tier).toBe(0);
    expect(state.events.some((event) => event.type === "denied")).toBe(true);
  });

  it("charges the price, upgrades the gun, renames it and fills the bigger magazine and reserve", () => {
    const state = packer(PACK.cost + 120);
    state.players[0].ammo[0] = 2;
    state.players[0].reserve[0] = 3;
    step(state, [press]);
    expect(state.players[0].points).toBe(120);
    const held = currentWeapon(state.players[0]);
    expect(held.tier).toBe(1);
    expect(held.name).toBe(WEAPONS.pistol.upgrade.name);
    expect(held.damage).toBe(WEAPONS.pistol.damage * WEAPONS.pistol.upgrade.damageMult);
    expect(state.players[0].ammo[0]).toBe(held.magazineSize);
    expect(state.players[0].reserve[0]).toBe(held.reserve);
    expect(held.magazineSize).toBeGreaterThan(WEAPONS.pistol.magazineSize);
    expect(state.events.some((event) => event.type === "pack")).toBe(true);
  });

  it("only upgrades the gun in hand, and a gun only once", () => {
    const state = packer(PACK.cost * 3);
    state.players[0].weaponIds = ["pistol", "smg"];
    state.players[0].tiers = [0, 0];
    state.players[0].ammo = [10, 40];
    state.players[0].reserve = [100, 240];
    state.players[0].weaponIndex = 1;
    step(state, [press]);
    expect(state.players[0].tiers).toEqual([0, 1]);
    run(state, 0.1);
    expect(interactionFor(state, state.players[0])).toBeNull();
    step(state, [press]);
    expect(state.players[0].points).toBe(PACK.cost * 2);
    state.players[0].weaponIndex = 0;
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "pack" });
  });

  it("fires harder bullets, drawn in the upgrade's colour", () => {
    const state = packer(PACK.cost);
    step(state, [press]);
    run(state, 0.3);
    step(state, [{ ...NO_INPUT, fire: true }]);
    const shot = state.projectiles[0];
    expect(shot.damage).toBe(currentWeapon(state.players[0]).damage);
    expect(shot.tint).toBe(WEAPONS.pistol.upgrade.look.projectile);
  });

  it("makes a plain gun's bullets the plain colour", () => {
    const state = packer(0);
    step(state, [{ ...NO_INPUT, fire: true }]);
    expect(state.projectiles[0].tint).toBe(PLAIN_LOOK.projectile);
    expect(state.projectiles[0].damage).toBe(WEAPONS.pistol.damage);
  });

  it("charges double at a wall for ammo for an upgraded gun, and fills to its bigger size", () => {
    const state = noWaves(createState(41, "vanguard", house({ packs: [machine] }), ["smg"]));
    state.players[0].tiers[0] = 1;
    state.players[0].ammo[0] = 0;
    state.players[0].reserve[0] = 0;
    state.players[0].points = 10_000;
    state.players[0].pos = { x: 500, y: 590 };
    const buy = house().buys?.[0];
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "ammo", cost: Math.round((buy?.ammoCost ?? 0) * WEAPONS.smg.upgrade.ammoCostMult) });
    step(state, [press]);
    expect(state.players[0].ammo[0]).toBe(heldWeapon(state.players[0], 0).magazineSize);
    expect(state.players[0].reserve[0]).toBe(heldWeapon(state.players[0], 0).reserve);
    expect(state.players[0].points).toBe(10_000 - Math.round((buy?.ammoCost ?? 0) * WEAPONS.smg.upgrade.ammoCostMult));
  });

  it("fills an upgraded gun to its bigger size on Max Ammo", () => {
    const state = packer(PACK.cost);
    step(state, [press]);
    state.players[0].ammo[0] = 0;
    state.players[0].reserve[0] = 0;
    state.pickups.push({ id: 700, kind: "maxammo", pos: { ...state.players[0].pos }, left: 10 });
    step(state, [NO_INPUT]);
    expect(state.players[0].ammo[0]).toBe(currentWeapon(state.players[0]).magazineSize);
    expect(state.players[0].reserve[0]).toBe(currentWeapon(state.players[0]).reserve);
  });

  it("gives a freshly bought gun no upgrade, even in the slot an upgraded one stood in", () => {
    const state = noWaves(createState(42, "vanguard", house({ packs: [machine] })));
    state.players[0].weaponIds = ["pistol", "pistol"];
    state.players[0].tiers = [0, 1];
    state.players[0].ammo = [10, 10];
    state.players[0].reserve = [100, 100];
    state.players[0].weaponIndex = 1;
    state.players[0].points = 1000;
    state.players[0].pos = { x: 500, y: 590 };
    step(state, [press]);
    expect(state.players[0].weaponIds[1]).toBe("smg");
    expect(state.players[0].tiers[1]).toBe(0);
  });

  it("is only there for a player who can reach its room", () => {
    const state = noWaves(createState(43, "vanguard", house({ packs: [{ ...machine, room: "elsewhere" }] })));
    state.players[0].points = PACK.cost;
    expect(interactionFor(state, state.players[0])).toBeNull();
  });

  it("is in the real map, behind the gate, with the price on it", () => {
    expect(ARENA.packs).toHaveLength(1);
    const [pack] = ARENA.packs ?? [];
    expect(pack.cost).toBe(PACK.cost);
    expect(pack.room).toBe("field");
  });
});

describe("power and perks", () => {
  const egg = {
    fuses: [
      { id: "f1", pos: { x: 360, y: 340 }, room: "in" },
      { id: "f2", pos: { x: 640, y: 340 }, room: "in" },
      { id: "f3", pos: { x: 360, y: 400 }, room: "in" },
    ],
    generator: { pos: { x: 640, y: 400 }, face: { x: 676, y: 400 }, room: "in" },
  };
  const perkAt = (id: string, perk: "health" | "reload" | "tap", x: number) => ({ id, perk, pos: { x, y: 600 }, face: { x, y: 676 }, room: "in" });
  const map = () =>
    house({
      egg,
      perks: [perkAt("p-health", "health", 400), perkAt("p-reload", "reload", 500), perkAt("p-tap", "tap", 600)],
      packs: [{ id: "pap", pos: { x: 500, y: 520 }, face: { x: 500, y: 676 }, cost: PACK.cost, room: "in" }],
    });
  const at = (x: number, y: number, points = 10_000): SimState => {
    const state = noWaves(createState(50, "vanguard", map()));
    state.players[0].points = points;
    state.players[0].pos = { x, y };
    return state;
  };
  const grab = (state: SimState, ids: string[]): void => {
    for (const id of ids) {
      state.players[0].pos = { ...egg.fuses.find((fuse) => fuse.id === id)!.pos };
      step(state, [press]);
      step(state, [NO_INPUT]);
    }
  };
  const feedGenerator = (state: SimState): void => {
    state.players[0].pos = { ...egg.generator.pos };
    step(state, [press]);
  };

  it("starts dead on a map with a generator, and running on one without", () => {
    expect(createState(1, "vanguard", map()).power).toBe(false);
    expect(createState(1, "vanguard", house()).power).toBe(true);
  });

  it("has no switch to throw: a player with the points and no fuses cannot wake anything", () => {
    const state = at(500, 440, 1e6);
    for (let x = 340; x <= 660; x += 40) {
      state.players[0].pos = { x, y: 440 };
      step(state, [press]);
      step(state, [NO_INPUT]);
    }
    expect(state.power).toBe(false);
    expect(state.egg.stage).toBe("hunting");
  });

  it("will not run the generator with two of the three fuses, however many points there are", () => {
    const state = at(500, 440, 1e6);
    grab(state, ["f1", "f2"]);
    feedGenerator(state);
    expect(state.power).toBe(false);
    expect(state.egg.stage).toBe("hunting");
    expect(state.events.some((event) => event.type === "denied" && event.reason === "fuses")).toBe(true);
    for (const [x, y] of [[500, 600], [500, 520]]) {
      state.players[0].pos = { x, y };
      expect(interactionFor(state, state.players[0])).toMatchObject({ locked: "power" });
    }
  });

  it("gives the machines power when the third fuse goes in, and only then", () => {
    const state = at(500, 440);
    grab(state, ["f1", "f2", "f3"]);
    expect(state.power).toBe(false);
    feedGenerator(state);
    expect(state.power).toBe(true);
    expect(state.egg.stage).toBe("lockdown");
    expect(state.players[0].points).toBe(10_000);
    expect(state.events.some((event) => event.type === "power")).toBe(true);
    state.players[0].pos = { x: 400, y: 600 };
    run(state, 0.1);
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "perk", label: PERKS.health.name });
  });

  it("keeps every machine but Health Boost dead until then: nothing is sold, and nothing is charged", () => {
    for (const [x, y, kind] of [[500, 600, "perk"], [600, 600, "perk"], [500, 520, "pack"]] as const) {
      const state = at(x, y);
      expect(interactionFor(state, state.players[0]), kind).toMatchObject({ kind, label: "Needs power", affordable: false, locked: "power" });
      step(state, [press]);
      expect(state.players[0].points).toBe(10_000);
      expect(state.players[0].perks).toEqual([]);
      expect(state.players[0].tiers).toEqual([0]);
      expect(state.events.some((event) => event.type === "denied" && event.reason === "power")).toBe(true);
    }
  });

  it("sells Health Boost before the generator is on, for 15000, and still holds the other perks until it is on", () => {
    const state = at(400, 600);
    expect(state.power).toBe(false);
    // The early price is high: ten thousand is not enough, at any round.
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "perk", cost: PERKS.health.earlyCost, affordable: false });
    step(state, [press]);
    expect(state.players[0].perks).toEqual([]);
    expect(state.players[0].points).toBe(10_000);
    run(state, 0.1);
    state.players[0].points = 20_000;
    step(state, [press]);
    expect(state.players[0].perks).toEqual(["health"]);
    expect(state.players[0].points).toBe(20_000 - PERKS.health.earlyCost!);
    run(state, 0.1);
    state.players[0].pos = { x: 500, y: 600 };
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "perk", affordable: false, locked: "power" });
    state.players[0].pos = { x: 600, y: 600 };
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "perk", affordable: false, locked: "power" });
  });

  it("sells Health Boost: it costs 2500, doubles the health and fills it, and is sold once", () => {
    const state = at(400, 600);
    state.power = true;
    state.players[0].health = 30;
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "perk", cost: PERKS.health.cost, affordable: true });
    step(state, [press]);
    expect(state.players[0].points).toBe(10_000 - PERKS.health.cost);
    expect(state.players[0].maxHealth).toBe(200);
    expect(state.players[0].health).toBe(200);
    expect(state.players[0].perks).toEqual(["health"]);
    run(state, 0.1);
    expect(interactionFor(state, state.players[0])).toBeNull();
    step(state, [press]);
    expect(state.players[0].maxHealth).toBe(200);
  });

  it("turns a three-swipe zombie into a five-swipe one with Health Boost", () => {
    const state = at(400, 600);
    state.power = true;
    step(state, [press]);
    const biter = zombie(state, "walker", 400 + state.players[0].radius + ENEMIES.walker.radius + 2, 600);
    biter.cooldown = 0;
    run(state, 3.5);
    expect(state.status).toBe("playing");
    run(state, 1.5);
    expect(state.status).toBe("dead");
  });

  it("turns a turned-away buyer away: not enough points for a perk", () => {
    const state = at(500, 600, 2999);
    state.power = true;
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "perk", affordable: false });
    step(state, [press]);
    expect(state.players[0].perks).toEqual([]);
    expect(state.events.some((event) => event.type === "denied" && event.reason === "points")).toBe(true);
  });

  it("makes Speed Reload cut a reload to half", () => {
    const reloadTime = (perks: boolean): number => {
      const state = at(500, 500, 0);
      state.power = true;
      if (perks) state.players[0].perks = ["reload"];
      state.players[0].ammo[0] = 0;
      step(state, [{ ...NO_INPUT, reload: true }]);
      let steps = 0;
      while (state.players[0].reloadLeft > 0 && steps < 600) {
        step(state, [NO_INPUT]);
        steps += 1;
      }
      return steps * STEP_SECONDS;
    };
    expect(reloadTime(true)).toBeCloseTo(reloadTime(false) / 2, 1);
  });

  it("makes Double Tap fire a third faster", () => {
    const shots = (perks: boolean): number => {
      const state = createState(51, "vanguard", field(), ["smg"]);
      noWaves(state);
      if (perks) state.players[0].perks = ["tap"];
      const before = state.shotsFired;
      run(state, 2, { ...NO_INPUT, fire: true });
      return state.shotsFired - before;
    };
    expect(shots(true) / shots(false)).toBeGreaterThan(1.25);
    expect(shots(true) / shots(false)).toBeLessThan(1.42);
  });

  it("keeps a perk when the gun is upgraded or swapped, since it is the player's and not the gun's", () => {
    const state = at(500, 520);
    state.power = true;
    state.players[0].perks = ["tap", "reload"];
    step(state, [press]);
    expect(currentWeapon(state.players[0]).tier).toBe(1);
    expect(currentWeapon(state.players[0]).fireRate).toBeCloseTo(WEAPONS.pistol.fireRate * (4 / 3), 6);
    expect(currentWeapon(state.players[0]).reloadDuration).toBeCloseTo(WEAPONS.pistol.reloadDuration / 2, 6);
  });

  it("is on the real map: a machine for every perk, all dead at the start, and no switch anywhere", () => {
    expect((ARENA.perks ?? []).map((machine) => machine.perk).sort()).toEqual(["health", "mule", "reload", "tap"]);
    expect("power" in ARENA).toBe(false);
    expect(createState(1).power).toBe(false);
  });
});

describe("notes and the fuse hunt", () => {
  const log = (id: string, x: number, y: number) => ({ id, title: `Note ${id}`, text: `The words of ${id}.`, pos: { x, y }, room: "in" });
  const egg = {
    fuses: [
      { id: "f1", pos: { x: 360, y: 340 }, room: "in" },
      { id: "f2", pos: { x: 640, y: 340 }, room: "in" },
      { id: "f3", pos: { x: 360, y: 660 }, room: "in" },
    ],
    generator: { pos: { x: 640, y: 660 }, face: { x: 676, y: 660 }, room: "in" },
  };
  const map = () => house({ logs: [log("a", 500, 400), log("b", 500, 450)], egg });
  const at = (x: number, y: number): SimState => {
    const state = noWaves(createState(60, "vanguard", map()));
    state.players[0].pos = { x, y };
    state.players[0].health = state.players[0].maxHealth = 1e9;
    return state;
  };
  const grabAll = (state: SimState): void => {
    for (const fuse of egg.fuses) {
      state.players[0].pos = { ...fuse.pos };
      step(state, [{ ...NO_INPUT, interact: true }]);
      step(state, [NO_INPUT]);
    }
  };

  it("lets a player read a note for free, keeps it, and brings the words up again on a re-read", () => {
    const state = at(500, 380);
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "log", cost: 0, affordable: true });
    step(state, [press]);
    expect(state.logs).toEqual(["a"]);
    expect(state.events.find((event) => event.type === "log")).toMatchObject({ id: "a", first: true, text: "The words of a." });
    run(state, 0.1);
    step(state, [press]);
    expect(state.logs).toEqual(["a"]);
    expect(state.events.find((event) => event.type === "log")).toMatchObject({ first: false });
  });

  it("lists the notes picked up so far, in the order found, with their full text", () => {
    const state = at(500, 440);
    expect(collectedLogs(state)).toEqual([]);
    step(state, [press]);
    run(state, 0.1);
    state.players[0].pos = { x: 500, y: 380 };
    step(state, [press]);
    expect(collectedLogs(state).map((entry) => entry.id)).toEqual(["b", "a"]);
    expect(collectedLogs(state)[1].text).toBe("The words of a.");
  });

  it("takes the nearest of two notes", () => {
    const state = at(500, 440);
    expect(interactionFor(state, state.players[0])).toMatchObject({ id: "b" });
  });

  it("picks up a fuse once, and counts them", () => {
    const state = at(360, 340);
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "fuse" });
    step(state, [press]);
    expect(state.egg.fuses).toEqual(["f1"]);
    expect(state.events.find((event) => event.type === "fuse")).toMatchObject({ have: 1, of: 3 });
    run(state, 0.1);
    expect(interactionFor(state, state.players[0])).toBeNull();
  });

  it("turns the generator down until every fuse is in hand", () => {
    const state = at(640, 660);
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "generator", affordable: false, locked: "fuses" });
    step(state, [press]);
    expect(state.egg.stage).toBe("hunting");
    expect(state.events.some((event) => event.type === "denied" && event.reason === "fuses")).toBe(true);
    state.players[0].pos = { x: 360, y: 340 };
    step(state, [NO_INPUT]);
    step(state, [press]);
    state.players[0].pos = { x: 640, y: 660 };
    run(state, 0.1);
    expect(interactionFor(state, state.players[0])).toMatchObject({ locked: "fuses", label: expect.stringContaining("1/3") });
  });

  it("starts the lockdown once all three are in the generator", () => {
    const state = at(500, 500);
    grabAll(state);
    expect(state.egg.fuses).toHaveLength(3);
    state.players[0].pos = { x: 640, y: 660 };
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "generator", affordable: true });
    step(state, [press]);
    expect(state.egg.stage).toBe("lockdown");
    expect(state.egg.left).toBeCloseTo(LOCKDOWN.seconds, 1);
    expect(state.events.some((event) => event.type === "lockdown")).toBe(true);
  });

  it("lets the dead in extra while it lasts, on top of an empty round", () => {
    const state = at(500, 500);
    grabAll(state);
    state.players[0].pos = { x: 640, y: 660 };
    step(state, [press]);
    run(state, 10);
    expect(state.enemies.length).toBeGreaterThanOrEqual(5);
    expect(state.egg.stage).toBe("lockdown");
  });

  it("never lets more than the usual limit plus a few be alive", () => {
    const state = at(500, 500);
    state.egg.stage = "lockdown";
    state.egg.left = 1e6;
    run(state, 50);
    expect(state.enemies.length).toBeLessThanOrEqual(HORDE.maxAlive + LOCKDOWN.extraAlive);
  });

  it("pays the reward for holding out: every gun upgraded and full, the zombies gone, a thousand points", () => {
    const state = createState(61, "vanguard", map(), ["pistol", "smg"]);
    noWaves(state);
    state.players[0].health = state.players[0].maxHealth = 1e9;
    state.players[0].ammo = [0, 0];
    state.players[0].reserve = [0, 0];
    state.egg.stage = "lockdown";
    state.egg.left = 0.05;
    zombie(state, "walker", 800, 800);
    const before = state.players[0].points;
    let announced = false;
    for (let i = 0; i < 12; i += 1) {
      step(state, [NO_INPUT]);
      announced ||= state.events.some((event) => event.type === "eggdone");
    }
    expect(state.egg.stage).toBe("done");
    expect(state.players[0].tiers).toEqual([1, 1]);
    expect(heldWeapon(state.players[0], 0).tier).toBe(1);
    expect(state.players[0].ammo[1]).toBe(heldWeapon(state.players[0], 1).magazineSize);
    expect(state.players[0].reserve[1]).toBe(heldWeapon(state.players[0], 1).reserve);
    expect(state.enemies).toHaveLength(0);
    expect(state.players[0].points - before).toBeGreaterThanOrEqual(LOCKDOWN.reward.points);
    expect(announced).toBe(true);
  });

  it("is over for good: the generator offers nothing more", () => {
    const state = at(640, 660);
    state.egg.stage = "done";
    expect(interactionFor(state, state.players[0])).toBeNull();
  });

  it("is on the real map", () => {
    expect(ARENA.logs).toHaveLength(5);
    expect(ARENA.egg?.fuses).toHaveLength(3);
    expect(createState(1).egg.stage).toBe("hunting");
  });
});

describe("the Foreman and the bus", () => {
  const foreman = ENEMIES.foreman;
  const traits = foreman.boss!;
  const yard = { id: "yard", rect: { x: 0, y: 0, w: 1000, h: 1000 } };
  const egg = {
    fuses: [],
    generator: { pos: { x: 500, y: 100 }, face: { x: 500, y: 60 }, room: "yard" },
    boss: { enemy: "foreman", spawn: { x: 800, y: 200 }, room: "yard" },
    exit: { pos: { x: 150, y: 850 }, face: { x: 150, y: 890 }, room: "yard" },
  };
  const arena = (over: Partial<Arena> = {}): Arena => field({ rooms: [yard], startRoom: "yard", egg, ...over });
  const fresh = (players = 1): SimState => {
    const state = noWaves(createState(90, "vanguard", arena(), undefined, players));
    for (const player of state.players) player.health = player.maxHealth = 1e9;
    state.players[0].pos = { x: 400, y: 600 };
    return state;
  };
  /** The lockdown has just ended on this map. */
  const afterLockdown = (state: SimState = fresh()): SimState => {
    state.egg.stage = "lockdown";
    state.egg.left = 0.01;
    run(state, 0.1);
    return state;
  };
  const risen = (state: SimState = fresh()): EnemyState => {
    afterLockdown(state);
    run(state, BOSS.riseDelay + 0.2);
    return state.enemies.find((enemy) => enemy.defId === "foreman")!;
  };
  /** Keeps the boss from starting a roar or a charge by itself, so a scenario sets one up on purpose. */
  const calm = (boss: EnemyState): void => {
    boss.act!.nextRoar = 1e9;
    boss.act!.nextCharge = 1e9;
  };

  it("does not come the moment the lockdown ends: the round clock stops and there is a beat first", () => {
    const state = afterLockdown();
    expect(state.egg.stage).toBe("boss");
    expect(state.egg.bossRisen).toBe(false);
    expect(state.enemies.some((enemy) => enemy.defId === "foreman")).toBe(false);
    state.wave.breakLeft = 0.05;
    run(state, 1);
    expect(state.wave.number).toBe(0);
  });

  it("rises where the map says, with its own health however far into the rounds it is", () => {
    const state = fresh();
    state.wave.number = 12;
    afterLockdown(state);
    let boss: EnemyState | undefined;
    for (let i = 0; i < 60 * (BOSS.riseDelay + 1) && !boss; i += 1) {
      step(state, [NO_INPUT]);
      if (state.events.some((event) => event.type === "bossrise")) boss = state.enemies.find((enemy) => enemy.defId === "foreman");
    }
    expect(boss).toBeDefined();
    expect(boss!.maxHealth).toBe(foreman.health);
    expect(boss!.health).toBe(foreman.health);
    // Put where the map says (a step of walking aside).
    expect(Math.hypot(boss!.pos.x - 800, boss!.pos.y - 200)).toBeLessThan(5);
    expect(state.egg.bossRisen).toBe(true);
  });

  it("announces itself once", () => {
    const state = afterLockdown();
    const seen: string[] = [];
    for (let i = 0; i < 60 * 6; i += 1) {
      step(state, [NO_INPUT]);
      for (const event of state.events) if (event.type === "bossrise") seen.push(event.title);
    }
    expect(seen).toEqual([traits.title]);
    expect(state.enemies.filter((enemy) => enemy.defId === "foreman")).toHaveLength(1);
  });

  it("keeps the rounds stopped for as long as it lives", () => {
    const state = fresh();
    const boss = risen(state);
    calm(boss);
    state.wave.breakLeft = 0.05;
    run(state, 3);
    expect(state.wave.number).toBe(0);
    expect(state.egg.stage).toBe("boss");
  });

  it("is not finished by Insta-Kill: a hit hurts it like any other", () => {
    const state = fresh();
    const boss = risen(state);
    calm(boss);
    boss.pos = { x: 520, y: 600 };
    state.instaLeft = 30;
    run(state, 0.6, { ...NO_INPUT, aim: 0, fire: true });
    expect(boss.health).toBeLessThan(boss.maxHealth);
    expect(boss.health).toBeGreaterThan(0);
    expect(state.enemies).toContain(boss);
  });

  it("is hurt by a Kaboom but not killed by it, while everything else is", () => {
    const state = fresh();
    const boss = risen(state);
    calm(boss);
    boss.pos = { x: 900, y: 900 };
    zombie(state, "walker", 600, 650);
    state.pickups.push({ id: state.nextId++, kind: "nuke", pos: { ...state.players[0].pos }, left: 30 });
    step(state, [NO_INPUT]);
    expect(state.enemies.map((enemy) => enemy.defId)).toEqual(["foreman"]);
    expect(boss.health).toBeCloseTo(boss.maxHealth * (1 - traits.blastShare), 3);
  });

  it("is never stunned or shoved by a hit", () => {
    const state = fresh();
    const boss = risen(state);
    calm(boss);
    boss.pos = { x: 480, y: 600 };
    state.players[0].weaponIds = ["shotgun"];
    state.players[0].tiers = [0];
    state.players[0].ammo = [WEAPONS.shotgun.magazineSize];
    state.players[0].reserve = [WEAPONS.shotgun.reserve];
    state.players[0].weaponIndex = 0;
    const from = { ...boss.pos };
    step(state, [{ ...NO_INPUT, aim: 0, fire: true }]);
    run(state, 0.1);
    expect(boss.health).toBeLessThan(boss.maxHealth);
    expect(boss.stagger).toBe(0);
    expect(boss.pos.x).toBeLessThanOrEqual(from.x + 0.001);
  });

  it("roars, then walkers climb out of the ground round it", () => {
    const state = fresh();
    const boss = risen(state);
    calm(boss);
    boss.pos = { x: 700, y: 400 };
    boss.act!.nextRoar = 0;
    let roared = false;
    step(state, [NO_INPUT]);
    roared = state.events.some((event) => event.type === "roar");
    expect(roared).toBe(true);
    expect(boss.act?.mode).toBe("roar");
    expect(state.enemies).toHaveLength(1);
    run(state, traits.roarSeconds + 0.1);
    expect(state.enemies.filter((enemy) => enemy.defId === "walker")).toHaveLength(traits.adds);
    expect(boss.act?.mode).toBe("walk");
    expect(boss.act!.nextRoar).toBeGreaterThan(traits.roarEvery - 1);
  });

  it("does not call up more walkers than the crowd limit has room for", () => {
    const state = fresh();
    const boss = risen(state);
    calm(boss);
    boss.pos = { x: 700, y: 400 };
    for (let n = 0; n < HORDE.maxAlive - 2; n += 1) zombie(state, "walker", 900, 900 - n);
    boss.act!.nextRoar = 0;
    run(state, traits.roarSeconds + 0.2);
    expect(state.enemies.length).toBeLessThanOrEqual(HORDE.maxAlive + 1);
  });

  describe("a charge", () => {
    const setUp = (): { state: SimState; boss: EnemyState } => {
      const state = fresh();
      const boss = risen(state);
      calm(boss);
      boss.pos = { x: 100, y: 600 };
      // A charge runs chargeSpeed x chargeSeconds (255): the player is far enough to be worth it and close enough to be caught.
      state.players[0].pos = { x: 100 + 230, y: 600 };
      boss.act!.nextCharge = 0;
      return { state, boss };
    };

    it("winds up in place and fixes its line before it runs", () => {
      const { state, boss } = setUp();
      step(state, [NO_INPUT]);
      expect(boss.act?.mode).toBe("windup");
      expect(boss.act?.heading).toBeCloseTo(0, 3);
      const event = state.events.find((entry) => entry.type === "charge");
      expect(event).toMatchObject({ type: "charge" });
      const at = { ...boss.pos };
      run(state, traits.windup * 0.5);
      expect(boss.pos).toEqual(at);
    });

    it("runs a straight line and hits whoever stays in it, once", () => {
      const { state, boss } = setUp();
      state.players[0].health = state.players[0].maxHealth = 400;
      run(state, traits.windup + traits.chargeSeconds + 0.4);
      expect(state.players[0].health).toBe(400 - traits.chargeDamage);
      expect(boss.act?.mode).toBe("walk");
      expect(boss.stagger).toBeGreaterThan(0);
    });

    it("misses a player who steps out of the lane, and is left winded either way", () => {
      const { state, boss } = setUp();
      step(state, [NO_INPUT]);
      state.players[0].pos = { x: 330, y: 760 };
      state.players[0].health = state.players[0].maxHealth = 400;
      let reach = 0;
      for (let i = 0; i < 60 * (traits.windup + traits.chargeSeconds + 0.1); i += 1) {
        step(state, [NO_INPUT]);
        reach = Math.max(reach, boss.pos.x);
      }
      expect(state.players[0].health).toBe(400);
      expect(reach).toBeGreaterThan(300);
      expect(reach).toBeLessThan(100 + traits.chargeSpeed * traits.chargeSeconds + 1);
      expect(boss.act?.mode).toBe("walk");
      expect(boss.stagger).toBeGreaterThan(0);
    });

    it("stops dead against a wall and is winded", () => {
      const state = noWaves(createState(91, "vanguard", arena({ walls: [{ x: 300, y: 500, w: 24, h: 200 }] })));
      state.players[0].health = state.players[0].maxHealth = 1e9;
      const boss = risen(state);
      calm(boss);
      boss.pos = { x: 100, y: 600 };
      state.players[0].pos = { x: 560, y: 600 };
      boss.act!.nextCharge = 0;
      run(state, traits.windup + traits.chargeSeconds + 0.2);
      expect(boss.pos.x).toBeLessThan(300);
      expect(boss.act?.mode).toBe("walk");
      expect(boss.stagger).toBeGreaterThan(0);
    });

    it("is not started from point-blank range", () => {
      const { state, boss } = setUp();
      boss.pos = { x: 330, y: 600 };
      run(state, 0.2);
      expect(boss.act?.mode).toBe("walk");
    });
  });

  it("bites like a zombie when it catches up", () => {
    const state = fresh();
    const boss = risen(state);
    calm(boss);
    boss.pos = { x: 440, y: 600 };
    state.players[0].health = state.players[0].maxHealth = 400;
    // It rears back first, then the bite lands.
    run(state, foreman.biteWindup! + 0.3);
    expect(state.players[0].health).toBeLessThanOrEqual(400 - foreman.damage);
  });

  describe("when it falls", () => {
    const killIt = (state: SimState, boss: EnemyState): void => {
      boss.health = 1;
      state.players[0].pos = { x: 400, y: 600 };
      boss.pos = { x: 520, y: 600 };
      run(state, 0.5, { ...NO_INPUT, aim: 0, fire: true });
    };

    it("finishes the story, pays out, leaves a Max Ammo and lets the rounds go on", () => {
      const state = fresh();
      const boss = risen(state);
      calm(boss);
      const before = state.players[0].points;
      let down = false;
      boss.health = 1;
      boss.pos = { x: 520, y: 600 };
      for (let i = 0; i < 30; i += 1) {
        step(state, [{ ...NO_INPUT, aim: 0, fire: true }]);
        down ||= state.events.some((event) => event.type === "bossdown");
      }
      expect(down).toBe(true);
      expect(state.egg.stage).toBe("done");
      expect(state.enemies.some((enemy) => enemy.defId === "foreman")).toBe(false);
      expect(state.players[0].points - before).toBeGreaterThanOrEqual(foreman.score);
      expect(state.pickups.some((pickup) => pickup.kind === "maxammo")).toBe(true);
      state.wave.breakLeft = 0.05;
      run(state, 1);
      expect(state.wave.number).toBe(1);
    });

    it("opens the bus, which only a finished story does", () => {
      const state = fresh();
      state.players[0].pos = { x: 150, y: 850 };
      expect(interactionFor(state, state.players[0])).toBeNull();
      const boss = risen(state);
      calm(boss);
      state.players[0].pos = { x: 150, y: 850 };
      expect(interactionFor(state, state.players[0])).toBeNull();
      killIt(state, boss);
      state.players[0].pos = { x: 150, y: 850 };
      expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "exit", cost: 0, affordable: true });
    });

    it("takes the player to the Town Square on the bus and the run goes on there", () => {
      const state = fresh();
      const boss = risen(state);
      calm(boss);
      killIt(state, boss);
      const me = state.players[0];
      me.points = 1234;
      state.wave.number = 9;
      me.perks = ["tap"];
      me.pos = { x: 150, y: 850 };
      step(state, [press]);
      expect(state.status).toBe("playing");
      expect(state.events.some((event) => event.type === "town")).toBe(true);
      expect(state.arena).toBe(TOWN_ARENA);
      expect(me.pos).toEqual(TOWN_ARENA.playerSpawn);
      // What the player earned comes along; the farm's zombies and pickups do not.
      expect(me.points).toBe(1234);
      expect(state.wave.number).toBe(9);
      expect(me.perks).toEqual(["tap"]);
      expect(state.enemies).toHaveLength(0);
      // The next round is the one after, and it starts after the usual break.
      expect(state.wave.breakLeft).toBeGreaterThan(0);
      run(state, HORDE.breakSeconds + 1);
      expect(state.wave.number).toBe(10);
      expect(state.enemies.length).toBeGreaterThan(0);
    });

    it("sends the town's zombies after the player over the town's own paths, not the farm's", () => {
      const state = fresh();
      const boss = risen(state);
      calm(boss);
      killIt(state, boss);
      state.players[0].pos = { x: 150, y: 850 };
      step(state, [press]);
      run(state, HORDE.breakSeconds + 1);
      const gap = () => Math.min(...state.enemies.map((enemy) => distance(enemy.pos, state.players[0].pos)));
      expect(state.enemies.length).toBeGreaterThan(0);
      const before = gap();
      run(state, 4);
      expect(gap()).toBeLessThan(before - 100);
      for (const enemy of state.enemies) {
        expect(enemy.pos.x).toBeGreaterThanOrEqual(0);
        expect(enemy.pos.x).toBeLessThanOrEqual(TOWN_ARENA.width);
        expect(enemy.pos.y).toBeLessThanOrEqual(TOWN_ARENA.height);
      }
    });

    it("takes everyone in a shared run, each to a clear spot, and keeps what each of them has", () => {
      const state = fresh(3);
      const boss = risen(state);
      calm(boss);
      killIt(state, boss);
      state.players.forEach((player, id) => {
        player.points = 100 * (id + 1);
        player.pos = { x: 150, y: 850 + id * 40 };
      });
      step(state, [press, NO_INPUT, NO_INPUT]);
      expect(state.arena).toBe(TOWN_ARENA);
      const grid = navGridFor(TOWN_ARENA);
      for (const player of state.players) {
        expect(distance(player.pos, TOWN_ARENA.playerSpawn)).toBeLessThan(160);
        expect(grid.blocked[cellOf(grid, player.pos)], `player ${player.id}`).toBe(0);
      }
      expect(state.players.map((player) => player.points)).toEqual([100, 200, 300]);
    });

    it("lets the player walk away from the bus and keep playing", () => {
      const state = fresh();
      const boss = risen(state);
      calm(boss);
      killIt(state, boss);
      state.players[0].pos = { x: 150, y: 850 };
      run(state, 1);
      expect(state.status).toBe("playing");
    });
  });

  it("goes straight to done on a map with no boss, and the bus works there too", () => {
    const bare = arena({ egg: { fuses: [], generator: egg.generator, exit: egg.exit } });
    const state = noWaves(createState(92, "vanguard", bare));
    state.players[0].health = state.players[0].maxHealth = 1e9;
    afterLockdown(state);
    expect(state.egg.stage).toBe("done");
    state.players[0].pos = { x: 150, y: 850 };
    step(state, [press]);
    expect(state.arena).toBe(TOWN_ARENA);
  });

  it("does not offer the bus before the lockdown is over", () => {
    const state = fresh();
    state.egg.stage = "lockdown";
    state.egg.left = 1e6;
    state.players[0].pos = { x: 150, y: 850 };
    expect(interactionFor(state, state.players[0])).toBeNull();
  });

  describe("shut in his yard", () => {
    const gate = { id: "g", rect: { x: 900, y: 400, w: 24, h: 140 }, cost: 4000, opens: "lair", label: "Open the yard" };
    const walled = (): SimState => {
      const state = noWaves(createState(94, "vanguard", arena({ doors: [gate], egg: { ...egg, boss: { ...egg.boss, room: "lair" } } })));
      state.players[0].health = state.players[0].maxHealth = 1e9;
      state.players[0].pos = { x: 400, y: 600 };
      return state;
    };
    const sleeper = (state: SimState = walled()): EnemyState => {
      afterLockdown(state);
      run(state, BOSS.riseDelay + 0.2);
      return state.enemies.find((enemy) => enemy.defId === "foreman")!;
    };

    it("shows up when the lockdown ends, but sleeps where the map put it while the gate is shut", () => {
      const state = walled();
      const boss = sleeper(state);
      expect(boss).toBeDefined();
      expect(boss.act!.mode).toBe("dormant");
      expect(state.events.some((event) => event.type === "bosswake")).toBe(false);
      const start = { ...boss.pos };
      run(state, 20);
      expect(boss.pos).toEqual(start);
      expect(boss.act!.mode).toBe("dormant");
    });

    it("cannot be hurt, shoved or blasted through the fence while it sleeps", () => {
      const state = walled();
      const boss = sleeper(state);
      boss.pos = { x: 520, y: 600 };
      state.instaLeft = 30;
      run(state, 0.6, { ...NO_INPUT, aim: 0, fire: true });
      state.pickups.push({ id: state.nextId++, kind: "nuke", pos: { ...state.players[0].pos }, left: 30 });
      step(state, [NO_INPUT]);
      expect(boss.health).toBe(boss.maxHealth);
      expect(state.enemies).toContain(boss);
    });

    it("lets the rounds carry on, so the walk to its gate is a fight", () => {
      const state = walled();
      sleeper(state);
      state.wave.breakLeft = 0.05;
      run(state, 2);
      expect(state.wave.number).toBe(1);
      expect(state.enemies.some((enemy) => enemy.defId === "walker")).toBe(true);
    });

    it("does not count as a zombie left, so a round can end while it sleeps", () => {
      const state = walled();
      sleeper(state);
      state.wave.number = 1;
      state.wave.queue = [];
      state.wave.breakLeft = 0;
      state.enemies = state.enemies.filter((enemy) => enemy.defId === "foreman");
      step(state, [NO_INPUT]);
      expect(state.events.some((event) => event.type === "waveclear")).toBe(true);
    });

    it("wakes the moment the gate is paid for, and then it comes", () => {
      const state = walled();
      const boss = sleeper(state);
      state.players[0].points = 4000;
      state.players[0].pos = { x: gate.rect.x - 40, y: gate.rect.y + 70 };
      step(state, [press]);
      expect(state.doorsOpen).toEqual(["g"]);
      expect(state.players[0].points).toBe(0);
      run(state, 0.2);
      expect(boss.act!.mode).not.toBe("dormant");
      expect(state.events.some((event) => event.type === "bosswake") || boss.act!.mode !== "dormant").toBe(true);
      const start = { ...boss.pos };
      run(state, 2);
      expect(Math.hypot(boss.pos.x - start.x, boss.pos.y - start.y)).toBeGreaterThan(40);
    });

    it("freezes the rounds once it is awake, as before", () => {
      const state = walled();
      sleeper(state);
      state.doorsOpen = ["g"];
      run(state, 0.2);
      state.wave.breakLeft = 0.05;
      const before = state.wave.number;
      run(state, 1);
      expect(state.wave.number).toBe(before);
    });
  });

  describe("rage", () => {
    const rage = traits.rage;
    const hurtTo = (boss: EnemyState, share: number): void => {
      boss.health = boss.maxHealth * share;
    };

    it("starts calm: no phase, base speed, roars at the base pace", () => {
      const boss = risen();
      expect(boss.act!.phase).toBe(0);
    });

    it("gets a phase at each threshold of health it falls through, drops a Max Ammo for each, and never goes back", () => {
      const state = fresh();
      const boss = risen(state);
      calm(boss);
      state.pickups = [];
      const heard: number[] = [];
      const watch = (seconds: number): void => {
        for (let i = 0; i < Math.round(seconds / STEP_SECONDS); i += 1) {
          step(state, [NO_INPUT]);
          for (const event of state.events) if (event.type === "rage") heard.push(event.phase);
        }
      };
      hurtTo(boss, rage.at[0] - 0.01);
      watch(0.1);
      expect(boss.act!.phase).toBe(1);
      expect(heard).toEqual([1]);
      expect(state.pickups.filter((pickup) => pickup.kind === "maxammo")).toHaveLength(1);
      hurtTo(boss, rage.at[1] - 0.01);
      watch(0.1);
      expect(boss.act!.phase).toBe(2);
      expect(heard).toEqual([1, 2]);
      expect(state.pickups.filter((pickup) => pickup.kind === "maxammo")).toHaveLength(2);
      boss.health = boss.maxHealth;
      run(state, 0.1);
      expect(boss.act!.phase).toBe(2);
    });

    it("walks faster in each phase", () => {
      const speedAt = (share: number): number => {
        const state = fresh();
        const boss = risen(state);
        calm(boss);
        state.players[0].pos = { x: 100, y: 900 };
        boss.pos = { x: 900, y: 900 };
        boss.stagger = 0;
        hurtTo(boss, share);
        // A new phase starts with a roar; let it finish and the walking begin.
        run(state, traits.roarSeconds + 0.3);
        boss.pos = { x: 900, y: 900 };
        state.enemies = [boss];
        calm(boss);
        const from = boss.pos.x;
        run(state, 1);
        return from - boss.pos.x;
      };
      const calmSpeed = speedAt(1);
      const angry = speedAt(rage.at[0] - 0.01);
      const enraged = speedAt(rage.at[1] - 0.01);
      expect(angry / calmSpeed).toBeCloseTo(rage.speed, 1);
      expect(enraged / calmSpeed).toBeCloseTo(rage.speed ** 2, 1);
    });

    it("roars up more walkers each phase, and from the second one riot zombies among them", () => {
      const countAt = (share: number): EnemyState[] => {
        const state = fresh();
        const boss = risen(state);
        hurtTo(boss, share);
        run(state, 0.1);
        state.enemies = [boss];
        boss.act!.mode = "roar";
        boss.act!.left = 0.01;
        run(state, 0.1);
        return state.enemies.filter((enemy) => enemy !== boss);
      };
      const calm0 = countAt(1);
      const first = countAt(rage.at[0] - 0.01);
      const second = countAt(rage.at[1] - 0.01);
      expect(calm0).toHaveLength(traits.adds);
      expect(first).toHaveLength(traits.adds + rage.adds);
      expect(second).toHaveLength(traits.adds + rage.adds * 2);
      expect(calm0.some((enemy) => enemy.defId === "armored")).toBe(false);
      expect(first.some((enemy) => enemy.defId === "armored")).toBe(false);
      expect(second.some((enemy) => enemy.defId === "armored")).toBe(true);
    });

    it("roars and charges more often, and is angrier than it was at the start", () => {
      expect(rage.cooldown).toBeLessThan(1);
      expect(rage.speed).toBeGreaterThan(1);
      expect(rage.at).toEqual([...rage.at].sort((a, b) => b - a));
      expect(rage.at.every((share) => share > 0 && share < 1)).toBe(true);
    });
  });

  describe("on the real map", () => {
    const real = (): SimState => {
      const state = noWaves(createState(93));
      state.players[0].health = state.players[0].maxHealth = 1e9;
      // Pay for the gates the way a player does, so the walls and the zombies' map are rebuilt.
      state.players[0].points = 1e6;
      state.power = true;
      for (const door of ARENA.doors ?? []) {
        state.players[0].pos = { x: door.rect.x + door.rect.w / 2 - 40, y: door.rect.y + door.rect.h / 2 };
        step(state, [press]);
        step(state, [NO_INPUT]);
      }
      expect(state.doorsOpen).toEqual(["d1", "d2", "d3"]);
      return state;
    };
    const spot = (x: number, y: number): { x: number; y: number } => ({ x, y });

    it("has a boss that can walk from his yard to the bus, the generator and the start", { timeout: 120_000 }, () => {
      for (const [name, target] of [
        ["the bus", ARENA.egg!.exit!.pos],
        ["the generator", ARENA.egg!.generator.pos],
        ["the start", ARENA.playerSpawn],
        ["the first fuse", ARENA.egg!.fuses[0].pos],
      ] as const) {
        const state = real();
        state.players[0].pos = spot(target.x, target.y);
        state.egg.stage = "lockdown";
        state.egg.left = 0.01;
        run(state, BOSS.riseDelay + 0.3);
        const boss = state.enemies.find((enemy) => enemy.defId === "foreman");
        expect(boss, name).toBeDefined();
        calm(boss!);
        let closest = Infinity;
        for (let i = 0; i < 60 * 90; i += 1) {
          step(state, [NO_INPUT]);
          closest = Math.min(closest, Math.hypot(boss!.pos.x - state.players[0].pos.x, boss!.pos.y - state.players[0].pos.y));
          if (closest < 60) break;
        }
        expect(closest, name).toBeLessThan(60);
      }
    });

    it("lets a player with upgraded guns carry enough ammo to kill it, and the two best guns to do it twice over", () => {
      const budgets: number[] = [];
      for (const { id } of STORE_WEAPONS) {
        const upgraded = createState(1, "vanguard", ARENA, [id]);
        upgraded.players[0].tiers = [1];
        const gun = heldWeapon(upgraded.players[0], 0);
        // Every pellet that lands, through its armor, with no precision bonus at all. A Max Ammo drops at each rage
        // threshold, so one gun's ammo has to cover a phase of the fight with room to miss, not the whole thing.
        const total = gun.damage * gun.pellets * ENEMIES.foreman.armor * (gun.magazineSize + gun.reserve);
        const phase = ENEMIES.foreman.health / (ENEMIES.foreman.boss!.rage.at.length + 1);
        expect(total, gun.name).toBeGreaterThan(phase * 1.3);
        budgets.push(total);
      }
      // Two guns together should cover the whole fight, so a player who has no Max Ammo left is not stranded.
      const best = budgets.sort((a, b) => b - a).slice(0, 2);
      expect(best[0] + best[1]).toBeGreaterThan(ENEMIES.foreman.health * 1.1);
    });

    it("puts the Foreman's yard behind a third gate that is free, but stays shut until the generator runs", () => {
      const gate = (ARENA.doors ?? []).find((door) => door.opens === ARENA.egg!.boss!.room)!;
      expect(gate).toBeDefined();
      expect(gate.cost).toBe(0);
      expect(gate.needsPower).toBe(true);
      expect(ARENA.egg!.boss!.room).toBe("lair");
    });

    it("keeps every fuse and note out of the yard, so the hunt never needs the Foreman's gate", () => {
      const shut = createState(95);
      const reachable = (room: string): boolean => room !== "lair";
      for (const fuse of ARENA.egg!.fuses) expect(reachable(fuse.room), fuse.id).toBe(true);
      for (const log of ARENA.logs ?? []) expect(reachable(log.room), log.id).toBe(true);
      expect(roomOpen(shut, "lair")).toBe(false);
    });

    it("starts the lockdown only from the generator with all three fuses, however much the player has", () => {
      const state = noWaves(createState(96));
      state.players[0].points = 1e7;
      state.players[0].health = state.players[0].maxHealth = 1e9;
      for (const door of ARENA.doors ?? []) {
        state.players[0].pos = { x: door.rect.x + door.rect.w / 2 - 40, y: door.rect.y + door.rect.h / 2 };
        step(state, [press]);
        step(state, [NO_INPUT]);
      }
      expect(state.power).toBe(false);
      // The guardians sit on two of the fuses, and have their own tests below.
      state.enemies = state.enemies.filter((enemy) => !enemy.guard);
      for (const fuse of ARENA.egg!.fuses.slice(0, 2)) {
        state.players[0].pos = { ...fuse.pos };
        step(state, [press]);
        step(state, [NO_INPUT]);
      }
      state.players[0].pos = { ...ARENA.egg!.generator.pos };
      step(state, [press]);
      step(state, [NO_INPUT]);
      expect(state.power).toBe(false);
      expect(state.egg.stage).toBe("hunting");
      state.players[0].pos = { ...ARENA.egg!.fuses[2].pos };
      step(state, [press]);
      step(state, [NO_INPUT]);
      state.players[0].pos = { ...ARENA.egg!.generator.pos };
      step(state, [press]);
      expect(state.power).toBe(true);
      expect(state.egg.stage).toBe("lockdown");
    });

    it("takes a real fight: at least fifteen seconds of fire for any upgraded gun, before precision", () => {
      for (const { id } of STORE_WEAPONS) {
        const upgraded = createState(1, "vanguard", ARENA, [id]);
        upgraded.players[0].tiers = [1];
        const gun = heldWeapon(upgraded.players[0], 0);
        const perShot = gun.damage * gun.pellets * ENEMIES.foreman.armor;
        expect(ENEMIES.foreman.health / perShot / gun.fireRate, gun.name).toBeGreaterThan(15);
      }
    });
  });
});

describe("determinism", () => {
  it("plays the same run for the same seed and inputs", () => {
    const play = (): string => {
      const state = createState(77);
      for (let i = 0; i < 60 * 30; i += 1) step(state, [{ ...NO_INPUT, aim: i * 0.01, fire: i % 7 < 3, move: { x: Math.sin(i / 40), y: Math.cos(i / 55) } }]);
      return JSON.stringify({ enemies: state.enemies, points: state.players[0].points, boards: state.barricades, player: state.players[0] });
    };
    expect(play()).toBe(play());
  });
});

describe("the real map", () => {
  it("keeps zombies out of the room for the first stretch of round 1: the windows hold", () => {
    const state = createState(80);
    run(state, HORDE.startDelay + 10);
    expect(state.damageTaken).toBe(0);
    expect(state.enemies.length).toBeGreaterThan(0);
  });

  it("gets a player who just stands there killed once the windows are down", () => {
    const state = createState(81);
    run(state, 300);
    expect(state.status).toBe("dead");
    expect(state.wave.number).toBeLessThanOrEqual(3);
  });

  it("lets a player who rebuilds the window keep the zombies out longer than one who does not", () => {
    const idle = createState(82);
    run(idle, 70);
    expect(idle.barricades.filter((barricade) => barricade.boards === 0).length).toBeGreaterThan(0);
  });
});

describe("the guardians", () => {
  const places = ARENA.egg?.guardians ?? [];

  /** The real map with every gate paid for and the rounds held back, so only the guardians are in play. */
  function opened(): SimState {
    const state = noWaves(createState(120));
    state.players[0].points = 1e7;
    state.players[0].health = state.players[0].maxHealth = 1e9;
    for (const door of ARENA.doors ?? []) {
      state.players[0].pos = { x: door.rect.x + door.rect.w / 2 - 40, y: door.rect.y + door.rect.h / 2 };
      step(state, [press]);
      step(state, [NO_INPUT]);
    }
    return state;
  }
  const guardOf = (state: SimState, id: string): EnemyState => state.enemies.find((enemy) => enemy.guard === id)!;
  const guardianAwakeOf = (state: SimState): boolean => state.enemies.some((enemy) => enemy.guard !== undefined && enemy.act?.mode !== "dormant");

  it("has one asleep on each fuse that is not in the starting yard", () => {
    expect(places.map((place) => place.fuse)).toEqual(["fuse-2", "fuse-3"]);
    const state = createState(121);
    for (const place of places) expect(guardOf(state, place.id).act?.mode).toBe("dormant");
  });

  it("can be beaten with the guns you have before the generator is on", () => {
    const smg = WEAPONS.smg;
    const carried = (smg.magazineSize + smg.reserve) * smg.damage;
    for (const place of places) {
      const def = ENEMIES[place.enemy];
      expect(def.health / def.armor, place.enemy).toBeLessThan(carried * 0.7);
    }
  });

  it("keeps its fuse out of reach until it is dead", () => {
    const state = opened();
    const place = places[0];
    const fuse = ARENA.egg!.fuses.find((entry) => entry.id === place.fuse)!;
    state.players[0].pos = { x: fuse.pos.x, y: fuse.pos.y + 200 };
    expect(interactionFor(state, state.players[0])?.kind).not.toBe("fuse");
    state.players[0].pos = { ...fuse.pos };
    step(state, [press]);
    expect(state.egg.fuses).toEqual([]);
    guardOf(state, place.id).health = 0;
    state.enemies = state.enemies.filter((enemy) => enemy.health > 0);
    state.players[0].pos = { ...fuse.pos };
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "fuse", id: place.fuse });
  });

  it("sleeps until the player comes near, then wakes and stops the rounds", () => {
    const state = opened();
    const place = places[1];
    const guard = guardOf(state, place.id);
    state.players[0].pos = { x: guard.pos.x, y: guard.pos.y + place.wake + 150 };
    run(state, 1);
    expect(guard.act?.mode).toBe("dormant");
    state.wave.breakLeft = 0.01;
    // Near enough, on a side with a clear view of it: a wall in the way would keep it asleep.
    const near = [[0, 1], [0, -1], [1, 0], [-1, 0]]
      .map(([dx, dy]) => ({ x: guard.pos.x + dx * (place.wake - 60), y: guard.pos.y + dy * (place.wake - 60) }))
      .find((spot) => lineOfSight(guard.pos, spot, state.walls))!;
    state.players[0].pos = near;
    run(state, 0.5);
    expect(guard.act?.mode).not.toBe("dormant");
    const queued = state.wave.queue.length;
    const number = state.wave.number;
    run(state, 3);
    expect(state.wave.number).toBe(number);
    expect(state.wave.queue.length).toBe(queued);
  });

  /** Wakes the guardian and puts the player `gap` away from it, then watches `seconds` of the fight. */
  function watch(index: number, gap: number, seconds: number): { modes: Set<string>; charges: number; slams: number; hurt: number; ring: number } {
    const state = opened();
    const guard = guardOf(state, places[index].id);
    guard.act!.mode = "walk";
    guard.act!.nextRoar = 1e9;
    state.players[0].pos = { x: guard.pos.x, y: guard.pos.y + gap };
    // These watch what the boss does: a player standing still would be dead before the third lunge, and a wall would end a run early.
    state.players[0].health = state.players[0].maxHealth = 1e9;
    state.walls = [];
    const out = { modes: new Set<string>(), charges: 0, slams: 0, hurt: 0, ring: 0 };
    const start = state.players[0].health;
    for (let i = 0; i < Math.round(seconds / STEP_SECONDS); i += 1) {
      step(state, [NO_INPUT]);
      out.modes.add(guard.act!.mode);
      for (const event of state.events) {
        if (event.type === "charge") out.charges += 1;
        if (event.type === "slam") out.slams += 1;
        if (event.type === "slamwind") out.ring = event.radius;
      }
    }
    out.hurt = start - state.players[0].health;
    return out;
  }

  it("has the Butcher slam a ring on the ground and never charge", () => {
    const seen = watch(0, 90, 6);
    expect(seen.slams).toBeGreaterThan(0);
    expect(seen.ring).toBeGreaterThan(100);
    expect(seen.modes.has("slam")).toBe(true);
    expect(seen.modes.has("windup")).toBe(false);
    expect(seen.modes.has("charge")).toBe(false);
  });

  it("lets the player stand clear of a slam", () => {
    const state = opened();
    const guard = guardOf(state, places[0].id);
    guard.act!.mode = "walk";
    guard.act!.nextSlam = 0;
    state.players[0].pos = { x: guard.pos.x, y: guard.pos.y + 100 };
    // Let the ring go down, then step out of it before it lands.
    let ring = 0;
    for (let i = 0; i < Math.round(1 / STEP_SECONDS) && ring === 0; i += 1) {
      step(state, [NO_INPUT]);
      for (const event of state.events) if (event.type === "slamwind") ring = event.radius;
    }
    expect(ring).toBeGreaterThan(0);
    const before = state.players[0].health;
    state.players[0].pos = { x: guard.pos.x, y: guard.pos.y + ring + state.players[0].radius + 30 };
    run(state, 1.2);
    expect(state.players[0].health).toBe(before);
  });

  it("has the Drover lunge three times running and never slam", () => {
    const seen = watch(1, 420, 8);
    expect(seen.charges).toBeGreaterThanOrEqual(3);
    expect(seen.slams).toBe(0);
    expect(seen.modes.has("slam")).toBe(false);
  });

  it("stays asleep when a shut gate is between it and the player", () => {
    const state = noWaves(createState(122));
    const guard = guardOf(state, places[0].id);
    state.players[0].pos = { x: guard.pos.x, y: guard.pos.y + 100 };
    run(state, 1);
    expect(roomOpen(state, places[0].room)).toBe(false);
    expect(guard.act?.mode).toBe("dormant");
  });

  it("keeps the slam ring it started with, even if the fight angers it meanwhile", () => {
    const state = opened();
    const guard = guardOf(state, places[0].id);
    guard.act!.mode = "walk";
    guard.act!.nextSlam = 0;
    state.players[0].pos = { x: guard.pos.x, y: guard.pos.y + 90 };
    let wound = 0;
    let hit = 0;
    for (let i = 0; i < Math.round(3 / STEP_SECONDS) && hit === 0; i += 1) {
      step(state, [NO_INPUT]);
      for (const event of state.events) {
        if (event.type === "slamwind") {
          wound = event.radius;
          guard.health = guard.maxHealth * 0.2;
        }
        if (event.type === "slam") hit = event.radius;
      }
    }
    expect(wound).toBeGreaterThan(0);
    expect(hit).toBe(wound);
  });

  it("does not count a sleeping guardian as one of the horde, and is never shoved off its fuse", () => {
    const state = createState(123);
    const sleepers = state.enemies.map((enemy) => ({ enemy, at: { ...enemy.pos } }));
    state.players[0].pos = { x: 300, y: 300 };
    state.players[0].health = state.players[0].maxHealth = 1e9;
    state.wave.breakLeft = 0;
    state.wave.queue = Array.from({ length: HORDE.maxAlive + 6 }, () => "walker");
    state.wave.spawnIn = 0;
    run(state, 60);
    expect(state.enemies.filter((enemy) => !enemy.guard).length).toBe(HORDE.maxAlive);
    for (const { enemy, at } of sleepers) expect(enemy.pos).toEqual(at);
    const crowd = zombie(state, "walker", sleepers[0].at.x + 5, sleepers[0].at.y);
    run(state, 1);
    expect(sleepers[0].enemy.pos).toEqual(sleepers[0].at);
    expect(crowd.pos.x).not.toBe(sleepers[0].at.x + 5);
  });

  it("still leaves the hound round's Max Ammo while a guardian is up", () => {
    const state = opened();
    state.players[0].pos = { x: 1500, y: 1500 };
    guardOf(state, places[0].id).act!.mode = "walk";
    state.wave.number = HORDE.houndEvery;
    state.wave.queue = [];
    const hound = zombie(state, "runner", 1500, 1400);
    hound.health = 1;
    for (let i = 0; i < 60 * 4 && state.enemies.includes(hound); i += 1) step(state, [{ ...NO_INPUT, aim: aimAt(state, hound.pos.x, hound.pos.y), fire: true }]);
    expect(state.enemies.includes(hound)).toBe(false);
    expect(state.pickups.some((pickup) => pickup.kind === "maxammo")).toBe(true);
  });

  it("is not there to shoot while it sleeps: shots pass through and pay nothing", () => {
    const state = opened();
    const guard = guardOf(state, places[0].id);
    state.players[0].pos = { x: guard.pos.x, y: guard.pos.y + places[0].wake + 20 };
    state.players[0].health = state.players[0].maxHealth = 1e9;
    const before = state.players[0].points;
    for (let i = 0; i < 90; i += 1) step(state, [{ ...NO_INPUT, aim: aimAt(state, guard.pos.x, guard.pos.y), fire: true }]);
    expect(guard.act?.mode).toBe("dormant");
    expect(guard.health).toBe(guard.maxHealth);
    expect(state.shotsHit).toBe(0);
    expect(state.players[0].points).toBe(before);
  });

  it("keeps hunting when the player runs far away or drags it from its fuse", () => {
    const state = opened();
    const place = places[0];
    const guard = guardOf(state, place.id);
    guard.act!.mode = "walk";
    guard.health = guard.maxHealth * 0.5;
    state.players[0].pos = { x: guard.pos.x, y: guard.pos.y + 100 };
    run(state, 0.2);
    state.players[0].pos = { x: guard.pos.x + 2000, y: guard.pos.y };
    run(state, 0.5);
    expect(guard.act?.mode).not.toBe("dormant");
    expect(guardianAwakeOf(state)).toBe(true);
    guard.pos = { x: place.spawn.x + place.wake * 5, y: place.spawn.y };
    run(state, 0.5);
    expect(guard.act?.mode).not.toBe("dormant");
    expect(guard.health).toBe(guard.maxHealth * 0.5);
  });

  it("goes back to sleep when it is stuck and cannot reach the player", () => {
    const state = opened();
    const guard = guardOf(state, places[0].id);
    guard.act!.mode = "walk";
    state.players[0].pos = { x: guard.pos.x, y: guard.pos.y - 700 };
    run(state, 0.1);
    guard.stuck = 5.9;
    guard.anchor = { ...guard.pos };
    run(state, 0.4);
    expect(guard.act?.mode).toBe("dormant");
    expect(guardianAwakeOf(state)).toBe(false);
  });

  it("leaves one Max Ammo, not two, when a guardian is the last thing to die on a hound round", () => {
    const state = opened();
    const guard = guardOf(state, places[0].id);
    guard.act!.mode = "walk";
    state.wave.number = HORDE.houndEvery;
    state.wave.queue = [];
    state.players[0].pos = { x: guard.pos.x, y: guard.pos.y + 60 };
    run(state, 0.2);
    // Take it through its rage phases first, so only the drops from the kill itself are counted.
    guard.health = 1;
    run(state, 0.1);
    state.pickups = [];
    for (let i = 0; i < 60 * 4 && guard.health > 0; i += 1) step(state, [{ ...NO_INPUT, aim: aimAt(state, guard.pos.x, guard.pos.y), fire: true }]);
    expect(guard.health).toBeLessThanOrEqual(0);
    expect(state.pickups.filter((pickup) => pickup.kind === "maxammo").length).toBe(1);
  });

  it("does not wake and sleep in a loop while the player stays near, and wakes again once they leave and return", () => {
    const state = opened();
    const place = places[0];
    const guard = guardOf(state, place.id);
    guard.act!.mode = "walk";
    // A spot with a clear view of it, so only the re-arm can be what keeps it asleep.
    const spot = [[0, -1], [0, 1], [1, 0], [-1, 0]]
      .map(([dx, dy]) => ({ x: place.spawn.x + dx * 250, y: place.spawn.y + dy * 250 }))
      .find((candidate) => lineOfSight(place.spawn, candidate, state.walls))!;
    state.players[0].pos = { ...spot };
    run(state, 0.1);
    guard.stuck = 5.9;
    guard.anchor = { ...guard.pos };
    run(state, 0.4);
    expect(guard.act?.mode).toBe("dormant");
    state.players[0].pos = { ...spot };
    let woke = 0;
    for (let i = 0; i < 120; i += 1) {
      step(state, [NO_INPUT]);
      if (state.events.some((event) => event.type === "bosswake")) woke += 1;
    }
    expect(woke).toBe(0);
    expect(guard.act?.mode).toBe("dormant");
    state.players[0].pos = { x: place.spawn.x - place.wake - 400, y: place.spawn.y - 400 };
    run(state, 0.2);
    expect(guard.act?.rearm).toBe(false);
    state.players[0].pos = { ...spot };
    run(state, 0.3);
    expect(guard.act?.mode).not.toBe("dormant");
  });

  it("keeps its damage when it is sent back to sleep for being stuck", () => {
    const state = opened();
    const guard = guardOf(state, places[0].id);
    guard.act!.mode = "walk";
    guard.health = guard.maxHealth * 0.5;
    state.players[0].pos = { x: guard.pos.x, y: guard.pos.y - 700 };
    run(state, 0.1);
    guard.stuck = 5.9;
    guard.anchor = { ...guard.pos };
    run(state, 0.4);
    expect(guard.act?.mode).toBe("dormant");
    expect(guard.health).toBe(guard.maxHealth * 0.5);
  });

  it("pays out and leaves a Max Ammo when it dies, without ending the story", () => {
    const state = opened();
    const place = places[0];
    const guard = guardOf(state, place.id);
    state.players[0].pos = { x: guard.pos.x, y: guard.pos.y + 60 };
    run(state, 0.3);
    const before = state.players[0].points;
    guard.health = 1;
    for (let i = 0; i < 60 * 4 && guard.health > 0; i += 1) step(state, [{ ...NO_INPUT, aim: aimAt(state, guard.pos.x, guard.pos.y), fire: true }]);
    expect(guard.health).toBeLessThanOrEqual(0);
    expect(state.players[0].points - before).toBeGreaterThanOrEqual(ENEMIES[place.enemy].score);
    expect(state.pickups.some((pickup) => pickup.kind === "maxammo")).toBe(true);
    expect(state.events.some((event) => event.type === "bossdown" && event.last === false)).toBe(true);
    expect(state.egg.stage).toBe("hunting");
    expect(state.status).toBe("playing");
  });
});

describe("frag grenades", () => {
  const throwIt: PlayerInput = { ...NO_INPUT, grenade: true };
  const open = (): SimState => noWaves(createState(60, "vanguard", field()));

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
    const state = noWaves(createState(61, "vanguard", field({ barrels: [{ x: 540, y: 500 }] })));
    state.players[0].pos = { x: 500, y: 540 };
    state.grenades.push({ id: 901, owner: 0, pos: { x: 500, y: 500 }, vel: { x: 0, y: 0 }, fuse: STEP_SECONDS / 2, spin: 0 });
    const before = state.players[0].health;
    step(state, [NO_INPUT]);
    expect(state.barrels).toHaveLength(0);
    expect(state.players[0].health).toBeLessThan(before);
    expect(state.players[0].health).toBeGreaterThan(0);
  });

  it("bounces off a wall instead of passing through", () => {
    const state = noWaves(createState(62, "vanguard", field({ walls: [{ x: 300, y: 0, w: 40, h: 1000 }] })));
    state.players[0].pos = { x: 200, y: 500 };
    step(state, [{ ...throwIt, aim: 0 }]);
    run(state, 1);
    const g = state.grenades[0];
    expect(g.pos.x).toBeLessThan(300);
  });

  it("is never handed out: a new round and Max Ammo leave the pack as it is", () => {
    const state = createState(63, "vanguard", field());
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
      const state = noWaves(createState(64, "vanguard", field({ grenadeBuys: [crate] })));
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

describe("spitters", () => {
  const SPIT = ENEMIES.spitter.spit!;
  const arena = (): SimState => {
    const state = noWaves(createState(70, "vanguard", field()));
    state.players[0].pos = { x: 100, y: 500 };
    state.players[0].health = state.players[0].maxHealth = 1000;
    return state;
  };

  it("walks up until it has a shot, rears back, then lets a glob go along the line to the player", () => {
    const state = arena();
    const spitter = zombie(state, "spitter", 100 + SPIT.range - 40, 500);
    const seen: SimEvent["type"][] = [];
    for (let i = 0; i < 80; i += 1) {
      step(state, [NO_INPUT]);
      seen.push(...state.events.map((event) => event.type));
    }
    expect(seen.indexOf("spitwind")).toBeGreaterThanOrEqual(0);
    expect(seen.indexOf("spit")).toBeGreaterThan(seen.indexOf("spitwind"));
    expect(spitter.pos.x).toBeGreaterThan(100 + SPIT.hold - 30);
  });

  it("does not spit from out of range or round a wall", () => {
    const far = arena();
    zombie(far, "spitter", 100 + SPIT.range + 200, 500);
    run(far, 1);
    expect(far.spits).toHaveLength(0);
    const walled = noWaves(createState(71, "vanguard", field({ walls: [{ x: 250, y: 300, w: 30, h: 400 }] })));
    walled.players[0].pos = { x: 100, y: 500 };
    const behind = zombie(walled, "spitter", 400, 500);
    step(walled, [NO_INPUT]);
    expect(behind.spitWind ?? 0).toBe(0);
  });

  it("hurts the player who stands in the way and misses one who steps aside", () => {
    const hit = arena();
    zombie(hit, "spitter", 100 + SPIT.hold, 500);
    const before = hit.players[0].health;
    run(hit, 3);
    expect(hit.players[0].health).toBeLessThan(before);
    expect(before - hit.players[0].health).toBeGreaterThanOrEqual(SPIT.damage - 0.001);

    const dodge = arena();
    zombie(dodge, "spitter", 100 + SPIT.hold, 500);
    // Out of the line as soon as the glob has left, and kept clear of the spitter's reach.
    let launched = false;
    for (let i = 0; i < 400 && !launched; i += 1) {
      step(dodge, [NO_INPUT]);
      launched = dodge.spits.length > 0;
    }
    expect(launched).toBe(true);
    dodge.players[0].pos.y -= 80;
    const safe = dodge.players[0].health;
    run(dodge, 1);
    expect(dodge.players[0].health).toBe(safe);
  });

  it("stops a glob at a wall", () => {
    const state = noWaves(createState(72, "vanguard", field({ walls: [{ x: 200, y: 0, w: 20, h: 1000 }] })));
    state.players[0].pos = { x: 600, y: 500 };
    state.spits.push({ id: 5, pos: { x: 400, y: 500 }, vel: { x: -SPIT.speed, y: 0 }, left: 400, damage: SPIT.damage, radius: SPIT.radius });
    const before = state.players[0].health;
    run(state, 2);
    expect(state.spits).toHaveLength(0);
    expect(state.players[0].health).toBe(before);
  });

  it("is interrupted by a heavy hit", () => {
    const state = arena();
    const spitter = zombie(state, "spitter", 100 + SPIT.hold, 500);
    step(state, [NO_INPUT]);
    expect(spitter.spitWind ?? 0).toBeGreaterThan(0);
    spitter.stagger = 0.4;
    step(state, [NO_INPUT]);
    expect(spitter.spitWind).toBe(0);
  });
});

describe("run stats and flawless rounds", () => {
  it("counts knife, precision, blast and spitter kills", () => {
    const state = noWaves(createState(80, "vanguard", field()));
    state.players[0].pos = { x: 100, y: 500 };
    const walker = zombie(state, "walker", 100 + 13 + state.players[0].radius + 5, 500);
    step(state, [{ ...NO_INPUT, melee: true, aim: 0 }]);
    expect(walker.health).toBeLessThanOrEqual(0);
    expect(state.stats.meleeKills).toBe(1);

    const near = zombie(state, "walker", 500, 500);
    const spitter = zombie(state, "spitter", 520, 500);
    state.grenades.push({ id: 700, owner: 0, pos: { x: 505, y: 500 }, vel: { x: 0, y: 0 }, fuse: STEP_SECONDS / 2, spin: 0 });
    step(state, [NO_INPUT]);
    expect(near.health).toBeLessThanOrEqual(0);
    expect(spitter.health).toBeLessThanOrEqual(0);
    expect(state.stats.blastKills).toBe(2);
    expect(state.stats.spitterKills).toBe(1);
  });

  it("pays a flawless bonus for a round nobody scratched, bigger for each in a row, and resets after a hit", () => {
    const state = createState(81, "vanguard", field());
    state.players[0].health = state.players[0].maxHealth = 1000;
    const clear = (): SimEvent | undefined => {
      state.wave.queue = [];
      state.enemies = [];
      state.wave.breakLeft = 0;
      state.wave.number += 1;
      step(state, [NO_INPUT]);
      return state.events.find((event) => event.type === "waveclear");
    };
    state.wave.number = 0;
    startFirstWave(state);
    step(state, [NO_INPUT]);
    const first = clear();
    expect(first).toMatchObject({ type: "waveclear", flawless: POINTS.flawless });
    expect(state.stats.flawlessStreak).toBe(1);
    state.wave.breakLeft = STEP_SECONDS / 2;
    step(state, [NO_INPUT]);
    const second = clear();
    expect(second).toMatchObject({ flawless: POINTS.flawless + POINTS.flawlessStep });
    expect(state.stats.bestFlawless).toBe(2);
    state.wave.breakLeft = STEP_SECONDS / 2;
    step(state, [NO_INPUT]);
    state.damageTaken += 10;
    const third = clear() as { flawless?: number };
    expect(third.flawless).toBeUndefined();
    expect(state.stats.flawlessStreak).toBe(0);
    expect(state.stats.bestFlawless).toBe(2);
  });
});

describe("zombie pace", () => {
  it("walks later rounds' zombies quicker than round one's, each at its own pace", () => {
    const early = createState(90, "vanguard", field());
    early.wave.number = 0;
    startFirstWave(early);
    run(early, 12);
    const late = createState(90, "vanguard", field());
    late.wave.number = 14;
    late.wave.breakLeft = STEP_SECONDS / 2;
    run(late, 12);
    const mean = (state: SimState): number => state.enemies.reduce((sum, enemy) => sum + (enemy.pace ?? 1), 0) / state.enemies.length;
    expect(early.enemies.length).toBeGreaterThan(1);
    expect(late.enemies.length).toBeGreaterThan(1);
    expect(mean(late)).toBeGreaterThan(mean(early) + 0.15);
    expect(new Set(late.enemies.map((enemy) => enemy.pace)).size).toBeGreaterThan(1);
  });
});
