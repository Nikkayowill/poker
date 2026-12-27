import { describe, expect, it } from "vitest";
import { avatarCosmetics, botAvatarCosmetics, characterAvatarCosmetics, cosmetics, DEFAULT_AVATAR_COSMETIC, defaultEquipped, isPurchasable, normalizeEquipped } from "./catalog";

describe("cosmetic catalog", () => {
  it("has no duplicate ids", () => {
    const ids = cosmetics.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("resolves equipment from a stored value, or falls back to the default", () => {
    expect(defaultEquipped.avatar2d).toBe("character4");
    expect(normalizeEquipped({ avatar2d: "character9" })).toMatchObject({
      avatar2d: "character9",
    });
    expect(normalizeEquipped({})).toMatchObject({ avatar2d: DEFAULT_AVATAR_COSMETIC });
    expect(normalizeEquipped({ avatar2d: "not-a-cosmetic" })).toMatchObject({
      avatar2d: DEFAULT_AVATAR_COSMETIC,
    });
    expect(normalizeEquipped({ avatar: "character9" })).toMatchObject({
      avatar2d: DEFAULT_AVATAR_COSMETIC,
    });
  });

  it("never prices a signature item", () => {
    for (const item of cosmetics.filter((entry) => entry.rarity === "signature")) {
      expect(item.price).toBeNull();
    }
  });

  it("never puts a Gold price on a progress-unlocked avatar", () => {
    for (const item of avatarCosmetics.filter((entry) => entry.unlock)) {
      expect(item.price).toBeNull();
    }
  });
});

describe("chip designs", () => {
  it("normalizes chipDesigns to only known denominations and only owned-slot ids, dropping the rest", () => {
    const design = cosmetics.find((item) => item.slot === "chipDesign")!;
    expect(defaultEquipped.chipDesigns).toEqual({});
    const normalized = normalizeEquipped({
      chipDesigns: {
        1: design.id,
        7: design.id,
        25: DEFAULT_AVATAR_COSMETIC,
        100: "not-a-real-id",
      },
    });
    expect(normalized.chipDesigns).toEqual({ 1: design.id });
  });
});

describe("character avatars (the seat-art roster, sold in the store)", () => {
  it("never lets an admin-only character be bought, and keeps it out of the bot pool", () => {
    const adminOnly = characterAvatarCosmetics.filter((item) => item.adminOnly);
    expect(adminOnly.length).toBeGreaterThan(0);
    for (const item of adminOnly) {
      expect(item.price).toBeNull();
      expect(item.rarity).toBe("signature");
      expect(isPurchasable(item)).toBe(false);
      expect(item.unlock).toBeUndefined();
      expect(botAvatarCosmetics.map((bot) => bot.id)).not.toContain(item.id);
    }
  });
});
