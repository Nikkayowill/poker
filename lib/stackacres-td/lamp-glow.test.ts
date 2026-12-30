import { readFileSync } from "node:fs";
import sharp from "sharp";
import { expect, it } from "vitest";

type Point = { x: number; y: number };
type Prop = Point & { frame: string; atlas?: string; tag?: string; ax: number; ay: number; w: number; h: number; scale: number };
type Area = {
  props: Prop[];
  lights: (Point & { kind: string })[];
  zones: (Point & { tag: string; w: number; h: number })[];
};
const dir = "public/stackacres-td";
const load = (name: string): Area => JSON.parse(readFileSync(`${dir}/areas/${name}/area.json`, "utf8"));
const city = load("city");
const road = load("roadside");
const lampFrame = "district-Street_Lamp_2";
const townPosts = city.props.filter(p => p.frame === lampFrame);
const hidden = townPosts.find(p => p.x === 1240 && p.y === 1772)!;

async function sprite(sheet: string, frame: string) {
  const atlas = JSON.parse(readFileSync(`${dir}/${sheet}.json`, "utf8"));
  const label = `${sheet} / ${frame}`;
  expect(atlas.frames[frame], label).toBeDefined();
  const { x, y, w, h } = atlas.frames[frame].frame;
  const png = sharp(`${dir}/${sheet}.png`);
  const { width, height } = await png.metadata();
  const bounds = `${label} at (${x}, ${y}), ${w}×${h} inside ${width}×${height}`;
  expect(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= width && y + h <= height, bounds).toBe(true);
  return png.extract({ left: x, top: y, width: w, height: h }).ensureAlpha().raw().toBuffer();
}

function propSheet(area: string, p: Prop) {
  // Match the scene's default. A frame existing in decor doesn't help a post rendered from props.
  const atlas = p.atlas ?? `props:${area}`;
  expect([`decor:${area}`, `props:${area}`]).toContain(atlas);
  return `areas/${area}/${atlas.split(":")[0]}`;
}

const byPosition = (a: number[], b: number[]) => a[1] - b[1] || a[0] - b[0];
const glows = (area: Area, kind: "lamp" | "window") =>
  area.lights.filter(l => l.kind === kind).map(l => [l.x, l.y]).sort(byPosition);
const onSprite = (p: Prop, x: number, y: number) => [p.x - p.ax + x * p.scale, p.y - p.ay + y * p.scale];
const townBulb = (p: Prop) => onSprite(p, 6, 19);

it.each(["glow_lamp", "glow_window"])("packs a visible %s inside the shared texture", async frame => {
  const pixels = await sprite("common/sprites", frame);
  expect(pixels.some((value, i) => i % 4 === 3 && value > 0)).toBe(true);
});

it("lights every town bulb exactly once except the post behind the oak", () => {
  expect(townPosts).toHaveLength(18);
  expect(hidden).toBeDefined();
  const visible = townPosts.filter(p => p !== hidden);
  expect(glows(city, "lamp")).toEqual(visible.map(townBulb).sort(byPosition));
});

it("keeps the unlit town bulb behind an opaque part of the oak", async () => {
  const oak = city.props.find(p => p.frame === "district-Tree_Oak_Green_Huge" && p.x === hidden.x && p.y > hidden.y)!;
  expect(oak).toBeDefined();
  const pixels = await sprite(propSheet("city", oak), oak.frame);
  const [bulbX, bulbY] = townBulb(hidden);
  const x = bulbX - (oak.x - oak.ax);
  const y = bulbY - (oak.y - oak.ay);
  expect(pixels[(y * oak.w + x) * 4 + 3]).toBe(255);
});

it("lights both Country Road bulbs exactly once and leaves the reserved bus stop dark", async () => {
  // Road frame numbers change when the atlas is repacked. Identify the shared lamp by its pixels.
  const sheets = new Set(townPosts.map(p => propSheet("city", p)));
  expect([...sheets], "All town streetlamps must reference the same atlas").toHaveLength(1);
  const [sheet] = sheets;
  const lamp = await sprite(sheet, lampFrame);
  const posts: Prop[] = [];
  for (const p of road.props) {
    if (p.w === 28 && p.h === 59 && (await sprite(propSheet("roadside", p), p.frame)).equals(lamp)) posts.push(p);
  }
  expect(posts).toHaveLength(2);
  // The two bases round differently. Measure from the sprite top on this map.
  const bulbs = posts.map(p => onSprite(p, 6, 18)).sort(byPosition);
  expect(glows(road, "lamp")).toEqual(bulbs);
  const stop = road.zones.find(z => z.tag === "bus-stop")!;
  expect(stop).toBeDefined();
  expect(bulbs.some(([x, y]) => x >= stop.x && x < stop.x + stop.w && y >= stop.y && y < stop.y + stop.h)).toBe(false);
});

it("keeps the city's paired window seeds attached to their exported frontages", () => {
  // city_districts.frontage gives each tagged district building two seeds, even after a lot moves.
  const fronts = city.props.filter(p => p.tag && p.frame.startsWith("district-"));
  expect(fronts.length).toBeGreaterThan(0);
  const windows = fronts.flatMap(p => [-p.w / 4, p.w / 4].map(dx =>
    onSprite(p, Math.floor(p.w / 2) + Math.floor(dx), p.h - 63),
  ));
  expect(glows(city, "window")).toEqual(windows.sort(byPosition));
});

it("keeps the Homestead window pair on the farmhouse when its clearing moves", () => {
  const home = load("homestead");
  const house = home.props.find(p => p.tag === "farmhouse")!;
  expect(house).toBeDefined();
  expect(glows(home, "window")).toEqual([62, 104].map(dx => onSprite(house, dx, 104)));
});
