import { describe, expect, it } from "vitest";
import { WEAPONS } from "./content";
import { weaponAt } from "./weapons";

describe("resolving a gun", () => {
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

  it("throws on a gun that does not exist", () => {
    expect(() => weaponAt("bazooka", 0)).toThrow();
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
});
