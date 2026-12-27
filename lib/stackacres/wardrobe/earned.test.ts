import { describe, expect, it } from "vitest";
import { FRESH_REVIVAL } from "../revival";
import { WARDROBE_CATALOGUE } from "./catalogue";
import { earnedCosmetics } from "./earned";
import { isWearable, wardrobeCosmeticId, wardrobeItem } from "./look";

describe("Town Revival wardrobe pieces", () => {
  it("gives nothing on a fresh farm and a piece once its stage is restored", () => {
    expect(earnedCosmetics(FRESH_REVIVAL)).toEqual([]);
    expect(earnedCosmetics({ ...FRESH_REVIVAL, safety: 2 })).toEqual([wardrobeCosmeticId("hat-gas-mask")]);
    expect(earnedCosmetics({ ...FRESH_REVIVAL, grocery: 3 })).toContain(wardrobeCosmeticId("outfit-vest"));
  });

  it("lets an earned shop piece be worn without buying it, and leaves free pieces free", () => {
    const vest = wardrobeItem(WARDROBE_CATALOGUE, "outfit-vest");
    expect(vest && isWearable(vest, new Set())).toBe(false);
    expect(vest && isWearable(vest, new Set(earnedCosmetics({ ...FRESH_REVIVAL, grocery: 1 })))).toBe(true);
    const dungarees = wardrobeItem(WARDROBE_CATALOGUE, "outfit-dungarees");
    expect(dungarees && isWearable(dungarees, new Set())).toBe(true);
  });
});
