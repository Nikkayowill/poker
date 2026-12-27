import { describe, expect, it } from "vitest";
import {
  AIM_WINDOW_MS, DRAW_MS, STARTLE_MS, arrowsProblem, breathAt, breathMsFor, drawAt, driftFor, flightMsFor, huntScore, markFor, quarryAt, quarryBeats,
  resolveArrow, resolveArrows, shakeAt, swayAt, windFor, type Arrow, type ShotParams,
} from "./hunt-shot";
import { QUARRY_SPECIES } from "./hunting";

const params = (over: Partial<ShotParams> = {}): ShotParams => ({ species: "deer", weapon: "bow", level: 0, assist: false, seed: 42, stalk: 70, ...over });
const SEEDS = Array.from({ length: 60 }, (_, i) => i * 977 + 3);

/** The arrow a perfect hand would loose at `releaseMs`: on the heart where it will be, wind and shake allowed for. */
function perfect(p: ShotParams, releaseMs: number, startled: number | null = null): Arrow {
  const pressMs = releaseMs - DRAW_MS - 200;
  const at = quarryAt(p, quarryBeats(p), releaseMs + flightMsFor(p), startled);
  const mark = markFor(p);
  const sway = swayAt(p, releaseMs, releaseMs - pressMs);
  return { pressMs, releaseMs, x: at.x + mark.x * at.facing - driftFor(p) - sway.x, y: mark.y - sway.y };
}

describe("the animal in the shot", () => {
  it.each(QUARRY_SPECIES)("keeps a %s in the clearing, moving smoothly, feeding when the view opens", (species) => {
    for (const seed of SEEDS) {
      const p = params({ species, seed });
      const beats = quarryBeats(p);
      expect(quarryAt(p, beats, 0, null).act).toBe("graze");
      let was = quarryAt(p, beats, 0, null).x;
      for (let ms = 0; ms <= AIM_WINDOW_MS; ms += 50) {
        const { x } = quarryAt(p, beats, ms, null);
        expect(Math.abs(x)).toBeLessThanOrEqual(125);
        expect(Math.abs(x - was)).toBeLessThan(6);
        was = x;
      }
    }
  });

  it("bounds off from a miss, listens, then goes", () => {
    const p = params();
    const beats = quarryBeats(p);
    expect(quarryAt(p, beats, 4_100, 4_000).act).toBe("startle");
    expect(quarryAt(p, beats, 4_000 + STARTLE_MS + 500, 4_000).act).toBe("listen");
    expect(quarryAt(p, beats, 4_000 + 12_000, 4_000).act).toBe("gone");
  });
});

describe("the bow", () => {
  it("steadies as it is drawn and shakes when the breath is spent", () => {
    expect(drawAt(DRAW_MS)).toBe(1);
    expect(shakeAt(DRAW_MS, 0)).toBeLessThan(shakeAt(0, 0));
    expect(shakeAt(DRAW_MS + breathMsFor(0) + 1_500, 0)).toBeGreaterThan(1);
    expect(breathAt(DRAW_MS, 0)).toBe(1);
    expect(breathMsFor(8)).toBeGreaterThan(breathMsFor(0));
  });

  it("drops an arrow let go at half draw", () => {
    const p = params();
    const full = perfect(p, 3_000);
    const hurried = { ...full, pressMs: full.releaseMs - 300 };
    expect(resolveArrow(p, quarryBeats(p), hurried, null)).toMatchObject({ zone: "miss", miss: "low" });
  });

  it("always has some wind, and blows both ways", () => {
    const winds = SEEDS.map(windFor);
    expect(winds.every((w) => Math.abs(w) >= 0.2 && Math.abs(w) <= 1)).toBe(true);
    expect(winds.some((w) => w > 0) && winds.some((w) => w < 0)).toBe(true);
  });
});

describe("where it lands", () => {
  it.each(QUARRY_SPECIES)("takes a %s cleanly when everything is allowed for", (species) => {
    for (const seed of SEEDS) {
      for (const stalk of [0, 50, 100]) {
        const p = params({ species, seed, stalk });
        expect(resolveArrows(p, [perfect(p, 3_000)])).toMatchObject({ zone: "prime", miss: null });
      }
    }
  });

  it("goes wide rather than wound", () => {
    const p = params();
    const good = perfect(p, 3_000);
    const mark = markFor(p);
    expect(resolveArrows(p, [{ ...good, y: good.y + mark.ry * 1.05 }])).toMatchObject({ zone: "miss", score: 0, miss: "high" });
    const facing = quarryAt(p, quarryBeats(p), 3_000 + flightMsFor(p), null).facing;
    expect(resolveArrows(p, [{ ...good, x: good.x - facing * mark.rx * 1.05 }])).toMatchObject({ zone: "miss", miss: "behind" });
  });

  it("gives a second arrow at an animal that is listening, for less", () => {
    const p = params();
    const wild = { ...perfect(p, 3_000), y: 150 };
    const startled = 3_000 + flightMsFor(p);
    const second = perfect(p, startled + STARTLE_MS + 1_600, startled);
    const both = resolveArrows(p, [wild, second]);
    expect(both.zone).toBe("prime");
    expect(both.score).toBeLessThan(resolveArrows(p, [perfect(p, 3_000)]).score);
  });

  it("is easier with easy aim on, and has no prime cut", () => {
    const hard = params();
    const easy = params({ assist: true });
    expect(markFor(easy).rx).toBeGreaterThan(markFor(hard).rx * 1.4);
    expect(resolveArrows(easy, [perfect(easy, 3_000)]).zone).toBe("clean");
  });

  it("asks less of a hand after a good stalk", () => {
    const wide = (stalk: number) => Math.abs(driftFor(params({ stalk }))) + flightMsFor(params({ stalk })) / 100;
    expect(wide(100)).toBeLessThan(wide(0));
  });
});

describe("what the server will take", () => {
  const p = params();
  const good = perfect(p, 3_000);

  it("takes a hand's arrows", () => {
    expect(arrowsProblem(p, [good])).toBeNull();
  });

  it("refuses none, too many, overlapping, instant, late and impossible ones", () => {
    expect(arrowsProblem(p, [])).not.toBeNull();
    expect(arrowsProblem(p, [good, good])).not.toBeNull();
    expect(arrowsProblem(p, [good, good, good])).not.toBeNull();
    expect(arrowsProblem(p, [{ ...good, pressMs: good.releaseMs - 20 }])).not.toBeNull();
    expect(arrowsProblem(p, [{ ...good, pressMs: 59_000, releaseMs: 60_000 }])).not.toBeNull();
    expect(arrowsProblem(p, [{ ...good, x: Number.NaN }])).not.toBeNull();
    expect(arrowsProblem(p, [{ ...good, y: 5_000 }])).not.toBeNull();
  });
});

it("counts the arrow for more than the walk", () => {
  expect(huntScore(100, 100)).toBe(100);
  expect(huntScore(0, 100)).toBeGreaterThan(huntScore(100, 0));
});
