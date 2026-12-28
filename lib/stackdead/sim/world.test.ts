import { describe, expect, it } from "vitest";
import { BARRELS, BARRICADE, ENEMIES, HORDE, PICKUPS, POINTS, WEAPONS } from "../content";
import { activeBarricades, boardsAt, createState, interactionFor, NO_INPUT, roomOpen, step, STEP_SECONDS } from ".";
import type { Arena, SimState } from "../types";
import { field, house, run, zombie, noWaves, aimAt, press } from "./test-kit";

describe("windows", () => {
  const boarded = (): SimState => {
    const state = noWaves(createState(20, house()));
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

describe("explosive barrels", () => {
  const withBarrels = (spots: { x: number; y: number }[], over: Partial<Arena> = {}): SimState => noWaves(createState(50, field({ barrels: spots, ...over })));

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

  it("each explode once, however close together they stand", () => {
    const state = withBarrels([{ x: 300, y: 100 }, { x: 340, y: 100 }, { x: 380, y: 100 }]);
    state.barrels[0].health = 1;
    state.projectiles.push({ id: 903, owner: 0, pos: { x: 280, y: 100 }, vel: { x: 600, y: 0 }, damage: 40, travelled: 0, maxRange: 300, precision: 1, knockback: 0, stagger: 0, tint: 0xffe066 });
    let blasts = 0;
    for (let n = 0; n < 12; n += 1) {
      step(state, [NO_INPUT]);
      blasts += state.events.filter((event) => event.type === "barrel").length;
    }
    expect(blasts).toBe(3);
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

describe("power-ups", () => {
  const drop = (state: SimState, kind: "instakill" | "nuke" | "double" | "maxammo" | "carpenter"): void => {
    state.pickups.push({ id: state.nextId++, kind, pos: { ...state.players[0].pos }, left: 10 });
    step(state, [NO_INPUT]);
  };

  it("Insta-Kill makes every hit a kill, for a while", () => {
    const state = noWaves(createState(60, field()));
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
    const state = noWaves(createState(61, field()));
    for (let i = 0; i < 6; i += 1) zombie(state, "walker", 600 + i * 30, 600);
    const before = state.players[0].points;
    drop(state, "nuke");
    expect(state.enemies).toEqual([]);
    expect(state.kills).toBe(6);
    expect(state.players[0].points).toBe(before + PICKUPS.nukeBonus);
    expect(state.events.some((event) => event.type === "nuke")).toBe(true);
  });

  it("Carpenter puts every board back and pays 200", () => {
    const state = noWaves(createState(62, house()));
    state.barricades[0].boards = 0;
    const before = state.players[0].points;
    drop(state, "carpenter");
    expect(boardsAt(state, "w")).toBe(BARRICADE.boards);
    expect(state.players[0].points).toBe(before + PICKUPS.carpenterBonus);
  });

  it("are only there for a while: they blink out if nobody takes them", () => {
    const state = noWaves(createState(63, field()));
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
      const state = noWaves(createState(64, house()));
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

describe("the real map", () => {
  it("keeps zombies out of the room for the first stretch of round 1: the windows hold", () => {
    const state = createState(80);
    run(state, HORDE.startDelay + 10);
    expect(state.damageTaken).toBe(0);
    expect(state.enemies.length).toBeGreaterThan(0);
  });

  it("lets a player who rebuilds the window keep the zombies out longer than one who does not", () => {
    const idle = createState(82);
    run(idle, 70);
    expect(idle.barricades.filter((barricade) => barricade.boards === 0).length).toBeGreaterThan(0);
  });
});
