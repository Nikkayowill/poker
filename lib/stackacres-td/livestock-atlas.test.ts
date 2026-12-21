import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { STACKACRES_LIVESTOCK } from "@/lib/stackacres/catalogue";
import { breedForStock } from "@/components/arcade/stackacres-td/livestock";

const atlas = JSON.parse(readFileSync(path.join(process.cwd(), "public/stackacres-td/common/livestock.json"), "utf8")) as {
  frames: Record<string, unknown>;
  breeds: Record<string, { idle: number; walk: number; eat: number }>;
};
const homestead = JSON.parse(readFileSync(path.join(process.cwd(), "public/stackacres-td/areas/homestead/area.json"), "utf8")) as {
  props: { x: number; y: number; frame: string }[];
  animals?: { breed: string }[];
};

function hasFrames(breed: string): boolean {
  const meta = atlas.breeds[breed];
  if (!meta) return false;
  return (["idle", "walk", "eat"] as const).every((anim) =>
    ["right", "up", "left", "down"].every((dir) => Array.from({ length: meta[anim] }, (_, i) => `${breed}_${anim}_${dir}_${i}`).every((f) => f in atlas.frames)),
  );
}

describe("livestock atlas", () => {
  it("draws every animal a player can buy, in both id parities", () => {
    for (const stock of STACKACRES_LIVESTOCK) {
      for (const id of ["a", "b"]) {
        const breed = breedForStock(stock, id);
        expect(breed, stock).not.toBeNull();
        expect(hasFrames(breed!), `${stock} -> ${breed}`).toBe(true);
      }
    }
  });

  it("keeps an empty doghouse and provides frames for purchased pets", () => {
    expect(homestead.props.some(({ x, y }) => x === 357 && y === 345)).toBe(true);
    expect(homestead.animals ?? []).toEqual([]);
    expect(hasFrames("cat")).toBe(true);
    expect(hasFrames("dog")).toBe(true);
  });
});
