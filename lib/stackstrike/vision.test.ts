import { describe, expect, it } from "vitest";
import { SENSE } from "./content";
import type { EnemyState } from "./types";
import { angleDiff, assistAim, sensedEnemies } from "./vision";


describe("angleDiff", () => {
  it("takes the short way round", () => {
    expect(angleDiff(0.1, -0.1)).toBeCloseTo(-0.2, 6);
    expect(angleDiff(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2, 6);
    expect(angleDiff(-Math.PI + 0.1, Math.PI - 0.1)).toBeCloseTo(-0.2, 6);
  });
});

function enemyAt(x: number, y: number): EnemyState {
  return { pos: { x, y } } as EnemyState;
}

describe("sensedEnemies", () => {
  const me = { x: 100, y: 200 };

  it("shows a zombie that is close, wall or no wall", () => {
    const near = enemyAt(300, 200);
    const sensed = sensedEnemies(me, [near]);
    expect(sensed).toHaveLength(1);
    expect(sensed[0].strength).toBe(1);
  });

  it("shows a zombie in the next room right through the wall", () => {
    const next = enemyAt(600, 200);
    expect(sensedEnemies({ x: 400, y: 200 }, [next]).map((entry) => entry.enemy)).toEqual([next]);
  });

  it("does not show a zombie that is far away until the player gets closer", () => {
    const far = enemyAt(100 + SENSE.range + 20, 200);
    expect(sensedEnemies(me, [far])).toEqual([]);
    expect(sensedEnemies({ x: me.x + 100, y: me.y }, [far])).toHaveLength(1);
  });

  it("fades with distance: full when close, dimmer toward the edge, never fully gone inside the range", () => {
    const close = sensedEnemies(me, [enemyAt(100 + SENSE.clearRange - 10, 200)])[0].strength;
    const mid = sensedEnemies(me, [enemyAt(100 + (SENSE.clearRange + SENSE.range) / 2, 200)])[0].strength;
    const edge = sensedEnemies(me, [enemyAt(100 + SENSE.range - 1, 200)])[0].strength;
    expect(close).toBe(1);
    expect(mid).toBeLessThan(close);
    expect(edge).toBeLessThan(mid);
    expect(edge).toBeGreaterThanOrEqual(SENSE.farStrength - 0.01);
  });
});

describe("assistAim", () => {
  const from = { x: 0, y: 0 };
  const target = { pos: { x: 200, y: 0 }, radius: 14 };

  it("leaves the aim alone when nothing is near the sights", () => {
    expect(assistAim(0.5, from, [target], [], 500)).toBe(0.5);
  });

  it("pulls a near miss toward the enemy but never past it", () => {
    const aim = 0.05;
    const helped = assistAim(aim, from, [target], [], 500);
    expect(helped).toBeLessThan(aim);
    expect(helped).toBeGreaterThanOrEqual(0);
  });

  it("pulls harder the closer to dead on", () => {
    const near = 0.02 - assistAim(0.02, from, [target], [], 500);
    const edge = 0.09 - assistAim(0.09, from, [target], [], 500);
    expect(near / 0.02).toBeGreaterThan(edge / 0.09);
  });

  it("ignores an enemy behind a wall or out of range", () => {
    expect(assistAim(0.05, from, [target], [{ x: 100, y: -50, w: 10, h: 100 }], 500)).toBe(0.05);
    expect(assistAim(0.05, from, [target], [], 150)).toBe(0.05);
  });

  it("helps less at long range, where the enemy looks smaller", () => {
    const far = { pos: { x: 480, y: 0 }, radius: 14 };
    expect(assistAim(0.05, from, [far], [], 500)).toBe(0.05);
    expect(assistAim(0.05, from, [target], [], 500)).not.toBe(0.05);
  });
});
