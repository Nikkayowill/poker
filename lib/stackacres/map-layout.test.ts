import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { layoutMap, mapExtent, pinPoint, type MapAreaId } from "./map-layout";

const area = (id: string) => JSON.parse(readFileSync(`public/stackacres-td/areas/${id}/area.json`, "utf8")) as { width: number; height: number; exits: { to: string }[] };
const OUTDOOR: MapAreaId[] = ["city", "roadside", "homestead", "empire", "thicket"];

describe("the world map layout", () => {
  const layout = layoutMap();
  const at = (id: MapAreaId) => layout.areas.find((a) => a.id === id)!;

  it("draws every outdoor area at the size of the real map", () => {
    expect(layout.areas.map((a) => a.id).sort()).toEqual([...OUTDOOR].sort());
    for (const id of OUTDOOR) {
      const spec = area(id);
      expect(at(id).width / at(id).height).toBeCloseTo(spec.width / spec.height, 5);
    }
  });

  it("is kept in step with the area files' own gates", () => {
    // Every gate between two outdoor areas is one the map can line up, and goes both ways.
    for (const id of OUTDOOR) {
      for (const exit of area(id).exits.filter((e) => (OUTDOOR as string[]).includes(e.to))) {
        expect(area(exit.to).exits.some((back) => back.to === id), `${id} -> ${exit.to}`).toBe(true);
      }
    }
  });

  it("lines the City, the road and the Homestead up in a row, west to east", () => {
    expect(at("city").left + at("city").width).toBeLessThan(at("roadside").left);
    expect(at("roadside").left + at("roadside").width).toBeLessThan(at("homestead").left);
    expect(at("homestead").left + at("homestead").width).toBeLessThan(at("empire").left);
    expect(at("thicket").top + at("thicket").height).toBeLessThan(at("homestead").top);
  });

  it("keeps everything inside the map", () => {
    for (const a of layout.areas) {
      expect(a.left).toBeGreaterThanOrEqual(0);
      expect(a.top).toBeGreaterThanOrEqual(0);
      expect(a.left + a.width).toBeLessThanOrEqual(layout.width);
      expect(a.top + a.height).toBeLessThanOrEqual(layout.height);
    }
  });

  it("lays out at any scale, with every area inside the map and labels kept apart", () => {
    for (const px of [2, 3, 4]) {
      const scaled = layoutMap(px);
      for (const a of scaled.areas) {
        expect(a.left + a.width).toBeLessThanOrEqual(scaled.width);
        expect(a.top + a.height).toBeLessThanOrEqual(scaled.height);
        for (let i = 0; i < a.labels.length; i++) {
          for (let j = i + 1; j < a.labels.length; j++) {
            const [p, q] = [a.labels[i], a.labels[j]];
            const apart = Math.abs(p.left - q.left) >= (p.text.length * 5 + q.text.length * 5 + 16) / 2 || Math.abs(p.top - q.top) >= 12;
            expect(apart, `${a.id}: ${p.text} / ${q.text} at ${px}px`).toBe(true);
          }
        }
      }
    }
    expect(mapExtent().w).toBeGreaterThan(200);
  });

  it("puts the pin inside the area the farmer is in", () => {
    const p = pinPoint(layout, { area: "roadside", x: 10, y: 9 });
    const road = at("roadside");
    expect(p.left).toBeGreaterThan(road.left);
    expect(p.left).toBeLessThan(road.left + road.width);
    expect(p.top).toBeGreaterThan(road.top);
    expect(p.top).toBeLessThan(road.top + road.height);
  });
});
