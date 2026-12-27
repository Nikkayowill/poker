import { expect, it } from "vitest";
import { buildFlow } from "./flow";
import { cellOf, navGridFor } from "./pathfinding";
import { TOWN_ARENA } from "./town";

it("lets zombies walk from every town spawn to the player, and the player to every shop", () => {
  const field = buildFlow(navGridFor(TOWN_ARENA), [TOWN_ARENA.playerSpawn]);
  const shops = [TOWN_ARENA.buys, TOWN_ARENA.grenadeBuys, TOWN_ARENA.perks, TOWN_ARENA.packs].flatMap((list) => list ?? []).map((shop) => shop.pos);
  expect(shops.length).toBeGreaterThan(8);
  expect([...TOWN_ARENA.spawns, ...shops].filter((spot) => !Number.isFinite(field.dist[cellOf(field.grid, spot)]))).toEqual([]);
});
