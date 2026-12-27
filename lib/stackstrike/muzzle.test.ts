import { describe, expect, it } from "vitest";
import { ENEMIES, WEAPONS } from "./content";
import { muzzleAt } from "./people";
import { createState, NO_INPUT, step, STEP_SECONDS } from "./sim";
import type { Arena, EnemyState, SimState } from "./types";

function field(over: Partial<Arena> = {}): Arena {
  return { width: 1000, height: 1000, ground: { key: "g", scale: 1 }, walls: [], rooms: [], props: [], spawns: [{ x: 900, y: 900 }], playerSpawn: { x: 100, y: 500 }, ...over };
}

function zombieAt(state: SimState, x: number, y: number): EnemyState {
  const def = ENEMIES.walker;
  state.wave.breakLeft = 1e9;
  const enemy: EnemyState = { id: state.nextId++, defId: "walker", pos: { x, y }, facing: 0, health: def.health, maxHealth: def.health, cooldown: 0, hurt: 0, stagger: 0, strike: 0 };
  state.enemies.push(enemy);
  return enemy;
}

function fireOnce(state: SimState, aim: number): void {
  state.players[0].aim = aim;
  step(state, [{ ...NO_INPUT, aim, fire: true }]);
}

describe("a shot leaves the muzzle", () => {
  it("starts the bullet at the drawn gun and not at the body", () => {
    const state = createState(1, field());
    fireOnce(state, 0);
    const [shot] = state.projectiles;
    const tip = muzzleAt(state.players[0].pos, 0, "pistol");
    expect(Math.hypot(shot.pos.x - state.players[0].pos.x, shot.pos.y - state.players[0].pos.y)).toBeGreaterThan(20);
    expect(shot.pos.x).toBeGreaterThan(tip.x - 1);
  });

  it("reports the shot from the muzzle, where the sparks and flash belong", () => {
    const state = createState(8, field());
    fireOnce(state, 0);
    const event = state.events.find((e) => e.type === "shot");
    expect(event).toEqual({ type: "shot", player: 0, pos: muzzleAt(state.players[0].pos, 0, "pistol") });
  });

  it("still hits what the player aimed at, from the offset gun", () => {
    for (const aim of [0, Math.PI, -Math.PI / 2, Math.PI / 2, 0.7, 2.4]) {
      const state = createState(2, field());
      const target = zombieAt(state, state.players[0].pos.x + Math.cos(aim) * 260, state.players[0].pos.y + Math.sin(aim) * 260);
      const before = target.health;
      fireOnce(state, aim);
      for (let i = 0; i < 40 && target.health === before; i += 1) step(state, [NO_INPUT]);
      expect(target.health, `aim ${aim}`).toBeLessThan(before);
    }
  });

  it("hits a zombie standing right at the gun's end", () => {
    const state = createState(3, field());
    const target = zombieAt(state, state.players[0].pos.x + 30, state.players[0].pos.y);
    const before = target.health;
    fireOnce(state, 0);
    step(state, [NO_INPUT]);
    expect(target.health).toBeLessThan(before);
  });

  it("does not let the muzzle poke a bullet through a wall at the shoulder", () => {
    const wall = { x: 140, y: 400, w: 20, h: 200 };
    const state = createState(4, field({ walls: [wall], playerSpawn: { x: 130, y: 500 } }));
    const target = zombieAt(state, 400, 500);
    const before = target.health;
    fireOnce(state, 0);
    for (let i = 0; i < 60; i += 1) step(state, [NO_INPUT]);
    expect(target.health).toBe(before);
    expect(state.projectiles).toHaveLength(0);
  });

  it("sends every shotgun pellet from the muzzle", () => {
    const state = createState(5, field(), ["shotgun"]);
    fireOnce(state, 0);
    expect(state.projectiles).toHaveLength(WEAPONS.shotgun.pellets);
    // The bullets have already flown one step, so each is a step's flight from the muzzle.
    const tip = muzzleAt(state.players[0].pos, 0, "shotgun");
    for (const shot of state.projectiles) expect(Math.hypot(shot.pos.x - tip.x, shot.pos.y - tip.y)).toBeCloseTo(WEAPONS.shotgun.projectileSpeed * STEP_SECONDS, 3);
  });
});

describe("an empty gun", () => {
  it("clicks once a beat while the trigger is held, not every tick", () => {
    const state = createState(6, field());
    state.players[0].ammo[0] = 0;
    state.players[0].reserve[0] = 0;
    let clicks = 0;
    for (let i = 0; i < 60; i += 1) {
      step(state, [{ ...NO_INPUT, fire: true }]);
      clicks += state.events.filter((event) => event.type === "dry").length;
      state.events.length = 0;
    }
    expect(clicks).toBeGreaterThanOrEqual(2);
    expect(clicks).toBeLessThanOrEqual(3);
  });

  it("does not click while a reload will fill it", () => {
    const state = createState(7, field());
    state.players[0].ammo[0] = 0;
    step(state, [{ ...NO_INPUT, fire: true }]);
    expect(state.events.some((event) => event.type === "dry")).toBe(false);
    expect(state.players[0].reloadLeft).toBeGreaterThan(0);
  });
});
