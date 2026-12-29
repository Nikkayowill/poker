import { describe, expect, it } from "vitest";
import { createState } from "../sim";
import { house } from "../sim/test-kit";
import { GUESS_LIFE_MS, predictPosition, ShotGuesser } from "./predict";

const still = { x: 0, y: 0 };
const right = { x: 1, y: 0 };

describe("a guest's own movement", () => {
  it("starts from the host's word", () => {
    expect(predictPosition(null, { x: 50, y: 60 }, still, 165, 14, [], 1 / 60)).toEqual({ x: 50, y: 60 });
  });

  it("moves ahead of the host and is eased back", () => {
    const next = predictPosition({ x: 100, y: 0 }, { x: 100, y: 0 }, right, 160, 14, [], 0.1);
    expect(next.x).toBeGreaterThan(100);
    expect(next.x).toBeLessThan(116);
  });

  it("jumps to the host when the two are far apart", () => {
    expect(predictPosition({ x: 0, y: 0 }, { x: 900, y: 0 }, still, 165, 14, [], 1 / 60)).toEqual({ x: 900, y: 0 });
  });

  it("does not walk into a wall", () => {
    const wall = { x: 110, y: -50, w: 20, h: 100 };
    const next = predictPosition({ x: 95, y: 0 }, { x: 95, y: 0 }, right, 200, 14, [wall], 0.05);
    expect(next.x).toBeLessThanOrEqual(96);
  });
});

describe("a guest's own shots", () => {
  const player = () => createState(1, house()).players[0];

  it("fires at the gun's rate", () => {
    const shots = new ShotGuesser();
    const me = player();
    expect(shots.guess(me, true, 1000)).toBe(true);
    expect(shots.guess(me, true, 1001)).toBe(false);
    expect(shots.guess(me, true, 5000)).toBe(true);
  });

  it("stays quiet with no trigger, a reload or an empty gun", () => {
    const shots = new ShotGuesser();
    const me = player();
    expect(shots.guess(me, false, 1000)).toBe(false);
    me.reloadLeft = 1;
    expect(shots.guess(me, true, 1000)).toBe(false);
    me.reloadLeft = 0;
    me.ammo[me.weaponIndex] = 0;
    expect(shots.guess(me, true, 1000)).toBe(false);
  });

  it("matches each confirmation to one guess, and forgets old ones", () => {
    const shots = new ShotGuesser();
    const me = player();
    shots.guess(me, true, 1000);
    expect(shots.confirm()).toBe(true);
    expect(shots.confirm()).toBe(false);
    shots.guess(me, true, 5000);
    shots.expire(5000 + GUESS_LIFE_MS);
    expect(shots.confirm()).toBe(false);
  });
});
