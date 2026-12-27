import sharp from "sharp";
import { CHARACTER_CELL, CHARACTER_FEET_Y } from "./character-frame";
import { describe, expect, it } from "vitest";
import farmerRig from "@/public/stackacres-td/characters/farmer.json";
import {
  NIBBLE_MAX_MS,
  NIBBLE_MIN_MS,
  CAST_SHOWN_ABOVE_FEET,
  CAST_MAX_REACH,
  CAST_SIDES,
  CAST_MIN_REACH,
  CAST_SWEEP_MS,
  ROD_TIP,
  besideBoats,
  bobberSpot,
  castPowerAt,
  castReach,
  castHeadroom,
  castAnimKey,
  castAnims,
  castSideFor,
  isCancellable,
  rodOutFrame,
  rollNibbleMs,
  type CastBeat,
  type CastPhase,
} from "./fishing-cast";
import { FISH_TURN_MS } from "./fish-catch";

/** The rig's own tag table, so a re-export of the sheet moves these tests. */
const TAGS = new Map(farmerRig.meta.frameTags.map((tag) => [tag.name, tag] as const));

describe("castAnims", () => {
  it("only ever names frames the rig actually has", () => {
    // The sheet keys its frames by index as a string, which is also how
    // Phaser names them once the aseprite loader has it.
    const last = Object.keys(farmerRig.frames).length - 1;
    for (const anim of castAnims()) {
      for (const frame of anim.frames) {
        expect(frame).toBeGreaterThanOrEqual(0);
        expect(frame).toBeLessThanOrEqual(last);
      }
    }
  });

  it("plays the pack's own row for every beat, and the rig file matches the sheet", () => {
    for (const side of CAST_SIDES) {
      const frames = (beat: CastBeat) => castAnims().find((a) => a.key === castAnimKey(beat, side))!.frames;
      const from = (row: string) => TAGS.get(`${row}_${side}`)!.from;
      const to = (row: string) => TAGS.get(`${row}_${side}`)!.to;
      expect(frames("cast")[0]).toBeGreaterThanOrEqual(from("throw"));
      expect(frames("cast").at(-1)).toBe(to("throw"));
      expect([frames("nibble")[0], frames("nibble").at(-1)]).toEqual([from("wait"), to("wait")]);
      // He heaves on it, and the rod is out in front at least as long as it is up.
      const heaves = frames("tension").filter((f) => f >= from("pull") && f <= to("pull"));
      expect(heaves.length).toBeGreaterThan(0);
      expect(heaves.length * 2).toBeLessThanOrEqual(frames("tension").length);
      expect(frames("reel")[0]).toBe(from("caught"));
      expect(frames("reel").at(-1)).toBeLessThanOrEqual(to("caught"));
    }
  });

  it("has the line in before he turns to take the fish", () => {
    const reel = castAnims().find((a) => a.key === castAnimKey("reel", "left"))!;
    expect(reel.frames.length * reel.frameMs).toBeLessThanOrEqual(FISH_TURN_MS);
  });

  it("registers every side of every beat under a unique key", () => {
    const keys = castAnims().map((a) => a.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toHaveLength(16);
  });
});

describe("rodOutFrame", () => {
  it("holds the first frame of the wait, where the rod is already out", () => {
    for (const side of CAST_SIDES) expect(rodOutFrame(side)).toBe(String(TAGS.get(`wait_${side}`)!.from));
  });
});

describe("rollNibbleMs", () => {
  it("stays inside the wait the suspense is tuned for", () => {
    expect(rollNibbleMs(() => 0)).toBe(NIBBLE_MIN_MS);
    expect(rollNibbleMs(() => 0.5)).toBe((NIBBLE_MIN_MS + NIBBLE_MAX_MS) / 2);
    // Math.random never returns 1, so the top of the range is the open end.
    expect(rollNibbleMs(() => 0.999)).toBeLessThan(NIBBLE_MAX_MS);
  });
});

describe("castSideFor", () => {
  it("turns toward the water, not toward the walk that got him there", () => {
    expect(castSideFor(232, 196)).toBe("left");
    expect(castSideFor(160, 240)).toBe("right");
  });

  it("faces left when he is standing on the water's own column", () => {
    expect(castSideFor(200, 200)).toBe("left");
  });
});

describe("bobberSpot", () => {
  it("throws the line out over the water on the side he is facing", () => {
    const stand = { x: 232, y: 424 };
    expect(bobberSpot(stand, "left", 40).x).toBeLessThan(stand.x);
    expect(bobberSpot(stand, "right", 40).x).toBeGreaterThan(stand.x);
    expect(bobberSpot(stand, "left", 40).y).toBe(bobberSpot(stand, "right", 40).y);
    expect(bobberSpot(stand, "up", 40).y).toBeLessThan(stand.y);
    expect(bobberSpot(stand, "down", 40).y).toBeGreaterThan(stand.y);
    expect(bobberSpot(stand, "up", 40).x).toBe(stand.x);
    expect(bobberSpot(stand, "down", 40).x).toBe(stand.x);
  });
});

describe("isCancellable", () => {
  it("lets a player back out before the fish is on, and not after", () => {
    const cancellable: CastPhase[] = ["cast", "nibble"];
    const locked: CastPhase[] = ["aim", "tension", "landing", "show", "reel", "snap"];
    for (const phase of cancellable) expect(isCancellable(phase)).toBe(true);
    for (const phase of locked) expect(isCancellable(phase)).toBe(false);
  });
});

describe("castHeadroom", () => {
  it("lifts the camera just far enough to clear the HUD at the end of the dock", () => {
    const hud = 57;
    const room = castHeadroom(44, hud);
    // The view's top edge can now sit this far above the map, which leaves
    // the caption over his fish exactly at the HUD's bottom edge.
    expect(44 - CAST_SHOWN_ABOVE_FEET - -room).toBe(hud);
  });

  it("leaves the camera on the map when he is nowhere near its top", () => {
    expect(castHeadroom(400, 57)).toBe(0);
  });
});

describe("ROD_TIP", () => {
  it("names a drawn rod pixel on every frame the rod is out", async () => {
    const { data, info } = await sharp("public/stackacres-td/characters/farmer.png").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const frames = farmerRig.frames as Record<string, { frame: { x: number; y: number } }>;
    for (const [name, tip] of Object.entries(ROD_TIP)) {
      const { frame } = frames[name];
      // The sprite's origin is his feet, in the middle of the frame and CHARACTER_FEET_Y down it.
      const x = frame.x + CHARACTER_CELL / 2 + tip.x;
      const y = frame.y + CHARACTER_FEET_Y + tip.y;
      expect(data[(y * info.width + x) * 4 + 3], `rod tip on frame ${name}`).toBe(255);
    }
  });

  it("covers every frame of every beat", () => {
    for (const anim of castAnims()) for (const f of anim.frames) expect(ROD_TIP[String(f)], `${anim.key} frame ${f}`).toBeDefined();
  });

  it("starts at his hands, not his head", async () => {
    // The rod's lowest pixel on the frames he waits on, side on: level with his hands, 8 px under his chin.
    const { data, info } = await sharp("public/stackacres-td/wardrobe/layers/tools.png").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const frames = farmerRig.frames as Record<string, { frame: { x: number; y: number } }>;
    for (const side of ["left", "right"] as const) {
      const { frame } = frames[rodOutFrame(side)];
      let lowest = 0;
      for (let y = 0; y < CHARACTER_CELL; y++)
        for (let x = 0; x < CHARACTER_CELL; x++) if (data[((frame.y + y) * info.width + frame.x + x) * 4 + 3] > 0) lowest = y;
      expect(CHARACTER_FEET_Y - lowest).toBeLessThanOrEqual(8);
    }
  });
});

describe("the power bar", () => {
  it("fills over one sweep, empties over the next, and goes round again", () => {
    expect(castPowerAt(0)).toBe(0);
    expect(castPowerAt(CAST_SWEEP_MS / 2)).toBeCloseTo(0.5);
    expect(castPowerAt(CAST_SWEEP_MS)).toBe(1);
    expect(castPowerAt(CAST_SWEEP_MS * 1.5)).toBeCloseTo(0.5);
    expect(castPowerAt(CAST_SWEEP_MS * 2)).toBeCloseTo(0);
    expect(castPowerAt(CAST_SWEEP_MS * 2.25)).toBeCloseTo(0.25);
  });

  it("throws farther the fuller it is", () => {
    expect(castReach(0)).toBe(CAST_MIN_REACH);
    expect(castReach(1)).toBe(CAST_MAX_REACH);
    expect(castReach(0.5)).toBeGreaterThan(castReach(0.4));
  });
});

describe("besideBoats", () => {
  it("drops the float in the water below a moored boat, and leaves any other spot alone", () => {
    expect(besideBoats("homestead", { x: 340, y: 90 })).toEqual({ x: 340, y: 106 });
    expect(besideBoats("homestead", { x: 300, y: 90 })).toEqual({ x: 300, y: 90 });
    expect(besideBoats("city", { x: 880, y: 950 })).toEqual({ x: 880, y: 968 });
    expect(besideBoats("nowhere", { x: 340, y: 90 })).toEqual({ x: 340, y: 90 });
  });
});
