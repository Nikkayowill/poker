import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ARENA, ENEMIES, WEAPONS } from "./content";
import { COLUMNS, FRAME, frameFor, facingFor, GUN_ART, handAt, LOOKS, muzzleAt, SHEETS, sheetFor, STRIDE_PER_FRAME, WALK_FRAMES } from "./people";
import { readPng } from "./png-size";

describe("facing", () => {
  it("faces the nearest of the four ways", () => {
    expect(facingFor(0)).toBe("right");
    expect(facingFor(Math.PI / 2)).toBe("down");
    expect(facingFor(Math.PI)).toBe("left");
    expect(facingFor(-Math.PI / 2)).toBe("up");
    expect(facingFor(0.7)).toBe("right");
    expect(facingFor(0.9)).toBe("down");
    expect(facingFor(-2.6)).toBe("left");
  });
});

describe("walk frames", () => {
  it("stands on column 0 and walks columns 1 to 8, a step per stride", () => {
    expect(frameFor("down", 123, false)).toBe(2 * COLUMNS);
    expect(frameFor("up", 0, true)).toBe(1);
    expect(frameFor("right", STRIDE_PER_FRAME, true)).toBe(3 * COLUMNS + 2);
    const seen = new Set<number>();
    for (let walked = 0; walked < STRIDE_PER_FRAME * WALK_FRAMES; walked += 1) seen.add(frameFor("left", walked, true));
    expect(seen.size).toBe(WALK_FRAMES);
    expect(frameFor("left", STRIDE_PER_FRAME * WALK_FRAMES, true)).toBe(frameFor("left", 0, true));
  });
});

describe("the gun in hand", () => {
  it("reaches out along the aim, further sideways than up and down", () => {
    expect(handAt(0).x).toBeGreaterThan(8);
    expect(handAt(Math.PI).x).toBeLessThan(-8);
    expect(Math.abs(handAt(Math.PI / 2).y - handAt(0).y)).toBeLessThan(Math.abs(handAt(0).x));
  });

  it("holds it in a different hand place for each way the survivor faces, always inside the frame", () => {
    for (const aim of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const hand = handAt(aim);
      expect(Math.abs(hand.x)).toBeLessThan(FRAME);
      expect(Math.abs(hand.y)).toBeLessThan(FRAME);
    }
    expect(handAt(0).x).toBeGreaterThan(handAt(Math.PI).x);
  });

  it("lets the shot leave past the hand, along the aim", () => {
    const body = { x: 100, y: 100 };
    for (const id of Object.keys(GUN_ART)) {
      const tip = muzzleAt(body, 0, id);
      expect(tip.x, id).toBeGreaterThan(body.x + handAt(0).x);
    }
  });
});

describe("the art on disk", () => {
  it("has a sheet of nine by four frames for every look", () => {
    for (const name of SHEETS) {
      const path = `public/stackstrike/art/people/${name}.png`;
      expect(existsSync(path), name).toBe(true);
      expect(readPng(path)).toEqual({ width: FRAME * COLUMNS, height: FRAME * 4 });
    }
  });

  it("dresses every kind of zombie, and gives each a sheet by its id", () => {
    for (const id of Object.keys(ENEMIES)) {
      expect(LOOKS[id], id).toBeDefined();
      for (let n = 0; n < 9; n += 1) expect(LOOKS[id].sheets).toContain(sheetFor(id, n));
    }
  });

  it("has a gun picture for every weapon, the size and grip the code expects", () => {
    const manifest = JSON.parse(readFileSync("public/stackstrike/art/guns.json", "utf8")) as typeof GUN_ART;
    for (const id of Object.keys(WEAPONS)) {
      expect(existsSync(`public/stackstrike/art/gun-${id}.png`), id).toBe(true);
      expect(GUN_ART[id], id).toEqual(manifest[id]);
      expect(readPng(`public/stackstrike/art/gun-${id}.png`), id).toEqual({ width: GUN_ART[id].w, height: GUN_ART[id].h });
    }
  });

  it("has every picture the map is dressed with", () => {
    for (const art of new Set(ARENA.props.map((prop) => prop.art))) expect(existsSync(`public/stackstrike/art/world/${art}.png`), art).toBe(true);
    for (const name of ["grass", "mud-0", "mud-1", "mud-2", "fence", "post"]) expect(existsSync(`public/stackstrike/art/world/${name}.png`), name).toBe(true);
  });
});
