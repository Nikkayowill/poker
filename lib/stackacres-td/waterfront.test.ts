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
  [504, 424, 728, 424], // hotel to the garden
  [456, 744, 680, 744], // market to Cedar Court
  [440, 1192, 680, 1192], // allotments to the orchard
  [664, 1496, 888, 1496], // southern crossing
  [736, 1144, 952, 1144], // between the flower beds
  [800, 840, 800, 984], // full fishing pier
  [840, 408, 952, 408], // across the hotel entrance
])("walks directly from (%i,%i) to (%i,%i) with taps and the stick", (x, y, endX, endY) => {
  const from = { x, y };
  const to = { x: endX, y: endY };
  const dir = { x: endX - x, y: endY - y };
  expect(findPath(grid, from, to)).toEqual([to]);
  expect(steer(grid, from, dir, Math.hypot(dir.x, dir.y))).toEqual(to);
});

it("keeps flower beds, the sale barn, cliffs and water solid and connects the park to every cast", () => {
  for (const [x, y] of [[47, 68], [58, 68], [62, 83], [4, 5], [8, 5], [68, 5], ...city.ambient.pond]) {
    expect(grid.blocked.has(tileKey(x, y)), tileKey(x, y)).toBe(true);
  }
  for (const { anchor } of CITY_BANKS) {
    expect(tilePath(grid, [12, 23], [Math.floor(anchor.x / city.tile), Math.floor(anchor.y / city.tile)])).not.toBeNull();
  }
});

it("keeps Country Road open between the farm and town with only the Supply Board on the verge", () => {
  const road = load("roadside");
  const { grid } = areaMapOf(road);
  expect(road.exits.map(exit => exit.to).sort()).toEqual(["city", "homestead"]);
  expect(road.props.filter(prop => prop.tag).map(prop => prop.tag)).toEqual(["signpost"]);
  for (const exit of road.exits) {
    const gate = { x: exit.x + exit.w / 2, y: exit.y + exit.h / 2 };
    expect(findPath(grid, road.spawn, gate).at(-1)).toEqual(gate);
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

it("leaves the open surface above the Homestead dock clear for the shader", async () => {
  const sheet = sharp(`${assets}/homestead/decor.png`);
  const strip = await sheet.extract({ left: 6, top: 4, width: 380, height: 49 }).ensureAlpha().raw().toBuffer();
  expect(strip.some((value, i) => i % 4 === 3 && value !== 0)).toBe(false);
});
