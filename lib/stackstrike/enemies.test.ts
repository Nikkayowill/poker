import { describe, expect, it } from "vitest";
import { ENEMIES, FINALE, HASTE, PICKUPS, PUDDLES, WEAPONS } from "./content";
import { encodeSnapshot, snapshotDecoder } from "./net/snapshot";
import { distance } from "./geometry";
import { createState, NO_INPUT, step, STEP_SECONDS } from "./sim";
import type { Arena, EnemyState, SimEvent, SimState } from "./types";
import { roundDamage } from "./waves";
import { DAMAGE_RAMP, OPERATORS } from "./content";

/** A bare field, so a scenario is about the zombie and not the map. */
function field(): Arena {
  return { width: 1400, height: 1000, walls: [], rooms: [], props: [], spawns: [{ x: 1300, y: 900 }], playerSpawn: { x: 100, y: 500 } };
}

function scene(): SimState {
  const state = createState(300, "vanguard", field());
  state.wave.breakLeft = 1e9;
  return state;
}

function put(state: SimState, defId: string, x: number, y: number, over: Partial<EnemyState> = {}): EnemyState {
  const def = ENEMIES[defId];
  const enemy: EnemyState = { id: state.nextId++, defId, pos: { x, y }, facing: Math.PI, health: def.health, maxHealth: def.health, cooldown: 1e9, hurt: 0, stagger: 0, strike: 0, ...over };
  state.enemies.push(enemy);
  return enemy;
}

function run(state: SimState, seconds: number): SimEvent[] {
  const seen: SimEvent[] = [];
  for (let i = 0; i < Math.round(seconds / STEP_SECONDS); i += 1) {
    step(state, [NO_INPUT]);
    seen.push(...state.events);
  }
  return seen;
}

const kinds = (events: SimEvent[]) => events.map((event) => event.type);

describe("the leaper", () => {
  it("rears back where the player was, then lunges there and hurts a player who stayed", () => {
    const state = scene();
    const leap = ENEMIES.leaper.leap!;
    const leaper = put(state, "leaper", 100 + 170, 500, { skillIn: 0 });
    const before = state.players[0].health;
    const seen = run(state, leap.windup + leap.seconds + 0.2);
    expect(kinds(seen)).toContain("leapwind");
    expect(before - state.players[0].health).toBe(Math.round(leap.damage * roundDamage(state.wave.number)));
    // Spent: it lies winded where it landed.
    expect(leaper.move).toBeUndefined();
    expect(leaper.stagger).toBeGreaterThan(0);
  });

  it("misses a player who steps out of the lane while it rears back", () => {
    const state = scene();
    const leap = ENEMIES.leaper.leap!;
    put(state, "leaper", 100 + 170, 500, { skillIn: 0 });
    step(state, [NO_INPUT]);
    expect(state.enemies[0].move?.mode).toBe("wind");
    // The lane is fixed when it rears back: the player sidesteps.
    state.players[0].pos = { x: state.players[0].pos.x, y: state.players[0].pos.y + 90 };
    const before = state.players[0].health;
    run(state, leap.windup + leap.seconds + 0.2);
    expect(state.players[0].health).toBe(before);
  });

  it("does not lunge from too close or too far", () => {
    for (const gap of [40, 400]) {
      const state = scene();
      put(state, "leaper", 100 + gap, 500, { skillIn: 0 });
      step(state, [NO_INPUT]);
      expect(state.enemies[0].move, `gap ${gap}`).toBeUndefined();
    }
  });

  it("loses its lunge when it is staggered, and waits a moment before it tries again", () => {
    const state = scene();
    const leaper = put(state, "leaper", 270, 500, { skillIn: 0 });
    step(state, [NO_INPUT]);
    expect(leaper.move?.mode).toBe("wind");
    leaper.stagger = 0.1;
    step(state, [NO_INPUT]);
    expect(leaper.move).toBeUndefined();
    expect(leaper.skillIn).toBeGreaterThanOrEqual(1);
    // Recovered, it does not start another at once.
    run(state, 0.5);
    expect(leaper.move).toBeUndefined();
  });

  it("is not left breaching a window while it winds up", () => {
    const state = scene();
    const brute = put(state, "brute", 170, 500, { skillIn: 0, breaching: "w" });
    step(state, [NO_INPUT]);
    expect(brute.move?.mode).toBe("wind");
    expect(brute.breaching).toBeUndefined();
  });
});

describe("the brute", () => {
  it("stamps a ring that hurts a player still inside it when it lands", () => {
    const state = scene();
    const stomp = ENEMIES.brute.stomp!;
    const brute = put(state, "brute", 100 + 70, 500, { skillIn: 0 });
    const before = state.players[0].health;
    const seen = run(state, stomp.windup + 0.1);
    expect(kinds(seen)).toContain("slamwind");
    expect(kinds(seen)).toContain("slam");
    expect(before - state.players[0].health).toBe(Math.round(stomp.damage * roundDamage(state.wave.number)));
    expect(brute.stagger).toBeGreaterThan(0);
  });

  it("spares a player who gets out of the ring in time", () => {
    const state = scene();
    const stomp = ENEMIES.brute.stomp!;
    put(state, "brute", 100 + 70, 500, { skillIn: 0 });
    step(state, [NO_INPUT]);
    state.players[0].pos = { x: 100, y: 500 + stomp.radius + 40 };
    const before = state.players[0].health;
    run(state, stomp.windup + 0.2);
    expect(state.players[0].health).toBe(before);
  });
});

describe("the shield cop", () => {
  /** One pistol shot down the middle at a shield cop to the east, facing the way given. */
  function shot(facing: number): number {
    const state = scene();
    state.players[0].health = state.players[0].maxHealth = 1e9;
    const cop = put(state, "shielder", 100 + state.players[0].radius + 200 + ENEMIES.shielder.radius, 500, { facing, stagger: 10 });
    step(state, [{ ...NO_INPUT, aim: 0, fire: true }]);
    run(state, 0.5);
    return cop.maxHealth - cop.health;
  }

  it("takes a shot at its front through its armor, and one at its back in full", () => {
    const pistol = WEAPONS.pistol;
    // It faces west, at the player: the shot meets the shield.
    expect(shot(Math.PI)).toBeCloseTo(pistol.damage * pistol.precision * ENEMIES.shielder.armor, 5);
    // It faces east, away from the player: the shot hits its back.
    expect(shot(0)).toBeCloseTo(pistol.damage * pistol.precision, 5);
  });

  it("takes a shot from the side in full", () => {
    expect(shot(Math.PI / 2)).toBeCloseTo(WEAPONS.pistol.damage * WEAPONS.pistol.precision, 5);
  });
});

describe("the screamer", () => {
  it("screams once it sees the player: walkers rise round it and the zombies near it speed up", () => {
    const state = scene();
    const scream = ENEMIES.screamer.scream!;
    const screamer = put(state, "screamer", 100 + 300, 500, { skillIn: 0 });
    const walker = put(state, "walker", 100 + 400, 560, { stagger: 100 });
    const far = put(state, "walker", 1300, 100, { stagger: 100 });
    const seen = run(state, scream.windup + 0.1);
    expect(kinds(seen)).toContain("scream");
    expect(state.enemies.filter((enemy) => enemy.defId === "walker").length).toBe(2 + scream.adds);
    expect(walker.haste ?? 0).toBeGreaterThan(0);
    expect(far.haste ?? 0).toBe(0);
    expect(screamer.skillIn).toBeGreaterThan(0);
  });

  it("never bites, even with the player right beside it", () => {
    const state = scene();
    put(state, "screamer", 100 + 40, 500, { skillIn: 1e9 });
    const before = state.players[0].health;
    run(state, 4);
    expect(state.players[0].health).toBe(before);
  });

  it("keeps coming round a wall instead of standing behind it", () => {
    const state = createState(300, "vanguard", { ...field(), walls: [{ x: 160, y: 300, w: 30, h: 400 }] });
    state.wave.breakLeft = 1e9;
    const screamer = put(state, "screamer", 250, 500, { skillIn: 1e9 });
    const from = { ...screamer.pos };
    run(state, 1);
    expect(distance(screamer.pos, from)).toBeGreaterThan(20);
  });

  it("does not scream through a wall", () => {
    const state = createState(300, "vanguard", { ...field(), walls: [{ x: 250, y: 300, w: 30, h: 400 }] });
    state.wave.breakLeft = 1e9;
    put(state, "screamer", 100 + 300, 500, { skillIn: 0 });
    step(state, [NO_INPUT]);
    expect(state.enemies[0].move).toBeUndefined();
  });
});

describe("the rotter", () => {
  it("leaves a pool where it dies, and the pool hurts a player standing in it", () => {
    const state = scene();
    const ooze = ENEMIES.rotter.ooze!;
    state.players[0].health = state.players[0].maxHealth = 1e9;
    // One round from the pistol finishes it, a short way off.
    const killer = put(state, "rotter", 100 + state.players[0].radius + 150, 500, { health: 1, stagger: 10 });
    step(state, [{ ...NO_INPUT, aim: 0, fire: true }]);
    const seen = run(state, 0.5);
    expect(killer.health).toBeLessThanOrEqual(0);
    expect(kinds(seen)).toContain("puddle");
    expect(state.puddles).toHaveLength(1);
    expect(state.puddles[0].radius).toBe(ooze.radius);
    state.players[0].pos = { x: killer.pos.x, y: killer.pos.y };
    const before = state.players[0].health;
    run(state, 1);
    expect(before - state.players[0].health).toBeGreaterThan(ooze.damage * 0.5);
  });

  it("dries up, and only so many pools lie at once", () => {
    const state = scene();
    const ooze = ENEMIES.rotter.ooze!;
    for (let n = 0; n < PUDDLES.max + 4; n += 1) state.puddles.push({ id: 900 + n, pos: { x: 500 + n, y: 800 }, radius: ooze.radius, left: ooze.seconds, damage: ooze.damage, tick: PUDDLES.tick });
    run(state, ooze.seconds + 0.5);
    expect(state.puddles).toHaveLength(0);
  });
});

describe("how hard the late bites hit", () => {
  it("never downs a full-health player in one blow, whatever the round", () => {
    const worst = 1 + DAMAGE_RAMP.cap;
    for (const def of Object.values(ENEMIES)) {
      if (def.boss) continue;
      const blows = [def.damage, def.leap?.damage ?? 0, def.stomp?.damage ?? 0];
      for (const blow of blows) expect(Math.round(blow * worst), def.id).toBeLessThan(OPERATORS.vanguard.maxHealth);
    }
  });
});

describe("haste", () => {
  it("makes a zombie walk faster for as long as it lasts, and then no longer", () => {
    const distanceIn = (haste: number): number => {
      const state = scene();
      const walker = put(state, "walker", 900, 500, { haste, cooldown: 0 });
      walker.pace = 1;
      const from = walker.pos.x;
      run(state, 1);
      return from - walker.pos.x;
    };
    const plain = distanceIn(0);
    const fast = distanceIn(5);
    expect(fast).toBeGreaterThan(plain * (HASTE.mult - 0.05));
    expect(fast).toBeLessThan(plain * (HASTE.mult + 0.05));
  });
});

describe("what a guest sees", () => {
  it("carries a lunge in progress, a speed-up and the pools across the wire", () => {
    const state = scene();
    const leaper = put(state, "leaper", 270, 500, { skillIn: 0 });
    leaper.move = { mode: "wind", left: 0.3, heading: 3.14, struck: false };
    leaper.haste = 2;
    state.puddles.push({ id: 7, pos: { x: 400, y: 400 }, radius: 70, left: 4, damage: 14, tick: 0.2 });
    const seen = snapshotDecoder(field())(JSON.parse(JSON.stringify(encodeSnapshot(state))), []);
    expect(seen.enemies[0].move).toEqual({ mode: "wind", left: 0.3, heading: 3.14, struck: false });
    expect(seen.enemies[0].haste).toBe(2);
    expect(seen.puddles).toHaveLength(1);
    expect(seen.puddles[0].radius).toBe(70);
  });
});

describe("the Mayor", () => {
  const mayorDef = ENEMIES.mayor;
  const traits = mayorDef.boss!;

  /** The town's round 44 about to turn into round 45, with a player who cannot be hurt. */
  function finale(players = 1): SimState {
    const state = createState(300, "vanguard", { ...field(), chapter: 2 }, undefined, players);
    for (const player of state.players) player.health = player.maxHealth = 1e9;
    state.wave.number = FINALE.round - 1;
    state.wave.breakLeft = STEP_SECONDS / 2;
    return state;
  }

  /** Keeps every player a fixed way from the boss, so each move has room to happen. */
  function kite(state: SimState, boss: EnemyState, gap: number): void {
    const side = boss.pos.x - gap > 60 ? -1 : 1;
    for (const player of state.players) player.pos = { x: boss.pos.x + side * gap, y: boss.pos.y };
  }

  it("is the whole of round 45 in the town, and not on the farm", () => {
    const town = finale();
    step(town, [NO_INPUT]);
    expect(town.wave.number).toBe(FINALE.round);
    expect(town.wave.queue).toEqual([FINALE.boss]);
    const farm = createState(300, "vanguard", field());
    farm.wave.number = FINALE.round - 1;
    farm.wave.breakLeft = STEP_SECONDS / 2;
    step(farm, [NO_INPUT]);
    expect(farm.wave.queue).not.toEqual([FINALE.boss]);
  });

  it("says in the round event that it is the finale, so the banner is not for sprinters", () => {
    const state = finale();
    const seen = run(state, 0.1);
    const wave = seen.find((event) => event.type === "wave");
    expect(wave && wave.type === "wave" ? wave.finale : undefined).toBe(true);
  });

  it("is not a hound round, whatever the count says: the last zombie down leaves no Max Ammo", () => {
    const state = finale();
    run(state, 1);
    state.enemies = [];
    state.wave.queue = [];
    state.dropsThisWave = PICKUPS.maxPerWave;
    const last = put(state, "walker", state.players[0].pos.x + 150, state.players[0].pos.y, { health: 1, stagger: 10 });
    state.wave.breakLeft = 1e9;
    for (let i = 0; i < 60 && state.enemies.includes(last); i += 1) step(state, [{ ...NO_INPUT, aim: 0, fire: true }]);
    expect(state.enemies.includes(last)).toBe(false);
    expect(state.pickups.filter((pickup) => pickup.kind === "maxammo")).toHaveLength(0);
  });

  it("has as much health again for every player", () => {
    for (const players of [1, 2, 3]) {
      const state = finale(players);
      run(state, 1);
      expect(state.enemies.find((enemy) => enemy.defId === "mayor")?.maxHealth).toBe(mayorDef.health * players);
    }
  });

  it("does its moves in the order of its script, round and round", () => {
    const state = finale();
    run(state, 1);
    const boss = state.enemies.find((enemy) => enemy.defId === "mayor")!;
    const order: string[] = [];
    const names: Record<string, string> = { charge: "pounce", slamwind: "quake", roar: "call" };
    for (let i = 0; i < Math.round(75 / STEP_SECONDS) && order.length < 7; i += 1) {
      kite(state, boss, 320);
      step(state, [NO_INPUT]);
      for (const event of state.events) if (names[event.type]) order.push(names[event.type]);
      // Keep the crowd it calls out of the way of the count.
      state.enemies = state.enemies.filter((enemy) => enemy === boss);
    }
    expect(order.slice(0, 7)).toEqual([...traits.script!.moves, traits.script!.moves[0]]);
  });

  it("pounces down where the player stood, in a wide ring that hurts, and a player who moved off is spared", () => {
    const state = finale();
    for (const player of state.players) player.health = player.maxHealth = 1000;
    run(state, 1);
    const boss = state.enemies.find((enemy) => enemy.defId === "mayor")!;
    // Wait for the first move, a pounce, with the player a way off.
    let lands: { x: number; y: number } | null = null;
    for (let i = 0; i < Math.round(30 / STEP_SECONDS) && !lands; i += 1) {
      kite(state, boss, 330);
      step(state, [NO_INPUT]);
      if (state.events.some((event) => event.type === "charge")) lands = { ...state.players[0].pos };
    }
    expect(lands).not.toBeNull();
    // It runs at where the player was, a fixed line, and the player stays put on it: the ring catches them.
    const before = state.players[0].health;
    const slams: number[] = [];
    for (let i = 0; i < Math.round(2 / STEP_SECONDS); i += 1) {
      step(state, [NO_INPUT]);
      for (const event of state.events) if (event.type === "slam") slams.push(event.radius);
    }
    expect(slams).toContain(traits.pounce!.radius);
    expect(before - state.players[0].health).toBeGreaterThanOrEqual(traits.pounce!.damage);
    expect(distance(boss.pos, lands!)).toBeLessThan(traits.pounce!.radius);
  });

  it("quakes in two rings: the inside first, the band outside it a moment later", () => {
    const hits = (gap: number): number[] => {
      const state = finale();
      state.players[0].health = state.players[0].maxHealth = 1000;
      run(state, 1);
      const boss = state.enemies.find((enemy) => enemy.defId === "mayor")!;
      boss.act!.step = 1;
      boss.act!.beat = 0;
      state.players[0].pos = { x: boss.pos.x - gap, y: boss.pos.y };
      state.wave.breakLeft = 1e9;
      const taken: number[] = [];
      let last = state.players[0].health;
      for (let i = 0; i < Math.round(3 / STEP_SECONDS); i += 1) {
        state.players[0].pos = { x: boss.pos.x - gap, y: boss.pos.y };
        step(state, [NO_INPUT]);
        if (state.players[0].health < last) taken.push(last - state.players[0].health);
        last = state.players[0].health;
      }
      return taken;
    };
    // Inside the first ring: hit once, by the first ring, and not again by the band.
    expect(hits(100)).toContain(traits.slam!.damage);
    expect(hits(100)).not.toContain(traits.quake!.damage);
    // In the band: spared by the first ring, caught by the echo.
    const band = hits(210);
    expect(band).toContain(traits.quake!.damage);
    expect(band).not.toContain(traits.slam!.damage);
    // Beyond both: untouched.
    expect(hits(420)).toEqual([]);
  });

  it("calls a mixed crowd, more of it each phase and never past the room there is", () => {
    const state = finale();
    run(state, 1);
    const boss = state.enemies.find((enemy) => enemy.defId === "mayor")!;
    state.wave.breakLeft = 1e9;
    boss.act!.mode = "roar";
    boss.act!.left = 0.01;
    boss.act!.phase = 2;
    boss.stagger = 0;
    state.players[0].pos = { x: boss.pos.x - 400, y: boss.pos.y };
    step(state, [NO_INPUT]);
    const kindsCalled = new Set(state.enemies.filter((enemy) => enemy !== boss).map((enemy) => enemy.defId));
    expect(state.enemies.length - 1).toBe(traits.adds + traits.rage.adds * 2);
    expect(kindsCalled.size).toBeGreaterThan(2);
  });

  it("goes on after he falls: no bus, no ending, and the next round comes", () => {
    const state = finale();
    run(state, 1);
    const boss = state.enemies.find((enemy) => enemy.defId === "mayor")!;
    state.enemies = [boss];
    state.wave.queue = [];
    boss.health = 1;
    boss.act!.mode = "walk";
    state.players[0].pos = { x: boss.pos.x - 60, y: boss.pos.y };
    const seen: SimEvent[] = [];
    for (let i = 0; i < 90 && state.enemies.includes(boss); i += 1) {
      state.players[0].pos = { x: boss.pos.x - 60, y: boss.pos.y };
      step(state, [{ ...NO_INPUT, aim: 0, fire: true }]);
      seen.push(...state.events);
    }
    expect(state.enemies.includes(boss) ? "alive" : "dead").toBe("dead");
    const down = seen.find((event) => event.type === "bossdown");
    expect(down && down.type === "bossdown" ? down.last : undefined).toBe(false);
    expect(down && down.type === "bossdown" ? down.goesOn : undefined).toBe(true);
    expect(state.egg.stage).not.toBe("done");
    expect(state.status).toBe("playing");
    run(state, 12);
    expect(state.wave.number).toBe(FINALE.round + 1);
  });

  it("bites for its own damage and the round does not make it harder", () => {
    const state = finale();
    state.players[0].health = state.players[0].maxHealth = 1000;
    run(state, 1);
    const boss = state.enemies.find((enemy) => enemy.defId === "mayor")!;
    state.wave.breakLeft = 1e9;
    boss.act!.beat = 1e9;
    boss.pos = { x: 500, y: 500 };
    state.players[0].pos = { x: 500 - mayorDef.radius - state.players[0].radius - 6, y: 500 };
    boss.cooldown = 0;
    run(state, 1);
    expect(1000 - state.players[0].health).toBe(mayorDef.damage);
  });
});
