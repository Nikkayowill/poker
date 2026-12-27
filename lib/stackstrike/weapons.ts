import { PERKS, PLAIN_LOOK, WEAPONS } from "./content";
import type { HeldWeapon, PerkId, WeaponDefinition } from "./types";

const cache = new Map<string, HeldWeapon>();

export function resolveWeapon(base: WeaponDefinition, tier: number, perks: readonly PerkId[] = []): HeldWeapon {
  const key = `${base.id}:${tier}:${[...perks].sort().join(",")}`;
  const known = cache.get(key);
  if (known) return known;
  const held = withPerks(tier > 0 ? upgraded(base) : { ...base, tier: 0, look: base.look ?? PLAIN_LOOK }, perks);
  cache.set(key, held);
  return held;
}

function withPerks(weapon: HeldWeapon, perks: readonly PerkId[]): HeldWeapon {
  let { fireRate, reloadDuration } = weapon;
  for (const id of perks) {
    fireRate *= PERKS[id].fireRateMult ?? 1;
    reloadDuration *= PERKS[id].reloadMult ?? 1;
  }
  return { ...weapon, fireRate, reloadDuration };
}

export function isSpecial(weapon: WeaponDefinition): boolean {
  return weapon.special === true;
}

function upgraded(base: WeaponDefinition): HeldWeapon {
  const up = base.upgrade;
  return {
    ...base,
    name: up.name,
    tier: 1,
    damage: base.damage * up.damageMult,
    magazineSize: Math.round(base.magazineSize * up.magazineMult),
    reserve: Math.round(base.reserve * up.reserveMult),
    fireRate: base.fireRate * (up.fireRateMult ?? 1),
    reloadDuration: base.reloadDuration * (up.reloadMult ?? 1),
    spread: base.spread * (up.spreadMult ?? 1),
    knockback: base.knockback * (up.knockbackMult ?? 1),
    stagger: base.stagger * (up.staggerMult ?? 1),
    look: up.look,
  };
}

export function weaponAt(id: string, tier: number, perks: readonly PerkId[] = []): HeldWeapon {
  const base = WEAPONS[id];
  if (!base) throw new Error(`Unknown weapon ${id}`);
  return resolveWeapon(base, tier, perks);
}
