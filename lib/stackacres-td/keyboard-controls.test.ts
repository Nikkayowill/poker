import { describe, expect, it } from "vitest";
import { actionForKey, assignKey, DEFAULT_BINDINGS, movementForKeys, parseBindings } from "./keyboard-controls";

describe("desktop farm controls", () => {
  it("supports WASD and arrows, including overlapping keys", () => {
    expect(movementForKeys(new Set(["KeyW", "ArrowUp"]), DEFAULT_BINDINGS)).toEqual({ x: 0, y: -1 });
    expect(movementForKeys(new Set(["ArrowUp"]), DEFAULT_BINDINGS)).toEqual({ x: 0, y: -1 });
    expect(movementForKeys(new Set(["KeyA", "ArrowRight"]), DEFAULT_BINDINGS)).toBeNull();
  });
  it("adds a net shortcut beside the rod and respects a previous binding on 9", () => {
    expect(actionForKey("Digit8", DEFAULT_BINDINGS)).toBe("tool8");
    expect(actionForKey("Digit9", DEFAULT_BINDINGS)).toBe("tool9");
    expect(actionForKey("Numpad9", DEFAULT_BINDINGS)).toBe("tool9");
    const old = { ...DEFAULT_BINDINGS, use: "Digit9", tool9: undefined };
    expect(parseBindings(JSON.stringify(old))).toMatchObject({ use: "Digit9", tool9: "" });
  });
  it("remaps movement and use without losing arrows", () => {
    const bindings = { ...DEFAULT_BINDINGS, up: "KeyI", use: "Space" };
    expect(actionForKey("KeyW", bindings)).toBeUndefined();
    expect(actionForKey("KeyI", bindings)).toBe("up");
    expect(actionForKey("ArrowUp", bindings)).toBe("up");
    expect(actionForKey("Space", bindings)).toBe("use");
    expect(parseBindings(JSON.stringify(bindings))).toEqual(bindings);
  });
  it("gives an assigned key to the action that asked and swaps the other", () => {
    const { bindings, swapped } = assignKey(DEFAULT_BINDINGS, "up", "KeyA");
    expect(swapped).toBe("left");
    expect(bindings).toMatchObject({ up: "KeyA", left: "KeyW" });
    expect(parseBindings(JSON.stringify(bindings))).toEqual(bindings);
    expect(actionForKey("ArrowUp", assignKey(DEFAULT_BINDINGS, "use", "ArrowUp").bindings)).toBe("use");
  });
  it("puts full screen on F, and leaves an older save that walks with F alone", () => {
    expect(actionForKey("KeyF", DEFAULT_BINDINGS)).toBe("fullscreen");
    const old = JSON.stringify({ up: "KeyW", left: "KeyA", down: "KeyS", right: "KeyD", use: "KeyF" });
    expect(parseBindings(old)).toMatchObject({ use: "KeyF", fullscreen: "" });
    expect(movementForKeys(new Set(["KeyF"]), DEFAULT_BINDINGS)).toBeNull();
    // Some on-screen keyboards send no code at all, which is not the unbound action.
    expect(actionForKey("", parseBindings(old))).toBeUndefined();
  });
  it("can give F to an unbound Full screen without losing custom controls on reread", () => {
    const legacy = { up: "KeyI", left: "KeyA", down: "KeyS", right: "KeyD", use: "KeyF" };
    const current = parseBindings(JSON.stringify(legacy));
    expect(current).toMatchObject({ ...legacy, fullscreen: "" });
    const { bindings, swapped } = assignKey(current, "fullscreen", "KeyF");
    expect(swapped).toBe("use");
    expect(parseBindings(JSON.stringify(bindings))).toEqual({ ...current, fullscreen: "KeyF", use: "KeyE" });
    expect(bindings.use).toBe("KeyE");
  });
  it("reports the conflict without changing any bindings if Use cannot move back to E", () => {
    const current = { ...DEFAULT_BINDINGS, up: "KeyI", left: "KeyE", use: "KeyF", fullscreen: "" };
    const result = assignKey(current, "fullscreen", "KeyF");
    expect(result).toEqual({ bindings: current, swapped: null, conflict: "use" });
  });
  it("does not let a missing tool default take a key explicitly assigned to a later action", () => {
    const current = { ...DEFAULT_BINDINGS, up: "KeyI", use: "Digit2", tool2: "" };
    const { bindings } = assignKey(current, "fullscreen", "Digit2");
    expect(bindings).toMatchObject({ use: "KeyF", fullscreen: "Digit2", tool2: "" });
    expect(parseBindings(JSON.stringify(bindings))).toEqual(bindings);
  });
  it("keeps an older save that used a digit for a control", () => {
    const old = JSON.stringify({ up: "KeyI", left: "KeyJ", down: "KeyK", right: "KeyL", use: "Digit2" });
    const current = parseBindings(old);
    expect(current).toMatchObject({ up: "KeyI", use: "Digit2", tool1: "Digit1", tool2: "" });
    const { bindings } = assignKey(current, "tool2", "Digit2");
    expect(parseBindings(JSON.stringify(bindings))).toEqual({ ...current, use: "KeyE", tool2: "Digit2" });
  });
  it("repairs a duplicate optional key without disturbing custom keys", () => {
    const saved = { ...DEFAULT_BINDINGS, up: "KeyI", tool1: "KeyI", fullscreen: "Digit1" };
    expect(parseBindings(JSON.stringify(saved))).toEqual({ ...saved, tool1: "" });
  });
  it("recovers from corrupt, incomplete, reserved or duplicate saved bindings", () => {
    for (const raw of [null, "broken", "{}", "null", JSON.stringify({ ...DEFAULT_BINDINGS, up: "Escape" }), JSON.stringify({ ...DEFAULT_BINDINGS, use: "KeyW" })]) {
      expect(parseBindings(raw)).toEqual(DEFAULT_BINDINGS);
    }
  });
});
