import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const FOLDER = path.join(process.cwd(), "public/stackacres-td/characters");
/** Read as a plain grid of cells by the wardrobe and two stylesheets. See trim_characters.py. */
const KEPT_AS_GRID = new Set(["farmer", "iris"]);
const CELL = 80;
const MB = 1048576;

interface Sheet {
  frames: Record<string, {
    frame: { x: number; y: number; w: number; h: number };
    trimmed: boolean;
    spriteSourceSize: { x: number; y: number; w: number; h: number };
    sourceSize: { w: number; h: number };
  }>;
  meta: { size: { w: number; h: number }; frameTags: { name: string; from: number; to: number }[] };
}

function pngSize(file: string): { width: number; height: number } {
  const header = readFileSync(file).subarray(0, 24);
  return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
}

const names = readdirSync(FOLDER).filter((file) => file.endsWith(".png")).map((file) => file.slice(0, -4));
/** What the browser holds for a sheet once it is unpacked: four bytes a pixel, whatever the file weighs. */
const unpacked = (name: string) => {
  const { width, height } = pngSize(path.join(FOLDER, `${name}.png`));
  return width * height * 4;
};

describe("the character sheets", () => {
  it("are packed tightly, all but the two read as a grid", () => {
    expect(names.length).toBeGreaterThan(40);
    for (const name of names) {
      if (KEPT_AS_GRID.has(name)) continue;
      // An unpacked townsperson was 4.4 to 6.6 MB; packed, about 0.3. A sheet over 1 MB has been regenerated
      // without `python3 -I art/stackacres-td/limezu/trim_characters.py .` being run after it.
      expect(unpacked(name), `${name}.png is not packed: run trim_characters.py`).toBeLessThan(MB);
    }
  });

  it("stay within what a phone can hold when the whole town is loaded", () => {
    const total = names.reduce((sum, name) => sum + unpacked(name), 0);
    // 274 MB before packing, 28 MB after, nearly half of that the two grid sheets.
    expect(total).toBeLessThan(34 * MB);
  });

  it("say where each cut-down frame belongs in its cell", () => {
    for (const name of names) {
      const sheet = JSON.parse(readFileSync(path.join(FOLDER, `${name}.json`), "utf8")) as Sheet;
      const size = pngSize(path.join(FOLDER, `${name}.png`));
      expect(sheet.meta.size, name).toEqual({ w: size.width, h: size.height });
      const frames = Object.entries(sheet.frames);
      for (const tag of sheet.meta.frameTags) expect(sheet.frames[String(tag.to)], `${name} ${tag.name}`).toBeDefined();
      for (const [key, frame] of frames) {
        const where = `${name} frame ${key}`;
        expect(frame.sourceSize, where).toEqual({ w: CELL, h: CELL });
        expect(frame.frame.x >= 0 && frame.frame.y >= 0, where).toBe(true);
        expect(frame.frame.x + frame.frame.w, where).toBeLessThanOrEqual(size.width);
        expect(frame.frame.y + frame.frame.h, where).toBeLessThanOrEqual(size.height);
        expect(frame.spriteSourceSize.w, where).toBe(frame.frame.w);
        expect(frame.spriteSourceSize.h, where).toBe(frame.frame.h);
        expect(frame.spriteSourceSize.x + frame.frame.w, where).toBeLessThanOrEqual(CELL);
        expect(frame.spriteSourceSize.y + frame.frame.h, where).toBeLessThanOrEqual(CELL);
        expect(frame.trimmed, where).toBe(!KEPT_AS_GRID.has(name));
      }
    }
  });
});

describe("the opening film's own picture of Ray", () => {
  it("is a plain grid of 80 by 80 cells, whatever happens to the map's sheet of him", () => {
    // stackacres-intro.tsx draws him cell by cell from this file. It must never be the packed sheet.
    const { width, height } = pngSize(path.join(process.cwd(), "public/stackacres/films/ray.png"));
    expect(width % CELL).toBe(0);
    expect(height % CELL).toBe(0);
    expect(width).toBe(1440);
  });
});
