/** The player intents sent to `/api/stackacres/actions`, and the identity helpers keyed off them. */

import { isHerdStock } from "./herd";
import type { HerdMove } from "./herd-settle";
import type { GymStationId } from "./fitness";
import type { Arrow, HuntPick } from "./hunt-shot";
import type { HuntingWeapon } from "./hunting";
import type { InstitutionId } from "./institutions";
import type { AxePayment } from "./axe";
import {
  isLivestock,
  isMarketLivestock,
  STACKACRES_MARKET_ANIMALS,
  type StackAcresCrop,
  type StackAcresStock,
  stackacresStockNoun,
} from "./catalogue";
import type { StackAcresBuyableCutter } from "./cutters";
import type { StackAcresBuyableEquipment } from "./hoes";
import type { SprinklerKind } from "./sprinklers";
import type { NpcId } from "./friendship";
import type { MachineItemId } from "./machine-items";
import type { TownBuyerId } from "./town-buyers";
import type { MachineKind } from "./machines";
import type { RecipeId } from "./recipes";
import type { FoodItem } from "./energy";
import type { FishingDepth, FishingWater } from "./fishing";
import type { LoungeSnack } from "./lounge";
import type { ZoneId } from "./zones";
import type { PathKind } from "./cobblestone";
import type { QuestPlaceId } from "./farm-events";
import { EMPIRE_BUILDINGS, type BuildingArea, type EmpireBuildingKind } from "./empire-buildings";
import type { GroceryItemKind } from "./grocery-layout";
import type { HouseItemKind } from "./house-layout";
import type { RestaurantItemKind } from "./restaurant-layout";
import type { DishId, ShiftId, Venue } from "./restaurant-menu";
import type { CookStep } from "./restaurant-cooking";
import type { StaffRole } from "./restaurant-shift";
import { isYardDecor } from "./yard-decor";

export type Action =
  | { action: "expand-capacity"; stock: StackAcresStock }
  | { action: "build-greenhouse"; tx: number; ty: number }
  | {
      action: "stock";
      stock: StackAcresStock;
      inGreenhouse?: boolean;
      /** With `inGreenhouse`: how many of its beds to sow. */
      beds?: number;
      tx?: number;
      ty?: number;
      tiles?: { tx: number; ty: number }[];
    }
  | { action: "buy-stock"; stock: StackAcresStock }
  | { action: "retire"; unitId: string }
  | { action: "collect"; unitIds?: string[] }
  | { action: "replant"; unitId: string }
  | { action: "feed"; unitId: string }
  | { action: "care"; unitId: string }
  /** Blank puts back the name it came with (./bloodlines.ts). */
  | { action: "name-animal"; unitId: string; name: string }
  | { action: "pair-animals"; unitId: string; withId: string }
  | { action: "welcome-young"; unitId: string }
  | { action: "visit-stud"; unitId: string }
  | { action: "enter-fair"; unitId: string }
  // Feeds the hungry animals in one pen, a serving each, as far as the feed
  // goes. What dropping the feed scoop on a trough sends.
  | { action: "feed-pen"; zone: ZoneId }
  | { action: "water"; unitId: string; unitIds?: string[] }
  | { action: "draw-water" }
  | { action: "claim-starter-seeds" }
  | { action: "pay-upkeep" }
  // A landed fish: how it was cast and when it bit. Which fish that was is the
  // server's to work out, same posture as `collect`'s Gold.
  // `bait` spends one Radish on the hook for better odds.
  | { action: "catch-fish"; bait: boolean; cast: number; water: FishingWater; depth?: FishingDepth; castId?: string }
  | import("./lunch").LunchAction
  | { action: "eat"; item: FoodItem }
  | { action: "buy-lounge-refreshment"; item: LoungeSnack }
  | { action: "lounge-buy" }
  | { action: "lounge-stock"; item: MachineItemId; quantity: number }
  | { action: "lounge-collect" }
  | ({ venue?: Venue } & (
    | { action: "restaurant-talk"; topic: "shop" | "job" }
    | { action: "restaurant-work"; acceptOffer?: boolean }
    | { action: "restaurant-buy" }
    | { action: "restaurant-hire" | "restaurant-assign"; name: string; role: StaffRole }
    | { action: "restaurant-fire"; name: string }
    | { action: "restaurant-menu"; shift: ShiftId; dishes: DishId[] }
    | { action: "restaurant-display"; dish: DishId; mix: number }
    | { action: "restaurant-stock"; item: MachineItemId; quantity: number; from: "pack" | "market" }
    | { action: "restaurant-furnish"; kind: RestaurantItemKind; tx: number; ty: number }
    | { action: "restaurant-place"; id: string; to: { tx: number; ty: number } | null }
    | { action: "restaurant-attend" }
    | { action: "restaurant-cook"; ticket: string; step?: CookStep }
    | { action: "restaurant-dish-up"; ticket: string; presses: number[]; round?: number }
    | { action: "restaurant-pick-up"; ticket: string }
    | { action: "restaurant-serve"; ticket: string; seat: string }
    | { action: "restaurant-drop"; ticket?: string; round?: number }
    | { action: "restaurant-collect" }
  ))
  | { action: "buy-hunting-tag" }
  | { action: "buy-hunting-weapon"; weapon: HuntingWeapon }
  | { action: "start-hunt"; assist: boolean; weapon: HuntingWeapon }
  | { action: "take-shot"; attemptId: string; stalk: number; young?: boolean; antlers?: boolean; approach?: HuntPick["approach"]; arrows: Arrow[] }
  | { action: "abandon-hunt"; attemptId: string }
  | { action: "bag-quarry" }
  | { action: "chop-tree"; nodeId: string }
  | { action: "work-land"; obstacleId: string }
  | { action: "mine-stone"; nodeId: string }
  | { action: "gather-forage"; nodeId: string }
  | { action: "clear"; unitId: string }
  | { action: "buy-feed"; itemId: string; quantity: number }
  | { action: "selling-license" }
  | { action: "build-market-booth" }
  | { action: "buy-bakery-bread" }
  | { action: "sell"; buyer: TownBuyerId; item: MachineItemId; quantity: number }
  | { action: "ship-livestock" }
  | { action: "upgrade-tool" }
  | { action: "upgrade-axe"; pay: AxePayment }
  | { action: "buy-cutter"; cutter: StackAcresBuyableCutter }
  | { action: "buy-equipment"; kind: StackAcresBuyableEquipment }
  | { action: "hire-hand" }
  | { action: "dismiss-hand" }
  | { action: "hand-chores" }
  | { action: "place-machine"; kind: MachineKind }
  | { action: "process"; recipe: RecipeId; batches?: number }
  | { action: "work" }
  | { action: "request-contract" }
  | { action: "pass-contract"; contractId?: string }
  | { action: "fulfill-contract"; contractId?: string }
  | { action: "claim-farm-board"; code: string }
  | { action: "load-supply-bus"; item: MachineItemId; quantity: number }
  | { action: "settle-supply-bus" }
  | { action: "place-soil-tile"; tx: number; ty: number; tiles?: { tx: number; ty: number }[] }
  | { action: "remove-soil-tile"; tx: number; ty: number }
  | { action: "place-fence"; tx: number; ty: number }
  | { action: "remove-fence"; tx: number; ty: number }
  | { action: "place-sprinkler"; tx: number; ty: number; kind: SprinklerKind }
  | { action: "remove-sprinkler"; tx: number; ty: number }
  | { action: "place-path"; tx: number; ty: number; kind?: PathKind }
  | { action: "remove-path"; tx: number; ty: number }
  // Sheep and cattle stand where the player sets them (./herd.ts), by Homestead
  // map square. Neither spends or refunds anything.
  // The end of a round-up: the square each animal was driven to, all in one request.
  | { action: "settle-herd"; moves: HerdMove[]; area?: "homestead" | "empire" }
  | { action: "place-animal"; unitId: string; tx: number; ty: number; area?: "homestead" | "empire" }
  | { action: "pick-up-animal"; unitId: string }
  | { action: "buy-cat" }
  | { action: "buy-dog"; tx: number; ty: number }
  | { action: "move-dog"; id: string; tx: number; ty: number }
  | { action: "buy-building"; area?: BuildingArea; kind: EmpireBuildingKind; tx: number; ty: number }
  | { action: "place-building"; id: string; tx: number; ty: number }
  | { action: "pick-up-building"; id: string }
  | { action: "buy-acre"; acreId: string }
  | { action: "settle-rent" }
  | { action: "buy-home"; home: import("./housing").CityHome }
  | { action: "repair-institution"; institution: InstitutionId }
  | { action: "work-out"; station: GymStationId }
  | { action: "grocery-take-over" }
  | { action: "market-buy"; payment: "cash" }
  | { action: "market-buy"; payment: "loan"; down?: number }
  | { action: "market-pay-loan"; amount: number }
  | { action: "grocery-hire"; name: string }
  | { action: "grocery-fire"; name: string }
  | { action: "grocery-collect" }
  | ({ action: "grocery-order" } & import("./grocery-orders").OrderIntent)
  | { action: "grocery-deposit"; item: MachineItemId; quantity: number }
  | { action: "ship-to-grocery"; item: MachineItemId; quantity: number }
  | { action: "grocery-buy"; kind: GroceryItemKind; tx: number; ty: number }
  | { action: "grocery-place"; id: string; tx: number; ty: number }
  | { action: "grocery-store"; id: string }
  | { action: "buy-seed"; crop: StackAcresCrop; quantity: number }
  | { action: "house-add"; kind: HouseItemKind; tx: number; ty: number }
  | { action: "house-place"; id: string; to: { tx: number; ty: number } | null }
  | { action: "house-clear" }
  | { action: "sleep" }
  | { action: "begin-day" }
  | { action: "settle-rain" }
  | { action: "run-silo" }
  | { action: "give-gift"; npc: NpcId; item: MachineItemId }
  | { action: "hear-story"; npc: NpcId; chapter: number }
  | { action: "reach-quest-place"; placeId: QuestPlaceId };

const COLLECT_INTENT_PREFIX = "collect:";

export function unitsBeingCollected(intents: Iterable<string>): Set<string> {
  const ids = new Set<string>();
  for (const intent of intents) {
    if (!intent.startsWith(COLLECT_INTENT_PREFIX)) continue;
    for (const id of intent.slice(COLLECT_INTENT_PREFIX.length).split(",")) ids.add(id);
  }
  return ids;
}

/**
 * The identity both duplicate guards use: the in-flight set that drops a second press, and the idempotency key
 * held for a request whose answer never came. Two different actions must never share one.
 */
export function intentOf(body: Action): string {
  if ("venue" in body && body.venue === "bakery") return `bakery:${intentOf({ ...body, venue: "restaurant" })}`;
  // A second thought about a name, or about who to pair with, is a new ask and never a retry of the last one.
  if (body.action === "name-animal") return `${body.action}:${body.unitId}:${body.name}`;
  if (body.action === "pair-animals") return `${body.action}:${body.unitId}:${body.withId}`;
  if ("unitId" in body) return `${body.action}:${body.unitId}`;
  if ("attemptId" in body) return `${body.action}:${body.attemptId}`;
  if (body.action === "collect" && body.unitIds && body.unitIds.length > 0) {
    return `${COLLECT_INTENT_PREFIX}${[...body.unitIds].sort().join(",")}`;
  }
  if (body.action === "stock") {
    if (body.inGreenhouse) return `stock:${body.stock}:greenhouse`;
    if (body.tiles && body.tiles.length > 0) {
      return `stock:${body.stock}:${body.tiles.map((tile) => `${tile.tx},${tile.ty}`).join(";")}`;
    }
    if (body.tx !== undefined && body.ty !== undefined) return `stock:${body.stock}:${body.tx},${body.ty}`;
    return `stock:${body.stock}`;
  }
  if ("stock" in body) return `${body.action}:${body.stock}`;
  if ("crop" in body) return `${body.action}:${body.crop}`;
  if (body.action === "buy-home") return `buy-home:${body.home}`;
  if (body.action === "repair-institution") return `${body.action}:${body.institution}`;
  if (body.action === "work-out") return `${body.action}:${body.station}`;
  if (body.action === "place-building" || body.action === "pick-up-building") return `building:${body.id}`;
  if (body.action === "move-dog") return `dog:${body.id}`;
  // Before the `tx` branch: two kinds can share a square (a rug under a fixture).
  if (body.action === "place-soil-tile" && body.tiles && body.tiles.length > 0) {
    return `place-soil-tile:${body.tiles.map((tile) => `${tile.tx},${tile.ty}`).join(";")}`;
  }
  if (body.action === "restaurant-furnish") return `${body.action}:${body.kind}:${body.tx},${body.ty}`;
  if (body.action === "house-add") return `${body.action}:${body.kind}:${body.tx},${body.ty}`;
  if (body.action === "house-place") return `house-item:${body.id}:${body.to ? `${body.to.tx},${body.to.ty}` : "away"}`;
  if (body.action === "restaurant-place") return `restaurant-item:${body.id}`;
  if (body.action === "restaurant-hire" || body.action === "restaurant-assign" || body.action === "restaurant-fire") return `restaurant-staff:${body.name}`;
  if (body.action === "restaurant-menu") return `${body.action}:${body.shift}`;
  if (body.action === "restaurant-stock") return `${body.action}:${body.item}:${body.from}`;
  if (body.action === "grocery-buy") return `${body.action}:${body.kind}:${body.tx},${body.ty}`;
  if (body.action === "grocery-place" || body.action === "grocery-store") return `grocery-item:${body.id}`;
  if (body.action === "grocery-hire" || body.action === "grocery-fire") return `grocery-staff:${body.name}`;
  // Before the generic "item" branch: a gift carries `item` but no `quantity`.
  if (body.action === "hear-story") return `${body.action}:${body.npc}:${body.chapter}`;
  if ("npc" in body) return `${body.action}:${body.npc}:${body.item}`;
  if (body.action === "pack" || body.action === "grill" || body.action === "eat-lunch") return "lunch";
  if (body.action === "eat" || body.action === "buy-lounge-refreshment") return `${body.action}:${body.item}`;
  if ("item" in body) return `${body.action}:${body.item}:${body.quantity}`;
  if ("itemId" in body) return `${body.action}:${body.itemId}`;
  if ("zone" in body) return `${body.action}:${body.zone}`;
  if ("tx" in body) return `${body.action}:${body.tx},${body.ty}`;
  if ("recipe" in body) return `${body.action}:${body.recipe}`;
  if ("kind" in body) return `${body.action}:${body.kind}`;
  if ("nodeId" in body) return `${body.action}:${body.nodeId}`;
  if ("obstacleId" in body) return `${body.action}:${body.obstacleId}`;
  // Two finished jobs, two acres or two places are two asks: on the bare action name the second press was dropped.
  if (body.action === "claim-farm-board") return `${body.action}:${body.code}`;
  if (body.action === "buy-acre") return `${body.action}:${body.acreId}`;
  if (body.action === "reach-quest-place") return `${body.action}:${body.placeId}`;
  return body.action;
}

/** Sheep, cows, hogs and steers stand where you put them, once you are back on the farm. */
const SET_DOWN = "Pick its spot out on the farm.";

export function purchaseCueText(body: Action): string | null {
  switch (body.action) {
    case "stock":
      if (isMarketLivestock(body.stock)) return `Bought a ${STACKACRES_MARKET_ANIMALS[body.stock].feederLabel.toLowerCase()}! ${SET_DOWN}`;
      return isLivestock(body.stock) ? `Rented a ${stackacresStockNoun(body.stock, 1)}!${isHerdStock(body.stock) ? ` ${SET_DOWN}` : ""}` : null;
    case "buy-stock":
      return `Bought a ${stackacresStockNoun(body.stock, 1)}!${isHerdStock(body.stock) ? ` ${SET_DOWN}` : ""}`;
    case "expand-capacity":
      return "Capacity expanded!";
    case "buy-feed":
      return "Feed delivered!";
    case "buy-seed":
      return "Seeds delivered!";
    case "upgrade-tool":
      return "Spade upgraded!";
    case "upgrade-axe":
      return "New axe in hand!";
    case "buy-cutter":
      return "New tool in hand!";
    case "build-greenhouse":
      return "Greenhouse raised!";
    case "buy-building":
      return isYardDecor(body.kind) ? null : `${EMPIRE_BUILDINGS[body.kind].label} built!`;
    case "buy-cat":
      return "Your cat is home.";
    case "buy-dog":
      return "Your dog's on watch!";
    default:
      return null;
  }
}

export function newIntentKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
