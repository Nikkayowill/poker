import sharp from "sharp";
import { describe, expect, it } from "vitest";
import farmerRig from "@/public/stackacres-td/characters/farmer.json";
import { FISH_SPECIES } from "@/lib/stackacres/fishing";
import {
  FISH_AT_CHEST,
  FISH_CELL,
  FISH_HELD,
  FISH_TURN_MS,
  HOLD_FRAME_MS,
  LIFT_END_MS,
  LIFT_START_MS,
  fishFlight,
  fishFrame,
  heldOffset,
} from "./fish-catch";
import { CHARACTER_CELL, CHARACTER_FEET_Y } from "./character-frame";
import { bobberSpot } from "./fishing-cast";

/** Where a character's feet are in their frame (the sprite's origin in scene.ts). */
const FEET = { x: CHARACTER_CELL / 2, y: CHARACTER_FEET_Y };

interface Pixels {
  data: Buffer;
  width: number;
  height: number;
}

async function png(path: string): Promise<Pixels> {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

function alpha(image: Pixels, x: number, y: number): number {
  return image.data[(y * image.width + x) * 4 + 3];
}

const farmer = await png("public/stackacres-td/characters/farmer.png");
const fish = await png("public/stackacres-td/common/fish.png");
const hold = farmerRig.meta.frameTags.find((tag) => tag.name === "hold_down")!;

function framePos(index: number): { x: number; y: number } {
  const { frame } = (farmerRig.frames as Record<string, { frame: { x: number; y: number } }>)[String(index)];
  return frame;
}


describe("the farmer's hold_down frames", () => {
  it("are on the sheet with the holds the lift is timed against", () => {
    expect(hold).toBeDefined();
    const holds = [];
    for (let i = hold.from; i <= hold.to; i++) {
      holds.push((farmerRig.frames as Record<string, { duration: number }>)[String(i)].duration);
    }
    expect(holds).toEqual([...HOLD_FRAME_MS]);
  });

  it("hold the fish in front of him, over his body", () => {
    // Where he holds it once he has straightened is on him, not floating beside or over him.
    const at = framePos(hold.to);
    expect(alpha(farmer, at.x + FEET.x + FISH_HELD.x, at.y + FEET.y + FISH_HELD.y)).toBeGreaterThan(0);
  });

  it("start with his hands together at his chest, where the fish lands", () => {
    const at = framePos(hold.from);
    const row = FEET.y + FISH_AT_CHEST.y;
    // Something is drawn there, dead centre.
    expect(alpha(farmer, at.x + FEET.x, at.y + row)).toBeGreaterThan(0);
  });
});

describe("common/fish.png", () => {
  it("has one cell per species, in the order fishFrame reads them", () => {
    expect(fish.height).toBe(FISH_CELL);
    expect(fish.width).toBe(FISH_CELL * FISH_SPECIES.length);
    expect(FISH_SPECIES.map(fishFrame)).toEqual(FISH_SPECIES.map((_, i) => i));
  });
});

describe("fishFlight", () => {
  const stand = { x: 200, y: 100 };
  const from = bobberSpot(stand, "left", 40);
  const to = { x: stand.x + FISH_AT_CHEST.x, y: stand.y + FISH_AT_CHEST.y };
  const flight = fishFlight(from, to);

  it("starts at the float and ends in his hands", () => {
    expect(flight.at(0)).toEqual(from);
    expect(flight.at(flight.ms).x).toBeCloseTo(to.x, 6);
    expect(flight.at(flight.ms).y).toBeCloseTo(to.y, 6);
    expect(flight.at(flight.ms + 500)).toEqual(flight.at(flight.ms));
  });

  it("takes about as long as a Stardew catch, long enough for him to turn first", () => {
    expect(flight.ms).toBeGreaterThan(600);
    expect(flight.ms).toBeLessThan(1200);
    expect(flight.ms).toBeGreaterThan(FISH_TURN_MS);
  });

  it("peaks above his hands and heads toward him", () => {
    let top = Infinity;
    for (let t = 0; t <= flight.ms; t += 5) top = Math.min(top, flight.at(t).y);
    expect(top).toBeLessThan(to.y - 20);
    expect(flight.heading).toBe(1);
    expect(fishFlight(bobberSpot(stand, "right", 40), to).heading).toBe(-1);
  });
});

describe("heldOffset", () => {
  it("sits at his chest, rises with his arms, then stays up", () => {
    expect(heldOffset(0)).toEqual(FISH_AT_CHEST);
    expect(heldOffset(LIFT_START_MS)).toEqual(FISH_AT_CHEST);
    const mid = heldOffset((LIFT_START_MS + LIFT_END_MS) / 2);
    expect(mid.y).toBeLessThan(FISH_AT_CHEST.y);
    expect(mid.y).toBeGreaterThan(FISH_HELD.y);
    expect(heldOffset(LIFT_END_MS)).toEqual(FISH_HELD);
    expect(heldOffset(LIFT_END_MS + 1000)).toEqual(FISH_HELD);
  });
});
