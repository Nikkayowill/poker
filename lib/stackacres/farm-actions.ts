/**
 * The player intents StackAcres' client sends to `/api/stackacres/actions`,
 * and the two identity helpers keyed off them.
 *
 * Lives in lib/ rather than beside the component so the optimistic-prediction
 * layer (./optimistic-actions.ts) and the component can share one definition
 * of what an action IS -- and so `intentOf` is reachable by vitest, which
 * lib/ is and components/ is not.
 *
 * This is intents only: the server's own discriminated union in
 * app/api/stackacres/actions/route.ts is the wire authority.
 */

import type { HerdMove } from "./herd-settle";
import type { GymStationId } from "./fitness";
import type { Arrow } from "./hunt-shot";
import type { InstitutionId } from "./institutions";
import type { AxePayment } from "./axe";
import {
  isLivestock,
  isMarketLivestock,
  STACKACRES_CATALOGUE,
  STACKACRES_MARKET_ANIMALS,
  type StackAcresCrop,
  type StackAcresStock,
} from "./catalogue";
import type { StackAcresBuyableCutter } from "./cutters";
import type { StackAcresBuyableEquipment } from "./hoes";
import type { SprinklerKind } from "./sprinklers";
import type { HiddenZoneId, SecretItemId } from "./secrets";
import type { NpcId } from "./friendship";
import type { MachineItemId } from "./machine-items";
import type { TownBuyerId } from "./town-buyers";
import type { MachineKind } from "./machines";
import type { RecipeId } from "./recipes";
import type { FoodItem } from "./energy";
import type { LoungeSnack } from "./lounge";
import type { ZoneId } from "./zones";
import type { QuestPlaceId } from "./story/places";
import type { TravelerId } from "./story/travelers";
import { EMPIRE_BUILDINGS, type BuildingArea, type EmpireBuildingKind } from "./empire-buildings";
import type { GroceryItemKind } from "./grocery-layout";
import type { RestaurantItemKind } from "./restaurant-layout";
import type { DishId, ShiftId, Venue } from "./restaurant-menu";
import type { StaffRole } from "./restaurant-shift";

export type Action =
  | { action: "expand-capacity"; stock: StackAcresStock }
  | { action: "build-greenhouse"; tx: number; ty: number }
  // `tx`/`ty` name the bed `onRadialSeed` tapped, when the tap named a real
  // bed -- see `predictStackAcresAction`'s "stock" case in
  // optimistic-actions.ts for why the optimistic guess needs them too, not
  // just the server. `tiles` is the group-plant equivalent: a whole
  // >=2x2 block of bare, same-tier beds (`plantableTileGroup`, soil.ts),
  // sown with one seed each in a single request instead of one at a time.
  | {
      action: "stock";
      stock: StackAcresStock;
      inGreenhouse?: boolean;
      tx?: number;
      ty?: number;
      tiles?: { tx: number; ty: number }[];
    }
  | { action: "buy-stock"; stock: StackAcresStock }
  | { action: "retire"; unitId: string }
  // No `unitIds` means "bring in everything that is ready" -- what the
  // Harvest key sends. A single id is what tapping one unit sends.
  | { action: "collect"; unitIds?: string[] }
  // A ready crop, with the seed pouch held on the same crop, can be brought
  // in and sown back into its exact bed in one deliberate press.
  | { action: "replant"; unitId: string }
  | { action: "feed"; unitId: string }
  | { action: "care"; unitId: string }
  /** Blank puts back the name it came with (./bloodlines.ts). */
  | { action: "name-animal"; unitId: string; name: string }
  | { action: "pair-animals"; unitId: string; withId: string }
  | { action: "welcome-young"; unitId: string }
  // Feeds the hungry animals in one pen, a serving each, as far as the feed
  // goes. What dropping the feed scoop on a trough sends.
  | { action: "feed-pen"; zone: ZoneId }
  // unitId is always the tapped crop -- kept as the intent key so a re-press
  // mid-flight still dedupes to the same gesture. unitIds is set only when
  // the drop landed on a >=2x2 block of thirsty crops (the water can's own
  // drag gesture, see stackacres-farm.tsx's `onWorldUnitTap`), naming the
  // whole block to water in one request; absent it, this waters unitId alone.
  | { action: "water"; unitId: string; unitIds?: string[] }
  // Fills the watering can at the well.
  | { action: "draw-water" }
  // Ray's starter pouch of carrot seed, once per farm.
  | { action: "claim-starter-seeds" }
  // Today's land upkeep out of Gold, sent once when the farm opens.
  | { action: "pay-upkeep" }
  // The dock's cast, completed: which fish it lands is the server's own
  // dice roll, same posture as `collect`'s Gold.
  // `bait` spends one Radish on the hook for better odds.
  | { action: "catch-fish"; bait: boolean; cast: number }
  | { action: "eat"; item: FoodItem }
  // The Lounge bar: the energy lands on the spot and nothing goes in the pack.
  | { action: "buy-lounge-refreshment"; item: LoungeSnack }
  // The Lantern Lounge as a business (./lounge.ts): buying it, stocking its kitchen, emptying its till.
  | { action: "lounge-buy" }
  | { action: "lounge-stock"; item: MachineItemId; quantity: number }
  | { action: "lounge-collect" }
  // The restaurant (./restaurant.ts): buying and furnishing it, its staff, menus and fridge, cooking a shift, and its till.
  | ({ venue?: Venue } & (
    | { action: "restaurant-work" }
    | { action: "restaurant-buy" }
    | { action: "restaurant-hire" | "restaurant-assign"; name: string; role: StaffRole }
    | { action: "restaurant-fire"; name: string }
    | { action: "restaurant-menu"; shift: ShiftId; dishes: DishId[] }
    | { action: "restaurant-stock"; item: MachineItemId; quantity: number; from: "pack" | "market" }
    | { action: "restaurant-furnish"; kind: RestaurantItemKind; tx: number; ty: number }
    | { action: "restaurant-place"; id: string; to: { tx: number; ty: number } | null }
    | { action: "restaurant-attend" }
    | { action: "restaurant-cook"; ticket: string }
    | { action: "restaurant-dish-up"; ticket: string; presses: number[] }
    | { action: "restaurant-pick-up"; ticket: string }
    | { action: "restaurant-serve"; ticket: string; seat: string }
    | { action: "restaurant-drop" }
    | { action: "restaurant-collect" }
  ))
  // The Deep Woods hunting actions are server-authoritative: the client only
  // names the intent and reports the shot timing.
  | { action: "buy-hunting-tag" }
  | { action: "start-hunt"; assist: boolean }
  | { action: "take-shot"; attemptId: string; stalk: number; arrows: Arrow[] }
  | { action: "abandon-hunt" }
  // A completed stalk at the Oak's treeline: which quarry it was, and so how
  // much meat and how many pelts it gives, is the server's own dice roll --
  // same posture as `catch-fish`.
  | { action: "bag-quarry" }
  // One swing at a tree (lib/stackacres/wood.ts): fills the shelf with Wood,
  // same posture as `catch-fish`/`bag-quarry`.
  | { action: "chop-tree"; nodeId: string }
  // Clearing land: one swing at what is standing on it. Land is never
  // bought; the sector opens when the last one comes down.
  | { action: "work-land"; obstacleId: string }
  // One swing at one of the Mine's boulders (lib/stackacres/stone-nodes.ts):
  // fills the shelf with Stone, same posture as `chop-tree`.
  | { action: "mine-stone"; nodeId: string }
  // One pick at one of the Homestead's forage bushes (lib/stackacres/forage.ts):
  // eats the berries for a little energy and moves no Gold. Nothing is rolled, so there is nothing here for a
  // client to name.
  | { action: "gather-forage"; nodeId: string }
  | { action: "clear"; unitId: string }
  | { action: "buy-feed"; itemId: string; quantity: number }
  // Sells any inventory item -- raw harvest or crafted good -- for Gold, at
  // that item's own sell price, any time. The baseline income path now that
  // harvest always credits inventory instead of Gold. Sold to one of the
  // town's buyers (./town-buyers.ts), who only takes their own goods.
  | { action: "sell"; buyer: TownBuyerId; item: MachineItemId; quantity: number }
  // Hank's sale barn: every ready hog and steer goes, paid by weight.
  | { action: "ship-livestock" }
  | { action: "upgrade-tool" }
  | { action: "upgrade-axe"; pay: AxePayment }
  | { action: "buy-cutter"; cutter: StackAcresBuyableCutter }
  // A better hoe (./hoes.ts). Spends Gold.
  | { action: "buy-equipment"; kind: StackAcresBuyableEquipment }
  // Earl, the hired hand (./hired-hand.ts). `hire-hand` pays his first day;
  // `hand-chores` pays any wage owed and lets him take a pass at the beds.
  | { action: "hire-hand" }
  | { action: "dismiss-hand" }
  | { action: "hand-chores" }
  // The processing track, all from the Workshop sheet (WorkshopModal.tsx).
  // `place-machine` spends Gold; the rest move inventory only.
  | { action: "place-machine"; kind: MachineKind }
  // One or more batches. Instant for a Dairy, Loom, Stew Pot or Counter; a Mill or
  // Oven enqueues and `work` collects it.
  | { action: "process"; recipe: RecipeId; batches?: number }
  // The Vat and the Cellar take no new batches; one sealed before that still collects.
  | { action: "collect-vat" }
  | { action: "collect-cellar" }
  // The idle-worker pass: settles every ripe wheat plot and every mill that
  // has become startable or finished. Moves no Gold. The Workshop sheet
  // fires it when something is due and on its own "work the farm" key.
  | { action: "work" }
  // Asks the town to post an order. Moves nothing either. `fulfill-contract`
  // below is the one that pays, and it reserves against the same flat daily
  // ceiling a harvest does. See lib/server/stackacres-service.ts's header.
  | { action: "request-contract" }
  | { action: "pass-contract" }
  | { action: "fulfill-contract" }
  // Takes one finished Daily Farm Board line's reward (../stackacres/
  // farm-board.ts). The code names its own period, so nothing else is sent.
  | { action: "claim-farm-board"; code: string }
  // The supply bus (./supply-bus.ts). Loading takes goods from the barn and pays nothing; settling is what
  // sends a bus that has left on its way and pays it.
  | { action: "load-supply-bus"; item: MachineItemId; quantity: number }
  | { action: "settle-supply-bus" }
  | { action: "tap-secret-zone"; zoneId: HiddenZoneId }
  | { action: "donate-secret-item"; itemId: SecretItemId }
  | { action: "consume-secret-item"; itemId: SecretItemId }
  | { action: "trade-secret-item"; itemId: SecretItemId }
  // Placeable soil beds (./soil.ts). `tx`/`ty` are SOIL_TILE lattice
  // coordinates, not world units -- see soilTileAt. Breaking ground is free:
  // neither action spends or refunds anything.
  // `tiles` is a hoe's straight row; `tx`/`ty` stay the first bed of it.
  | { action: "place-soil-tile"; tx: number; ty: number; tiles?: { tx: number; ty: number }[] }
  | { action: "remove-soil-tile"; tx: number; ty: number }
  | { action: "place-fence"; tx: number; ty: number }
  | { action: "remove-fence"; tx: number; ty: number }
  // Sprinklers (./sprinklers.ts), by soil square. Wood and Stone only, both ways; no Gold.
  | { action: "place-sprinkler"; tx: number; ty: number; kind: SprinklerKind }
  | { action: "remove-sprinkler"; tx: number; ty: number }
  // Cobblestone path pieces (./cobblestone.ts), by map square. Stone only, both ways; no Gold.
  | { action: "place-path"; tx: number; ty: number }
  | { action: "remove-path"; tx: number; ty: number }
  // Sheep and cattle stand where the player sets them (./herd.ts), by Homestead
  // map square. Neither spends or refunds anything.
  // The end of a round-up: the square each animal was driven to, all in one request.
  | { action: "settle-herd"; moves: HerdMove[]; area?: "homestead" | "empire" }
  | { action: "place-animal"; unitId: string; tx: number; ty: number; area?: "homestead" | "empire" }
  | { action: "pick-up-animal"; unitId: string }
  // The guard dog (./guard-dog.ts), by Homestead map square. Buying spends
  // Gold; moving one you own is free.
  | { action: "buy-cat" }
  | { action: "buy-dog"; tx: number; ty: number }
  | { action: "move-dog"; id: string; tx: number; ty: number }
  // Far Field buildings (./empire-buildings.ts), by the top-left square of
  // their plan. Buying spends Gold, Wood and Metal; placing one you own and
  // picking it up are free.
  | { action: "buy-building"; area?: BuildingArea; kind: EmpireBuildingKind; tx: number; ty: number }
  | { action: "place-building"; id: string; tx: number; ty: number }
  | { action: "pick-up-building"; id: string }
  // One acre of the wild land (./acres.ts): Gold, Wood and Stone, priced by the server.
  | { action: "buy-acre"; acreId: string }
  | { action: "settle-rent" }
  | { action: "buy-home"; home: import("./housing").CityHome }
  // The next Town Revival stage of one institution (./revival.ts): Gold and materials, priced by the server.
  | { action: "repair-institution"; institution: InstitutionId }
  // One session at one of the Community Gym's stations (./fitness.ts): energy in, Fitness XP out.
  | { action: "work-out"; station: GymStationId }
  // The city grocery (./grocery.ts): taking it over, its staff, its till, and arranging its floor.
  | { action: "grocery-take-over" }
  // Buying the Market from its owner, outright or on a loan with something down (./market-deal.ts).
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
  // Hold-tap lift, tap-to-drop: slides the contiguous group of beds touching
  // `(tx, ty)` so that tile lands on `(toTx, toTy)`, whatever crop stands on
  // it carried along. Free -- moves no Gold either way. The group itself is
  // never named by the client; the server (and the optimistic guess) derive
  // it fresh from `(tx, ty)` via `soilTileGroup`, see stackacres-service.ts.
  | { action: "move-soil-tile-group"; tx: number; ty: number; toTx: number; toTy: number }
  // Ray's seed shelf (./catalogue.ts's SeedStock). Buys seeds of one crop for
  // Gold, ahead of planting -- `stock` above spends one off the shelf
  // instead of charging Gold directly once the crop it names is a crop
  // rather than livestock. See stockStackAcres's own header.
  | { action: "buy-seed"; crop: StackAcresCrop; quantity: number }
  // The farmhouse bed: the farm clock jumps to 6 AM (./clock.ts). Only ever
  // sent from the bed's own "Sleep" button, and by night.
  | { action: "sleep" }
  // A new farm's clock starts at 6 AM. Sent once by the client on a fresh farm's first load.
  | { action: "begin-day" }
  // Today's rain, for a farm that was awake at 6 AM. Sent by the client when a crop outdoors is dry in the rain.
  | { action: "settle-rain" }
  // NPC friendship: a gift, from the friendship dialogue's own item picker.
  // See lib/stackacres/friendship.ts's own header.
  | { action: "give-gift"; npc: NpcId; item: MachineItemId }
  // The travelers' story (./story/). Both move no Gold: `story-meet` accepts
  // a traveler's first quest, `story-turn-in` hands the active one in --
  // debiting only the items it asked for, and paying a story keepsake,
  // never a purse. Only ever sent from a bubble's own committing button.
  | { action: "story-meet"; traveler: TravelerId }
  | { action: "story-turn-in"; traveler: TravelerId }
  // A quest's own "go to this spot" objective. Moves no Gold and no items --
  // see lib/stackacres/story/places.ts's own header.
  | { action: "reach-quest-place"; placeId: QuestPlaceId }
  // The Mechanical Forage Drone. `deploy-drone` spends the flat hangar fee,
  // once per drone; `collect-drone-forage` pays whatever the server rolled
  // for that one claim -- there is no fake patch for it in
  // ./optimistic-actions.ts (a dice roll this app won't fake, same posture
  // a harvest's own secret-find roll takes), only the scene's own
  // local-optimistic vacuum animation. See lib/stackacres/drone.ts.
  | { action: "deploy-drone" }
  | { action: "collect-drone-forage"; droneId: string };

/**
 * A harvest is keyed by the crops it names. Keyed on the bare action, a
 * second crop tapped while the first harvest was still in the air was dropped
 * as a duplicate after its pull had already played, so it stayed in the
 * ground. A bare "collect" is still the Harvest-all press.
 */
const COLLECT_INTENT_PREFIX = "collect:";

/** Every unit some in-flight harvest already names, read off the in-flight
 *  intents, so a tap on one of them is not sent a second time. */
export function unitsBeingCollected(intents: Iterable<string>): Set<string> {
  const ids = new Set<string>();
  for (const intent of intents) {
    if (!intent.startsWith(COLLECT_INTENT_PREFIX)) continue;
    for (const id of intent.slice(COLLECT_INTENT_PREFIX.length).split(",")) ids.add(id);
  }
  return ids;
}

/**
 * What the player asked for, as one string. Two presses that mean the same
 * thing share it; collecting two different hens does not.
 *
 * This is the identity both duplicate guards are keyed on -- the in-flight set
 * that drops a second press, and the idempotency key held across a request
 * whose answer never arrived.
 */
export function intentOf(body: Action): string {
  if ("venue" in body && body.venue === "bakery") return `bakery:${intentOf({ ...body, venue: "restaurant" })}`;
  // A second thought about a name, or about who to pair with, is a new ask and never a retry of the last one.
  if (body.action === "name-animal") return `${body.action}:${body.unitId}:${body.name}`;
  if (body.action === "pair-animals") return `${body.action}:${body.unitId}:${body.withId}`;
  if ("unitId" in body) return `${body.action}:${body.unitId}`;
  if (body.action === "collect" && body.unitIds && body.unitIds.length > 0) {
    return `${COLLECT_INTENT_PREFIX}${[...body.unitIds].sort().join(",")}`;
  }
  // Keyed by where it goes. A greenhouse sow and an outdoor sow of the same
  // crop are different intents, and so are two beds of the same crop: keyed
  // on the crop alone, walking a row with seed in hand dropped every sowing
  // sent while the one before it was still in the air.
  if (body.action === "stock") {
    if (body.inGreenhouse) return `stock:${body.stock}:greenhouse`;
    if (body.tiles && body.tiles.length > 0) {
      return `stock:${body.stock}:${body.tiles.map((tile) => `${tile.tx},${tile.ty}`).join(";")}`;
    }
    if (body.tx !== undefined && body.ty !== undefined) return `stock:${body.stock}:${body.tx},${body.ty}`;
    return `stock:${body.stock}`;
  }
  if ("stock" in body) return `${body.action}:${body.stock}`;
  // A seed purchase for one crop must never dedupe against or block a
  // purchase of a different crop -- checked before the generic fallback,
  // which would otherwise collapse every crop's buy onto one shared
  // "buy-seed" intent.
  if ("crop" in body) return `${body.action}:${body.crop}`;
  if (body.action === "buy-home") return `buy-home:${body.home}`;
  if (body.action === "repair-institution") return `${body.action}:${body.institution}`;
  // A session at one station must never dedupe against a session at another.
  if (body.action === "work-out") return `${body.action}:${body.station}`;
  // One building at a time is moved or picked up; two different ones are two intents.
  if (body.action === "place-building" || body.action === "pick-up-building") return `building:${body.id}`;
  // One dog at a time is moved; two different dogs are two intents.
  if (body.action === "move-dog") return `dog:${body.id}`;
  // Likewise one piece of the grocery's floor, and one person at a time hired or let go. Keyed on kind as
  // well as the square, checked before the generic `tx` branch below: two different kinds can share a
  // square (a rug under a fixture), and buying one must never be taken for a retry of the other.
  // A hoe's row is its own intent, apart from a single bed at its first square.
  if (body.action === "place-soil-tile" && body.tiles && body.tiles.length > 0) {
    return `place-soil-tile:${body.tiles.map((tile) => `${tile.tx},${tile.ty}`).join(";")}`;
  }
  if (body.action === "restaurant-furnish") return `${body.action}:${body.kind}:${body.tx},${body.ty}`;
  if (body.action === "restaurant-place") return `restaurant-item:${body.id}`;
  if (body.action === "restaurant-hire" || body.action === "restaurant-assign" || body.action === "restaurant-fire") return `restaurant-staff:${body.name}`;
  if (body.action === "restaurant-menu") return `${body.action}:${body.shift}`;
  if (body.action === "restaurant-stock") return `${body.action}:${body.item}:${body.from}`;
  if (body.action === "grocery-buy") return `${body.action}:${body.kind}:${body.tx},${body.ty}`;
  if (body.action === "grocery-place" || body.action === "grocery-store") return `grocery-item:${body.id}`;
  if (body.action === "grocery-hire" || body.action === "grocery-fire") return `grocery-staff:${body.name}`;
  if ("sector" in body) return `${body.action}:${body.sector}`;
  // Checked before the generic "item" branch below: a gift carries `item`
  // but no `quantity` (it is always exactly one unit), and gifting one NPC
  // must never be conflated with gifting another over the same item.
  if ("npc" in body) return `${body.action}:${body.npc}:${body.item}`;
  if (body.action === "eat" || body.action === "buy-lounge-refreshment") return `${body.action}:${body.item}`;
  if ("item" in body) return `${body.action}:${body.item}:${body.quantity}`;
  if ("itemId" in body) return `${body.action}:${body.itemId}`;
  // A forage claim on one drone must never dedupe against or block a claim
  // on a different drone -- checked before the generic fallback below,
  // which would otherwise collapse every drone's claim onto one shared
  // "collect-drone-forage" intent.
  if ("droneId" in body) return `${body.action}:${body.droneId}`;
  // Feeding one pen must never block feeding another.
  if ("zone" in body) return `${body.action}:${body.zone}`;
  if ("tx" in body) return `${body.action}:${body.tx},${body.ty}`;
  // Making cheese must never dedupe against or block weaving cloth, and
  // building a Mill must never block building a Dairy. `place-pipe` carries
  // `kind` too but is caught by the `tx` branch above, so this only ever
  // sees `place-machine`.
  if ("recipe" in body) return `${body.action}:${body.recipe}`;
  if ("kind" in body) return `${body.action}:${body.kind}`;
  // Chopping one tree must never dedupe against or block chopping another.
  if ("nodeId" in body) return `${body.action}:${body.nodeId}`;
  // Same for one tree standing on land being cleared and the boulder beside
  // it: clearing a field is a long run of presses across many obstacles, and
  // collapsing them onto one intent would drop every second swing.
  if ("obstacleId" in body) return `${body.action}:${body.obstacleId}`;
  return body.action;
}

/**
 * The instant toast a spend should show, or null for an action that either
 * moves no Gold/shelf stock or already gets its own call-site toast.
 *
 * Kayo (2026-09-11): shop purchases "don't feel responsive" -- `buySound()`
 * plays on every one of these already (see lib/audio/stackacres-sfx.ts, wired
 * at every call site), but a muted phone or a quiet room has nothing else to
 * go on until the round trip lands, so a purchase can read as having done
 * nothing. This is the visual half `act()` (stackacres-farm.tsx) fires
 * alongside the optimistic patch, through the same `sa-toast` `lastCollect`
 * mechanism every other instant confirmation on this screen already uses.
 *
 * Deliberately excludes `place-soil-tile`/`remove-soil-tile`/
 * `move-soil-tile-group`/`place-pipe`/`remove-pipe`: those five already set
 * their own `lastCollect` toast at the call site, a beat before `act()` runs,
 * and firing a second, generic one here would silently overwrite it in the
 * same render (both are plain `setState` calls in one synchronous stack).
 * Also excludes anything that moves no Gold or shelf stock (`collect`,
 * `feed`, `water`, `retire`, the Workshop/Town Contract actions, ...) --
 * those already read as answered through their own sound or sprite change.
 */
export function purchaseCueText(body: Action): string | null {
  switch (body.action) {
    case "stock":
      // A 35 Gold cycle, not the animal: "Bought a Hen Coop!" read as the 1,750 Gold outright buy.
      // A crop going in is answered by the seed on the bed and its sound.
      if (isMarketLivestock(body.stock)) return `Bought a ${STACKACRES_MARKET_ANIMALS[body.stock].feederLabel.toLowerCase()}!`;
      return isLivestock(body.stock) ? `Started a ${STACKACRES_CATALOGUE[body.stock].label} cycle!` : null;
    case "buy-stock":
      return `Bought a ${STACKACRES_CATALOGUE[body.stock].label}!`;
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
    case "deploy-drone":
      return "Drone deployed!";
    case "buy-building":
      return `${EMPIRE_BUILDINGS[body.kind].label} built!`;
    case "buy-cat":
      return "Your cat is home.";
    case "buy-dog":
      return "Your dog's on watch!";
    default:
      return null;
  }
}

/**
 * A fresh idempotency key.
 *
 * `crypto.randomUUID` is only defined in a secure context, which the deployed
 * site always is and a phone pointed at a dev box over the LAN is not -- and a
 * throw here would silently swallow the action rather than perform it. The
 * fallback does not have to be a UUID, only unlikely to collide with this same
 * player's other keys inside the server's own ten-minute window.
 */
export function newIntentKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
