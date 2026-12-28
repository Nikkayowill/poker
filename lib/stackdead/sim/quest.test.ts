import { describe, expect, it } from "vitest";
import { BOSS, ENEMIES, HORDE, LOCKDOWN, WEAPONS } from "../content";
import { ARENA } from "../farm";
import { collectedLogs, createState, heldWeapon, interactionFor, NO_INPUT, step, STEP_SECONDS } from ".";
import type { Arena, EnemyState, SimState } from "../types";
import { distance } from "../geometry";
import { cellOf, navGridFor } from "../pathfinding";
import { TOWN_ARENA } from "../town";
import { field, house, run, zombie, noWaves, press } from "./test-kit";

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
    const state = noWaves(createState(60, map()));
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
    expect(state.events.find((event) => event.type === "log")).toMatchObject({ first: true, text: "The words of a." });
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
    const state = createState(61, map(), ["pistol", "smg"]);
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
    const state = noWaves(createState(90, arena(), undefined, players));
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
      const state = noWaves(createState(91, arena({ walls: [{ x: 300, y: 500, w: 24, h: 200 }] })));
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
    const state = noWaves(createState(92, bare));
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
      const state = noWaves(createState(94, arena({ doors: [gate], egg: { ...egg, boss: { ...egg.boss, room: "lair" } } })));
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
  });
});
