import { describe, expect, it } from "vitest";
import { BARRICADE, ENEMIES, HORDE, POINTS, REGEN } from "../content";
import { activeBarricades, createState, NO_INPUT, step, STEP_SECONDS } from ".";
import type { SimEvent } from "../types";
import { isHoundRound, roundHealth, roundSize } from "../waves";
import { field, house, run, zombie, noWaves, startFirstWave, aimAt } from "./test-kit";

describe("a new run", () => {
  it("starts quiet, with no points, only a pistol and every window fully boarded", () => {
    const state = createState(1, house());
    expect(state.status).toBe("playing");
    expect(state.enemies).toEqual([]);
    expect(state.wave.number).toBe(0);
    expect(state.wave.breakLeft).toBe(HORDE.startDelay);
    expect(state.players[0].points).toBe(POINTS.start);
    expect(state.players[0].weaponIds).toEqual(["pistol"]);
    expect(state.barricades).toEqual([{ id: "w", boards: BARRICADE.boards, fix: 0 }]);
  });

  it("insists on a weapon", () => {
    expect(() => createState(1, field(), [])).toThrow();
  });
});

describe("rounds", () => {
  it("starts round 1 after the quiet and sends zombies in one at a time", () => {
    const state = createState(1, field());
    run(state, HORDE.startDelay + 1);
    expect(state.wave.number).toBe(1);
    expect(state.enemies.length).toBe(1);
    expect(state.enemies.length + state.wave.queue.length).toBe(roundSize(1));
  });

  it("brings each zombie in with the health the round gives it", () => {
    const state = createState(1, field());
    state.wave.number = 2;
    startFirstWave(state);
    step(state, [NO_INPUT]);
    expect(state.wave.number).toBe(3);
    run(state, 1);
    const first = state.enemies[0];
    expect(first.maxHealth).toBe(Math.round(ENEMIES[first.defId].health * roundHealth(3)));
  });

  it("never has more than the cap alive at once", () => {
    const state = noWaves(createState(2, field()));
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
    const state = createState(3, field());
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
    const state = createState(5, field());
    state.wave.number = HORDE.houndEvery;
    const hound = zombie(state, "runner", 300, 100);
    hound.health = 1;
    for (let i = 0; i < 60 * 4 && state.enemies.includes(hound); i += 1) step(state, [{ ...NO_INPUT, aim: aimAt(state, hound.pos.x, hound.pos.y), fire: true }]);
    expect(state.enemies.includes(hound)).toBe(false);
    expect(state.pickups.map((pickup) => pickup.kind)).toEqual(["maxammo"]);
  });
});

describe("health", () => {
  it("comes back by itself after a few quiet seconds, and not before", () => {
    const state = noWaves(createState(70, field()));
    state.players[0].health = 40;
    state.players[0].sinceHurt = 0;
    run(state, REGEN.delay - 1);
    expect(state.players[0].health).toBe(40);
    run(state, 6);
    expect(state.players[0].health).toBeGreaterThan(70);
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

describe("run stats and flawless rounds", () => {
  it("counts knife, precision, blast and spitter kills", () => {
    const state = noWaves(createState(80, field()));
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
    const state = createState(81, field());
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
