import { describe, expect, it } from "vitest";
import { earnedMedals } from "./medals";
import { cellOf, findPath, navGridFor } from "./pathfinding";
import { createState } from "./sim";
import { TOWN_PROPS } from "./town-map";
import { TOWN_ARENA } from "./town";

describe("the Town Square", () => {
  const grid = navGridFor(TOWN_ARENA);

  it("keeps the player and every spawn on open ground", () => {
    for (const point of [TOWN_ARENA.playerSpawn, ...TOWN_ARENA.spawns]) {
      expect(grid.blocked[cellOf(grid, point)], `${point.x},${point.y}`).toBe(0);
    }
  });

  it("lets zombies walk from every spawn to the player, across the bridge from the far bank", () => {
    for (const spawn of TOWN_ARENA.spawns) {
      expect(findPath(grid, TOWN_ARENA.walls, spawn, TOWN_ARENA.playerSpawn, 18), `${spawn.x},${spawn.y}`).not.toBeNull();
    }
  });

  it("puts every shop where a player can stand to use it", () => {
    const shops = [...(TOWN_ARENA.buys ?? []), ...(TOWN_ARENA.grenadeBuys ?? []), ...(TOWN_ARENA.perks ?? []), ...(TOWN_ARENA.packs ?? [])];
    expect(shops.length).toBeGreaterThan(8);
    for (const shop of shops) {
      expect(grid.blocked[cellOf(grid, shop.pos)], shop.id).toBe(0);
      expect(findPath(grid, TOWN_ARENA.walls, TOWN_ARENA.playerSpawn, shop.pos, 18), shop.id).not.toBeNull();
    }
  });

  it("earns the escape medal, since the bus is how you get here", () => {
    expect(earnedMedals(createState(3, "vanguard", TOWN_ARENA))).toContain("escape");
  });

  it("is the StackAcres map as it was: every prop sits inside it", () => {
    expect(TOWN_PROPS.length).toBeGreaterThan(600);
    for (const [, x, y] of TOWN_PROPS) {
      expect(x).toBeGreaterThanOrEqual(-40);
      expect(x).toBeLessThanOrEqual(TOWN_ARENA.width + 40);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(TOWN_ARENA.height + 40);
    }
  });
});
