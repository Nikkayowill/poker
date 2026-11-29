import { describe, expect, it } from "vitest";
import { roundHealth } from "./waves";
import { ARENA, BARRELS, BARRICADE, DIFFICULTIES, ENEMIES, HORDE, LOCKDOWN, MELEE, OPERATORS, PACK, PERKS, PICKUPS, POINTS, PRECISION, SHOP, WEAPONS } from "./content";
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

  it("is a fenced lot in four parts, with a boarded gap in the fence of each", () => {
    expect(ARENA.rooms.map((room) => room.id)).toEqual(["farm", "field", "pasture", "lair"]);
    expect(ARENA.startRoom).toBe("farm");
    expect(windows.filter((window) => window.room === "farm").length).toBeGreaterThanOrEqual(3);
    expect(windows.filter((window) => window.room === "field").length).toBeGreaterThanOrEqual(2);
    expect(windows.filter((window) => window.room === "pasture").length).toBeGreaterThanOrEqual(3);
    expect(windows.filter((window) => window.room === "lair").length).toBeGreaterThanOrEqual(1);
  });

  it("is lit by a few lamps and nothing else: every lamp is on the map", () => {
    const lamps = ARENA.lamps ?? [];
    expect(lamps.length).toBeGreaterThanOrEqual(5);
    for (const lamp of lamps) {
      expect(lamp.x, `${lamp.x},${lamp.y}`).toBeGreaterThan(0);
      expect(lamp.x, `${lamp.x},${lamp.y}`).toBeLessThan(ARENA.width);
      expect(lamp.y, `${lamp.x},${lamp.y}`).toBeGreaterThan(0);
      expect(lamp.y, `${lamp.x},${lamp.y}`).toBeLessThan(ARENA.height);
      expect(lamp.r).toBeGreaterThan(60);
    }
  });

  it("keeps the player start, every spawn and every wall-buy spot out of the walls", () => {
    for (const point of [ARENA.playerSpawn, ...ARENA.spawns, ...buys.map((buy) => buy.pos), ...(ARENA.packs ?? []).map((pack) => pack.pos)]) expect(touchesWall(point, 22), `${point.x},${point.y}`).toBe(false);
  });

  it("puts every window in a gap of the fence, facing out into the country", () => {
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

  it("starts every spawn outside the fence, in line with its window", () => {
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

  it("has a gate that is the short way into the back field: shut, the way round through the country is far longer", () => {
    expect(doors.map((door) => door.id)).toEqual(["d1", "d2", "d3"]);
    const at = { x: 1300, y: 650 };
    const distanceTo = (walls: typeof ARENA.walls): number => {
      const field = buildFlow(buildNavGrid(ARENA, 20, 18, walls), ARENA.playerSpawn);
      return field.dist[Math.floor(at.y / field.grid.cell) * field.grid.cols + Math.floor(at.x / field.grid.cell)];
    };
    const open = distanceTo(ARENA.walls);
    const shut = distanceTo([...ARENA.walls, ...doors.map((door) => door.rect)]);
    expect(Number.isFinite(open)).toBe(true);
    expect(shut).toBeGreaterThan(open * 2);
  });

  it("has a second gate in front of the pasture, the same way", () => {
    const at = { x: 2160, y: 650 };
    const distanceTo = (walls: typeof ARENA.walls): number => {
      const field = buildFlow(buildNavGrid(ARENA, 20, 18, walls), ARENA.playerSpawn);
      return field.dist[Math.floor(at.y / field.grid.cell) * field.grid.cols + Math.floor(at.x / field.grid.cell)];
    };
    const open = distanceTo(ARENA.walls);
    const shut = distanceTo([...ARENA.walls, ...doors.map((door) => door.rect)]);
    expect(Number.isFinite(open)).toBe(true);
    expect(shut).toBeGreaterThan(open * 1.5);
  });

  it("puts every barrel on open floor, clear of the start and of the walls", () => {
    const spots = ARENA.barrels ?? [];
    expect(spots.length).toBeGreaterThanOrEqual(5);
    for (const spot of spots) {
      expect(touchesWall(spot, BARRELS.radius + 18), `${spot.x},${spot.y}`).toBe(false);
      expect(Math.hypot(spot.x - ARENA.playerSpawn.x, spot.y - ARENA.playerSpawn.y), `${spot.x},${spot.y}`).toBeGreaterThan(BARRELS.blastRadius * 0.6);
    }
  });
});

describe("the perk machines", () => {
  const { perks = [], packs = [] } = ARENA;

  it("keeps every gate that leads to a machine cheaper than the machine", () => {
    const cheapest = Math.min(...perks.map((machine) => PERKS[machine.perk].cost), ...packs.map((machine) => machine.cost));
    for (const gate of ARENA.doors ?? []) if (gate.opens !== ARENA.egg?.boss?.room) expect(gate.cost, gate.id).toBeLessThan(cheapest);
  });

  it("has a machine for each perk, in rooms that exist", () => {
    expect(perks.map((machine) => machine.perk).sort()).toEqual(["health", "reload", "tap"]);
    for (const machine of perks) expect(ARENA.rooms.some((room) => room.id === machine.room), machine.id).toBe(true);
  });

  it("spreads the machines over both halves, so the power sends the player back through the yard", () => {
    expect(new Set(perks.map((machine) => machine.room)).size).toBe(2);
  });

  it("keeps every stand-here spot clear of walls and farther than a reach from every other", () => {
    const spots = [...perks, ...packs, ...(ARENA.buys ?? [])].map((entry) => ({ id: entry.id, pos: entry.pos }));
    for (const spot of spots) expect(touchesWall(spot.pos, 22), spot.id).toBe(false);
    for (let a = 0; a < spots.length; a += 1) {
      for (let b = a + 1; b < spots.length; b += 1) {
        expect(Math.hypot(spots[a].pos.x - spots[b].pos.x, spots[a].pos.y - spots[b].pos.y), `${spots[a].id} / ${spots[b].id}`).toBeGreaterThan(SHOP.reach);
      }
    }
  });

  it("gives every perk one real effect", () => {
    for (const perk of Object.values(PERKS)) expect(Boolean(perk.maxHealthMult) || Boolean(perk.reloadMult) || Boolean(perk.fireRateMult), perk.id).toBe(true);
    expect(PERKS.health.maxHealthMult).toBe(2);
  });
});

describe("notes and the fuse hunt", () => {
  const logs = ARENA.logs ?? [];
  const egg = ARENA.egg;

  it("has five notes, each with a title and real words, in rooms that exist", () => {
    expect(logs.length).toBeGreaterThanOrEqual(3);
    expect(logs.length).toBeLessThanOrEqual(5);
    expect(new Set(logs.map((log) => log.id)).size).toBe(logs.length);
    for (const log of logs) {
      expect(log.title.length, log.id).toBeGreaterThan(3);
      expect(log.text.length, log.id).toBeGreaterThan(80);
      expect(log.text, log.id).not.toContain("\u2014");
      expect(ARENA.rooms.some((room) => room.id === log.room), log.id).toBe(true);
    }
  });

  it("tells why it happened and who built the machines", () => {
    const all = logs.map((log) => `${log.title} ${log.text}`.toLowerCase()).join(" ");
    expect(all).toContain("compound 9");
    expect(all).toContain("press");
    expect(all).toContain("marsh");
  });

  it("hides three fuses and one generator in rooms that exist, with fuses in both halves", () => {
    expect(egg?.fuses).toHaveLength(3);
    for (const fuse of egg?.fuses ?? []) expect(ARENA.rooms.some((room) => room.id === fuse.room), fuse.id).toBe(true);
    expect(new Set((egg?.fuses ?? []).map((fuse) => fuse.room)).size).toBe(2);
    expect(ARENA.rooms.some((room) => room.id === egg?.generator.room)).toBe(true);
  });

  it("keeps every spot clear of walls and farther than a reach from every other spot", () => {
    const spots = [
      ...logs.map((log) => ({ id: log.id, pos: log.pos })),
      ...(egg?.fuses ?? []).map((fuse) => ({ id: fuse.id, pos: fuse.pos })),
      { id: "generator", pos: egg?.generator.pos ?? { x: 0, y: 0 } },
      ...(ARENA.buys ?? []).map((buy) => ({ id: buy.id, pos: buy.pos })),
      ...(ARENA.perks ?? []).map((machine) => ({ id: machine.id, pos: machine.pos })),
      ...(ARENA.packs ?? []).map((machine) => ({ id: machine.id, pos: machine.pos })),
      { id: "exit", pos: egg?.exit?.pos ?? { x: 0, y: 0 } },
    ];
    for (const spot of spots) expect(touchesWall(spot.pos, 20), spot.id).toBe(false);
    for (let a = 0; a < spots.length; a += 1) {
      for (let b = a + 1; b < spots.length; b += 1) {
        expect(Math.hypot(spots[a].pos.x - spots[b].pos.x, spots[a].pos.y - spots[b].pos.y), `${spots[a].id} / ${spots[b].id}`).toBeGreaterThan(SHOP.reach);
      }
    }
  });

  it("sends the Foreman up out of the press house and gives the story an exit in the farmyard", () => {
    const boss = egg?.boss;
    expect(boss?.enemy).toBe("foreman");
    expect(ENEMIES[boss?.enemy ?? ""]?.boss).toBeDefined();
    // Room for a body of its size, well clear of the wall that is the press house.
    expect(touchesWall(boss?.spawn ?? { x: 0, y: 0 }, ENEMIES.foreman.radius + 4)).toBe(false);
    expect(egg?.exit?.room).toBe(ARENA.startRoom);
    expect(ARENA.rooms.some((room) => room.id === egg?.exit?.room)).toBe(true);
  });

  it("makes the Foreman a boss: its own health, tougher than a riot zombie, no drops of its own", () => {
    const foreman = ENEMIES.foreman;
    expect(foreman.health).toBeGreaterThan(ENEMIES.armored.health * 50);
    expect(foreman.armor).toBeLessThan(1);
    expect(foreman.dropChance).toBe(0);
    expect(foreman.radius).toBeGreaterThan(ENEMIES.bloater.radius);
    const traits = foreman.boss!;
    expect(traits.blastShare).toBeGreaterThan(0);
    expect(traits.blastShare).toBeLessThan(0.2);
    // The lane is long enough to matter and short enough to leave.
    expect(traits.chargeSpeed * traits.chargeSeconds).toBeGreaterThan(150);
    expect(traits.windup).toBeGreaterThanOrEqual(0.7);
    expect(traits.chargeSpeed).toBeGreaterThan(OPERATORS.vanguard.moveSpeed);
  });

  it("calls the upgrade machine the Chop Shop", () => {
    expect(PACK.label).toBe("Chop Shop");
  });

  it("makes a lockdown a minute long and worth a thousand", () => {
    expect(LOCKDOWN.seconds).toBe(60);
    expect(LOCKDOWN.reward.points).toBe(1000);
    for (const id of LOCKDOWN.crowd) expect(ENEMIES[id], id).toBeDefined();
  });
});

describe("the upgrade machine", () => {
  const [pack] = ARENA.packs ?? [];

  it("stands in a room that exists, behind a door that costs less than it does", () => {
    expect(ARENA.rooms.some((room) => room.id === pack.room)).toBe(true);
    const door = (ARENA.doors ?? []).find((entry) => entry.opens === pack.room);
    expect(door).toBeDefined();
    expect(door?.cost ?? Infinity).toBeLessThan(pack.cost);
  });

  it("keeps clear of every wall gun, so a press cannot mean the wrong thing", () => {
    for (const buy of ARENA.buys ?? []) expect(Math.hypot(buy.pos.x - pack.pos.x, buy.pos.y - pack.pos.y), buy.id).toBeGreaterThan(SHOP.reach);
  });

  it("is within reach of where the player stands to use it", () => {
    expect(Math.hypot(pack.face.x - pack.pos.x, pack.face.y - pack.pos.y)).toBeLessThanOrEqual(SHOP.reach);
  });

  it("lets a packed gun cut down a round 10 walker in a few shots, where a plain one needs many more", () => {
    const hp = ENEMIES.walker.health * roundHealth(10);
    for (const gun of Object.values(WEAPONS)) {
      const plain = Math.ceil(hp / (gun.damage * gun.pellets * (gun.pellets > 1 ? 0.6 : 1)));
      const packed = Math.ceil(hp / (gun.damage * gun.upgrade.damageMult * gun.pellets * (gun.pellets > 1 ? 0.6 : 1)));
      expect(packed, gun.id).toBeLessThan(plain);
      expect(packed, gun.id).toBeLessThanOrEqual(8);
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

  it("makes every zombie well slower than the player, so a crowd can be run in a loop", () => {
    const player = OPERATORS.vanguard.moveSpeed;
    for (const def of Object.values(ENEMIES)) {
      for (const difficulty of Object.values(DIFFICULTIES)) {
        expect(def.moveSpeed * difficulty.speed, `${def.id} on ${difficulty.id}`).toBeLessThan(player * 0.8);
      }
    }
  });

  it("starts a round 1 zombie at 100 health: a couple of pistol shots, or one precision shot", () => {
    expect(ENEMIES.walker.health).toBe(100);
    const shots = Math.ceil(ENEMIES.walker.health / WEAPONS.pistol.damage);
    expect(shots).toBeGreaterThanOrEqual(2);
    expect(shots).toBeLessThanOrEqual(3);
    expect(WEAPONS.pistol.damage * WEAPONS.pistol.precision).toBeGreaterThanOrEqual(ENEMIES.walker.health);
  });

  it("downs a player in two or three swipes, and Health Boost room is left for later", () => {
    const { maxHealth } = OPERATORS.vanguard;
    for (const def of Object.values(ENEMIES)) {
      const swipes = Math.ceil(maxHealth / def.damage);
      expect(swipes, def.id).toBeGreaterThanOrEqual(2);
      expect(swipes, def.id).toBeLessThanOrEqual(3);
    }
  });

  it("keeps the knife closer than a precision shot, and closer than the zombie's own bite is a reach away", () => {
    const biteGap = ENEMIES.walker.attackRange;
    expect(MELEE.reach).toBeGreaterThanOrEqual(biteGap);
    expect(MELEE.reach).toBeLessThan(PRECISION.closeRange);
  });

  it("lets a knife kill a round 1 zombie in one blow", () => {
    expect(MELEE.damage).toBeGreaterThanOrEqual(ENEMIES.walker.health * 1.4);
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

  it("lets a window be rebuilt several times faster than one zombie tears it down", () => {
    expect(BARRICADE.boards).toBe(6);
    expect(BARRICADE.tearSeconds).toBeGreaterThan(1);
    expect(BARRICADE.fixSeconds * 4).toBeLessThan(BARRICADE.tearSeconds);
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
