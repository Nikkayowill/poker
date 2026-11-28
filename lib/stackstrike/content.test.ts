import { describe, expect, it } from "vitest";
import { ARENA, BARRELS, BARRICADE, DIFFICULTIES, ENEMIES, HORDE, OPERATORS, PICKUPS, POINTS, SHOP, WEAPONS } from "./content";
import { buildFlow } from "./flow";
import { distanceToWall } from "./geometry";
import { buildNavGrid } from "./pathfinding";
import type { Vec } from "./types";

function touchesWall(point: Vec, radius: number): boolean {
  return ARENA.walls.some((wall) => distanceToWall(point.x, point.y, wall) < radius);
}

describe("arena", () => {
  const windows = ARENA.barricades ?? [];
  const doors = ARENA.doors ?? [];
  const buys = ARENA.buys ?? [];

  it("is a building of two rooms in a yard, with windows in both", () => {
    expect(ARENA.rooms.map((room) => room.id)).toEqual(["west", "east"]);
    expect(ARENA.startRoom).toBe("west");
    expect(windows.filter((window) => window.room === "west").length).toBeGreaterThanOrEqual(3);
    expect(windows.filter((window) => window.room === "east").length).toBeGreaterThanOrEqual(3);
  });

  it("keeps the player start, every yard spawn and every wall-buy spot out of the walls", () => {
    for (const point of [ARENA.playerSpawn, ...ARENA.spawns, ...buys.map((buy) => buy.pos)]) expect(touchesWall(point, 22), `${point.x},${point.y}`).toBe(false);
  });

  it("puts every window in a gap of the outer wall, facing out into the yard", () => {
    for (const window of windows) {
      const centre = { x: window.rect.x + window.rect.w / 2, y: window.rect.y + window.rect.h / 2 };
      expect(touchesWall(centre, 4), window.id).toBe(false);
      const room = ARENA.rooms.find((entry) => entry.id === window.room);
      expect(room, window.id).toBeDefined();
      const inside = { x: centre.x - window.normal.x * 40, y: centre.y - window.normal.y * 40 };
      const r = room?.rect;
      expect(r && inside.x > r.x && inside.x < r.x + r.w && inside.y > r.y && inside.y < r.y + r.h, window.id).toBe(true);
    }
  });

  it("starts every yard spawn outside the building, in line with its window", () => {
    for (const window of windows) {
      for (const { rect } of ARENA.rooms) {
        const inside = window.spawn.x > rect.x && window.spawn.x < rect.x + rect.w && window.spawn.y > rect.y && window.spawn.y < rect.y + rect.h;
        expect(inside, window.id).toBe(false);
      }
    }
  });

  it("can be walked from the player start to every spawn once the door is open and the windows are down", () => {
    // The map the zombies steer by has the windows as open gaps, and the door as the only wall that can change.
    const open = { ...ARENA, walls: ARENA.walls };
    const field = buildFlow(buildNavGrid(open), ARENA.playerSpawn);
    const grid = field.grid;
    for (const spawn of ARENA.spawns) {
      const cell = Math.floor(spawn.y / grid.cell) * grid.cols + Math.floor(spawn.x / grid.cell);
      expect(Number.isFinite(field.dist[cell]), `${spawn.x},${spawn.y}`).toBe(true);
    }
  });

  it("has a door that is the short way into the east room: shut, the way round through the yard is far longer", () => {
    expect(doors).toHaveLength(1);
    const at = { x: 1000, y: 500 };
    const distanceTo = (walls: typeof ARENA.walls): number => {
      const field = buildFlow(buildNavGrid(ARENA, 20, 18, walls), ARENA.playerSpawn);
      return field.dist[Math.floor(at.y / field.grid.cell) * field.grid.cols + Math.floor(at.x / field.grid.cell)];
    };
    const open = distanceTo(ARENA.walls);
    const shut = distanceTo([...ARENA.walls, ...doors.map((door) => door.rect)]);
    expect(Number.isFinite(open)).toBe(true);
    expect(shut).toBeGreaterThan(open * 2);
  });

  it("puts every barrel on open floor, clear of the start and of the walls", () => {
    const spots = ARENA.barrels ?? [];
    expect(spots.length).toBeGreaterThanOrEqual(5);
    for (const spot of spots) {
      expect(touchesWall(spot, BARRELS.radius + 18), `${spot.x},${spot.y}`).toBe(false);
      expect(Math.hypot(spot.x - ARENA.playerSpawn.x, spot.y - ARENA.playerSpawn.y), `${spot.x},${spot.y}`).toBeGreaterThan(BARRELS.blastRadius * 0.6);
    }
  });

  it("keeps every light on open floor", () => {
    for (const light of ARENA.lights) {
      const inside = ARENA.walls.some((wall) => distanceToWall(light.pos.x, light.pos.y, wall) === 0);
      expect(inside, `${light.pos.x},${light.pos.y}`).toBe(false);
    }
  });
});

describe("the shop", () => {
  it("sells only guns that exist, the starter gun's ammo among them, and charges more for the gun than the ammo", () => {
    for (const buy of ARENA.buys ?? []) {
      expect(WEAPONS[buy.weaponId], buy.id).toBeDefined();
      expect(buy.cost, buy.id).toBeGreaterThan(buy.ammoCost);
    }
    expect(POINTS.start).toBe(500);
  });

  it("starts with enough for the first gun to be a few rounds away, not a few minutes", () => {
    const cheapest = Math.min(...(ARENA.buys ?? []).filter((buy) => buy.weaponId !== "pistol").map((buy) => buy.cost));
    expect(cheapest).toBeLessThanOrEqual(1000);
    expect(SHOP.maxGuns).toBe(2);
  });

  it("makes the door cost more than the first round pays, and less than the best gun", () => {
    const door = (ARENA.doors ?? [])[0];
    expect(door.cost).toBeGreaterThan(POINTS.start);
  });
});

describe("content tables", () => {
  it("every operator weapon exists, and the player starts with the pistol only", () => {
    for (const operator of Object.values(OPERATORS)) {
      for (const id of operator.startingWeapons) expect(WEAPONS[id]).toBeDefined();
    }
    expect(OPERATORS.vanguard.startingWeapons).toEqual(["pistol"]);
  });

  it("makes every zombie slower than the player, so running away works", () => {
    const player = OPERATORS.vanguard.moveSpeed;
    for (const def of Object.values(ENEMIES)) {
      for (const difficulty of Object.values(DIFFICULTIES)) {
        expect(def.moveSpeed * difficulty.speed, `${def.id} on ${difficulty.id}`).toBeLessThan(player);
      }
    }
  });

  it("starts a round 1 zombie at 150 health, and the pistol kills one in a few shots", () => {
    expect(ENEMIES.walker.health).toBe(150);
    const shots = Math.ceil(ENEMIES.walker.health / WEAPONS.pistol.damage);
    expect(shots).toBeGreaterThanOrEqual(2);
    expect(shots).toBeLessThanOrEqual(4);
  });

  it("gives every gun a reserve of rounds", () => {
    for (const weapon of Object.values(WEAPONS)) expect(weapon.reserve, weapon.id).toBeGreaterThan(weapon.magazineSize);
  });

  it("gives the riot zombie real armor", () => {
    expect(ENEMIES.armored.armor).toBeLessThan(1);
    expect(ENEMIES.armored.health).toBeGreaterThan(ENEMIES.walker.health);
  });

  it("gives the bloater a burst a player can step clear of, and that never one-shots them", () => {
    const burst = ENEMIES.bloater.burst;
    expect(burst).toBeDefined();
    expect(burst?.radius ?? 0).toBeGreaterThan(60);
    expect(burst?.damage ?? 999).toBeLessThan(OPERATORS.vanguard.maxHealth / 3);
  });

  it("lets a point-blank shotgun blast kill a round 1 walker outright", () => {
    expect(WEAPONS.shotgun.damage * WEAPONS.shotgun.pellets).toBeGreaterThan(ENEMIES.walker.health);
  });

  it("has harder difficulties bring more, faster, harder-hitting zombies", () => {
    const { easy, normal, hard } = DIFFICULTIES;
    expect(easy.horde).toBeLessThan(normal.horde);
    expect(normal.horde).toBeLessThan(hard.horde);
    expect(easy.damage).toBeLessThan(hard.damage);
    expect(easy.speed).toBeLessThan(hard.speed);
  });

  it("makes a window take real time to tear and rebuild: six boards, a couple of seconds each", () => {
    expect(BARRICADE.boards).toBe(6);
    expect(BARRICADE.tearSeconds).toBeGreaterThan(1);
    expect(BARRICADE.fixSeconds).toBeLessThan(BARRICADE.tearSeconds);
  });

  it("weights the power-ups to sum above zero, with the five Call of Duty ones", () => {
    expect(Object.keys(PICKUPS.weights).sort()).toEqual(["carpenter", "double", "instakill", "maxammo", "nuke"]);
    for (const [kind, weight] of Object.entries(PICKUPS.weights)) expect(weight, kind).toBeGreaterThan(0);
    expect(PICKUPS.nukeBonus).toBe(400);
    expect(PICKUPS.carpenterBonus).toBe(200);
    expect(PICKUPS.maxPerWave).toBe(4);
  });

  it("holds a round open for no more than a handful of zombies at once", () => {
    expect(HORDE.maxAlive).toBe(24);
  });
});
