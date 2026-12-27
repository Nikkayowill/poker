/**
 * The tool belt: which tool is in hand, and what using it on a square does.
 *
 * This replaces the old "tap the thing, then drag a token onto it" gesture
 * (stackacres-drag-affordance.tsx) and the seed ring (stackacres-radial-menu.tsx).
 * A tool is held, the farmer walks to the square, and the tool fires when he
 * gets there. The belt is the reason the farmer has to be NEXT to what he
 * works: one square, one action, one body standing on it.
 *
 * Only tools the top-down world can actually draw are on the belt. The scythe
 * and the pipe are deliberately absent until it draws them, because a belt key
 * that silently does nothing is the exact thing this replaced (see
 * components/arcade/stackacres-td/topdown-world.tsx's own header on which
 * contract methods are still no-ops).
 *
 * It decides nothing new about what a unit affords: the hand defers to
 * `tapActionFor` (./tap-action.ts), which defers to `unitRowAction`
 * (./district-panel.ts), which is still the one place that knows. This only
 * says which question the held tool is asking.
 *
 * Pure, so it is tested without React or Phaser (toolbelt.test.ts).
 */

import { STACKACRES_CATALOGUE, isLivestock, type StackAcresCrop } from "./catalogue";
import { tapActionFor } from "./tap-action";
import type { StackAcresUnitSnapshot } from "./units";
import type { StackAcresInventory } from "./inventory";
import { FENCE_NEEDS_WOOD, FENCE_NOT_HERE, FENCE_WOOD_COST } from "./fences";
import { acreGateMessage, type AcreGate } from "./acres";
import { PATH_NEEDS_STONE, PATH_NOT_HERE, PATH_STONE_COST } from "./cobblestone";
import { SPRINKLER_DEFS, SPRINKLER_NOT_HERE, sprinklerNeeds, type Sprinkler, type SprinklerKind } from "./sprinklers";

/** The belt, in the order it is drawn. `hand` is the resting slot every session starts in. */
export const BELT_TOOLS = ["hand", "hoe", "can", "seeds", "fence", "sprinkler", "path"] as const;

/** The four slots that ride the belt. The rest are in the bag, one press away. */
export const QUICK_TOOLS = ["hand", "hoe", "can", "seeds"] as const;

/** Tools picked from the bag page: the fence and the sprinklers on the Homestead, the rod by the dock. */
export const BAG_TOOLS = ["fence", "sprinkler", "path", "rod"] as const;

export function isBagTool(tool: BeltTool): boolean {
  return (BAG_TOOLS as readonly string[]).includes(tool);
}

/** Slots the belt only shows while he stands by the dock. */
export const WATER_TOOLS = ["rod"] as const;

export type BeltTool = (typeof BELT_TOOLS)[number] | (typeof WATER_TOOLS)[number];

export interface BeltToolDef {
  /** What the slot says, and what a screen reader announces. */
  label: string;
  /** One short line saying what it does, for the slot's title. */
  hint: string;
  /** A painter in components/arcade/stackacres/stackacres-art.ts, kept as a plain
   *  string so this file stays free of a components/ import (same posture ./tools.ts takes). */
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
    hint: "Water a thirsty crop. Fill it at the well.",
    icon: "ico-watering-can",
  },
  seeds: {
    // The slot draws the crop actually on the wheel when one is picked; this is
    // the empty-pouch fallback.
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
    hint: "Put up a sprinkler on open grass. It waters the beds round it all day. Use it on a sprinkler to pick it up and get the materials back. Tap the slot again to change the kind.",
    icon: "ico-fence",
  },
  path: {
    label: "Cobblestone",
    hint: `Lay a cobblestone path piece on open ground for ${PATH_STONE_COST} Stone. Use it on a piece to pick it up and get the Stone back.`,
    icon: "ico-fence",
  },
  rod: {
    label: "Rod",
    hint: "Press Use to walk out on the dock and cast.",
    icon: "ico-rod",
  },
};

/**
 * The square a tool is about to be used on: whatever the farmer walked to, or
 * the one he is facing when the Use key is pressed. `tile` is null anywhere a
 * bed cannot go -- off the Homestead's grass paddocks and the Crop Fields --
 * where there is no bed to lay or sow.
 */
export interface BeltTarget {
  unit: StackAcresUnitSnapshot | null;
  tile: { tx: number; ty: number } | null;
  /** That tile already has a bed on it. */
  bedded: boolean;
  /** This exact tile is already armed for lifting, so the next hoe press lifts it. */
  armed?: boolean;
  /** A fence piece stands on this square. */
  fenced: boolean;
  /** The sprinkler standing on this square, if any. */
  sprinkler?: Sprinkler | null;
  /** A cobblestone path piece lies on this square. */
  pathed?: boolean;
  /** Whether the farm owns the wild acre under this square (./acres.ts). Missing reads as owned. */
  gate?: AcreGate;
}

/** Everything the belt reads off the farm to answer. Display-only, like `tapActionFor`'s own context. */
export interface BeltContext {
  water: number;
  feed: number;
  /** The shelf, which a hungry hen or cattle eats from before the Feed Sack (./feeding.ts). */
  shelfFeed?: StackAcresInventory;
  gold: number;
  nowMs: number;
  /** The crop on the seed wheel, and how many of it are held. Livestock is bought
   *  from a shop, never sown, so the pouch only ever holds a crop. */
  seed: StackAcresCrop | null;
  seedsHeld: number;
  /** Wood on the shelf, which fence pieces are built from. */
  wood: number;
  /** Stone on the shelf, which the bigger sprinklers are built from. */
  stone?: number;
  /** Which sprinkler the slot puts up. */
  sprinklerKind?: SprinklerKind;
  /** The hoe is switched to lifting beds (its slot pressed a second time). Off, the
   *  hoe only ever digs, so a quick run of presses after digging never lifts a bed. */
  hoeLifts?: boolean;
  /** Today, as a care day (./barn.ts), so a hand on an animal nobody has looked in on yet has something to do. */
  careDay?: string;
}

/**
 * What using the held tool here sends. `nothing` never reaches the network; it
 * is a line floated where the farmer is standing, and `why` picks the voice the
 * same way `StackAcresTapAction` does (a real no knocks on wood, a crop that is
 * merely still growing stays quiet).
 */
export type BeltAction =
  /** The square affords nothing and the player asked for nothing: he simply walked here. Silent. */
  | { kind: "idle" }
  | { kind: "collect"; unitId: string }
  | { kind: "replant"; unitId: string }
  | { kind: "feed"; unitId: string }
  /** Look in on an animal: free, once a day each (./barn.ts). */
  | { kind: "tend"; unitId: string }
  | { kind: "water"; unitId: string }
  | { kind: "clear"; unitId: string }
  | { kind: "till"; tx: number; ty: number }
  /** Hoe or fence on wild ground the farm does not own: ask whether to buy the acre. */
  | { kind: "deed"; acreId: string }
  /** The hoe on a bare bed, first press: ask before lifting it. */
  | { kind: "arm-lift"; tx: number; ty: number; reason: string }
  | { kind: "lift"; tx: number; ty: number }
  | { kind: "plant"; tx: number; ty: number; stock: StackAcresCrop }
  | { kind: "fence"; tx: number; ty: number }
  /** The Fence on a piece, first press: ask before taking it down. */
  | { kind: "arm-unfence"; tx: number; ty: number; reason: string }
  | { kind: "unfence"; tx: number; ty: number }
  | { kind: "sprinkler"; tx: number; ty: number; sprinklerKind: SprinklerKind }
  /** The Sprinkler on one, first press: ask before picking it up. */
  | { kind: "arm-unsprinkler"; tx: number; ty: number; reason: string }
  | { kind: "unsprinkler"; tx: number; ty: number }
  | { kind: "path"; tx: number; ty: number }
  /** The Cobblestone on a piece, first press: ask before picking it up. */
  | { kind: "arm-unpath"; tx: number; ty: number; reason: string }
  | { kind: "unpath"; tx: number; ty: number }
  | { kind: "nothing"; reason: string; why: "blocked" | "waiting" };

const blocked = (reason: string): BeltAction => ({ kind: "nothing", reason, why: "blocked" });
const waiting = (reason: string): BeltAction => ({ kind: "nothing", reason, why: "waiting" });

/** Which farmer animation acts a belt action out, or null when nothing is sent. */
export function beltAnimation(action: BeltAction): "water" | "harvest" | "hoe" | "plant" | "fence" | null {
  switch (action.kind) {
    // The same jab as planting, named apart so only a seed throws a seed puff.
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
    // The rod's Use press casts in the world (scene.ts `walkToCast`); a square it walks to is just a walk.
    case "rod":
      return { kind: "idle" };
  }
}

/** The action does something: it is not a walk and not a refusal. */
export function isLiveAction(action: BeltAction): boolean {
  return action.kind !== "idle" && action.kind !== "nothing";
}

/**
 * The Fence puts a piece up on open grass and takes one down. Taking one down
 * is two presses, the same confirm lifting a bed has, even though the Wood all
 * comes back: a walk along a fence with Use held should never unbuild it.
 */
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
  const unowned = unownedGround(target);
  if (unowned) return unowned;
  if (ctx.wood < FENCE_WOOD_COST) return blocked(FENCE_NEEDS_WOOD);
  return { kind: "fence", tx, ty };
}

/** The Cobblestone lays a piece on open ground and picks one up, with the same two-press confirm the Fence has. */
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
  const unowned = unownedGround(target);
  if (unowned) return unowned;
  if ((ctx.stone ?? 0) < PATH_STONE_COST) return blocked(PATH_NEEDS_STONE);
  return { kind: "path", tx, ty };
}

/** The Sprinkler puts one up on open grass and picks one up, with the same two-press confirm the Fence has. */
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
  const unowned = unownedGround(target);
  if (unowned) return unowned;
  const kind = ctx.sprinklerKind ?? "wooden";
  const def = SPRINKLER_DEFS[kind];
  if (ctx.wood < def.wood || (ctx.stone ?? 0) < def.stone) return blocked(sprinklerNeeds(kind));
  return { kind: "sprinkler", tx, ty, sprinklerKind: kind };
}

/**
 * The hand is the catch-all: it picks, it feeds, it clears. Watering is
 * deliberately NOT here even though `tapActionFor` offers it, because the can
 * is its own slot and a hand that also waters would make the can pointless.
 */
function handAction(target: BeltTarget, ctx: BeltContext): BeltAction {
  const unit = target.unit;
  // An empty hand on empty ground is a walk, not a refusal. Floating "nothing
  // here" every time a finger picks a spot to stand is how a farm turns naggy.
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

/**
 * The hoe has two jobs that never mix. Digging is what it does. Lifting a bed
 * back up only happens once the player has switched it over (`hoeLifts`), so
 * pressing again on a bed just dug can never take it away. Switched over, the
 * hoe digs nothing, and lifting still takes two presses: the first arms this
 * one tile and says so, the second does it.
 */
function hoeAction(target: BeltTarget, ctx: BeltContext): BeltAction {
  if (!target.tile) return blocked("Can't dig here. Beds go on open grass by the house, or in the Crop Fields.");
  if (target.fenced) return blocked("There's a fence there.");
  if (target.sprinkler) return blocked("There's a sprinkler there.");
  if (target.pathed) return blocked("There's a path there. Pick it up first.");
  const { tx, ty } = target.tile;
  if (!ctx.hoeLifts) {
    // Quiet, not a refusal: a bed is what the hoe was for.
    if (target.bedded) return waiting("This bed is dug.");
    return unownedGround(target) ?? { kind: "till", tx, ty };
  }
  if (!target.bedded) return blocked(HOE_SET_TO_LIFT);
  if (target.unit) return blocked("Something is growing here. Pick it first.");
  if (target.armed) return { kind: "lift", tx, ty };
  return { kind: "arm-lift", tx, ty, reason: "Press again to lift this bed." };
}

/** What the hoe says on grass while it is switched to lifting. */
export const HOE_SET_TO_LIFT = "The hoe is set to lift beds. Tap the Hoe to dig again.";

/** What the hoe and the fence say on wild ground the farm has not bought, or null when it is theirs. */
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
  if (!ctx.seed) return blocked("The pouch is empty. Cora keeps seed at the market or the grocery in town.");
  if (ctx.seedsHeld < 1) return blocked(`No ${STACKACRES_CATALOGUE[ctx.seed].label} seeds left.`);
  return { kind: "plant", tx: target.tile.tx, ty: target.tile.ty, stock: ctx.seed };
}
