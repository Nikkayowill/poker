import { describe, expect, it } from "vitest";
import { PACK, PERKS, PLAIN_LOOK, WEAPONS } from "./content";
import { weaponAt } from "./weapons";

describe("resolving a gun", () => {
  it("leaves a gun as bought alone", () => {
    for (const base of Object.values(WEAPONS)) {
      const held = weaponAt(base.id, 0);
      expect(held).toMatchObject({ id: base.id, name: base.name, damage: base.damage, magazineSize: base.magazineSize, reserve: base.reserve, tier: 0 });
      expect(held.look).toBe(PLAIN_LOOK);
    }
  });

  it("scales damage, magazine and reserve by the upgrade, and renames the gun", () => {
    for (const base of Object.values(WEAPONS)) {
      const up = base.upgrade;
      const held = weaponAt(base.id, 1);
      expect(held.id).toBe(base.id);
      expect(held.tier).toBe(1);
      expect(held.name).toBe(up.name);
      expect(held.damage).toBeCloseTo(base.damage * up.damageMult, 6);
      expect(held.magazineSize).toBe(Math.round(base.magazineSize * up.magazineMult));
      expect(held.reserve).toBe(Math.round(base.reserve * up.reserveMult));
      expect(held.look).toBe(up.look);
    }
  });

  it("leaves a field the upgrade does not mention as it was", () => {
    expect(weaponAt("pistol", 1).fireRate).toBe(WEAPONS.pistol.fireRate);
    expect(weaponAt("pistol", 1).reloadDuration).toBe(WEAPONS.pistol.reloadDuration);
    expect(weaponAt("shotgun", 1).fireRate).toBeGreaterThan(WEAPONS.shotgun.fireRate);
  });

  it("never touches the base table", () => {
    const before = JSON.stringify(WEAPONS);
    weaponAt("smg", 1);
    expect(JSON.stringify(WEAPONS)).toBe(before);
  });

  it("gives the same object each time it is asked", () => {
    expect(weaponAt("smg", 1)).toBe(weaponAt("smg", 1));
  });

  it("throws on a gun that does not exist", () => {
    expect(() => weaponAt("bazooka", 0)).toThrow();
  });
});

describe("what an upgrade is worth", () => {
  it("makes every gun hit 2 to 3 times as hard, with a bigger magazine and reserve", () => {
    for (const base of Object.values(WEAPONS)) {
      expect(base.upgrade.damageMult, base.id).toBeGreaterThanOrEqual(2);
      expect(base.upgrade.damageMult, base.id).toBeLessThanOrEqual(3);
      expect(base.upgrade.magazineMult, base.id).toBeGreaterThan(1);
      expect(base.upgrade.reserveMult, base.id).toBeGreaterThan(1);
    }
  });

  it("makes every gun look and sound different from a plain one, and from each other", () => {
    const colours = new Set<number>();
    for (const base of Object.values(WEAPONS)) {
      const { look, name } = base.upgrade;
      expect(name, base.id).not.toBe(base.name);
      expect(look.projectile, base.id).not.toBe(PLAIN_LOOK.projectile);
      expect(look.flash, base.id).not.toBe(PLAIN_LOOK.flash);
      expect(look.shotRate, base.id).not.toBe(1);
      colours.add(look.projectile);
    }
    expect(colours.size).toBe(Object.keys(WEAPONS).length);
  });

  it("keeps the shotgun's magazine tight even upgraded", () => {
    expect(weaponAt("shotgun", 1).magazineSize).toBeLessThanOrEqual(10);
  });

  it("costs 5000 points at the machine", () => {
    expect(PACK.cost).toBe(5000);
  });
});

describe("perks on a gun", () => {
  it("halve the reload with Speed Reload and speed the fire by a third with Double Tap, on any gun", () => {
    for (const base of Object.values(WEAPONS)) {
      for (const tier of [0, 1]) {
        const plain = weaponAt(base.id, tier);
        expect(weaponAt(base.id, tier, ["reload"]).reloadDuration).toBeCloseTo(plain.reloadDuration * 0.5, 6);
        expect(weaponAt(base.id, tier, ["tap"]).fireRate).toBeCloseTo(plain.fireRate * (4 / 3), 6);
        expect(weaponAt(base.id, tier, ["health"])).toMatchObject({ fireRate: plain.fireRate, reloadDuration: plain.reloadDuration });
      }
    }
  });

  it("stack, in any order, without touching damage or ammo", () => {
    const both = weaponAt("smg", 1, ["tap", "reload"]);
    expect(weaponAt("smg", 1, ["reload", "tap"])).toBe(both);
    expect(both.damage).toBe(weaponAt("smg", 1).damage);
    expect(both.magazineSize).toBe(weaponAt("smg", 1).magazineSize);
  });

  it("are the Call of Duty prices: Double Tap 2000, Health Boost 2500, Speed Reload 3000", () => {
    expect([PERKS.tap.cost, PERKS.health.cost, PERKS.reload.cost]).toEqual([2000, 2500, 3000]);
    expect(PERKS.health.maxHealthMult).toBe(2);
    expect(PERKS.reload.reloadMult).toBe(0.5);
    expect(PERKS.tap.fireRateMult).toBeCloseTo(1.333, 2);
  });
});
