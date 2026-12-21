import type Phaser from "phaser";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AmbientAnims, type AmbientAnim, clockFrame, frameAt, inHours, spotPhase } from "@/components/arcade/stackacres-td/ambient-anim";

const AREAS = ["homestead", "city", "empire", "roadside", "thicket", "barn", "workshop", "farmhouse", "grocery", "lounge", "gym", "postoffice"];

interface AnimSheet {
  frames: Record<string, { frame: { w: number; h: number } }>;
  anims: AmbientAnim[];
}

describe("the looping animations", () => {
  it("steps through every frame in turn and wraps", () => {
    const spec = { frames: ["a", "b", "c"], ms: 100 };
    expect([0, 99, 100, 250, 300].map((t) => frameAt(spec, t, 0))).toEqual([0, 0, 1, 2, 0]);
  });

  it("starts two copies at different points", () => {
    expect(spotPhase(100, 200)).not.toBe(spotPhase(140, 200));
    expect(spotPhase(100, 200)).toBeGreaterThanOrEqual(0);
    expect(spotPhase(100, 200)).toBeLessThan(1);
  });

  it("reads an evening-to-morning span across midnight", () => {
    expect(inHours(20, [18, 7])).toBe(true);
    expect(inHours(3, [18, 7])).toBe(true);
    expect(inHours(12, [18, 7])).toBe(false);
    expect(inHours(9, [8, 17])).toBe(true);
  });

  it.each(AREAS)("%s: every loop's frames are in its sheet and it sits on the map", (area) => {
    const sheet = JSON.parse(readFileSync(`public/stackacres-td/areas/${area}/anims.json`, "utf8")) as AnimSheet;
    const map = JSON.parse(readFileSync(`public/stackacres-td/areas/${area}/area.json`, "utf8")) as { width: number; height: number; tile: number };
    for (const loop of sheet.anims) {
      expect(loop.frames.length).toBeGreaterThan(1);
      expect(loop.ms).toBeGreaterThan(0);
      for (const frame of loop.frames) expect(sheet.frames[frame]).toBeDefined();
      expect(loop.x).toBeGreaterThanOrEqual(0);
      expect(loop.y).toBeGreaterThanOrEqual(0);
      expect(loop.x).toBeLessThanOrEqual(map.width * map.tile);
      expect(loop.y).toBeLessThanOrEqual(map.height * map.tile);
    }
  });
});

// Use the shipped atlas metadata and a minimal image double to exercise the
// scene clock without starting Phaser or relying on a wall-clock timer.
function cityLoops(specs: AmbientAnim[]) {
  const sheet = JSON.parse(readFileSync("public/stackacres-td/areas/city/anims.json", "utf8")) as AnimSheet;
  const images: ReturnType<typeof image>[] = [];
  function image(x = 0, y = 0, key = "", name = "") {
    return {
      x, y, key, frame: { name }, width: 0, height: 0, visible: true, depth: 0,
      setFrame(id: string) {
        this.frame.name = id;
        const { w, h } = sheet.frames[id].frame;
        this.width = w;
        this.height = h;
        return this;
      },
      setTexture(texture: string, id: string) { this.key = texture; return this.setFrame(id); },
      setPosition(left: number, top: number) { this.x = left; this.y = top; return this; },
      setOrigin() { return this; },
      setCrop() { return this; },
      setDepth(depth: number) { this.depth = depth; return this; },
      setVisible(on: boolean) { this.visible = on; return this; },
    };
  }
  const scene = {
    textures: { exists: () => true, get: () => ({ customData: { anims: specs } }) },
    add: { image(x: number, y: number, key: string, name: string) {
      const sprite = image(x, y, key, name).setFrame(name);
      images.push(sprite);
      return sprite;
    } },
  };
  const loops = new AmbientAnims(scene as unknown as Phaser.Scene, object => object);
  return { loops, images, image };
}

const city = JSON.parse(readFileSync("public/stackacres-td/areas/city/anims.json", "utf8")) as AnimSheet;

it("stops before the crossing, turns on green and yields to reduced motion and delivery hours", () => {
  const signal = city.anims.find(a => a.signal)!;
  const cars = city.anims.filter(a => a.traffic !== undefined);
  const { loops, images } = cityLoops([signal, ...cars]);
  loops.build("city");
  const [light, car] = images;
  loops.update(3000, 12, false);
  const stop = car.x;
  loops.update(4900, 12, false);
  expect(car.visible).toBe(true);
  expect(car.x).toBe(stop);
  expect(light.frame.name).toBe(signal.frames[0]);
  loops.update(10800, 12, false);
  expect(light.frame.name).toBe(signal.frames[2]);
  expect(car.x).toBeLessThan(stop);
  expect(car.frame.name).toBe(cars[0].frames[3]);
  loops.update(13500, 12, false);
  expect(car.frame.name).toBe(cars[0].frames[6]);
  loops.update(13500, 12, true);
  expect(car.visible).toBe(false);
  loops.update(13500, 17.8, false);
  expect(car.visible).toBe(false);
  loops.update(27000, 12, false);
  expect(images.slice(1).map(i => i.visible)).toEqual([false, true, false]);
});

it("moves every windmill depth strip together without adding a second tower", () => {
  const mill = city.anims.find(a => a.replaces === "c145_0")!;
  const { loops, images, image } = cityLoops([mill]);
  const first = image(), last = image();
  loops.build("city", [{
    spec: { frame: mill.replaces!, x: mill.x, y: mill.y },
    image: first as unknown as Phaser.GameObjects.Image,
    extras: [last as unknown as Phaser.GameObjects.Image],
  }]);
  expect(images).toHaveLength(0);
  loops.update(0, 12, false);
  const start = first.frame.name;
  loops.update(mill.ms, 12, false);
  expect(first.frame.name).not.toBe(start);
  expect(last.frame.name).toBe(first.frame.name);
});

it("keeps both city towers on farm time, including noon and midnight", () => {
  const clocks = city.anims.filter(a => a.clock);
  expect(clocks).toHaveLength(4);
  for (const dial of clocks) expect(new Set(dial.frames).size).toBe(12);
  expect(clockFrame("hours", 12)).toBe(0);
  expect(clockFrame("minutes", 0)).toBe(0);
  const { loops, images } = cityLoops(clocks);
  loops.build("city");
  loops.update(0, 21.5, true);
  clocks.forEach((dial, i) => {
    expect(images[i].frame.name).toBe(dial.frames[dial.clock === "hours" ? 9 : 6]);
  });
});
