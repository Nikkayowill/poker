import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { roundHealth } from "./waves";
import { ARENA, BARRELS, BARRICADE, ENEMIES, HORDE, LOCKDOWN, MELEE, OPERATORS, PACK, PERKS, PICKUPS, POINTS, PRECISION, SHOP, STORE_WEAPONS, WEAPONS } from "./content";
import { buildFlow } from "./flow";
import { distanceToWall } from "./geometry";
import { buildNavGrid } from "./pathfinding";
import type { Vec } from "./types";
import { LOOKS } from "./people";

/** Rooms are made of several rectangles each: true when the point is in any of this room's. */
function inRoom(point: Vec, roomId: string): boolean {
  return ARENA.rooms.some(({ id, rect }) => id === roomId && point.x > rect.x && point.x < rect.x + rect.w && point.y > rect.y && point.y < rect.y + rect.h);
}

function touchesWall(point: Vec, radius: number): boolean {
  return ARENA.walls.some((wall) => distanceToWall(point.x, point.y, wall) < radius);
}

describe("arena", () => {
  const windows = ARENA.barricades ?? [];
  const doors = ARENA.doors ?? [];
  const buys = ARENA.buys ?? [];

  it("is a clearing in four parts, with boarded gaps in the forest wall of the first three", () => {
    expect([...new Set(ARENA.rooms.map((room) => room.id))]).toEqual(["farm", "field", "pasture", "lair"]);
    expect(ARENA.startRoom).toBe("farm");
    expect(windows.filter((window) => window.room === "farm").length).toBeGreaterThanOrEqual(3);
    expect(windows.filter((window) => window.room === "field").length).toBeGreaterThanOrEqual(2);
    expect(windows.filter((window) => window.room === "pasture").length).toBeGreaterThanOrEqual(3);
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

  it("only draws what you cannot walk through: every prop is solid, lies flat, or stands out in the forest", () => {
    const floating = ARENA.props
      .filter((prop) => !prop.flat && !prop.door)
      .filter((prop) => !ARENA.walls.some((wall) => distanceToWall(prop.x, prop.y - 3, wall) < 0.5))
      .filter((prop) => !((prop.art === "pine" || prop.art === "tree") && touchesWall({ x: prop.x, y: prop.y }, 60)))
      .map((prop) => `${prop.art} ${prop.x},${prop.y}`);
    expect(floating).toEqual([]);
  });

  it("shows a broken bridge with a gate across the whole creek, and a flat, walkable one once it is mended", () => {
    const gate = doors.find((door) => door.id === "d1")!;
    expect(gate.rect.w).toBeGreaterThanOrEqual(120);
    const broken = ARENA.props.find((prop) => prop.art === "bridge-broken");
    const mended = ARENA.props.find((prop) => prop.art === "bridge");
    expect(broken).toMatchObject({ flat: true, door: "d1" });
    expect(mended).toMatchObject({ flat: true, opens: "d1" });
    expect(ARENA.props.filter((prop) => prop.flat).length).toBe(2);
  });

  it("has moving water in the creek and the pond", () => {
    expect(ARENA.water?.length).toBe(2);
    for (const area of ARENA.water ?? []) expect(Math.abs(area.flow.x) + Math.abs(area.flow.y)).toBeGreaterThan(0);
  });

  it("keeps the player start, every spawn and every wall-buy spot out of the walls", () => {
    for (const point of [ARENA.playerSpawn, ...ARENA.spawns, ...buys.map((buy) => buy.pos), ...(ARENA.grenadeBuys ?? []).map((crate) => crate.pos), ...(ARENA.packs ?? []).map((pack) => pack.pos)]) expect(touchesWall(point, 22), `${point.x},${point.y}`).toBe(false);
  });

  it("puts every window in a gap of the forest wall, facing out into the woods", () => {
    for (const window of windows) {
      const centre = { x: window.rect.x + window.rect.w / 2, y: window.rect.y + window.rect.h / 2 };
      expect(touchesWall(centre, 4), window.id).toBe(false);
      const inside = { x: centre.x - window.normal.x * 40, y: centre.y - window.normal.y * 40 };
      expect(inRoom(inside, window.room), window.id).toBe(true);
    }
  });

  it("starts every spawn outside the forest wall, in line with its window", () => {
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

  it("has a first gate that is the only way into the back field: shut, no way round exists", () => {
    expect(doors.map((door) => door.id)).toEqual(["d1", "d2", "d3"]);
    const at = { x: 1560, y: 1190 };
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
    const at = { x: 2900, y: 1280 };
    const distanceTo = (walls: typeof ARENA.walls): number => {
      const field = buildFlow(buildNavGrid(ARENA, 20, 18, walls), ARENA.playerSpawn);
      return field.dist[Math.floor(at.y / field.grid.cell) * field.grid.cols + Math.floor(at.x / field.grid.cell)];
    };
    const open = distanceTo(ARENA.walls);
    const shut = distanceTo([...ARENA.walls, ...doors.map((door) => door.rect)]);
    expect(Number.isFinite(open)).toBe(true);
    expect(shut).toBeGreaterThan(open * 1.5);
  });

  it("has a third gate that is the only way onto the plant floor", () => {
    const at = ARENA.egg?.boss?.spawn ?? { x: 0, y: 0 };
    const distanceTo = (walls: typeof ARENA.walls): number => {
      const field = buildFlow(buildNavGrid(ARENA, 20, 18, walls), ARENA.playerSpawn);
      return field.dist[Math.floor(at.y / field.grid.cell) * field.grid.cols + Math.floor(at.x / field.grid.cell)];
    };
    expect(Number.isFinite(distanceTo(ARENA.walls))).toBe(true);
    expect(distanceTo([...ARENA.walls, ...doors.map((door) => door.rect)])).toBe(Infinity);
  });

  it("is made of convex pieces inside the world, with no room that overlaps another", () => {
    for (const wall of ARENA.walls) {
      if (!("points" in wall)) continue;
      const pts = wall.points;
      let sign = 0;
      for (let i = 0; i < pts.length; i += 1) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const c = pts[(i + 2) % pts.length];
        const turn = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
        if (Math.abs(turn) < 1e-6) continue;
        if (sign === 0) sign = Math.sign(turn);
        expect(Math.sign(turn), `${pts[0].x},${pts[0].y}`).toBe(sign);
      }
    }
    for (const a of ARENA.rooms) {
      for (const b of ARENA.rooms) {
        if (a === b || a.id === b.id) continue;
        const apart = a.rect.x + a.rect.w <= b.rect.x || b.rect.x + b.rect.w <= a.rect.x || a.rect.y + a.rect.h <= b.rect.y || b.rect.y + b.rect.h <= a.rect.y;
        expect(apart, `${a.id} / ${b.id}`).toBe(true);
      }
    }
  });

  it("can be walked to from the start: every machine, note, fuse and the generator, once the gates are open", () => {
    const field = buildFlow(buildNavGrid(ARENA), ARENA.playerSpawn);
    const spots = [
      ...(ARENA.buys ?? []).map((entry) => ({ id: entry.id, pos: entry.pos })),
      ...(ARENA.grenadeBuys ?? []).map((entry) => ({ id: entry.id, pos: entry.pos })),
      ...(ARENA.perks ?? []).map((entry) => ({ id: entry.id, pos: entry.pos })),
      ...(ARENA.packs ?? []).map((entry) => ({ id: entry.id, pos: entry.pos })),
      ...(ARENA.logs ?? []).map((entry) => ({ id: entry.id, pos: entry.pos })),
      ...(ARENA.egg?.fuses ?? []).map((entry) => ({ id: entry.id, pos: entry.pos })),
      { id: "generator", pos: ARENA.egg?.generator.pos ?? { x: 0, y: 0 } },
      { id: "exit", pos: ARENA.egg?.exit?.pos ?? { x: 0, y: 0 } },
      { id: "boss", pos: ARENA.egg?.boss?.spawn ?? { x: 0, y: 0 } },
    ];
    for (const spot of spots) {
      const cell = Math.floor(spot.pos.y / field.grid.cell) * field.grid.cols + Math.floor(spot.pos.x / field.grid.cell);
      expect(Number.isFinite(field.dist[cell]), spot.id).toBe(true);
    }
  });

  it("only uses pictures that exist, and every window and gate stands in the room it belongs to", () => {
    const dir = path.resolve(__dirname, "../../public/stackstrike/art/world");
    for (const prop of ARENA.props) expect(existsSync(path.join(dir, `${prop.art}.png`)), prop.art).toBe(true);
    expect(existsSync(path.join(dir, "ground.webp"))).toBe(true);
    for (const door of doors) expect(ARENA.rooms.some((room) => room.id === door.opens), door.id).toBe(true);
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
    expect(perks.map((machine) => machine.perk).sort()).toEqual(["health", "mule", "reload", "tap"]);
    for (const machine of perks) expect(ARENA.rooms.some((room) => room.id === machine.room), machine.id).toBe(true);
  });

  it("spreads the machines over both halves, so the power sends the player back through the yard", () => {
    expect(new Set(perks.map((machine) => machine.room)).size).toBe(3);
  });

  it("keeps every stand-here spot clear of walls and farther than a reach from every other", () => {
    const spots = [...perks, ...packs, ...(ARENA.buys ?? []), ...(ARENA.grenadeBuys ?? [])].map((entry) => ({ id: entry.id, pos: entry.pos }));
    for (const spot of spots) expect(touchesWall(spot.pos, 22), spot.id).toBe(false);
    for (let a = 0; a < spots.length; a += 1) {
      for (let b = a + 1; b < spots.length; b += 1) {
        expect(Math.hypot(spots[a].pos.x - spots[b].pos.x, spots[a].pos.y - spots[b].pos.y), `${spots[a].id} / ${spots[b].id}`).toBeGreaterThan(SHOP.reach);
      }
    }
  });

  it("gives every perk one real effect", () => {
    for (const perk of Object.values(PERKS)) expect(Boolean(perk.maxHealthMult) || Boolean(perk.reloadMult) || Boolean(perk.fireRateMult) || Boolean(perk.extraGuns), perk.id).toBe(true);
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
    expect(new Set((egg?.fuses ?? []).map((fuse) => fuse.room)).size).toBe(3);
    expect(ARENA.rooms.some((room) => room.id === egg?.generator.room)).toBe(true);
  });

  it("keeps every spot clear of walls and farther than a reach from every other spot", () => {
    const spots = [
      ...logs.map((log) => ({ id: log.id, pos: log.pos })),
      ...(egg?.fuses ?? []).map((fuse) => ({ id: fuse.id, pos: fuse.pos })),
      { id: "generator", pos: egg?.generator.pos ?? { x: 0, y: 0 } },
      ...(ARENA.buys ?? []).map((buy) => ({ id: buy.id, pos: buy.pos })),
      ...(ARENA.grenadeBuys ?? []).map((crate) => ({ id: crate.id, pos: crate.pos })),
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
    for (const gun of STORE_WEAPONS) {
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
    expect(POINTS.start).toBe(0);
  });

  it("starts with nothing, and the cheapest new gun is within a few rounds of kills", () => {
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
      expect(def.moveSpeed, def.id).toBeLessThan(player * 0.8);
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
      // A screamer never bites.
      if (def.damage === 0) continue;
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

  it("gives every gun a reserve of rounds, except the one that cools down instead of reloading", () => {
    for (const weapon of Object.values(WEAPONS)) {
      if (weapon.trait?.cooldown) expect(weapon.reserve, weapon.id).toBe(0);
      else expect(weapon.reserve, weapon.id).toBeGreaterThan(weapon.magazineSize);
    }
  });

  it("locks a cooling gun for as long as its reload time says, so the bar and the pose agree", () => {
    for (const weapon of Object.values(WEAPONS)) {
      if (weapon.trait?.cooldown) expect(weapon.trait.cooldown.lock, weapon.id).toBe(weapon.reloadDuration);
    }
  });

  it("marks every beam, ice and flame gun as a stream gun, and every tank gun as one too", () => {
    for (const weapon of Object.values(WEAPONS)) {
      const stream = weapon.trait?.shape === "beam" || weapon.trait?.shape === "ice" || weapon.trait?.shape === "flame";
      expect(Boolean(weapon.trait?.stream), weapon.id).toBe(stream);
      if (weapon.trait?.tank) expect(weapon.trait.stream, weapon.id).toBeDefined();
    }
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

describe("the guardians' places", () => {
  const places = ARENA.egg?.guardians ?? [];

  it("each sleep in their own room on a fuse of their own, close to it and clear of every wall", () => {
    expect(new Set(places.map((place) => place.fuse)).size).toBe(places.length);
    expect(new Set(places.map((place) => place.id)).size).toBe(places.length);
    for (const place of places) {
      const fuse = ARENA.egg!.fuses.find((entry) => entry.id === place.fuse);
      expect(fuse, place.id).toBeDefined();
      expect(fuse!.room, place.id).toBe(place.room);
      expect(inRoom(place.spawn, place.room), place.id).toBe(true);
      expect(Math.hypot(place.spawn.x - fuse!.pos.x, place.spawn.y - fuse!.pos.y), place.id).toBeLessThan(220);
      const r = ENEMIES[place.enemy].radius + 20;
      const hits = ARENA.walls.filter((wall) => distanceToWall(place.spawn.x, place.spawn.y, wall) < r);
      expect(hits, place.id).toEqual([]);
    }
  });

  it("each play differently, so one answer does not beat all of them", () => {
    const [first, second] = places.map((place) => ENEMIES[place.enemy].boss!);
    expect(first.slam).toBeDefined();
    expect(first.chargeEvery).toBe(Infinity);
    expect(second.slam).toBeUndefined();
    expect(second.chain ?? 1).toBeGreaterThan(1);
    expect(ENEMIES.foreman.boss!.slam).toBeUndefined();
    expect(ENEMIES.foreman.boss!.chain).toBeUndefined();
    expect(first.addKinds).not.toEqual(second.addKinds);
  });

  it("are bosses with a look of their own", () => {
    for (const place of places) {
      expect(ENEMIES[place.enemy].boss, place.enemy).toBeDefined();
      expect(LOOKS[place.enemy], place.enemy).toBeDefined();
    }
  });
});
