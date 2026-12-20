import { describe, expect, it } from "vitest";
import { INSTITUTION_IDS } from "../institutions";
import { FRESH_REVIVAL, REVIVAL_MAX_STAGE } from "../revival";
import { WARDROBE_CATALOGUE } from "./catalogue";
import { EARNED_PIECES, earnedCosmetics } from "./earned";
import { isWearable, wardrobeCosmeticId, wardrobeItem } from "./look";

describe("Town Revival wardrobe pieces", () => {
  it("only names real catalogue pieces, at real stages", () => {
    for (const [item, piece] of Object.entries(EARNED_PIECES)) {
      expect(wardrobeItem(WARDROBE_CATALOGUE, item), item).not.toBeNull();
      expect(INSTITUTION_IDS).toContain(piece.institution);
      expect(piece.stage).toBeGreaterThanOrEqual(1);
      expect(piece.stage).toBeLessThanOrEqual(REVIVAL_MAX_STAGE);
    }
  });

  it("gives nothing on a fresh farm and a piece once its stage is restored", () => {
    expect(earnedCosmetics(FRESH_REVIVAL)).toEqual([]);
    expect(earnedCosmetics({ ...FRESH_REVIVAL, safety: 2 })).toEqual([wardrobeCosmeticId("hat-gas-mask")]);
    expect(earnedCosmetics({ ...FRESH_REVIVAL, grocery: 3 })).toContain(wardrobeCosmeticId("outfit-vest"));
  });

  it("keeps the gas mask out of the shop: no price, and not free", () => {
    const mask = wardrobeItem(WARDROBE_CATALOGUE, "hat-gas-mask");
    expect(mask?.price).toBeNull();
    expect(mask?.earned).toBe(true);
    expect(mask && isWearable(mask, new Set())).toBe(false);
    expect(mask && isWearable(mask, new Set(earnedCosmetics({ ...FRESH_REVIVAL, safety: 2 })))).toBe(true);
  });

  it("lets an earned shop piece be worn without buying it, and leaves free pieces free", () => {
    const vest = wardrobeItem(WARDROBE_CATALOGUE, "outfit-vest");
    expect(vest && isWearable(vest, new Set())).toBe(false);
    expect(vest && isWearable(vest, new Set(earnedCosmetics({ ...FRESH_REVIVAL, grocery: 1 })))).toBe(true);
    const dungarees = wardrobeItem(WARDROBE_CATALOGUE, "outfit-dungarees");
    expect(dungarees && isWearable(dungarees, new Set())).toBe(true);
  });
});
