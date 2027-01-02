import { STICK_DEAD_ZONE as THUMB_DEAD_ZONE, stickVector, type Point } from "./movement";

/** One reading of a controller in the browser's standard layout: sticks, then buttons down or up. */
export interface PadState {
  readonly axes: readonly number[];
  readonly buttons: readonly boolean[];
}

/** What a button asks for the moment it goes down. Holding one asks once. */
export type PadPress =
  | "use" | "cancel" | "kit" | "map" | "menu"
  | "toolPrev" | "toolNext" | "zoomOut" | "zoomIn" | "resetView" | "binoculars"
  | "up" | "down" | "left" | "right";

export interface PadRead {
  /** Which way he walks: the stick if it is pushed, else the direction pad. */
  readonly stick: Point | null;
  /** Whether that came from the direction pad, which a bar of buttons may want for itself. */
  readonly byPad: boolean;
  /** Whether the Use button is held, for work that repeats and casts that charge. */
  readonly use: boolean;
  /** The right stick, for looking round the map: how far it is pushed each way, from -1 to 1. */
  readonly look: Point | null;
  /** Whether anything on the controller is in use this frame. */
  readonly active: boolean;
  readonly pressed: readonly PadPress[];
  /** Every button that is down this frame, for the few that are held and not pressed. */
  readonly down: readonly PadPress[];
}

/** The standard layout's button numbers, as an Xbox pad names them. A PlayStation or Switch pad sends the same ones. */
const BUTTONS: Readonly<Record<number, PadPress>> = {
  0: "use", // A
  1: "cancel", // B
  2: "kit", // X
  3: "map", // Y
  4: "toolPrev", // left bumper
  5: "toolNext", // right bumper
  6: "zoomOut", // left trigger
  7: "zoomIn", // right trigger
  9: "menu", // Start
  10: "binoculars", // pressing the left stick in
  11: "resetView", // pressing the right stick in
  12: "up",
  13: "down",
  14: "left",
  15: "right",
};
const USE_BUTTON = 0;
const [PAD_UP, PAD_DOWN, PAD_LEFT, PAD_RIGHT] = [12, 13, 14, 15];

/** The lower and the right-hand face buttons, changed over. */
function swapFace(buttons: readonly boolean[]): readonly boolean[] {
  if (buttons.length < 2) return buttons;
  const [lower, right, ...rest] = buttons;
  return [right!, lower!, ...rest];
}

/** A worn stick rests a little off centre. Nothing inside this much of its travel counts. */
const STICK_DEAD_ZONE = 0.3;
/** `stickVector` ignores the thumb stick's share of whatever radius it is given, so this radius makes that share ours. */
const STICK_RADIUS = STICK_DEAD_ZONE / THUMB_DEAD_ZONE;

function padDirection(buttons: readonly boolean[]): Point | null {
  const x = Number(buttons[PAD_RIGHT] ?? false) - Number(buttons[PAD_LEFT] ?? false);
  const y = Number(buttons[PAD_DOWN] ?? false) - Number(buttons[PAD_UP] ?? false);
  const length = Math.hypot(x, y);
  return length ? { x: x / length, y: y / length } : null;
}

/**
 * Reads a controller against how its buttons stood a frame ago. Walking is all or nothing, as on the thumb stick
 * and the keyboard, and a nearly straight push walks dead straight.
 */
/** A controller with nothing pushed and nothing down: what is read when one is unplugged, so whatever it held is let go. */
export const PAD_AT_REST: PadRead = { stick: null, byPad: false, use: false, look: null, active: false, pressed: [], down: [] };

/**
 * `confirmOnRight` is the player's choice to press with the right-hand face button and cancel with the lower one,
 * as Nintendo's own games do. The two buttons simply change places.
 */
export function readPad(now: PadState, before: readonly boolean[], confirmOnRight = false): PadRead {
  if (confirmOnRight) return readPad({ axes: now.axes, buttons: swapFace(now.buttons) }, swapFace(before));
  const [x = 0, y = 0] = now.axes;
  const pushed = Number.isFinite(x) && Number.isFinite(y) ? stickVector(x, y, STICK_RADIUS) : null;
  const stick = pushed ?? padDirection(now.buttons);
  const pressed: PadPress[] = [];
  const down: PadPress[] = [];
  now.buttons.forEach((isDown, index) => {
    const press = BUTTONS[index];
    if (!press || !isDown) return;
    down.push(press);
    if (!before[index]) pressed.push(press);
  });
  const [, , lookX = 0, lookY = 0] = now.axes;
  const far = Math.hypot(lookX, lookY);
  const look = Number.isFinite(far) && far >= STICK_DEAD_ZONE ? { x: lookX / Math.max(1, far), y: lookY / Math.max(1, far) } : null;
  const active = stick !== null || look !== null || now.buttons.some(Boolean);
  return { stick, byPad: pushed === null && stick !== null, use: now.buttons[USE_BUTTON] ?? false, look, active, pressed, down };
}

/** Up, down, left or right, for stepping through a menu with the stick. Null while it rests or points between. */
export function menuStep(stick: Point | null): "up" | "down" | "left" | "right" | null {
  if (!stick) return null;
  if (Math.abs(stick.x) > Math.abs(stick.y) * 2) return stick.x > 0 ? "right" : "left";
  if (Math.abs(stick.y) > Math.abs(stick.x) * 2) return stick.y > 0 ? "down" : "up";
  return null;
}

/** Whose buttons are printed on the controller. The same button sits in the same place on all three. */
export type PadFamily = "xbox" | "playstation" | "nintendo";

/** Read from the name a controller gives the browser, which carries its maker's number. Anything unknown is an Xbox pad. */
export function padFamily(id: string): PadFamily {
  if (/054c|dualsense|dualshock|playstation|ps[345]/i.test(id)) return "playstation";
  if (/057e|nintendo|switch|joy-?con/i.test(id)) return "nintendo";
  return "xbox";
}

/** What is printed on each button this game uses, by where it sits. A Nintendo pad swaps the letters round. */
export const PAD_NAMES: Readonly<Record<PadFamily, Readonly<Record<"use" | "cancel" | "kit" | "map" | "menu", string>>>> = {
  xbox: { use: "A", cancel: "B", kit: "X", map: "Y", menu: "Start" },
  playstation: { use: "✕", cancel: "○", kit: "□", map: "△", menu: "Options" },
  nintendo: { use: "B", cancel: "A", kit: "Y", map: "X", menu: "+" },
};

/** The names as the player has them: with the right-hand button confirming, Use and Cancel change names. */
export function padNames(family: PadFamily, confirmOnRight: boolean): (typeof PAD_NAMES)[PadFamily] {
  const names = PAD_NAMES[family];
  return confirmOnRight ? { ...names, use: names.cancel, cancel: names.use } : names;
}

/** The lines Settings shows, in the order a hand finds them. */
export function padHelp(family: PadFamily, confirmOnRight = false): readonly (readonly [string, string])[] {
  const name = padNames(family, confirmOnRight);
  return [
    ["Left stick or direction pad", "Walk, and step through menus"],
    ["Direction pad", "With the kit, the bag or a placing bar open: choose from it"],
    [name.use, "Use, and press the lit button in a menu"],
    ["Left and right in the kitchen", "The two keys, where a dish is chopped or kneaded with both hands"],
    [name.cancel, "Cancel or close"],
    [name.kit, "Kit, and turn the pan at the stove"],
    [name.map, "Map, and whistle on a hunt"],
    ["Right stick", "Look round the map. Press it in to put the view back"],
    ["Bumpers", "Change tool. By the water, the rod and the net too"],
    ["Triggers", "Zoom out and in. On a hunt, hold the left one to hold your breath"],
    [name.menu, "Farm menu"],
  ];
}

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** A button off to the side counts as this many times farther away than one straight ahead. */
const SIDEWAYS_COST = 3;

/**
 * Which button a push of the stick moves to: the nearest one that way, preferring one straight ahead to one off to
 * the side. Returns `from` when nothing lies that way, so the cursor stops at an edge and does not wrap round.
 */
export function nearestThatWay(boxes: readonly Box[], from: number, way: "up" | "down" | "left" | "right"): number {
  const here = boxes[from];
  if (!here) return boxes.length > 0 ? 0 : -1;
  const centre = (box: Box) => ({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 });
  const at = centre(here);
  const across = way === "left" || way === "right";
  const sign = way === "left" || way === "up" ? -1 : 1;
  const search = (mustBeClear: boolean): number => {
    let best = from;
    let bestCost = Number.POSITIVE_INFINITY;
    boxes.forEach((box, index) => {
      if (index === from) return;
      const to = centre(box);
      const ahead = (across ? to.x - at.x : to.y - at.y) * sign;
      // Sharing the cursor's own row or column is not "that way", however its centre sits.
      const clear = across ? (sign > 0 ? box.left >= here.right - 1 : box.right <= here.left + 1) : sign > 0 ? box.top >= here.bottom - 1 : box.bottom <= here.top + 1;
      if (ahead <= 0 || (mustBeClear && !clear)) return;
      const aside = Math.abs(across ? to.y - at.y : to.x - at.x);
      const cost = ahead + aside * SIDEWAYS_COST;
      if (cost < bestCost) {
        best = index;
        bestCost = cost;
      }
    });
    return best;
  };
  const clear = search(true);
  // A button drawn over another (a cross in the corner of a card) is clear of nothing, and must still be reachable.
  return clear !== from ? clear : search(false);
}

/** The same list for a touch screen: what each gesture does, since nothing on the screen says. */
export const TOUCH_HELP: readonly (readonly [string, string])[] = [
  ["Thumb stick", "Walk. Its side, its size and whether it follows your thumb are set above"],
  ["Action key", "Do what it shows. Hold it to keep working"],
  ["Tap the ground", "Walk there, or use what you tapped"],
  ["Drag the map", "Look round. Walking brings the view back"],
  ["Pinch", "Zoom in and out"],
  ["Two thumbs", "Hold the stick and press any key round the map"],
];
