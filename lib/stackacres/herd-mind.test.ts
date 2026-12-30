import { describe, expect, it } from "vitest";
import {
  HERD_KINDS,
  HERD_TEMPERS,
  bellPull,
  largestBunch,
  dogSkill,
  newHerdAnimal,
  newHerdDog,
  pressureAt,
  shapeAt,
  stepHerd,
  temperOf,
  type HerdAnimal,
  type HerdSurroundings,
  type HerdTemper,
  type RoundUp,
} from "./herd-mind";
import { clearance, fourWay, type FourWay } from "./body-room";
import type { StackAcresLivestock } from "./catalogue";

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An id with the temper wanted, so a test never depends on a hash. */
function idWith(temper: HerdTemper, n = 0): string {
  for (let i = 0, seen = 0; ; i++) if (temperOf(`t${i}`) === temper && seen++ === n) return `t${i}`;
}

function animal(over: Partial<HerdAnimal> = {}, kind: StackAcresLivestock = "pig", temper: HerdTemper = "bold", n = 0): HerdAnimal {
  const at = { x: over.x ?? 200, y: over.y ?? 200 };
  return { ...newHerdAnimal({ id: idWith(temper, n), kind, at, roam: { x: at.x - 60, y: at.y - 44, w: 120, h: 88 } }), ...over };
}

function around(over: Partial<HerdSurroundings> = {}): HerdSurroundings {
  return { now: 0, hour: 12, raining: false, farmer: { x: 9000, y: 9000 }, farmerSpeed: 0, heldId: null, open: () => true, roundUp: null, ...over };
}

function run(herd: HerdAnimal[], scene: HerdSurroundings, ms: number, random = seeded(7), each?: (scene: HerdSurroundings) => void): void {
  for (let t = 0; t < ms; t += 33) {
    scene.now += 33;
    each?.(scene);
    stepHerd(herd, scene, 33, random);
  }
}

function roundUp(herd: HerdAnimal[], over: Partial<RoundUp> = {}): RoundUp {
  return { bell: null, bellUntil: 0, ids: new Set(herd.map((a) => a.id)), dogs: [], ...over };
}

describe("living", () => {
  it("gives every temper to somebody, and the same one to an id every time", () => {
    const seen = new Set(Array.from({ length: 200 }, (_, i) => temperOf(`unit-${i}`)));
    expect(seen.size).toBe(HERD_TEMPERS.length);
    expect(temperOf("unit-1")).toBe(temperOf("unit-1"));
  });

  it("stays in its own ground and never crosses a fence", () => {
    const herd = [animal({}, "pig", "curious"), animal({ x: 220, y: 210 }, "pig", "bold")];
    const fence = (x: number) => x < 230;
    const scene = around({ open: (x) => fence(x) });
    run(herd, scene, 240_000, seeded(3), () => {
      for (const a of herd) {
        expect(fence(a.x)).toBe(true);
        expect(a.x).toBeGreaterThanOrEqual(a.roam.x);
        expect(a.y).toBeLessThanOrEqual(a.roam.y + a.roam.h);
      }
    });
  });

  it("does more than stand about over a day, and sleeps at night", () => {
    const a = animal({}, "cattle", "lazy");
    const acts = new Set<string>();
    const scene = around();
    run([a], scene, 240_000, seeded(5), () => acts.add(a.act));
    for (const act of ["graze", "amble", "rest"]) expect(acts).toContain(act);
    scene.hour = 23;
    run([a], scene, 60_000, seeded(5));
    expect(a.act).toBe("sleep");
  });

  it("comes to the near side to ask when it is hungry", () => {
    const a = animal({ hungry: true });
    const scene = around({ farmer: { x: 290, y: 200 } });
    const cues: string[] = [];
    for (let t = 0; t < 4000; t += 33) {
      scene.now += 33;
      for (const { cue } of stepHerd([a], scene, 33, seeded(1))) cues.push(cue);
    }
    expect(a.x).toBeGreaterThan(230);
    expect(cues).toContain("hungry");
  });

  it("greets somebody it trusts, and not a stranger", () => {
    const friend = animal({ tended: false, trust: 5 });
    const stranger = animal({ tended: false, trust: 0 });
    const scene = () => around({ farmer: { x: 280, y: 200 } });
    const one = scene();
    one.now = 1;
    stepHerd([friend], one, 33, seeded(1));
    expect(friend.act).toBe("greet");
    const two = scene();
    stepHerd([stranger], two, 33, seeded(1));
    expect(stranger.act).not.toBe("greet");
  });

  it("gets out of another one's space when the two are set down side by side", () => {
    const herd = [animal({}, "cattle", "bold"), animal({ x: 216 }, "cattle", "bold", 1)];
    expect(clearance(herd[0], herd[1])).toBeLessThan(0.75);
    run(herd, around(), 12_000, seeded(8));
    expect(clearance(herd[0], herd[1])).toBeGreaterThan(0.9);
  });

  it("keeps a young one by its mother, where one without her wanders off", () => {
    const apart = (motherId: string | null) => {
      const roam = { x: 40, y: 40, w: 320, h: 240 };
      const mother = animal({ x: 80, y: 80, roam }, "cattle", "bold");
      const calf = animal({ x: 320, y: 240, roam, motherId, shape: shapeAt("cattle", 0.6) }, "cattle", "curious");
      let total = 0;
      let count = 0;
      const scene = around();
      run([mother, calf], scene, 180_000, seeded(4), () => {
        if (scene.now < 30_000) return;
        total += Math.hypot(mother.x - calf.x, mother.y - calf.y);
        count += 1;
      });
      return total / count;
    };
    const mother = animal({}, "cattle", "bold").id;
    expect(apart(mother)).toBeLessThan(65);
    expect(apart(null)).toBeGreaterThan(90);
  });

  it("never brings a young one through the fence between it and its mother", () => {
    const mother = animal({ x: 260 }, "pig", "bold");
    const lamb = animal({ motherId: mother.id, shape: shapeAt("pig", 0.6) }, "pig", "curious");
    const open = (x: number) => x < 226 || x > 234;
    run([mother, lamb], around({ open }), 60_000, seeded(6), () => expect(lamb.x).toBeLessThan(230));
  });

  it("leaves nobody standing inside another in a pen too tight to wander in", () => {
    let inside = 0;
    let looks = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const roam = { x: 200, y: 200, w: 32, h: 96 };
      const r = seeded(seed);
      const herd = [0, 1, 2].map((n) => animal({ x: 208 + r() * 16, y: 208 + r() * 80, roam }, "pig", "bold", n));
      const scene = around();
      run(herd, scene, 60_000, r, () => {
        if (scene.now < 4000) return;
        for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) {
          looks += 1;
          if (clearance(herd[a], herd[b]) < 0.75) inside += 1;
        }
      });
    }
    expect(inside / looks).toBeLessThan(0.01);
  });

  /** How far each is from the closest of its own kind, on average, once they have had a while. */
  const apart = (over: Partial<HerdSurroundings>, open: HerdSurroundings["open"] = () => true) => {
    let sum = 0;
    let least = Number.POSITIVE_INFINITY;
    const roam = { x: 100, y: 100, w: 200, h: 140 };
    for (const seed of [1, 2, 3, 4]) {
      const r = seeded(seed);
      const herd = [[110, 110], [285, 115], [112, 230], [288, 228], [200, 170]].map(([x, y], n) => newHerdAnimal({ id: `g${seed}-${n}`, kind: "pig", at: { x, y }, roam }));
      run(herd, around({ ...over, open }), 90_000, r);
      for (const a of herd) {
        const mates = herd.filter((other) => other !== a);
        sum += Math.min(...mates.map((other) => Math.hypot(other.x - a.x, other.y - a.y))) / 20;
        least = Math.min(least, ...mates.map((other) => clearance(a, other)));
        expect(open(a.x, a.y)).toBe(true);
      }
    }
    return { mean: sum, least };
  };

  it("draws in to its own kind for the night and in the rain, without lying on anybody", () => {
    const day = apart({ hour: 12 });
    const night = apart({ hour: 23 });
    const rain = apart({ hour: 12, raining: true });
    expect(night.mean).toBeLessThan(35);
    expect(night.least).toBeGreaterThan(0.75);
    expect(night.mean).toBeLessThan(day.mean * 0.75);
    expect(rain.mean).toBeLessThan(day.mean * 0.8);
  });

  it("finds a way to lie by one with a tree between them", () => {
    const roam = { x: 100, y: 100, w: 200, h: 140 };
    const herd = [150, 221].map((x, n) => newHerdAnimal({ id: `h${n}`, kind: "pig", at: { x, y: 170 }, roam }));
    run(herd, around({ hour: 23, open: (x, y) => Math.hypot(x - 186, y - 170) > 6 }), 40_000);
    expect(Math.hypot(herd[0].x - herd[1].x, herd[0].y - herd[1].y)).toBeLessThan(50);
  });

  it("does not leave its own pen to do it", () => {
    apart({ hour: 23 }, (x) => Math.abs(x - 240) > 6);
  });

  it("still gets to him with another one stood in the way", () => {
    const a = animal();
    const b = animal({ x: 226 }, "pig", "bold", 1);
    b.act = "rest";
    b.until = Number.POSITIVE_INFINITY;
    run([a, b], around({ farmer: { x: 270, y: 200 }, heldId: a.id }), 4000);
    expect(Math.hypot(a.x - 270, a.y - 200)).toBeLessThan(34);
  });

  it("meets him when he is on his way to it", () => {
    const a = animal();
    const scene = around({ farmer: { x: 250, y: 200 }, heldId: a.id });
    run([a], scene, 2500);
    expect(Math.hypot(a.x - 250, a.y - 200)).toBeLessThan(34);
  });
});

describe("rounding up", () => {
  it("presses hardest up close and not at all past the flight zone", () => {
    expect(pressureAt(60, 54)).toBe(0);
    expect(pressureAt(10, 54)).toBeGreaterThan(pressureAt(30, 54));
  });

  it("moves away from him, and settles when he backs off", () => {
    const a = animal();
    const scene = around({ farmer: { x: 170, y: 200 }, farmerSpeed: 72, roundUp: roundUp([a]) });
    run([a], scene, 1500);
    expect(a.x).toBeGreaterThan(210);
    scene.farmer = { x: 0, y: 0 };
    scene.farmerSpeed = 0;
    run([a], scene, 2000);
    expect(Math.hypot(a.vx, a.vy)).toBe(0);
  });

  it("can be walked across the yard as a herd", () => {
    const herd = [0, 1, 2, 3, 4, 5].map((i) => animal({ x: 200 + (i % 3) * 34, y: 190 + Math.floor(i / 3) * 34 }, "pig", i % 2 ? "bold" : "curious", i));
    const scene = around({ farmer: { x: 120, y: 205 }, farmerSpeed: 60, roundUp: roundUp(herd) });
    // He walks behind the middle of them, going the way he wants them to go.
    run(herd, scene, 14_000, seeded(2), (s) => {
      const mx = herd.reduce((sum, a) => sum + a.x, 0) / herd.length;
      const my = herd.reduce((sum, a) => sum + a.y, 0) / herd.length;
      const dx = mx - 44 - s.farmer.x;
      const dy = my - s.farmer.y;
      const d = Math.hypot(dx, dy) || 1;
      const step = Math.min(d, 72 * 0.033);
      s.farmer = { x: s.farmer.x + (dx / d) * step, y: s.farmer.y + (dy / d) * step };
    });
    for (const a of herd) expect(a.x).toBeGreaterThan(400);
    expect(largestBunch(herd, scene.roundUp!.ids)).toEqual({ together: 6, total: 6 });
  });

  it("answers the bell sooner the better it has been looked after", () => {
    const pet = animal({ x: 100, trust: 7 });
    const stray = animal({ x: 100, y: 400, trust: 0 });
    expect(bellPull(pet)).toBeGreaterThan(bellPull(stray));
    for (const a of [pet, stray]) {
      const bell = { x: 300, y: a.y };
      run([a], around({ farmer: bell, roundUp: roundUp([a], { bell, bellUntil: 4000 }) }), 3500);
    }
    expect(pet.x).toBeGreaterThan(stray.x);
    expect(stray.x).toBeGreaterThan(110);
  });

  it("never pushes an animal through a fence", () => {
    const herd = [0, 1, 2, 3].map((i) => animal({ x: 200 + i * 12, y: 200 }, "pig", "shy", i));
    const open = (x: number, y: number) => x < 260 && y > 150 && y < 250;
    run(herd, around({ farmer: { x: 180, y: 200 }, farmerSpeed: 72, open, roundUp: roundUp(herd) }), 6000, seeded(4), () => {
      for (const a of herd) expect(open(a.x, a.y)).toBe(true);
    });
  });

  it("has the dog bring a stray back to the bunch", () => {
    const herd = [animal({ x: 200, y: 200 }), animal({ x: 220, y: 206 }, "pig", "bold", 1), animal({ x: 206, y: 220 }, "pig", "bold", 2), animal({ x: 330, y: 210 }, "pig", "bold", 3)];
    const up = roundUp(herd, { dogs: [newHerdDog("d", { x: 160, y: 200 })] });
    const before = 330 - 210;
    run(herd, around({ farmer: { x: 100, y: 205 }, roundUp: up }), 6000, seeded(9));
    const near = Math.min(...herd.slice(0, 3).map((a) => Math.hypot(a.x - herd[3].x, a.y - herd[3].y)));
    expect(near).toBeLessThan(before * 0.6);
  });

  it.each([60, 20, 12])("has the dog work a herd by a fence without turning back and forth, at %i frames a second", (fps) => {
    const ms = 1000 / fps;
    const herd = [0, 1, 2, 3, 4].map((n) => animal({ x: 60 + n * 26, y: 40 + (n % 2) * 22 }, n < 3 ? "pig" : "hen", "bold", n));
    const dog = newHerdDog("d", { x: 20, y: 150 });
    // The far side of the herd from him is over the fence.
    const open = (x: number, y: number) => x > 0 && y > 0 && x < 320 && y < 220;
    const scene = around({ open, farmer: { x: 120, y: 190 }, roundUp: roundUp(herd, { dogs: [dog] }) });
    let shown: FourWay = "down";
    let before: FourWay | null = null;
    let turnedAt = 0;
    let backAndForth = 0;
    for (let t = 0; t < 30_000; t += ms) {
      scene.now = t;
      scene.farmer = { x: 120 + 70 * Math.sin(t / 4000), y: 190 };
      stepHerd(herd, scene, ms, seeded(5));
      expect(open(dog.x, dog.y)).toBe(true);
      const now = fourWay(dog.facing.x, dog.facing.y, shown);
      if (now === shown) continue;
      if (now === before && t - turnedAt < 300) backAndForth += 1;
      before = shown;
      shown = now;
      turnedAt = t;
    }
    expect(backAndForth).toBeLessThanOrEqual(2);
    expect(largestBunch(herd, scene.roundUp?.ids ?? new Set()).together).toBe(5);
  });

  it("brings a whole farm to the bell without one walking through another, or dithering", () => {
    const from = [[-150, -40], [150, -60], [-125, 150], [135, 170], [-170, 60], [168, 45], [40, -215], [-70, -205], [60, 215], [-45, 212], [185, 120], [-180, 130]];
    const bell = { x: 500, y: 500 };
    const herd = from.map(([x, y], i) => animal({ x: 500 + x, y: 500 + y, trust: 6 }, i % 2 ? "cattle" : "pig", "bold", i));
    const shown = new Map<string, FourWay>();
    let turns = 0;
    let nearest = Number.POSITIVE_INFINITY;
    run(herd, around({ farmer: bell, roundUp: roundUp(herd, { bell, bellUntil: 20_000 }) }), 12_000, seeded(6), () => {
      for (const a of herd) {
        const way = fourWay(a.facing.x, a.facing.y, shown.get(a.id) ?? null);
        if (shown.has(a.id) && shown.get(a.id) !== way) turns += 1;
        shown.set(a.id, way);
        for (const b of herd) if (b.id > a.id) nearest = Math.min(nearest, clearance(a, b));
      }
    });
    expect(nearest).toBeGreaterThan(0.75);
    // It was over sixty each when they pushed and turned on the spot.
    expect(turns / herd.length).toBeLessThan(4);
    for (const a of herd) {
      expect(Math.hypot(a.vx, a.vy)).toBe(0);
      expect(Math.hypot(a.x - bell.x, a.y - bell.y)).toBeLessThan(120);
    }
  });

  it("keeps up with a full farm inside a phone's frame", () => {
    const herd = Array.from({ length: 40 }, (_, i) => animal({ x: 200 + (i % 8) * 22, y: 200 + Math.floor(i / 8) * 22 }, i % 2 ? "pig" : "cattle", "bold", i));
    const scene = around({ farmer: { x: 180, y: 220 }, farmerSpeed: 72, roundUp: roundUp(herd, { dogs: [newHerdDog("d", { x: 160, y: 200 })] }) });
    const start = performance.now();
    run(herd, scene, 33 * 600);
    // 600 frames. A phone is several times slower than this machine and has 16 ms a frame.
    expect((performance.now() - start) / 600).toBeLessThan(2);
  });
});

it("gives every kind a flight zone wider than the room it keeps", () => {
  for (const kind of Object.values(HERD_KINDS)) expect(kind.flightZone).toBeGreaterThan(kind.room);
});

describe("fences it cannot be tricked past", () => {
  // Two pieces touching only at a corner, with the animal inside the angle. The server counts that as closed.
  const SQUARE = 16;
  const corner = new Set(["13,12", "12,13"]);
  const open = (x: number, y: number) => !corner.has(`${Math.floor(x / SQUARE)},${Math.floor(y / SQUARE)}`);

  it("is not driven through two pieces that only meet at a corner", () => {
    const sheep = animal({ x: 200, y: 200 });
    // He comes at it from up and left, so it flees down and right, at the join.
    const scene = around({ open, farmer: { x: 170, y: 170 }, farmerSpeed: 80 });
    scene.roundUp = roundUp([sheep]);
    run([sheep], scene, 4000, seeded(3), (s) => {
      s.farmer = { x: Math.min(sheep.x - 24, 200), y: Math.min(sheep.y - 24, 200) };
    });
    expect(Math.floor(sheep.x / SQUARE) >= 13 && Math.floor(sheep.y / SQUARE) >= 13).toBe(false);
  });

  it("steps off a square something was put down on", () => {
    const sheep = animal({ x: 196, y: 200, home: { x: 170, y: 200 } });
    const scene = around({ open: (x, y) => !(Math.floor(x / SQUARE) === 12 && Math.floor(y / SQUARE) === 12) });
    run([sheep], scene, 100);
    expect(scene.open(sheep.x, sheep.y)).toBe(true);
    expect(sheep.x).toBeLessThan(192);
  });
});

describe("a dog's practice", () => {
  it("builds over ten round-ups and no further", () => {
    expect([dogSkill(0), dogSkill(5), dogSkill(10), dogSkill(40)]).toEqual([0, 0.5, 1, 1]);
  });
});
