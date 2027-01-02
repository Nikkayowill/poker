import { GREENHOUSE_SLOT_CAP } from "@/lib/stackacres/greenhouse";
import { NextRequest, NextResponse } from "next/server";
import { DIRECTIONS } from "@/lib/stackacres/hunt-wind";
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
import { PEN_ZONE_IDS } from "@/lib/stackacres/zones";
import { MACHINE_KINDS } from "@/lib/stackacres/machines";
import { MAX_INSTANT_BATCHES, MAX_RUN_BATCHES, RECIPE_IDS } from "@/lib/stackacres/recipes";
import { GRILL_CHOICES, LUNCH_ITEMS } from "@/lib/stackacres/lunch";
import { FOOD_ITEMS } from "@/lib/stackacres/energy";
import { LOUNGE_SNACK_ITEMS } from "@/lib/stackacres/lounge";
import { COOK_STEPS, MAX_PRESSES } from "@/lib/stackacres/restaurant-cooking";
import { HOUSE_ITEM_KINDS } from "@/lib/stackacres/house-layout";
import { RESTAURANT_ITEM_KINDS } from "@/lib/stackacres/restaurant-layout";
import { DISH_IDS, MENU_RULES, SHIFT_IDS } from "@/lib/stackacres/restaurant-menu";
import { STAFF_ROLES } from "@/lib/stackacres/restaurant-shift";
import { GYM_STATION_IDS } from "@/lib/stackacres/fitness";
import { WOOD_NODE_IDS } from "@/lib/stackacres/tree-nodes";
import { STONE_NODE_IDS } from "@/lib/stackacres/stone-nodes";
import { FORAGE_NODE_IDS } from "@/lib/stackacres/forage";
import { ALL_MACHINE_ITEM_IDS } from "@/lib/stackacres/machine-items";
import { TOWN_BUYER_IDS } from "@/lib/stackacres/town-buyers";
import { STACKACRES_BUYABLE_CUTTERS } from "@/lib/stackacres/cutters";
import { SPRINKLER_KINDS } from "@/lib/stackacres/sprinklers";
import { PATH_KINDS } from "@/lib/stackacres/cobblestone";
import { STACKACRES_BUYABLE_EQUIPMENT, HOE_ROW_MAX, HOE_ROW_MIN } from "@/lib/stackacres/hoes";
import { FRIENDSHIP_NPCS, GIFTABLE_ITEMS } from "@/lib/stackacres/friendship";
import { QUEST_PLACE_IDS } from "@/lib/stackacres/farm-events";
import {
  buildStackAcresGreenhouse,
  buyStackAcresFeed,
  buyStackAcresStock,
  workStackAcresLand,
  clearStackAcresUnit,
  expandStackAcresCapacity,
  feedStackAcres,
  feedStackAcresPen,
  careForStackAcresAnimal,
  nameStackAcresAnimalFor,
  pairStackAcresAnimalsFor,
  welcomeStackAcresYoungFor,
  visitStackAcresStudFor,
  enterStackAcresFairFor,
  settleStackAcresHerd,
  eatStackAcresFoodAction,
  lunchAction,
  buyStackAcresLounge,
  buyStackAcresLoungeRefreshment,
  collectStackAcresLoungeTill,
  addStackAcresHouseItem,
  clearStackAcresHouse,
  placeStackAcresHouseItem,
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
  stockStackAcresDisplay,
  stockStackAcresRestaurant,
  stockStackAcresLounge,
  settleStackAcresRain,
  runStackAcresSiloFor,
  sleepStackAcres,
  beginStackAcresDay,
  retireStackAcresStock,
  harvestStackAcres,
  replantStackAcres,
  runStackAcresAction,
  stockStackAcres,
  stockStackAcresGreenhouse,
  stockStackAcresGroup,
  toStackAcresErrorResponse,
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
  visitRayForHen,
  payStackAcresUpkeep,
  drawStackAcresWater,
  buyStackAcresHuntingTag,
  buyStackAcresHuntingWeapon,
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
  prepareStackAcresAction,
  sellStackAcresItem,
  issueStackAcresSellingLicense,
  buildStackAcresBooth,
  buyStackAcresBakeryBread,
  shipStackAcresLivestock,
  processStackAcresRecipeAction,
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
  buyStackAcresSeed,
  giveStackAcresGift,
  hearStackAcresStory,
  reachStackAcresQuestPlace,
} from "@/lib/server/stackacres-service";
import { stackAcresActionGate } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { stackacresLocked } from "@/lib/server/stackacres-access";
import { readSessionToken, withRequestSessionCookie } from "@/lib/server/session";
import { resolveChronoNow } from "@/lib/server/chrono-delorean";
import { FISHING_DEPTHS, FISHING_WATERS } from "@/lib/stackacres/fishing";
import { farmTarget, withStackAcresSaveSlot } from "@/lib/server/stackacres-save-slot-context";

export const runtime = "nodejs";

/** Checked here so a bad id is a clean 400, not Postgres' "invalid input syntax for type uuid". */
const uuid = z.string().uuid();
const unitIdSchema = uuid;
const weapon = z.enum(["bow", "rifle"]);
const farmArea = z.enum(["homestead", "empire"]).optional();
/** A hired worker's name, or a kitchen ticket's id. */
const shortName = z.string().min(1).max(24);
/** The most of one good a single request may move. */
const quantity = z.number().int().min(1).max(100_000);
const soilCoord = z.number().int().min(-512).max(512);
const stockSchema = z.enum(STACKACRES_STOCK);
/** A square on the soil grid, on the map, and inside a shop or restaurant. */
const soilTile = { tx: soilCoord, ty: soilCoord };
const mapTile = { tx: z.number().int().min(0).max(255), ty: z.number().int().min(0).max(255) };
const roomTile = { tx: z.number().int().min(0).max(63), ty: z.number().int().min(0).max(63) };

/**
 * The client's name for one intent, which is what tells a duplicate from a second deliberate request. Optional: a
 * request without one is given a fresh key, so it is never mistaken for a repeat. Never trusted as identity.
 */
const intentKeySchema = z.string().min(8).max(100).optional();

const venue = z.enum(["restaurant", "bakery"]).optional();
const cookingRound = z.number().int().min(0).max(0xffffffff).optional();
const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("expand-capacity"), stock: stockSchema }),
  z.object({ action: z.literal("work-land"), obstacleId: z.string().min(3).max(40) }),
  // Names no rung, so a request cannot skip one.
  z.object({ action: z.literal("upgrade-tool") }),
  z.object({ action: z.literal("upgrade-axe"), pay: z.enum(["materials", "gold"]) }),
  z.object({ action: z.literal("buy-cutter"), cutter: z.enum(STACKACRES_BUYABLE_CUTTERS) }),
  z.object({ action: z.literal("buy-equipment"), kind: z.enum(STACKACRES_BUYABLE_EQUIPMENT) }),
  z.object({ action: z.literal("hire-hand") }),
  z.object({ action: z.literal("dismiss-hand") }),
  z.object({ action: z.literal("hand-chores") }),
  z.object({ action: z.literal("build-greenhouse"), ...mapTile }),
  z.object({
    action: z.literal("stock"),
    stock: stockSchema,
    inGreenhouse: z.boolean().optional(),
    // With `inGreenhouse`: how many of its beds to sow.
    beds: z.number().int().min(1).max(GREENHOUSE_SLOT_CAP).optional(),
    tx: soilCoord.optional(),
    ty: soilCoord.optional(),
    tiles: z.array(z.object(soilTile)).min(2).max(64).optional(),
  }),
  z.object({ action: z.literal("buy-stock"), stock: stockSchema }),
  z.object({ action: z.literal("retire"), unitId: unitIdSchema }),
  // No `unitIds` means everything ready. Capped so a made-up list cannot cause unbounded work.
  z.object({ action: z.literal("collect"), unitIds: z.array(unitIdSchema).min(1).max(64).optional() }),
  z.object({ action: z.literal("replant"), unitId: unitIdSchema }),
  z.object({ action: z.literal("feed"), unitId: unitIdSchema }),
  z.object({ action: z.literal("care"), unitId: unitIdSchema }),
  // Longer than any name can be: the service cleans it first and counts what is left.
  z.object({ action: z.literal("name-animal"), unitId: unitIdSchema, name: z.string().max(80) }),
  z.object({ action: z.literal("pair-animals"), unitId: unitIdSchema, withId: unitIdSchema }),
  z.object({ action: z.literal("welcome-young"), unitId: unitIdSchema }),
  z.object({ action: z.literal("visit-stud"), unitId: unitIdSchema }),
  z.object({ action: z.literal("enter-fair"), unitId: unitIdSchema }),
  z.object({ action: z.literal("feed-pen"), zone: z.enum(PEN_ZONE_IDS) }),
  // Set for a group-water drop; capped like `collect`.
  z.object({
    action: z.literal("water"),
    unitId: unitIdSchema,
    unitIds: z.array(unitIdSchema).min(2).max(64).optional(),
  }),
  z.object({ action: z.literal("draw-water") }),
  z.object({ action: z.literal("claim-starter-seeds") }),
  z.object({ action: z.literal("ray-supper") }),
  z.object({ action: z.literal("welcome-ray-hen") }),
  z.object({ action: z.literal("pay-upkeep") }),
  // `water` and `night` have defaults for a page opened before there were two waters.
  z.object({
    action: z.literal("catch-fish"),
    bait: z.boolean(),
    cast: z.number().min(0).max(1),
    // Left out by a page opened before there were two waters.
    depth: z.enum(FISHING_DEPTHS).optional(),
    water: z.enum(FISHING_WATERS).default("lake"),
    // Sent by pages opened before the farm's own clock decided these. Read and ignored.
    night: z.boolean().optional(),
    hookedAt: z.number().optional(),
    // The cast the bite was paid for under. Left out by an older page, which pays at the landing.
    castId: uuid.optional(),
  }),
  z.object({ action: z.literal("buy-hunting-tag") }),
  z.object({ action: z.literal("buy-hunting-weapon"), weapon: weapon }),
  z.object({ action: z.literal("start-hunt"), assist: z.boolean(), weapon: weapon }),
  z.object({
    action: z.literal("take-shot"),
    attemptId: uuid,
    stalk: z.number().int().min(0).max(100),
    young: z.boolean().optional(),
    antlers: z.boolean().optional(),
    approach: z.object({
      bearing: z.number().int().min(0).lt(DIRECTIONS),
      facing: z.union([z.literal(-1), z.literal(1)]),
      opening: z.enum(["walk", "look", "graze"]),
    }).optional(),
    arrows: z
      .array(
        z.object({
          callMs: z.number().int().min(0).max(60_000).optional(),
          pressMs: z.number().int().min(0).max(60_000),
          releaseMs: z.number().int().min(0).max(60_000),
          x: z.number().min(-1_000).max(1_000),
          y: z.number().min(-1_000).max(1_000),
        }),
      )
      .min(1)
      .max(MAX_ARROWS),
  }),
  // Older pages sent Leave without an ID. Acknowledge it without clearing a newer trail.
  z.object({ action: z.literal("abandon-hunt"), attemptId: uuid.optional() }),
  z.object({ action: z.literal("chop-tree"), nodeId: z.enum(WOOD_NODE_IDS) }),
  z.object({ action: z.literal("mine-stone"), nodeId: z.enum(STONE_NODE_IDS) }),
  z.object({ action: z.literal("gather-forage"), nodeId: z.enum(FORAGE_NODE_IDS) }),
  z.object({ action: z.literal("clear"), unitId: unitIdSchema }),
  z.object({
    action: z.literal("buy-feed"),
    itemId: z.enum(STACKACRES_FEED_IDS),
    quantity: z.number().int().min(1).max(STACKACRES_FEED_SHIPMENTS_PER_PURCHASE),
  }),
  z.object({
    action: z.literal("sell"),
    buyer: z.enum(TOWN_BUYER_IDS),
    item: z.enum(ALL_MACHINE_ITEM_IDS),
    quantity: z.number().int().min(1).max(9_999),
  }),
  z.object({ action: z.literal("selling-license") }),
  z.object({ action: z.literal("build-market-booth") }),
  z.object({ action: z.literal("buy-bakery-bread") }),
  z.object({ action: z.literal("ship-livestock") }),
  z.object({ action: z.literal("grill"), item: z.enum(GRILL_CHOICES), pack: z.boolean(), fireId: z.string().min(1).max(100).optional() }),
  z.object({ action: z.literal("pack"), item: z.enum(FOOD_ITEMS) }),
  z.object({ action: z.literal("eat-lunch"), item: z.enum(LUNCH_ITEMS) }),
  z.object({ action: z.literal("eat"), item: z.enum(FOOD_ITEMS) }),
  z.object({ action: z.literal("buy-lounge-refreshment"), item: z.enum(LOUNGE_SNACK_ITEMS) }),
  z.object({ action: z.literal("lounge-buy") }),
  z.object({ action: z.literal("lounge-stock"), item: z.string().max(32), quantity }),
  z.object({ action: z.literal("lounge-collect") }),
  z.object({ action: z.literal("house-add"), kind: z.enum(HOUSE_ITEM_KINDS), ...roomTile }),
  z.object({ action: z.literal("house-place"), id: z.string().min(1).max(48), to: z.object(roomTile).nullable() }),
  z.object({ action: z.literal("house-clear") }),
  z.object({ action: z.literal("restaurant-talk"), venue, topic: z.enum(["shop", "job"]) }),
  z.object({ action: z.literal("restaurant-work"), venue, acceptOffer: z.boolean().optional() }),
  z.object({ action: z.literal("restaurant-buy"), venue }),
  z.object({ action: z.literal("restaurant-hire"), venue, name: shortName, role: z.enum(STAFF_ROLES) }),
  z.object({ action: z.literal("restaurant-assign"), venue, name: shortName, role: z.enum(STAFF_ROLES) }),
  z.object({ action: z.literal("restaurant-fire"), venue, name: shortName }),
  z.object({ action: z.literal("restaurant-menu"), venue, shift: z.enum(SHIFT_IDS), dishes: z.array(z.enum(DISH_IDS)).max(MENU_RULES.dishesPerMenu) }),
  z.object({
    action: z.literal("restaurant-stock"), venue,
    item: z.string().max(32),
    quantity: z.number().int().min(1).max(MENU_RULES.fridgeHolds),
    from: z.enum(["pack", "market"]),
  }),
  z.object({ action: z.literal("restaurant-furnish"), venue, kind: z.enum(RESTAURANT_ITEM_KINDS), ...roomTile }),
  z.object({
    action: z.literal("restaurant-place"), venue,
    id: z.string().min(1).max(48),
    to: z.object(roomTile).nullable(),
  }),
  z.object({ action: z.literal("restaurant-display"), venue: z.enum(["bakery"]), dish: z.enum(DISH_IDS), mix: z.number().int().min(0).max(2) }),
  z.object({ action: z.literal("restaurant-attend"), venue }),
  z.object({ action: z.literal("restaurant-cook"), venue, ticket: shortName, step: z.enum(COOK_STEPS).optional() }),
  // What was pressed, never a score: the server works that out.
  z.object({
    action: z.literal("restaurant-dish-up"), venue, round: cookingRound,
    ticket: shortName,
    presses: z.array(z.number().int().min(0).max(20_000)).max(MAX_PRESSES),
  }),
  z.object({ action: z.literal("restaurant-pick-up"), venue, ticket: shortName }),
  z.object({ action: z.literal("restaurant-serve"), venue, ticket: shortName, seat: z.string().min(1).max(48) }),
  z.object({ action: z.literal("restaurant-drop"), venue, ticket: shortName.optional(), round: cookingRound }),
  z.object({ action: z.literal("restaurant-collect"), venue }),
  z.object({ action: z.literal("sleep") }),
  z.object({ action: z.literal("begin-day") }),
  z.object({ action: z.literal("settle-rain") }),
  z.object({ action: z.literal("run-silo") }),
  z.object({ action: z.literal("place-machine"), kind: z.enum(MACHINE_KINDS) }),
  z.object({ action: z.literal("work") }),
  z.object({
    action: z.literal("process"),
    recipe: z.enum(RECIPE_IDS),
    batches: z.number().int().min(1).max(Math.max(MAX_RUN_BATCHES, MAX_INSTANT_BATCHES)).optional(),
  }),
  z.object({ action: z.literal("request-contract") }),
  z.object({ action: z.literal("fulfill-contract"), contractId: z.string().min(1).max(128).optional() }),
  z.object({ action: z.literal("claim-farm-board"), code: z.string().min(1).max(64) }),
  z.object({ action: z.literal("load-supply-bus"), item: z.string().min(1).max(40), quantity }),
  z.object({ action: z.literal("settle-rent") }),
  z.object({ action: z.literal("settle-supply-bus") }),
  z.object({ action: z.literal("pass-contract"), contractId: z.string().min(1).max(128).optional() }),
  z.object({
    action: z.literal("place-soil-tile"),
    ...soilTile,
    tiles: z.array(z.object(soilTile)).min(HOE_ROW_MIN).max(HOE_ROW_MAX).optional(),
  }),
  z.object({ action: z.literal("remove-soil-tile"), ...soilTile }),
  z.object({ action: z.literal("place-fence"), ...mapTile }),
  z.object({ action: z.literal("remove-fence"), ...mapTile }),
  z.object({ action: z.literal("place-sprinkler"), ...soilTile, kind: z.enum(SPRINKLER_KINDS) }),
  z.object({ action: z.literal("remove-sprinkler"), ...soilTile }),
  z.object({ action: z.literal("place-path"), ...mapTile, kind: z.enum(PATH_KINDS).optional() }),
  z.object({ action: z.literal("remove-path"), ...mapTile }),
  z.object({
    action: z.literal("settle-herd"),
    moves: z.array(z.object({ unitId: uuid, ...mapTile })).min(1).max(SETTLE_MAX),
    area: farmArea,
  }),
  z.object({ action: z.literal("place-animal"), unitId: uuid, ...mapTile, area: farmArea }),
  z.object({ action: z.literal("pick-up-animal"), unitId: uuid }),
  z.object({ action: z.literal("buy-cat") }),
  z.object({ action: z.literal("buy-dog"), ...mapTile }),
  z.object({ action: z.literal("move-dog"), id: uuid, ...mapTile }),
  z.object({
    action: z.literal("buy-building"),
    area: farmArea,
    kind: z.string().max(32),
    ...mapTile,
  }),
  z.object({ action: z.literal("place-building"), id: uuid, ...mapTile }),
  z.object({ action: z.literal("pick-up-building"), id: uuid }),
  z.object({ action: z.literal("buy-acre"), acreId: z.string().min(1).max(8) }),
  z.object({ action: z.literal("buy-home"), home: z.enum(CITY_HOMES) }),
  z.object({ action: z.literal("repair-institution"), institution: z.enum(INSTITUTION_IDS) }),
  z.object({ action: z.literal("work-out"), station: z.enum(GYM_STATION_IDS) }),
  z.object({ action: z.literal("grocery-take-over") }),
  z.object({ action: z.literal("market-buy"), payment: z.enum(["cash", "loan"]), down: z.number().int().min(0).max(100_000).optional() }),
  z.object({ action: z.literal("market-pay-loan"), amount: z.number().int().min(1).max(100_000_000) }),
  z.object({ action: z.literal("grocery-hire"), name: shortName }),
  z.object({ action: z.literal("grocery-fire"), name: shortName }),
  z.object({ action: z.literal("grocery-collect") }),
  z.object({
    action: z.literal("grocery-order"), crop: z.enum(STACKACRES_CROPS),
    region: z.enum(["valley", "coast", "hills"]), quantity: z.number().int().min(1).max(18),
    mode: z.enum(["once", "auto", "stop"]), version: z.number().int().nonnegative(), day: z.number().int(),
  }),
  z.object({ action: z.literal("grocery-deposit"), item: z.string().max(32), quantity }),
  z.object({ action: z.literal("ship-to-grocery"), item: z.string().max(32), quantity }),
  z.object({ action: z.literal("grocery-buy"), kind: z.string().max(32), ...roomTile }),
  z.object({ action: z.literal("grocery-place"), id: z.string().min(1).max(48), ...roomTile }),
  z.object({ action: z.literal("grocery-store"), id: z.string().min(1).max(48) }),
  z.object({
    action: z.literal("buy-seed"),
    crop: z.enum(STACKACRES_CROPS),
    quantity: z.number().int().min(1).max(STACKACRES_SEED_BAGS_PER_PURCHASE),
  }),
  z.object({ action: z.literal("give-gift"), npc: z.enum(FRIENDSHIP_NPCS), item: z.enum(GIFTABLE_ITEMS) }),
  z.object({ action: z.literal("hear-story"), npc: z.enum(FRIENDSHIP_NPCS), chapter: z.number().int().min(1).max(20) }),
  z.object({ action: z.literal("reach-quest-place"), placeId: z.enum(QUEST_PLACE_IDS) }),
]);

const requestSchema = z.intersection(bodySchema, z.object({ key: intentKeySchema }));

type StackAcresAction = z.infer<typeof requestSchema>;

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
      if (action.inGreenhouse && action.beds && action.beds > 1) {
        return stockStackAcresGreenhouse(token, { stock: action.stock, beds: action.beds }, now);
      }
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
    case "visit-stud":
      return visitStackAcresStudFor(token, action, now);
    case "enter-fair":
      return enterStackAcresFairFor(token, action, now);
    case "feed-pen":
      return feedStackAcresPen(token, action.zone, now);
    case "water":
      return action.unitIds && action.unitIds.length > 1
        ? waterStackAcresGroup(token, action.unitIds, now)
        : waterStackAcres(token, action.unitId, now);
    case "draw-water":
      return drawStackAcresWater(token, now);
    case "ray-supper":
      return visitRayForHen(token, "ask", now);
    case "welcome-ray-hen":
      return visitRayForHen(token, "welcome", now);
    case "claim-starter-seeds":
      return claimStackAcresStarterSeeds(token, now);
    case "pay-upkeep":
      return payStackAcresUpkeep(token, now);
    case "catch-fish":
      return catchStackAcresFish(
        token,
        { castId: action.castId, water: action.water, depth: action.depth, bait: action.bait, cast: action.cast },
        now,
      );
    case "grill":
    case "pack":
    case "eat-lunch":
      return lunchAction(token, action, now);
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
    case "house-add":
      return addStackAcresHouseItem(token, { kind: action.kind, tx: action.tx, ty: action.ty }, now);
    case "house-place":
      return placeStackAcresHouseItem(token, { id: action.id, to: action.to }, now);
    case "house-clear":
      return clearStackAcresHouse(token, now);
    case "restaurant-talk":
      return workStackAcresKitchen(token, now, action.venue, action.topic);
    case "restaurant-work":
      return workStackAcresKitchen(token, now, action.venue, action.acceptOffer ? "accept" : "next");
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
    case "restaurant-display":
      return stockStackAcresDisplay(token, action, now);
    case "restaurant-attend":
      return attendStackAcresRestaurant(token, now, action.venue);
    case "restaurant-cook":
      return startStackAcresCooking(token, action, now, action.venue);
    case "restaurant-dish-up":
      return finishStackAcresCooking(token, action, now, action.venue);
    case "restaurant-pick-up":
      return pickUpStackAcresRestaurantPlate(token, { ticket: action.ticket }, now, action.venue);
    case "restaurant-serve":
      return serveStackAcresRestaurantPlate(token, { ticket: action.ticket, seat: action.seat }, now, action.venue);
    case "restaurant-drop":
      return dropStackAcresCooking(token, now, action.venue, action);
    case "restaurant-collect":
      return collectStackAcresRestaurantTill(token, now, action.venue);
    case "sleep":
      return sleepStackAcres(token, now);
    case "begin-day":
      return beginStackAcresDay(token, now);
    case "settle-rain":
      return settleStackAcresRain(token, now);
    case "run-silo":
      return runStackAcresSiloFor(token, now);
    case "buy-hunting-tag":
      return buyStackAcresHuntingTag(token, now);
    case "start-hunt":
      return startStackAcresHunt(token, { assist: action.assist, weapon: action.weapon }, now);
    case "buy-hunting-weapon":
      return buyStackAcresHuntingWeapon(token, { weapon: action.weapon }, now);
    case "take-shot":
      return takeStackAcresShot(token, { attemptId: action.attemptId, stalk: action.stalk, young: action.young, antlers: action.antlers, approach: action.approach, arrows: action.arrows }, now);
    case "abandon-hunt":
      return abandonStackAcresHunt(token, action.attemptId, now);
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
    case "selling-license":
      return issueStackAcresSellingLicense(token, now);
    case "build-market-booth":
      return buildStackAcresBooth(token, now);
    case "buy-bakery-bread":
      return buyStackAcresBakeryBread(token, now);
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
      return fulfillStackAcresTownContract(token, now, action.contractId);
    case "claim-farm-board":
      return claimStackAcresFarmBoard(token, action.code, now);
    case "load-supply-bus":
      return loadStackAcresSupplyBus(token, { item: action.item, quantity: action.quantity }, now);
    case "settle-rent":
      return settleStackAcresRent(token, now);
    case "settle-supply-bus":
      return settleStackAcresSupplyBuses(token, now);
    case "pass-contract":
      return passStackAcresContract(token, now, action.contractId);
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
      return placeStackAcresPathPiece(token, { tx: action.tx, ty: action.ty, kind: action.kind }, now);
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
    case "buy-seed":
      return buyStackAcresSeed(token, { crop: action.crop, quantity: action.quantity }, now);
    case "give-gift":
      return giveStackAcresGift(token, action.npc, action.item, now);
    case "hear-story":
      return hearStackAcresStory(token, action.npc, action.chapter, now);
    case "reach-quest-place":
      return reachStackAcresQuestPlace(token, action.placeId, now);
  }
}

/**
 * Acts on the caller's own farm, and moves money. Requests carry no `version`: each handler reads the live row and
 * its guarded write settles at most once.
 */
export async function POST(request: NextRequest) {
  const startedAt = performance.now();
  // 300 a minute: hoeing and harvesting are one request per bed, and a held Use key works four or five beds a
  // second.
  const limited = await enforceRateLimit(request, "stackacres:act", 300, 60 * 1000);
  if (limited) return limited;

  // The token is read, never minted, so a refusal never hands out an identity. After the limiter, because it costs
  // a database read.
  const token = readSessionToken(request);
  if (!token) return stackacresLocked();
  try {
    const gate = await stackAcresActionGate(token);
    if (gate.banned) {
      return withRequestSessionCookie(
        request,
        NextResponse.json({ error: "Your account has been suspended." }, { status: 403 }),
        token,
      );
    }

    if (!gate.access) return stackacresLocked();

    const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return withRequestSessionCookie(
        request,
        NextResponse.json({ error: "Send a valid action." }, { status: 400 }),
        token,
      );
    }

    const action = parsed.data;
    const now = await resolveChronoNow(token);
    // A sale is replayed from its receipt, which outlives the short duplicate guard below.
    const sale = action.action === "sell";
    if (sale && !action.key) {
      return withRequestSessionCookie(request, NextResponse.json({ error: "Try that sale again." }, { status: 400 }), token);
    }
    const slot = farmTarget(request);
    const result = await withStackAcresSaveSlot(slot, () => runStackAcresAction(
      token,
      sale ? null : (action.key ?? crypto.randomUUID()),
      action.action,
      async (profileId) => {
        await prepareStackAcresAction(profileId, now);
        return run(token, action, now);
      },
      now,
    ));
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
