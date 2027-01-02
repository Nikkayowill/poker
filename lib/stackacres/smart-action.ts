/**
 * The Smart Action button: one press does the most useful thing on the square he faces. Taking something down runs
 * only for a tool he picked by hand; without that a bed could never be lifted with seeds in the pouch.
 */

import { isLivestock } from "./catalogue";
import {
  isBagTool,
  isFishingGear,
  WATER_TOOLS,
  isLiveAction,
  resolveBeltAction,
  type BeltAction,
  type BeltContext,
  type BeltTarget,
  type BeltTool,
} from "./toolbelt";

export type SmartWorldTarget =
  | { kind: "interact"; word: string }
  | { kind: "forage" }
  | { kind: "axe"; weed?: boolean }
  | { kind: "pickaxe" };

type SmartKind =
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

export type SmartIcon =
  | "hand" | "hoe" | "can" | "pouch" | "fence" | "sprinkler" | "cobble" | "axe" | "pick" | "rod" | "net" | "bag"
  | "shop" | "open" | "read" | "talk" | "play" | "build" | "lift" | "sleep" | "search";

interface SmartPlan {
  kind: SmartKind;
  tier: 1 | 2 | 3 | 4 | null;
  tool: BeltTool | null;
  world: boolean;
  word: string;
  icon: SmartIcon;
}

export interface SmartInput {
  world: SmartWorldTarget | null;
  soil: BeltTarget;
  ctx: BeltContext;
  pinned: BeltTool;
  manual?: boolean;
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
  net: "net",
};

function iconForWord(word: string): SmartIcon {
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

function actionWord(action: BeltAction): string {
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

export function resolveSmartAction({ world, soil, ctx, pinned, nearWater, manual }: SmartInput): SmartPlan {
  if (nearWater && isFishingGear(pinned)) {
    return { kind: "pinned", tier: 4, tool: pinned, world: false, word: pinned === "net" ? "Throw" : "Cast", icon: pinned };
  }
  if (world?.kind === "interact") {
    return { kind: "interact", tier: 1, tool: null, world: true, word: world.word, icon: iconForWord(world.word) };
  }

  // The desktop belt keeps field work on the selected tool. Animals and scenery still respond directly.
  if (manual && !world && !(soil.unit && isLivestock(soil.unit.stock))) {
    const chosen = resolveBeltAction(pinned, soil, ctx);
    return isLiveAction(chosen) ? belt(pinned, "pinned", 4, chosen) : { ...NO_PLAN, tool: pinned };
  }
  const hand = resolveBeltAction("hand", soil, ctx);
  if (isLiveAction(hand)) return belt("hand", "harvest", 2, hand);
  // An animal answers for itself. Falling through would dig up the square it calls home.
  if (soil.unit && isLivestock(soil.unit.stock)) return { ...NO_PLAN, tool: "hand" };
  if (world?.kind === "forage") return { kind: "forage", tier: 2, tool: null, world: true, word: "Pick", icon: "hand" };

  if (!isFishingGear(pinned)) {
    const picked = resolveBeltAction(pinned, soil, ctx);
    if (isRemoval(picked) || (isBagTool(pinned) && isLiveAction(picked))) return belt(pinned, "pinned", 4, picked);
  }

  const water = resolveBeltAction("can", soil, ctx);
  if (water.kind === "water") return belt("can", "water", 3, water);
  const plant = resolveBeltAction("seeds", soil, ctx);
  if (plant.kind === "plant") return belt("seeds", "plant", 3, plant);
  if (world?.kind === "axe") return { kind: "axe", tier: 3, tool: null, world: true, word: world.weed ? "Pull" : "Chop", icon: world.weed ? "hand" : "axe" };
  if (world?.kind === "pickaxe") return { kind: "pickaxe", tier: 3, tool: null, world: true, word: "Mine", icon: "pick" };
  // A tile that can't go here says why. It never turns into digging a bed.
  if (pinned === "path") return NO_PLAN;
  const dig = resolveBeltAction("hoe", soil, ctx);
  if (dig.kind === "till" || dig.kind === "deed") return belt("hoe", "dig", 3, dig);

  const held = resolveBeltAction(pinned, soil, ctx);
  if (isLiveAction(held)) return belt(pinned, "pinned", 4, held);
  return NO_PLAN;
}

/** What to say when a press on a crop does nothing: an empty can, or how long it has left. Bare ground stays quiet. */
export function cropWaitReason(soil: BeltTarget, ctx: BeltContext): string | null {
  if (!soil.unit || soil.unit.growDays == null) return null;
  const action = resolveBeltAction(soil.unit.state === "dry" ? "can" : "hand", soil, ctx);
  return action.kind === "nothing" ? action.reason : null;
}

export function liveTools(soil: BeltTarget, ctx: BeltContext, nearWater: boolean): ReadonlySet<BeltTool> {
  const live = new Set<BeltTool>();
  for (const tool of ["hand", "hoe", "can", "seeds", "fence", "sprinkler", "path"] as const) {
    if (isLiveAction(resolveBeltAction(tool, soil, ctx))) live.add(tool);
  }
  if (isLiveAction(resolveBeltAction("hoe", soil, { ...ctx, hoeLifts: !ctx.hoeLifts }))) live.add("hoe");
  if (nearWater) for (const tool of WATER_TOOLS) live.add(tool);
  return live;
}

export function nextSeed<T extends string>(order: readonly T[], held: Readonly<Partial<Record<T, number>>>, current: T | null): T | null {
  const owned = order.filter((crop) => (held[crop] ?? 0) > 0);
  if (owned.length < 2) return null;
  const at = current === null ? -1 : owned.indexOf(current);
  return owned[(at + 1) % owned.length];
}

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
    case "campfire":
    case "restaurant-cook":
      return "Cook";
    case "restaurant-plate":
      return "Plate";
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
      return "Shop";
    case "supply-bus":
      return "Load";
    case "bed":
      return "Sleep";
    case "mirror":
    case "old-coop":
    case "away":
      return "Look";
    case "thicket":
      return "Search";
    default:
      return null;
  }
}

/** Tapping far off grass is how you get about, so it doesn't dig a bed on arrival. He ends up facing the square, one press
 *  or tap from digging it. With the hoe chosen, the tap means dig. */
export function walksWithoutDigging(action: BeltAction, tap: { walked?: boolean }, pinned: BeltTool): boolean {
  return action.kind === "till" && tap.walked === true && pinned !== "hoe";
}
