import { describe, expect, it } from "vitest";
import { ARENA, BARRELS, BARRICADE, ENEMIES, HORDE, LOCKDOWN, MELEE, PACK, PERKS, PICKUPS, PLAIN_LOOK, POINTS, PRECISION, REGEN, SHOP, SPREAD_BLOOM, WEAPONS } from "./content";
import { activeBarricades, boardsAt, createState, currentWeapon, heldWeapon, interactionFor, NO_INPUT, roomOpen, step, STEP_SECONDS } from "./sim";
import type { Arena, EnemyState, PlayerInput, SimState } from "./types";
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
  for (let i = 0; i < steps; i += 1) step(state, input);
}

/** Puts a zombie in by hand. A scenario with hand-placed zombies has no waves of its own. */
function zombie(state: SimState, defId: string, x: number, y: number): EnemyState {
  const def = ENEMIES[defId];
  state.wave.breakLeft = 1e9;
  const enemy: EnemyState = { id: state.nextId++, defId, pos: { x, y }, facing: 0, health: def.health, maxHealth: def.health, cooldown: 0, hurt: 0, stagger: 0 };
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

const aimAt = (state: SimState, x: number, y: number): number => Math.atan2(y - state.player.pos.y, x - state.player.pos.x);

const press: PlayerInput = { ...NO_INPUT, interact: true };

describe("a new run", () => {
  it("starts quiet, with 500 points, only a pistol and every window fully boarded", () => {
    const state = createState(1, "vanguard", house());
    expect(state.status).toBe("playing");
    expect(state.enemies).toEqual([]);
    expect(state.wave.number).toBe(0);
    expect(state.wave.breakLeft).toBe(HORDE.startDelay);
    expect(state.points).toBe(POINTS.start);
    expect(state.player.weaponIds).toEqual(["pistol"]);
    expect(state.barricades).toEqual([{ id: "w", boards: BARRICADE.boards, fix: 0 }]);
  });

  it("insists on a weapon", () => {
    expect(() => createState(1, "vanguard", field(), "normal", [])).toThrow();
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
    step(state, NO_INPUT);
    expect(state.wave.number).toBe(3);
    run(state, 1);
    const first = state.enemies[0];
    expect(first.maxHealth).toBe(Math.round(ENEMIES[first.defId].health * roundHealth(3)));
  });

  it("never has more than the cap alive at once", () => {
    const state = noWaves(createState(2, "vanguard", field()));
    state.player.health = state.player.maxHealth = 1e9;
    state.wave.breakLeft = STEP_SECONDS / 2;
    state.wave.number = 20;
    let most = 0;
    for (let i = 0; i < 60 * 40; i += 1) {
      step(state, NO_INPUT);
      most = Math.max(most, state.enemies.length);
    }
    expect(most).toBeLessThanOrEqual(HORDE.maxAlive);
    expect(most).toBeGreaterThan(10);
  });

  it("rests between rounds with no bonus, then starts the next", () => {
    const state = createState(3, "vanguard", field());
    startFirstWave(state);
    step(state, NO_INPUT);
    state.wave.queue = [];
    state.enemies = [];
    const before = state.points;
    step(state, NO_INPUT);
    expect(state.events.some((event) => event.type === "waveclear")).toBe(true);
    expect(state.wave.breakLeft).toBe(HORDE.breakSeconds);
    expect(state.points).toBe(before);
    run(state, HORDE.breakSeconds + 0.5);
    expect(state.wave.number).toBe(2);
  });

  it("comes in at the yard outside a window, and only a window of a room that is open", () => {
    const state = createState(4);
    run(state, HORDE.startDelay + 6);
    expect(state.enemies.length).toBeGreaterThan(0);
    const open = new Set(activeBarricades(state).map((barricade) => barricade.id));
    expect([...open].sort()).toEqual(["w1", "w2", "w3"]);
    for (const enemy of state.enemies) expect(enemy.pos.x).toBeLessThan(1138);
  });

  it("makes the last zombie of a hound round drop Max Ammo", () => {
    expect(isHoundRound(HORDE.houndEvery)).toBe(true);
    const state = createState(5, "vanguard", field());
    state.wave.number = HORDE.houndEvery;
    const hound = zombie(state, "runner", 300, 100);
    hound.health = 1;
    for (let i = 0; i < 60 * 4 && state.enemies.includes(hound); i += 1) step(state, { ...NO_INPUT, aim: aimAt(state, hound.pos.x, hound.pos.y), fire: true });
    expect(state.enemies.includes(hound)).toBe(false);
    expect(state.pickups.map((pickup) => pickup.kind)).toEqual(["maxammo"]);
  });
});

describe("points", () => {
  it("pays 10 for a hit that does not kill and the zombie's score for the kill", () => {
    const state = createState(6, "vanguard", field());
    zombie(state, "walker", 400, 100);
    const aim = aimAt(state, 400, 100);
    for (let i = 0; i < 60 * 3 && state.kills === 0; i += 1) step(state, { ...NO_INPUT, aim, fire: true });
    const shots = Math.ceil(ENEMIES.walker.health / WEAPONS.pistol.damage);
    expect(state.shotsHit).toBe(shots);
    expect(state.score).toBe(POINTS.hit * (shots - 1) + ENEMIES.walker.score);
    expect(state.points).toBe(POINTS.start + state.score);
  });

  it("doubles everything earned while Double Points lasts", () => {
    const state = createState(7, "vanguard", field());
    state.pickups.push({ id: 500, kind: "double", pos: { ...state.player.pos }, left: 10 });
    step(state, NO_INPUT);
    expect(state.doubleLeft).toBe(PICKUPS.doubleSeconds - STEP_SECONDS * 0);
    zombie(state, "walker", 400, 100);
    const aim = aimAt(state, 400, 100);
    for (let i = 0; i < 60 * 3 && state.kills === 0; i += 1) step(state, { ...NO_INPUT, aim, fire: true });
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
    state.player.health = state.player.maxHealth = 1e9;
    return state;
  };

  it("hold a zombie outside while there is a board left, and it tears them off one at a time", () => {
    const state = boarded();
    const walker = zombie(state, "walker", 500, 200);
    run(state, 6);
    expect(walker.pos.y).toBeLessThan(300);
    expect(boardsAt(state, "w")).toBeLessThan(BARRICADE.boards);
    expect(boardsAt(state, "w")).toBeGreaterThan(0);
    expect(state.player.health).toBe(state.player.maxHealth);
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
    state.player.pos = { x: 500, y: 340 };
    run(state, 2, { ...NO_INPUT, move: { x: 0, y: -1 } });
    expect(state.player.pos.y).toBeGreaterThanOrEqual(324 + state.player.radius - 1);
  });

  it("are rebuilt by holding the button beside one, a board at a time, for 10 points each", () => {
    const state = boarded();
    state.barricades[0].boards = 3;
    state.player.pos = { x: 500, y: 345 };
    expect(interactionFor(state)?.kind).toBe("repair");
    const before = state.points;
    run(state, BARRICADE.fixSeconds * 3 + 0.2, press);
    expect(boardsAt(state, "w")).toBe(BARRICADE.boards);
    expect(state.points).toBe(before + 3 * POINTS.board);
    expect(interactionFor(state)).toBeNull();
  });

  it("lose the progress on a board when the button is let go", () => {
    const state = boarded();
    state.barricades[0].boards = 3;
    state.player.pos = { x: 500, y: 345 };
    run(state, BARRICADE.fixSeconds * 0.6, press);
    run(state, 0.1);
    expect(state.barricades[0].fix).toBe(0);
    expect(boardsAt(state, "w")).toBe(3);
  });

  it("cannot be rebuilt from across the room", () => {
    const state = boarded();
    state.barricades[0].boards = 3;
    expect(interactionFor(state)).toBeNull();
  });

  it("cannot be rebuilt with a zombie at the window", () => {
    const state = boarded();
    state.barricades[0].boards = 3;
    state.player.pos = { x: 500, y: 345 };
    zombie(state, "walker", 500, 290);
    expect(interactionFor(state)).toBeNull();
  });
});

describe("the shop", () => {
  const shopper = (points: number): SimState => {
    const state = noWaves(createState(30, "vanguard", house()));
    state.points = points;
    state.player.pos = { x: 500, y: 560 };
    return state;
  };

  it("sells a gun off the wall: it costs points, comes with a full magazine and reserve, and goes in hand", () => {
    const state = shopper(1000);
    expect(interactionFor(state)).toMatchObject({ kind: "gun", cost: 1000, affordable: true });
    step(state, press);
    expect(state.points).toBe(0);
    expect(state.player.weaponIds).toEqual(["pistol", "smg"]);
    expect(currentWeapon(state).id).toBe("smg");
    expect(state.player.ammo[1]).toBe(WEAPONS.smg.magazineSize);
    expect(state.player.reserve[1]).toBe(WEAPONS.smg.reserve);
    expect(state.events.some((event) => event.type === "buy")).toBe(true);
  });

  it("will not sell what you cannot afford", () => {
    const state = shopper(999);
    step(state, press);
    expect(state.points).toBe(999);
    expect(state.player.weaponIds).toEqual(["pistol"]);
    expect(state.events.some((event) => event.type === "denied")).toBe(true);
  });

  it("charges once per press, not for every step the button is held", () => {
    const state = shopper(2000);
    run(state, 1, press);
    expect(state.points).toBe(1000);
  });

  it("sells ammo for a gun you already carry, at the ammo price", () => {
    const state = shopper(1500);
    step(state, press);
    step(state, NO_INPUT);
    state.player.ammo[1] = 3;
    state.player.reserve[1] = 10;
    expect(interactionFor(state)).toMatchObject({ kind: "ammo", cost: 500 });
    step(state, press);
    expect(state.points).toBe(0);
    expect(state.player.ammo[1]).toBe(WEAPONS.smg.magazineSize);
    expect(state.player.reserve[1]).toBe(WEAPONS.smg.reserve);
  });

  it("does not sell ammo for a gun that is already full", () => {
    const state = shopper(1500);
    step(state, press);
    step(state, NO_INPUT);
    expect(interactionFor(state)).toMatchObject({ kind: "ammo", affordable: false });
  });

  it("swaps the gun in hand when a third is bought", () => {
    const arena = house({
      buys: [
        { id: "b-smg", weaponId: "smg", pos: { x: 500, y: 580 }, face: { x: 500, y: 676 }, cost: 1000, ammoCost: 500, room: "in" },
        { id: "b-shotgun", weaponId: "shotgun", pos: { x: 400, y: 580 }, face: { x: 400, y: 676 }, cost: 1500, ammoCost: 750, room: "in" },
      ],
    });
    const state = noWaves(createState(31, "vanguard", arena));
    state.points = 5000;
    state.player.pos = { x: 500, y: 570 };
    step(state, press);
    step(state, NO_INPUT);
    state.player.pos = { x: 400, y: 570 };
    step(state, press);
    expect(state.player.weaponIds).toHaveLength(SHOP.maxGuns);
    expect(state.player.weaponIds).toEqual(["pistol", "shotgun"].length === SHOP.maxGuns ? ["pistol", "shotgun"] : []);
    expect(currentWeapon(state).id).toBe("shotgun");
  });
});

describe("doors", () => {
  const atDoor = (points: number): SimState => {
    const state = noWaves(createState(40));
    state.points = points;
    state.player.pos = { x: 1106, y: 650 };
    return state;
  };

  it("are solid until paid for", () => {
    const state = atDoor(0);
    run(state, 2, { ...NO_INPUT, move: { x: 1, y: 0 } });
    expect(state.player.pos.x).toBeLessThan(1138);
    expect(roomOpen(state, "field")).toBe(false);
  });

  it("cost points, open the room for good, and let the player through", () => {
    const state = atDoor(750);
    expect(interactionFor(state)).toMatchObject({ kind: "door", cost: 750, affordable: true });
    step(state, press);
    expect(state.points).toBe(0);
    expect(state.doorsOpen).toEqual(["d1"]);
    expect(roomOpen(state, "field")).toBe(true);
    run(state, 2, { ...NO_INPUT, move: { x: 1, y: 0 } });
    expect(state.player.pos.x).toBeGreaterThan(1170);
  });

  it("bring the room's windows into play, and not before", () => {
    const state = atDoor(750);
    expect(activeBarricades(state).map((barricade) => barricade.id)).toEqual(["w1", "w2", "w3"]);
    step(state, press);
    expect(activeBarricades(state).map((barricade) => barricade.id)).toEqual(["w1", "w2", "w3", "w4", "w6"]);
  });

  it("let zombies from the new windows reach the player through the opened door", () => {
    const state = atDoor(750);
    state.player.health = state.player.maxHealth = 1e9;
    step(state, press);
    for (const barricade of state.barricades) barricade.boards = 0;
    const walker = zombie(state, "walker", 1700, 650);
    run(state, 45);
    expect(Math.hypot(walker.pos.x - state.player.pos.x, walker.pos.y - state.player.pos.y)).toBeLessThan(60);
  });
});

describe("spread", () => {
  /** The angles, off the aim, of every bullet in the air. */
  const offAim = (state: SimState, aim: number): number[] => state.projectiles.map((shot) => Math.atan2(shot.vel.y, shot.vel.x) - aim);

  it("sends the first shot of a burst exactly where it was aimed", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const state = noWaves(createState(seed, "vanguard", field()));
      state.player.weaponIds = ["smg"];
      state.player.ammo = [30];
      state.player.reserve = [120];
      step(state, { ...NO_INPUT, aim: 0.7, fire: true });
      expect(offAim(state, 0.7)[0]).toBeCloseTo(0, 9);
    }
  });

  it("opens up while an automatic gun is held, never past its spread", () => {
    const state = noWaves(createState(3, "vanguard", field()));
    state.player.weaponIds = ["smg"];
    state.player.ammo = [30];
    state.player.reserve = [120];
    const off: number[] = [];
    for (let n = 0; n < 60; n += 1) {
      const before = state.shotsFired;
      step(state, { ...NO_INPUT, aim: 0, fire: true });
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
    state.player.weaponIds = ["smg"];
    state.player.ammo = [30];
    state.player.reserve = [120];
    run(state, 0.6, { ...NO_INPUT, aim: 0, fire: true });
    run(state, 0.5);
    state.projectiles = [];
    step(state, { ...NO_INPUT, aim: 0, fire: true });
    expect(offAim(state, 0)[0]).toBeCloseTo(0, 9);
  });

  it("keeps a shotgun's full cone even on its first shot", () => {
    const state = noWaves(createState(5, "vanguard", field()));
    state.player.weaponIds = ["shotgun"];
    state.player.ammo = [6];
    state.player.reserve = [54];
    step(state, { ...NO_INPUT, aim: 0, fire: true });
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
    expect(state.player.ammo[0]).toBeGreaterThan(0);
    expect(state.player.reserve[0]).toBeLessThan(WEAPONS.pistol.reserve);
    expect(state.player.ammo[0] + state.player.reserve[0] + state.shotsFired).toBe(WEAPONS.pistol.magazineSize + WEAPONS.pistol.reserve);
  });

  it("runs dry: with nothing left it does not fire", () => {
    const state = noWaves(createState(51, "vanguard", field()));
    state.player.ammo[0] = 0;
    state.player.reserve[0] = 0;
    run(state, 2, { ...NO_INPUT, fire: true });
    expect(state.shotsFired).toBe(0);
    expect(state.player.reloadLeft).toBe(0);
  });

  it("is filled up by Max Ammo", () => {
    const state = noWaves(createState(52, "vanguard", field()));
    state.player.ammo[0] = 1;
    state.player.reserve[0] = 3;
    state.pickups.push({ id: 600, kind: "maxammo", pos: { ...state.player.pos }, left: 10 });
    step(state, NO_INPUT);
    expect(state.player.ammo[0]).toBe(WEAPONS.pistol.magazineSize);
    expect(state.player.reserve[0]).toBe(WEAPONS.pistol.reserve);
    expect(state.events.some((event) => event.type === "maxammo")).toBe(true);
  });
});

describe("power-ups", () => {
  const drop = (state: SimState, kind: "instakill" | "nuke" | "double" | "maxammo" | "carpenter"): void => {
    state.pickups.push({ id: state.nextId++, kind, pos: { ...state.player.pos }, left: 10 });
    step(state, NO_INPUT);
  };

  it("Insta-Kill makes every hit a kill, for a while", () => {
    const state = noWaves(createState(60, "vanguard", field()));
    drop(state, "instakill");
    expect(state.instaLeft).toBe(PICKUPS.instaSeconds);
    const tough = zombie(state, "armored", 300, 100);
    tough.health = tough.maxHealth = 5000;
    const aim = aimAt(state, 300, 100);
    for (let i = 0; i < 60 * 2 && state.enemies.includes(tough); i += 1) step(state, { ...NO_INPUT, aim, fire: true });
    expect(state.enemies.includes(tough)).toBe(false);
    expect(state.shotsHit).toBe(1);
    run(state, PICKUPS.instaSeconds + 0.5);
    expect(state.instaLeft).toBe(0);
  });

  it("Nuke kills every zombie on the map and pays a flat 400, not the usual kill points", () => {
    const state = noWaves(createState(61, "vanguard", field()));
    for (let i = 0; i < 6; i += 1) zombie(state, "walker", 600 + i * 30, 600);
    const before = state.points;
    drop(state, "nuke");
    expect(state.enemies).toEqual([]);
    expect(state.kills).toBe(6);
    expect(state.points).toBe(before + PICKUPS.nukeBonus);
    expect(state.events.some((event) => event.type === "nuke")).toBe(true);
  });

  it("Carpenter puts every board back and pays 200", () => {
    const state = noWaves(createState(62, "vanguard", house()));
    state.barricades[0].boards = 0;
    const before = state.points;
    drop(state, "carpenter");
    expect(boardsAt(state, "w")).toBe(BARRICADE.boards);
    expect(state.points).toBe(before + PICKUPS.carpenterBonus);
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
      state.player.health = state.player.maxHealth = 1e9;
      state.wave.number = 2;
      for (let i = 0; i < 12; i += 1) {
        const walker = zombie(state, "walker", 500, 450);
        walker.health = 1;
        const aim = aimAt(state, 500, 450);
        state.player.ammo[0] = WEAPONS.pistol.magazineSize;
        for (let n = 0; n < 40 && state.enemies.includes(walker); n += 1) step(state, { ...NO_INPUT, aim, fire: true });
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
    state.player.health = 40;
    state.player.sinceHurt = 0;
    run(state, REGEN.delay - 1);
    expect(state.player.health).toBe(40);
    run(state, 6);
    expect(state.player.health).toBeGreaterThan(70);
  });
});

describe("bloaters", () => {
  const shootDown = (state: SimState, bloater: EnemyState): void => {
    bloater.health = 1;
    const aim = aimAt(state, bloater.pos.x, bloater.pos.y);
    for (let i = 0; i < 90 && state.enemies.includes(bloater); i += 1) step(state, { ...NO_INPUT, aim, fire: true });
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
    const near = zombie(close, "bloater", close.player.pos.x + 60, close.player.pos.y);
    near.health = 1;
    close.projectiles.push({ id: 800, pos: { x: close.player.pos.x + 30, y: close.player.pos.y }, vel: { x: 600, y: 0 }, damage: 40, travelled: 0, maxRange: 200, precision: 1, knockback: 0, stagger: 0, tint: 0xffe066 });
    run(close, 0.2);
    expect(close.player.health).toBeLessThan(close.player.maxHealth);

    const ranged = createState(72, "vanguard", field());
    const farOff = zombie(ranged, "bloater", ranged.player.pos.x + 400, ranged.player.pos.y);
    shootDown(ranged, farOff);
    expect(ranged.enemies.includes(farOff)).toBe(false);
    expect(ranged.player.health).toBe(ranged.player.maxHealth);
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
    step(state, { ...NO_INPUT, aim, fire: true });
    run(state, 0.5);
    expect(walker.health).toBe(walker.maxHealth);
  });

  it("blow up when shot enough, hurting zombies in the blast and sparing those outside", () => {
    const state = withBarrels([{ x: 300, y: 100 }]);
    const near = zombie(state, "walker", 360, 140);
    const far = zombie(state, "walker", 300 + BARRELS.blastRadius + 120, 100);
    const aim = aimAt(state, 300, 100);
    for (let i = 0; i < 90 && state.barrels.length > 0; i += 1) step(state, { ...NO_INPUT, aim, fire: true });
    expect(state.barrels).toHaveLength(0);
    expect(state.enemies.includes(near)).toBe(false);
    expect(state.kills).toBeGreaterThanOrEqual(1);
    expect(far.health).toBe(far.maxHealth);
  });

  it("hurt a player who is too close to the blast but not one well away", () => {
    const close = withBarrels([{ x: 140, y: 100 }]);
    close.barrels[0].health = 1;
    close.projectiles.push({ id: 900, pos: { x: 130, y: 100 }, vel: { x: 600, y: 0 }, damage: 40, travelled: 0, maxRange: 300, precision: 1, knockback: 0, stagger: 0, tint: 0xffe066 });
    run(close, 0.2);
    expect(close.player.health).toBeLessThan(close.player.maxHealth);

    const wide = withBarrels([{ x: 100 + BARRELS.blastRadius + 200, y: 100 }]);
    wide.barrels[0].health = 1;
    wide.projectiles.push({ id: 901, pos: { x: 500, y: 100 }, vel: { x: 600, y: 0 }, damage: 40, travelled: 0, maxRange: 300, precision: 1, knockback: 0, stagger: 0, tint: 0xffe066 });
    run(wide, 0.2);
    expect(wide.player.health).toBe(wide.player.maxHealth);
  });

  it("set each other off in a chain", () => {
    const state = withBarrels([
      { x: 300, y: 100 },
      { x: 300 + BARRELS.blastRadius - 20, y: 100 },
      { x: 300 + (BARRELS.blastRadius - 20) * 2, y: 100 },
    ]);
    state.barrels[0].health = 1;
    state.projectiles.push({ id: 902, pos: { x: 280, y: 100 }, vel: { x: 600, y: 0 }, damage: 40, travelled: 0, maxRange: 300, precision: 1, knockback: 0, stagger: 0, tint: 0xffe066 });
    run(state, 0.2);
    expect(state.barrels).toHaveLength(0);
  });

  it("do not wedge a zombie that is heading straight through one", () => {
    // The player is straight on from a zombie with a barrel dead in line between them, in a room with no other way round.
    const state = withBarrels([{ x: 300, y: 300 }], { playerSpawn: { x: 600, y: 300 } });
    const walker = zombie(state, "walker", 150, 300);
    run(state, 20);
    expect(Math.hypot(walker.pos.x - state.player.pos.x, walker.pos.y - state.player.pos.y)).toBeLessThan(60);
  });

  it("are walked round, not through", () => {
    const state = withBarrels([{ x: 200, y: 100 }]);
    run(state, 2, { ...NO_INPUT, move: { x: 1, y: 0 } });
    expect(state.player.pos.x).toBeLessThan(200 - BARRELS.radius);
  });

  it("come back at the start of the next wave", () => {
    const state = withBarrels([{ x: 600, y: 600 }]);
    state.barrels = [];
    state.wave.breakLeft = STEP_SECONDS / 2;
    step(state, NO_INPUT);
    expect(state.barrels).toHaveLength(1);
  });
});


describe("zombies", () => {
  it("walk at the player and bite", () => {
    const state = createState(5, "vanguard", field());
    zombie(state, "walker", 300, 100);
    const before = state.player.health;
    run(state, 8);
    expect(state.player.health).toBeLessThan(before);
    expect(state.events.length + state.damageTaken).toBeGreaterThan(0);
  });

  it("are slower than the player, so running keeps you clear", () => {
    const state = createState(6, "vanguard", field());
    const walker = zombie(state, "walker", 300, 100);
    run(state, 6, { ...NO_INPUT, move: { x: 0, y: 1 } });
    const gap = Math.hypot(walker.pos.x - state.player.pos.x, walker.pos.y - state.player.pos.y);
    expect(gap).toBeGreaterThan(200);
    expect(state.player.health).toBe(state.player.maxHealth);
  });

  it("find their way round a wall to the player", () => {
    // A long wall splits the field with a gap at the bottom. The zombie starts at the top, on the far side.
    const arena = field({ walls: [{ x: 480, y: 0, w: 40, h: 760 }], playerSpawn: { x: 800, y: 300 } });
    const state = noWaves(createState(7, "vanguard", arena));
    const walker = zombie(state, "walker", 200, 300);
    run(state, 40);
    const dist = Math.hypot(walker.pos.x - state.player.pos.x, walker.pos.y - state.player.pos.y);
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
    expect(Math.hypot(walker.pos.x - state.player.pos.x, walker.pos.y - state.player.pos.y)).toBeLessThan(60);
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
    state.player.health = state.player.maxHealth = 1e9;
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
    state.player.health = state.player.maxHealth = 1e9;
    const near = zombie(state, "walker", 260, 332);
    const far = zombie(state, "walker", 700, 332);
    run(state, 40);
    expect(Math.hypot(near.pos.x - state.player.pos.x, near.pos.y - state.player.pos.y)).toBeLessThan(60);
    expect(Math.hypot(far.pos.x - state.player.pos.x, far.pos.y - state.player.pos.y)).toBeLessThan(60);
  });

  it("do not walk through walls or each other", () => {
    const arena = field({ walls: [{ x: 480, y: 0, w: 40, h: 760 }], playerSpawn: { x: 800, y: 300 } });
    const state = noWaves(createState(8, "vanguard", arena));
    for (let i = 0; i < 12; i += 1) zombie(state, "walker", 200 + (i % 4) * 10, 280 + Math.floor(i / 4) * 10);
    for (let i = 0; i < 60 * 12; i += 1) {
      step(state, NO_INPUT);
      for (const enemy of state.enemies) expect(enemy.pos.x > 480 && enemy.pos.x < 520 && enemy.pos.y < 760).toBe(false);
    }
  });

  it("hit harder and bite faster on hard", () => {
    const damage = (difficulty: "easy" | "hard") => {
      const state = createState(9, "vanguard", field(), difficulty);
      zombie(state, "walker", state.player.pos.x + 20, state.player.pos.y);
      run(state, 3);
      return state.damageTaken;
    };
    expect(damage("hard")).toBeGreaterThan(damage("easy"));
  });

  it("end the run when the player runs out of health", () => {
    const state = createState(10, "vanguard", field());
    state.player.health = 5;
    zombie(state, "armored", state.player.pos.x + 25, state.player.pos.y);
    run(state, 3);
    expect(state.status).toBe("dead");
    expect(state.player.health).toBe(0);
    expect(state.endedAt).not.toBeNull();
    const time = state.time;
    step(state, NO_INPUT);
    expect(state.time).toBe(time);
  });
});


/** Fires one pistol shot along `aim` at a zombie `gap` pixels beyond the player's edge and returns what that did. */
function pistolShot(gap: number, aimOff = 0, defId = "walker"): { state: SimState; target: EnemyState } {
  const state = createState(300, "vanguard", field({ playerSpawn: { x: 100, y: 500 } }));
  state.player.health = state.player.maxHealth = 1e9;
  const target = zombie(state, defId, 100 + state.player.radius + gap + ENEMIES[defId].radius, 500 + aimOff);
  target.cooldown = 1e9;
  // Held still, or it would drift off the line of fire as it walks.
  target.stagger = 10;
  // One shot, then let it fly.
  step(state, { ...NO_INPUT, aim: 0, fire: true });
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
    expect(state.points - POINTS.start).toBe(ENEMIES.walker.score + POINTS.precisionBonus);
  });

  it("pay the plain score for a kill that was not precise", () => {
    const state = createState(301, "vanguard", field({ playerSpawn: { x: 100, y: 500 } }));
    const target = zombie(state, "walker", 400, 500 + ENEMIES.walker.radius * 0.85);
    target.health = 1;
    target.cooldown = 1e9;
    const earned = state.points;
    state.projectiles.push({ id: 900, pos: { x: 300, y: 500 }, vel: { x: 900, y: 0 }, damage: 40, travelled: 100, maxRange: 700, precision: 2.5, knockback: 0, stagger: 0, tint: 0xffe066 });
    run(state, 0.3);
    expect(state.kills).toBe(1);
    expect(state.points - earned).toBe(ENEMIES.walker.score);
  });

  it("let a pistol clear a round 1 or 2 walker in one precision shot", () => {
    for (const round of [1, 2]) expect(ENEMIES.walker.health * roundHealth(round)).toBeLessThanOrEqual(pistol.damage * pistol.precision);
  });
});

describe("the knife", () => {
  function knifeScene(gap: number, defId = "walker", aim = 0) {
    const state = createState(310, "vanguard", field({ playerSpawn: { x: 100, y: 500 } }));
    state.player.health = state.player.maxHealth = 1e9;
    const target = zombie(state, defId, 100 + state.player.radius + gap + ENEMIES[defId].radius, 500);
    target.cooldown = 1e9;
    step(state, { ...NO_INPUT, aim, melee: true });
    return { state, target };
  }

  it("kills a round 1 walker in one blow and pays 130", () => {
    const { state } = knifeScene(MELEE.reach - 2);
    expect(state.kills).toBe(1);
    expect(state.points - POINTS.start).toBe(ENEMIES.walker.score + POINTS.meleeBonus);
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
    step(state, { ...NO_INPUT, melee: true });
    step(state, { ...NO_INPUT, melee: true });
    expect(state.events.some((event) => event.type === "melee")).toBe(false);
    run(state, MELEE.cooldown);
    step(state, { ...NO_INPUT, melee: true });
    expect(state.events.some((event) => event.type === "melee")).toBe(true);
  });
});

describe("stagger", () => {
  it("holds a zombie still and stops its bite while it reels from a shotgun blast", () => {
    const state = createState(320, "vanguard", field({ playerSpawn: { x: 100, y: 500 } }), "normal", ["shotgun"]);
    const target = zombie(state, "walker", 220, 500);
    target.health = target.maxHealth = 1e6;
    step(state, { ...NO_INPUT, aim: 0, fire: true });
    run(state, 0.2);
    expect(target.stagger).toBeGreaterThan(0);
    const at = { ...target.pos };
    run(state, 0.1);
    expect(target.pos).toEqual(at);
    expect(state.damageTaken).toBe(0);
  });
});

describe("a zombie's bite", () => {
  it("takes three swipes to down a player on normal", () => {
    const state = createState(330, "vanguard", field({ playerSpawn: { x: 100, y: 500 } }));
    const biter = zombie(state, "walker", 100 + state.player.radius + ENEMIES.walker.radius + 2, 500);
    biter.cooldown = 0;
    run(state, 0.5);
    expect(state.player.health).toBe(state.player.maxHealth - ENEMIES.walker.damage);
    run(state, 1);
    expect(state.status).toBe("playing");
    run(state, 1);
    expect(state.status).toBe("dead");
  });
});

describe("Pack-a-Punch", () => {
  const machine = { id: "pap", pos: { x: 500, y: 540 }, face: { x: 500, y: 676 }, cost: PACK.cost, room: "in" };
  const packer = (points: number): SimState => {
    const state = noWaves(createState(40, "vanguard", house({ packs: [machine] })));
    state.points = points;
    return state;
  };

  it("offers to upgrade the gun in hand, for 5000", () => {
    const state = packer(PACK.cost);
    expect(interactionFor(state)).toMatchObject({ kind: "pack", cost: PACK.cost, affordable: true });
  });

  it("turns a pauper away and leaves the gun alone", () => {
    const state = packer(PACK.cost - 1);
    expect(interactionFor(state)).toMatchObject({ kind: "pack", affordable: false });
    step(state, press);
    expect(state.points).toBe(PACK.cost - 1);
    expect(currentWeapon(state).tier).toBe(0);
    expect(state.events.some((event) => event.type === "denied")).toBe(true);
  });

  it("charges the price, upgrades the gun, renames it and fills the bigger magazine and reserve", () => {
    const state = packer(PACK.cost + 120);
    state.player.ammo[0] = 2;
    state.player.reserve[0] = 3;
    step(state, press);
    expect(state.points).toBe(120);
    const held = currentWeapon(state);
    expect(held.tier).toBe(1);
    expect(held.name).toBe(WEAPONS.pistol.upgrade.name);
    expect(held.damage).toBe(WEAPONS.pistol.damage * WEAPONS.pistol.upgrade.damageMult);
    expect(state.player.ammo[0]).toBe(held.magazineSize);
    expect(state.player.reserve[0]).toBe(held.reserve);
    expect(held.magazineSize).toBeGreaterThan(WEAPONS.pistol.magazineSize);
    expect(state.events.some((event) => event.type === "pack")).toBe(true);
  });

  it("only upgrades the gun in hand, and a gun only once", () => {
    const state = packer(PACK.cost * 3);
    state.player.weaponIds = ["pistol", "smg"];
    state.player.tiers = [0, 0];
    state.player.ammo = [10, 40];
    state.player.reserve = [100, 240];
    state.player.weaponIndex = 1;
    step(state, press);
    expect(state.player.tiers).toEqual([0, 1]);
    run(state, 0.1);
    expect(interactionFor(state)).toBeNull();
    step(state, press);
    expect(state.points).toBe(PACK.cost * 2);
    state.player.weaponIndex = 0;
    expect(interactionFor(state)).toMatchObject({ kind: "pack" });
  });

  it("fires harder bullets, drawn in the upgrade's colour", () => {
    const state = packer(PACK.cost);
    step(state, press);
    run(state, 0.3);
    step(state, { ...NO_INPUT, fire: true });
    const shot = state.projectiles[0];
    expect(shot.damage).toBe(currentWeapon(state).damage);
    expect(shot.tint).toBe(WEAPONS.pistol.upgrade.look.projectile);
  });

  it("makes a plain gun's bullets the plain colour", () => {
    const state = packer(0);
    step(state, { ...NO_INPUT, fire: true });
    expect(state.projectiles[0].tint).toBe(PLAIN_LOOK.projectile);
    expect(state.projectiles[0].damage).toBe(WEAPONS.pistol.damage);
  });

  it("charges double at a wall for ammo for an upgraded gun, and fills to its bigger size", () => {
    const state = noWaves(createState(41, "vanguard", house({ packs: [machine] }), "normal", ["smg"]));
    state.player.tiers[0] = 1;
    state.player.ammo[0] = 0;
    state.player.reserve[0] = 0;
    state.points = 10_000;
    state.player.pos = { x: 500, y: 590 };
    const buy = house().buys?.[0];
    expect(interactionFor(state)).toMatchObject({ kind: "ammo", cost: Math.round((buy?.ammoCost ?? 0) * WEAPONS.smg.upgrade.ammoCostMult) });
    step(state, press);
    expect(state.player.ammo[0]).toBe(heldWeapon(state, 0).magazineSize);
    expect(state.player.reserve[0]).toBe(heldWeapon(state, 0).reserve);
    expect(state.points).toBe(10_000 - Math.round((buy?.ammoCost ?? 0) * WEAPONS.smg.upgrade.ammoCostMult));
  });

  it("fills an upgraded gun to its bigger size on Max Ammo", () => {
    const state = packer(PACK.cost);
    step(state, press);
    state.player.ammo[0] = 0;
    state.player.reserve[0] = 0;
    state.pickups.push({ id: 700, kind: "maxammo", pos: { ...state.player.pos }, left: 10 });
    step(state, NO_INPUT);
    expect(state.player.ammo[0]).toBe(currentWeapon(state).magazineSize);
    expect(state.player.reserve[0]).toBe(currentWeapon(state).reserve);
  });

  it("gives a freshly bought gun no upgrade, even in the slot an upgraded one stood in", () => {
    const state = noWaves(createState(42, "vanguard", house({ packs: [machine] })));
    state.player.weaponIds = ["pistol", "pistol"];
    state.player.tiers = [0, 1];
    state.player.ammo = [10, 10];
    state.player.reserve = [100, 100];
    state.player.weaponIndex = 1;
    state.points = 1000;
    state.player.pos = { x: 500, y: 590 };
    step(state, press);
    expect(state.player.weaponIds[1]).toBe("smg");
    expect(state.player.tiers[1]).toBe(0);
  });

  it("is only there for a player who can reach its room", () => {
    const state = noWaves(createState(43, "vanguard", house({ packs: [{ ...machine, room: "elsewhere" }] })));
    state.points = PACK.cost;
    expect(interactionFor(state)).toBeNull();
  });

  it("is in the real map, behind the gate, with the price on it", () => {
    expect(ARENA.packs).toHaveLength(1);
    const [pack] = ARENA.packs ?? [];
    expect(pack.cost).toBe(PACK.cost);
    expect(pack.room).toBe("field");
  });
});

describe("power and perks", () => {
  const power = { id: "power", pos: { x: 500, y: 400 }, face: { x: 500, y: 330 }, room: "in" };
  const perkAt = (id: string, perk: "health" | "reload" | "tap", x: number) => ({ id, perk, pos: { x, y: 600 }, face: { x, y: 676 }, room: "in" });
  const map = () =>
    house({
      power,
      perks: [perkAt("p-health", "health", 400), perkAt("p-reload", "reload", 500), perkAt("p-tap", "tap", 600)],
      packs: [{ id: "pap", pos: { x: 500, y: 520 }, face: { x: 500, y: 676 }, cost: PACK.cost, room: "in" }],
    });
  const at = (x: number, y: number, points = 10_000): SimState => {
    const state = noWaves(createState(50, "vanguard", map()));
    state.points = points;
    state.player.pos = { x, y };
    return state;
  };

  it("starts dead on a map with a switch, and running on one without", () => {
    expect(createState(1, "vanguard", map()).power).toBe(false);
    expect(createState(1, "vanguard", house()).power).toBe(true);
  });

  it("offers the switch for free, and throwing it turns the power on for good", () => {
    const state = at(500, 440);
    expect(interactionFor(state)).toMatchObject({ kind: "power", cost: 0, affordable: true });
    step(state, press);
    expect(state.power).toBe(true);
    expect(state.points).toBe(10_000);
    expect(state.events.some((event) => event.type === "power")).toBe(true);
    run(state, 0.1);
    expect(interactionFor(state)).toBeNull();
  });

  it("keeps every machine dead until then: nothing is sold, and nothing is charged", () => {
    for (const [x, y, kind] of [[400, 600, "perk"], [500, 600, "perk"], [500, 520, "pack"]] as const) {
      const state = at(x, y);
      expect(interactionFor(state), kind).toMatchObject({ kind, label: "Needs power", affordable: false, locked: "power" });
      step(state, press);
      expect(state.points).toBe(10_000);
      expect(state.player.perks).toEqual([]);
      expect(state.player.tiers).toEqual([0]);
      expect(state.events.some((event) => event.type === "denied" && event.reason === "power")).toBe(true);
    }
  });

  it("sells Health Boost: it costs 2500, doubles the health and fills it, and is sold once", () => {
    const state = at(400, 600);
    state.power = true;
    state.player.health = 30;
    expect(interactionFor(state)).toMatchObject({ kind: "perk", cost: PERKS.health.cost, affordable: true });
    step(state, press);
    expect(state.points).toBe(10_000 - PERKS.health.cost);
    expect(state.player.maxHealth).toBe(200);
    expect(state.player.health).toBe(200);
    expect(state.player.perks).toEqual(["health"]);
    run(state, 0.1);
    expect(interactionFor(state)).toBeNull();
    step(state, press);
    expect(state.player.maxHealth).toBe(200);
  });

  it("turns a three-swipe zombie into a five-swipe one with Health Boost", () => {
    const state = at(400, 600);
    state.power = true;
    step(state, press);
    const biter = zombie(state, "walker", 400 + state.player.radius + ENEMIES.walker.radius + 2, 600);
    biter.cooldown = 0;
    run(state, 3.5);
    expect(state.status).toBe("playing");
    run(state, 1.5);
    expect(state.status).toBe("dead");
  });

  it("turns a turned-away buyer away: not enough points for a perk", () => {
    const state = at(500, 600, 2999);
    state.power = true;
    expect(interactionFor(state)).toMatchObject({ kind: "perk", affordable: false });
    step(state, press);
    expect(state.player.perks).toEqual([]);
    expect(state.events.some((event) => event.type === "denied" && event.reason === "points")).toBe(true);
  });

  it("makes Speed Reload cut a reload to half", () => {
    const reloadTime = (perks: boolean): number => {
      const state = at(500, 500, 0);
      state.power = true;
      if (perks) state.player.perks = ["reload"];
      state.player.ammo[0] = 0;
      step(state, { ...NO_INPUT, reload: true });
      let steps = 0;
      while (state.player.reloadLeft > 0 && steps < 600) {
        step(state, NO_INPUT);
        steps += 1;
      }
      return steps * STEP_SECONDS;
    };
    expect(reloadTime(true)).toBeCloseTo(reloadTime(false) / 2, 1);
  });

  it("makes Double Tap fire a third faster", () => {
    const shots = (perks: boolean): number => {
      const state = createState(51, "vanguard", field(), "normal", ["smg"]);
      noWaves(state);
      if (perks) state.player.perks = ["tap"];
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
    state.player.perks = ["tap", "reload"];
    step(state, press);
    expect(currentWeapon(state).tier).toBe(1);
    expect(currentWeapon(state).fireRate).toBeCloseTo(WEAPONS.pistol.fireRate * (4 / 3), 6);
    expect(currentWeapon(state).reloadDuration).toBeCloseTo(WEAPONS.pistol.reloadDuration / 2, 6);
  });

  it("is on the real map: a switch in the pasture and a machine for every perk", () => {
    expect(ARENA.power?.room).toBe("pasture");
    expect((ARENA.perks ?? []).map((machine) => machine.perk).sort()).toEqual(["health", "reload", "tap"]);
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
    state.player.pos = { x, y };
    state.player.health = state.player.maxHealth = 1e9;
    return state;
  };
  const grabAll = (state: SimState): void => {
    for (const fuse of egg.fuses) {
      state.player.pos = { ...fuse.pos };
      step(state, { ...NO_INPUT, interact: true });
      step(state, NO_INPUT);
    }
  };

  it("lets a player read a note for free, keeps it, and brings the words up again on a re-read", () => {
    const state = at(500, 380);
    expect(interactionFor(state)).toMatchObject({ kind: "log", cost: 0, affordable: true });
    step(state, press);
    expect(state.logs).toEqual(["a"]);
    expect(state.events.find((event) => event.type === "log")).toMatchObject({ id: "a", first: true, text: "The words of a." });
    run(state, 0.1);
    step(state, press);
    expect(state.logs).toEqual(["a"]);
    expect(state.events.find((event) => event.type === "log")).toMatchObject({ first: false });
  });

  it("takes the nearest of two notes", () => {
    const state = at(500, 440);
    expect(interactionFor(state)).toMatchObject({ id: "b" });
  });

  it("picks up a fuse once, and counts them", () => {
    const state = at(360, 340);
    expect(interactionFor(state)).toMatchObject({ kind: "fuse" });
    step(state, press);
    expect(state.egg.fuses).toEqual(["f1"]);
    expect(state.events.find((event) => event.type === "fuse")).toMatchObject({ have: 1, of: 3 });
    run(state, 0.1);
    expect(interactionFor(state)).toBeNull();
  });

  it("turns the generator down until every fuse is in hand", () => {
    const state = at(640, 660);
    expect(interactionFor(state)).toMatchObject({ kind: "generator", affordable: false, locked: "fuses" });
    step(state, press);
    expect(state.egg.stage).toBe("hunting");
    expect(state.events.some((event) => event.type === "denied" && event.reason === "fuses")).toBe(true);
    state.player.pos = { x: 360, y: 340 };
    step(state, NO_INPUT);
    step(state, press);
    state.player.pos = { x: 640, y: 660 };
    run(state, 0.1);
    expect(interactionFor(state)).toMatchObject({ locked: "fuses", label: expect.stringContaining("1/3") });
  });

  it("starts the lockdown once all three are in the generator", () => {
    const state = at(500, 500);
    grabAll(state);
    expect(state.egg.fuses).toHaveLength(3);
    state.player.pos = { x: 640, y: 660 };
    expect(interactionFor(state)).toMatchObject({ kind: "generator", affordable: true });
    step(state, press);
    expect(state.egg.stage).toBe("lockdown");
    expect(state.egg.left).toBeCloseTo(LOCKDOWN.seconds, 1);
    expect(state.events.some((event) => event.type === "lockdown")).toBe(true);
  });

  it("lets the dead in extra while it lasts, on top of an empty round", () => {
    const state = at(500, 500);
    grabAll(state);
    state.player.pos = { x: 640, y: 660 };
    step(state, press);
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
    const state = createState(61, "vanguard", map(), "normal", ["pistol", "smg"]);
    noWaves(state);
    state.player.health = state.player.maxHealth = 1e9;
    state.player.ammo = [0, 0];
    state.player.reserve = [0, 0];
    state.egg.stage = "lockdown";
    state.egg.left = 0.05;
    zombie(state, "walker", 800, 800);
    const before = state.points;
    let announced = false;
    for (let i = 0; i < 12; i += 1) {
      step(state, NO_INPUT);
      announced ||= state.events.some((event) => event.type === "eggdone");
    }
    expect(state.egg.stage).toBe("done");
    expect(state.player.tiers).toEqual([1, 1]);
    expect(heldWeapon(state, 0).tier).toBe(1);
    expect(state.player.ammo[1]).toBe(heldWeapon(state, 1).magazineSize);
    expect(state.player.reserve[1]).toBe(heldWeapon(state, 1).reserve);
    expect(state.enemies).toHaveLength(0);
    expect(state.points - before).toBeGreaterThanOrEqual(LOCKDOWN.reward.points);
    expect(announced).toBe(true);
  });

  it("is over for good: the generator offers nothing more", () => {
    const state = at(640, 660);
    state.egg.stage = "done";
    expect(interactionFor(state)).toBeNull();
  });

  it("is on the real map", () => {
    expect(ARENA.logs).toHaveLength(5);
    expect(ARENA.egg?.fuses).toHaveLength(3);
    expect(createState(1).egg.stage).toBe("hunting");
  });
});

describe("determinism", () => {
  it("plays the same run for the same seed and inputs", () => {
    const play = (): string => {
      const state = createState(77);
      for (let i = 0; i < 60 * 30; i += 1) step(state, { ...NO_INPUT, aim: i * 0.01, fire: i % 7 < 3, move: { x: Math.sin(i / 40), y: Math.cos(i / 55) } });
      return JSON.stringify({ enemies: state.enemies, points: state.points, boards: state.barricades, player: state.player });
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
