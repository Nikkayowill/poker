import { describe, expect, it } from "vitest";
import { actionForKey, assignKey, DEFAULT_BINDINGS, movementForKeys, hudKeyForKey, parseBindings, viewForKey } from "./keyboard-controls";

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
  it("zooms on plus and minus, from the main keys or the number pad, and gives way to an older save", () => {
    expect(viewForKey("Equal", DEFAULT_BINDINGS)).toBe(1);
    expect(viewForKey("NumpadSubtract", DEFAULT_BINDINGS)).toBe(-1);
    expect(viewForKey("Digit0", DEFAULT_BINDINGS)).toBe("reset");
    expect(viewForKey("Numpad0", DEFAULT_BINDINGS)).toBe("reset");
    expect(viewForKey("KeyW", DEFAULT_BINDINGS)).toBeNull();
    const old = JSON.stringify({ up: "KeyW", left: "KeyA", down: "KeyS", right: "KeyD", use: "Minus" });
    expect(parseBindings(old)).toMatchObject({ use: "Minus", zoomOut: "", zoomIn: "Equal" });
  });
  it("opens the kit, the map and the farm menu from the keyboard, unless an older save uses those keys", () => {
    expect(hudKeyForKey("KeyQ", DEFAULT_BINDINGS)).toBe("kit");
    expect(hudKeyForKey("KeyM", DEFAULT_BINDINGS)).toBe("map");
    expect(hudKeyForKey("KeyJ", DEFAULT_BINDINGS)).toBe("menu");
    expect(hudKeyForKey("KeyW", DEFAULT_BINDINGS)).toBeNull();
    const old = JSON.stringify({ up: "KeyW", left: "KeyQ", down: "KeyS", right: "KeyD", use: "KeyM" });
    const kept = parseBindings(old);
    expect(kept).toMatchObject({ left: "KeyQ", use: "KeyM", kit: "", map: "", menu: "KeyJ" });
    expect(hudKeyForKey("KeyQ", kept)).toBeNull();
  });
  it("keeps a key the player chose even when a newer action would have taken it first", () => {
    // Full screen moved to M before the map had a key at all. The map comes earlier in the list.
    const saved = JSON.stringify({ ...DEFAULT_BINDINGS, map: undefined, kit: undefined, menu: undefined, fullscreen: "KeyM", zoomIn: "KeyQ" });
    expect(parseBindings(saved)).toMatchObject({ fullscreen: "KeyM", zoomIn: "KeyQ", map: "", kit: "", menu: "KeyJ" });
  });
  it("keeps an older save that used a digit for a control", () => {
    const old = JSON.stringify({ up: "KeyI", left: "KeyJ", down: "KeyK", right: "KeyL", use: "Digit2" });
    expect(parseBindings(old)).toMatchObject({ up: "KeyI", use: "Digit2", tool1: "Digit1", tool2: "" });
  });
  it("recovers from corrupt, incomplete, reserved or duplicate saved bindings", () => {
    for (const raw of [null, "broken", "{}", "null", JSON.stringify({ ...DEFAULT_BINDINGS, up: "Escape" }), JSON.stringify({ ...DEFAULT_BINDINGS, use: "KeyW" })]) {
      expect(parseBindings(raw)).toEqual(DEFAULT_BINDINGS);
    }
  });
});
