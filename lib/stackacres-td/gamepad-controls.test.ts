import { describe, expect, it } from "vitest";
import { PAD_NAMES, menuStep, nearestThatWay, padFamily, padHelp, padNames, readPad } from "./gamepad-controls";

const buttons = (...down: number[]) => Array.from({ length: 17 }, (_, index) => down.includes(index));
const REST = buttons();

describe("a controller on the farm", () => {
  it("walks dead straight on a nearly straight push, and rests inside the dead zone", () => {
    expect(readPad({ axes: [0.9, 0.08], buttons: REST }, REST).stick).toEqual({ x: 1, y: 0 });
    expect(readPad({ axes: [0.1, -0.2], buttons: REST }, REST).stick).toBeNull();
    const diagonal = readPad({ axes: [0.7, 0.7], buttons: REST }, REST).stick!;
    expect(diagonal.x).toBeCloseTo(Math.SQRT1_2, 6);
  });
  it("walks from the direction pad when the stick rests, and the stick wins when both are used", () => {
    const pad = readPad({ axes: [0, 0], buttons: buttons(14) }, REST);
    expect(pad.stick).toEqual({ x: -1, y: 0 });
    expect(pad.byPad).toBe(true);
    expect(readPad({ axes: [0.9, 0], buttons: buttons(14) }, REST).byPad).toBe(false);
    const both = readPad({ axes: [0, 0], buttons: buttons(12, 15) }, REST).stick!;
    expect(both.x).toBeCloseTo(Math.SQRT1_2, 6);
    expect(both.y).toBeCloseTo(-Math.SQRT1_2, 6);
    expect(readPad({ axes: [0, 1], buttons: buttons(14) }, REST).stick).toEqual({ x: 0, y: 1 });
  });
  it("asks once for a button however long it is held, and says while Use is down", () => {
    const first = readPad({ axes: [0, 0], buttons: buttons(0, 5) }, REST);
    expect(first.pressed).toEqual(["use", "toolNext"]);
    expect(first.use).toBe(true);
    const held = readPad({ axes: [0, 0], buttons: buttons(0, 5) }, buttons(0, 5));
    expect(held.pressed).toEqual([]);
    expect(held.down).toEqual(["use", "toolNext"]);
    expect(held.use).toBe(true);
    expect(readPad({ axes: [0, 0], buttons: REST }, buttons(0, 5)).use).toBe(false);
  });
  it("copes with a pad that has fewer sticks or buttons than the standard one, or sends nonsense", () => {
    expect(readPad({ axes: [], buttons: [true] }, [])).toEqual({ stick: null, byPad: false, use: true, look: null, active: true, pressed: ["use"], down: ["use"] });
    expect(readPad({ axes: [Number.NaN, 1], buttons: [] }, []).stick).toBeNull();
  });
  it("looks round with the right stick, by how far it is pushed, and knows a resting pad", () => {
    expect(readPad({ axes: [0, 0, 0.5, 0], buttons: REST }, REST).look).toEqual({ x: 0.5, y: 0 });
    expect(readPad({ axes: [0, 0, 0.1, 0.1], buttons: REST }, REST).look).toBeNull();
    const corner = readPad({ axes: [0, 0, 1, 1], buttons: REST }, REST).look!;
    expect(Math.hypot(corner.x, corner.y)).toBeCloseTo(1, 6);
    expect(readPad({ axes: [0, 0, 0, 0], buttons: REST }, REST).active).toBe(false);
    expect(readPad({ axes: [0, 0, 0.5, 0], buttons: REST }, REST).active).toBe(true);
  });
  it("steps through a menu only on a clear push one way", () => {
    expect(menuStep({ x: 0, y: -1 })).toBe("up");
    expect(menuStep({ x: 1, y: 0 })).toBe("right");
    expect(menuStep({ x: Math.SQRT1_2, y: Math.SQRT1_2 })).toBeNull();
    expect(menuStep(null)).toBeNull();
  });
});

describe("moving through a menu with the stick", () => {
  const box = (left: number, top: number, width = 40, height = 20) => ({ left, top, right: left + width, bottom: top + height });
  // Two rows of three, and one wide button under them.
  const grid = [box(0, 0), box(50, 0), box(100, 0), box(0, 30), box(50, 30), box(100, 30), box(0, 60, 140)];

  it("goes to the neighbour on that side", () => {
    expect(nearestThatWay(grid, 0, "right")).toBe(1);
    expect(nearestThatWay(grid, 1, "down")).toBe(4);
    expect(nearestThatWay(grid, 5, "left")).toBe(4);
    expect(nearestThatWay(grid, 4, "up")).toBe(1);
  });
  it("reaches a wide button from any column above it, and comes back up", () => {
    expect(nearestThatWay(grid, 3, "down")).toBe(6);
    expect(nearestThatWay(grid, 5, "down")).toBe(6);
    expect(nearestThatWay(grid, 6, "up")).toBe(4);
  });
  it("stops at an edge", () => {
    expect(nearestThatWay(grid, 2, "right")).toBe(2);
    expect(nearestThatWay(grid, 0, "up")).toBe(0);
    expect(nearestThatWay(grid, 6, "down")).toBe(6);
  });
  it("prefers the button straight ahead to a nearer one off to the side", () => {
    const boxes = [box(0, 0), box(60, 25), box(0, 80)];
    expect(nearestThatWay(boxes, 0, "down")).toBe(2);
  });
  it("still reaches a button drawn inside another", () => {
    const card = box(0, 0, 200, 80);
    const cross = box(170, 5, 20, 20);
    expect(nearestThatWay([card, cross], 0, "right")).toBe(1);
    expect(nearestThatWay([card, cross], 1, "left")).toBe(0);
  });
  it("starts on the first button when the cursor is on none", () => {
    expect(nearestThatWay(grid, -1, "down")).toBe(0);
    expect(nearestThatWay([], -1, "down")).toBe(-1);
  });
});

describe("whose buttons are on the controller", () => {
  it("knows the three families by the name a controller gives, and takes anything else for an Xbox pad", () => {
    expect(padFamily("Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)")).toBe("xbox");
    expect(padFamily("DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)")).toBe("playstation");
    expect(padFamily("Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)")).toBe("nintendo");
    expect(padFamily("")).toBe("xbox");
  });
  it("names the button under the thumb, which a Nintendo pad letters the other way", () => {
    expect(PAD_NAMES.xbox.use).toBe("A");
    expect(PAD_NAMES.nintendo.use).toBe("B");
    expect(PAD_NAMES.playstation.cancel).toBe("○");
    expect(padHelp("nintendo").find(([, does]) => does.startsWith("Cancel"))?.[0]).toBe("A");
  });
});

describe("confirming with the right-hand button", () => {
  it("changes the lower and right-hand buttons over, held and pressed alike", () => {
    const right = readPad({ axes: [0, 0], buttons: buttons(1) }, REST, true);
    expect(right.use).toBe(true);
    expect(right.pressed).toEqual(["use"]);
    const lower = readPad({ axes: [0, 0], buttons: buttons(0) }, REST, true);
    expect(lower.use).toBe(false);
    expect(lower.pressed).toEqual(["cancel"]);
    // Still asked once however long it is held.
    expect(readPad({ axes: [0, 0], buttons: buttons(1) }, buttons(1), true).pressed).toEqual([]);
    expect(readPad({ axes: [0, 0], buttons: buttons(5) }, REST, true).pressed).toEqual(["toolNext"]);
  });
  it("names them the other way round too", () => {
    expect(padNames("nintendo", true)).toMatchObject({ use: "A", cancel: "B" });
    expect(padNames("xbox", false)).toMatchObject({ use: "A", cancel: "B" });
    expect(padHelp("xbox", true).find(([, does]) => does.startsWith("Cancel"))?.[0]).toBe("A");
  });
});
