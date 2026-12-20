import { describe, expect, it } from "vitest";
import { actionForKey, DEFAULT_BINDINGS, isBindableKey, movementForKeys, parseBindings } from "./keyboard-controls";

describe("desktop farm controls", () => {
  it("supports WASD and permanent arrows, including overlapping keys", () => {
    expect(movementForKeys(new Set(["KeyW", "ArrowUp"]), DEFAULT_BINDINGS)).toEqual({ x: 0, y: -1 });
    expect(movementForKeys(new Set(["ArrowUp"]), DEFAULT_BINDINGS)).toEqual({ x: 0, y: -1 });
    expect(movementForKeys(new Set(["KeyA", "ArrowRight"]), DEFAULT_BINDINGS)).toBeNull();
  });
  it("normalizes diagonal speed and releases to rest", () => {
    const point = movementForKeys(new Set(["KeyW", "KeyD"]), DEFAULT_BINDINGS)!;
    expect(Math.hypot(point.x, point.y)).toBeCloseTo(1);
    expect(movementForKeys(new Set(), DEFAULT_BINDINGS)).toBeNull();
  });
  it("remaps movement and use without losing arrows", () => {
    const bindings = { ...DEFAULT_BINDINGS, up: "KeyI", use: "Space" };
    expect(actionForKey("KeyW", bindings)).toBeUndefined();
    expect(actionForKey("KeyI", bindings)).toBe("up");
    expect(actionForKey("ArrowUp", bindings)).toBe("up");
    expect(actionForKey("Space", bindings)).toBe("use");
    expect(parseBindings(JSON.stringify(bindings))).toEqual(bindings);
  });
  it("recovers from corrupt, incomplete, reserved or duplicate saved bindings", () => {
    for (const raw of [null, "broken", "{}", "null", JSON.stringify({ ...DEFAULT_BINDINGS, up: "Escape" }), JSON.stringify({ ...DEFAULT_BINDINGS, use: "KeyW" })]) {
      expect(parseBindings(raw)).toEqual(DEFAULT_BINDINGS);
    }
    for (const key of ["Escape", "Tab", "ArrowUp", "F5", "ControlLeft"]) expect(isBindableKey(key)).toBe(false);
  });
});
