import { readFileSync } from "node:fs";
import sharp from "sharp";
import { expect, it } from "vitest";
import { findPath, steer, tileKey, tilePath } from "./movement";
import { areaMapOf, type AreaSpecForRoutines } from "./npc-routine";
import { CITY_BANKS } from "./city-fishing";

const assets = "public/stackacres-td/areas";
type Area = Omit<AreaSpecForRoutines, "props"> & {
  ambient: { pond: [number, number][] };
  spawn: { x: number; y: number };
  props: { tag?: string; atlas?: string; frame: string; w: number; h: number; blocks: [number, number][] }[];
};
function load(name: string): Area {
  return JSON.parse(readFileSync(`${assets}/${name}/area.json`, "utf8"));
}
const city = load("city");
const { grid } = areaMapOf(city);

it.each([
  [1192, 760, 1192, 1064], // road bridge
  [1392, 840, 1392, 1048], // footbridge
  [152, 840, 536, 840], // across the west junction
  [168, 968, 536, 968], // aisle between the flower beds
  [600, 776, 1128, 776], // south of the market
  [168, 1096, 360, 1096], // behind the condos
  [1096, 904, 1592, 904], // canal bank
])("walks directly from (%i,%i) to (%i,%i) with taps and the stick", (x, y, endX, endY) => {
  const from = { x, y };
  const to = { x: endX, y: endY };
  const dir = { x: endX - x, y: endY - y };
  expect(findPath(grid, from, to)).toEqual([to]);
  expect(steer(grid, from, dir, Math.hypot(dir.x, dir.y))).toEqual(to);
});

it("keeps flower beds, the sale barn, trunks and water solid and connects the park to every cast", () => {
  for (const [x, y] of [[12, 58], [22, 61], [118, 62], [115, 59], [68, 55], [101, 55], ...city.ambient.pond]) {
    expect(grid.blocked.has(tileKey(x, y)), tileKey(x, y)).toBe(true);
  }
  for (const { anchor } of CITY_BANKS) {
    expect(tilePath(grid, [15, 60], [Math.floor(anchor.x / city.tile), Math.floor(anchor.y / city.tile)])).not.toBeNull();
  }
});

it("keeps a route from the workshop door to the main work mat and back out", () => {
  const shop = load("workshop");
  const { grid } = areaMapOf(shop);
  const mat = { x: 130, y: 76 };
  expect(findPath(grid, shop.spawn, mat).at(-1)).toEqual(mat);
  expect(findPath(grid, mat, { x: 48, y: 188 }).at(-1)).toEqual({ x: 48, y: 188 });
  expect(shop.props.find(p => p.tag === "workshop")?.blocks).toContainEqual([8, 3]);
});

it.each(["city", "homestead"])("%s loads the new scenery at native size without extra obstacles", async name => {
  const dir = `${assets}/${name}`;
  const decor = JSON.parse(readFileSync(`${dir}/decor.json`, "utf8"));
  const { width, height } = await sharp(`${dir}/decor.png`).metadata();
  const props = load(name).props.filter(p => p.atlas === `decor:${name}`);
  expect(props.length).toBeGreaterThan(0);
  for (const prop of props) {
    const { x, y, w, h } = decor.frames[prop.frame].frame;
    expect([w, h]).toEqual([prop.w, prop.h]);
    expect(x + w).toBeLessThanOrEqual(width!);
    expect(y + h).toBeLessThanOrEqual(height!);
    expect(prop.blocks).toEqual([]);
  }
});
