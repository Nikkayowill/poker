import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

type Area = { props: { frame: string; x: number; y: number }[]; lights: { kind: string; x: number; y: number }[] };

it("hangs every town lamp's glow on its bulb", () => {
  const { props, lights } = JSON.parse(readFileSync("public/stackacres-td/areas/city/area.json", "utf8")) as Area;
  const bulbs = new Set(props.filter(p => p.frame === "district-Street_Lamp_2").map(p => `${p.x - 8},${p.y - 40}`));
  const lamps = lights.filter(l => l.kind === "lamp").map(l => `${l.x},${l.y}`);
  expect(lamps.length).toBeGreaterThan(0);
  expect(lamps.filter(at => !bulbs.has(at))).toEqual([]);
});
