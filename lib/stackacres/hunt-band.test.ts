import { describe, expect, it } from "vitest";
import { mulberry32 } from "@/lib/seeded-random";
import {
  LOOK_AT, SHOT_REACH, gaveAwayBy, huntingPace, inSight, newBand, noticing, showing, stalkScore, stepBand, tracksAlong,
  type Band, type BandEvent, type BandPoint, type BandSurroundings,
} from "./hunt-band";
import { clearance } from "./body-room";
import { QUARRY_SPECIES, type QuarrySpecies } from "./hunting";

const straight = (from: BandPoint, to: BandPoint) => [{ ...to }];

function band(species: QuarrySpecies, seed = 1, spots: BandPoint[] = [{ x: 0, y: 0 }, { x: 260, y: 0 }]): Band {
  return newBand({ species, spots, tracks: [], now: 0, open: () => true }, mulberry32(seed));
}

function scene(over: Partial<BandSurroundings> = {}): { -readonly [K in keyof BandSurroundings]: BandSurroundings[K] } {
  return { now: 0, farmer: { x: 900, y: 900 }, speed: 0, night: false, raining: false, open: () => true, hidden: () => false, route: straight, ...over };
}

/** Walks a hunter at them until he is in close or they run. `careful` freezes when a head is up. */
function stalk(species: QuarrySpecies, seed: number, careful: boolean): "drew" | "fled" {
  const random = mulberry32(seed * 7919);
  const b = band(species, seed);
  // The careful one reads the wind and comes in against it.
  const from = careful ? Math.atan2(b.wind.y, b.wind.x) : random() * Math.PI * 2;
  const around = scene({ farmer: { x: Math.cos(from) * 230, y: Math.sin(from) * 230 } });
  for (let t = 0; t < 120_000; t += 33) {
    around.now = t;
    const seen = b.animals.some((a) => a.act === "look");
    const nearest = Math.min(...b.animals.map((a) => Math.hypot(a.x - around.farmer.x, a.y - around.farmer.y)));
    const pace = careful && seen ? 0 : 72 * huntingPace(nearest);
    const d = Math.hypot(around.farmer.x, around.farmer.y) || 1;
    around.speed = pace;
    around.farmer = { x: around.farmer.x - (around.farmer.x / d) * pace * 0.033, y: around.farmer.y - (around.farmer.y / d) * pace * 0.033 };
    if (stepBand(b, around, 33, random).some((e) => e === "fled" || e === "charge")) return "fled";
    if (b.animals.some((a) => !a.young && Math.hypot(a.x - around.farmer.x, a.y - around.farmer.y) <= SHOT_REACH.bow)) return "drew";
  }
  return "fled";
}

describe("what they notice", () => {
  it("hardly sees a man standing still", () => {
    expect(showing(0)).toBeLessThan(0.1);
    expect(showing(60)).toBeCloseTo(1);
  });

  it("sees further with its head up than while it feeds, and nothing through a tree", () => {
    const b = band("deer");
    Object.assign(b.wind, { force: 0 });
    const [a] = b.animals;
    a.facing = 1;
    const around = scene({ farmer: { x: a.x + 100, y: a.y }, speed: 30 });
    a.act = "look";
    a.since = -1_000;
    const up = noticing(a, b, around);
    a.act = "graze";
    expect(noticing(a, b, around)).toBeLessThan(up);
    a.act = "look";
    expect(noticing(a, b, { ...around, hidden: () => true })).toBeLessThan(up);
  });

  it("smells him only when the wind blows from him to it", () => {
    const b = band("boar");
    Object.assign(b.wind, { x: 1, y: 0, force: 1 });
    const [a] = b.animals;
    a.act = "graze";
    const upwind = scene({ farmer: { x: a.x - 90, y: a.y }, hidden: () => true });
    const downwind = scene({ farmer: { x: a.x + 90, y: a.y }, hidden: () => true });
    expect(noticing(a, b, upwind)).toBeGreaterThan(0.1);
    expect(noticing(a, b, downwind)).toBe(0);
  });

  it("hears less in the rain", () => {
    const b = band("rabbit");
    Object.assign(b.wind, { force: 0 });
    const around = scene({ farmer: { x: b.animals[0].x - 60, y: b.animals[0].y }, speed: 52, hidden: () => true });
    expect(noticing(b.animals[0], b, { ...around, raining: true })).toBeLessThan(noticing(b.animals[0], b, around));
  });
});

describe("what gave him away", () => {
  it("names the wind, his feet or his moving about", () => {
    const b = band("deer");
    const [a] = b.animals;
    a.act = "graze";
    a.facing = 1;
    Object.assign(b.wind, { x: 1, y: 0, force: 1 });
    expect(gaveAwayBy(a, b, scene({ farmer: { x: a.x - 90, y: a.y }, hidden: () => true }))).toBe("scent");
    Object.assign(b.wind, { force: 0 });
    expect(gaveAwayBy(a, b, scene({ farmer: { x: a.x - 40, y: a.y }, speed: 70, hidden: () => true }))).toBe("sound");
    Object.assign(a, { act: "look", since: -1_000 });
    expect(gaveAwayBy(a, b, scene({ farmer: { x: a.x + 60, y: a.y }, speed: 30 }))).toBe("sight");
  });
});

describe("the stalk", () => {
  it.each(QUARRY_SPECIES)("rewards reading a %s band over walking at it", (species) => {
    const runs = Array.from({ length: 40 }, (_, i) => i + 1);
    const careful = runs.filter((seed) => stalk(species, seed, true) === "drew").length;
    const careless = runs.filter((seed) => stalk(species, seed, false) === "drew").length;
    expect(careful).toBeGreaterThanOrEqual(28);
    expect(careless).toBeLessThan(careful * 0.6);
  });

  it("warns once when a lookout picks up movement and lets a still hunter recover", () => {
    const b = band("deer");
    const [a] = b.animals;
    Object.assign(b.wind, { force: 0 });
    Object.assign(a, { act: "look", since: -800, until: 4_000, facing: 1, alarm: LOOK_AT - 0.01 });
    const around = scene({ farmer: { x: a.x + 110, y: a.y }, speed: 30 });
    const rng = mulberry32(17);
    expect(stepBand(b, around, 50, rng)).toEqual(["looked"]);
    expect(a.since).toBe(-800);
    expect(stepBand(b, around, 50, rng)).toEqual([]);
    around.speed = 0;
    for (let n = 1; n <= 35; n++) {
      around.now = n * 100;
      expect(stepBand(b, around, 100, rng)).toEqual([]);
    }
    expect(a.alarm).toBe(0);
    expect(b.warned).toBe(false);
    expect(b.phase).toBe("feeding");
  });

  it("always has a deer looking within a few seconds", () => {
    const b = band("deer", 4);
    const around = scene();
    const random = mulberry32(5);
    let blind = 0;
    let longest = 0;
    for (let t = 0; t < 90_000; t += 33) {
      around.now = t;
      stepBand(b, around, 33, random);
      blind = b.animals.some((a) => a.act === "look") ? 0 : blind + 33;
      longest = Math.max(longest, blind);
    }
    expect(longest).toBeLessThan(9_000);
    expect(b.phase).toBe("feeding");
  });

  it("settles once more when it is put up, and is gone the second time", () => {
    const b = band("deer", 2);
    const around = scene({ speed: 72 });
    const random = mulberry32(3);
    const seen: BandEvent[] = [];
    for (let t = 0; t < 60_000 && b.phase !== "gone"; t += 33) {
      around.now = t;
      // Somebody standing on top of them, all the time.
      around.farmer = { x: b.animals[0].x + 20, y: b.animals[0].y };
      seen.push(...stepBand(b, around, 33, random));
    }
    expect(seen.filter((e) => e === "fled")).toHaveLength(2);
    expect(seen).toContain("settled");
    expect(seen.at(-1)).toBe("gone");
  });

  it.each(["deer", "elk", "coyote", "boar"] as const)("runs a %s band off together, and not through one another", (species) => {
    let nearest = Number.POSITIVE_INFINITY;
    let settled = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const b = band(species, seed, [{ x: 0, y: 0 }, { x: 200, y: -160 }]);
      // Every one of them takes the same way through the trees.
      const route = (_: BandPoint, to: BandPoint) => [{ x: 40, y: -60 }, { x: 120, y: -90 }, { ...to }];
      const around = scene({ farmer: { x: 90, y: 110 }, route });
      const random = mulberry32(seed + 5);
      for (const a of b.animals) a.alarm = 1;
      around.speed = 72;
      for (let t = 0; t < 8_000; t += 33) {
        around.now = t;
        const events = stepBand(b, around, 33, random);
        around.speed = 0;
        for (const one of b.animals) for (const two of b.animals) if (two.id > one.id && b.phase === "running") nearest = Math.min(nearest, clearance(one.body, two.body));
        if (events.includes("settled")) { settled += 1; break; }
      }
    }
    expect(settled).toBe(12);
    expect(nearest).toBeGreaterThan(0.6);
  });

  it("gets them all through a gap between two trees, without a jam", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const b = band("deer", seed, [{ x: 0, y: 0 }, { x: 260, y: 0 }]);
      // Room for one at a time between x 80 and 140.
      const open = (x: number, y: number) => x < 80 || x > 140 || Math.abs(y) < 4;
      const route = (_: BandPoint, to: BandPoint) => [{ x: 76, y: 0 }, { x: 144, y: 0 }, { ...to }];
      const around = scene({ farmer: { x: -90, y: 60 }, speed: 72, route, open });
      const random = mulberry32(seed + 5);
      for (const a of b.animals) a.alarm = 1;
      let longest = 0;
      const stood = b.animals.map(() => 0);
      for (let t = 0; t < 9_000; t += 33) {
        around.now = t;
        const was = b.animals.map((a) => a.x + a.y);
        const events = stepBand(b, around, 33, random);
        around.speed = 0;
        if (events.includes("settled")) break;
        b.animals.forEach((a, i) => {
          stood[i] = a.path.length > 0 && a.x + a.y === was[i] ? stood[i] + 33 : 0;
          longest = Math.max(longest, stood[i]);
        });
      }
      expect(b.moved).toBe(1);
      expect(longest).toBeLessThan(500);
    }
  });

  it("has a boar come at him when he is too close", () => {
    const b = band("boar", 2);
    const around = scene({ speed: 72, farmer: { x: b.animals[0].x + 20, y: b.animals[0].y } });
    const events: BandEvent[] = [];
    for (let t = 0; t < 4_000 && events.length === 0; t += 33) {
      around.now = t;
      events.push(...stepBand(b, around, 33, mulberry32(3)).filter((e) => e === "charge" || e === "fled"));
    }
    expect(events).toEqual(["charge"]);
  });
});

describe("settling to shoot", () => {
  it("puts the weapon on the nearest visible adult, even when a fawn is closer", () => {
    const b = band("deer");
    const young = b.animals.find((a) => a.young)!;
    for (const a of b.animals) Object.assign(a, { x: 900, y: 900 });
    Object.assign(young, { x: 0, y: 0 });
    expect(inSight(b, { x: 40, y: 0 }, () => false, "bow")).toBeNull();
    Object.assign(b.animals[0], { x: -60, y: 0 });
    expect(inSight(b, { x: 40, y: 0 }, () => false, "bow")).toBe(b.animals[0]);
    expect(inSight(b, { x: -90, y: 0 }, () => false, "bow")).toBe(b.animals[0]);
    expect(inSight(b, { x: 40, y: 0 }, () => true, "rifle")).toBeNull();
    // Too far for an arrow is still in reach of a bullet.
    expect(inSight(b, { x: SHOT_REACH.bow + 4, y: 0 }, () => false, "bow")).toBeNull();
    expect(inSight(b, { x: SHOT_REACH.bow + 4, y: 0 }, () => false, "rifle")).not.toBeNull();
    expect(inSight(b, { x: SHOT_REACH.rifle + 4, y: 0 }, () => false, "rifle")).toBeNull();
  });

  it("scores a near, unnoticed approach over a far, noisy one", () => {
    const b = band("deer");
    const [a] = b.animals;
    const good = stalkScore(b, a, { x: a.x + 38, y: a.y });
    expect(good).toBeGreaterThan(92);
    a.alarm = LOOK_AT;
    b.peak = 0.8;
    b.moved = 1;
    expect(stalkScore(b, a, { x: a.x + 62, y: a.y })).toBeLessThan(good - 40);
  });
});

it("lays a readable trail, thinner in the rain", () => {
  const path = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 120 }];
  const dry = tracksAlong(path, mulberry32(1), false);
  expect(dry.length).toBeGreaterThan(14);
  for (const [i, t] of dry.entries()) if (i > 0) expect(Math.hypot(t.x - dry[i - 1].x, t.y - dry[i - 1].y)).toBeLessThan(24);
  expect(tracksAlong(path, mulberry32(1), true).length).toBeLessThan(dry.length);
  const downpour = tracksAlong(path, () => 0, true);
  expect(downpour.length).toBe(Math.floor(dry.length / 2));
  for (const [i, t] of downpour.entries()) {
    const prev = downpour[i - 1] ?? path[0];
    expect(Math.hypot(t.x - prev.x, t.y - prev.y)).toBeLessThan(32);
  }
});
