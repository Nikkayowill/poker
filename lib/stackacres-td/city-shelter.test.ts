import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { AreaSpec } from "@/components/arcade/stackacres-td/scene-settings";
import { FRESH_REVIVAL, revivalGateShows } from "@/lib/stackacres/revival";

const city: AreaSpec = JSON.parse(readFileSync("public/stackacres-td/areas/city/area.json", "utf8"));
const chapel = city.props.find(p => p.tag === "chapel")!;
const shelter = city.props.filter(p => p.revival?.institution === "shelter");
const visible = (stage: number) => shelter.filter(p => revivalGateShows(p.revival!, { ...FRESH_REVIVAL, shelter: stage }));

it("keeps the shelter approach and light anchors clear at every stage", () => {
  expect([0, 1, 2, 3].map(stage => visible(stage).length)).toEqual([5, 3, 2, 4]);
  for (const p of shelter) {
    const left = p.x - p.ax;
    const top = p.y - p.ay;
    expect(p.blocks, p.frame).toEqual([]);
    expect(Math.abs(p.x - chapel.x), p.frame).toBeLessThan(chapel.w);
    expect(left + p.w <= chapel.x - city.tile || left >= chapel.x + city.tile, p.frame).toBe(true);
    expect(city.lights.some(({ x, y }) =>
      x >= left && x < left + p.w && y >= top && y < top + p.h), p.frame).toBe(false);
  }
});

it("adds supper around the planter below the chapel sign and above the market roof", () => {
  const kept = visible(2);
  const done = visible(3);
  expect(done).toEqual(expect.arrayContaining(kept));
  const supper = done.filter(p => !kept.includes(p)).sort((a, b) => a.y - b.y);
  expect(supper).toHaveLength(2);
  const [pot, table] = supper;
  const planter = kept.find(p => p.y > chapel.y)!;
  const hall = city.props.find(p => p.tag === "markethall")!;
  // At one CSS pixel per map unit the phone sign is 34px tall, centred 42px above the steps.
  expect(pot.y - pot.ay).toBeGreaterThanOrEqual(chapel.y - 42 + 17);
  expect(pot.y).toBeLessThan(planter.y - planter.ay);
  expect(table.y - table.ay).toBeGreaterThan(planter.y);
  expect(table.y).toBeLessThanOrEqual(hall.y - hall.ay);
});
