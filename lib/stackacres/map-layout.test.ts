import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { layoutMap, pinPoint, type MapAreaId } from "./map-layout";

const area = (id: string) => JSON.parse(readFileSync(`public/stackacres-td/areas/${id}/area.json`, "utf8")) as { width: number; height: number; exits: { to: string }[] };
const OUTDOOR: MapAreaId[] = ["city", "roadside", "homestead", "empire", "thicket"];

describe("the world map layout", () => {
  const layout = layoutMap();
  const at = (id: MapAreaId) => layout.areas.find((a) => a.id === id)!;

  it("is kept in step with the area files' own gates", () => {
    for (const id of OUTDOOR) {
      for (const exit of area(id).exits.filter((e) => (OUTDOOR as string[]).includes(e.to))) {
        expect(area(exit.to).exits.some((back) => back.to === id), `${id} -> ${exit.to}`).toBe(true);
      }
    }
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
