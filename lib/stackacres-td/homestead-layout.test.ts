import { readFileSync } from "node:fs";
import sharp from "sharp";
import { expect, it } from "vitest";
import { isHoeableSoilTile, mapToSoilTile } from "../stackacres/hoeable";
import { HOMESTEAD_WALKABLE_ROWS } from "../stackacres/homestead-ground";
import { HOMESTEAD_DOCK } from "./field";
import { findPath, tileKey } from "./movement";

type Tile = [number, number];
const yard = JSON.parse(readFileSync("public/stackacres-td/areas/homestead/area.json", "utf8")) as {
  width: number;
  height: number;
  tile: number;
  spawn: { x: number; y: number };
  blocked: Tile[];
  ambient: { pond: Tile[] };
  props: { tag?: string; frame: string; flat?: boolean; x: number; y: number; ax: number; ay: number; w: number; h: number; blocks: Tile[] }[];
  exits: { to: string; x: number; y: number; w: number; h: number }[];
};
const blocked = new Set([...yard.blocked, ...yard.props.flatMap(p => p.blocks)].map(([x, y]) => tileKey(x, y)));
const grid = { ...yard, blocked };

it("keeps the farm's static movement grid in sync with the game, including both pier lanes", () => {
  const rows = Array.from({ length: yard.height }, (_, y) =>
    Array.from({ length: yard.width }, (_, x) => blocked.has(tileKey(x, y)) ? "0" : "1").join(""),
  );
  expect(rows).toEqual(HOMESTEAD_WALKABLE_ROWS);
  for (let y = 5; y < 12; y++) expect(rows[y].slice(24, 26)).toBe("11");
});

it("covers every walkable water tile with opaque deck planks", async () => {
  const dock = yard.props.find(p => p.tag === "dock")!;
  expect(dock.flat).toBe(true);
  const dir = "public/stackacres-td/areas/homestead";
  const atlas = JSON.parse(readFileSync(`${dir}/props.json`, "utf8"));
  const { x, y, w, h } = atlas.frames[dock.frame].frame;
  expect(HOMESTEAD_DOCK).toEqual({ x: dock.x - dock.ax, y: dock.y - dock.ay, width: w, height: h });
  const alpha = await sharp(`${dir}/props.png`)
    .extract({ left: x, top: y, width: w, height: h }).extractChannel("alpha").raw().toBuffer();
  const overWater = yard.ambient.pond.filter(([tx, ty]) => !blocked.has(tileKey(tx, ty)));
  expect(overWater).toHaveLength(8);
  for (const [tx, ty] of overWater) {
    const left = tx * yard.tile - (dock.x - dock.ax);
    const top = ty * yard.tile - (dock.y - dock.ay);
    expect(left >= 0 && top >= 0 && left + yard.tile <= w && top + yard.tile <= h).toBe(true);
    for (let row = top; row < top + yard.tile; row++) {
      const start = row * w + left;
      expect(alpha.subarray(start, start + yard.tile).every(a => a === 255)).toBe(true);
    }
  }
});

it("keeps every path and bed from the fenced yard usable", () => {
  // 052d662c, one 64-bit mask per row. Bit x marks an open tile or a legal bed.
  const open = [
    0xe000000000000000n, 0xfbffd80000000000n, 0x7f7efc0000000000n, 0x7bfbfe0000000000n,
    0x7fbf6f0000000000n, 0x7df7ff0003000000n, 0x7fffff3f03000200n, 0x7fffff3f83000f00n,
    0x7eefff37c3703f80n, 0x777fffffffff7fc0n, 0x7ffdffffffffffc2n, 0x7dffffffdffff006n,
    0x7ffffffffffff606n, 0x0007fffffffff606n, 0x3ff7fffffffff7f6n, 0x3ff7ffffffe007f6n,
    0x2df7fff80fe007f6n, 0x3ff400000fe007f6n, 0x3ff400000fe00ff4n, 0x3ff400000fe00406n,
    0x3dfc00000dfffffen, 0x3ffc0003ff9fffc6n, 0x3ffff6ffdffffffen, 0x3ff7fffbffffffden,
    0x3ff7ffffffff7ffen, 0x3f77ff07fffffefen, 0x37f7ff07fc3ffffen, 0x3ff7fffffc3ffffan,
    0x0187ffffc03ffffen, 0x7fffffefc018003en, 0x7ffcffffc1dc403en, 0x7fffbfffec5fe026n,
    0xffffffffec4c203en, 0xffffffefefdc2006n, 0xffffffffefcfbffen, 0x7fff3fffe01ffffen,
    0x7ffffffffffffffen, 0x7bffffffffc77fffn, 0x7fffffffffc7ffffn, 0x2ffffffffff7efben,
    0x7ffffffffff9fffen, 0x5fcfffffffdf7ffen, 0x6f00fffffffffffcn, 0x7e007ffffffffffen,
    0x7e007fbffffffffen, 0x7f00fffffffffdfen, 0x7f81fffffffffff6n, 0x7fbffbffff7ffffen,
    0x7ffdfffffdfbf7fen, 0x6dfff7f6dfdfbeden, 0x7fefff7ffffefffan, 0x0000000000000000n,
  ];
  const beds = [
    0x0000000000000000n, 0x0000000000000000n, 0x0000000000000000n, 0x0000020000000000n,
    0x0000020000000000n, 0x0001fe0000000000n, 0x0003fe0100000200n, 0x00007e0000000f00n,
    0x00007e0000703f80n, 0x0000000003ff7fc0n, 0x1000000000fffe00n, 0x007c000000c00000n,
    0x07fc00000cc00604n, 0x000400000cc00604n, 0x000400000cc007f0n, 0x000400000c4007f0n,
    0x000400000c4007f0n, 0x000400000c4007f0n, 0x000400000cc007f0n, 0x0004000008c00000n,
    0x0004000000000702n, 0x0004000200000302n, 0x0004000000000000n, 0x0004000000000000n,
    0x0004000000000000n, 0x000400000007c000n, 0x00060000000fc000n, 0x0006000000000000n,
    0x000407c000000010n, 0x1ff00f8000000010n, 0x1fe00f80c1c00000n, 0x40000f80ec500000n,
    0x00279f806c4c0000n, 0x00ff3f806fcc0002n, 0x007e7f806fcc001en, 0x00fe3ffe6002000en,
    0x00fcfffe7f030000n, 0x00f9e3ffff032000n, 0x03f9e3ffff03e000n, 0x01f3ffffff01c190n,
    0x01f3ffffff0171f0n, 0x03cfffe7ff0378f0n, 0x0300ffc7ff03f000n, 0x1e007f0ffffff000n,
    0x1e007f3ffffff000n, 0x02006040f000c000n, 0x000040800000c000n, 0x0000000000000000n,
    0x0000000000000000n, 0x0000000000000000n, 0x0000000000000000n, 0x0000000000000000n,
  ];
  for (let y = 0; y < yard.height; y++) {
    for (let x = 0; x < yard.width; x++) {
      const bit = 1n << BigInt(x);
      const { tx, ty } = mapToSoilTile(x, y);
      if (open[y] & bit) expect(blocked.has(tileKey(x, y)), tileKey(x, y)).toBe(false);
      if (beds[y] & bit) expect(isHoeableSoilTile(tx, ty), tileKey(x, y)).toBe(true);
    }
  }
});

it("opens the lawns and former fence lines to the hoe", async () => {
  const { data, info } = await sharp("public/stackacres-td/areas/homestead/ground-0.png")
    .raw().toBuffer({ resolveWithObject: true });
  const size = info.width / yard.width;
  for (const [x, y] of [[3, 15], [7, 16], [24, 30], [26, 35], [51, 18], [55, 21], [62, 22]]) {
    const { tx, ty } = mapToSoilTile(x, y);
    expect(blocked.has(tileKey(x, y))).toBe(false);
    expect(isHoeableSoilTile(tx, ty)).toBe(true);
    const centre = ((y + 0.5) * size * info.width + (x + 0.5) * size) * info.channels;
    const [red, green, blue] = data.subarray(centre, centre + 3);
    expect(green, tileKey(x, y)).toBeGreaterThan(Math.max(red, blue));
  }
});

it("keeps small yard debris from blocking multiple squares", () => {
  for (const p of yard.props) {
    if (p.w <= 16 && p.h <= 16) expect(p.blocks.length).toBeLessThanOrEqual(1);
  }
  for (const [x, y] of [[14, 23], [16, 23], [37, 6], [40, 4]]) {
    expect(blocked.has(tileKey(x, y))).toBe(false);
  }
});

it.each(yard.exits)("keeps the route to $to open from spawn", exit => {
  const target = { x: exit.x + exit.w / 2, y: exit.y + exit.h / 2 };
  expect(findPath(grid, yard.spawn, target).at(-1)).toEqual(target);
});
