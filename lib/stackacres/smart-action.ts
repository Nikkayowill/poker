/**
 * The Smart Action button: one press does the most useful thing on the square he faces.
 *
 * Priority, first match wins:
 *  1. Interact: someone to talk to, a counter, a shop, a door-like building.
 *  2. Harvest or forage: a ripe crop, a hungry animal, a bush with something on it.
 *  3. The owned tool that fits: dry crop gets the can, a bare bed gets the seed, a tree gets the
 *     axe, a rock gets the pickaxe, open grass gets the hoe.
 *  4. Whatever is pinned in the drawer (fence, sprinkler, cobble, rod, or a tool picked by hand).
 *
 * One exception to the order: taking something down (lifting a bed, a fence piece, a sprinkler, a path
 * piece) is never matched on its own, so a tool he picked by hand and aimed at something built does it
 * ahead of step 3. Without that, a bed could never be lifted while there were seeds in the pouch. For the
 * same reason a fence, sprinkler or path piece picked from the bag goes ahead of step 3: the hoe would
 * otherwise win every square of open grass.
 *
 * It only chooses. What each tool then does, costs and sends is `resolveBeltAction` and the
 * scene's own swing and tap paths, untouched. Pure, so it is tested without React or Phaser.
 */

import {
  isBagTool,
  isLiveAction,
  resolveBeltAction,
  type BeltAction,
  type BeltContext,
  type BeltTarget,
  type BeltTool,
} from "./toolbelt";

/** What the scene found in front of him that is not a bed: a person, a counter, a tree, a rock, a bush. */
export type SmartWorldTarget =
  | { kind: "interact"; word: string }
  | { kind: "forage" }
  | { kind: "axe" }
  | { kind: "pickaxe" };

export type SmartKind =
  | "interact"
  | "harvest"
  | "forage"
  | "water"
  | "plant"
  | "axe"
  | "pickaxe"
  | "dig"
  | "pinned"
  | "none";

/** Which picture the button draws (components/arcade/stackacres/stackacres-mui-icon.tsx). */
export type SmartIcon =
  | "hand" | "hoe" | "can" | "pouch" | "fence" | "sprinkler" | "cobble" | "axe" | "pick" | "rod" | "bag"
  | "shop" | "open" | "read" | "talk" | "play" | "build" | "lift" | "sleep" | "search";

export interface SmartPlan {
  kind: SmartKind;
  /** Which of the four priority steps decided it, or null when nothing does. */
  tier: 1 | 2 | 3 | 4 | null;
  /** The belt tool that does it, or null when the scene's own swing or tap path does. */
  tool: BeltTool | null;
  /** True when the press goes to the scene (talk, pick a bush, swing) rather than the belt. */
  world: boolean;
  /** One word, shown on the button. */
  word: string;
  icon: SmartIcon;
}

export interface SmartInput {
  /** The non-bed thing in front, or null. */
  world: SmartWorldTarget | null;
  /** The square in front, read the way the belt reads it. */
  soil: BeltTarget;
  ctx: BeltContext;
  /** What he chose by hand in the drawer. */
  pinned: BeltTool;
  /** By the dock, where the rod can cast. */
  nearWater: boolean;
}

export const NO_PLAN: SmartPlan = { kind: "none", tier: null, tool: null, world: false, word: "", icon: "hand" };

const TOOL_ICON: Readonly<Record<BeltTool, SmartIcon>> = {
  hand: "hand",
  hoe: "hoe",
  can: "can",
  seeds: "pouch",
  fence: "fence",
  sprinkler: "sprinkler",
  path: "cobble",
  rod: "rod",
};

/** The picture a prop's one word gets on the button. */
export function iconForWord(word: string): SmartIcon {
  switch (word) {
    case "Shop":
      return "shop";
    case "Open":
    case "Enter":
      return "open";
    case "Read":
      return "read";
    case "Talk":
      return "talk";
    case "Play":
      return "play";
    case "Sleep":
      return "sleep";
    case "Look":
    case "Search":
      return "search";
    case "Fill":
      return "can";
    default:
      return "hand";
  }
}

/** The belt actions that take something down. */
function isRemoval(action: BeltAction): boolean {
  switch (action.kind) {
    case "arm-lift":
    case "lift":
    case "arm-unfence":
    case "unfence":
    case "arm-unsprinkler":
    case "unsprinkler":
    case "arm-unpath":
    case "unpath":
      return true;
    default:
      return false;
  }
}

/** One word for what a belt action does. */
export function actionWord(action: BeltAction): string {
  switch (action.kind) {
    case "collect":
    case "replant":
      return "Harvest";
    case "feed":
      return "Feed";
    case "tend":
      return "Tend";
    case "water":
      return "Water";
    case "clear":
      return "Clear";
    case "till":
      return "Dig";
    case "deed":
      return "Buy";
    case "arm-lift":
    case "lift":
    case "arm-unfence":
    case "unfence":
    case "arm-unsprinkler":
    case "unsprinkler":
    case "arm-unpath":
    case "unpath":
      return "Lift";
    case "plant":
      return "Plant";
    case "fence":
    case "sprinkler":
    case "path":
      return "Build";
    default:
      return "";
  }
}

const belt = (tool: BeltTool, kind: SmartKind, tier: 2 | 3 | 4, action: BeltAction): SmartPlan => ({
  kind,
  tier,
  tool,
  world: false,
  word: actionWord(action),
  icon: TOOL_ICON[tool],
});

export function resolveSmartAction({ world, soil, ctx, pinned, nearWater }: SmartInput): SmartPlan {
  // 1. Someone or something to use.
  if (world?.kind === "interact") {
    return { kind: "interact", tier: 1, tool: null, world: true, word: world.word, icon: iconForWord(world.word) };
  }

  // 2. Harvest and forage. The empty hand is the one that picks and feeds.
  const hand = resolveBeltAction("hand", soil, ctx);
  if (isLiveAction(hand)) return belt("hand", "harvest", 2, hand);
  if (world?.kind === "forage") return { kind: "forage", tier: 2, tool: null, world: true, word: "Pick", icon: "hand" };

  // The exception: something picked by hand from the bag (a fence, a sprinkler, a path) is a decision, so it goes
  // ahead of the auto-match, and so does any picked tool that takes something built down.
  if (pinned !== "rod") {
    const picked = resolveBeltAction(pinned, soil, ctx);
    if (isRemoval(picked) || (isBagTool(pinned) && isLiveAction(picked))) return belt(pinned, "pinned", 4, picked);
  }

  // 3. The tool that fits. Lifting and taking down are never matched: they only run from the pinned slot.
  const water = resolveBeltAction("can", soil, ctx);
  if (water.kind === "water") return belt("can", "water", 3, water);
  const plant = resolveBeltAction("seeds", soil, ctx);
  if (plant.kind === "plant") return belt("seeds", "plant", 3, plant);
  if (world?.kind === "axe") return { kind: "axe", tier: 3, tool: null, world: true, word: "Chop", icon: "axe" };
  if (world?.kind === "pickaxe") return { kind: "pickaxe", tier: 3, tool: null, world: true, word: "Mine", icon: "pick" };
  const dig = resolveBeltAction("hoe", soil, ctx);
  if (dig.kind === "till" || dig.kind === "deed") return belt("hoe", "dig", 3, dig);

  // 4. What he picked by hand.
  if (pinned === "rod") {
    return nearWater ? { kind: "pinned", tier: 4, tool: "rod", world: false, word: "Cast", icon: "rod" } : NO_PLAN;
  }
  const held = resolveBeltAction(pinned, soil, ctx);
  if (isLiveAction(held)) return belt(pinned, "pinned", 4, held);
  return NO_PLAN;
}

/** Which belt tools have something to do on this square, for the drawer to list. The rod rides along by the dock. */
export function liveTools(soil: BeltTarget, ctx: BeltContext, nearWater: boolean): ReadonlySet<BeltTool> {
  const live = new Set<BeltTool>();
  for (const tool of ["hand", "hoe", "can", "seeds", "fence", "sprinkler", "path"] as const) {
    if (isLiveAction(resolveBeltAction(tool, soil, ctx))) live.add(tool);
  }
  // The hoe stays in the drawer over a bed it could lift, so it can be picked and switched to lifting.
  if (isLiveAction(resolveBeltAction("hoe", soil, { ...ctx, hoeLifts: !ctx.hoeLifts }))) live.add("hoe");
  if (nearWater) live.add("rod");
  return live;
}

/** The next seed the pouch should sow after `current`, among the ones he has any of; null when there is nothing to cycle to. */
export function nextSeed<T extends string>(order: readonly T[], held: Readonly<Partial<Record<T, number>>>, current: T | null): T | null {
  const owned = order.filter((crop) => (held[crop] ?? 0) > 0);
  if (owned.length < 2) return null;
  const at = current === null ? -1 : owned.indexOf(current);
  return owned[(at + 1) % owned.length];
}

/** The word a button shows for a prop the farmer stands facing, or null when a tap on it is not something Use does. */
export function interactWordForTag(tag: string): string | null {
  switch (tag.split(":")[0]) {
    case "home":
    case "door":
    case "gym":
    case "barn":
    case "workshop":
    case "greenhouse":
    case "farmhouse":
    case "restaurant-fridge":
      return "Open";
    case "bakery":
    case "inn":
      return "Enter";
    case "lounge-barkeep":
    case "desk":
    case "restaurant-desk":
      return "Talk";
    case "restaurant-prep":
      return "Chop";
    case "restaurant-cook":
      return "Cook";
    case "restaurant-plate":
      return "Use counter";
    case "restaurant-seat":
      return "Serve";
    case "lounge-card-table":
      return "Play";
    case "signpost":
    case "jobboard":
      return "Read";
    case "well":
      return "Fill";
    case "stall":
    case "seeds":
    case "supply-bus":
      return "Shop";
    case "bed":
      return "Sleep";
    case "mirror":
      return "Look";
    case "thicket":
      return "Search";
    default:
      return null;
  }
}
