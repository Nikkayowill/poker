/** The tool belt: which tool is in hand, and what using it on a square does. */

import { CARE_BONUS_CAP } from "./barn";
import { STACKACRES_CATALOGUE, isLivestock, type StackAcresCrop } from "./catalogue";
import { tapActionFor } from "./tap-action";
import type { StackAcresUnitSnapshot } from "./units";
import type { StackAcresInventory } from "./inventory";
import { FENCE_NEEDS_WOOD, FENCE_NOT_HERE, FENCE_WOOD_COST } from "./fences";
import { acreGateMessage, type AcreGate } from "./acres";
import { PATH_KIND_DEFS, PATH_NEEDS_STONE, PATH_NOT_HERE, type PathKind } from "./cobblestone";
import { BUILDING_IN_THE_WAY } from "./building-ground";
import { OVERGROWN_SQUARE } from "./crop-field-obstacles";
import { ANIMAL_IN_THE_WAY } from "./herd";
import { SPRINKLER_DEFS, SPRINKLER_NOT_HERE, sprinklerNeeds, type Sprinkler, type SprinklerKind } from "./sprinklers";

export const BELT_TOOLS = ["hand", "hoe", "can", "seeds", "fence", "sprinkler", "path"] as const;

export const QUICK_TOOLS = ["hand", "hoe", "can", "seeds"] as const;

export const WATER_TOOLS = ["rod", "net"] as const;
export type FishingGear = (typeof WATER_TOOLS)[number];

const BAG_TOOLS = ["fence", "sprinkler", "path", ...WATER_TOOLS] as const;

export function isBagTool(tool: BeltTool): boolean {
  return (BAG_TOOLS as readonly string[]).includes(tool);
}

/** Tools that only work on the Homestead. They go back in the bag when the farmer leaves it. */
export function isHomesteadTool(tool: BeltTool): boolean {
  return tool === "fence" || tool === "sprinkler" || tool === "path";
}

export function isFishingGear(tool: BeltTool): tool is FishingGear {
  return tool === "rod" || tool === "net";
}

export type BeltTool = (typeof BELT_TOOLS)[number] | FishingGear;

interface BeltToolDef {
  label: string;
  hint: string;
  icon: string;
}

export const BELT_TOOL_DEFS: Readonly<Record<BeltTool, BeltToolDef>> = {
  hand: {
    label: "Hand",
    hint: "Pick ready crops, feed hungry animals, clear weather-worn beds.",
    icon: "ico-harvest",
  },
  hoe: {
    label: "Hoe",
    hint: "Break new ground. Tap bare grass to dig a bed. Tap the Hoe again to switch it to lifting beds.",
    icon: "ico-hoe",
  },
  can: {
    label: "Watering can",
    hint: `Water a thirsty crop. Each time adds one to its harvest, up to ${CARE_BONUS_CAP}. Fill it at the well.`,
    icon: "ico-watering-can",
  },
  seeds: {
    label: "Seed pouch",
    hint: "Sow the seed you picked. Tap the pouch again to change it.",
    icon: "ico-plant",
  },
  fence: {
    label: "Fence",
    hint: `Put up a fence piece for ${FENCE_WOOD_COST} Wood. Use it on a fence to take it down and get the Wood back.`,
    icon: "ico-fence",
  },
  sprinkler: {
    label: "Sprinkler",
    hint: "Put up a sprinkler on clear ground. It waters the beds round it all day, but only watering by hand makes them grow extra. Use it on a sprinkler to pick it up and get the materials back. Tap the slot again to change the kind.",
    icon: "ico-fence",
  },
  path: {
    label: "Paths",
    hint: "Lay a path or floor tile on open ground. Use it on a piece to pick it up.",
    icon: "ico-fence",
  },
  rod: {
    label: "Rod",
    hint: "Cast a line and reel in a fish.",
    icon: "ico-rod",
  },
  net: {
    label: "Cast net",
    hint: "Throw the net and lift it around a fish.",
    icon: "ico-net",
  },
};

export interface BeltTarget {
  unit: StackAcresUnitSnapshot | null;
  tile: { tx: number; ty: number } | null;
  bedded: boolean;
  armed?: boolean;
  fenced: boolean;
  /** A herd animal or a dog is standing here. */
  occupied?: boolean;
  sprinkler?: Sprinkler | null;
  pathed?: boolean;
  /** A building or the greenhouse stands here. */
  built?: boolean;
  /** A tree, brush or rock still stands here. */
  overgrown?: boolean;
  gate?: AcreGate;
}

export interface BeltContext {
  water: number;
  feed: number;
  shelfFeed?: StackAcresInventory;
  gold: number;
  nowMs: number;
  seed: StackAcresCrop | null;
  seedsHeld: number;
  wood: number;
  stone?: number;
  sprinklerKind?: SprinklerKind;
  pathKind?: PathKind;
  /** Off, the hoe only ever digs, so a quick run of presses after digging never lifts a bed. */
  hoeLifts?: boolean;
  /** Today, as a care day (./barn.ts), so a hand on an animal nobody has looked in on yet has something to do. */
  careDay?: string;
}

export type BeltAction =
  | { kind: "idle" }
  | { kind: "collect"; unitId: string }
  | { kind: "replant"; unitId: string }
  | { kind: "feed"; unitId: string }
  /** Look in on an animal: free, once a day each (./barn.ts). */
  | { kind: "tend"; unitId: string }
  | { kind: "water"; unitId: string }
  | { kind: "clear"; unitId: string }
  | { kind: "till"; tx: number; ty: number }
  | { kind: "deed"; acreId: string }
  | { kind: "arm-lift"; tx: number; ty: number; reason: string }
  | { kind: "lift"; tx: number; ty: number }
  | { kind: "plant"; tx: number; ty: number; stock: StackAcresCrop }
  | { kind: "fence"; tx: number; ty: number }
  | { kind: "arm-unfence"; tx: number; ty: number; reason: string }
  | { kind: "unfence"; tx: number; ty: number }
  | { kind: "sprinkler"; tx: number; ty: number; sprinklerKind: SprinklerKind }
  | { kind: "arm-unsprinkler"; tx: number; ty: number; reason: string }
  | { kind: "unsprinkler"; tx: number; ty: number }
  | { kind: "path"; tx: number; ty: number; pathKind: PathKind }
  | { kind: "arm-unpath"; tx: number; ty: number; reason: string }
  | { kind: "unpath"; tx: number; ty: number }
  | { kind: "nothing"; reason: string; why: "blocked" | "waiting" };

const blocked = (reason: string): BeltAction => ({ kind: "nothing", reason, why: "blocked" });
const waiting = (reason: string): BeltAction => ({ kind: "nothing", reason, why: "waiting" });

export function beltAnimation(action: BeltAction): "water" | "harvest" | "hoe" | "plant" | "fence" | null {
  switch (action.kind) {
    case "fence":
    case "unfence":
    case "sprinkler":
    case "unsprinkler":
    case "path":
    case "unpath":
      return "fence";
    case "water":
      return "water";
    case "collect":
    case "replant":
    case "clear":
      return "harvest";
    case "till":
    case "lift":
      return "hoe";
    case "plant":
      return "plant";
    default:
      return null;
  }
}

export function resolveBeltAction(tool: BeltTool, target: BeltTarget, ctx: BeltContext): BeltAction {
  switch (tool) {
    case "hand":
      return handAction(target, ctx);
    case "can":
      return canAction(target, ctx);
    case "hoe":
      return hoeAction(target, ctx);
    case "seeds":
      return seedAction(target, ctx);
    case "fence":
      return fenceAction(target, ctx);
    case "sprinkler":
      return sprinklerAction(target, ctx);
    case "path":
      return pathAction(target, ctx);
    case "rod":
    case "net":
      return { kind: "idle" };
  }
}

export function isLiveAction(action: BeltAction): boolean {
  return action.kind !== "idle" && action.kind !== "nothing";
}

/** The Fence puts a piece up on clear ground and takes one down. */
function fenceAction(target: BeltTarget, ctx: BeltContext): BeltAction {
  if (!target.tile) return blocked(FENCE_NOT_HERE);
  const { tx, ty } = target.tile;
  if (target.fenced) {
    if (target.armed) return { kind: "unfence", tx, ty };
    return { kind: "arm-unfence", tx, ty, reason: "Press again to take this piece down." };
  }
  if (target.bedded) return blocked("There's a bed here.");
  if (target.sprinkler) return blocked("There's a sprinkler there.");
  if (target.pathed) return blocked("There's a path there.");
  if (target.occupied) return blocked(ANIMAL_IN_THE_WAY);
  const unowned = unownedGround(target);
  if (unowned) return unowned;
  if (ctx.wood < FENCE_WOOD_COST) return blocked(FENCE_NEEDS_WOOD);
  return { kind: "fence", tx, ty };
}

function pathAction(target: BeltTarget, ctx: BeltContext): BeltAction {
  if (!target.tile) return blocked(PATH_NOT_HERE);
  const { tx, ty } = target.tile;
  if (target.pathed) {
    if (target.armed) return { kind: "unpath", tx, ty };
    return { kind: "arm-unpath", tx, ty, reason: "Press again to pick this piece up." };
  }
  if (target.bedded) return blocked("There's a bed here.");
  if (target.fenced) return blocked("There's a fence there.");
  if (target.sprinkler) return blocked("There's a sprinkler there.");
  if (target.built) return blocked(BUILDING_IN_THE_WAY);
  if (target.overgrown) return blocked(OVERGROWN_SQUARE);
  const unowned = unownedGround(target);
  if (unowned) return unowned;
  const pathKind = ctx.pathKind ?? "cobble";
  if ((ctx.stone ?? 0) < PATH_KIND_DEFS[pathKind].stone) return blocked(PATH_NEEDS_STONE);
  return { kind: "path", tx, ty, pathKind };
}

function sprinklerAction(target: BeltTarget, ctx: BeltContext): BeltAction {
  if (!target.tile) return blocked(SPRINKLER_NOT_HERE);
  const { tx, ty } = target.tile;
  if (target.sprinkler) {
    if (target.armed) return { kind: "unsprinkler", tx, ty };
    return { kind: "arm-unsprinkler", tx, ty, reason: "Press again to pick this sprinkler up." };
  }
  if (target.bedded) return blocked("There's a bed here.");
  if (target.fenced) return blocked("There's a fence there.");
  if (target.pathed) return blocked("There's a path there.");
  if (target.occupied) return blocked(ANIMAL_IN_THE_WAY);
  const unowned = unownedGround(target);
  if (unowned) return unowned;
  const kind = ctx.sprinklerKind ?? "wooden";
  const def = SPRINKLER_DEFS[kind];
  if (ctx.wood < def.wood || (ctx.stone ?? 0) < def.stone) return blocked(sprinklerNeeds(kind));
  return { kind: "sprinkler", tx, ty, sprinklerKind: kind };
}

function handAction(target: BeltTarget, ctx: BeltContext): BeltAction {
  const unit = target.unit;
  if (!unit) return { kind: "idle" };
  const action = tapActionFor(unit, { feed: ctx.feed, gold: ctx.gold, nowMs: ctx.nowMs, shelfFeed: ctx.shelfFeed });
  if (action.kind === "refused") {
    // Nothing to feed it or take from it, but it hasn't been looked in on today. Hungry is still hungry first.
    if (ctx.careDay && action.why === "waiting" && isLivestock(unit.stock) && unit.caredOn !== ctx.careDay) return { kind: "tend", unitId: unit.id };
    return { kind: "nothing", reason: action.reason, why: action.why };
  }
  if (action.kind === "water") return blocked("This one is thirsty. Use the watering can.");
  return action;
}

function canAction(target: BeltTarget, ctx: BeltContext): BeltAction {
  const unit = target.unit;
  if (!unit) return blocked("Nothing here to water.");
  if (unit.state !== "dry") return waiting("This one does not need water yet.");
  if (ctx.water < 1) return blocked("Your watering can is empty. Fill it at the well.");
  return { kind: "water", unitId: unit.id };
}

/** Digging is what it does. */
function hoeAction(target: BeltTarget, ctx: BeltContext): BeltAction {
  if (!target.tile) return blocked("Can't dig here. Beds go on clear ground on the Homestead or in the Crop Fields.");
  if (target.fenced) return blocked("There's a fence there.");
  if (target.sprinkler) return blocked("There's a sprinkler there.");
  if (target.pathed) return blocked("There's a path there. Pick it up first.");
  const { tx, ty } = target.tile;
  if (!ctx.hoeLifts) {
    if (target.bedded) return waiting("This bed is dug.");
    if (target.occupied) return blocked(ANIMAL_IN_THE_WAY);
    return unownedGround(target) ?? { kind: "till", tx, ty };
  }
  if (!target.bedded) return blocked(HOE_SET_TO_LIFT);
  if (target.unit) return blocked("Something is growing here. Pick it first.");
  if (target.armed) return { kind: "lift", tx, ty };
  return { kind: "arm-lift", tx, ty, reason: "Press again to lift this bed." };
}

const HOE_SET_TO_LIFT = "The hoe is set to lift beds. Tap the Hoe to dig again.";

function unownedGround(target: BeltTarget): BeltAction | null {
  const gate = target.gate;
  if (!gate || gate.ok) return null;
  if (gate.reason === "not_owned") return { kind: "deed", acreId: gate.acre.id };
  return blocked(acreGateMessage(gate));
}

function seedAction(target: BeltTarget, ctx: BeltContext): BeltAction {
  if (!target.tile) return blocked("Seeds go in a soil bed.");
  if (target.unit) {
    if (
      target.unit.state === "ready" &&
      !isLivestock(target.unit.stock) &&
      ctx.seed === target.unit.stock &&
      ctx.seedsHeld > 0
    ) {
      return { kind: "replant", unitId: target.unit.id };
    }
    return blocked("Something is already growing here.");
  }
  if (!target.bedded) return blocked("Break the ground with the hoe first.");
  if (!ctx.seed) return blocked("The pouch is empty. Cora keeps seed at her stall or the Market in town.");
  if (ctx.seedsHeld < 1) return blocked(`No ${STACKACRES_CATALOGUE[ctx.seed].label} seeds left.`);
  return { kind: "plant", tx: target.tile.tx, ty: target.tile.ty, stock: ctx.seed };
}
