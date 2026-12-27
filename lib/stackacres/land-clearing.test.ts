import { describe, expect, it } from "vitest";
import {
  LAND_OBSTACLES,
  LAND_OBSTACLE_DEFS,
  freshLandObstacleState,
  landClearingProgress,
  landObstacleSnapshot,
  landObstacleStateOf,
  landSwingDamage,
  swingAtLandObstacle,
  withLandObstacleState,
  type LandObstacleKind,
} from "./land-clearing";

const NOW = new Date("2026-09-22T12:00:00.000Z");

function workToClear(kind: LandObstacleKind) {
  let state = freshLandObstacleState(kind);
  let gained = 0;
  let swings = 0;
  for (;;) {
    const swing = swingAtLandObstacle(kind, state, NOW);
    if (!swing) break;
    swings += 1;
    gained += swing.quantity;
    state = swing.nextState;
    if (swing.cleared) break;
  }
  return { swings, gained, state };
}

describe("working an obstacle by hand", () => {
  it("pays materials all the way down, and more for the last swing", () => {
    const tree = workToClear("tree");
    expect(tree.swings).toBe(LAND_OBSTACLE_DEFS.tree.hits);
    expect(tree.gained).toBe(LAND_OBSTACLE_DEFS.tree.hits * LAND_OBSTACLE_DEFS.tree.perHit + LAND_OBSTACLE_DEFS.tree.clearBonus);
    expect(tree.state.clearedAt).toBe(NOW.toISOString());
  });

  it("refuses a swing at something already down, because nothing grows back", () => {
    const { state } = workToClear("scrub");
    expect(swingAtLandObstacle("scrub", state, NOW)).toBeNull();
  });
});

describe("how far the job has got", () => {
  it("counts an untouched obstacle as standing, and opens only on the last one", () => {
    const all = LAND_OBSTACLES.wallow;
    expect(landClearingProgress("wallow", [])).toEqual({ cleared: 0, total: all.length, done: false });

    const down = all.map((obstacle) =>
      landObstacleSnapshot(obstacle, { hitsRemaining: 0, clearedAt: NOW.toISOString() }),
    );
    expect(landClearingProgress("wallow", down).done).toBe(true);
    expect(landClearingProgress("wallow", down.slice(1)).done).toBe(false);
  });

  it("ignores an id that is not part of this sector", () => {
    const stranger = landObstacleSnapshot(LAND_OBSTACLES.oxfields[0], {
      hitsRemaining: 0,
      clearedAt: NOW.toISOString(),
    });
    expect(landClearingProgress("wallow", [stranger]).cleared).toBe(0);
  });
});

describe("what the client holds between reads", () => {
  const obstacle = LAND_OBSTACLES.wallow[0];

  it("reads the swings left off the snapshot it was handed", () => {
    const snapshot = landObstacleSnapshot(obstacle, { hitsRemaining: 2, clearedAt: null });
    expect(landObstacleStateOf([snapshot], obstacle).hitsRemaining).toBe(2);
    expect(landObstacleStateOf([snapshot], obstacle).clearedAt).toBeNull();
  });

  it("adds an obstacle the list had never seen", () => {
    const next = withLandObstacleState([], obstacle, { hitsRemaining: 3, clearedAt: null });
    expect(next).toHaveLength(1);
    expect(next[0]).toEqual(landObstacleSnapshot(obstacle, { hitsRemaining: 3, clearedAt: null }));
  });

  it("replaces one it had, and leaves the rest alone", () => {
    const other = LAND_OBSTACLES.wallow[1];
    const before = [
      landObstacleSnapshot(obstacle, freshLandObstacleState(obstacle.kind)),
      landObstacleSnapshot(other, freshLandObstacleState(other.kind)),
    ];
    const next = withLandObstacleState(before, obstacle, { hitsRemaining: 0, clearedAt: NOW.toISOString() });
    expect(next).toHaveLength(2);
    expect(next[0].cleared).toBe(true);
    expect(next[1]).toEqual(before[1]);
  });
});

describe("a better axe on land being cleared", () => {
  const NOW = new Date("2026-09-26T12:00:00Z");

  function clear(kind: LandObstacleKind, damage: number): { swings: number; paid: number } {
    let state = freshLandObstacleState(kind);
    let swings = 0;
    let paid = 0;
    for (;;) {
      const swing = swingAtLandObstacle(kind, state, NOW, damage)!;
      swings += 1;
      paid += swing.quantity;
      state = swing.nextState;
      if (swing.cleared) return { swings, paid };
    }
  }

  it("pays the same whatever the axe", () => {
    for (const kind of ["tree", "scrub", "boulder"] as const) {
      const base = clear(kind, 1).paid;
      for (const level of [2, 3] as const) expect(clear(kind, landSwingDamage(kind, level)).paid).toBe(base);
    }
  });

  it("saves swings on trees and scrub, never on a boulder", () => {
    expect(clear("tree", landSwingDamage("tree", 3)).swings).toBeLessThan(clear("tree", 1).swings);
    expect(clear("scrub", landSwingDamage("scrub", 2)).swings).toBe(1);
    expect(landSwingDamage("boulder", 3)).toBe(1);
  });
});

