import { describe, expect, it } from "vitest";
import { FISH, FISH_RARITIES } from "@/lib/stackacres/fishing";
import { BITE_MAX_AGE_MS, BITE_WINDOW_MS, biteFor, settledHookedAt } from "./stackacres-fishing";

const CAST = { water: "lake", night: false, bait: false, cast: 0.5 } as const;
const AT = 1_000 * BITE_WINDOW_MS;

describe("biteFor", () => {
  it("is the same fish at the bite and at the landing", () => {
    expect(biteFor("me", 40, CAST, AT + 30_000)).toEqual(biteFor("me", 40, CAST, AT));
  });

  it("targets species at depth without granting another rarity roll", () => {
    let changed = 0;
    for (let xp = 0; xp < 200; xp++) {
      const top = biteFor("me", xp, { ...CAST, depth: "surface" }, AT);
      const deep = biteFor("me", xp, { ...CAST, depth: "bottom" }, AT);
      expect(FISH[top.species].rarity).toBe(FISH[deep.species].rarity);
      expect(deep).toEqual(biteFor("me", xp, { ...CAST, depth: "bottom" }, AT + 5000));
      if (top.species !== deep.species) changed++;
    }
    expect(changed).toBeGreaterThan(10);
  });

  it("moves on when a fish is landed, when the water does, and for another farmer", () => {
    const from = (each: (i: number) => ReturnType<typeof biteFor>) =>
      new Set(Array.from({ length: 40 }, (_, i) => each(i).length)).size;
    expect(from((i) => biteFor("me", i * 4, CAST, AT))).toBeGreaterThan(20);
    expect(from((i) => biteFor("me", 40, CAST, AT + i * BITE_WINDOW_MS))).toBeGreaterThan(20);
    expect(from((i) => biteFor(`farmer-${i}`, 40, CAST, AT))).toBeGreaterThan(20);
  });

  it("never gives a better fish for a worse cast, so trying every cast in turn finds nothing", () => {
    const rank = (cast: number, bait: boolean, xp: number) =>
      FISH_RARITIES.indexOf(FISH[biteFor("me", xp, { ...CAST, cast, bait }, AT).species].rarity);
    for (let xp = 0; xp < 400; xp += 1) {
      const best = rank(1, true, xp);
      for (const cast of [0.1, 0.5, 0.8, 1]) for (const bait of [false, true]) expect(rank(cast, bait, xp)).toBeLessThanOrEqual(best);
    }
  });
});

describe("settledHookedAt", () => {
  it("takes a recent bite and nothing from the future or long ago", () => {
    expect(settledHookedAt(AT - 1_000, AT)).toBe(AT - 1_000);
    expect(settledHookedAt(undefined, AT)).toBe(AT);
    expect(settledHookedAt(AT + 1, AT)).toBe(AT);
    expect(settledHookedAt(AT - BITE_MAX_AGE_MS - 1, AT)).toBe(AT);
  });
});
