import { describe, expect, it } from "vitest";
import { ARENA } from "./content";
import { buildFlow } from "./flow";
import { cellOf, navGridFor } from "./pathfinding";
import type { Vec, Wall } from "./types";

describe("the farm map", () => {
  const { doors = [], egg } = ARENA;

  function walk(to: Vec, walls: readonly Wall[] = ARENA.walls): number {
    const field = buildFlow(navGridFor(ARENA, walls), [ARENA.playerSpawn]);
    return field.dist[cellOf(field.grid, to)];
  }

  it("can be walked from the start to every spawn, machine, note, fuse, the generator and the bus, once the gates are open", () => {
    const stands = [ARENA.buys, ARENA.grenadeBuys, ARENA.perks, ARENA.packs, ARENA.logs, egg?.fuses].flatMap((list) => list ?? []).map((entry) => entry.pos);
    const spots = [...ARENA.spawns, ...stands, egg!.generator.pos, egg!.exit!.pos, egg!.boss!.spawn];
    expect(spots.filter((spot) => !Number.isFinite(walk(spot)))).toEqual([]);
  });

  it("has no short way round a shut gate, and no way at all onto the plant floor", () => {
    const shut = [...ARENA.walls, ...doors.map((door) => door.rect)];
    const field = { x: 1560, y: 1190 };
    const pasture = { x: 2900, y: 1280 };
    expect(walk(field, shut)).toBeGreaterThan(walk(field) * 2);
    expect(walk(pasture, shut)).toBeGreaterThan(walk(pasture) * 1.5);
    expect(walk(egg!.boss!.spawn, shut)).toBe(Infinity);
  });
});
