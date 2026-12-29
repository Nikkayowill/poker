import { describe, expect, it } from "vitest";
import {
  AIM_REACH, AIM_WINDOW_MS, BOLT_MS, DRAW_MS, SECOND_CHANCE_MS, SETTLE_MS, STARTLE_MS, arrowsProblem, breathAt, breathMsFor, dropAt, driftFor, flightMsFor, heartFor, markFor, quarryAt, quarryBeats, rangeFor,
  resolveArrow, resolveArrows, shakeAt, swayAt, windFor, type Arrow, type ShotParams,
} from "./hunt-shot";
import { huntScore } from "./hunt-words";
import { QUARRY_SPECIES } from "./hunting";

const params = (over: Partial<ShotParams> = {}): ShotParams => ({ species: "deer", weapon: "rifle", level: 0, assist: false, seed: 42, stalk: 70, ...over });
const SEEDS = Array.from({ length: 60 }, (_, i) => i * 977 + 3);

/** The shot a perfect hand would fire at `releaseMs`: on the heart where it will be, drop, wind and sway allowed for. */
function perfect(p: ShotParams, releaseMs: number, startled: number | null = null): Arrow {
  const pressMs = releaseMs - SETTLE_MS - 200;
  const at = quarryAt(p, quarryBeats(p), releaseMs + flightMsFor(p), startled);
  const mark = heartFor(p);
  const sway = swayAt(p, releaseMs, releaseMs - pressMs);
  return { pressMs, releaseMs, x: at.x + mark.x * at.facing - driftFor(p, releaseMs) - sway.x, y: mark.y + dropAt(p.weapon, rangeFor(p)) - sway.y };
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
        expect(Math.abs(x)).toBeLessThanOrEqual(200);
        expect(Math.abs(x - was)).toBeLessThan(6);
        was = x;
      }
    }
  });

  it("signals each move with a look in the direction of travel", () => {
    for (const species of QUARRY_SPECIES) {
      const p = params({ species });
      const beats = quarryBeats(p);
      expect(beats).toEqual(quarryBeats(p));
      for (const [i, step] of beats.entries()) {
        if (step.act !== "walk") continue;
        expect(beats[i - 1]).toMatchObject({ act: "look", facing: Math.sign(step.x1 - step.x0) });
        expect(quarryAt(p, beats, step.from - 400, null).head).toBe(1);
      }
    }
  });

  it("gives a rabbit quick hops and a boar longer feeding stops", () => {
    const steps = (species: "rabbit" | "boar") => SEEDS.flatMap((seed) => quarryBeats(params({ species, seed })));
    const rabbit = steps("rabbit");
    const boar = steps("boar");
    const stride = (beats: typeof rabbit) => beats.filter((b) => b.act === "walk").map((b) => b.to - b.from);
    expect(Math.max(...stride(rabbit))).toBeLessThan(Math.min(...stride(boar)));
    expect(rabbit.filter((b) => b.act === "graze").length).toBeGreaterThan(boar.filter((b) => b.act === "graze").length);
  });

  it("a fox moves on while the deer still listens after a miss", () => {
    const afterMiss = (species: "fox" | "deer", elapsed: number) => {
      const p = params({ species });
      return quarryAt(p, quarryBeats(p), 3_000 + STARTLE_MS + elapsed, 3_000);
    };
    expect(afterMiss("deer", 1_900).x).toBe(afterMiss("deer", 0).x);
    expect(afterMiss("fox", 1_900).act).toBe("walk");
    expect(afterMiss("fox", 1_900).x).not.toBe(afterMiss("fox", 0).x);
  });

  it("bounds off from a miss, listens, then goes", () => {
    const p = params();
    const beats = quarryBeats(p);
    expect(quarryAt(p, beats, 4_100, 4_000).act).toBe("startle");
    expect(quarryAt(p, beats, 4_000 + STARTLE_MS + 500, 4_000).act).toBe("listen");
    expect(quarryAt(p, beats, 4_000 + 14_000, 4_000).act).toBe("gone");
  });

  it.each(["bow", "rifle"] as const)("judges a late %s shot by arrival, even if released in time", (weapon) => {
    const p = params({ weapon });
    const last = AIM_WINDOW_MS - flightMsFor(p);
    expect(resolveArrows(p, [perfect(p, last)]).zone).toBe("prime");
    const late = perfect(p, last + 1);
    expect(late.releaseMs).toBeLessThan(AIM_WINDOW_MS);
    expect(arrowsProblem(p, [late])).toBeNull();
    const extra = perfect(p, AIM_WINDOW_MS + 2_000, AIM_WINDOW_MS + 1);
    expect(resolveArrows(p, [late, extra])).toEqual(resolveArrows(p, [late]));
    expect(resolveArrows(p, [late])).toMatchObject({ zone: "miss", miss: "late", score: 0, part: null, spot: null });
  });

  it.each(["bow", "rifle"] as const)("distinguishes a %s miss while listening from one after the animal bolts", (weapon) => {
    const p = params({ weapon });
    const first = { ...perfect(p, 3_000), y: 200 };
    const startled = first.releaseMs + flightMsFor(p);
    const leaves = startled + STARTLE_MS + SECOND_CHANCE_MS;
    const second = perfect(p, leaves - flightMsFor(p), startled);
    const earlier = perfect(p, second.releaseMs - 1, startled);
    expect(arrowsProblem(p, [first, second])).toBeNull();
    expect(resolveArrows(p, [first, second])).toMatchObject({ zone: "miss", miss: "late", score: 0, foul: null });
    expect(resolveArrows(p, [first, { ...earlier, y: 200 }]).miss).toBe("high");
    expect(resolveArrows(p, [first, earlier]).zone).toBe("prime");
  });
});

describe("the rifle", () => {
  it("steadies on a held breath and shakes worse once it is spent", () => {
    expect(shakeAt(0, 0)).toBe(1);
    expect(shakeAt(SETTLE_MS, 0)).toBeLessThan(0.2);
    expect(shakeAt(SETTLE_MS + breathMsFor(0) + 1_500, 0)).toBeGreaterThan(1);
    expect(breathAt(SETTLE_MS, 0)).toBe(1);
    expect(breathMsFor(8)).toBeGreaterThan(breathMsFor(0));
  });

  it("drops past the range it is sighted in at, so a long shot held on the heart goes under", () => {
    expect(dropAt("rifle", 90)).toBe(0);
    expect(dropAt("bow", 20)).toBe(0);
    expect(dropAt("bow", 40)).toBeGreaterThan(dropAt("rifle", 200));
    const p = params({ stalk: 0 });
    expect(rangeFor(p)).toBeGreaterThan(rangeFor(params({ stalk: 100 })));
    const held = perfect(p, 3_000);
    const low = resolveArrow(p, quarryBeats(p), { ...held, y: held.y - dropAt("rifle", rangeFor(p)) }, null);
    expect(low.zone === "miss" || low.part === "leg").toBe(true);
    expect(low.y).toBeLessThan(resolveArrow(p, quarryBeats(p), held, null).y - 5);
  });

  it("allows waiting for a lull without wind reversing or jumping between frames", () => {
    for (const seed of SEEDS) {
      const p = params({ seed, weapon: "bow" });
      const samples = Array.from({ length: 85 }, (_, i) => driftFor(p, i * 100));
      expect(samples.every((v) => Math.sign(v) === Math.sign(samples[0]))).toBe(true);
      expect(Math.min(...samples.map(Math.abs))).toBeLessThan(Math.max(...samples.map(Math.abs)) * 0.4);
      expect(samples.every((v, i) => !i || Math.abs(v - samples[i - 1]) < 1)).toBe(true);
    }
  });

  it("always has some wind, and blows both ways", () => {
    const winds = SEEDS.map((seed) => windFor(seed, 0));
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

  /** The first shot, sweeping back from the heart, that lands in `part`. */
  function into(p: ShotParams, part: string): Arrow {
    const good = perfect(p, 3_000);
    const facing = quarryAt(p, quarryBeats(p), 3_000 + flightMsFor(p), null).facing;
    for (let up = -20; up <= 20; up += 1)
      for (let back = 0; back <= 60; back += 1) {
        const arrow = { ...good, x: good.x - facing * back, y: good.y + up };
        if (resolveArrow(p, quarryBeats(p), arrow, null).part === part) return arrow;
      }
    throw new Error(`no ${part}`);
  }

  it("calls a hit in the gut a bad one, with no second shot", () => {
    const p = params();
    expect(resolveArrows(p, [into(p, "gut")])).toMatchObject({ zone: "bad", part: "gut", score: 0, miss: null, foul: "wounded" });
  });

  it("scores the heart above the lungs, and the lungs still clean", () => {
    const p = params();
    const heart = resolveArrows(p, [perfect(p, 3_000)]);
    const lungs = resolveArrows(p, [into(p, "lungs")]);
    expect(lungs).toMatchObject({ zone: "clean", foul: null });
    expect(lungs.score).toBeLessThan(heart.score);
  });

  it("misses cleanly off the animal", () => {
    const p = params();
    const good = perfect(p, 3_000);
    expect(resolveArrows(p, [{ ...good, y: good.y + 40 }])).toMatchObject({ zone: "miss", score: 0, miss: "high", foul: null, part: null });
    expect(resolveArrows(p, [{ ...good, y: good.y - 60 }])).toMatchObject({ zone: "miss", miss: "low" });
  });

  it.each(QUARRY_SPECIES)("never counts a young %s as a good shot, however well it is placed", (species) => {
    const p = params({ species, young: true });
    expect(resolveArrows(p, [perfect(p, 3_000)])).toMatchObject({ score: 0, foul: "young" });
  });

  it("gives a second arrow at an animal that is listening, for less", () => {
    const p = params();
    const wild = { ...perfect(p, 3_000), y: 200 };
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
    const wide = (stalk: number) => Math.abs(driftFor(params({ stalk }), 3_000)) + flightMsFor(params({ stalk })) / 100;
    expect(wide(100)).toBeLessThan(wide(0));
  });
});

describe("what the server will take", () => {
  const p = params();
  const good = perfect(p, 3_000);

  it("takes a hand's shots, with a held breath or without", () => {
    expect(arrowsProblem(p, [good])).toBeNull();
    expect(arrowsProblem(p, [{ ...good, pressMs: good.releaseMs }])).toBeNull();
    expect(arrowsProblem(p, [good, { ...good, pressMs: good.releaseMs + BOLT_MS, releaseMs: good.releaseMs + BOLT_MS }])).toBeNull();
  });

  it("takes a miss from as far off as the crosshair goes", () => {
    expect(arrowsProblem(p, [{ ...good, x: -AIM_REACH, y: AIM_REACH }])).toBeNull();
    expect(arrowsProblem(p, [{ ...good, x: AIM_REACH + 1 }])).not.toBeNull();
  });

  it("refuses none, too many, overlapping, instant, late and impossible ones", () => {
    expect(arrowsProblem(p, [])).not.toBeNull();
    expect(arrowsProblem(p, [good, good])).not.toBeNull();
    expect(arrowsProblem(p, [good, good, good])).not.toBeNull();
    expect(arrowsProblem(p, [{ ...good, pressMs: good.releaseMs + 1 }])).not.toBeNull();
    expect(arrowsProblem(p, [{ ...good, pressMs: 0, releaseMs: 100 }])).not.toBeNull();
    expect(arrowsProblem(p, [{ ...good, pressMs: 59_000, releaseMs: 60_000 }])).not.toBeNull();
    expect(arrowsProblem(p, [{ ...good, x: Number.NaN }])).not.toBeNull();
    expect(arrowsProblem(p, [{ ...good, y: 5_000 }])).not.toBeNull();
  });
});

describe("the bow", () => {
  const p = params({ weapon: "bow" });

  it("shoots from much nearer than the rifle, and the arrow takes longer to get there", () => {
    for (const seed of SEEDS) {
      const bow = params({ weapon: "bow", seed });
      expect(rangeFor(bow)).toBeLessThan(rangeFor(params({ seed })) / 2);
      expect(flightMsFor(bow) / rangeFor(bow)).toBeGreaterThan(10);
    }
  });

  it("puts a well held arrow through the heart", () => {
    expect(SEEDS.filter((seed) => resolveArrows(params({ weapon: "bow", seed }), [perfect(params({ weapon: "bow", seed }), 3_000)]).zone === "prime").length).toBeGreaterThan(SEEDS.length * 0.8);
  });

  it("is not loosed short of a full draw", () => {
    const good = perfect(p, 3_000);
    expect(arrowsProblem(p, [good])).toBeNull();
    expect(arrowsProblem(p, [{ ...good, pressMs: good.releaseMs - DRAW_MS }])).toBeNull();
    expect(arrowsProblem(p, [{ ...good, pressMs: good.releaseMs - DRAW_MS + 1 }])).not.toBeNull();
    expect(arrowsProblem(p, [{ ...good, pressMs: good.releaseMs }])).not.toBeNull();
  });
});

it("counts the shot for more than the walk", () => {
  expect(huntScore(100, 100)).toBe(100);
  expect(huntScore(0, 100)).toBeGreaterThan(huntScore(100, 0));
});
