import { NextRequest, NextResponse } from "next/server";
import { MAX_ARROWS } from "@/lib/stackacres/hunt-shot";
import { SETTLE_MAX } from "@/lib/stackacres/herd-settle";
import { CITY_HOMES } from "@/lib/stackacres/housing";
import { INSTITUTION_IDS } from "@/lib/stackacres/institutions";
import { z } from "zod";
import {
  STACKACRES_CROPS,
  STACKACRES_FEED_IDS,
  STACKACRES_FEED_SHIPMENTS_PER_PURCHASE,
  STACKACRES_SEED_BAGS_PER_PURCHASE,
  STACKACRES_STOCK,
} from "@/lib/stackacres/catalogue";
import { PEN_ZONE_IDS, type ZoneId } from "@/lib/stackacres/zones";
import { MACHINE_KINDS } from "@/lib/stackacres/machines";
import { MAX_INSTANT_BATCHES, MAX_RUN_BATCHES, RECIPE_IDS } from "@/lib/stackacres/recipes";
import { FOOD_ITEMS } from "@/lib/stackacres/energy";
import { LOUNGE_SNACK_ITEMS } from "@/lib/stackacres/lounge";
import { MAX_PRESSES } from "@/lib/stackacres/restaurant-cooking";
import { RESTAURANT_ITEM_KINDS } from "@/lib/stackacres/restaurant-layout";
import { DISH_IDS, MENU_RULES, SHIFT_IDS } from "@/lib/stackacres/restaurant-menu";
import { STAFF_ROLES } from "@/lib/stackacres/restaurant-shift";
import { HIDDEN_ZONE_IDS, SECRET_ITEM_IDS } from "@/lib/stackacres/secrets";
import { GYM_STATION_IDS } from "@/lib/stackacres/fitness";
import { WOOD_NODE_IDS } from "@/lib/stackacres/tree-nodes";
import { STONE_NODE_IDS } from "@/lib/stackacres/stone-nodes";
import { FORAGE_NODE_IDS } from "@/lib/stackacres/forage";
import { ALL_MACHINE_ITEM_IDS } from "@/lib/stackacres/machine-items";
import { TOWN_BUYER_IDS } from "@/lib/stackacres/town-buyers";
import { STACKACRES_BUYABLE_CUTTERS } from "@/lib/stackacres/cutters";
import { SPRINKLER_KINDS } from "@/lib/stackacres/sprinklers";
import { STACKACRES_BUYABLE_EQUIPMENT, HOE_ROW_MAX, HOE_ROW_MIN } from "@/lib/stackacres/hoes";
import { FRIENDSHIP_NPCS, GIFTABLE_ITEMS } from "@/lib/stackacres/friendship";
import { STORY_ITEM_IDS } from "@/lib/stackacres/story/items";
import { QUEST_PLACE_IDS } from "@/lib/stackacres/story/places";
import { TRAVELER_IDS } from "@/lib/stackacres/story/travelers";
import {
  buildStackAcresGreenhouse,
  buyStackAcresFeed,
  buyStackAcresStock,
  workStackAcresLand,
  clearStackAcresUnit,
  consumeStackAcresSecretItem,
  donateStackAcresSecretItem,
  expandStackAcresCapacity,
  feedStackAcres,
  feedStackAcresPen,
  careForStackAcresAnimal,
  nameStackAcresAnimalFor,
  pairStackAcresAnimalsFor,
  welcomeStackAcresYoungFor,
  settleStackAcresHerd,
  eatStackAcresFoodAction,
  buyStackAcresLounge,
  buyStackAcresLoungeRefreshment,
  collectStackAcresLoungeTill,
  assignStackAcresRestaurantWorker,
  attendStackAcresRestaurant,
  buyStackAcresRestaurant,
  buyStackAcresRestaurantItem,
  collectStackAcresRestaurantTill,
  dropStackAcresCooking,
  finishStackAcresCooking,
  fireStackAcresRestaurantWorker,
  hireStackAcresRestaurantWorker,
  placeStackAcresRestaurantItem,
  setStackAcresRestaurantMenu,
  startStackAcresCooking,
  workStackAcresKitchen,
  pickUpStackAcresRestaurantPlate,
  serveStackAcresRestaurantPlate,
  stockStackAcresRestaurant,
  stockStackAcresLounge,
  settleStackAcresRain,
  sleepStackAcres,
  beginStackAcresDay,
  retireStackAcresStock,
  harvestStackAcres,
  replantStackAcres,
  runStackAcresAction,
  stockStackAcres,
  stockStackAcresGroup,
  tapStackAcresSecretZone,
  toStackAcresErrorResponse,
  tradeStackAcresSecretItemToRay,
  upgradeStackAcresTool,
  upgradeStackAcresAxe,
  buyStackAcresCutter,
  buyStackAcresEquipment,
  dismissStackAcresHand,
  hireStackAcresHand,
  runStackAcresHiredHand,
  waterStackAcres,
  waterStackAcresGroup,
  claimStackAcresStarterSeeds,
  payStackAcresUpkeep,
  drawStackAcresWater,
  buyStackAcresHuntingTag,
  startStackAcresHunt,
  takeStackAcresShot,
  abandonStackAcresHunt,
  chopStackAcresWoodTree,
  gatherStackAcresForage,
  mineStackAcresStoneNode,
  catchStackAcresFish,
  placeStackAcresMachine,
  workStackAcres,
  requestStackAcresContract,
  passStackAcresContract,
  fulfillStackAcresTownContract,
  claimStackAcresFarmBoard,
  loadStackAcresSupplyBus,
  settleStackAcresRent,
  settleStackAcresSupplyBuses,
  storeStackAcresFarmBoardBeforeAction,
  storeStackAcresSupplyBusBeforeAction,
  sellStackAcresItem,
  shipStackAcresLivestock,
  processStackAcresRecipeAction,
  collectStackAcresCellar,
  placeStackAcresSoilTile,
  placeStackAcresSoilRow,
  placeStackAcresAnimal,
  pickUpStackAcresAnimal,
  buyStackAcresGuardDog,
  buyStackAcresCat,
  moveStackAcresGuardDog,
  placeStackAcresFencePiece,
  removeStackAcresFencePiece,
  placeStackAcresPathPiece,
  removeStackAcresPathPiece,
  placeStackAcresSprinklerPiece,
  removeStackAcresSprinklerPiece,
  buyEmpireBuilding,
  buyStackAcresAcre,
  buyStackAcresHome,
  repairStackAcresInstitution,
  workOutAtGym,
  placeOwnedEmpireBuilding,
  pickUpOwnedEmpireBuilding,
  takeOverStackAcresGrocery,
  buyStackAcresMarket,
  payStackAcresMarketLoan,
  hireStackAcresGroceryWorker,
  fireStackAcresGroceryWorker,
  collectStackAcresGroceryTill,
  orderStackAcresGrocery,
  depositStackAcresGroceryStock,
  buyStackAcresGroceryItem,
  placeStackAcresGroceryItem,
  storeStackAcresGroceryItem,
  removeStackAcresSoilTile,
  moveStackAcresSoilTileGroup,
  buyStackAcresSeed,
  giveStackAcresGift,
  collectStackAcresVat,
  meetStackAcresTraveler,
  reachStackAcresQuestPlace,
  turnInStackAcresTravelerQuest,
} from "@/lib/server/stackacres-service";
import { stackAcresActionGate } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { stackacresLocked } from "@/lib/server/stackacres-access";
import { readSessionToken, withRequestSessionCookie } from "@/lib/server/session";
import { resolveChronoNow } from "@/lib/server/chrono-delorean";
import { farmTarget, withStackAcresSaveSlot } from "@/lib/server/stackacres-save-slot-context";

export const runtime = "nodejs";

/**
 * Acts on the caller's own farm. `stock`, `buy-stock`, `expand-capacity`,
 * `buy-feed` and `clear` all DEBIT the caller -- see the ordering
 * rules in lib/server/stackacres-service.ts -- and `collect` yields a settled
 * unit's produce exactly once, guarded by version.
 *
 * THERE IS NO PLOT ANY MORE. Every unit-scoped action takes a `unitId`
 * instead of a `plotIndex`; buying land is gone, replaced by
 * `expand-capacity`, which buys room for one stock kind rather than a tile.
 *
 * `collect` (harvest) MOVES NO GOLD AT ALL any more -- it always credits
 * inventory, for every item, not just wheat/milk/wool. FIFTEEN ACTIONS SPEND
 * GOLD and exactly THREE PAY IT OUT, and that asymmetry is what keeps this
 * safe. `expand-capacity`, `clear-sector`, `stock`,
 * `buy-stock`, `buy-feed`, `clear`, `upgrade-tool`, `buy-cutter`,
 * `place-machine` and `place-soil-tile` all spend; `sell`, `fulfill-contract`
 * and `collect-vat` pay, all three under the SAME flat per-player daily
 * ceiling -- see `sellStackAcresItem`, `fulfillStackAcresTownContract` and
 * `collectStackAcresVat` in lib/server/stackacres-service.ts. There is no
 * second currency any more, so "which direction does this action move Gold,
 * and if it pays, does it reserve against the ceiling first" is the question
 * a new action has to answer, and a new payer that does not reserve first is
 * the change to stop over.
 *
 * `build-greenhouse` also SPENDS Gold (once per farm, refunded if it does not build).
 *
 * `collect`, `work`, `process`, `request-contract` and
 * `remove-soil-tile` move no Gold at all -- inventory only.
 * `remove-soil-tile` is not a
 * refund: a placed soil bed is a spent sink, like a placed Mill. So do the four hidden-secrets actions
 * (`tap-secret-zone`, `donate-secret-item`, `consume-secret-item`,
 * `trade-secret-item`): a discovered Lucky Poker Dice only ever reshapes a
 * probability (`consume-secret-item`, folded into `collect`'s own crit roll)
 * or a target `raiseStackAcresUpkeep` already accepts or refuses
 * (`trade-secret-item`) -- see lib/server/stackacres-service.ts's "Hidden
 * secrets" section.
 *
 * THE EQUIPMENT LADDER'S CRITICAL HARVEST PAYS BONUS INVENTORY NOW, NOT GOLD
 * -- it is not a payer at all any more, and is folded into `collect` itself
 * (see `critBonusQuantity`, lib/stackacres/equipment.ts).
 *
 * LAND IS NEVER SOLD. A sector opens when the last thing standing on it has
 * been cut down (`work-land`, which spends energy and pays the barn). Keeping cleared
 * land then costs a daily fee, netted off whichever action next pays the
 * player any Gold (lib/server/stackacres-payout-store.ts).
 *
 * No `version` field in any action: each handler reads the live row itself
 * and the guarded write settles at most once, so a stale client gets a 409
 * carrying the true round rather than a torn write.
 *
 * This is the route that moves money, so it is the one the gate really
 * matters on: only a profile an admin has granted access gets past, everyone
 * else gets a 401.
 */
/** Every unit id is a database uuid. Checked here rather than left to the
 *  units table's own cast, which answered a bad id with Postgres' "invalid
 *  input syntax for type uuid" -- a message that reached the player as
 *  "Could not load that unit" and told them nothing. A clean 400 also keeps
 *  the shape of the storage out of the response. */
const unitIdSchema = z.string().uuid();
const stockSchema = z.enum(STACKACRES_STOCK as unknown as [string, ...string[]]);
const soilTileCoordSchema = z.object({
  tx: z.number().int().min(-512).max(512),
  ty: z.number().int().min(-512).max(512),
});

/**
 * The client's own name for one intent, and the only thing that can tell a
 * duplicated request from a second deliberate one. Optional: a client that
 * sends none is served exactly as before (see `runStackAcresAction`), so a
 * phone holding an older bundle keeps working across a deploy.
 *
 * Opaque, bounded, and never trusted as identity -- every lookup behind it is
 * scoped to the caller's own profile as well.
 */
const intentKeySchema = z.string().min(8).max(100).optional();

const venue = z.enum(["restaurant", "bakery"]).optional();
const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("expand-capacity"), stock: stockSchema }),
  // Clearing land. `work-land` is one swing and costs energy. It names no
  // sector: the obstacle id says which land it stands on, so a request cannot
  // claim a field it has not worked.
  z.object({ action: z.literal("work-land"), obstacleId: z.string().min(3).max(40) }),
  // No field: the ladder is walked one rung at a time from whatever the
  // SERVER says is held, so a request cannot name a rung and skip one.
  z.object({ action: z.literal("upgrade-tool") }),
  z.object({ action: z.literal("upgrade-axe"), pay: z.enum(["materials", "gold"]) }),
  z.object({ action: z.literal("buy-cutter"), cutter: z.enum(STACKACRES_BUYABLE_CUTTERS) }),
  // A machine from Ray. SPENDS Gold and Metal, priced on the server.
  z.object({ action: z.literal("buy-equipment"), kind: z.enum(STACKACRES_BUYABLE_EQUIPMENT) }),
  z.object({ action: z.literal("hire-hand") }),
  z.object({ action: z.literal("dismiss-hand") }),
  z.object({ action: z.literal("hand-chores") }),
  // Builds the Greenhouse once, on the yard square chosen. Gold and processing-track goods both leave;
  // see buildStackAcresGreenhouse's own header.
  z.object({ action: z.literal("build-greenhouse"), tx: z.number().int().min(0).max(255), ty: z.number().int().min(0).max(255) }),
  // `inGreenhouse` is optional and defaults to the ordinary open-air path;
  // sending it true only ever narrows what is accepted (crops only, the
  // Greenhouse must already stand, a free slot must exist) -- it can never
  // let a request skip a check the plain `stock` action already enforces.
  // `tx`/`ty` are optional too, and just as harmless to trust: they name the
  // bed the player tapped to open the seed menu, and `assignSoilSlot` only
  // ever honours one that resolves to a real, unoccupied bed the player
  // owns -- anything else (no soil there, someone else's slot, out of range)
  // falls straight through to the ordinary lowest-free-slot pick.
  // `tiles` is set only for a group-plant drop (a seed dragged onto a >=2x2
  // block of bare, same-tier beds -- lib/stackacres/soil.ts's
  // `plantableTileGroup`); bounded the same way `water`'s own `unitIds` set
  // is, so a fabricated list cannot make the server do unbounded work.
  // Livestock and the Greenhouse have no bed lattice to group over, and
  // `stockStackAcresGroup` refuses both outright.
  z.object({
    action: z.literal("stock"),
    stock: stockSchema,
    inGreenhouse: z.boolean().optional(),
    tx: z.number().int().min(-512).max(512).optional(),
    ty: z.number().int().min(-512).max(512).optional(),
    tiles: z.array(soilTileCoordSchema).min(2).max(64).optional(),
  }),
  z.object({ action: z.literal("buy-stock"), stock: stockSchema }),
  z.object({ action: z.literal("retire"), unitId: unitIdSchema }),
  // No `unitIds` at all means "bring in everything that is ready", which is
  // what the Harvest button sends; a single id is what tapping one unit sends.
  // Bounded well above a maxed estate so a fabricated list cannot make the
  // server do unbounded work.
  z.object({
    action: z.literal("collect"),
    unitIds: z.array(unitIdSchema).min(1).max(64).optional(),
  }),
  z.object({ action: z.literal("replant"), unitId: unitIdSchema }),
  z.object({ action: z.literal("feed"), unitId: unitIdSchema }),
  // The daily tend. Takes a unit and nothing else: it spends no Gold, no
  // feed and no energy, so there is no quantity to bound here.
  z.object({ action: z.literal("care"), unitId: unitIdSchema }),
  // Longer than any name can be: the service cleans it first and counts what is left.
  z.object({ action: z.literal("name-animal"), unitId: unitIdSchema, name: z.string().max(80) }),
  z.object({ action: z.literal("pair-animals"), unitId: unitIdSchema, withId: unitIdSchema }),
  z.object({ action: z.literal("welcome-young"), unitId: unitIdSchema }),
  // A pen, not a unit: the server picks which animals in it are hungry.
  z.object({
    action: z.literal("feed-pen"),
    zone: z.enum(PEN_ZONE_IDS as unknown as [ZoneId, ...ZoneId[]]),
  }),
  // unitIds is set only for a group-water drop (the water can dragged onto a
  // >=2x2 block of thirsty crops); bounded the same way `collect`'s set is,
  // so a fabricated list cannot make the server do unbounded work.
  z.object({
    action: z.literal("water"),
    unitId: unitIdSchema,
    unitIds: z.array(unitIdSchema).min(2).max(64).optional(),
  }),
  // Fills the watering can. Moves no Gold.
  z.object({ action: z.literal("draw-water") }),
  // Ray's starter pouch of wheat seed. Once per farm, moves no Gold.
  z.object({ action: z.literal("claim-starter-seeds") }),
  z.object({ action: z.literal("pay-upkeep") }),
  // The dock's cast, completed. Fills the shelf, same as a harvest -- moves
  // no Gold. Which fish is the server's own dice roll.
  // `bait` spends one Radish for better odds.
  z.object({ action: z.literal("catch-fish"), bait: z.boolean(), cast: z.number().min(0).max(1) }),
  // The Deep Woods. A tag spends Gold; a harvest moves none. The server rolls
  // the animal and replays the arrows, so none of this names a prize.
  z.object({ action: z.literal("buy-hunting-tag") }),
  z.object({ action: z.literal("start-hunt"), assist: z.boolean() }),
  z.object({
    action: z.literal("take-shot"),
    attemptId: z.string().uuid(),
    stalk: z.number().int().min(0).max(100),
    arrows: z
      .array(
        z.object({
          pressMs: z.number().int().min(0).max(60_000),
          releaseMs: z.number().int().min(0).max(60_000),
          x: z.number().min(-1_000).max(1_000),
          y: z.number().min(-1_000).max(1_000),
        }),
      )
      .min(1)
      .max(MAX_ARROWS),
  }),
  z.object({ action: z.literal("abandon-hunt") }),
  // One swing at a tree (lib/stackacres/wood.ts). Fills the shelf with Wood,
  // same as a catch or a bagged stalk -- moves no Gold.
  z.object({
    action: z.literal("chop-tree"),
    nodeId: z.enum(WOOD_NODE_IDS as unknown as [string, ...string[]]),
  }),
  // One swing at one of the Mine's Stone nodes. Fills the shelf with Stone,
  // same as a catch or a bagged stalk -- moves no Gold. Whether it lands is
  // the node's own server-owned hit count and regrow window
  // (lib/stackacres/stone-nodes.ts).
  z.object({
    action: z.literal("mine-stone"),
    nodeId: z.enum(STONE_NODE_IDS),
  }),
  // One pick at one of the Homestead's forage bushes. Fills the SEED shelf,
  // not the inventory, and moves no Gold. There is no crop
  // named here: which seed a bush carries is a pure function of its own
  // stored pick count (lib/stackacres/forage.ts), so the client never gets
  // to name the prize.
  z.object({
    action: z.literal("gather-forage"),
    nodeId: z.enum(FORAGE_NODE_IDS),
  }),
  z.object({ action: z.literal("clear"), unitId: unitIdSchema }),
  z.object({
    action: z.literal("buy-feed"),
    itemId: z.enum(STACKACRES_FEED_IDS as unknown as [string, ...string[]]),
    quantity: z.number().int().min(1).max(STACKACRES_FEED_SHIPMENTS_PER_PURCHASE),
  }),
  // Sells any inventory item -- raw harvest or crafted good -- for Gold, at
  // that item's own sell price, any time. See lib/server/
  // stackacres-service.ts's own header for the three actions here that move
  // Gold -- this, `fulfill-contract`, and `collect-vat`. `buyer` is the
  // townsperson being sold to; each item has one (lib/stackacres/town-buyers.ts).
  z.object({
    action: z.literal("sell"),
    buyer: z.enum(TOWN_BUYER_IDS),
    item: z.enum(ALL_MACHINE_ITEM_IDS as unknown as [string, ...string[]]),
    // Generous but not unbounded, the same posture every other body-supplied
    // quantity in this file takes -- an inventory count this high is not
    // reachable by ordinary play, and the real bound is what the player
    // actually holds, checked server-side under a row lock.
    quantity: z.number().int().min(1).max(9_999),
  }),
  // Sells every ready hog and steer at Hank's sale barn, by weight, in one
  // payout. Takes nothing: the server decides which animals are ready.
  z.object({ action: z.literal("ship-livestock") }),
  // Eats one food (FOOD_ITEMS) for energy. Moves no Gold.
  z.object({
    action: z.literal("eat"),
    item: z.enum(FOOD_ITEMS as unknown as [string, ...string[]]),
  }),
  // SPENDS Gold on a snack at the Lounge bar and adds the energy on the spot. Nothing goes in the pack.
  z.object({
    action: z.literal("buy-lounge-refreshment"),
    item: z.enum(LOUNGE_SNACK_ITEMS),
  }),
  // The Lantern Lounge business: buying it SPENDS Gold, stocking moves meals out of the pack, the till PAYS Gold.
  z.object({ action: z.literal("lounge-buy") }),
  z.object({ action: z.literal("lounge-stock"), item: z.string().max(32), quantity: z.number().int().min(1).max(100000) }),
  z.object({ action: z.literal("lounge-collect") }),
  // The restaurant: buying it, furniture, hiring and Market deliveries SPEND Gold, the till PAYS Gold, the rest moves none.
  z.object({ action: z.literal("restaurant-work"), venue }),
  z.object({ action: z.literal("restaurant-buy"), venue }),
  z.object({ action: z.literal("restaurant-hire"), venue, name: z.string().min(1).max(24), role: z.enum(STAFF_ROLES) }),
  z.object({ action: z.literal("restaurant-assign"), venue, name: z.string().min(1).max(24), role: z.enum(STAFF_ROLES) }),
  z.object({ action: z.literal("restaurant-fire"), venue, name: z.string().min(1).max(24) }),
  z.object({ action: z.literal("restaurant-menu"), venue, shift: z.enum(SHIFT_IDS), dishes: z.array(z.enum(DISH_IDS)).max(MENU_RULES.dishesPerMenu) }),
  z.object({
    action: z.literal("restaurant-stock"), venue,
    item: z.string().max(32),
    quantity: z.number().int().min(1).max(MENU_RULES.fridgeHolds),
    from: z.enum(["pack", "market"]),
  }),
  z.object({
    action: z.literal("restaurant-furnish"), venue,
    kind: z.enum(RESTAURANT_ITEM_KINDS),
    tx: z.number().int().min(0).max(63),
    ty: z.number().int().min(0).max(63),
  }),
  z.object({
    action: z.literal("restaurant-place"), venue,
    id: z.string().min(1).max(48),
    to: z.object({ tx: z.number().int().min(0).max(63), ty: z.number().int().min(0).max(63) }).nullable(),
  }),
  z.object({ action: z.literal("restaurant-attend"), venue }),
  z.object({ action: z.literal("restaurant-cook"), venue, ticket: z.string().min(1).max(24) }),
  // What was pressed, never a score: the server works that out.
  z.object({
    action: z.literal("restaurant-dish-up"), venue,
    ticket: z.string().min(1).max(24),
    presses: z.array(z.number().int().min(0).max(20_000)).max(MAX_PRESSES),
  }),
  z.object({ action: z.literal("restaurant-pick-up"), venue, ticket: z.string().min(1).max(24) }),
  z.object({ action: z.literal("restaurant-serve"), venue, ticket: z.string().min(1).max(24), seat: z.string().min(1).max(48) }),
  z.object({ action: z.literal("restaurant-drop"), venue }),
  z.object({ action: z.literal("restaurant-collect"), venue }),
  // Sleeps in the farmhouse bed: the farm clock jumps to 6 AM. The server
  // reads the hour itself and refuses by day. Moves nothing else.
  z.object({ action: z.literal("sleep") }),
  z.object({ action: z.literal("begin-day") }),
  z.object({ action: z.literal("settle-rain") }),
  // Processing: wheat, machines, Town Contracts. Move no Gold.
  z.object({
    action: z.literal("place-machine"),
    kind: z.enum(MACHINE_KINDS as unknown as [string, ...string[]]),
  }),
  // The idle-worker pass: settles every ripe wheat plot and every machine
  // that has become startable or finished since the last call. Spends no
  // Gold; the client calls this on a short interval the same way the PvP
  // duel and cribbage shells run their own Realtime backup poll.
  z.object({ action: z.literal("work") }),
  // One or more batches of a recipe. Instant for a Dairy, Loom, Stew Pot or Counter (one
  // transaction, no queue row); a Mill or Oven enqueues and `work` collects it. Moves no Gold.
  z.object({
    action: z.literal("process"),
    recipe: z.enum(RECIPE_IDS as unknown as [string, ...string[]]),
    // A run of this many batches in one tap. Absent means one. The service holds each recipe to its own cap.
    batches: z.number().int().min(1).max(Math.max(MAX_RUN_BATCHES, MAX_INSTANT_BATCHES)).optional(),
  }),
  z.object({ action: z.literal("request-contract") }),
  z.object({ action: z.literal("fulfill-contract") }),
  // The Daily Farm Board (lib/stackacres/farm-board.ts). PAYS Gold and Town
  // Influence, once per finished line per period. The code names its own
  // slot and therefore its own period, so there is nothing else to send;
  // a code this deploy's pool does not hold is refused, not guessed at.
  z.object({ action: z.literal("claim-farm-board"), code: z.string().min(1).max(64) }),
  z.object({ action: z.literal("load-supply-bus"), item: z.string().min(1).max(40), quantity: z.number().int().min(1).max(100_000) }),
  z.object({ action: z.literal("settle-rent") }),
  z.object({ action: z.literal("settle-supply-bus") }),
  // One a UTC day, and it moves nothing. See passStackAcresContract.
  z.object({ action: z.literal("pass-contract") }),
  // The Fermenting Vat and the Preserves Cellar take no new batches
  // (RETIRED_MACHINE_KINDS in lib/stackacres/machines.ts). A batch sealed
  // before that still collects, and collecting pays. See
  // lib/server/stackacres-service.ts's collectStackAcresVat.
  z.object({ action: z.literal("collect-vat") }),
  z.object({ action: z.literal("collect-cellar") }),
  // Hidden secrets: three small discovery spots, one collectible. See
  // lib/server/stackacres-service.ts's own "Hidden secrets" section --
  // `tap-secret-zone` moves no Gold at all, and neither do the other three;
  // `donate-secret-item`/`consume-secret-item`/`trade-secret-item` each spend
  // one held item on a different effect, never a Gold credit.
  z.object({
    action: z.literal("tap-secret-zone"),
    zoneId: z.enum(HIDDEN_ZONE_IDS as unknown as [string, ...string[]]),
  }),
  z.object({
    action: z.literal("donate-secret-item"),
    itemId: z.enum(SECRET_ITEM_IDS as unknown as [string, ...string[]]),
  }),
  z.object({
    action: z.literal("consume-secret-item"),
    itemId: z.enum(SECRET_ITEM_IDS as unknown as [string, ...string[]]),
  }),
  z.object({
    action: z.literal("trade-secret-item"),
    itemId: z.enum(SECRET_ITEM_IDS as unknown as [string, ...string[]]),
  }),
  // Placeable soil beds (lib/stackacres/soil.ts): the SOIL_TILE lattice
  // (floor(worldX / 64), floor(worldY / 64)), same bounding posture as
  // place-pipe above -- the coordinate range is generous but not unbounded,
  // and placeStackAcresSoilTile itself is what actually confines a tile to
  // the Crop Fields. Breaking ground is free: `place-soil-tile` and
  // `remove-soil-tile` move no Gold and no stock.
  // `tiles` is a hoe's row (lib/stackacres/hoes.ts): a straight line
  // of beds, only from a farm that owns a better hoe. `tx`/`ty` still name the
  // first bed so an older client and the intent key read the same.
  z.object({
    action: z.literal("place-soil-tile"),
    tx: z.number().int().min(-512).max(512),
    ty: z.number().int().min(-512).max(512),
    tiles: z.array(soilTileCoordSchema).min(HOE_ROW_MIN).max(HOE_ROW_MAX).optional(),
  }),
  z.object({
    action: z.literal("remove-soil-tile"),
    tx: z.number().int().min(-512).max(512),
    ty: z.number().int().min(-512).max(512),
  }),
  // Fence pieces, by Homestead map square. Wood only, both ways; no Gold.
  z.object({ action: z.literal("place-fence"), tx: z.number().int().min(0).max(255), ty: z.number().int().min(0).max(255) }),
  z.object({ action: z.literal("remove-fence"), tx: z.number().int().min(0).max(255), ty: z.number().int().min(0).max(255) }),
  // Sprinklers, by soil square. Wood and Stone only, both ways; no Gold.
  z.object({
    action: z.literal("place-sprinkler"),
    tx: z.number().int().min(-512).max(512),
    ty: z.number().int().min(-512).max(512),
    kind: z.enum(SPRINKLER_KINDS),
  }),
  z.object({ action: z.literal("remove-sprinkler"), tx: z.number().int().min(-512).max(512), ty: z.number().int().min(-512).max(512) }),
  // Cobblestone path pieces, by map square. Stone only, both ways; no Gold.
  z.object({ action: z.literal("place-path"), tx: z.number().int().min(0).max(255), ty: z.number().int().min(0).max(255) }),
  z.object({ action: z.literal("remove-path"), tx: z.number().int().min(0).max(255), ty: z.number().int().min(0).max(255) }),
  z.object({
    action: z.literal("settle-herd"),
    moves: z
      .array(z.object({ unitId: z.string().uuid(), tx: z.number().int().min(0).max(255), ty: z.number().int().min(0).max(255) }))
      .min(1)
      .max(SETTLE_MAX),
    area: z.enum(["homestead", "empire"]).optional(),
  }),
  z.object({ action: z.literal("place-animal"), unitId: z.string().uuid(), tx: z.number().int().min(0).max(255), ty: z.number().int().min(0).max(255), area: z.enum(["homestead", "empire"]).optional() }),
  z.object({ action: z.literal("pick-up-animal"), unitId: z.string().uuid() }),
  // The guard dog (lib/stackacres/guard-dog.ts), by Homestead map square. Buying SPENDS Gold, priced on
  // the server; moving one you own moves nothing.
  z.object({ action: z.literal("buy-cat") }),
  z.object({ action: z.literal("buy-dog"), tx: z.number().int().min(0).max(255), ty: z.number().int().min(0).max(255) }),
  z.object({
    action: z.literal("move-dog"),
    id: z.string().uuid(),
    tx: z.number().int().min(0).max(255),
    ty: z.number().int().min(0).max(255),
  }),
  // Far Field buildings, by the top-left map square of their plan
  // (lib/stackacres/empire-buildings.ts). Buying SPENDS Gold, Wood and Metal,
  // priced on the server; placing an owned one and picking it up move nothing.
  z.object({
    action: z.literal("buy-building"),
    area: z.enum(["homestead", "empire"]).optional(),
    kind: z.string().max(32),
    tx: z.number().int().min(0).max(255),
    ty: z.number().int().min(0).max(255),
  }),
  z.object({
    action: z.literal("place-building"),
    id: z.string().uuid(),
    tx: z.number().int().min(0).max(255),
    ty: z.number().int().min(0).max(255),
  }),
  z.object({ action: z.literal("pick-up-building"), id: z.string().uuid() }),
  // One acre of the wild land (lib/stackacres/acres.ts). SPENDS Gold, Wood and Stone,
  // priced on the server from how many acres the farm already owns.
  z.object({ action: z.literal("buy-acre"), acreId: z.string().min(1).max(8) }),
  z.object({ action: z.literal("buy-home"), home: z.enum(CITY_HOMES) }),
  z.object({ action: z.literal("repair-institution"), institution: z.enum(INSTITUTION_IDS) }),
  z.object({ action: z.literal("work-out"), station: z.enum(GYM_STATION_IDS) }),
  // The city grocery (lib/stackacres/grocery.ts). Taking it over is free and development-only; hiring and
  // buying fixtures SPEND Gold, priced on the server; emptying the till CREDITS takings less wages; firing,
  // moving and storing move nothing.
  z.object({ action: z.literal("grocery-take-over") }),
  z.object({ action: z.literal("market-buy"), payment: z.enum(["cash", "loan"]), down: z.number().int().min(0).max(100_000).optional() }),
  z.object({ action: z.literal("market-pay-loan"), amount: z.number().int().min(1).max(100_000_000) }),
  z.object({ action: z.literal("grocery-hire"), name: z.string().min(1).max(24) }),
  z.object({ action: z.literal("grocery-fire"), name: z.string().min(1).max(24) }),
  z.object({ action: z.literal("grocery-collect") }),
  z.object({
    action: z.literal("grocery-order"), crop: z.enum(STACKACRES_CROPS),
    region: z.enum(["valley", "coast", "hills"]), quantity: z.number().int().min(1).max(18),
    mode: z.enum(["once", "auto", "stop"]), version: z.number().int().nonnegative(), day: z.number().int(),
  }),
  z.object({ action: z.literal("grocery-deposit"), item: z.string().max(32), quantity: z.number().int().min(1).max(100000) }),
  z.object({ action: z.literal("ship-to-grocery"), item: z.string().max(32), quantity: z.number().int().min(1).max(100000) }),
  z.object({
    action: z.literal("grocery-buy"),
    kind: z.string().max(32),
    tx: z.number().int().min(0).max(63),
    ty: z.number().int().min(0).max(63),
  }),
  z.object({
    action: z.literal("grocery-place"),
    id: z.string().min(1).max(48),
    tx: z.number().int().min(0).max(63),
    ty: z.number().int().min(0).max(63),
  }),
  z.object({ action: z.literal("grocery-store"), id: z.string().min(1).max(48) }),
  // Hold-tap lift, tap-to-drop. `(tx, ty)` names the bed picked up (and,
  // through it, the whole contiguous group touching it -- see
  // stackacres-service.ts's `moveStackAcresSoilTileGroup`); `(toTx, toTy)` is
  // where the tapped bed lands. Same generous-but-bounded coordinate range as
  // place-soil-tile -- the Crop Fields rect is what actually confines it.
  // Moves no Gold either way.
  z.object({
    action: z.literal("move-soil-tile-group"),
    tx: z.number().int().min(-512).max(512),
    ty: z.number().int().min(-512).max(512),
    toTx: z.number().int().min(-512).max(512),
    toTy: z.number().int().min(-512).max(512),
  }),
  // Ray's seed shelf. SPENDS Gold (crop's own seedCost x quantity, read from
  // STACKACRES_CATALOGUE on the server) and plants nothing; `stock` above now
  // spends one seed off this shelf for a crop instead of charging Gold
  // directly, so a crop's seed costs the player exactly once, here.
  z.object({
    action: z.literal("buy-seed"),
    crop: z.enum(STACKACRES_CROPS),
    quantity: z.number().int().min(1).max(STACKACRES_SEED_BAGS_PER_PURCHASE),
  }),
  // NPC friendship: a gift. Moves no Gold either way -- it spends one unit
  // of a processing-track item, never a purse. See
  // lib/stackacres/friendship.ts's own header.
  z.object({
    action: z.literal("give-gift"),
    npc: z.enum(FRIENDSHIP_NPCS as unknown as [string, ...string[]]),
    item: z.enum(GIFTABLE_ITEMS as unknown as [string, ...string[]]),
  }),
  // The travelers' story (lib/stackacres/story/). Neither moves Gold:
  // `story-meet` accepts a traveler's first quest, `story-turn-in` hands the
  // active one in, debiting only the items it asked for and paying a story
  // keepsake, never a purse. Both only ever follow a bubble's own committing
  // button -- a tap on a traveler reaches this route not at all.
  z.object({
    action: z.literal("story-meet"),
    traveler: z.enum(TRAVELER_IDS as unknown as [string, ...string[]]),
  }),
  z.object({
    action: z.literal("story-turn-in"),
    traveler: z.enum(TRAVELER_IDS as unknown as [string, ...string[]]),
    /** Only meaningful when the active quest offers 2+ rewards; ignored otherwise. */
    reward: z.enum(STORY_ITEM_IDS as unknown as [string, ...string[]]).optional(),
  }),
  // A quest's own "go to this spot" objective. Moves no Gold and no items --
  // the server records that the named place was reached and nothing more; see
  // lib/stackacres/story/places.ts's own header on why this is a separate id
  // space from the hidden-zone taps above.
  z.object({
    action: z.literal("reach-quest-place"),
    placeId: z.enum(QUEST_PLACE_IDS as unknown as [string, ...string[]]),
  }),
]);

/**
 * The body as it arrives: an action, plus the optional intent key.
 *
 * Kept as an intersection rather than folded into all nine members so the
 * discriminated union above stays exactly what `run` switches on -- the key is
 * transport-level plumbing, not part of any action's own shape.
 */
const requestSchema = z.intersection(bodySchema, z.object({ key: intentKeySchema }));

type StackAcresAction = z.infer<typeof requestSchema>;

/**
 * One action to one service call. A switch rather than a ternary chain so that
 * adding a case is a one-line diff a reviewer can read -- and so the exhaustive
 * return type tells the compiler when one is missing.
 *
 * `now` is threaded through every case rather than left to each function's
 * own `new Date()` default -- this is Chrono-DeLorean Mode's whole seam (see
 * lib/server/chrono-delorean.ts): outside a dev build with it explicitly
 * enabled, `now` IS `new Date()` (resolved once in POST below), so this
 * changes nothing about what a real request does.
 */
function run(token: string, action: StackAcresAction, now: Date) {
  switch (action.action) {
    case "expand-capacity":
      return expandStackAcresCapacity(token, action.stock, now);
    case "work-land":
      return workStackAcresLand(token, action.obstacleId, now);
    case "upgrade-tool":
      return upgradeStackAcresTool(token, now);
    case "upgrade-axe":
      return upgradeStackAcresAxe(token, action.pay, now);
    case "buy-cutter":
      return buyStackAcresCutter(token, action.cutter, now);
    case "buy-equipment":
      return buyStackAcresEquipment(token, action.kind, now);
    case "hire-hand":
      return hireStackAcresHand(token, now);
    case "dismiss-hand":
      return dismissStackAcresHand(token, now);
    case "hand-chores":
      return runStackAcresHiredHand(token, now);
    case "build-greenhouse":
      return buildStackAcresGreenhouse(token, { tx: action.tx, ty: action.ty }, now);
    case "stock":
      return action.tiles && action.tiles.length > 1
        ? stockStackAcresGroup(token, { stock: action.stock, tiles: action.tiles }, now)
        : stockStackAcres(
            token,
            {
              stock: action.stock,
              inGreenhouse: action.inGreenhouse,
              tile: action.tx !== undefined && action.ty !== undefined ? { tx: action.tx, ty: action.ty } : null,
            },
            now,
          );
    case "buy-stock":
      return buyStackAcresStock(token, { stock: action.stock }, now);
    case "retire":
      return retireStackAcresStock(token, action.unitId, now);
    case "collect":
      return harvestStackAcres(token, { unitIds: action.unitIds }, now);
    case "replant":
      return replantStackAcres(token, action.unitId, now);
    case "feed":
      return feedStackAcres(token, action.unitId, now);
    case "care":
      return careForStackAcresAnimal(token, action.unitId, now);
    case "name-animal":
      return nameStackAcresAnimalFor(token, action, now);
    case "pair-animals":
      return pairStackAcresAnimalsFor(token, action, now);
    case "welcome-young":
      return welcomeStackAcresYoungFor(token, action, now);
    case "feed-pen":
      return feedStackAcresPen(token, action.zone, now);
    case "water":
      return action.unitIds && action.unitIds.length > 1
        ? waterStackAcresGroup(token, action.unitIds, now)
        : waterStackAcres(token, action.unitId, now);
    case "draw-water":
      return drawStackAcresWater(token, now);
    case "claim-starter-seeds":
      return claimStackAcresStarterSeeds(token, now);
    case "pay-upkeep":
      return payStackAcresUpkeep(token, now);
    case "catch-fish":
      return catchStackAcresFish(token, action.bait, action.cast, now);
    case "eat":
      return eatStackAcresFoodAction(token, action.item, now);
    case "buy-lounge-refreshment":
      return buyStackAcresLoungeRefreshment(token, action.item, now);
    case "lounge-buy":
      return buyStackAcresLounge(token, now);
    case "lounge-stock":
      return stockStackAcresLounge(token, { item: action.item, quantity: action.quantity }, now);
    case "lounge-collect":
      return collectStackAcresLoungeTill(token, now);
    case "restaurant-work":
      return workStackAcresKitchen(token, now, action.venue);
    case "restaurant-buy":
      return buyStackAcresRestaurant(token, now, action.venue);
    case "restaurant-hire":
      return hireStackAcresRestaurantWorker(token, { name: action.name, role: action.role }, now, action.venue);
    case "restaurant-assign":
      return assignStackAcresRestaurantWorker(token, { name: action.name, role: action.role }, now, action.venue);
    case "restaurant-fire":
      return fireStackAcresRestaurantWorker(token, { name: action.name }, now, action.venue);
    case "restaurant-menu":
      return setStackAcresRestaurantMenu(token, { shift: action.shift, dishes: action.dishes }, now, action.venue);
    case "restaurant-stock":
      return stockStackAcresRestaurant(token, { item: action.item, quantity: action.quantity, from: action.from }, now, action.venue);
    case "restaurant-furnish":
      return buyStackAcresRestaurantItem(token, { kind: action.kind, tx: action.tx, ty: action.ty }, now, action.venue);
    case "restaurant-place":
      return placeStackAcresRestaurantItem(token, { id: action.id, to: action.to }, now, action.venue);
    case "restaurant-attend":
      return attendStackAcresRestaurant(token, now, action.venue);
    case "restaurant-cook":
      return startStackAcresCooking(token, { ticket: action.ticket }, now, action.venue);
    case "restaurant-dish-up":
      return finishStackAcresCooking(token, { ticket: action.ticket, presses: action.presses }, now, action.venue);
    case "restaurant-pick-up":
      return pickUpStackAcresRestaurantPlate(token, { ticket: action.ticket }, now, action.venue);
    case "restaurant-serve":
      return serveStackAcresRestaurantPlate(token, { ticket: action.ticket, seat: action.seat }, now, action.venue);
    case "restaurant-drop":
      return dropStackAcresCooking(token, now, action.venue);
    case "restaurant-collect":
      return collectStackAcresRestaurantTill(token, now, action.venue);
    case "sleep":
      return sleepStackAcres(token, now);
    case "begin-day":
      return beginStackAcresDay(token, now);
    case "settle-rain":
      return settleStackAcresRain(token, now);
    case "buy-hunting-tag":
      return buyStackAcresHuntingTag(token, now);
    case "start-hunt":
      return startStackAcresHunt(token, { assist: action.assist }, now);
    case "take-shot":
      return takeStackAcresShot(token, { attemptId: action.attemptId, stalk: action.stalk, arrows: action.arrows }, now);
    case "abandon-hunt":
      return abandonStackAcresHunt(token, now);
    case "chop-tree":
      return chopStackAcresWoodTree(token, action.nodeId, now);
    case "gather-forage":
      return gatherStackAcresForage(token, action.nodeId, now);
    case "mine-stone":
      return mineStackAcresStoneNode(token, action.nodeId, now);
    case "clear":
      return clearStackAcresUnit(token, action.unitId, now);
    case "buy-feed":
      return buyStackAcresFeed(token, { itemId: action.itemId, quantity: action.quantity }, now);
    case "place-machine":
      return placeStackAcresMachine(token, action.kind, now);
    case "work":
      return workStackAcres(token, now);
    case "sell":
      // POST refuses a sale without a key before it gets here.
      return sellStackAcresItem(token, { item: action.item, quantity: action.quantity, buyer: action.buyer, key: action.key! }, now);
    case "ship-livestock":
      return shipStackAcresLivestock(token, now);
    case "process":
      return processStackAcresRecipeAction(token, action.recipe, now, action.batches ?? 1);
    case "request-contract":
      return requestStackAcresContract(token, now);
    case "fulfill-contract":
      return fulfillStackAcresTownContract(token, now);
    case "claim-farm-board":
      return claimStackAcresFarmBoard(token, action.code, now);
    case "load-supply-bus":
      return loadStackAcresSupplyBus(token, { item: action.item, quantity: action.quantity }, now);
    case "settle-rent":
      return settleStackAcresRent(token, now);
    case "settle-supply-bus":
      return settleStackAcresSupplyBuses(token, now);
    case "pass-contract":
      return passStackAcresContract(token, now);
    case "collect-vat":
      return collectStackAcresVat(token, now);
    case "collect-cellar":
      return collectStackAcresCellar(token, now);
    case "tap-secret-zone":
      return tapStackAcresSecretZone(token, action.zoneId, now);
    case "donate-secret-item":
      return donateStackAcresSecretItem(token, action.itemId, now);
    case "consume-secret-item":
      return consumeStackAcresSecretItem(token, action.itemId, now);
    case "trade-secret-item":
      return tradeStackAcresSecretItemToRay(token, action.itemId, now);
    case "place-soil-tile":
      return action.tiles
        ? placeStackAcresSoilRow(token, { tiles: action.tiles }, now)
        : placeStackAcresSoilTile(token, { tx: action.tx, ty: action.ty }, now);
    case "remove-soil-tile":
      return removeStackAcresSoilTile(token, { tx: action.tx, ty: action.ty }, now);
    case "place-fence":
      return placeStackAcresFencePiece(token, { tx: action.tx, ty: action.ty }, now);
    case "remove-fence":
      return removeStackAcresFencePiece(token, { tx: action.tx, ty: action.ty }, now);
    case "place-path":
      return placeStackAcresPathPiece(token, { tx: action.tx, ty: action.ty }, now);
    case "remove-path":
      return removeStackAcresPathPiece(token, { tx: action.tx, ty: action.ty }, now);
    case "place-sprinkler":
      return placeStackAcresSprinklerPiece(token, { tx: action.tx, ty: action.ty, kind: action.kind }, now);
    case "remove-sprinkler":
      return removeStackAcresSprinklerPiece(token, { tx: action.tx, ty: action.ty }, now);
    case "place-animal":
      return placeStackAcresAnimal(token, { unitId: action.unitId, tx: action.tx, ty: action.ty, area: action.area }, now);
    case "settle-herd":
      return settleStackAcresHerd(token, { moves: action.moves, area: action.area }, now);
    case "pick-up-animal":
      return pickUpStackAcresAnimal(token, { unitId: action.unitId }, now);
    case "buy-cat":
      return buyStackAcresCat(token, now);
    case "buy-dog":
      return buyStackAcresGuardDog(token, { tx: action.tx, ty: action.ty }, now);
    case "move-dog":
      return moveStackAcresGuardDog(token, { id: action.id, tx: action.tx, ty: action.ty }, now);
    case "buy-building":
      return buyEmpireBuilding(token, { area: action.area, kind: action.kind, tx: action.tx, ty: action.ty }, now);
    case "place-building":
      return placeOwnedEmpireBuilding(token, { id: action.id, tx: action.tx, ty: action.ty }, now);
    case "buy-acre":
      return buyStackAcresAcre(token, { acreId: action.acreId }, now);
    case "buy-home":
      return buyStackAcresHome(token, action.home, now);
    case "repair-institution":
      return repairStackAcresInstitution(token, action.institution, now);
    case "work-out":
      return workOutAtGym(token, action.station, now);
    case "pick-up-building":
      return pickUpOwnedEmpireBuilding(token, { id: action.id }, now);
    case "grocery-take-over":
      return takeOverStackAcresGrocery(token, now);
    case "market-buy":
      return buyStackAcresMarket(token, action.payment === "cash" ? { payment: "cash" } : { payment: "loan", down: action.down ?? 0 }, now);
    case "market-pay-loan":
      return payStackAcresMarketLoan(token, { amount: action.amount }, now);
    case "grocery-hire":
      return hireStackAcresGroceryWorker(token, { name: action.name }, now);
    case "grocery-fire":
      return fireStackAcresGroceryWorker(token, { name: action.name }, now);
    case "grocery-order":
      return orderStackAcresGrocery(token, action, now);
    case "grocery-collect":
      return collectStackAcresGroceryTill(token, now);
    case "grocery-deposit":
      return depositStackAcresGroceryStock(token, { item: action.item, quantity: action.quantity }, now);
    case "ship-to-grocery":
      return depositStackAcresGroceryStock(token, { item: action.item, quantity: action.quantity }, now);
    case "grocery-buy":
      return buyStackAcresGroceryItem(token, { kind: action.kind, tx: action.tx, ty: action.ty }, now);
    case "grocery-place":
      return placeStackAcresGroceryItem(token, { id: action.id, tx: action.tx, ty: action.ty }, now);
    case "grocery-store":
      return storeStackAcresGroceryItem(token, { id: action.id }, now);
    case "move-soil-tile-group":
      return moveStackAcresSoilTileGroup(
        token,
        { tx: action.tx, ty: action.ty, toTx: action.toTx, toTy: action.toTy },
        now,
      );
    case "buy-seed":
      return buyStackAcresSeed(token, { crop: action.crop, quantity: action.quantity }, now);
    case "give-gift":
      return giveStackAcresGift(token, action.npc, action.item, now);
    case "story-meet":
      return meetStackAcresTraveler(token, action.traveler, now);
    case "story-turn-in":
      return turnInStackAcresTravelerQuest(token, action.traveler, action.reward, now);
    case "reach-quest-place":
      return reachStackAcresQuestPlace(token, action.placeId, now);
  }
}

export async function POST(request: NextRequest) {
  const startedAt = performance.now();
  // Every action here moves one purse at most once and the guards make
  // replays idempotent. Hoeing and harvesting are one request per bed, and a
  // held Use key walking a row works four or five beds a second, so 60/min ran
  // out in about fifteen seconds of play and undid the beds just hoed.
  const limited = await enforceRateLimit(request, "stackacres:act", 300, 60 * 1000);
  if (limited) return limited;

  // Access is granted to a PROFILE, so the session cookie is what says who is
  // asking -- and it is read, never minted. A fresh token has no profile
  // behind it, so minting one here would fail the check anyway while handing a
  // prober an identity they never asked for, which is the one thing a refusal
  // must not do. It runs after the limiter above because it costs a database
  // read; see lib/server/stackacres-access.ts.
  //
  // Access and ban are both single-column reads of the SAME `profiles` row,
  // fetched together here rather than as two separate round trips (one
  // before the body is parsed, one after) -- `stackAcresActionGate`'s own
  // header explains why this route in particular gets the combined query.
  const token = readSessionToken(request);
  if (!token) return stackacresLocked();
  const gate = await stackAcresActionGate(token);
  if (!gate.access) return stackacresLocked();

  try {
    const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return withRequestSessionCookie(
        request,
        NextResponse.json({ error: "Send a valid action." }, { status: 400 }),
        token,
      );
    }

    // EVERY action is gated on the ban, `collect` and `sell` included. A
    // ready unit stays ready and inventory stays held indefinitely for a
    // suspended account -- nothing here can rot -- so closing off `sell`
    // costs a banned account no progress, only the ability to convert what
    // it already grew into Gold until the ban lifts.
    if (gate.banned) {
      return withRequestSessionCookie(
        request,
        NextResponse.json({ error: "Your account has been suspended." }, { status: 403 }),
        token,
      );
    }

    const action = parsed.data;
    const now = await resolveChronoNow(token);
    // At most once per intent. The key is the client's; `runStackAcresAction`
    // decides whether this request is the one that gets to act. `now` is
    // also passed to `runStackAcresAction` itself (its own default is
    // `new Date()`), so a replay/in-flight answer's view is read at the same
    // simulated moment as the action that triggered it.
    // A sale is replayed from its receipt, which outlives the short duplicate guard below.
    const sale = action.action === "sell";
    if (sale && !action.key) return NextResponse.json({ error: "Try that sale again." }, { status: 400 });
    const slot = farmTarget(request);
    const result = await withStackAcresSaveSlot(slot, () => runStackAcresAction(
      token,
      sale ? null : (action.key ?? crypto.randomUUID()),
      action.action,
      async () => {
        await storeStackAcresFarmBoardBeforeAction(token, now);
        await storeStackAcresSupplyBusBeforeAction(token, now);
        return run(token, action, now);
      },
      now,
    ));
    // Serialized once so the log can say how big the answer was.
    const payload = JSON.stringify(result);
    console.info("stackacres.action", {
      action: action.action,
      ms: Math.round(performance.now() - startedAt),
      bytes: payload.length,
      attempt: Number(request.headers.get("x-action-attempt")) || 1,
    });
    return withRequestSessionCookie(
      request,
      new NextResponse(payload, { headers: { "Content-Type": "application/json" } }),
      token,
    );
  } catch (error) {
    return withRequestSessionCookie(request, toStackAcresErrorResponse(error), token);
  }
}
