import { describe, expect, it } from "vitest";
import { ENEMIES, HORDE } from "../content";
import { ARENA } from "../farm";
import { biteWindup, createState, interactionFor, NO_INPUT, roomOpen, step, STEP_SECONDS } from ".";
import type { EnemyState, PlayerInput, SimEvent, SimState } from "../types";
import { lineOfSight } from "../geometry";
import { field, run, zombie, noWaves, startFirstWave, aimAt, press } from "./test-kit";

describe("bloaters", () => {
  const shootDown = (state: SimState, bloater: EnemyState): void => {
    bloater.health = 1;
    const aim = aimAt(state, bloater.pos.x, bloater.pos.y);
    for (let i = 0; i < 90 && state.enemies.includes(bloater); i += 1) step(state, [{ ...NO_INPUT, aim, fire: true }]);
  };

  it("burst when they die, hurting zombies beside them but not ones well away", () => {
    const state = createState(70, field());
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
    const close = createState(71, field());
    const near = zombie(close, "bloater", close.players[0].pos.x + 60, close.players[0].pos.y);
    near.health = 1;
    close.projectiles.push({ id: 800, owner: 0, pos: { x: close.players[0].pos.x + 30, y: close.players[0].pos.y }, vel: { x: 600, y: 0 }, damage: 40, travelled: 0, maxRange: 200, precision: 1, knockback: 0, stagger: 0, tint: 0xffe066 });
    run(close, 0.2);
    expect(close.players[0].health).toBeLessThan(close.players[0].maxHealth);

    const ranged = createState(72, field());
    const farOff = zombie(ranged, "bloater", ranged.players[0].pos.x + 400, ranged.players[0].pos.y);
    shootDown(ranged, farOff);
    expect(ranged.enemies.includes(farOff)).toBe(false);
    expect(ranged.players[0].health).toBe(ranged.players[0].maxHealth);
  });

  it("set off a chain through a pack of bloaters", () => {
    const state = createState(73, field());
    const pack = [0, 1, 2].map((n) => zombie(state, "bloater", 420 + n * 60, 100));
    for (const bloater of pack) bloater.health = 1;
    shootDown(state, pack[0]);
    run(state, 0.1);
    expect(pack.every((bloater) => !state.enemies.includes(bloater))).toBe(true);
  });
});

describe("zombies", () => {
  it("walk at the player and bite", () => {
    const state = createState(5, field());
    zombie(state, "walker", 300, 100);
    const before = state.players[0].health;
    run(state, 8);
    expect(state.players[0].health).toBeLessThan(before);
    expect(state.events.length + state.damageTaken).toBeGreaterThan(0);
  });

  it("are slower than the player, so running keeps you clear", () => {
    const state = createState(6, field());
    const walker = zombie(state, "walker", 300, 100);
    run(state, 6, { ...NO_INPUT, move: { x: 0, y: 1 } });
    const gap = Math.hypot(walker.pos.x - state.players[0].pos.x, walker.pos.y - state.players[0].pos.y);
    expect(gap).toBeGreaterThan(200);
    expect(state.players[0].health).toBe(state.players[0].maxHealth);
  });

  it("find their way round a wall to the player", () => {
    // A long wall splits the field with a gap at the bottom. The zombie starts at the top, on the far side.
    const arena = field({ walls: [{ x: 480, y: 0, w: 40, h: 760 }], playerSpawn: { x: 800, y: 300 } });
    const state = noWaves(createState(7, arena));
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
    const state = noWaves(createState(9, arena));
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
    const state = noWaves(createState(11, arena));
    const walker = zombie(state, "walker", 500, 500);
    run(state, 30);
    // It was lifted out of the box: it is now well outside it, and nearer the spawn than the box.
    const inBox = walker.pos.x > 400 && walker.pos.x < 600 && walker.pos.y > 400 && walker.pos.y < 624;
    expect(inBox).toBe(false);
  });

  it("leave a crowd waiting round the player alone: a jam in the fight is not stuck", () => {
    const state = noWaves(createState(13, field()));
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
    const state = noWaves(createState(12, arena));
    state.players[0].health = state.players[0].maxHealth = 1e9;
    const near = zombie(state, "walker", 260, 332);
    const far = zombie(state, "walker", 700, 332);
    run(state, 40);
    expect(Math.hypot(near.pos.x - state.players[0].pos.x, near.pos.y - state.players[0].pos.y)).toBeLessThan(60);
    expect(Math.hypot(far.pos.x - state.players[0].pos.x, far.pos.y - state.players[0].pos.y)).toBeLessThan(60);
  });

  it("do not walk through walls or each other", () => {
    const arena = field({ walls: [{ x: 480, y: 0, w: 40, h: 760 }], playerSpawn: { x: 800, y: 300 } });
    const state = noWaves(createState(8, arena));
    for (let i = 0; i < 12; i += 1) zombie(state, "walker", 200 + (i % 4) * 10, 280 + Math.floor(i / 4) * 10);
    for (let i = 0; i < 60 * 12; i += 1) {
      step(state, [NO_INPUT]);
      for (const enemy of state.enemies) expect(enemy.pos.x > 480 && enemy.pos.x < 520 && enemy.pos.y < 760).toBe(false);
    }
  });

  it("end the run when the player runs out of health", () => {
    const state = createState(10, field());
    state.players[0].health = 5;
    zombie(state, "armored", state.players[0].pos.x + 25, state.players[0].pos.y);
    run(state, 3);
    expect(state.status).toBe("dead");
    expect(state.players[0].health).toBe(0);
    const time = state.time;
    step(state, [NO_INPUT]);
    expect(state.time).toBe(time);
  });
});

describe("a zombie's bite wind-up", () => {
  /** A zombie touching the player with its bite ready, and a player who cannot be killed by it. */
  function biterScene(defId = "walker") {
    const state = createState(340, field({ playerSpawn: { x: 100, y: 500 } }));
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
    const state = createState(341, field({ playerSpawn: { x: 100, y: 500 } }));
    state.players[0].health = state.players[0].maxHealth = 1e9;
    const boss = zombie(state, "butcher", 100 + state.players[0].radius + ENEMIES.butcher.radius + 2, 500);
    boss.act = { mode: "walk", left: 0, nextRoar: 1e9, nextCharge: 1e9, heading: 0, struck: false, phase: 0, nextSlam: 0.1 };
    boss.cooldown = 0;
    const seen = watch(state, 1);
    expect(seen.some((event) => event.type === "slamwind")).toBe(true);
    expect(boss.strike).toBe(0);
  });
});

describe("a zombie's bite", () => {
  it("takes three swipes to down a player on normal", () => {
    const state = createState(330, field({ playerSpawn: { x: 100, y: 500 } }));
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

describe("spitters", () => {
  const SPIT = ENEMIES.spitter.spit!;
  const arena = (): SimState => {
    const state = noWaves(createState(70, field()));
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
    const walled = noWaves(createState(71, field({ walls: [{ x: 250, y: 300, w: 30, h: 400 }] })));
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
    const state = noWaves(createState(72, field({ walls: [{ x: 200, y: 0, w: 20, h: 1000 }] })));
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

describe("zombie pace", () => {
  it("walks later rounds' zombies quicker than round one's, each at its own pace", () => {
    const early = createState(90, field());
    early.wave.number = 0;
    startFirstWave(early);
    run(early, 12);
    const late = createState(90, field());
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
        if (event.type === "slamwind") out.ring = guard.act!.slamRadius!;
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
      for (const event of state.events) if (event.type === "slamwind") ring = guard.act!.slamRadius!;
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
          wound = guard.act!.slamRadius!;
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
