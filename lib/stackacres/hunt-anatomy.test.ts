import { describe, expect, it } from "vitest";
import { heartOf, kindFor, lungsOf, partAt, solid, type Part } from "./hunt-anatomy";
import { SPRITES, type SpriteKind } from "./hunt-sprites";
import { QUARRY_SPECIES } from "./hunting";

const KINDS = Object.keys(SPRITES) as SpriteKind[];
const FRAMES = ["graze", "walk"].flatMap((sheet) => [0, 1, 2, 3].map((i) => `${sheet}${i}`));

/** Every part found on a frame, by trying each of its pixels. */
function partsOf(kind: SpriteKind, frame: string): Set<Part> {
  const { w, h } = SPRITES[kind];
  const found = new Set<Part>();
  for (let x = -w / 2 + 0.5; x < w / 2; x += 1)
    for (let y = -0.5; y < h; y += 1) if (solid(kind, frame, x, y)) found.add(partAt(kind, x, y));
  return found;
}

describe("the drawings a bullet is tested against", () => {
  it("has one for every animal the woods can turn up, grown or young", () => {
    for (const species of QUARRY_SPECIES)
      for (const young of [false, true])
        for (const antlers of [false, true]) {
          const kind = kindFor(species, { young, antlers });
          if (!(young && species !== "rabbit" && kind === species)) expect(SPRITES[kind], kind).toBeDefined();
        }
  });

  it.each(KINDS)("has a %s's heart and lungs inside it however it stands or walks", (kind) => {
    for (const frame of FRAMES) {
      for (const organ of [heartOf(kind), lungsOf(kind)]) expect(solid(kind, frame, organ.x, organ.y), `${frame} ${organ.x},${organ.y}`).toBe(true);
    }
    expect(partAt(kind, heartOf(kind).x, heartOf(kind).y)).toBe("heart");
  });

  it.each(KINDS)("keeps the %s's whole chest on the drawing, not only its middle", (kind) => {
    for (const frame of FRAMES) {
      for (const organ of [heartOf(kind), lungsOf(kind)]) {
        let inside = 0;
        let drawn = 0;
        for (let x = organ.x - organ.rx; x <= organ.x + organ.rx; x += 0.5)
          for (let y = organ.y - organ.ry; y <= organ.y + organ.ry; y += 0.5) {
            if (Math.hypot((x - organ.x) / organ.rx, (y - organ.y) / organ.ry) > 1) continue;
            inside += 1;
            if (solid(kind, frame, x, y)) drawn += 1;
          }
        expect(drawn / inside, frame).toBeGreaterThan(0.9);
      }
    }
  });

  it.each(KINDS)("can be hit in the %s's gut, leg and head as well", (kind) => {
    const parts = partsOf(kind, "graze0");
    for (const part of ["heart", "lungs", "gut", "leg", "head"] as const) expect(parts, part).toContain(part);
  });

  it.each(KINDS)("lets a bullet past a %s through the empty air round it", (kind) => {
    const { w, h } = SPRITES[kind];
    expect(solid(kind, "graze0", -w / 2 + 0.5, h - 0.5)).toBe(false);
    expect(solid(kind, "graze0", w, h / 2)).toBe(false);
    expect(solid(kind, "graze0", 0, h + 5)).toBe(false);
  });
});
