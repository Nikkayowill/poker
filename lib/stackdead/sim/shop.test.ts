import { describe, expect, it } from "vitest";
import { ENEMIES, PACK, PERKS, PICKUPS, POINTS, SHOP, WEAPONS } from "../content";
import { createState, currentWeapon, heldWeapon, interactionFor, NO_INPUT, step, STEP_SECONDS } from ".";
import type { SimState } from "../types";
import { field, house, run, zombie, noWaves, aimAt, press } from "./test-kit";

describe("points", () => {
  it("pays 10 for a hit that does not kill and the zombie's score for the kill", () => {
    const state = createState(6, field());
    zombie(state, "walker", 400, 100);
    const aim = aimAt(state, 400, 100);
    for (let i = 0; i < 60 * 3 && state.kills === 0; i += 1) step(state, [{ ...NO_INPUT, aim, fire: true }]);
    const shots = Math.ceil(ENEMIES.walker.health / WEAPONS.pistol.damage);
    expect(state.shotsHit).toBe(shots);
    expect(state.score).toBe(POINTS.hit * (shots - 1) + ENEMIES.walker.score);
    expect(state.players[0].points).toBe(POINTS.start + state.score);
  });

  it("doubles everything earned while Double Points lasts", () => {
    const state = createState(7, field());
    state.pickups.push({ id: 500, kind: "double", pos: { ...state.players[0].pos }, left: 10 });
    step(state, [NO_INPUT]);
    expect(state.doubleLeft).toBe(PICKUPS.doubleSeconds - STEP_SECONDS * 0);
    zombie(state, "walker", 400, 100);
    const aim = aimAt(state, 400, 100);
    for (let i = 0; i < 60 * 3 && state.kills === 0; i += 1) step(state, [{ ...NO_INPUT, aim, fire: true }]);
    const shots = Math.ceil(ENEMIES.walker.health / WEAPONS.pistol.damage);
    expect(state.score).toBe(2 * (POINTS.hit * (shots - 1) + ENEMIES.walker.score));
  });

  it("stops Double Points when its time is up", () => {
    const state = noWaves(createState(8, field()));
    state.doubleLeft = 1;
    run(state, 1.5);
    expect(state.doubleLeft).toBe(0);
  });
});

describe("the shop", () => {
  const shopper = (points: number): SimState => {
    const state = noWaves(createState(30, house()));
    state.players[0].points = points;
    state.players[0].pos = { x: 500, y: 560 };
    return state;
  };

  it("sells a gun off the wall: it costs points, comes with a full magazine and reserve, and goes in hand", () => {
    const state = shopper(1000);
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "gun", cost: 1000, affordable: true });
    step(state, [press]);
    expect(state.players[0].points).toBe(0);
    expect(state.players[0].weaponIds).toEqual(["pistol", "smg"]);
    expect(currentWeapon(state.players[0]).id).toBe("smg");
    expect(state.players[0].ammo[1]).toBe(WEAPONS.smg.magazineSize);
    expect(state.players[0].reserve[1]).toBe(WEAPONS.smg.reserve);
    expect(state.events.some((event) => event.type === "buy")).toBe(true);
  });

  it("will not sell what you cannot afford", () => {
    const state = shopper(999);
    step(state, [press]);
    expect(state.players[0].points).toBe(999);
    expect(state.players[0].weaponIds).toEqual(["pistol"]);
    expect(state.events.some((event) => event.type === "denied")).toBe(true);
  });

  it("charges once per press, not for every step the button is held", () => {
    const state = shopper(2000);
    run(state, 1, press);
    expect(state.players[0].points).toBe(1000);
  });

  it("sells ammo for a gun you already carry, at the ammo price", () => {
    const state = shopper(1500);
    step(state, [press]);
    step(state, [NO_INPUT]);
    state.players[0].ammo[1] = 3;
    state.players[0].reserve[1] = 10;
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "ammo", cost: 500 });
    step(state, [press]);
    expect(state.players[0].points).toBe(0);
    expect(state.players[0].ammo[1]).toBe(WEAPONS.smg.magazineSize);
    expect(state.players[0].reserve[1]).toBe(WEAPONS.smg.reserve);
  });

  it("does not sell ammo for a gun that is already full", () => {
    const state = shopper(1500);
    step(state, [press]);
    step(state, [NO_INPUT]);
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "ammo", affordable: false });
  });

  it("swaps the gun in hand when a third is bought", () => {
    const arena = house({
      buys: [
        { id: "b-smg", weaponId: "smg", pos: { x: 500, y: 580 }, face: { x: 500, y: 676 }, cost: 1000, ammoCost: 500, room: "in" },
        { id: "b-shotgun", weaponId: "shotgun", pos: { x: 400, y: 580 }, face: { x: 400, y: 676 }, cost: 1500, ammoCost: 750, room: "in" },
      ],
    });
    const state = noWaves(createState(31, arena));
    state.players[0].points = 5000;
    state.players[0].pos = { x: 500, y: 570 };
    step(state, [press]);
    step(state, [NO_INPUT]);
    state.players[0].pos = { x: 400, y: 570 };
    step(state, [press]);
    expect(state.players[0].weaponIds).toHaveLength(SHOP.maxGuns);
    expect(state.players[0].weaponIds).toEqual(["pistol", "shotgun"].length === SHOP.maxGuns ? ["pistol", "shotgun"] : []);
    expect(currentWeapon(state.players[0]).id).toBe("shotgun");
  });
});

describe("turning a purchase down", () => {
  it("does not blame points when the gun is already full", () => {
    const state = noWaves(createState(3, field({ buys: [{ id: "b", weaponId: "pistol", cost: 500, ammoCost: 250, pos: { x: 100, y: 100 }, face: { x: 100, y: 100 }, room: "start" }] })));
    state.players[0].points = 10000;
    step(state, [press]);
    expect(state.events).toContainEqual({ type: "denied", player: 0, reason: "full" });
  });
});

describe("Chop Shop", () => {
  const machine = { id: "pap", pos: { x: 500, y: 540 }, face: { x: 500, y: 676 }, cost: PACK.cost, room: "in" };
  const packer = (points: number): SimState => {
    const state = noWaves(createState(40, house({ packs: [machine] })));
    state.players[0].points = points;
    return state;
  };

  it("offers to upgrade the gun in hand, for 5000", () => {
    const state = packer(PACK.cost);
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "pack", cost: PACK.cost, affordable: true });
  });

  it("turns a pauper away and leaves the gun alone", () => {
    const state = packer(PACK.cost - 1);
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "pack", affordable: false });
    step(state, [press]);
    expect(state.players[0].points).toBe(PACK.cost - 1);
    expect(currentWeapon(state.players[0]).tier).toBe(0);
    expect(state.events.some((event) => event.type === "denied")).toBe(true);
  });

  it("charges the price, upgrades the gun, renames it and fills the bigger magazine and reserve", () => {
    const state = packer(PACK.cost + 120);
    state.players[0].ammo[0] = 2;
    state.players[0].reserve[0] = 3;
    step(state, [press]);
    expect(state.players[0].points).toBe(120);
    const held = currentWeapon(state.players[0]);
    expect(held.tier).toBe(1);
    expect(held.name).toBe(WEAPONS.pistol.upgrade.name);
    expect(held.damage).toBe(WEAPONS.pistol.damage * WEAPONS.pistol.upgrade.damageMult);
    expect(state.players[0].ammo[0]).toBe(held.magazineSize);
    expect(state.players[0].reserve[0]).toBe(held.reserve);
    expect(held.magazineSize).toBeGreaterThan(WEAPONS.pistol.magazineSize);
    expect(state.events.some((event) => event.type === "pack")).toBe(true);
  });

  it("only upgrades the gun in hand, and a gun only once", () => {
    const state = packer(PACK.cost * 3);
    state.players[0].weaponIds = ["pistol", "smg"];
    state.players[0].tiers = [0, 0];
    state.players[0].ammo = [10, 40];
    state.players[0].reserve = [100, 240];
    state.players[0].weaponIndex = 1;
    step(state, [press]);
    expect(state.players[0].tiers).toEqual([0, 1]);
    run(state, 0.1);
    expect(interactionFor(state, state.players[0])).toBeNull();
    step(state, [press]);
    expect(state.players[0].points).toBe(PACK.cost * 2);
    state.players[0].weaponIndex = 0;
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "pack" });
  });

  it("fires harder bullets, drawn in the upgrade's colour", () => {
    const state = packer(PACK.cost);
    step(state, [press]);
    run(state, 0.3);
    step(state, [{ ...NO_INPUT, fire: true }]);
    const shot = state.projectiles[0];
    expect(shot.damage).toBe(currentWeapon(state.players[0]).damage);
    expect(shot.tint).toBe(WEAPONS.pistol.upgrade.look.projectile);
  });

  it("charges double at a wall for ammo for an upgraded gun, and fills to its bigger size", () => {
    const state = noWaves(createState(41, house({ packs: [machine] }), ["smg"]));
    state.players[0].tiers[0] = 1;
    state.players[0].ammo[0] = 0;
    state.players[0].reserve[0] = 0;
    state.players[0].points = 10_000;
    state.players[0].pos = { x: 500, y: 590 };
    const buy = house().buys?.[0];
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "ammo", cost: Math.round((buy?.ammoCost ?? 0) * WEAPONS.smg.upgrade.ammoCostMult) });
    step(state, [press]);
    expect(state.players[0].ammo[0]).toBe(heldWeapon(state.players[0], 0).magazineSize);
    expect(state.players[0].reserve[0]).toBe(heldWeapon(state.players[0], 0).reserve);
    expect(state.players[0].points).toBe(10_000 - Math.round((buy?.ammoCost ?? 0) * WEAPONS.smg.upgrade.ammoCostMult));
  });

  it("fills an upgraded gun to its bigger size on Max Ammo", () => {
    const state = packer(PACK.cost);
    step(state, [press]);
    state.players[0].ammo[0] = 0;
    state.players[0].reserve[0] = 0;
    state.pickups.push({ id: 700, kind: "maxammo", pos: { ...state.players[0].pos }, left: 10 });
    step(state, [NO_INPUT]);
    expect(state.players[0].ammo[0]).toBe(currentWeapon(state.players[0]).magazineSize);
    expect(state.players[0].reserve[0]).toBe(currentWeapon(state.players[0]).reserve);
  });

  it("gives a freshly bought gun no upgrade, even in the slot an upgraded one stood in", () => {
    const state = noWaves(createState(42, house({ packs: [machine] })));
    state.players[0].weaponIds = ["pistol", "pistol"];
    state.players[0].tiers = [0, 1];
    state.players[0].ammo = [10, 10];
    state.players[0].reserve = [100, 100];
    state.players[0].weaponIndex = 1;
    state.players[0].points = 1000;
    state.players[0].pos = { x: 500, y: 590 };
    step(state, [press]);
    expect(state.players[0].weaponIds[1]).toBe("smg");
    expect(state.players[0].tiers[1]).toBe(0);
  });

  it("is only there for a player who can reach its room", () => {
    const state = noWaves(createState(43, house({ packs: [{ ...machine, room: "elsewhere" }] })));
    state.players[0].points = PACK.cost;
    expect(interactionFor(state, state.players[0])).toBeNull();
  });
});

describe("power and perks", () => {
  const egg = {
    fuses: [
      { id: "f1", pos: { x: 360, y: 340 }, room: "in" },
      { id: "f2", pos: { x: 640, y: 340 }, room: "in" },
      { id: "f3", pos: { x: 360, y: 400 }, room: "in" },
    ],
    generator: { pos: { x: 640, y: 400 }, face: { x: 676, y: 400 }, room: "in" },
  };
  const perkAt = (id: string, perk: "health" | "reload" | "tap", x: number) => ({ id, perk, pos: { x, y: 600 }, face: { x, y: 676 }, room: "in" });
  const map = () =>
    house({
      egg,
      perks: [perkAt("p-health", "health", 400), perkAt("p-reload", "reload", 500), perkAt("p-tap", "tap", 600)],
      packs: [{ id: "pap", pos: { x: 500, y: 520 }, face: { x: 500, y: 676 }, cost: PACK.cost, room: "in" }],
    });
  const at = (x: number, y: number, points = 10_000): SimState => {
    const state = noWaves(createState(50, map()));
    state.players[0].points = points;
    state.players[0].pos = { x, y };
    return state;
  };
  const grab = (state: SimState, ids: string[]): void => {
    for (const id of ids) {
      state.players[0].pos = { ...egg.fuses.find((fuse) => fuse.id === id)!.pos };
      step(state, [press]);
      step(state, [NO_INPUT]);
    }
  };
  const feedGenerator = (state: SimState): void => {
    state.players[0].pos = { ...egg.generator.pos };
    step(state, [press]);
  };

  it("starts dead on a map with a generator, and running on one without", () => {
    expect(createState(1, map()).power).toBe(false);
    expect(createState(1, house()).power).toBe(true);
  });

  it("has no switch to throw: a player with the points and no fuses cannot wake anything", () => {
    const state = at(500, 440, 1e6);
    for (let x = 340; x <= 660; x += 40) {
      state.players[0].pos = { x, y: 440 };
      step(state, [press]);
      step(state, [NO_INPUT]);
    }
    expect(state.power).toBe(false);
    expect(state.egg.stage).toBe("hunting");
  });

  it("will not run the generator with two of the three fuses, however many points there are", () => {
    const state = at(500, 440, 1e6);
    grab(state, ["f1", "f2"]);
    feedGenerator(state);
    expect(state.power).toBe(false);
    expect(state.egg.stage).toBe("hunting");
    expect(state.events.some((event) => event.type === "denied" && event.reason === "fuses")).toBe(true);
    for (const [x, y] of [[500, 600], [500, 520]]) {
      state.players[0].pos = { x, y };
      expect(interactionFor(state, state.players[0])).toMatchObject({ locked: "power" });
    }
  });

  it("gives the machines power when the third fuse goes in, and only then", () => {
    const state = at(500, 440);
    grab(state, ["f1", "f2", "f3"]);
    expect(state.power).toBe(false);
    feedGenerator(state);
    expect(state.power).toBe(true);
    expect(state.egg.stage).toBe("lockdown");
    expect(state.players[0].points).toBe(10_000);
    expect(state.events.some((event) => event.type === "power")).toBe(true);
    state.players[0].pos = { x: 400, y: 600 };
    run(state, 0.1);
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "perk", label: PERKS.health.name });
  });

  it("keeps every machine but Health Boost dead until then: nothing is sold, and nothing is charged", () => {
    for (const [x, y, kind] of [[500, 600, "perk"], [600, 600, "perk"], [500, 520, "pack"]] as const) {
      const state = at(x, y);
      expect(interactionFor(state, state.players[0]), kind).toMatchObject({ kind, label: "Needs power", affordable: false, locked: "power" });
      step(state, [press]);
      expect(state.players[0].points).toBe(10_000);
      expect(state.players[0].perks).toEqual([]);
      expect(state.players[0].tiers).toEqual([0]);
      expect(state.events.some((event) => event.type === "denied" && event.reason === "power")).toBe(true);
    }
  });

  it("sells Health Boost before the generator is on, for 15000, and still holds the other perks until it is on", () => {
    const state = at(400, 600);
    expect(state.power).toBe(false);
    // The early price is high: ten thousand is not enough, at any round.
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "perk", cost: PERKS.health.earlyCost, affordable: false });
    step(state, [press]);
    expect(state.players[0].perks).toEqual([]);
    expect(state.players[0].points).toBe(10_000);
    run(state, 0.1);
    state.players[0].points = 20_000;
    step(state, [press]);
    expect(state.players[0].perks).toEqual(["health"]);
    expect(state.players[0].points).toBe(20_000 - PERKS.health.earlyCost!);
    run(state, 0.1);
    state.players[0].pos = { x: 500, y: 600 };
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "perk", affordable: false, locked: "power" });
    state.players[0].pos = { x: 600, y: 600 };
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "perk", affordable: false, locked: "power" });
  });

  it("sells Health Boost: it costs 2500, doubles the health and fills it, and is sold once", () => {
    const state = at(400, 600);
    state.power = true;
    state.players[0].health = 30;
    expect(interactionFor(state, state.players[0])).toMatchObject({ kind: "perk", cost: PERKS.health.cost, affordable: true });
    step(state, [press]);
    expect(state.players[0].points).toBe(10_000 - PERKS.health.cost);
    expect(state.players[0].maxHealth).toBe(200);
    expect(state.players[0].health).toBe(200);
    expect(state.players[0].perks).toEqual(["health"]);
    run(state, 0.1);
    expect(interactionFor(state, state.players[0])).toBeNull();
    step(state, [press]);
    expect(state.players[0].maxHealth).toBe(200);
  });

  it("turns a three-swipe zombie into a five-swipe one with Health Boost", () => {
    const state = at(400, 600);
    state.power = true;
    step(state, [press]);
    const biter = zombie(state, "walker", 400 + state.players[0].radius + ENEMIES.walker.radius + 2, 600);
    biter.cooldown = 0;
    run(state, 3.5);
    expect(state.status).toBe("playing");
    run(state, 1.5);
    expect(state.status).toBe("dead");
  });

  it("makes Speed Reload cut a reload to half", () => {
    const reloadTime = (perks: boolean): number => {
      const state = at(500, 500, 0);
      state.power = true;
      if (perks) state.players[0].perks = ["reload"];
      state.players[0].ammo[0] = 0;
      step(state, [{ ...NO_INPUT, reload: true }]);
      let steps = 0;
      while (state.players[0].reloadLeft > 0 && steps < 600) {
        step(state, [NO_INPUT]);
        steps += 1;
      }
      return steps * STEP_SECONDS;
    };
    expect(reloadTime(true)).toBeCloseTo(reloadTime(false) / 2, 1);
  });

  it("makes Double Tap fire a third faster", () => {
    const shots = (perks: boolean): number => {
      const state = createState(51, field(), ["smg"]);
      noWaves(state);
      if (perks) state.players[0].perks = ["tap"];
      const before = state.shotsFired;
      run(state, 2, { ...NO_INPUT, fire: true });
      return state.shotsFired - before;
    };
    expect(shots(true) / shots(false)).toBeGreaterThan(1.25);
    expect(shots(true) / shots(false)).toBeLessThan(1.42);
  });

  it("keeps a perk when the gun is upgraded or swapped, since it is the player's and not the gun's", () => {
    const state = at(500, 520);
    state.power = true;
    state.players[0].perks = ["tap", "reload"];
    step(state, [press]);
    expect(currentWeapon(state.players[0]).tier).toBe(1);
    expect(currentWeapon(state.players[0]).fireRate).toBeCloseTo(WEAPONS.pistol.fireRate * (4 / 3), 6);
    expect(currentWeapon(state.players[0]).reloadDuration).toBeCloseTo(WEAPONS.pistol.reloadDuration / 2, 6);
  });
});
