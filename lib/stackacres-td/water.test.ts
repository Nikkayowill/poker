import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  filmSheetSize,
} from "./water";

const ASSETS = "public/stackacres-td";

function pngSize(path: string): { width: number; height: number } {
  const bytes = readFileSync(path);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe("the exported water pictures", () => {
  it("lay the film sheet out the way the engine reads it", () => {
    expect(pngSize(`${ASSETS}/common/water-film.png`)).toEqual(filmSheetSize());
  });
});

