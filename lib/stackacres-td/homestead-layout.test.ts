import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { isHoeableSoilTile, mapToSoilTile } from "../stackacres/hoeable";
import { HOMESTEAD_WALKABLE_ROWS } from "../stackacres/homestead-ground";
import { findPath, tileKey } from "./movement";

type Tile = [number, number];
const yard = JSON.parse(readFileSync("public/stackacres-td/areas/homestead/area.json", "utf8")) as {
  width: number;
  height: number;
  tile: number;
  spawn: { x: number; y: number };
  blocked: Tile[];
  props: { w: number; h: number; blocks: Tile[] }[];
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

it("keeps every pre-facelift path and fence door walkable", () => {
  // Original area.json, one 64-bit mask per row. Bit x is set for open ground.
  const open = [
    0xe000000000000000n, 0xe000000000000000n, 0x70001c0000000000n, 0x70009e0000000000n,
    0x700d0e0000000000n, 0x7803fe0003000000n, 0x380ffe1f03000200n, 0x3003fe1f83000f00n,
    0x5003fe17c3703f80n, 0x5003ffffffff7fc0n, 0x1c6dffffffffffc0n, 0x7dffffffdffff004n,
    0x7ffffffffffff606n, 0x0007fffffffff606n, 0x3ff7fffffffff7f6n, 0x3ff7ffffffc007f0n,
    0x01f7fff80fc007f0n, 0x3ff400000fc007f6n, 0x3ff400000fc007f4n, 0x39f4000008c00406n,
    0x39fc0000080007fen, 0x3ffc0003ff1fff82n, 0x3ffc0003dfffff12n, 0x3ff7fff3fffe3f1en,
    0x3e37fffffffe3f00n, 0x2637ff07fffffedcn, 0x27f7ff07fc3ffff8n, 0x3ff7ff07fc3ffff0n,
    0x0187ffc7c03fff98n, 0x7fffffc7c0180018n, 0x7ffcffffc1d80006n, 0x7ffcbfffec580006n,
    0xffffffffec4c001en, 0xffffffefefcc0006n, 0xffffffffefcc001en, 0x7fff3fffe01ffffen,
    0x03ffffffffff3ffen, 0x03ffffffff873fffn, 0x07ffffffff87ff9fn, 0x07ffffffff81cf9en,
    0x07ffffffffe17ffcn, 0x07cfffffffdf7ffcn, 0x0f00fffffffffff0n, 0x7e007f3ffffffff8n,
    0x7e007f3ffffffff8n, 0x1f00fffffc7ff5c0n, 0x1201e1fc3407e7c0n, 0x100340fc20000018n,
    0x000140dc00000000n, 0x0001400006000000n, 0x3000000806000700n, 0x0000000000000000n,
  ];
  const closed = [...yard.blocked, ...yard.props.flatMap(p => p.blocks)]
    .filter(([x, y]) => open[y] & (1n << BigInt(x)));
  expect(closed).toEqual([]);
});

it("preserves the exact pre-facelift bed locations, including the old plots", () => {
  const beds = Array.from({ length: yard.height }, (_, y) =>
    Array.from({ length: yard.width }, (_, x) => {
      const { tx, ty } = mapToSoilTile(x, y);
      return isHoeableSoilTile(tx, ty) ? "1" : "0";
    }).join(""),
  ).join("");
  // Row-major soil eligibility before the facelift (680 beds).
  expect(createHash("sha256").update(beds).digest("hex")).toBe(
    "491780c4190cc0350c8b4650b20c1bfaa2459f7f374251887d21d5ce170b4f04",
  );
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
