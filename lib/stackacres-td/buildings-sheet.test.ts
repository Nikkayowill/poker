import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const BASE = path.join(process.cwd(), "public/stackacres-td/common/buildings");

interface Atlas {
  frames: Record<string, { frame: { x: number; y: number; w: number; h: number }; trimmed: boolean; sourceSize: { w: number; h: number } }>;
  meta: { size: { w: number; h: number } };
}

describe("the buildings sheet", () => {
  const header = readFileSync(`${BASE}.png`).subarray(0, 24);
  const width = header.readUInt32BE(16);
  const height = header.readUInt32BE(20);
  const atlas = JSON.parse(readFileSync(`${BASE}.json`, "utf8")) as Atlas;

  it("is packed, and narrow enough for a phone that takes pictures only 2,048 wide", () => {
    // buildings.py lays the buildings in one row: 3,762 wide, three quarters empty, 6.5 MB unpacked. Wider or
    // heavier than this means it was run without `python3 -I art/stackacres-td/limezu/repack_atlases.py .` after it.
    expect(width, "run repack_atlases.py").toBeLessThanOrEqual(2048);
    expect(height, "run repack_atlases.py").toBeLessThanOrEqual(2048);
    expect(width * height * 4, "run repack_atlases.py").toBeLessThan(3 * 1048576);
    expect(atlas.meta.size).toEqual({ w: width, h: height });
  });

  it("keeps every building whole, inside the sheet and clear of its neighbours", () => {
    const frames = Object.entries(atlas.frames);
    expect(frames.length).toBeGreaterThanOrEqual(20);
    for (const [name, { frame, trimmed, sourceSize }] of frames) {
      // Moved, never cut down: see-through.ts reads a building's own pixels by its size.
      expect(trimmed, name).toBe(false);
      expect(sourceSize, name).toEqual({ w: frame.w, h: frame.h });
      expect(frame.x >= 0 && frame.y >= 0 && frame.x + frame.w <= width && frame.y + frame.h <= height, name).toBe(true);
      for (const [other, { frame: b }] of frames) {
        if (other === name) continue;
        const apart = frame.x + frame.w <= b.x || b.x + b.w <= frame.x || frame.y + frame.h <= b.y || b.y + b.h <= frame.y;
        expect(apart, `${name} overlaps ${other}`).toBe(true);
      }
    }
  });
});
