import { expect, it } from "vitest";
import type Phaser from "phaser4";
import { HandRig } from "@/components/arcade/stackacres-td/hand-rig";
import { mapToSoilTile } from "../stackacres/hoeable";
import type { SoilTile } from "../stackacres/soil";
import { HAND_HOME } from "./hand-route";
import { type Grid, tileKey } from "./movement";

function rig() {
  const plays: string[] = [];
  const object = {
    anims: {},
    play: ({ key }: { key: string }) => plays.push(key),
    setPosition: () => object, setOrigin: () => object, setSmoothness: () => object, setDepth: () => object,
  };
  const scene = {
    textures: { exists: () => true }, anims: { createFromAseprite: () => undefined },
    add: { sprite: () => object, ellipse: () => object },
  } as unknown as Phaser.Scene;
  const hand = new HandRig(scene, o => o);
  hand.setHired(true, "homestead");
  let time = 0;
  function walk(grid: Grid, beds: SoilTile[], frames: number, reduced = false) {
    for (let i = 0; i < frames; i++) {
      hand.update(time += 100, 100, grid, { x: 0, y: 0 }, reduced, beds);
      const { x, y } = hand.position;
      expect(grid.blocked.has(tileKey(Math.floor(x / 16), Math.floor(y / 16)))).toBe(false);
    }
  }
  return { hand, plays, walk };
}

const bed = (x: number, y: number, order = 1): SoilTile => ({ ...mapToSoilTile(x, y), order, origin: "purchased" });
const open = { width: 40, height: 32, tile: 16, blocked: new Set<string>() };
const wall = Array.from({ length: open.height }, (_, y) => tileKey(25, y));
const sealed = { ...open, blocked: new Set(wall) };
const gap = { ...open, blocked: new Set(wall.filter(key => key !== "25,20")) };

it("heads out at hire, reroutes to a relocated bed through the only gap and works once", () => {
  const { hand, walk, plays } = rig();
  const beds = [bed(34, 23)];
  walk(open, beds, 2);
  expect(hand.position.x).toBeGreaterThan(HAND_HOME.x);
  hand.queue([{ slot: 1, kind: "harvest" }]);
  walk(open, beds, 3);
  walk(gap, [bed(30, 25)], 80);
  expect(hand.position).toEqual({ x: 488, y: 408 });
  expect(plays.filter(key => key.startsWith("harvest"))).toEqual(["harvest_up"]);
  expect(hand.busy).toBe(false);
});

it.each([false, true])("skips blocked jobs and recovers after a fence opens, reduced motion %s", reduced => {
  const { hand, walk, plays } = rig();
  const beds = [bed(30, 23)];
  hand.queue([{ slot: 1, kind: "water" }]);
  walk(sealed, beds, 4, reduced);
  expect(hand.label).toContain("No reachable beds");
  expect(plays).not.toContain("water_up");
  hand.queue([{ slot: 1, kind: "water" }, { slot: 2, kind: "harvest" }]);
  walk(sealed, [...beds, bed(23, 23, 2)], 30, reduced);
  expect(plays).toContain("harvest_up");
  expect(plays).not.toContain("water_up");
  hand.queue([{ slot: 1, kind: "water" }]);
  walk(gap, beds, 80, reduced);
  expect(plays).toContain("water_up");
  expect(hand.label).toContain("Waiting");
  walk(sealed, beds, 2, reduced);
  expect(hand.position).toEqual(HAND_HOME);
});
