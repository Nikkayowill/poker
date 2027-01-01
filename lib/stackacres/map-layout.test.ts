import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TOWN_BUYERS } from "./town-buyers";
import { layoutMap, pinNoteFits, pinPoint, type MapAreaId } from "./map-layout";

const area = (id: string) => JSON.parse(readFileSync(`public/stackacres-td/areas/${id}/area.json`, "utf8")) as { width: number; height: number; exits: { to: string }[] };
const OVERVIEW = JSON.parse(readFileSync("public/stackacres-td/map/overview.json", "utf8")) as { areas: Record<string, { labels: { text: string; y: number }[] }> };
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

  it.each([3, 4])("keeps every label inside its area and off its name, at %i px a tile", (px) => {
    for (const a of layoutMap(px).areas) {
      const nameEnds = 4 + a.name.length * 7 + 12;
      for (const label of a.labels) {
        expect(label.top, `${a.name}: ${label.text}`).toBeLessThan(a.height);
        const left = label.left - (label.text.length * 5.5 + 10) / 2;
        expect(left > nameEnds || label.top >= 28, `${a.name}: ${label.text}`).toBe(true);
      }
    }
  });

  it("names every shop that buys from the farm", () => {
    const names = at("city").labels.map((l) => l.text);
    // The booth occupies one stall inside the Farmers’ Market.
    for (const [id, buyer] of Object.entries(TOWN_BUYERS)) {
      expect(names).toContain(id === "market-booth" ? "Farmers’ Market" : buyer.title);
    }
  });

  it.each([3, 4])("keeps each label close to the place it names, at %i px a tile", (px) => {
    for (const a of layoutMap(px).areas) {
      for (const label of a.labels) {
        const place = OVERVIEW.areas[a.id].labels.filter((l) => l.text === label.text);
        expect(Math.min(...place.map((l) => Math.abs(l.y * px - label.top))), `${a.name}: ${label.text}`).toBeLessThanOrEqual(30);
      }
    }
  });

  it("leaves out the pin's note where it would cover a place's name", () => {
    const home = at("homestead");
    const well = home.labels.find((l) => l.text === "Well")!;
    expect(pinNoteFits(layout, { left: home.left + well.left, top: home.top + well.top - 16 })).toBe(false);
    expect(pinNoteFits(layout, { left: home.left + home.width - 40, top: home.top + home.height - 30 })).toBe(true);
  });
});
