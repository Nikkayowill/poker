import { describe, expect, it, vi } from "vitest";
import { HuntGround } from "@/components/arcade/stackacres-td/hunt-ground";
import { practiceImpact } from "@/components/arcade/stackacres-td/hunt-aim-scene";
import { newBand } from "@/lib/stackacres/hunt-band";
import { quarryBeats, rangeFor, resolveArrow, swayAt, windFor, type ShotParams } from "@/lib/stackacres/hunt-shot";
import { mulberry32 } from "@/lib/seeded-random";

vi.mock("phaser", () => ({ Scene: class {} }));

describe("picking an animal", () => {
  it("separates overlapping touch targets and keeps unseen animals off the weapon key", () => {
    const farmer = { x: 0, y: 0 };
    const band = newBand({ species: "bear", spots: [{ x: 60, y: 0 }], tracks: [], now: 0, open: () => true }, mulberry32(2));
    const [adult, cub] = band.animals;
    Object.assign(adult, { x: 60, y: 0 });
    Object.assign(cub, { x: 76, y: 0 });
    const drawn = band.animals.map((animal) => ({ animal, shown: 1 }));
    const ground: HuntGround = Object.assign(Object.create(HuntGround.prototype), {
      band, drawn, hidden: () => false, options: { weapon: "rifle" },
    });
    expect(ground.hit({ x: 74, y: -12 }, farmer)).toBe(cub);
    expect(ground.hit({ x: 62, y: -12 }, farmer)).toBe(adult);
    expect(ground.inSight(farmer)).toBe(adult);
    drawn[0].shown = 0;
    expect(ground.inSight(farmer)).toBeNull();
  });
});

describe("the gold practice ring", () => {
  it.each(["bow", "rifle"] as const)("matches the %s impact at several zoom levels and wind strengths", (weapon) => {
    const p: ShotParams = { weapon, seed: 43, level: 3, assist: false, species: "deer", stalk: 60 };
    for (const scale of [1, 1.75, 3.2]) {
      for (const releaseMs of [700, 2_000, 4_200, 7_000]) {
        const arrow = { x: -23, y: 48, releaseMs, pressMs: releaseMs - 650 };
        const sway = swayAt(p, releaseMs, 650);
        const origin = { x: 333, y: 187 };
        const ring = practiceImpact(origin, weapon, rangeFor(p), windFor(p.seed, releaseMs), scale);
        const shot = resolveArrow(p, quarryBeats(p), arrow, null);
        expect(ring.x).toBeCloseTo(origin.x + (shot.x - arrow.x - sway.x) * scale);
        expect(ring.y).toBeCloseTo(origin.y - (shot.y - arrow.y - sway.y) * scale);
      }
    }
  });
});
