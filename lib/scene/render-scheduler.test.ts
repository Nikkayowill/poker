import { describe, expect, it } from "vitest";
import {
  afterFrame,
  clampDelta,
  IDLE_LINGER_MS,
  isAwake,
  markDirty,
  MAX_FRAME_DELTA_MS,
  SLEEPING,
} from "./render-scheduler";

describe("render scheduler", () => {
  it("starts asleep, so an idle table never draws a frame", () => {
    expect(isAwake(SLEEPING)).toBe(false);
  });

  it("wakes on anything that changes the picture", () => {
    expect(isAwake(markDirty(SLEEPING, 1_000))).toBe(true);
  });

  it("sleeps once the table has been still for the linger", () => {
    let state = markDirty(SLEEPING, 0);
    state = afterFrame(state, 16, false);
    expect(isAwake(state)).toBe(true);
    state = afterFrame(state, IDLE_LINGER_MS - 1, false);
    expect(isAwake(state)).toBe(true);
    state = afterFrame(state, IDLE_LINGER_MS, false);
    expect(isAwake(state)).toBe(false);
  });

  it("restarts the linger when something moves again", () => {
    let state = markDirty(SLEEPING, 0);
    state = afterFrame(state, 300, false);
    state = afterFrame(state, 320, true);
    state = afterFrame(state, 320 + IDLE_LINGER_MS - 1, false);
    expect(isAwake(state)).toBe(true);
    state = afterFrame(state, 320 + IDLE_LINGER_MS, false);
    expect(isAwake(state)).toBe(false);
  });

  it("clamps a stalled tab's first delta instead of teleporting everything", () => {
    expect(clampDelta(400_000)).toBe(MAX_FRAME_DELTA_MS);
    expect(clampDelta(16)).toBe(16);
    expect(clampDelta(0)).toBe(0);
    expect(clampDelta(-5)).toBe(0);
    expect(clampDelta(Number.NaN)).toBe(0);
  });
});
