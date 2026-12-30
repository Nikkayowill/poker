import { readFileSync } from "node:fs";
import sharp from "sharp";
import { expect, it } from "vitest";

type Point = { x: number; y: number };
type Prop = Point & { frame: string; ax: number; ay: number; w: number; h: number };
type Area = { props: Prop[]; lights: (Point & { kind: string })[] };
const dir = "public/stackacres-td/areas";
const city: Area = JSON.parse(readFileSync(`${dir}/city/area.json`, "utf8"));
const road: Area = JSON.parse(readFileSync(`${dir}/roadside/area.json`, "utf8"));
const lampFrame = "district-Street_Lamp_2";
const townPosts = city.props.filter(p => p.frame === lampFrame);
const hidden = townPosts.find(p => p.x === 1240 && p.y === 1772)!;

function sprite(sheet: string, frame: string) {
  const atlas = JSON.parse(readFileSync(`${dir}/${sheet}.json`, "utf8"));
  const { x, y, w, h } = atlas.frames[frame].frame;
  return sharp(`${dir}/${sheet}.png`).extract({ left: x, top: y, width: w, height: h }).ensureAlpha().raw().toBuffer();
}

const byPosition = (a: number[], b: number[]) => a[1] - b[1] || a[0] - b[0];
const glows = (area: Area) => area.lights.filter(l => l.kind === "lamp").map(l => [l.x, l.y]).sort(byPosition);
const townBulb = (post: Prop) => [post.x - 8, post.y - 40];

it("lights every town bulb exactly once except the post behind the oak", () => {
  expect(townPosts).toHaveLength(18);
  expect(hidden).toBeDefined();
  const visible = townPosts.filter(p => p !== hidden);
  expect(glows(city)).toEqual(visible.map(townBulb).sort(byPosition));
});

it("keeps the unlit town bulb behind an opaque part of the oak", async () => {
  const oak = city.props.find(p => p.frame === "district-Tree_Oak_Green_Huge" && p.x === hidden.x && p.y > hidden.y)!;
  expect(oak).toBeDefined();
  const pixels = await sprite("city/decor", oak.frame);
  const [bulbX, bulbY] = townBulb(hidden);
  const x = bulbX - (oak.x - oak.ax);
  const y = bulbY - (oak.y - oak.ay);
  expect(pixels[(y * oak.w + x) * 4 + 3]).toBe(255);
});

it("lights both Country Road bulbs exactly once and leaves the reserved bus stop dark", async () => {
  // Road frame numbers change when the atlas is repacked. Identify the shared lamp by its pixels.
  const lamp = await sprite("city/decor", lampFrame);
  const posts: Prop[] = [];
  for (const p of road.props) {
    if (p.w === 28 && p.h === 59 && (await sprite("roadside/props", p.frame)).equals(lamp)) posts.push(p);
  }
  // The two bases round differently. Measure from the sprite top on this map.
  const bulbs = posts.map(p => [p.x - 8, p.y - p.ay + 18]).sort(byPosition);
  expect(bulbs).toEqual([[82, 65], [82, 157]]);
  expect(glows(road)).toEqual(bulbs);
});
