import { describe, expect, it } from "vitest";
import { ARENA, BARRELS, BOSS, BOX, ENEMIES, GRENADES, LOCKDOWN, POINTS, REVIVE } from "./content";
import { createState, interactionFor, isDown, livePlayers, MAX_PLAYERS, nearestPlayer, NO_INPUT, step, STEP_SECONDS } from "./sim";
import { roundHealth } from "./waves";
import type { Arena, EnemyState, PlayerInput, SimState } from "./types";

const press: PlayerInput = { ...NO_INPUT, interact: true };

/** A bare field, wide enough for two players to stand far apart, with the zombie spawn out of the way. */
function field(over: Partial<Arena> = {}): Arena {
  return { width: 1400, height: 1000, walls: [], rooms: [], props: [], spawns: [{ x: 1350, y: 950 }], playerSpawn: { x: 100, y: 100 }, ...over };
}

function party(count: number, arena: Arena = field()): SimState {
  const state = createState(3, "vanguard", arena, ["pistol"], count);
  state.wave.breakLeft = 1e9;
  return state;
}

function zombie(state: SimState, defId: string, x: number, y: number, health?: number): EnemyState {
  const def = ENEMIES[defId];
  const enemy: EnemyState = { id: state.nextId++, defId, pos: { x, y }, facing: 0, health: health ?? def.health, maxHealth: health ?? def.health, cooldown: 0, hurt: 0, stagger: 0, strike: 0 };
  state.enemies.push(enemy);
  return enemy;
}

function run(state: SimState, seconds: number, inputs: PlayerInput[] = []): void {
  for (let i = 0; i < Math.round(seconds / STEP_SECONDS); i += 1) step(state, inputs);
}

describe("a party", () => {
  it("starts side by side, each with the same guns and their own wallet", () => {
    const state = party(4);
    expect(state.players.map((player) => player.id)).toEqual([0, 1, 2, 3]);
    expect(new Set(state.players.map((player) => `${player.pos.x},${player.pos.y}`)).size).toBe(4);
    for (const player of state.players) {
      expect(player.weaponIds).toEqual(["pistol"]);
      expect(player.points).toBe(POINTS.start);
      expect(player.grenades).toBe(GRENADES.start);
    }
    // Nobody shares a gun's magazine.
    expect(state.players[0].ammo).not.toBe(state.players[1].ammo);
  });

  it("holds one to four players", () => {
    expect(() => party(0)).toThrow();
    expect(() => party(MAX_PLAYERS + 1)).toThrow();
    expect(() => party(1.5)).toThrow();
  });

  it("stands still without an input, and each input moves the player it is for", () => {
    const state = party(2);
    const before = state.players.map((player) => ({ ...player.pos }));
    step(state, []);
    expect(state.players.map((player) => player.pos)).toEqual(before);
    run(state, 0.5, [NO_INPUT, { ...NO_INPUT, move: { x: 1, y: 0 } }]);
    expect(state.players[0].pos).toEqual(before[0]);
    expect(state.players[1].pos.x).toBeGreaterThan(before[1].x + 20);
  });

  it("sends in a round for every player: twice the zombies for two", () => {
    const solo = createState(3, "vanguard", field(), ["pistol"], 1);
    const duo = createState(3, "vanguard", field(), ["pistol"], 2);
    for (const state of [solo, duo]) state.wave.breakLeft = STEP_SECONDS / 2;
    step(solo, []);
    step(duo, []);
    expect(duo.wave.queue.length).toBe(solo.wave.queue.length * 2);
  });
});

describe("zombies in a party", () => {
  it("go for the nearer player, and bite them", () => {
    const state = party(2);
    state.players[0].pos = { x: 100, y: 500 };
    state.players[1].pos = { x: 1000, y: 500 };
    zombie(state, "walker", 800, 500);
    run(state, 4);
    expect(state.players[1].health).toBeLessThan(state.players[1].maxHealth);
    expect(state.players[0].health).toBe(state.players[0].maxHealth);
  });

  it("leave a player who is down alone and go for the one standing", () => {
    const state = party(2);
    state.players[0].pos = { x: 100, y: 500 };
    state.players[1].pos = { x: 700, y: 500 };
    state.players[1].health = 0;
    const walker = zombie(state, "walker", 600, 500);
    expect(nearestPlayer(state, walker.pos)?.id).toBe(0);
    run(state, 2);
    expect(walker.pos.x).toBeLessThan(600);
    expect(livePlayers(state).map((player) => player.id)).toEqual([0]);
    expect(isDown(state.players[1])).toBe(true);
  });

  it("walk the shorter way to whichever player is closer by path, not only by line", () => {
    // A long wall between the walker and player 0 makes player 1, beyond it in a straight line, the nearer to reach.
    const state = party(2, field({ walls: [{ x: 400, y: 0, w: 24, h: 900 }] }));
    state.players[0].pos = { x: 100, y: 500 };
    state.players[1].pos = { x: 800, y: 500 };
    const walker = zombie(state, "walker", 700, 500);
    run(state, 1);
    expect(walker.pos.x).toBeGreaterThan(700 - 80);
  });
});

describe("going down", () => {
  it("does not end the run while someone is still standing", () => {
    const state = party(2);
    state.players[0].pos = { x: 100, y: 500 };
    state.players[1].pos = { x: 1000, y: 500 };
    state.players[1].health = 1;
    zombie(state, "walker", 1030, 500);
    run(state, 3);
    expect(state.players[1].health).toBe(0);
    expect(state.status).toBe("playing");
    expect(state.events.some((event) => event.type === "dead")).toBe(false);
  });

  it("ends the run when the last player goes down, and says who went down on the way", () => {
    const state = party(2);
    state.players[0].pos = { x: 100, y: 500 };
    state.players[1].pos = { x: 1000, y: 500 };
    for (const player of state.players) player.health = 1;
    zombie(state, "walker", 130, 500);
    zombie(state, "walker", 1030, 500);
    const seen: string[] = [];
    for (let i = 0; i < 600 && state.status === "playing"; i += 1) {
      step(state, []);
      for (const event of state.events) if (event.type === "down") seen.push(`down${event.player}`);
      if (state.status !== "playing") seen.push(state.events.some((event) => event.type === "dead") ? "dead" : "no-dead-event");
    }
    expect(state.status).toBe("dead");
    expect(seen.sort()).toEqual(["dead", "down0", "down1"]);
    expect(state.endedAt).not.toBeNull();
  });

  it("does nothing for a player who is down, and does not heal them", () => {
    const state = party(2);
    state.players[1].health = 0;
    const where = { ...state.players[1].pos };
    run(state, 5, [NO_INPUT, { ...NO_INPUT, move: { x: 1, y: 0 }, fire: true }]);
    expect(state.players[1].pos).toEqual(where);
    expect(state.players[1].health).toBe(0);
    expect(state.shotsFired).toBe(0);
  });
});

describe("who is paid", () => {
  it("pays the player who made the kill, and nobody else", () => {
    const state = party(2);
    state.players[0].pos = { x: 100, y: 800 };
    state.players[1].pos = { x: 100, y: 200 };
    zombie(state, "walker", 300, 200, 1);
    const kills: Array<number | null> = [];
    for (let i = 0; i < 60; i += 1) {
      step(state, [NO_INPUT, { ...NO_INPUT, aim: 0, fire: true }]);
      for (const event of state.events) if (event.type === "kill") kills.push(event.by);
    }
    expect(kills).toEqual([1]);
    expect(state.players[1].kills).toBe(1);
    expect(state.players[1].points).toBeGreaterThan(POINTS.start);
    expect(state.players[0].points).toBe(POINTS.start);
    expect(state.players[0].kills).toBe(0);
    expect(state.kills).toBe(1);
    expect(state.score).toBe(state.players[1].score);
  });

  it("credits a grenade to the one who threw it", () => {
    const state = party(2);
    state.players[0].pos = { x: 100, y: 800 };
    state.players[1].pos = { x: 100, y: 200 };
    zombie(state, "walker", 330, 200, 1);
    step(state, [NO_INPUT, { ...NO_INPUT, aim: 0, grenade: true }]);
    run(state, GRENADES.fuse + 1, [NO_INPUT, { ...NO_INPUT, aim: 0 }]);
    expect(state.players[1].kills + state.players[0].kills).toBe(state.kills);
    expect(state.players[1].kills).toBe(state.kills);
  });

  it("spends only the buyer's points", () => {
    const arena = field({
      rooms: [{ id: "in", rect: { x: 0, y: 0, w: 1400, h: 1000 } }],
      startRoom: "in",
      buys: [{ id: "b-smg", weaponId: "smg", pos: { x: 500, y: 500 }, face: { x: 500, y: 560 }, cost: 1000, ammoCost: 500, room: "in" }],
    });
    const state = party(2, arena);
    state.players[0].points = 1500;
    state.players[1].points = 1500;
    state.players[0].pos = { x: 500, y: 480 };
    state.players[1].pos = { x: 520, y: 480 };
    step(state, [NO_INPUT, press]);
    expect(state.players[1].weaponIds).toContain("smg");
    expect(state.players[1].points).toBe(500);
    expect(state.players[0].weaponIds).not.toContain("smg");
    expect(state.players[0].points).toBe(1500);
  });

  it("asks each player their own price: a player who owns the gun is offered ammo, one who does not is offered the gun", () => {
    const arena = field({
      rooms: [{ id: "in", rect: { x: 0, y: 0, w: 1400, h: 1000 } }],
      startRoom: "in",
      buys: [{ id: "b-smg", weaponId: "smg", pos: { x: 500, y: 500 }, face: { x: 500, y: 560 }, cost: 1000, ammoCost: 500, room: "in" }],
    });
    const state = party(2, arena);
    state.players[0].pos = { x: 500, y: 480 };
    state.players[1].pos = { x: 520, y: 480 };
    state.players[1].weaponIds.push("smg");
    state.players[1].tiers.push(0);
    state.players[1].ammo.push(0);
    state.players[1].reserve.push(0);
    expect(interactionFor(state, state.players[0])?.kind).toBe("gun");
    expect(interactionFor(state, state.players[1])?.kind).toBe("ammo");
  });

  it("pays everyone a reward meant for the party", () => {
    const state = party(3);
    state.pickups.push({ id: 900, kind: "nuke", pos: { ...state.players[2].pos }, left: 10 });
    const before = state.players.map((player) => player.points);
    step(state, []);
    state.players.forEach((player, index) => expect(player.points).toBe(before[index] + 400));
  });
});

describe("pick-ups in a party", () => {
  it("Max Ammo, picked up by one player, fills everyone's guns", () => {
    const state = party(3);
    for (const player of state.players) {
      player.ammo[0] = 0;
      player.reserve[0] = 0;
    }
    state.pickups.push({ id: 900, kind: "maxammo", pos: { ...state.players[1].pos }, left: 10 });
    step(state, []);
    for (const player of state.players) expect(player.ammo[0]).toBeGreaterThan(0);
  });

  it("goes to the player who is standing there, not one who is down on top of it", () => {
    const state = party(2);
    state.players[0].health = 0;
    state.players[1].pos = { x: 900, y: 900 };
    state.pickups.push({ id: 900, kind: "instakill", pos: { ...state.players[0].pos }, left: 10 });
    step(state, []);
    expect(state.pickups).toHaveLength(1);
  });
});

describe("the portal for a party", () => {
  it("takes everyone through together, and brings everyone back", () => {
    const arena: Arena = field({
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
    });
    const state = party(3, arena);
    state.egg.stage = "done";
    state.players[0].pos = { x: 300, y: 320 };
    state.players[1].pos = { x: 100, y: 900 };
    state.players[2].pos = { x: 1300, y: 100 };
    step(state, [press]);
    expect(state.secret).toBe(true);
    for (const player of state.players) {
      expect(player.pos.x).toBeGreaterThan(600);
      expect(player.pos.y).toBeGreaterThan(600);
    }
    expect(new Set(state.players.map((player) => Math.round(player.pos.x))).size).toBe(3);
    expect(state.events.filter((event) => event.type === "portal")).toHaveLength(3);
    state.players[0].pos = { x: 640, y: 700 };
    run(state, 0.1, [NO_INPUT]);
    step(state, [press]);
    expect(state.secret).toBe(false);
    for (const player of state.players) expect(player.pos.y).toBeLessThan(500);
  });

  it("keeps a box gun for the player who paid for the spin", () => {
    const arena: Arena = field({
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
    });
    const state = party(2, arena);
    state.secret = true;
    state.players[0].points = BOX.cost;
    state.players[0].pos = { x: 890, y: 700 };
    state.players[1].pos = { x: 910, y: 700 };
    step(state, [press]);
    expect(state.box?.owner).toBe(0);
    run(state, BOX.spinSeconds + 0.2);
    expect(interactionFor(state, state.players[1])).toMatchObject({ kind: "box", affordable: false });
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "box", affordable: true });
  });
});

describe("windows in a party", () => {
  it("keeps a rebuild going while either player works on it, and starts over when nobody does", () => {
    const arena = field({
      rooms: [{ id: "in", rect: { x: 300, y: 300, w: 400, h: 400 } }],
      startRoom: "in",
      barricades: [{ id: "w", rect: { x: 450, y: 300, w: 100, h: 24 }, normal: { x: 0, y: -1 }, room: "in", spawn: { x: 500, y: 150 } }],
    });
    const state = party(2, arena);
    state.barricades[0].boards = 0;
    state.players[0].pos = { x: 470, y: 340 };
    state.players[1].pos = { x: 530, y: 340 };
    // Each works for 0.15 s of the 0.35 s a board takes: neither would finish one alone in that time.
    run(state, 0.15, [press, NO_INPUT]);
    const progress = state.barricades[0].fix;
    expect(progress).toBeGreaterThan(0.1);
    run(state, 0.15, [NO_INPUT, press]);
    expect(state.barricades[0].fix).toBeGreaterThan(progress);
    expect(state.barricades[0].boards).toBe(0);
    step(state, [NO_INPUT, NO_INPUT]);
    expect(state.barricades[0].fix).toBe(0);
  });
});

/** Two players side by side with the second one down and the first standing beside them. */
function downedBeside(): SimState {
  const state = party(2);
  state.players[0].pos = { x: 500, y: 500 };
  state.players[1].pos = { x: 530, y: 500 };
  state.players[1].health = 0;
  state.players[1].bleedLeft = REVIVE.bleedSeconds;
  return state;
}

describe("reviving", () => {
  it("starts the bleeding clock the moment a player goes down", () => {
    const state = party(2);
    state.players[0].pos = { x: 100, y: 500 };
    state.players[1].pos = { x: 1000, y: 500 };
    state.players[1].health = 1;
    zombie(state, "walker", 1030, 500);
    run(state, 3);
    expect(isDown(state.players[1])).toBe(true);
    expect(state.players[1].bleedLeft).toBeGreaterThan(REVIVE.bleedSeconds - 3);
    expect(state.players[1].out).toBe(false);
  });

  it("bleeds out after the time is up, and the run goes on for the one standing", () => {
    const state = downedBeside();
    state.players[0].pos = { x: 100, y: 100 };
    run(state, REVIVE.bleedSeconds - 1);
    expect(state.players[1].out).toBe(false);
    const events: string[] = [];
    for (let i = 0; i < 120; i += 1) {
      step(state, []);
      for (const event of state.events) events.push(event.type);
    }
    expect(state.players[1].out).toBe(true);
    expect(events.filter((type) => type === "bleedout")).toHaveLength(1);
    expect(state.status).toBe("playing");
  });

  it("is done by a teammate holding the use control beside them, and gives back half their health", () => {
    const state = downedBeside();
    run(state, REVIVE.seconds - 0.3, [press]);
    expect(isDown(state.players[1])).toBe(true);
    const events: string[] = [];
    for (let i = 0; i < 60; i += 1) {
      step(state, [press]);
      for (const event of state.events) if (event.type === "revive") events.push(`${event.player}>${event.target}`);
    }
    expect(events).toEqual(["0>1"]);
    expect(state.players[1].health).toBe(state.players[1].maxHealth * REVIVE.health);
    expect(state.players[1].bleedLeft).toBe(0);
    expect(state.players[1].out).toBe(false);
  });

  it("stops the bleeding while someone is at it", () => {
    const state = downedBeside();
    run(state, 2, [press]);
    expect(state.players[1].bleedLeft).toBe(REVIVE.bleedSeconds);
    run(state, 1, [NO_INPUT]);
    expect(state.players[1].bleedLeft).toBeLessThan(REVIVE.bleedSeconds - 0.9);
  });

  it("starts over when the teammate lets go", () => {
    const state = downedBeside();
    run(state, REVIVE.seconds - 0.5, [press]);
    expect(state.players[1].revive).toBeGreaterThan(REVIVE.seconds - 0.7);
    step(state, [NO_INPUT]);
    expect(state.players[1].revive).toBe(0);
    run(state, 1, [press]);
    expect(isDown(state.players[1])).toBe(true);
  });

  it("needs the teammate to be close, and cannot be done to a player who bled out", () => {
    const state = downedBeside();
    state.players[0].pos = { x: 500 - REVIVE.reach - 40, y: 500 };
    run(state, REVIVE.seconds + 1, [press]);
    expect(isDown(state.players[1])).toBe(true);
    state.players[0].pos = { x: 500, y: 500 };
    state.players[1].out = true;
    expect(interactionFor(state, state.players[0])).toBeNull();
  });

  it("comes before a gun on the wall in the prompt, and a player who is down has no prompt at all", () => {
    const arena = field({
      rooms: [{ id: "in", rect: { x: 0, y: 0, w: 1400, h: 1000 } }],
      startRoom: "in",
      buys: [{ id: "b-smg", weaponId: "smg", pos: { x: 500, y: 500 }, face: { x: 500, y: 560 }, cost: 1000, ammoCost: 500, room: "in" }],
    });
    const state = party(2, arena);
    state.players[0].pos = { x: 500, y: 490 };
    state.players[1].pos = { x: 530, y: 490 };
    expect(interactionFor(state, state.players[0])?.kind).toBe("gun");
    state.players[1].health = 0;
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "revive", id: "1" });
    expect(interactionFor(state, state.players[1])).toBeNull();
  });
});

describe("a player who bled out", () => {
  it("comes back when the next round starts, beside the party, with the starting guns and no perks", () => {
    const state = party(2);
    const lost = state.players[1];
    lost.perks = ["tap"];
    lost.weaponIds = ["pistol", "smg"];
    lost.tiers = [1, 0];
    lost.ammo = [0, 0];
    lost.reserve = [0, 0];
    lost.grenades = 0;
    lost.health = 0;
    lost.out = true;
    lost.pos = { x: 1300, y: 900 };
    state.players[0].pos = { x: 300, y: 300 };
    const points = lost.points;
    state.wave.breakLeft = STEP_SECONDS / 2;
    step(state, []);
    expect(lost.out).toBe(false);
    expect(lost.health).toBe(lost.baseHealth);
    expect(lost.maxHealth).toBe(lost.baseHealth);
    expect(lost.perks).toEqual([]);
    expect(lost.weaponIds).toEqual(["pistol"]);
    expect(lost.tiers).toEqual([0]);
    expect(lost.ammo).toHaveLength(1);
    expect(lost.ammo[0]).toBeGreaterThan(0);
    expect(lost.grenades).toBe(GRENADES.start);
    expect(Math.hypot(lost.pos.x - 300, lost.pos.y - 300)).toBeLessThan(80);
    expect(lost.points).toBe(points);
    expect(state.events.some((event) => event.type === "respawn" && event.player === 1)).toBe(true);
  });

  it("stays out while the round is on", () => {
    const state = party(2);
    state.players[1].health = 0;
    state.players[1].out = true;
    state.wave.breakLeft = 0;
    state.wave.number = 3;
    state.wave.queue = ["walker"];
    state.wave.spawnIn = 1e9;
    run(state, 2);
    expect(state.players[1].out).toBe(true);
  });
});

describe("grenades and barrels in a party", () => {
  const frag = (state: SimState, owner: number, at: { x: number; y: number }) =>
    state.grenades.push({ id: state.nextId++, owner, pos: { ...at }, vel: { x: 0, y: 0 }, fuse: STEP_SECONDS / 2, spin: 0 });

  it("hurts the one who threw it and not their teammate", () => {
    const state = party(2);
    state.players[0].pos = { x: 500, y: 500 };
    state.players[1].pos = { x: 520, y: 500 };
    frag(state, 0, { x: 510, y: 500 });
    step(state, []);
    expect(state.players[0].health).toBeLessThan(state.players[0].maxHealth);
    expect(state.players[1].health).toBe(state.players[1].maxHealth);
  });

  it("still hurts every player beside a barrel that goes up", () => {
    const state = party(2);
    state.players[0].pos = { x: 100, y: 100 };
    state.players[1].pos = { x: 520, y: 500 };
    state.barrels.push({ id: state.nextId++, home: 0, pos: { x: 500, y: 500 }, health: 1 });
    state.projectiles.push({ id: state.nextId++, owner: 0, pos: { x: 460, y: 500 }, vel: { x: 600, y: 0 }, damage: BARRELS.health + 10, travelled: 0, maxRange: 200, precision: 1, knockback: 0, stagger: 0, tint: 0 });
    run(state, 0.2);
    expect(state.barrels).toHaveLength(0);
    expect(state.players[1].health).toBeLessThan(state.players[1].maxHealth);
    expect(state.players[0].health).toBe(state.players[0].maxHealth);
  });
});

describe("bosses in a party", () => {
  const foreman = ENEMIES.foreman;

  function boss(count: number): { state: SimState; boss: EnemyState } {
    const state = createState(11, "vanguard", ARENA, undefined, count);
    state.wave.breakLeft = 1e9;
    state.egg.stage = "boss";
    state.egg.spawnIn = 0;
    for (let i = 0; i < 60 * (BOSS.riseDelay + 1) && !state.enemies.some((enemy) => enemy.defId === "foreman"); i += 1) step(state, []);
    return { state, boss: state.enemies.find((enemy) => enemy.defId === "foreman")! };
  }

  it("has as much health again for every player", () => {
    for (const count of [1, 2, 3, 4]) {
      const risen = boss(count).boss;
      expect(risen.maxHealth).toBe(foreman.health * count);
      expect(risen.health).toBe(foreman.health * count);
    }
  });

  it("scales the guardians on the fuses the same way", () => {
    const state = createState(11, "vanguard", ARENA, undefined, 2);
    for (const place of ARENA.egg?.guardians ?? []) {
      const guard = state.enemies.find((enemy) => enemy.guard === place.id)!;
      expect(guard.maxHealth).toBe(ENEMIES[place.enemy].health * 2);
    }
  });

  it("does not scale an ordinary zombie's health with the party, only its number", () => {
    const state = party(4);
    state.wave.breakLeft = 0;
    state.wave.number = 4;
    state.wave.queue = ["walker"];
    state.wave.spawnIn = 0;
    step(state, []);
    expect(state.enemies[0].maxHealth).toBe(Math.round(ENEMIES.walker.health * roundHealth(4)));
  });

  it("calls up more walkers when it roars, a share for every player", () => {
    const adds = (count: number): number => {
      const { state, boss: risen } = boss(count);
      const before = state.enemies.length;
      risen.act!.mode = "roar";
      risen.act!.left = STEP_SECONDS / 2;
      risen.act!.phase = 0;
      step(state, []);
      return state.enemies.length - before;
    };
    expect(adds(1)).toBeGreaterThan(0);
    expect(adds(2)).toBe(adds(1) * 2);
  });

  it("lets extra zombies in faster during the lockdown for a bigger party", () => {
    const gap = (count: number): number => {
      const state = party(count);
      state.egg = { ...state.egg, stage: "lockdown", left: 60, spawnIn: 0 };
      step(state, []);
      return state.egg.spawnIn;
    };
    expect(gap(1)).toBeCloseTo(LOCKDOWN.every - STEP_SECONDS * 0, 1);
    expect(gap(2)).toBeCloseTo(LOCKDOWN.every / 2, 1);
  });
});
