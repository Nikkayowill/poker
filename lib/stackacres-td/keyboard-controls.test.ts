import { describe, expect, it } from "vitest";
import { actionForKey, assignKey, DEFAULT_BINDINGS, isBindableKey, isShortcut, keyLabel, movementForKeys, parseBindings, toolSlotForKey } from "./keyboard-controls";

describe("desktop farm controls", () => {
  it("supports WASD and arrows, including overlapping keys", () => {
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
  it("takes any key on the keyboard, the number pad included", () => {
    for (const code of ["Numpad0", "Insert", "Tab", "ShiftLeft", "ControlRight", "Comma", "F5", "ArrowUp"]) {
      expect(isBindableKey(code)).toBe(true);
      expect(parseBindings(JSON.stringify({ ...DEFAULT_BINDINGS, use: code })).use).toBe(code);
    }
    for (const code of ["Escape", "MetaLeft", ""]) expect(isBindableKey(code)).toBe(false);
    expect(keyLabel("Numpad0")).toBe("Num 0");
    expect(keyLabel("Comma")).toBe(",");
    expect(keyLabel("KeyQ")).toBe("Q");
  });
  it("gives an assigned key to the action that asked and swaps the other", () => {
    const { bindings, swapped } = assignKey(DEFAULT_BINDINGS, "up", "KeyA");
    expect(swapped).toBe("left");
    expect(bindings).toMatchObject({ up: "KeyA", left: "KeyW" });
    expect(actionForKey("ArrowUp", assignKey(DEFAULT_BINDINGS, "use", "ArrowUp").bindings)).toBe("use");
  });
  it("picks tools from the number row or number pad unless the key has another job", () => {
    expect(toolSlotForKey("Digit1", DEFAULT_BINDINGS)).toBe(1);
    expect(toolSlotForKey("Numpad8", DEFAULT_BINDINGS)).toBe(8);
    for (const code of ["Digit0", "Digit9", "KeyW"]) expect(toolSlotForKey(code, DEFAULT_BINDINGS)).toBeNull();
    expect(toolSlotForKey("Digit2", { ...DEFAULT_BINDINGS, use: "Digit2", tool2: "" })).toBeNull();
    expect(toolSlotForKey("Numpad1", { ...DEFAULT_BINDINGS, use: "Numpad1" })).toBeNull();
  });
  it("keeps an older save that used a digit for a control", () => {
    const old = JSON.stringify({ up: "KeyI", left: "KeyJ", down: "KeyK", right: "KeyL", use: "Digit2" });
    expect(parseBindings(old)).toMatchObject({ up: "KeyI", use: "Digit2", tool1: "Digit1", tool2: "" });
  });
  it("leaves browser shortcuts alone unless the modifier is a game key", () => {
    const ctrl = { ctrlKey: true, altKey: false, metaKey: false };
    expect(isShortcut(ctrl, DEFAULT_BINDINGS)).toBe(true);
    expect(isShortcut(ctrl, { ...DEFAULT_BINDINGS, use: "ControlLeft" })).toBe(false);
  });
  it("recovers from corrupt, incomplete, reserved or duplicate saved bindings", () => {
    for (const raw of [null, "broken", "{}", "null", JSON.stringify({ ...DEFAULT_BINDINGS, up: "Escape" }), JSON.stringify({ ...DEFAULT_BINDINGS, use: "KeyW" })]) {
      expect(parseBindings(raw)).toEqual(DEFAULT_BINDINGS);
    }
  });
});
