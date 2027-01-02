import { describe, expect, it } from "vitest";
import homestead from "@/public/stackacres-td/areas/homestead/area.json";
import farmer from "@/public/stackacres-td/characters/farmer.json";
import ray from "@/public/stackacres-td/characters/ray.json";
import { ARRIVAL_FPS, ARRIVAL_SECONDS, LANDINGS, arrivalCamera, arrivalLine, arrivalPoses, homesteadShot } from "./arrival-timing";

describe("Homecoming contact sheet", () => {
  it("matches the 16 measured impacts in the 59-second mix", () => {
    expect(ARRIVAL_SECONDS * ARRIVAL_FPS).toBe(1418);
    expect(Object.values(LANDINGS).flat().sort((a, b) => a - b)).toEqual([
      276, 291, 306, 321, 522, 534, 540, 546, 552, 558, 564, 570, 576, 582, 594, 606,
    ]);
  });

  it("plants the correct boot on each impact in both live atlases", () => {
    const tag = (atlas: typeof farmer | typeof ray, name: string) => {
      const { from, to } = atlas.meta.frameTags.find(t => t.name === name)!;
      return Object.values(atlas.frames).slice(from, to + 1);
    };
    const down = tag(farmer, "walk_down");
    const right = tag(farmer, "walk_right");
    const left = tag(ray, "walk_left");
    for (const [actor, contacts, steps] of [
      ["farmer", LANDINGS.stairs, [down[0], down[4], right[0], right[4]]],
      ["farmer", LANDINGS.farmer, [right[0], right[4]]],
      ["ray", LANDINGS.ray, [left[0], left[3]]],
    ] as const) {
      contacts.forEach((frame, i) => {
        const plant = steps[i % steps.length];
        expect(arrivalPoses(frame)[actor]).toBe(plant);
        expect(arrivalPoses(frame - 1)[actor].frame).not.toEqual(plant.frame);
      });
    }
    const cycle = Array.from({ length: 24 }, (_, i) => arrivalPoses(522 + i).farmer);
    expect([...new Set(cycle)]).toEqual(right);
    for (let frame = 620; frame < 1154; frame++) {
      expect(tag(farmer, "idle_right")).toContain(arrivalPoses(frame).farmer);
      expect(tag(ray, "idle_left")).toContain(arrivalPoses(frame).ray);
    }
    expect(tag(farmer, "idle_up")).toContain(arrivalPoses(1180).farmer);
    expect(tag(ray, "idle_up")).toContain(arrivalPoses(1180).ray);
  });

  it("keeps every frame on the Homestead and the coach aligned with the lane", () => {
    let last = homesteadShot(0);
    for (let f = 0; f < ARRIVAL_SECONDS * ARRIVAL_FPS; f++) {
      const t = f / ARRIVAL_FPS;
      const shot = homesteadShot(t);
      expect(shot.x - 320 / shot.zoom).toBeGreaterThanOrEqual(0);
      expect(shot.x + 320 / shot.zoom).toBeLessThanOrEqual(homestead.width * homestead.tile);
      expect(shot.y - 180 / shot.zoom).toBeGreaterThanOrEqual(0);
      expect(shot.y + 180 / shot.zoom).toBeLessThanOrEqual(homestead.height * homestead.tile);
      expect(Math.hypot(shot.x - last.x, shot.y - last.y)).toBeLessThan(3);
      expect(Math.abs(shot.zoom - last.zoom)).toBeLessThan(0.006);
      const stage = arrivalCamera(t);
      expect(stage.zoom).toBeLessThanOrEqual(1.2);
      const ground = (y: number) => shot.y + (y - stage.y) * stage.zoom / shot.zoom;
      // Both the tyres and the feet stay on the same dirt even as the camera rises.
      expect(ground(278)).toBeCloseTo(418.4);
      expect(ground(294)).toBeCloseTo(431.2);
      last = shot;
    }
  });

  it("gives Ray his lines in order, each up long enough to type out and read", () => {
    const said: string[] = [];
    for (let f = 0; f < ARRIVAL_SECONDS * ARRIVAL_FPS; f++) {
      const line = arrivalLine(f);
      if (line && line !== said.at(-1)) said.push(line);
    }
    expect(said).toHaveLength(6);
    expect(said[0]).toBe("There you are. Glad to see you!");
    expect(said[5]).toBe("Welcome home, bud.");
    for (const line of said) {
      let frames = 0;
      for (let f = 0; f < ARRIVAL_SECONDS * ARRIVAL_FPS; f++) if (arrivalLine(f) === line) frames++;
      // No quicker than 18 letters a second.
      expect(frames / ARRIVAL_FPS, line).toBeGreaterThan(line.length / 18);
    }
  });
});
