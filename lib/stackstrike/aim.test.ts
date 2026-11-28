import { describe, expect, it } from "vitest";
import { aimToward, leadPoint, MAX_LEAD_SECONDS, newTrigger, readTrigger, shotFired, TAP_BUFFER, targetUnder, updateLock, type Target } from "./aim";

const STEP = 1 / 60;
const zombie = (id: number, x: number, y: number, vel = { x: 0, y: 0 }): Target => ({ id, pos: { x, y }, radius: 10, vel });

describe("aiming at a thumb", () => {
  it("points from the player to the thumb", () => {
    expect(aimToward({ x: 100, y: 100 }, { x: 200, y: 100 }, 30, 1)).toBeCloseTo(0);
    expect(aimToward({ x: 100, y: 100 }, { x: 100, y: 200 }, 30, 1)).toBeCloseTo(Math.PI / 2);
    expect(aimToward({ x: 100, y: 100 }, { x: 40, y: 40 }, 30, 1)).toBeCloseTo(-Math.PI * 0.75);
  });

  it("keeps the last aim when the thumb is on top of the player", () => {
    expect(aimToward({ x: 100, y: 100 }, { x: 110, y: 95 }, 30, 2.2)).toBe(2.2);
  });

  it("does not wobble: a few pixels of thumb at range barely turn the gun", () => {
    const a = aimToward({ x: 0, y: 0 }, { x: 200, y: 0 }, 30, 0);
    const b = aimToward({ x: 0, y: 0 }, { x: 200, y: 3 }, 30, 0);
    expect(Math.abs(a - b)).toBeLessThan(0.02);
  });
});

describe("the zombie under a thumb", () => {
  const from = { x: 0, y: 0 };

  it("finds a zombie the touch lands on or near", () => {
    expect(targetUnder({ x: 104, y: 3 }, [zombie(1, 100, 0)], 8, from, [])?.id).toBe(1);
    expect(targetUnder({ x: 117, y: 0 }, [zombie(1, 100, 0)], 8, from, [])?.id).toBe(1);
    expect(targetUnder({ x: 130, y: 0 }, [zombie(1, 100, 0)], 8, from, [])).toBeNull();
  });

  it("takes the one nearest the touch when two overlap", () => {
    expect(targetUnder({ x: 108, y: 0 }, [zombie(1, 100, 0), zombie(2, 112, 0)], 8, from, [])?.id).toBe(2);
  });

  it("ignores a zombie behind a wall", () => {
    const wall = { x: 50, y: -50, w: 10, h: 100 };
    expect(targetUnder({ x: 100, y: 0 }, [zombie(1, 100, 0)], 8, from, [wall])).toBeNull();
  });
});

describe("locking on", () => {
  const targets = [zombie(1, 100, 0), zombie(2, 200, 0)];
  const seen = () => true;
  const thumb = { x: 50, y: 50 };

  it("locks on to the zombie under the thumb", () => {
    expect(updateLock(null, thumb, targets[0], targets, seen, 28)?.id).toBe(1);
  });

  it("stays locked while the zombie walks out from under a still thumb", () => {
    const lock = { id: 1, at: thumb };
    expect(updateLock(lock, thumb, null, targets, seen, 28)).toBe(lock);
  });

  it("does not jump to a different zombie that wanders under the thumb", () => {
    const lock = { id: 1, at: thumb };
    expect(updateLock(lock, thumb, targets[1], targets, seen, 28)).toBe(lock);
  });

  it("lets go when the thumb slides away, and takes the new zombie", () => {
    const lock = { id: 1, at: thumb };
    const slid = { x: 90, y: 50 };
    expect(updateLock(lock, slid, targets[1], targets, seen, 28)?.id).toBe(2);
    expect(updateLock(lock, slid, null, targets, seen, 28)).toBeNull();
  });

  it("lets go of a zombie that died or is out of sight", () => {
    const lock = { id: 1, at: thumb };
    expect(updateLock(lock, thumb, null, [targets[1]], seen, 28)).toBeNull();
    expect(updateLock(lock, thumb, null, targets, () => false, 28)).toBeNull();
  });
});

describe("leading a moving zombie", () => {
  const from = { x: 0, y: 0 };

  it("aims straight at one that stands still", () => {
    expect(leadPoint(from, { pos: { x: 100, y: 0 }, vel: { x: 0, y: 0 } }, 900)).toEqual({ x: 100, y: 0 });
  });

  it("aims ahead of one crossing its path, so the bullet meets it", () => {
    const target = { pos: { x: 300, y: 0 }, vel: { x: 0, y: 100 } };
    const speed = 900;
    const at = leadPoint(from, target, speed);
    expect(at.y).toBeGreaterThan(0);
    // The bullet's flight time to the aim point matches the zombie's travel to it.
    const flight = Math.hypot(at.x, at.y) / speed;
    expect(at.y / target.vel.y).toBeCloseTo(flight, 3);
  });

  it("leads less the closer it is", () => {
    const near = leadPoint(from, { pos: { x: 60, y: 0 }, vel: { x: 0, y: 100 } }, 900);
    const far = leadPoint(from, { pos: { x: 400, y: 0 }, vel: { x: 0, y: 100 } }, 900);
    expect(near.y).toBeLessThan(far.y);
  });

  it("caps the lead for a target faster than the bullet", () => {
    const at = leadPoint(from, { pos: { x: 200, y: 0 }, vel: { x: 0, y: 2000 } }, 900);
    expect(at.y).toBeLessThanOrEqual(2000 * MAX_LEAD_SECONDS + 1e-6);
  });
});

describe("the trigger", () => {
  it("an automatic gun fires every step it is held and stops on release", () => {
    const trigger = newTrigger();
    // Held long enough for the press's grace to run out, as in a real spray.
    for (let n = 0; n < 12; n += 1) expect(readTrigger(trigger, true, true, STEP)).toBe(true);
    expect(readTrigger(trigger, false, true, STEP)).toBe(false);
  });

  it("a tap that ends before the next step still fires an automatic gun once", () => {
    const trigger = newTrigger();
    expect(readTrigger(trigger, true, true, STEP)).toBe(true);
    shotFired(trigger);
    expect(readTrigger(trigger, false, true, STEP)).toBe(false);
  });

  it("another gun asks once per press, not while held", () => {
    const trigger = newTrigger();
    expect(readTrigger(trigger, true, false, STEP)).toBe(true);
    shotFired(trigger);
    for (let n = 0; n < 30; n += 1) expect(readTrigger(trigger, true, false, STEP)).toBe(false);
    readTrigger(trigger, false, false, STEP);
    expect(readTrigger(trigger, true, false, STEP)).toBe(true);
  });

  it("a press made while the gun is cooling down is remembered for a moment, then lost", () => {
    const early = newTrigger();
    expect(readTrigger(early, true, false, STEP)).toBe(true);
    // No shot goes out (still cooling down); the thumb has lifted.
    const steps = Math.floor(TAP_BUFFER / STEP);
    for (let n = 0; n < steps - 1; n += 1) expect(readTrigger(early, false, false, STEP)).toBe(true);
    for (let n = 0; n < 3; n += 1) readTrigger(early, false, false, STEP);
    expect(readTrigger(early, false, false, STEP)).toBe(false);
  });
});
