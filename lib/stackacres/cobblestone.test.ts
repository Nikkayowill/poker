import { describe, expect, it } from "vitest";

import { FAR_FIELD_MAP_X, isFarFieldHoeable } from "./far-field-ground";
import { isHomesteadHoeableMapTile } from "./hoeable";
import {
  isPathableMapTile,
} from "./cobblestone";

describe("paths", () => {
  it("go wherever the hoe could break ground, on either map", () => {
    let home: [number, number] | null = null;
    for (let y = 0; y < 52 && !home; y++) for (let x = 0; x < 64; x++) if (isHomesteadHoeableMapTile(x, y)) { home = [x, y]; break; }
    expect(home).not.toBeNull();
    expect(isPathableMapTile(home![0], home![1])).toBe(true);
    let far: [number, number] | null = null;
    for (let y = 1; y < 29 && !far; y++) for (let x = 1; x < 39; x++) if (isFarFieldHoeable(x, y)) { far = [x, y]; break; }
    expect(isPathableMapTile(FAR_FIELD_MAP_X + far![0], far![1])).toBe(true);
    expect(isPathableMapTile(0, 0)).toBe(false);
  });
});
