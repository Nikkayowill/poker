import "server-only";
import { currentStackAcresSaveSlot } from "./stackacres-save-slot-context";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomInt, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { adminClient } from "./supabase-admin";
import { secureRandom } from "@/lib/secure-random";
import {
  STACKACRES_CATALOGUE,
  STACKACRES_CROPS,
  STACKACRES_FEED,
  STACKACRES_FEED_SHIPMENTS_PER_PURCHASE,
  STACKACRES_MARKET_ANIMALS,
  STACKACRES_MAX_EXTRA_CAP,
  STACKACRES_MUCK_CHANCE,
  STACKACRES_SEED_BAGS_PER_PURCHASE,
  stackacresCapacityMaterials,
  stackacresCapacityPrice,
  isLivestock,
  isMarketLivestock,
  isStackAcresCrop,
  isStackAcresStock,
  type SeedStock,
  type StackAcresCrop,
  type StackAcresLivestock,
  type StackAcresStock,
  stackacresStockNoun,
} from "@/lib/stackacres/catalogue";
import {
  effectiveStackAcresCycle,
  hungryAtFor,
  isStackAcresUnitDry,
  isStackAcresUnitHungry,
  isStackAcresUnitReady,
  isUnwateredSeedRow,
  batchFor,
  toStackAcresUnitSnapshots,
  type StackAcresUnitSnapshot,
} from "@/lib/stackacres/units";
import {
  LIVES,
  animalNameFrom,
  isKeptAnimal,
  matchProblem,
  pairingPrice,
  yearOf,
  youngOf,
  KIND_WORDS,
  NAME_MAX,
  type HerdBook,
  type HerdRecord,
} from "@/lib/stackacres/bloodlines";
import { STACKACRES_YIELDS, baseYieldQuantity, type StackAcresItem } from "@/lib/stackacres/items";
import {
  MARKET_ANIMAL_NOT_COLLECTED,
  shipmentGold,
  shippedLine,
  type ShippedAnimal,
  type StackAcresShipment,
} from "@/lib/stackacres/sale-barn";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";
import {
  applyCare,
  barnComfort,
  animalRoom,
  CARE_BONUS_CAP,
  CARE_GIFT_LADDER,
  careGiftFor,
  hasCaredToday,
  isTendable,
  liveCareStreak,
  unitName,
  type AnimalCare,
} from "@/lib/stackacres/barn";
import {
  harvestTally,
  settleHarvest,
  type HarvestCandidate,
  type HarvestSettlement,
} from "@/lib/stackacres/harvest";
import {
  stackacresUpkeepDay,
  stackacresUpkeepDue,
  stackacresUpkeepFee,
  upkeepState,
  type StackAcresUpkeepState,
} from "@/lib/stackacres/upkeep";
import { stackacresStockOwnableOutright, stackacresStockPrice } from "@/lib/stackacres/market";
import {
  STACKACRES_SECTORS,
  isSectorUnlocked,
  sectorLabel,
  unlockedPlotCount,
  unlockedSectors,
  type SectorId,
} from "@/lib/stackacres/sectors";
import { PEN_ZONE_IDS, type ZoneId } from "@/lib/stackacres/zones";
import { stockZone } from "@/lib/stackacres/world";
import {
  SPRINKLER_FULL,
  SPRINKLER_NOT_HERE,
  isSprinklerKind,
  isSprinklerSoilTile,
  sprinklerNeeds,
  sprinklerWateredSquares,
  sprinkledUnitIds,
  type Sprinkler,
} from "@/lib/stackacres/sprinklers";
import {
  PATH_FULL,
  PATH_IN_THE_WAY,
  PATH_NEEDS_STONE,
  PATH_NOT_HERE,
  isPathableMapTile,
  type PathPiece,
} from "@/lib/stackacres/cobblestone";
import { listStackAcresPaths, placeStackAcresPath as placePathRow, removeStackAcresPath as removePathRow } from "./stackacres-path-store";
import {
  listStackAcresSprinklers,
  placeStackAcresSprinkler as placeSprinklerRow,
  removeStackAcresSprinkler as removeSprinklerRow,
} from "./stackacres-sprinkler-store";
import { readStackAcresBatch } from "./stackacres-read-batch";
import {
  readStackAcresClockOffset,
  stackAcresClockFromBatchRow,
  writeStackAcresClockOffset,
} from "./stackacres-clock-store";
import {
  createSoilMap,
  nextFreeSoilSlot,
  planSoilGroupRelocation,
  soilSlotForTile,
  soilSlotOnTile,
  soilSlotTile,
  soilTileKey,
  type SoilMap,
  type SoilTile,
  type SoilTileCoord,
} from "@/lib/stackacres/soil";
import { FAR_FIELD_MAP_X } from "@/lib/stackacres/far-field-ground";
import { farFieldObstacleOnMapTile } from "@/lib/stackacres/far-field-obstacles";
import { isHoeableSoilTile, isWildSoilTile, mapToSoilTile, soilToMapTile } from "@/lib/stackacres/hoeable";
import {
  FENCE_FULL,
  FENCE_NEEDS_WOOD,
  FENCE_NOT_HERE,
  fenceKey,
  isFenceableMapTile,
  type FencePiece,
  henHomeMissing,
} from "@/lib/stackacres/fences";
import { herdAway, herdAwayLine, type HerdAway } from "@/lib/stackacres/herd-risk";
import {
  DOG_PLACEMENT_MESSAGES,
  GUARD_DOG_CAP,
  GUARD_DOG_COSTS,
  GUARD_DOG_GOLD,
  dogPlacementProblem,
  dogSquares,
  type GuardDog,
} from "@/lib/stackacres/guard-dog";
import {
  addStackAcresGuardDog as addGuardDogRow,
  listStackAcresGuardDogs,
  moveStackAcresGuardDog as moveGuardDogRow,
  stackAcresGuardDogFromBatchRow,
} from "./stackacres-guard-dog-store";
import { keepStackAcresHerd, nameStackAcresAnimal, pairStackAcresAnimals, welcomeStackAcresYoung, type StoredHerd } from "./stackacres-herd-book-store";
import { arrivalOf, herdBookView, keepHerd, readHerd, recordsOf, withLives } from "./stackacres-herd-book-service";
import {
  STACKACRES_EQUIPMENT_DEFS,
  HOE_NEEDED,
  HOE_ROW_NOT_STRAIGHT,
  HOE_ROW_TOO_LONG,
  hoeRowLength,
  isStackAcresBuyableEquipment,
  isStraightRow,
  type StackAcresBuyableEquipment,
  type StackAcresEquipment,
} from "@/lib/stackacres/hoes";
import { readStackAcresEquipment, recordStackAcresEquipment } from "./stackacres-equipment-store";
import { waterCapacity } from "@/lib/stackacres/water-can";
import { addStackAcresSkillXp, readStackAcresSkillXp } from "./stackacres-skill-store";
import { SKILL_XP, levelForXp, type SkillId, type SkillXp } from "@/lib/stackacres/skills";
import {
  deleteStackAcresHiredHand,
  insertStackAcresHiredHand,
  readStackAcresHiredHand,
  updateStackAcresHiredHand,
  type StoredHiredHand,
} from "./stackacres-hired-hand-store";
import {
  HERD_PLACEMENT_MESSAGES,
  herdKey,
  herdPlacementProblem,
  herdSquares,
  isHerdStock,
  isPlaced as isHerdPlaced,
} from "@/lib/stackacres/herd";
import { SETTLE_MAX, type HerdMove } from "@/lib/stackacres/herd-settle";
import {
  acreById,
  acreGate,
  acreGateMessage,
  acrePrice,
  acresView,
  boughtAcreCount,
  isAcreId,
  type OwnedAcre,
  type StackAcresAcresView,
} from "@/lib/stackacres/acres";
import {
  insertStackAcresAcre,
  listStackAcresAcres,
  stackAcresAcresFromBatchRows,
} from "./stackacres-acre-store";
import {
  listStackAcresFences,
  placeStackAcresFence as placeFenceRow,
  removeStackAcresFence as removeFenceRow,
  stackAcresFenceFromBatchRow,
} from "./stackacres-fence-store";
import {
  EMPIRE_BUILDINGS,
  PLACEMENT_MESSAGES,
  placementProblemForArea,
  isEmpireBuildingKind,
  isSoldIn,
  isPlaced,
  layoutFingerprint,
  type EmpireBuilding,
  type EmpireBuildingKind,
  type BuildingArea,
  type EmpireSnapshot,
} from "@/lib/stackacres/empire-buildings";
import { BUILDING_IN_THE_WAY, builtSquares, offLimitsGround, takenGround } from "@/lib/stackacres/building-ground";
import {
  listEmpireBuildings,
  pickUpEmpireBuilding as pickUpEmpireBuildingRow,
  placeEmpireBuilding as placeEmpireBuildingRow,
  stackAcresEmpireBuildingFromBatchRow,
} from "./stackacres-empire-building-store";
import { createGrocery, readGrocery, writeGrocery, stackAcresGroceryFromBatchRow } from "./stackacres-grocery-store";
import { createLounge, readLounge, writeLounge } from "./stackacres-lounge-store";
import { createRestaurant, readRestaurant, writeRestaurant } from "./stackacres-restaurant-store";
import {
  RESTAURANT_MAX_STAFF,
  priceFor,
  inService,
  newRestaurant,
  nextPaidOrder,
  restaurantTillPay,
  restaurantView,
  settleRestaurant,
  shiftInput,
  type RestaurantState,
  type RestaurantView,
} from "@/lib/stackacres/restaurant";
import {
  RESTAURANT_ARRANGE_MESSAGES,
  RESTAURANT_ITEMS,
  isRestaurantItemKind,
  restaurantLayoutProblem,
  withPiece,
  type RestaurantPlacement,
} from "@/lib/stackacres/restaurant-layout";
import { BAKED_DISHES, takeIngredients, type Venue, MENU_RULES, dishInputs, deliveryPrice, fridgeTotal, isDish, isIngredient, onMenu, type ShiftId } from "@/lib/stackacres/restaurant-menu";
import { BAKERY_LOCK_MS, bakeryOrder, bakeryResult, caseSize, recordBakeryVisit, type Recipe } from "@/lib/stackacres/bakery";
import { COOK_MIN_MS, MAX_PRESSES, cookScore } from "@/lib/stackacres/restaurant-cooking";
import { EMPLOYEE_PATIENCE, orderWage, SERVICE, YOU, advanceTicket, guestSpot, carriedPlate, cookSeed, isStaffRole, plateToPickUp, stationFree } from "@/lib/stackacres/restaurant-shift";
import {
  LOUNGE_FULL_OF_ENERGY,
  LOUNGE_LAST_ORDERS,
  LOUNGE_SNACKS_A_DAY,
  LOUNGE_PRICE,
  LOUNGE_SNACKS,
  freshLoungeTill,
  isLoungeMeal,
  isLoungeSnack,
  loungeSnackEnergy,
  loungeView,
  newLoungeState,
  readLoungeTill,
  settleLounge,
  type LoungeState,
  type LoungeView,
} from "@/lib/stackacres/lounge";
import { applicantsFor, hiringFee } from "@/lib/stackacres/grocery-crew";
import { freshTill, groceryRates, groceryStockBin, readTill, settleTill } from "@/lib/stackacres/grocery-economy";
import {
  ARRANGE_MESSAGES,
  GROCERY_ITEMS,
  isGroceryItemKind,
  layoutCapacity,
  layoutProblem,
  withItem,
  type GroceryPlacement,
} from "@/lib/stackacres/grocery-layout";
import { groceryFreeTakeOverEnabled, groceryOwnershipEnabled, groceryView, newGroceryState, noPostFor, type GroceryState, type GroceryView } from "@/lib/stackacres/grocery";
import { MARKET_PRICE, isLoanDown, loanTerms, payoff, splitTill } from "@/lib/stackacres/market-deal";
import { storePerson, type StorePerson } from "@/lib/stackacres-td/store-cast";
import { SOIL_DEFAULT_TIER } from "@/lib/stackacres/soil-tiers";
import { enrichedGrowthMultiplier, enrichesSoil, isSoilTileEnriched } from "@/lib/stackacres/soil-enrich";
import {
  listStackAcresSoilTiles,
  stackAcresSoilTileFromBatchRow,
  type StoredSoilTile,
  placeStackAcresSoilTile as placeSoilTileRow,
  removeStackAcresSoilTile as removeSoilTileRow,
  setStackAcresSoilTileEnriched,
  moveStackAcresSoilTiles as moveSoilTileGroupRow,
} from "./stackacres-soil-store";
import {
  adjustStackAcresSeedStock,
  readStackAcresSeedStock,
  stackAcresSeedStockFromBatchRows,
} from "./stackacres-seed-store";
import {
  GREENHOUSE_BUILD_GOLD,
  GREENHOUSE_SLOT_CAP,
  greenhouseBuildCheck,
  GREENHOUSE_GROWTH_MULTIPLIER,
  isGreenhouseStock,
} from "@/lib/stackacres/greenhouse";
import {
  GREENHOUSE_PROBLEM_MESSAGES,
  greenhouseCovers,
  greenhousePlacementProblem,
  greenhouseSiteKey,
  greenhouseSquares,
  type GreenhouseSite,
} from "@/lib/stackacres/greenhouse-site";
import {
  HIDDEN_ZONES,
  SECRET_ITEM_CATALOGUE,
  SECRET_ITEM_IDS,
  STACKACRES_DICE_BOOST_ARMED_KEY,
  effectiveCritChance,
  isHiddenZoneId,
  isSecretItemId,
  nextUpkeepPaidAfterDiceTrade,
  rollSecretDiscovery,
  secretZoneAttemptKey,
  type HiddenZoneId,
  type SecretItemId,
} from "@/lib/stackacres/secrets";
import {
  FRIENDSHIP_LADDER,
  FRIENDSHIP_NPCS,
  rungThresholdsFor,
  friendshipView,
  giftPoints,
  isNpcId,
  type KeepsakeId,
  type NpcId,
  type StackAcresFriendshipView,
} from "@/lib/stackacres/friendship";
import type { StoryEvent } from "@/lib/stackacres/story/events";
import type { FarmBoardView } from "@/lib/stackacres/farm-board";
import {
  claimFarmBoardReward,
  farmBoardFacts,
  farmBoardView,
  farmBoardsFromBatch,
  recordFarmBoardEvents,
  storeFarmBoardBeforeAction,
} from "./stackacres-farm-board-service";
import { isStoryItemId, type StoryItemId } from "@/lib/stackacres/story/items";
import { isQuestPlaceId } from "@/lib/stackacres/story/places";
import { questFlatObjectives } from "@/lib/stackacres/story/quests";
import {
  activeQuest,
  applyStoryEvent,
  applyTurnIn,
  meetTraveler,
  storyView,
  type StackAcresStoryView,
} from "@/lib/stackacres/story/state";
import { TRAVELER_CATALOGUE, isTravelerId, type TravelerId } from "@/lib/stackacres/story/travelers";
import type { PlayerProfile } from "@/lib/profile/types";
import { ArcadeRequestError, toArcadeErrorResponse } from "./arcade-request";
import {
  abandonStackAcresUnit,
  adjustStackAcresSecretLedger,
  recordStackAcresFlag,
  readStackAcresSecretLedgerQty,
  readStackAcresMemorySecretFlags,
  recordStackAcresCat,
  adjustStackAcresCapacity,
  adjustStackAcresFeed,
  eatStackAcresFood as eatStackAcresFoodRow,
  readStackAcresEnergy,
  stackAcresEnergyFromBatchRow,
  writeStackAcresEnergy,
  type StoredStackAcresEnergy,
  clearStackAcresMuck,
  readStackAcresToolTier,
  readStackAcresAxeLevel,
  upgradeStackAcresAxeLevel,
  upgradeStackAcresToolTier,
  readStackAcresCutters,
  recordStackAcresCutter,
  collectStackAcresUnit,
  countOccupiedStackAcresUnits,
  createStackAcresUnit,
  SoilSlotConflictError,
  feedStackAcresUnit,
  careStackAcresUnit,
  getStackAcresUnit,
  listStackAcresUnits,
  setStackAcresUnitPosition,
  markStackAcresDonated,
  readStackAcresCapacity,
  readStackAcresFeed,
  readStackAcresWater,
  adjustStackAcresWater,
  fillStackAcresWater,
  readStackAcresMuseum,
  raiseStackAcresUpkeep,
  takeStackAcresUpkeep,
  readStackAcresSectors,
  readStackAcresUpkeep,
  recordStackAcresHarvests,
  type StackAcresHarvestEntry,
  recordStackAcresSectorCleared,
  retireStackAcresUnit,
  waterStackAcresUnit,
  createStackAcresContract,
  createStackAcresMachine,
  collectStackAcresMachine,
  writeStackAcresSiloFeeds,
  collectStackAcresWheatPlot,
  listStackAcresAgingManifests,
  readStackAcresAgingManifest,
  listStackAcresMachines,
  listStackAcresWheatPlots,
  readStackAcresInfluence,
  readStackAcresInventory,
  readStackAcresOpenContract,
  listStackAcresFilledSupply,
  readStackAcresLastContractPassDay,
  passStackAcresContract as passStoredContract,
  adjustStackAcresInventory,
  startStackAcresMachine,
  processStackAcresRecipe,
  processStackAcresRecipeMulti,
  readStackAcresGreenhouse,
  buildStackAcresGreenhouseRow,
  readStackAcresCropFieldsUnlocked,
  recordStackAcresCropFieldsUnlocked,
  countGreenhouseStackAcresUnits,
  readStackAcresFriendship,
  giveStackAcresGift as giveStackAcresGift_store,
  readStackAcresStory,
  writeStackAcresStory,
  turnInStackAcresStory,
  stackAcresUnitFromBatchRow,
  stackAcresFeedFromBatchRow,
  stackAcresWaterFromBatchRow,
  stackAcresCapacityFromBatchRows,
  stackAcresSectorsFromBatchRows,
  stackAcresUpkeepFromBatchRow,
  stackAcresMuseumFromBatchRows,
  stackAcresToolTierFromBatchRow,
  stackAcresInventoryFromBatchRows,
  stackAcresOpenContractFromBatchRow,
  stackAcresInfluenceFromBatchRow,
  stackAcresSecretLedgerQtyFromBatchRows,
  stackAcresGreenhouseFromBatchRow,
  stackAcresCropFieldsUnlockedFromBatchRow,
  stackAcresCuttersFromBatchRows,
  stackAcresStoryFromBatchRow,
  stackAcresFriendshipFromBatchRows,
  wheatPlotFromRow,
  machineFromRow,
  vatManifestFromRow,
  getOrCreateStackAcresLandObstacle,
  listStackAcresLandObstacleStates,
  writeStackAcresLandObstacle,
  stackAcresLandObstacleStatesFromBatchRows,
  getOrCreateStackAcresWoodNode,
  commitStackAcresWoodSwingSpendingEnergy,
  creditStackAcresHarvest,
  listStackAcresWoodNodeStates,
  stackAcresWoodNodeStatesFromBatchRows,
  getOrCreateStackAcresForageNode,
  writeStackAcresForagePick,
  listStackAcresForageNodeStates,
  stackAcresForageNodeStatesFromBatchRows,
  stackAcresAxeLevelFromBatchRow,
  type StoredForageNode,
  type StoredWoodNode,
  type StoredStackAcresUnit,
  type StoredContract,
  type StoredWheatPlot,
  type StoredMachine,
  type StoredFriendshipRow,
  type StoredVatManifest,
  type StoredStoryRow,
} from "./stackacres-store";
import {
  claimStackAcresIntent,
  completeStackAcresIntent,
  releaseStackAcresIntent,
} from "./stackacres-intent-store";
import { bumpStackAcresRevision, readStackAcresRevision } from "./stackacres-revision-store";
import { HOMESTEAD_CAT_FLAG, HOMESTEAD_CAT_GOLD } from "@/lib/stackacres/pets";
import { CHAPTER_GOALS, chapterMadeKey, isChapterGoal, type ChapterGoal } from "@/lib/stackacres/chapters";
import {
  confirmGoldDebitLedgered,
  creditGoldByProfileLedgered,
  ensureProfile,
  spendConfirmedGoldByProfile,
  goldMovesSince,
  spendGoldByProfileLedgered,
  FARM_SAVE_GONE,
} from "./profile-store";
import {
  critBonusQuantity,
  nextToolTier,
  rollHarvestCrit,
  stackacresToolTierDef,
  toolUpgradePrice,
  type StackAcresToolTier,
} from "@/lib/stackacres/equipment";
import {
  isStackAcresBuyableCutter,
  stackacresCutterDef,
  type StackAcresBuyableCutter,
  type StackAcresCutter,
} from "@/lib/stackacres/cutters";
import {
  MACHINE_ITEM_CATALOGUE,
  machineItemLabel,
  machineItemNoun,
  type MachineRawItem,
} from "@/lib/stackacres/machine-items";
import { FISHING_BAIT_ITEM, type Bite } from "@/lib/stackacres/fishing";
import { EMPTY_FISH_LOG, catchNews, type FishLog } from "@/lib/stackacres/fish-log";
import { readStackAcresFishLog, recordStackAcresCatch } from "./stackacres-fish-log-store";
import { biteFor, settledHookedAt, type CastReport } from "./stackacres-fishing";
import {
  ENERGY_MAX,
  FISHING_CAST_ENERGY,
  HUNTING_STALK_ENERGY,
  TOO_TIRED_TO_HUNT,
  FOOD_ENERGY,
  TOO_TIRED_TO_FISH,
  applyEnergyDelta,
  energyAt,
  isFoodItem,
  restedEnergy,
  settleEnergy,
  type FoodItem,
  type StackAcresEnergyAnchor,
} from "@/lib/stackacres/energy";
import { NOT_SLEEPY, STACKACRES_DAY_MS, canSleepAt, gameDayAt, gameHourAt, growDayAt, offsetAfterSleep } from "@/lib/stackacres/clock";
import { communitySupplyFrom, INSTITUTION_LABELS, isInstitutionId, type CommunitySupply, type InstitutionId } from "@/lib/stackacres/institutions";
import { GYM_STATIONS, TOO_TIRED_TO_WORK_OUT, drainedEnergy, isGymStationId, workOutBlock, workOutBlockMessage, type GymStationId } from "@/lib/stackacres/fitness";
import { HOME_BLOCKS, isCityHome, type CityHome } from "@/lib/stackacres/housing";
import { purchaseCityHome, readCityHomes, settleCityRent } from "./stackacres-housing-store";
import {
  payStackAcresPayout,
  recordStackAcresPayout,
  settlePendingStackAcresPayouts,
  type PayoutReceipt,
  type PayoutRequest,
  type PayoutSource,
} from "./stackacres-payout-store";
import { payStackAcresSale, recordStackAcresSale, settlePendingStackAcresSales } from "./stackacres-sale-store";
import { SAVE_GONE_REASON } from "@/lib/stackacres/save-visit";
import { nextStage, repairBlock, repairBlockMessage, type RevivalStages } from "@/lib/stackacres/revival";
import { advanceStackAcresRevival, readStackAcresRevival } from "./stackacres-revival-store";
import { procure, settleGrocery, type OrderIntent } from "@/lib/stackacres/grocery-orders";
import { marketQuote } from "@/lib/stackacres/regional-supply";
import { cropStress, isRainyDay, rainyDaysAround } from "@/lib/stackacres/weather";
import {
  cropDaysOf,
  effectiveGrowDays,
  plantingDays,
  growsByDays,
  sownCrop,
  waterCrop,
  type CropDays,
} from "@/lib/stackacres/crop-days";
import type { StackAcresSupplyBusView } from "@/lib/stackacres/supply-bus";
import { loadSupplyBus, settleSupplyBuses, storeSupplyBusBeforeAction, supplyBusView, type BusFarm } from "./stackacres-supply-bus-service";
import { readRecentBuses } from "./stackacres-supply-bus-store";
import {
  HIRED_HAND_ALREADY,
  HIRED_HAND_BEDS_TO_HIRE,
  HIRED_HAND_CANT_PAY,
  HIRED_HAND_DAILY_WAGE,
  HIRED_HAND_NAME,
  HIRED_HAND_NOT_ENOUGH_BEDS,
  NO_HAND_CHORES,
  hiredHandChoresDue,
  hiredHandWageDue,
  pickHiredHandChores,
  type HiredHandChores,
  type HiredHandView,
} from "@/lib/stackacres/hired-hand";
import { isActiveStock } from "@/lib/stackacres/scope";
import { isUnbuiltCutter } from "@/lib/stackacres/unbuilt";
import { STRAW_SHORT, feedingToast, requiresBedding, servingBonus, servingOrder, type ServingSource } from "@/lib/stackacres/feeding";
import { planSiloFeeding, siloFeedsLeft, siloFeedsUsed } from "@/lib/stackacres/feed-silo";
import { isSeedUnlocked, seedLockedMessage } from "@/lib/stackacres/seed-unlocks";
import { SEED_SELLER_NAME, SEED_SELLER_WHERE } from "@/lib/stackacres/seed-seller";
import { TOWN_BUYERS, buyerTakes, isTownBuyer, townBuyerFor } from "@/lib/stackacres/town-buyers";
import { STARTER_CARROT_COUNT, STARTER_SEED_COUNT, STARTER_SEED_CROP, STARTER_SEEDS_LEDGER_KEY } from "@/lib/stackacres/starter-seeds";
import {
  harvestYield,
  RIFLE_HUNTING_LEVEL,
  WEAPON_LABELS,
  WEAPON_PRICES,
  rifleUnlocked,
  type HuntingWeapon,
  huntingXp,
  isBigGame,
  rollTrail,
  type ShotQuality,
} from "@/lib/stackacres/hunting";
import { HUNT_MIN_STALK_MS, arrowsProblem, resolveArrows, type Arrow, type ShotParams } from "@/lib/stackacres/hunt-shot";
import { FOUL_WORDS, MISS_WORDS, PART_WORDS } from "@/lib/stackacres/hunt-words";
import {
  HUNTING_TAG_PRICE,
  HUNTING_TAGS_PER_WEEK,
  afterBuyingTag,
  daysLeftInWeek,
  gameWeekOf,
  tagLimitMessage,
  tagsLeftIn,
} from "@/lib/stackacres/hunting-tags";
import type { HuntStarted, HuntView, ShotOutcome } from "@/lib/stackacres/hunt-types";
import { readStackAcresHunt, writeStackAcresHunt, type StoredHunt } from "./stackacres-hunt-store";
import { landTreeThickness } from "@/lib/stackacres/land-tree-thickness";
import { WOOD_NODE_IDS, isWoodNodeId, treeThickness, type WoodNodeId } from "@/lib/stackacres/tree-nodes";
import {
  CLEARING_GROUNDS,
  LAND_OBSTACLES,
  LAND_SWING_ENERGY,
  TOO_TIRED_TO_CLEAR,
  freshLandObstacleState,
  landClearingProgress,
  landObstacle,
  isClearableSector,
  landObstacleSnapshot,
  swingAtLandObstacle,
  landSwingDamage,
  type ClearingGround,
  type LandObstacleSnapshot,
  type LandObstacleState,
} from "@/lib/stackacres/land-clearing";
import { OVERGROWN_SQUARE, overgrownSoilTile, cropFieldObstacleKeys, cropFieldObstacleOnMapTile } from "@/lib/stackacres/crop-field-obstacles";
import {
  WOOD_HITS_TO_FELL,
  freshWoodNodeState,
  swingAtWoodNode,
  woodNodeSnapshot,
  type WoodNodeSnapshot,
  type WoodNodeState,
} from "@/lib/stackacres/wood";
import {
  AXE_LEVEL_DEFS,
  AXE_SWING_ENERGY,
  TOO_TIRED_TO_CHOP,
  nextAxeLevel,
  skilledAxeDamage,
  type AxeLevel,
  type AxePayment,
} from "@/lib/stackacres/axe";
import {
  FORAGE_NODE_IDS,
  forageNodeSnapshot,
  freshForageNodeState,
  forageEnergyGain,
  isForageNodeId,
  pickForageNode,
  type ForageNodeId,
  type ForageNodeSnapshot,
  type ForageNodeState,
} from "@/lib/stackacres/forage";
import {
  STONE_NODE_IDS,
  freshStoneNodeState,
  isStoneNodeId,
  stoneNodeSnapshot,
  swingAtStoneNode,
  type StoneNodeSnapshot,
} from "@/lib/stackacres/stone-nodes";
import { sowStackAcresCrop } from "./stackacres-sow-store";
import { inventoryQuantity, type StackAcresInventory } from "@/lib/stackacres/inventory";
import {
  WHEAT_YIELD_QUANTITY,
  isWheatPlotReady,
  toWheatPlotSnapshot,
  type StackAcresWheatPlotSnapshot,
} from "@/lib/stackacres/wheat-plot";
import {
  AUTO_START_MACHINES,
  MACHINE_CAP,
  MACHINE_CATALOGUE,
  canStartMachine,
  isMachineDone,
  isMachineKind,
  isRetiredMachine,
  toMachineSnapshot,
  type MachineKind,
  type StackAcresMachineSnapshot,
} from "@/lib/stackacres/machines";
import {
  AGING_TIERS,
  CELLAR_AGING_TIERS,
  toVatContainer,
  vatTierForElapsed,
  agedGoldValue,
  type AgingTier,
  type VatContainer,
} from "@/lib/stackacres/aging";
import {
  canFulfillContract,
  contractPassSpent,
  contractableItems,
  drawContract,
  drawFirstContract,
  type StackAcresContractRow,
} from "@/lib/stackacres/contracts";
import {
  RECIPE_CATALOGUE,
  isInstantRecipe,
  maxBatchesFor,
  isRecipeId,
  recipesForMachine,
  scaledInputs,
  type RecipeId,
} from "@/lib/stackacres/recipes";
import {
  isMachineItem,
  machineItemSellPrice,
  type MachineItemId,
  type MachineProcessedItem,
} from "@/lib/stackacres/machine-items";
import {
  evaluateStackAcresShopLock,
  stackacresShopLockRefusal,
  type StackAcresShopLock,
  type StackAcresShopProgress,
} from "@/lib/stackacres/shop-locks";
import { applyInfluenceDiscount } from "@/lib/stackacres/influence-tiers";

/**
 * Everything between a StackAcres request and the player's purse. Money rules every action keeps: 1. What pays
 * leaves first (Gold, goods, materials), and goes back once if the thing it paid for was not written. 2. Credit
 * only after a version-guarded write confirms; a lost race returns null and never pays. 3. A unit pays the yield
 * snapshotted when it was stocked, never a re-read of the catalogue. Harvests pay no Gold. Payouts write a receipt
 * in the step that empties their source, and the receipt is paid.
 */

export class StackAcresRequestError extends ArcadeRequestError<StackAcresRoundSnapshot> {
  readonly name = "StackAcresRequestError";
}

export interface StackAcresView {
  units: StackAcresUnitSnapshot[];
  /** Names, ages and bloodlines (lib/stackacres/bloodlines.ts). Null while there is no book to read. */
  herd: HerdBook | null;
  profile: PlayerProfile;
  feed: number;
  water: number;
  energy: StackAcresEnergyAnchor;
  rainy: boolean;
  rainyDays: number[];
  capacity: Partial<Record<StackAcresStock, number>>;
  sectors: SectorId[];
  upkeep: StackAcresUpkeepState;
  tool: StackAcresToolTier;
  axe: AxeLevel;
  cutters: StackAcresCutter[];
  wheatPlots: StackAcresWheatPlotSnapshot[];
  machines: (StackAcresMachineSnapshot & { canStart: boolean })[];
  inventory: StackAcresInventory;
  contract: StackAcresContractRow | null;
  community: CommunitySupply;
  revival: RevivalStages;
  cityHomes: CityHome[];
  rentDueMs: number | null;
  influence: number;
  secrets: { held: Partial<Record<SecretItemId, number>>; boostArmed: boolean };
  secretDonations: Record<SecretItemId, boolean>;
  greenhouse: GreenhouseSite | null;
  /** Set only by `readStackAcres`: an action's answer skips the read. */
  openingSeen?: boolean;
  cropFieldsUnlocked: boolean;
  sprinklers: Sprinkler[];
  paths: PathPiece[];
  soilTiles: SoilTile[];
  seedStock: SeedStock;
  friendship: Record<NpcId, StackAcresFriendshipView>;
  vat: VatContainer | null;
  cellar: VatContainer | null;
  farmBoard: FarmBoardView;
  supplyBus: StackAcresSupplyBusView | null;
  story: StackAcresStoryView;
  woodNodes: WoodNodeSnapshot[];
  stoneNodes: StoneNodeSnapshot[];
  forageNodes: ForageNodeSnapshot[];
  landObstacles: LandObstacleSnapshot[];
  fences: FencePiece[];
  acres: StackAcresAcresView;
  guardDogs: GuardDog[];
  ownsCat: boolean;
  made: ChapterGoal[];
  equipment: StackAcresEquipment[];
  hand: HiredHandView | null;
  skills: SkillXp;
  /** Every kind of fish landed, how many and the longest (lib/stackacres/fish-log.ts). */
  fishLog: FishLog;
  hunt: HuntView;
  clock: { offsetMs: number; serverNowMs: number; fresh: boolean };
  /** Higher than any response for an action that finished earlier, so the client can drop stale answers. */
  revision: number;
  empire: EmpireSnapshot;
  grocery: GroceryView | null;
  lounge: LoungeView;
  restaurant: RestaurantView;
  bakery: RestaurantView;
}

function sprinklableCrops(
  rows: readonly StoredStackAcresUnit[],
  soil: SoilMap,
): { unitId: string; tx: number; ty: number }[] {
  const crops: { unitId: string; tx: number; ty: number }[] = [];
  for (const row of rows) {
    if (row.status !== "working" || !STACKACRES_CATALOGUE[row.stock].needsWater || row.soilSlot === null) continue;
    const bed = soilSlotTile(soil, row.soilSlot);
    if (bed) crops.push({ unitId: row.id, tx: bed.tx, ty: bed.ty });
  }
  return crops;
}

function irrigatedUnitIdsOf(
  rows: readonly StoredStackAcresUnit[],
  sprinklers: readonly Sprinkler[],
  soil: SoilMap,
): ReadonlySet<string> {
  return sprinkledUnitIds(sprinklers, sprinklableCrops(rows, soil));
}

/**
 * Which of `rows` a sprinkler waters now. Every readiness and dryness check needs this, or a sprinkled crop reads
 * as dry: its `lastWateredAt` only moves when the layout changes.
 */
async function irrigatedUnitIdsFor(
  profileId: string,
  rows: readonly StoredStackAcresUnit[],
): Promise<ReadonlySet<string>> {
  const [sprinklers, purchasedSoil] = await Promise.all([
    listStackAcresSprinklers(profileId),
    listStackAcresSoilTiles(profileId),
  ]);
  return irrigatedUnitIdsOf(rows, sprinklers, soilMapFor(purchasedSoil));
}

/**
 * Marks every dry working crop in `stampIds` watered on `day`. `before` is the coverage before the change that
 * called this, so each crop is first settled the way it was actually watered. A lost version race is harmless: the
 * next stamp settles it.
 */
async function stampIrrigatedCrops(
  rows: readonly StoredStackAcresUnit[],
  stampIds: ReadonlySet<string>,
  before: ReadonlySet<string>,
  now: Date,
  day: number,
): Promise<void> {
  await Promise.all(
    rows
      .filter((row) => row.status === "working" && stampIds.has(row.id) && isStackAcresUnitDry(row, day, false))
      .map((row) => {
        const crop = cropDaysOf(row, day);
        if (!crop) return null;
        return waterStackAcresUnit(row, now, waterCrop(crop, day, before.has(row.id)));
      }),
  );
}

/** So a null `lastWateredAt` only ever means seed nobody has watered. */
async function waterIrrigatedCrops(profileId: string, now: Date): Promise<void> {
  const rows = await listStackAcresUnits(profileId);
  const covered = await irrigatedUnitIdsFor(profileId, rows);
  const day = await farmGrowDay(profileId, now);
  await stampIrrigatedCrops(rows, covered, covered, now, day);
  await waterRainyCrops(profileId, now, day);
}

/**
 * Rain waters every thirsty outdoor crop. Sprinkled crops are skipped: settling one as if it had no sprinkler
 * would take back days it has grown.
 */
async function waterRainyCrops(profileId: string, now: Date, day: number): Promise<void> {
  if (!isRainyDay(profileId, day)) return;
  const rows = await listStackAcresUnits(profileId);
  const covered = await irrigatedUnitIdsFor(profileId, rows);
  await Promise.all(
    rows
      .filter((row) => row.housedIn !== "greenhouse" && isStackAcresUnitDry(row, day, covered.has(row.id)))
      .map((row) => waterStackAcresUnit(row, now, waterClockFor(row, day))),
  );
}

function soilMapFor(purchased: readonly SoilTile[]): SoilMap {
  return createSoilMap([...purchased]);
}

function parseUnitId(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new StackAcresRequestError("Not a real unit.", 400);
  }
  return value;
}

interface StackAcresRoundSnapshot {
  units: StackAcresUnitSnapshot[];
  revision: number;
}

function farmComfort(machineKinds: readonly MachineKind[]): number {
  return barnComfort(machineKinds.includes("barn"));
}

async function barnComfortFor(profileId: string): Promise<number> {
  const machines = await listStackAcresMachines(profileId);
  return farmComfort(machines.map((machine) => machine.kind));
}

async function herdAwayFor(
  profileId: string,
  rows: readonly StoredStackAcresUnit[],
  now: Date,
  fences?: readonly FencePiece[],
  dogs?: readonly GuardDog[],
): Promise<Map<string, HerdAway>> {
  if (!rows.some(isHerdPlaced)) return new Map();
  const [pieces, guards] = await Promise.all([
    fences ?? listStackAcresFences(profileId),
    dogs ?? listStackAcresGuardDogs(profileId),
  ]);
  return herdAway(rows, new Set(pieces.map((piece) => herdKey(piece.tx, piece.ty))), now.getTime(), guards);
}

async function snapshots(profileId: string, now: Date): Promise<StackAcresRoundSnapshot> {
  // Revision before rows, so the number never claims more than the rows show.
  const revision = await readStackAcresRevision(profileId);
  const rows = await listStackAcresUnits(profileId);
  const day = await farmGrowDay(profileId, now);
  // Comfort is read here too, not just in `view`: a refusal's round repaints
  // the farm, and a Barn farm whose refusal round said an animal was hungry
  // while the next full view said it was not would flicker on every refusal.
  const [irrigatedUnitIds, comfort, away, herd] = await Promise.all([
    irrigatedUnitIdsFor(profileId, rows),
    barnComfortFor(profileId),
    herdAwayFor(profileId, rows, now),
    readHerd(profileId),
  ]);
  return { units: toStackAcresUnitSnapshots(withLives(rows, herd), now, day, irrigatedUnitIds, comfort, away), revision };
}

/** The farm's units with what the herd book says of each laid over them (./stackacres-herd-book-service.ts). */
async function rowsWithLives(profileId: string): Promise<StoredStackAcresUnit[]> {
  const [rows, herd] = await Promise.all([listStackAcresUnits(profileId), readHerd(profileId)]);
  return withLives(rows, herd);
}

async function animalNameOf(profileId: string, unit: StoredStackAcresUnit): Promise<string> {
  const herd = await readHerd(profileId);
  return unitName({ ...unit, life: withLives([unit], herd)[0].life });
}

/** A refusal carrying the farm as it stands, so the client can repaint. */
async function refusal(profileId: string, now: Date, message: string, status = 409): Promise<StackAcresRequestError> {
  return new StackAcresRequestError(message, status, { round: await snapshots(profileId, now) });
}

/** Adds the farm to a refusal thrown without one. Any other error passes through. */
async function withRound(profileId: string, now: Date, error: unknown): Promise<unknown> {
  return error instanceof StackAcresRequestError && !error.round
    ? refusal(profileId, now, error.message, error.status)
    : error;
}

function secretItemDonations(donated: readonly string[]): Record<SecretItemId, boolean> {
  return Object.fromEntries(
    SECRET_ITEM_IDS.map((itemId) => [itemId, donated.includes(itemId)]),
  ) as Record<SecretItemId, boolean>;
}

function toContractView(contract: StoredContract): StackAcresContractRow {
  return {
    id: contract.id,
    item: contract.item,
    quantity: contract.quantity,
    goldReward: contract.goldReward,
    influenceReward: contract.influenceReward,
    status: contract.status,
    createdAt: contract.createdAt,
  };
}

/**
 * The running action's revision, bumped at most once, after its write and before `view()` reads the farm back.
 * Bumped after the read, an older farm could carry the higher number and the client would paint it over the newer
 * one.
 */
interface RevisionScope {
  profileId: string;
  /** null once a bump has failed. */
  revision: Promise<number | null> | null;
  /** The action did its work and only has the farm left to read back, so it must not be run again. */
  finished: boolean;
}
const revisionScope = new AsyncLocalStorage<RevisionScope>();

function markActionFinished(): void {
  const scope = revisionScope.getStore();
  if (scope) scope.finished = true;
}

/** Never throws: the action's write has already landed by now, and a throw
 *  would release its intent key and let a retry run it a second time. */
function bumpRevisionOnce(scope: RevisionScope): Promise<number | null> {
  scope.revision ??= bumpStackAcresRevision(scope.profileId).catch((error: unknown) => {
    console.error("stackacres.revision_bump_failed", { profileId: scope.profileId, error });
    return null;
  });
  return scope.revision;
}

/** An atomic commit already bumped the revision in its own transaction; use that number instead of bumping again. */
function adoptCommittedRevision(revision: number | null): void {
  const scope = revisionScope.getStore();
  if (scope && revision !== null) scope.revision = Promise.resolve(revision);
}

/** The farm for an action that moved Gold: the profile is read again for the new balance. */
async function viewAfresh(token: string, now: Date): Promise<StackAcresView> {
  markActionFinished();
  return view(await ensureProfile(token), now);
}

/**
 * The whole farm. With Supabase the per-profile reads come from one batch RPC; memory mode reads each store. Both
 * fill the same locals. Keep new reads few: stackacres-read-budget.test.ts counts them.
 */
async function view(profile: PlayerProfile, now: Date): Promise<StackAcresView> {
  markActionFinished();
  const scope = revisionScope.getStore();
  const revision =
    (scope && scope.profileId === profile.id ? await bumpRevisionOnce(scope) : null) ?? 0;
  const day = stackacresExchangeDay(now);
  const supabase = adminClient();

  // Stone's three GLOBAL boulders (not per-profile; see
  // lib/server/stone-node-store.ts's own header) never come from the batch --
  // a global table has no profile id to key a batch RPC on -- so they are
  // kicked off up front alongside the batch fetch, and nothing here waits on
  // anything else. Everything else that used to ride alongside them (wood/forage/land-
  // obstacle/fences/axe/empire buildings/grocery) was folded into the batch
  // RPC by the Far Field migration (20260928232207); see that migration for
  // why. Drones ARE in the batch (its own `drones` key) -- the fallback slot
  // below only exists for the memory-mode fallback's own per-table reads
  // (which include their own `listDrones` call, last in that array); when a
  // batch is available this slot does nothing; `listDrones` must never be
  // called a second time here, or every live-Supabase view() pays for a
  // real, wasted extra round trip whose result nothing reads.
  // Equipment, sprinklers and skills are read on their own too: their tables are newer than the batch RPC.
  const [batch, fallback, equipment, storedHand, sprinklers, skills, paths, storedHunt, storedLounge, storedRestaurant, storedBakery, filledSupply, revival, housing, storedHerd, fishLog, recentBuses] = await Promise.all([
    supabase ? readStackAcresBatch(profile.id, day) : Promise.resolve(null),
    supabase
      ? Promise.resolve(null)
      : Promise.all([
          listStackAcresUnits(profile.id),
          readStackAcresFeed(profile.id),
          readStackAcresWater(profile.id),
          readStackAcresCapacity(profile.id),
          readStackAcresSectors(profile.id),
          readStackAcresUpkeep(profile.id, day),
          readStackAcresMuseum(profile.id),
          readStackAcresToolTier(profile.id),
          listStackAcresWheatPlots(profile.id),
          listStackAcresMachines(profile.id),
          readStackAcresInventory(profile.id),
          readStackAcresOpenContract(profile.id),
          readStackAcresInfluence(profile.id),
          readStackAcresMemorySecretFlags(profile.id, STACKACRES_DICE_BOOST_ARMED_KEY),
          // Nested so this stays a fixed-length tuple and keeps each position's type.
          Promise.all(SECRET_ITEM_IDS.map((itemId) => readStackAcresSecretLedgerQty(profile.id, itemId))),
          readStackAcresGreenhouse(profile.id),
          readStackAcresCropFieldsUnlocked(profile.id),
          listStackAcresSoilTiles(profile.id),
          readStackAcresSeedStock(profile.id),
          Promise.all(FRIENDSHIP_NPCS.map((npc) => readStackAcresFriendship(profile.id, npc))),
          listStackAcresAgingManifests(profile.id),
          readStackAcresCutters(profile.id),
          readStackAcresStory(profile.id),
          readStackAcresEnergy(profile.id),
          readStackAcresClockOffset(profile.id),
          listStackAcresWoodNodeStates(profile.id),
          listStackAcresForageNodeStates(profile.id),
          listStackAcresLandObstacleStates(profile.id),
          listStackAcresFences(profile.id),
          listStackAcresGuardDogs(profile.id),
          readStackAcresAxeLevel(profile.id),
          listEmpireBuildings(profile.id),
          groceryOwnershipEnabled() ? readGrocery(profile.id) : Promise.resolve(null),
          listStackAcresAcres(profile.id),
        ] as const),
    readStackAcresEquipment(profile.id),
    readStackAcresHiredHand(profile.id),
    listStackAcresSprinklers(profile.id),
    readStackAcresSkillXp(profile.id),
    listStackAcresPaths(profile.id),
    readStackAcresHunt(profile.id),
    readLounge(profile.id),
    readRestaurant(profile.id),
    readRestaurant(profile.id, "bakery"),
    listStackAcresFilledSupply(profile.id),
    readStackAcresRevival(profile.id),
    readCityHomes(profile.id),
    readHerd(profile.id),
    fishLogOrEmpty(profile.id),
    readRecentBuses(profile.id).catch((error: unknown) => {
      console.error("stackacres.supply_bus_view_failed", { profileId: profile.id, error });
      return null;
    }),
  ]);

  let rows: StoredStackAcresUnit[];
  let feed: number;
  let water: number;
  let capacity: Partial<Record<StackAcresStock, number>>;
  let cleared: SectorId[];
  let upkeepPaid: number;
  let donated: string[];
  let tool: StackAcresToolTier;
  let wheatRows: StoredWheatPlot[];
  let machineRows: StoredMachine[];
  let inventory: StackAcresInventory;
  let contract: StoredContract | null;
  let influence: number;
  let boostArmedQty: number;
  let catQty: number;
  let made: ChapterGoal[];
  let heldQtys: number[];
  let greenhouse: GreenhouseSite | null;
  let cropFieldsUnlocked: boolean;
  let soilTiles: StoredSoilTile[];
  let seedStock: SeedStock;
  let storedFriendships: StoredFriendshipRow[];
  let agingManifests: StoredVatManifest[];
  let cutters: StackAcresCutter[];
  let storedStory: StoredStoryRow;
  let storedEnergy: StoredStackAcresEnergy | null;
  let clockOffset: number;
  let woodNodeStates: Record<WoodNodeId, WoodNodeState>;
  let forageNodeStates: Partial<Record<ForageNodeId, ForageNodeState>>;
  let landObstacleStates: Record<string, LandObstacleState>;
  let fences: FencePiece[];
  let guardDogs: GuardDog[];
  let axe: AxeLevel;
  let empireBuildings: EmpireBuilding[];
  let groceryState: GroceryState | null;
  let ownedAcres: OwnedAcre[];

  if (batch) {
    rows = batch.units.map(stackAcresUnitFromBatchRow);
    feed = stackAcresFeedFromBatchRow(batch.feed);
    water = stackAcresWaterFromBatchRow(batch.water, waterCapacity(equipment));
    capacity = stackAcresCapacityFromBatchRows(batch.capacity);
    cleared = stackAcresSectorsFromBatchRows(batch.sectors);
    upkeepPaid = stackAcresUpkeepFromBatchRow(batch.upkeep);
    donated = stackAcresMuseumFromBatchRows(batch.museum);
    tool = stackAcresToolTierFromBatchRow(batch.tool);
    wheatRows = batch.wheat_plots.map(wheatPlotFromRow);
    machineRows = batch.machines.map(machineFromRow);
    inventory = stackAcresInventoryFromBatchRows(batch.inventory);
    contract = stackAcresOpenContractFromBatchRow(batch.contract);
    influence = stackAcresInfluenceFromBatchRow(batch.influence);
    const ledgerQty = (key: string) => stackAcresSecretLedgerQtyFromBatchRows(batch.secret_ledger, key);
    boostArmedQty = ledgerQty(STACKACRES_DICE_BOOST_ARMED_KEY);
    catQty = ledgerQty(HOMESTEAD_CAT_FLAG);
    made = CHAPTER_GOALS.filter((goal) => ledgerQty(chapterMadeKey(goal)) > 0);
    heldQtys = SECRET_ITEM_IDS.map(ledgerQty);
    greenhouse = stackAcresGreenhouseFromBatchRow(batch.greenhouse);
    cropFieldsUnlocked = stackAcresCropFieldsUnlockedFromBatchRow(batch.crop_fields);
    soilTiles = batch.soil_tiles.map(stackAcresSoilTileFromBatchRow);
    seedStock = stackAcresSeedStockFromBatchRows(batch.seed_stock);
    storedFriendships = FRIENDSHIP_NPCS.map((npc) => stackAcresFriendshipFromBatchRows(batch.friendship, npc));
    agingManifests = batch.aging_manifests.map(vatManifestFromRow);
    cutters = stackAcresCuttersFromBatchRows(batch.cutters);
    storedStory = stackAcresStoryFromBatchRow(batch.story);
    storedEnergy = stackAcresEnergyFromBatchRow(batch.energy ?? null);
    clockOffset = stackAcresClockFromBatchRow(batch.clock ?? null);
    woodNodeStates = stackAcresWoodNodeStatesFromBatchRows(batch.wood_nodes ?? []);
    forageNodeStates = stackAcresForageNodeStatesFromBatchRows(batch.forage_nodes ?? []);
    landObstacleStates = stackAcresLandObstacleStatesFromBatchRows(batch.land_obstacles ?? []);
    fences = (batch.fences ?? []).map(stackAcresFenceFromBatchRow);
    guardDogs = (batch.guard_dogs ?? []).map(stackAcresGuardDogFromBatchRow);
    axe = stackAcresAxeLevelFromBatchRow(batch.axe ?? null);
    empireBuildings = (batch.empire_buildings ?? []).flatMap((row) => stackAcresEmpireBuildingFromBatchRow(row) ?? []);
    groceryState = groceryOwnershipEnabled() ? stackAcresGroceryFromBatchRow(batch.grocery ?? null) : null;
    ownedAcres = stackAcresAcresFromBatchRows(batch.acres ?? []);
  } else {
    if (!fallback) throw new Error("Could not read the farm.");
    [
      rows,
      feed,
      water,
      capacity,
      cleared,
      upkeepPaid,
      donated,
      tool,
      wheatRows,
      machineRows,
      inventory,
      contract,
      influence,
      [boostArmedQty, catQty],
      heldQtys,
      greenhouse,
      cropFieldsUnlocked,
      soilTiles,
      seedStock,
      storedFriendships,
      agingManifests,
      cutters,
      storedStory,
      storedEnergy,
      clockOffset,
      woodNodeStates,
      forageNodeStates,
      landObstacleStates,
      fences,
      guardDogs,
      axe,
      empireBuildings,
      groceryState,
      ownedAcres,
    ] = fallback;
    const madeQtys = await Promise.all(CHAPTER_GOALS.map((goal) => readStackAcresSecretLedgerQty(profile.id, chapterMadeKey(goal))));
    made = CHAPTER_GOALS.filter((_, index) => madeQtys[index] > 0);
    // Memory mode read the can before the shed was known, and a farm with no row yet starts full whatever it holds.
    water = await readStackAcresWater(profile.id, waterCapacity(equipment));
  }

  const secretDonations = secretItemDonations(donated);
  const held: Partial<Record<SecretItemId, number>> = {};
  SECRET_ITEM_IDS.forEach((itemId, index) => {
    if (heldQtys[index] > 0) held[itemId] = heldQtys[index];
  });

  const irrigatedUnitIds = irrigatedUnitIdsOf(rows, sprinklers, soilMapFor(soilTiles));
  const friendship = {} as Record<NpcId, StackAcresFriendshipView>;
  FRIENDSHIP_NPCS.forEach((npc, index) => {
    friendship[npc] = friendshipView(npc, storedFriendships[index], now);
  });
  const comfort = farmComfort(machineRows.map((row) => row.kind));
  const growDay = growDayAt(now.getTime(), clockOffset);
  // Only an action keeps the book: looking at a farm is not a day spent on it.
  const herd = scope && scope.profileId === profile.id ? await keepHerd(profile.id, storedHerd, rows, growDay) : storedHerd;
  const units = toStackAcresUnitSnapshots(
    withLives(rows, herd),
    now,
    growDay,
    irrigatedUnitIds,
    comfort,
    await herdAwayFor(profile.id, rows, now, fences, guardDogs),
  );
  const sectors = unlockedSectors(cleared, units);
  const agingContainer = (kind: "vat" | "cellar", tiers: readonly AgingTier[]): VatContainer | null => {
    const machine = machineRows.find((candidate) => candidate.kind === kind);
    if (!machine) return null;
    const manifest = agingManifests.find((candidate) => candidate.machineId === machine.id) ?? null;
    return toVatContainer(machine, manifest, now, tiers);
  };
  const vat = agingContainer("vat", AGING_TIERS);
  const cellar = agingContainer("cellar", CELLAR_AGING_TIERS);
  const settledEnergy = settleEnergy(storedEnergy, now);
  // Shown only: a read never stores a board.
  const farmBoard = await farmBoardView(
    profile.id,
    farmBoardFacts(
      units.map((unit) => unit.stock),
      seedStock,
      machineRows.map((row) => row.kind),
    ),
    now,
    batch ? farmBoardsFromBatch(batch.farm_board_daily, batch.farm_board_weekly) : undefined,
  );
  const busFarm = busFarmOf(units.map((unit) => unit.stock), machineRows.map((row) => row.kind), skills.hunting > 0);
  const supplyBus = recentBuses && supplyBusView(profile.id, recentBuses, busFarm, inventory, clockOffset, now, groceryState !== null);
  return {
    units,
    herd: herdBookView(herd, rows),
    profile,
    feed,
    water,
    energy: settledEnergy,
    rainy: isRainyDay(profile.id, growDayAt(now.getTime(), clockOffset)),
    rainyDays: rainyDaysAround(profile.id, growDayAt(now.getTime(), clockOffset)),
    capacity,
    sectors,
    // Reported, never charged: a read must not move a purse.
    upkeep: upkeepState(unlockedPlotCount(sectors, capacity, cropFieldsUnlocked), upkeepPaid, boughtAcreCount(ownedAcres)),
    tool,
    axe,
    cutters,
    wheatPlots: wheatRows.map((row) => toWheatPlotSnapshot(row, now)),
    machines: machineRows.map((row) => ({
      ...toMachineSnapshot(row, now),
      canStart: row.status === "idle" && canStartMachine(inventory, row.kind),
    })),
    inventory,
    contract: contract ? toContractView(contract) : null,
    community: communitySupplyFrom(filledSupply),
    revival,
    ...housing,
    influence,
    secrets: { held, boostArmed: boostArmedQty >= 1 },
    secretDonations,
    greenhouse,
    cropFieldsUnlocked,
    sprinklers,
    paths,
    soilTiles,
    seedStock,
    friendship,
    vat,
    cellar,
    farmBoard,
    supplyBus,
    story: storyView(
      storedStory.story,
      { sectors, influence, greenhouseBuilt: greenhouse !== null, cropFieldsUnlocked },
      inventory,
      {
        tool,
        sectorsCleared: cleared.length,
        soilBeds: soilTiles.length,
      },
      friendshipPointsByNpc(friendship),
    ),
    woodNodes: WOOD_NODE_IDS.map((id) => woodNodeSnapshot(id, woodNodeStates[id] ?? freshWoodNodeState(), now)),
    stoneNodes: STONE_NODE_IDS.map((id) => stoneNodeSnapshot(id, landObstacleStates[id] ?? freshStoneNodeState(), now)),
    forageNodes: FORAGE_NODE_IDS.map((id) =>
      forageNodeSnapshot(id, forageNodeStates[id] ?? freshForageNodeState(), now),
    ),
    landObstacles: CLEARING_GROUNDS.flatMap((ground) =>
      LAND_OBSTACLES[ground].map((obstacle) =>
        landObstacleSnapshot(obstacle, landObstacleStates[obstacle.id] ?? freshLandObstacleState(obstacle.kind)),
      ),
    ),
    fences,
    acres: acresView(ownedAcres),
    guardDogs,
    ownsCat: catQty > 0,
    made,
    equipment,
    hand: storedHand ? handView(storedHand) : null,
    skills,
    fishLog,
    hunt: huntView(storedHunt, gameDayAt(now.getTime(), clockOffset), now),
    clock: { offsetMs: clockOffset, serverNowMs: now.getTime(), fresh: clockOffset === 0 && !storedHand },
    revision,
    empire: {
      wood: inventory.wood ?? 0,
      straw: inventory.straw ?? 0,
      wheat: inventory.wheat ?? 0,
      workers: groceryState?.staff.length ?? 0,
      buildings: empireBuildings,
    },
    grocery: groceryOwnershipEnabled() ? groceryView(groceryState, profile.id, now, [...workersAt(storedRestaurant), ...workersAt(storedBakery)], growDayAt(now.getTime(), clockOffset), clockOffset) : null,
    lounge: loungeView(storedLounge, now),
    restaurant: restaurantView(storedRestaurant, [...(groceryState?.staff ?? []), ...workersAt(storedBakery)], profile.id, now, clockOffset),
    bakery: restaurantView(storedBakery, [...(groceryState?.staff ?? []), ...workersAt(storedRestaurant)], profile.id, now, clockOffset, "bakery"),
  };
}

/** Nothing else would put these goods right, so it tries three times. */
async function threeTries<T>(run: () => Promise<T>, failed: (attempt: number, error: unknown) => void): Promise<T | null> {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      failed(attempt, error);
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 150));
    }
  }
  return null;
}

const SIDE_BY_SIDE = 8;

/**
 * Runs a guarded write for each entry, a few at a time: one after another, a full field was a database wait per crop.
 * One failure doesn't stop the rest. It throws only when something failed and nothing `took`.
 */
async function sideBySide<T, R>(
  entries: readonly T[],
  write: (entry: T) => Promise<R>,
  took: (result: R) => boolean,
  failed: (entry: T, error: unknown) => void,
): Promise<{ entry: T; result: R | null }[]> {
  const done: { entry: T; result: R | null }[] = [];
  const errors: unknown[] = [];
  for (let from = 0; from < entries.length; from += SIDE_BY_SIDE) {
    const batch = entries.slice(from, from + SIDE_BY_SIDE);
    const answers = await Promise.allSettled(batch.map((entry) => write(entry)));
    answers.forEach((answer, i) => {
      if (answer.status === "rejected") {
        errors.push(answer.reason);
        failed(batch[i], answer.reason);
      }
      done.push({ entry: batch[i], result: answer.status === "fulfilled" ? answer.value : null });
    });
  }
  if (errors.length > 0 && !done.some(({ result }) => result !== null && took(result))) throw errors[0];
  return done;
}

/** Puts goods back after an action failed. Never throws, and one failure does not stop the rest. */
async function returnItems(
  profileId: string,
  items: readonly { readonly item: MachineItemId; readonly quantity: number }[],
): Promise<void> {
  for (const { item, quantity } of items) {
    await threeTries(
      () => adjustStackAcresInventory(profileId, item, quantity),
      (attempt, error) => console.error("stackacres.item_refund_failed", { profileId, item, quantity, attempt, error }),
    );
  }
}

/**
 * After a step that was already paid for in goods failed. A save can land and only its answer be lost, and giving
 * the goods back then would double them: if it was saved anyway this returns, otherwise it undoes and throws.
 */
async function undoUnlessSaved(error: unknown, saved: () => Promise<boolean>, undo: () => Promise<unknown>): Promise<void> {
  if (!(error instanceof StackAcresRequestError) && (await saved().catch(() => false))) return;
  await undo().catch((failed: unknown) => console.error("stackacres.undo_failed", { failed }));
  throw error;
}

/**
 * Shelves goods whose source is already used up: a cleared bed, a finished machine. All of them land or none do, so
 * it tries three times. Null when it never worked, with the goods logged for a manual credit.
 */
async function creditGoods(
  profileId: string,
  credits: readonly { readonly item: MachineItemId; readonly quantity: number }[],
): Promise<number | null> {
  return threeTries(
    () => creditStackAcresHarvest(profileId, credits),
    (attempt, error) => console.error("stackacres.harvest_credit_failed", { profileId, credits, attempt, error }),
  );
}

type Shelf = Partial<Record<MachineItemId, number>>;

/** Fills a shelf, and can tell afterwards whether that was saved. The version rules out goods that were there before. */
function shelfFill(item: MachineItemId, quantity: number, read: () => Promise<{ version: number; shelf: Shelf } | null>) {
  let from = Number.POSITIVE_INFINITY;
  let to = 0;
  return {
    fill: (version: number, shelf: Shelf): Shelf => {
      from = version;
      to = (shelf[item] ?? 0) + quantity;
      return { ...shelf, [item]: to };
    },
    saved: async (): Promise<boolean> => {
      const now = await read();
      return now !== null && now.version > from && (now.shelf[item] ?? 0) >= to;
    },
  };
}

/**
 * For a ledger key built from farm state. Deleting slot 1 keeps the profile id and restarts that state, but the
 * ledger keeps every old key, so without the generation the new farm's payout or charge reads as already made.
 */
function ledgerScope(farmProfileId: string): string {
  const generation = currentStackAcresSaveSlot()?.generation;
  return generation ? `${farmProfileId}:${generation}` : farmProfileId;
}

/** Finishes any sale or payout an earlier request recorded but could not pay. Never blocks the action. */
async function finishPendingPayments(farmProfileId: string): Promise<void> {
  for (const settle of [settlePendingStackAcresSales, settlePendingStackAcresPayouts]) {
    await settle(farmProfileId).catch((error: unknown) => console.error("stackacres.pending_payments_failed", { farmProfileId, error }));
  }
}

/** Empties a source and writes the receipt for it. Null when another request got there first. */
async function recordPayout(
  farmProfileId: string,
  now: Date,
  payout: Pick<PayoutRequest, "kind" | "source" | "gross" | "fee">,
): Promise<PayoutReceipt | null> {
  const record = await recordStackAcresPayout({ ...payout, farmProfileId, now, day: stackacresUpkeepDay(now) });
  if (record.kind === "stale") {
    throw new ArcadeRequestError<never, typeof SAVE_GONE_REASON>(FARM_SAVE_GONE, 409, { reason: SAVE_GONE_REASON });
  }
  if (record.kind === "short") {
    throw await refusal(farmProfileId, now, "Not enough on hand.");
  }
  return "receipt" in record ? record.receipt : null;
}

/** A till's write: the same version-guarded save, with the receipt written alongside it. */
function tillPayout<State>(now: Date, kind: string, type: "lounge" | "grocery" | "restaurant", pay: () => number) {
  let written: PayoutReceipt | null = null;
  return {
    write: async (profileId: string, version: number, next: Omit<State, "version">): Promise<boolean> => {
      const source = { type, version, next } as unknown as PayoutSource;
      written = await recordPayout(profileId, now, { kind, source, gross: pay(), fee: 0 });
      return written !== null;
    },
    receipt: (): PayoutReceipt => {
      if (!written) throw new Error("The till was emptied without a receipt.");
      return written;
    },
  };
}

const PAYOUT_OWED = "Your payout is saved and will be paid shortly.";

/** Pays a receipt now. If it can't, the receipt stays owed and is paid later, so nothing is lost. */
async function payReceipt(receipt: PayoutReceipt, walletProfileId: string): Promise<void> {
  try {
    await payStackAcresPayout(receipt, walletProfileId);
  } catch (error) {
    // 500, not 503: resending would find the source already empty.
    console.error("stackacres.payout_unfinished", { receipt: receipt.id, error });
    throw new StackAcresRequestError(PAYOUT_OWED, 500);
  }
}

/**
 * Credited under the spend's own correlation id, so it lands once and the nightly orphan sweep
 * (reconcileOrphanedGoldDebits) sees the debit as settled instead of refunding it again.
 */
async function refundGoldLedgered(profileId: string, gold: number, spent: string): Promise<void> {
  if (gold <= 0) return;
  // Safe to repeat: the ledger pays one refund per purchase. If all three fail, the nightly sweep pays it.
  await threeTries(
    () => creditGoldByProfileLedgered(profileId, gold, spent, "stackacres_refund"),
    (attempt, error) => console.error("stackacres.refund_failed", { profileId, gold, spent, attempt, error }),
  );
}

/** Without this the nightly orphan sweep treats the debit as stranded and hands the Gold back. */
async function confirmGoldSpent(spent: string): Promise<void> {
  await confirmGoldDebitLedgered(spent)
    .catch(() => confirmGoldDebitLedgered(spent))
    .catch((error) => console.error("stackacres.confirm_failed", { spent, error }));
}

interface FarmPurchase {
  gold: number;
  /** The ledger's name for it. */
  reason: string;
  /** What a player who can't afford it is told. */
  short: string;
  /** Throws if the change didn't happen. */
  change: () => Promise<unknown>;
  /**
   * Asked when `change` failed without an answer: was it made anyway? Null means nobody can tell, and then the Gold
   * stays spent, because refunding could hand the thing out free.
   */
  landed: () => Promise<boolean | null>;
  /** Hands back whatever else was already taken for it. */
  giveBack?: () => Promise<void>;
}

/**
 * Every farm purchase: takes the Gold, makes the change it pays for, and returns the Gold once if the change isn't
 * made. A purchase cut off part way is refunded by the nightly sweep.
 */
async function payForChange(profileId: string, now: Date, purchase: FarmPurchase): Promise<void> {
  const { gold, reason, short, change, landed, giveBack } = purchase;
  const spent = `${reason}:${profileId}:${randomUUID()}`;
  try {
    const paid = await spendGoldByProfileLedgered(profileId, gold, spent, reason);
    if (!paid.success) throw await refusal(profileId, now, short, 400);
  } catch (error) {
    await giveBack?.();
    throw error;
  }
  try {
    await change();
  } catch (error) {
    const made = error instanceof StackAcresRequestError ? false : await landed().catch(() => false);
    if (made === false) {
      await refundGoldLedgered(profileId, gold, spent);
      await giveBack?.();
      throw await withRound(profileId, now, error);
    }
    if (made === null) {
      markActionFinished();
      await confirmGoldSpent(spent);
      throw new StackAcresRequestError("Couldn't confirm that went through. Reload to see where it stands.", 503);
    }
  }
  markActionFinished();
  await confirmGoldSpent(spent);
}

/**
 * Picks the bed a crop will stand in. Read-only. `tile` is the bed the player tapped; if it is taken, falls back
 * to the lowest free slot unless `exact`. The slot is the bed's own `order`, so it survives other beds moving.
 */
async function assignSoilSlot(
  profileId: string,
  stock: StackAcresStock,
  inGreenhouse: boolean,
  tile: SoilTileCoord | null = null,
  /** Only the named bed: never fall back to another free one. */
  exact = false,
): Promise<{ slot: number | null; growthMultiplier: number; enriched: boolean }> {
  const plain = { slot: null, growthMultiplier: 1, enriched: false };
  if (inGreenhouse) return plain;
  if (!(STACKACRES_CROPS as readonly string[]).includes(stock)) return plain;

  const [purchased, units] = await Promise.all([
    listStackAcresSoilTiles(profileId),
    listStackAcresUnits(profileId),
  ]);
  const soil = soilMapFor(purchased);
  const taken = units
    .map((unit) => unit.soilSlot)
    .filter((slot): slot is number => slot !== null);

  let slot: number | null = null;
  if (tile) {
    const tapped = soilSlotForTile(soil, tile.tx, tile.ty);
    if (tapped !== null && !taken.includes(tapped)) slot = tapped;
  }
  if (slot === null && !exact) slot = nextFreeSoilSlot(soil, taken);
  if (slot === null) return plain;
  const tileRow = soilSlotTile(soil, slot);
  if (!tileRow) return plain;

  const enriched = isSoilTileEnriched(tileRow);
  return {
    slot,
    growthMultiplier: enrichedGrowthMultiplier(enriched),
    enriched,
  };
}

async function builtMachineKinds(profileId: string): Promise<Set<MachineKind>> {
  return new Set((await listStackAcresMachines(profileId)).map((machine) => machine.kind));
}

/** Never throws: the crop is already planted, and a failed flag write must not undo that. */
async function spendSoilEnrichment(profileId: string, slot: number | null, enriched: boolean): Promise<void> {
  if (!enriched || slot === null) return;
  await setStackAcresSoilTileEnriched(profileId, slot, false).catch((error: unknown) => {
    console.error("stackacres.soil_enrich_spend_failed", { profileId, slot, error });
  });
}

/** Never throws: the harvest has settled and must still be credited. */
async function markSoilEnriched(profileId: string, slot: number): Promise<void> {
  await setStackAcresSoilTileEnriched(profileId, slot, true).catch((error: unknown) => {
    console.error("stackacres.soil_enrich_mark_failed", { profileId, slot, error });
  });
}

export type StackAcresActionResult = StackAcresView & {
  harvest?: unknown;
  groceryPaid?: number;
  groceryToLoan?: number;
  loungePaid?: number;
  restaurantPaid?: number;
  cooked?: { score: number };
  shipped?: StackAcresShipment;
  discovery?: unknown;
  gift?: {
    npc: NpcId;
    points: number;
    outcome: "gifted" | "already-gifted-today" | "insufficient-item";
    grantedKeepsake: KeepsakeId | null;
  };
  vatCollected?: {
    quantity: number;
    tier: 1 | 2 | 3;
    stars: 1 | 2 | 3;
    multiplier: number;
    gold: number;
  };
  landCleared?: {
    obstacleId: string;
    ground: ClearingGround;
    item: MachineRawItem | null;
    quantity: number;
    cleared: boolean;
    sectorOpened: boolean;
  } | null;
  fishCaught?: Bite & { news: "new" | "record" | null };
  fed?: { toast: string };
  cared?: {
    unitId: string;
    name: string;
    streak: number;
    bonus: number;
    gift: { servings: number; line: string } | null;
  };
  /** Set by `nameStackAcresAnimalFor`: what the animal is called now. */
  named?: { unitId: string; name: string };
  /** Set by `pairStackAcresAnimalsFor`: who was paired, and the farm days until their young one is due. */
  paired?: { unitId: string; withId: string; names: [string, string]; days: number };
  /** Set by `welcomeStackAcresYoungFor`: the new arrival. */
  born?: { unitId: string; parentId: string };
  /** Set by `settleStackAcresHerd`: who was settled, how many of them that was today's visit for, and Ray's gift if it earned one. */
  herdSettled?: { unitIds: string[]; tended: number; gift: { servings: number; line: string } | null };
  /** Set by `startStackAcresHunt` to the animal the woods turned up. The
   *  browser plays the stalk against exactly this and nothing else. */
  huntStarted?: HuntStarted;
  shot?: ShotOutcome;
  boughtTag?: true;
  boughtWeapon?: HuntingWeapon;
  woodChopped?: { nodeId: WoodNodeId; quantity: number; felled: boolean } | null;
  stoneMined?: { landed: boolean; broke: boolean; amount: number };
  workedOut?: { station: GymStationId; xp: number; level: number; leveledUp: boolean };
  foraged?: { nodeId: ForageNodeId; berries: number; energy: number } | null;
  storyResult?: {
    traveler: TravelerId;
    outcome: "met" | "already-met" | "advanced" | "completed" | "reward-required" | "quest-locked";
    granted: readonly StoryItemId[];
    seeds?: { crop: StackAcresCrop; quantity: number };
  };
};

/**
 * Every key a view carries. A full Record, so a new view field does not compile until listed here and can never be
 * stored in a replay.
 */
const VIEW_KEYS: ReadonlySet<string> = new Set(
  Object.keys({
    units: true,
    herd: true,
    profile: true,
    feed: true,
    water: true,
    energy: true,
    rainy: true,
    rainyDays: true,
    capacity: true,
    sectors: true,
    upkeep: true,
    tool: true,
    axe: true,
    cutters: true,
    wheatPlots: true,
    machines: true,
    inventory: true,
    contract: true,
    community: true,
    revival: true,
    cityHomes: true,
    rentDueMs: true,
    influence: true,
    secrets: true,
    secretDonations: true,
    greenhouse: true,
    cropFieldsUnlocked: true,
    sprinklers: true,
    paths: true,
    soilTiles: true,
    seedStock: true,
    friendship: true,
    vat: true,
    cellar: true,
    farmBoard: true,
    supplyBus: true,
    story: true,
    woodNodes: true,
    stoneNodes: true,
    forageNodes: true,
    landObstacles: true,
    fences: true,
    acres: true,
    guardDogs: true,
    ownsCat: true,
    made: true,
    equipment: true,
    hand: true,
    skills: true,
    fishLog: true,
    hunt: true,
    clock: true,
    revision: true,
    empire: true,
    grocery: true,
    lounge: true,
    restaurant: true,
    bakery: true,
    openingSeen: true,
  } satisfies Record<keyof StackAcresView, true>),
);

/** What a duplicate has to be told again: the action's own answer, never the view, which is read fresh. */
function replayDelta(result: StackAcresActionResult): Record<string, unknown> | null {
  const delta = Object.fromEntries(
    Object.entries(result).filter(([key, value]) => !VIEW_KEYS.has(key) && value !== undefined),
  );
  return Object.keys(delta).length > 0 ? delta : null;
}

/**
 * Runs one action at most once per intent key. A duplicate is never refused: it gets a fresh view plus the first
 * run's recorded answer, or just the view while the first is still running. A throw releases the claim so the next
 * press is a real attempt, unless the work was already done. Requests without a key (older clients) run unguarded.
 */
export async function runStackAcresAction(
  token: string,
  key: string | null,
  action: string,
  run: (profileId: string) => Promise<StackAcresActionResult>,
  now = new Date(),
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);

  const scope: RevisionScope = { profileId: profile.id, revision: null, finished: false };
  // Covers an action that never read the farm back; `view()` bumps otherwise.
  const bumped = async (): Promise<StackAcresActionResult> => {
    const result = await revisionScope.run(scope, () => run(profile.id)).catch((error: unknown) => {
      if (!scope.finished || error instanceof StackAcresRequestError) throw error;
      console.error("stackacres.read_back_failed", { profileId: profile.id, action, error });
      // 503 because the client resends it with the same key, and the replay reads the farm instead of acting again.
      throw new StackAcresRequestError("That worked, but the farm is slow to answer. Give it a moment.", 503);
    });
    const revision = await bumpRevisionOnce(scope);
    return revision === null ? result : { ...result, revision };
  };

  if (!key) return bumped();

  const claim = await claimStackAcresIntent(profile.id, key, action, now.getTime());
  if (claim.kind === "replay") {
    // Revision BEFORE the view, never in parallel: the other order could pair a newer number with older data,
    // which the client would accept as the truth.
    const revision = await readStackAcresRevision(profile.id);
    const result = await view(profile, now);
    return { ...result, ...(claim.result ?? {}), revision };
  }
  if (claim.kind === "in-flight") {
    // Same ordering, same reason.
    const revision = await readStackAcresRevision(profile.id);
    const result = await view(profile, now);
    return { ...result, revision };
  }

  try {
    const result = await bumped();
    await completeStackAcresIntent(profile.id, key, replayDelta(result));
    return result;
  } catch (error) {
    if (scope.finished) await completeStackAcresIntent(profile.id, key, null);
    else await releaseStackAcresIntent(profile.id, key);
    throw error;
  }
}

export async function readStackAcres(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  // Revision first, for the same reason as the replay branch in `runStackAcresAction`.
  const revision = await readStackAcresRevision(profile.id);
  const [result, starterClaimed] = await Promise.all([
    view(profile, now),
    readStackAcresSecretLedgerQty(profile.id, STARTER_SEEDS_LEDGER_KEY),
  ]);
  return { ...result, revision, openingSeen: starterClaimed >= 1 };
}

async function capacityFor(profileId: string, stock: StackAcresStock): Promise<number> {
  if (!isLivestock(stock)) return Number.POSITIVE_INFINITY;
  const [capacity, machines] = await Promise.all([
    readStackAcresCapacity(profileId),
    listStackAcresMachines(profileId),
  ]);
  // Must agree with `homestead_units_enforce_stock_shape`, the real guard: Barn slots sit outside
  // STACKACRES_MAX_EXTRA_CAP.
  return animalRoom(capacity[stock] ?? 0, machines.some((machine) => machine.kind === "barn"));
}

// --- Land ---

async function readLand(
  profileId: string,
): Promise<{ sectors: SectorId[]; units: StoredStackAcresUnit[] }> {
  const [cleared, units] = await Promise.all([
    readStackAcresSectors(profileId),
    listStackAcresUnits(profileId),
  ]);
  return { sectors: unlockedSectors(cleared, units), units };
}

/** Today's full land fee for this farm, before anything already paid toward it. */
async function landFee(profileId: string): Promise<number> {
  const [{ sectors }, capacity, cropFieldsUnlocked, acres] = await Promise.all([
    readLand(profileId),
    readStackAcresCapacity(profileId),
    readStackAcresCropFieldsUnlocked(profileId),
    listStackAcresAcres(profileId),
  ]);
  return stackacresUpkeepFee(unlockedPlotCount(sectors, capacity, cropFieldsUnlocked), boughtAcreCount(acres));
}

/**
 * Today's land upkeep, taken when the farm opens. Takes at most what the player holds; a payout's own cut covers
 * the rest. Keyed by day and target, so a second tab or a retry does not charge again.
 */
export async function payStackAcresUpkeep(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { upkeepCharged: number }> {
  const profile = await ensureProfile(token);
  const day = stackacresUpkeepDay(now);
  const [upkeepPaid, { sectors }, capacity, cropFieldsUnlocked, acres] = await Promise.all([
    readStackAcresUpkeep(profile.id, day),
    readLand(profile.id),
    readStackAcresCapacity(profile.id),
    readStackAcresCropFieldsUnlocked(profile.id),
    listStackAcresAcres(profile.id),
  ]);
  const due = stackacresUpkeepDue(
    unlockedPlotCount(sectors, capacity, cropFieldsUnlocked),
    upkeepPaid,
    boughtAcreCount(acres),
  );
  const charge = profile.unlimitedGold ? due : Math.min(due, Math.max(0, profile.goldBalance));
  if (charge <= 0) return { ...(await view(profile, now)), upkeepCharged: 0 };

  const target = upkeepPaid + charge;
  const correlation = `upkeep:${ledgerScope(profile.id)}:${day}:${target}`;
  const paid = await spendGoldByProfileLedgered(profile.id, charge, correlation, "stackacres_upkeep");
  // Not enough Gold after all (spent in another tab), or this exact charge was already made.
  if (!paid.success || paid.alreadyApplied) return { ...(await viewAfresh(token, now)), upkeepCharged: 0 };

  const fee = upkeepPaid + due;
  let taken: number;
  try {
    taken = await takeStackAcresUpkeep(profile.id, day, fee, charge);
  } catch (error) {
    await refundGoldLedgered(profile.id, charge, correlation);
    throw error;
  }
  // A sale or another tab paid part of the day meanwhile: hand back what the fee no longer needed.
  if (taken < charge) await refundGoldLedgered(profile.id, charge - taken, correlation);
  if (taken > 0) await confirmGoldSpent(correlation);
  return { ...(await viewAfresh(token, now)), upkeepCharged: taken };
}

async function readShopProgress(profileId: string): Promise<StackAcresShopProgress> {
  const [{ sectors }, influence, greenhouse, cropFieldsUnlocked] = await Promise.all([
    readLand(profileId),
    readStackAcresInfluence(profileId),
    readStackAcresGreenhouse(profileId),
    readStackAcresCropFieldsUnlocked(profileId),
  ]);
  return { sectors, influence, greenhouseBuilt: greenhouse !== null, cropFieldsUnlocked };
}

/** The security boundary: the shelf's greyed-out card is only presentation. Call it before any Gold moves. */
async function requireUnlockedShopEntry(
  entry: StackAcresShopLock & { label: string },
  profileId: string,
  now: Date,
): Promise<void> {
  if (!entry.requiredQuestFlag && !entry.minimumMilestone) return;
  const state = evaluateStackAcresShopLock(entry, await readShopProgress(profileId));
  if (state.isUnlocked) return;
  throw await refusal(profileId, now, stackacresShopLockRefusal(entry.label, state));
}

function requireOpenSector(sectors: readonly SectorId[], zone: ZoneId, what: string): void {
  if (isSectorUnlocked(zone, sectors)) return;
  throw new StackAcresRequestError(
    `${sectorLabel(zone)} is still under wild growth. Clear the land before you keep ${what} there.`,
    409,
  );
}

/** `requireOpenSector` for a kind of stock. Sheep and cattle stand on the Homestead, so no sector gates them. */
function requireOpenStockSector(sectors: readonly SectorId[], stock: StackAcresStock, what: string): void {
  if (isHerdStock(stock)) return;
  requireOpenSector(sectors, stockZone(stock), what);
}

/**
 * Builds the Greenhouse once. The Flour and Cloth leave inside `buildStackAcresGreenhouseRow`'s own transaction,
 * so only the Gold ever needs refunding.
 */
export async function buildStackAcresGreenhouse(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const site: GreenhouseSite = { tx: Math.trunc(input.tx), ty: Math.trunc(input.ty) };

  const [inventory, existing, beds, fences, units, dogs, buildings, obstacles] = await Promise.all([
    readStackAcresInventory(profile.id),
    readStackAcresGreenhouse(profile.id),
    listStackAcresSoilTiles(profile.id),
    listStackAcresFences(profile.id),
    listStackAcresUnits(profile.id),
    listStackAcresGuardDogs(profile.id),
    listEmpireBuildings(profile.id),
    listStackAcresLandObstacleStates(profile.id),
  ]);
  const check = greenhouseBuildCheck(
    inventory,
    profile.unlimitedGold ? Number.POSITIVE_INFINITY : Math.max(0, profile.goldBalance),
    existing !== null,
  );
  if (check.alreadyBuilt) {
    throw await refusal(profile.id, now, "The Greenhouse already stands.");
  }
  const problem = greenhousePlacementProblem(site, {
    debris: cropFieldObstacleKeys(clearedObstacleIds(obstacles)),
    beds: new Set(
      beds.map((bed) => {
        const { mx, my } = soilToMapTile(bed.tx, bed.ty);
        return greenhouseSiteKey(mx, my);
      }),
    ),
    fences: new Set(fences.map((piece) => greenhouseSiteKey(piece.tx, piece.ty))),
    animals: new Set([...herdSquares(units), ...dogSquares(dogs)]),
    buildings: builtSquares(buildings),
  });
  if (problem) {
    throw await refusal(profile.id, now, GREENHOUSE_PROBLEM_MESSAGES[problem], problem === "ground" ? 400 : 409);
  }
  if (!check.ok) {
    const short = check.lines.find((line) => !line.met);
    throw await refusal(
      profile.id,
      now,
      !check.gold.met
        ? `The Greenhouse costs ${GREENHOUSE_BUILD_GOLD.toLocaleString()} Gold.`
        : short
          ? `Building the Greenhouse needs ${short.needed.toLocaleString()} ${short.item} (you have ${short.held.toLocaleString()}).`
          : "Not yet.",
      400,
    );
  }

  await payForChange(profile.id, now, {
    gold: GREENHOUSE_BUILD_GOLD,
    reason: "stackacres_greenhouse",
    short: `The Greenhouse costs ${GREENHOUSE_BUILD_GOLD.toLocaleString()} Gold.`,
    change: async () => {
      // Another tab built it or spent the materials first. The RPC spent nothing for this call.
      if (!(await buildStackAcresGreenhouseRow(profile.id, site))) {
        throw new StackAcresRequestError("That didn't go through. Check your materials and try again.", 409);
      }
    },
    landed: async () => (await readStackAcresGreenhouse(profile.id)) !== null,
  });

  return viewAfresh(token, now);
}

export async function expandStackAcresCapacity(
  token: string,
  stockInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isStackAcresStock(stockInput)) throw new StackAcresRequestError("Not a real stock.", 400);
  if (!isLivestock(stockInput)) {
    throw new StackAcresRequestError("Crops need no extra room. Plant as many as you have beds for.", 400);
  }
  const stock: StackAcresLivestock = stockInput;
  const profile = await ensureProfile(token);

  const land = await readLand(profile.id);
  requireOpenStockSector(land.sectors, stock, stackacresStockNoun(stock, 2));

  const capacity = await readStackAcresCapacity(profile.id);
  const extraSlots = capacity[stock] ?? 0;
  if (extraSlots >= STACKACRES_MAX_EXTRA_CAP) {
    throw await refusal(profile.id, now, `You already have all the ${stackacresStockNoun(stock, 1)} room there is.`);
  }

  const price = stackacresCapacityPrice(stock);
  const { refund: refundMaterials } = await spendStackAcresMaterials(
    profile.id,
    stackacresCapacityMaterials(stock),
    now,
    (material) =>
      `Room for another ${stackacresStockNoun(stock, 1)} needs ${material.quantity.toLocaleString()} ${machineItemNoun(material.item, material.quantity)}.`,
  );

  await payForChange(profile.id, now, {
    gold: price,
    reason: "stackacres_capacity",
    short: `Room for another ${stackacresStockNoun(stock, 1)} costs ${price.toLocaleString()} Gold.`,
    change: async () => {
      // Another tab reached the cap first.
      if ((await adjustStackAcresCapacity(profile.id, stock, 1)) === null) {
        throw new StackAcresRequestError(`You already have all the ${stackacresStockNoun(stock, 1)} room there is.`, 409);
      }
    },
    landed: async () => ((await readStackAcresCapacity(profile.id))[stock] ?? 0) > extraSlots,
    giveBack: refundMaterials,
  });

  return viewAfresh(token, now);
}

/**
 * The client never names the rung: the ladder is walked from what the server says is held. The write is guarded on
 * that rung, so of two racing upgrades one is refunded.
 */
export async function upgradeStackAcresTool(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { upgraded: { from: StackAcresToolTier; to: StackAcresToolTier } }> {
  const profile = await ensureProfile(token);

  const current = await readStackAcresToolTier(profile.id);
  const next = nextToolTier(current);
  const listPrice = toolUpgradePrice(current);
  if (!next || listPrice === null) {
    throw await refusal(profile.id, now, "You already hold the finest tool on the farm.");
  }

  await requireUnlockedShopEntry(stackacresToolTierDef(next), profile.id, now);

  const price = applyInfluenceDiscount(listPrice, await readStackAcresInfluence(profile.id));

  await payForChange(profile.id, now, {
    gold: price,
    reason: "stackacres_tool",
    short: `A ${stackacresToolTierDef(next).label} costs ${price.toLocaleString()} Gold.`,
    change: async () => {
      if (!(await upgradeStackAcresToolTier(profile.id, current, next))) {
        throw new StackAcresRequestError("That was already bought.", 409);
      }
    },
    landed: async () => (await readStackAcresToolTier(profile.id)) === next,
  });

  return { ...(await viewAfresh(token, now)), upgraded: { from: current, to: next } };
}

/** Walked one level at a time from what the server says is held; the write is guarded on that level. */
export async function upgradeStackAcresAxe(
  token: string,
  pay: AxePayment,
  now = new Date(),
): Promise<StackAcresView & { axeUpgraded: { from: AxeLevel; to: AxeLevel; pay: AxePayment } }> {
  const profile = await ensureProfile(token);
  const current = await readStackAcresAxeLevel(profile.id);
  const next = nextAxeLevel(current);
  const def = next ? AXE_LEVEL_DEFS[next] : null;
  if (!next || !def || def.materials === null || def.gold === null) {
    throw await refusal(profile.id, now, "Your axe is already the best there is.");
  }

  const change = async () => {
    if (!(await upgradeStackAcresAxeLevel(profile.id, current, next))) {
      throw new StackAcresRequestError("That axe was already made.", 409);
    }
  };
  const landed = async () => (await readStackAcresAxeLevel(profile.id)) === next;
  if (pay === "materials") {
    const { refund } = await spendStackAcresMaterials(
      profile.id,
      def.materials,
      now,
      () => `The ${def.label} takes ${def.materials!.map((m) => `${m.quantity} ${m.item === "wood" ? "Wood" : "Stone"}`).join(" and ")}.`,
    );
    try {
      await change();
    } catch (error) {
      if (error instanceof StackAcresRequestError || !(await landed().catch(() => false))) {
        await refund();
        throw await withRound(profile.id, now, error);
      }
    }
  } else {
    await payForChange(profile.id, now, {
      gold: def.gold,
      reason: "stackacres_axe",
      short: `The ${def.label} costs ${def.gold.toLocaleString()} Gold.`,
      change,
      landed,
    });
  }
  return { ...(await viewAfresh(token, now)), axeUpgraded: { from: current, to: next, pay } };
}

export async function buyStackAcresCutter(
  token: string,
  cutterInput: string,
  now = new Date(),
): Promise<StackAcresView & { boughtCutter: StackAcresBuyableCutter }> {
  if (!isStackAcresBuyableCutter(cutterInput) || isUnbuiltCutter(cutterInput)) {
    throw new StackAcresRequestError("Ray doesn't sell that.", 400);
  }
  const cutter = cutterInput;
  const def = stackacresCutterDef(cutter);
  const listPrice = def.price;
  if (listPrice === null) throw new StackAcresRequestError("Ray doesn't sell that.", 400);
  const profile = await ensureProfile(token);

  if ((await readStackAcresCutters(profile.id)).includes(cutter)) {
    throw await refusal(profile.id, now, `You already own the ${def.label}.`);
  }
  await requireUnlockedShopEntry(def, profile.id, now);

  const price = applyInfluenceDiscount(listPrice, await readStackAcresInfluence(profile.id));

  await payForChange(profile.id, now, {
    gold: price,
    reason: "stackacres_cutter",
    short: `The ${def.label} costs ${price.toLocaleString()} Gold.`,
    change: async () => {
      if (!(await recordStackAcresCutter(profile.id, cutter))) {
        throw new StackAcresRequestError("That was already bought.", 409);
      }
    },
    landed: async () => (await readStackAcresCutters(profile.id)).includes(cutter),
  });

  return { ...(await viewAfresh(token, now)), boughtCutter: cutter };
}

/** A write whose answer was lost but which did land is kept and stays paid for. */
export async function buyStackAcresEquipment(
  token: string,
  kindInput: string,
  now = new Date(),
): Promise<StackAcresView & { boughtEquipment: StackAcresBuyableEquipment }> {
  if (!isStackAcresBuyableEquipment(kindInput)) throw new StackAcresRequestError("The store doesn't sell that.", 400);
  const kind = kindInput;
  const def = STACKACRES_EQUIPMENT_DEFS[kind];
  const profile = await ensureProfile(token);
  const owned = await readStackAcresEquipment(profile.id);
  if (owned.includes(kind)) {
    throw await refusal(profile.id, now, `You already own the ${def.label}.`);
  }
  if (def.needs && !owned.includes(def.needs)) {
    throw await refusal(profile.id, now, `Get the ${STACKACRES_EQUIPMENT_DEFS[def.needs].label} first.`, 400);
  }

  await payForChange(profile.id, now, {
    gold: def.gold,
    reason: "stackacres_equipment",
    short: `The ${def.label} costs ${def.gold.toLocaleString()} Gold.`,
    change: async () => {
      if (!(await recordStackAcresEquipment(profile.id, kind))) {
        throw new StackAcresRequestError("That was already bought.", 409);
      }
    },
    landed: async () => (await readStackAcresEquipment(profile.id)).includes(kind),
  });
  return { ...(await viewAfresh(token, now)), boughtEquipment: kind };
}

function handView(hand: StoredHiredHand): HiredHandView {
  return { name: hand.name, wage: HIRED_HAND_DAILY_WAGE, paidThroughDay: hand.paidThroughDay };
}

/**
 * The start of a new unit's clock. A crop counts growing days, snapshotted here for good, and its `readyAt` is
 * only an estimate; an animal keeps its real-time `readyAt`.
 */
function cropStart(
  profileId: string,
  stock: StackAcresStock,
  durationMs: number,
  multiplier: number,
  inGreenhouse: boolean,
  now: Date,
  day: number,
  permanent = false,
): { readyAt: Date; crop: CropDays | null; yieldQuantity?: number } {
  if (!growsByDays(stock)) return { readyAt: new Date(now.getTime() + Math.round(durationMs * multiplier)), crop: null };
  const crop = sownCrop(
    plantingDays(stock, day, multiplier * (inGreenhouse ? GREENHOUSE_GROWTH_MULTIPLIER : 1), inGreenhouse),
    day,
  );
  const exposed = !permanent && isStackAcresCrop(stock) && !inGreenhouse && cropStress(profileId, stock, day, crop.growDays) >= 4;
  return {
    readyAt: new Date(now.getTime() + crop.growDays * STACKACRES_DAY_MS), crop,
    ...(exposed ? { yieldQuantity: Math.max(1, baseYieldQuantity(stock) - 1) } : {}),
  };
}

/** The farm's growing day, which crops are aged against (lib/stackacres/clock.ts `growDayAt`). */
async function farmGrowDay(profileId: string, now: Date): Promise<number> {
  return growDayAt(now.getTime(), await readStackAcresClockOffset(profileId));
}

async function farmGameDay(profileId: string, now: Date): Promise<number> {
  return gameDayAt(now.getTime(), await readStackAcresClockOffset(profileId));
}

export async function hireStackAcresHand(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { hiredHand: true }> {
  const profile = await ensureProfile(token);
  if (await readStackAcresHiredHand(profile.id)) {
    throw await refusal(profile.id, now, HIRED_HAND_ALREADY);
  }
  if ((await listStackAcresSoilTiles(profile.id)).length < HIRED_HAND_BEDS_TO_HIRE) {
    throw await refusal(profile.id, now, HIRED_HAND_NOT_ENOUGH_BEDS);
  }
  const today = await farmGameDay(profile.id, now);
  await payForChange(profile.id, now, {
    gold: HIRED_HAND_DAILY_WAGE,
    reason: "stackacres_hired_hand",
    short: HIRED_HAND_CANT_PAY,
    change: async () => {
      if (!(await insertStackAcresHiredHand(profile.id, HIRED_HAND_NAME, today, now))) {
        throw new StackAcresRequestError(HIRED_HAND_ALREADY, 409);
      }
    },
    landed: async () => (await readStackAcresHiredHand(profile.id)) !== null,
  });
  return { ...(await viewAfresh(token, now)), hiredHand: true };
}

/**
 * Sows each bed the hand picked with the same crop, from the player's own seed, and waters it. Owned crops regrow
 * by themselves and are skipped.
 */
async function resowHarvestedBeds(
  token: string,
  profileId: string,
  rows: readonly StoredStackAcresUnit[],
  harvested: readonly string[],
  now: Date,
): Promise<number> {
  const soil = soilMapFor(await listStackAcresSoilTiles(profileId));
  const sownSlots = new Set<number>();
  let sown = 0;
  for (const id of harvested) {
    const row = rows.find((candidate) => candidate.id === id);
    if (!row || row.permanent || row.soilSlot === null || !isStackAcresCrop(row.stock)) continue;
    const bed = soilSlotTile(soil, row.soilSlot);
    if (!bed) continue;
    if (((await readStackAcresSeedStock(profileId))[row.stock] ?? 0) < 1) continue;
    try {
      // Exact: if the player sowed this bed first, Earl leaves it rather than spend a seed on another one.
      await stockStackAcres(token, { stock: row.stock, tile: { tx: bed.tx, ty: bed.ty }, exactTile: true }, now);
      sownSlots.add(row.soilSlot);
      sown += 1;
    } catch (error) {
      if (!(error instanceof StackAcresRequestError)) throw error;
    }
  }
  if (sownSlots.size > 0) {
    const day = await farmGrowDay(profileId, now);
    for (const seed of await listStackAcresUnits(profileId)) {
      if (seed.status !== "working" || seed.soilSlot === null || !sownSlots.has(seed.soilSlot) || !isUnwateredSeedRow(seed)) continue;
      // A miss means something else stamped it first. The next pass waters it.
      await waterStackAcresUnit(seed, now, waterClockFor(seed, day));
    }
  }
  return sown;
}

export async function dismissStackAcresHand(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await deleteStackAcresHiredHand(profile.id);
  return view(profile, now);
}

/**
 * Pays today's wage if owed, then takes one pass at the beds. The wage debit is keyed by game day, so a second tab
 * finds it made. If moving `paid_through_day` loses a race, a row already paid through today keeps the Gold;
 * anything else gets it back. The pass is claimed by moving `chores_at`, so two tabs can't both take one.
 */
export async function runStackAcresHiredHand(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { handChores: HiredHandChores }> {
  const profile = await ensureProfile(token);
  let hand = await readStackAcresHiredHand(profile.id);
  if (!hand) return { ...(await view(profile, now)), handChores: NO_HAND_CHORES };

  let wagePaid = 0;
  const today = await farmGameDay(profile.id, now);
  if (hiredHandWageDue(hand.paidThroughDay, today)) {
    const correlation = `hired-hand:${profile.id}:${hand.hiredAt}:${today}`;
    const paid = await spendGoldByProfileLedgered(profile.id, HIRED_HAND_DAILY_WAGE, correlation, "stackacres_hired_hand");
    if (!paid.success) {
      const left = await deleteStackAcresHiredHand(profile.id, hand.version);
      return { ...(await viewAfresh(token, now)), handChores: { ...NO_HAND_CHORES, quit: left } };
    }
    const giveBack = async () => {
      if (!paid.alreadyApplied) await refundGoldLedgered(profile.id, HIRED_HAND_DAILY_WAGE, correlation);
    };
    let moved: StoredHiredHand | null;
    try {
      moved = await updateStackAcresHiredHand(hand, { paidThroughDay: today });
      if (!moved) {
        const fresh = await readStackAcresHiredHand(profile.id);
        if (fresh && fresh.hiredAt === hand.hiredAt) {
          moved = fresh.paidThroughDay >= today ? fresh : await updateStackAcresHiredHand(fresh, { paidThroughDay: today });
        }
      }
    } catch (error) {
      moved = await readStackAcresHiredHand(profile.id).catch(() => null);
      if (moved?.hiredAt !== hand.hiredAt || moved.paidThroughDay < today) {
        await giveBack();
        throw error;
      }
    }
    if (!moved) {
      await giveBack();
      return { ...(await viewAfresh(token, now)), handChores: NO_HAND_CHORES };
    }
    hand = moved;
    await confirmGoldSpent(correlation);
    if (!paid.alreadyApplied) wagePaid = HIRED_HAND_DAILY_WAGE;
  }

  const idle = async () => ({
    ...(await viewAfresh(token, now)),
    handChores: { ...NO_HAND_CHORES, wagePaid },
  });
  if (!hiredHandChoresDue(Date.parse(hand.choresAt), now.getTime())) return idle();
  if (!(await updateStackAcresHiredHand(hand, { choresAt: now }))) return idle();

  const rows = await listStackAcresUnits(profile.id);
  const irrigated = await irrigatedUnitIdsFor(profile.id, rows);
  const day = await farmGrowDay(profile.id, now);
  const picked = pickHiredHandChores(rows, day, irrigated);

  const thirsty = new Set(picked.water);
  const waterings = await sideBySide(
    rows.filter((row) => thirsty.has(row.id)),
    (unit) => waterStackAcresUnit(unit, now, waterClockFor(unit, day)),
    (row) => row !== null,
    (unit, error) => console.error("stackacres.hand_water_failed", { profileId: profile.id, unitId: unit.id, error }),
  );
  const watered = waterings.filter(({ result }) => result !== null).map(({ entry }) => entry.id);
  if (watered.length > 0) await recordStoryEvents(profile.id, [{ kind: "watered", count: watered.length }], now);

  if (picked.harvest.length > 0) {
    let done: Awaited<ReturnType<typeof harvestStackAcres>> | null = null;
    try {
      done = await harvestStackAcres(token, { unitIds: picked.harvest }, now);
    } catch (error) {
      // The player picked them first, or they moved on. The pass still counts.
      if (!(error instanceof StackAcresRequestError)) throw error;
    }
    if (done) {
      const sown = await resowHarvestedBeds(token, profile.id, rows, picked.harvest, now);
      const final = sown > 0 ? { ...done, ...(await viewAfresh(token, now)) } : done;
      return { ...final, handChores: { watered, harvested: picked.harvest, wagePaid, quit: false } };
    }
  }
  return {
    ...(await viewAfresh(token, now)),
    handChores: { watered, harvested: [], wagePaid, quit: false },
  };
}

/**
 * What a first sheep or cow opens stays open once the animal is gone. The Gold has already been spent, so a failed
 * write here is dropped: the animal itself holds the unlock until the next one is bought.
 */
async function keepStockUnlocks(profileId: string, stock: StackAcresStock, now: Date): Promise<void> {
  if (!isHerdStock(stock)) return;
  await recordStackAcresSectorCleared(profileId, stockZone(stock), now).catch(() => false);
}

/** Buys permanent stock that restarts itself after every harvest, unlike a sowing's single cycle. */
export async function buyStackAcresStock(
  token: string,
  input: { stock: string },
  now = new Date(),
): Promise<StackAcresView> {
  if (!isStackAcresStock(input.stock)) throw new StackAcresRequestError("Not a real stock.", 400);
  const stock: StackAcresStock = input.stock;
  const def = STACKACRES_CATALOGUE[stock];
  if (!stackacresStockOwnableOutright(stock)) {
    throw new StackAcresRequestError(`${def.label} is sown from seed, never bought outright.`, 400);
  }
  const price = stackacresStockPrice(stock);
  const profile = await ensureProfile(token);
  await requireLivestockBuilding(profile.id, stock);
  const buyDay = await farmGrowDay(profile.id, now);
  if (isStackAcresCrop(stock)) {
    const built = await builtMachineKinds(profile.id);
    if (!isSeedUnlocked(stock, built)) {
      throw new StackAcresRequestError(seedLockedMessage(stock, built), 409);
    }
  }

  const land = await readLand(profile.id);
  requireOpenStockSector(land.sectors, stock, stackacresStockNoun(stock, 2));

  const [occupied, cap] = await Promise.all([
    countOccupiedStackAcresUnits(profile.id, stock),
    capacityFor(profile.id, stock),
  ]);
  if (occupied >= cap) {
    throw await refusal(
      profile.id,
      now,
      `You already have ${cap} ${stackacresStockNoun(stock, cap)}. Let one go first, or make more room.`,
    );
  }

  // A bought crop needs a bed the same as a sown one. Read before the Gold leaves, so a failure here costs
  // nothing.
  let soilAssignment = await assignSoilSlot(profile.id, stock, false, null);
  if (isStackAcresCrop(stock) && soilAssignment.slot === null) {
    throw await refusal(profile.id, now, `${def.label} needs a bed to go into. Hoe a bed on clear ground by the house first.`);
  }

  const baseYield = baseYieldQuantity(stock);
  const id = randomUUID();
  const plant = async () => {
    // The slot was only read, so a racing sow can take it before this insert. Re-pick twice, then refuse.
    for (let attempt = 0; ; attempt += 1) {
      try {
        await createStackAcresUnit(profile.id, {
          id,
          stock,
          // Notional: nothing was paid at this price, but the column carries `check (stake > 0)`. `permanent`
          // marks it.
          stake: def.seedCost,
          yieldQuantity: baseYield,
          startedAt: now,
          ...cropStart(profile.id, stock, def.durationMs, soilAssignment.growthMultiplier, false, now, buyDay, true),
          lastFedAt: def.hungerMs === null ? null : now,
          lastWateredAt: null,
          permanent: true,
          soilSlot: soilAssignment.slot,
        });
        break;
      } catch (error) {
        if (!(error instanceof SoilSlotConflictError)) throw error;
        if (attempt >= 2) {
          throw await refusal(profile.id, now, `${def.label}'s bed was just taken by another purchase. Try again.`);
        }
        soilAssignment = await assignSoilSlot(profile.id, stock, false, null);
        // The race took the last free bed: refuse (the catch below refunds) rather than plant in the grass.
        if (isStackAcresCrop(stock) && soilAssignment.slot === null) {
          throw await refusal(profile.id, now, `${def.label}'s bed was just taken by another purchase. Try again.`);
        }
      }
    }
  };
  await payForChange(profile.id, now, {
    gold: price,
    reason: "stackacres_stock",
    short: `A ${stackacresStockNoun(stock, 1)} costs ${price.toLocaleString()} Gold.`,
    change: plant,
    landed: async () => (await getStackAcresUnit(profile.id, id)) !== null,
  });
  await keepStockUnlocks(profile.id, stock, now);

  await spendSoilEnrichment(profile.id, soilAssignment.slot, soilAssignment.enriched);
  await waterIrrigatedCrops(profile.id, now);
  return viewAfresh(token, now);
}

/** Sows one cycle of a crop or an animal. The yield and readiness are snapshots, never re-read for this unit. */
export async function stockStackAcres(
  token: string,
  input: {
    stock: string;
    inGreenhouse?: boolean;
    tile?: SoilTileCoord | null;
    /** Sow the named bed or nothing, never the next free one. Earl's re-sow uses it. */
    exactTile?: boolean;
  },
  now = new Date(),
): Promise<StackAcresView> {
  if (!isStackAcresStock(input.stock)) throw new StackAcresRequestError("Not a real stock.", 400);
  const stock: StackAcresStock = input.stock;
  const def = STACKACRES_CATALOGUE[stock];
  const profile = await ensureProfile(token);
  await requireLivestockBuilding(profile.id, stock);
  const sowDay = await farmGrowDay(profile.id, now);
  const inGreenhouse = input.inGreenhouse === true;
  const tile = input.tile ?? null;
  const exactTile = input.exactTile === true && tile !== null;

  const land = await readLand(profile.id);
  requireOpenStockSector(land.sectors, stock, stackacresStockNoun(stock, 2));

  if (inGreenhouse && !isGreenhouseStock(stock)) {
    throw await refusal(profile.id, now, "The Greenhouse only houses crops.", 400);
  }

  // A clean refusal; the migration's advisory-locked trigger is the real cap.
  const [occupied, cap, greenhouseStands, greenhouseOccupied] = await Promise.all([
    countOccupiedStackAcresUnits(profile.id, stock),
    capacityFor(profile.id, stock),
    inGreenhouse ? readStackAcresGreenhouse(profile.id) : Promise.resolve(null),
    inGreenhouse ? countGreenhouseStackAcresUnits(profile.id) : Promise.resolve(0),
  ]);
  if (occupied >= cap) {
    throw await refusal(
      profile.id,
      now,
      isMarketLivestock(stock)
        ? `You already have ${cap} ${stackacresStockNoun(stock, cap)}. Sell one at the sale barn first.`
        : `You already have ${cap} ${stackacresStockNoun(stock, cap)}. Collect from one or let one go first, or make more room.`,
    );
  }
  if (inGreenhouse && greenhouseStands === null) {
    throw await refusal(profile.id, now, "Build the Greenhouse first.");
  }
  if (inGreenhouse && greenhouseOccupied >= GREENHOUSE_SLOT_CAP) {
    throw await refusal(
      profile.id,
      now,
      `The Greenhouse is full: ${greenhouseOccupied} of ${GREENHOUSE_SLOT_CAP} slots already growing.`,
    );
  }

  const baseYield = baseYieldQuantity(stock);
  // Checked here for the clean refusal and its order; the seed itself is taken inside the sow
  // transaction below (`sowStackAcresCrop`), so a refused sow never spends it.
  if (!isLivestock(stock) && ((await readStackAcresSeedStock(profile.id))[stock] ?? 0) < 1) {
    throw await refusal(
      profile.id,
      now,
      `You have no ${def.label} seeds. ${SEED_SELLER_NAME} sells them at ${SEED_SELLER_WHERE}.`,
      400,
    );
  }

  let soilAssignment = await assignSoilSlot(profile.id, stock, inGreenhouse, tile, exactTile);

  // Open-air crops need a bed. Greenhouse crops and livestock always get a null slot.
  if (!inGreenhouse && isStackAcresCrop(stock) && soilAssignment.slot === null) {
    throw await refusal(profile.id, now, `${def.label} needs a bed to go into. Hoe a bed on clear ground by the house first.`);
  }

  const id = randomUUID();
  const plant = async () => {
    // The slot was only read; the unique index on (profile_id, soil_slot) catches a race. Re-pick twice, then
    // refuse.
    for (let attempt = 0; ; attempt += 1) {
      try {
        const entry = {
          stock,
          stake: def.seedCost,
          yieldQuantity: baseYield,
          startedAt: now,
          ...cropStart(profile.id, stock, def.durationMs, soilAssignment.growthMultiplier, inGreenhouse, now, sowDay),
          lastFedAt: def.hungerMs === null ? null : now,
          lastWateredAt: null,
          permanent: false,
          housedIn: inGreenhouse ? ("greenhouse" as const) : null,
          soilSlot: soilAssignment.slot,
        };
        if (isStackAcresCrop(stock)) {
          // Seed, unit, the bed's enrichment and the revision commit together or not at all.
          const sown = await sowStackAcresCrop(profile.id, entry, soilAssignment.enriched ? soilAssignment.slot : null);
          if (sown.kind === "no-seed") {
            throw await refusal(
              profile.id,
              now,
              `You have no ${def.label} seeds. ${SEED_SELLER_NAME} sells them at ${SEED_SELLER_WHERE}.`,
              400,
            );
          }
          if (sown.kind === "slot-taken") throw new SoilSlotConflictError();
          adoptCommittedRevision(sown.revision);
        } else {
          await createStackAcresUnit(profile.id, { ...entry, id });
        }
        break;
      } catch (error) {
        if (!(error instanceof SoilSlotConflictError)) throw error;
        if (exactTile || attempt >= 2) {
          throw await refusal(profile.id, now, `${def.label}'s bed was just taken by another sow. Try again.`);
        }
        soilAssignment = await assignSoilSlot(profile.id, stock, inGreenhouse, tile, exactTile);
        // The race took the last free bed: refuse (the catch below refunds the seed) rather than plant in the grass.
        if (!inGreenhouse && isStackAcresCrop(stock) && soilAssignment.slot === null) {
          throw await refusal(profile.id, now, `${def.label}'s bed was just taken by another sow. Try again.`);
        }
      }
    }
  };
  // Livestock spends Gold. A crop spends a seed that was already paid for, so charging Gold too would be a second
  // debit.
  if (isLivestock(stock)) {
    await payForChange(profile.id, now, {
      gold: def.seedCost,
      reason: "stackacres_livestock",
      short: isMarketLivestock(stock)
        ? `A ${STACKACRES_MARKET_ANIMALS[stock].feederLabel.toLowerCase()} costs ${def.seedCost.toLocaleString()} Gold.`
        : `Renting a ${stackacresStockNoun(stock, 1)} costs ${def.seedCost.toLocaleString()} Gold.`,
      change: plant,
      landed: async () => (await getStackAcresUnit(profile.id, id)) !== null,
    });
    await keepStockUnlocks(profile.id, stock, now);
  } else {
    await plant();
  }

  await waterIrrigatedCrops(profile.id, now);
  return viewAfresh(token, now);
}

/**
 * Sows a crop across many beds. A tile that was taken meanwhile is skipped, never swapped for a bed elsewhere.
 * Running out of seed ends the batch early; only planting nothing is refused.
 */
export async function stockStackAcresGroup(
  token: string,
  input: { stock: string; tiles: readonly SoilTileCoord[] },
  now = new Date(),
): Promise<StackAcresView> {
  if (!isStackAcresStock(input.stock) || !isStackAcresCrop(input.stock)) {
    throw new StackAcresRequestError("Not a real crop.", 400);
  }
  const stock: StackAcresCrop = input.stock;
  const def = STACKACRES_CATALOGUE[stock];
  const produce = STACKACRES_YIELDS[stock];
  const profile = await ensureProfile(token);
  const rowDay = await farmGrowDay(profile.id, now);

  const land = await readLand(profile.id);
  const zone = stockZone(stock);
  requireOpenSector(land.sectors, zone, stackacresStockNoun(stock, 2));

  const [purchased, units] = await Promise.all([
    listStackAcresSoilTiles(profile.id),
    listStackAcresUnits(profile.id),
  ]);
  const soil = soilMapFor(purchased);
  const takenSlots = new Set(
    units.map((unit) => unit.soilSlot).filter((slot): slot is number => slot !== null),
  );

  let plantedCount = 0;
  const seenTiles = new Set<string>();
  for (const tile of input.tiles) {
    // A tile sent twice must not cost two seeds.
    const tileKey = soilTileKey(tile.tx, tile.ty);
    if (seenTiles.has(tileKey)) continue;
    seenTiles.add(tileKey);

    const slot = soilSlotForTile(soil, tile.tx, tile.ty);
    if (slot === null || takenSlots.has(slot)) continue;

    const tileRow = soilSlotTile(soil, slot);
    const enriched = tileRow ? isSoilTileEnriched(tileRow) : false;
    const growthMultiplier = enrichedGrowthMultiplier(enriched);

    // Seed, unit, enrichment and revision commit together per bed, so a refusal spends nothing.
    let sown: Awaited<ReturnType<typeof sowStackAcresCrop>>;
    try {
      sown = await sowStackAcresCrop(
        profile.id,
        {
          stock,
          stake: def.seedCost,
          yieldQuantity: produce.quantity,
          startedAt: now,
          ...cropStart(profile.id, stock, def.durationMs, growthMultiplier, false, now, rowDay),
          lastFedAt: null,
          lastWateredAt: null,
          permanent: false,
          housedIn: null,
          soilSlot: slot,
        },
        enriched ? slot : null,
      );
    } catch (error) {
      // Keep whatever already landed.
      if (plantedCount === 0) throw error;
      break;
    }
    if (sown.kind === "no-seed") break;
    if (sown.kind === "slot-taken") continue;
    adoptCommittedRevision(sown.revision);
    takenSlots.add(slot);
    plantedCount += 1;
  }

  if (plantedCount === 0) {
    throw await refusal(profile.id, now, `${def.label}'s bed just filled. Try tapping bare ground again.`);
  }

  await waterIrrigatedCrops(profile.id, now);
  return view(profile, now);
}

/** No refund, or owning stock would be somewhere to park Gold. */
export async function retireStackAcresStock(
  token: string,
  unitIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  const unitId = parseUnitId(unitIdInput);
  const profile = await ensureProfile(token);

  const unit = await getStackAcresUnit(profile.id, unitId);
  if (!unit || !unit.permanent) {
    throw await refusal(profile.id, now, "There is nothing here to retire.");
  }

  const retired = await retireStackAcresUnit(unit);
  if (!retired) {
    throw await refusal(profile.id, now, "That moved on.");
  }

  return view(profile, now);
}

export async function buyStackAcresFeed(
  token: string,
  input: { itemId?: unknown; quantity?: unknown },
  now = new Date(),
): Promise<StackAcresView> {
  const itemId = typeof input.itemId === "string" ? input.itemId : "";
  const item = STACKACRES_FEED[itemId];
  if (!item) throw new StackAcresRequestError("No such shipment.", 400);
  const profile = await ensureProfile(token);

  const quantity = Math.trunc(typeof input.quantity === "number" ? input.quantity : 1);
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > STACKACRES_FEED_SHIPMENTS_PER_PURCHASE) {
    throw new StackAcresRequestError(
      `Buy between 1 and ${STACKACRES_FEED_SHIPMENTS_PER_PURCHASE} shipments at a time.`,
      400,
    );
  }

  await requireUnlockedShopEntry(item, profile.id, now);

  const unitPrice = applyInfluenceDiscount(item.cost, await readStackAcresInfluence(profile.id));
  const price = unitPrice * quantity;
  const held = await readStackAcresFeed(profile.id);

  await payForChange(profile.id, now, {
    gold: price,
    reason: "stackacres_feed",
    short: `${quantity} x ${item.label} costs ${price.toLocaleString()} Gold.`,
    change: () => adjustStackAcresFeed(profile.id, item.servings * quantity),
    landed: async () => (await readStackAcresFeed(profile.id)) > held,
  });

  await recordStoryEvents(profile.id, [{ kind: "feed-bought", servings: item.servings * quantity }], now);
  return viewAfresh(token, now);
}

/**
 * What feeding now pushes `readyAt` to: forward by the time spent hungry, so neglect is not credited as work.
 * `newStartedAt` is set only when a `spoils` unit skipped spoiled cycles and the row must catch up.
 */
function feedPushFor(
  unit: StoredStackAcresUnit,
  now: Date,
  comfort: number,
): { pushed: Date; newStartedAt: Date | null } {
  const effective = effectiveStackAcresCycle(unit, now, comfort);
  const hungryAt = hungryAtFor({ stock: unit.stock, lastFedAt: effective.lastFedAt }, comfort);
  const hungrySince = hungryAt ? Date.parse(hungryAt) : NaN;
  const starvedMs = Number.isFinite(hungrySince) ? Math.max(0, now.getTime() - hungrySince) : 0;
  const readyAt = Date.parse(effective.readyAt);
  const pushed = new Date((Number.isFinite(readyAt) ? readyAt : now.getTime()) + starvedMs);
  const newStartedAt = effective.startedAt === unit.startedAt ? null : new Date(effective.startedAt);
  return { pushed, newStartedAt };
}

/** Null when there is none left. */
function takeServing(profileId: string, source: ServingSource): Promise<number | null> {
  return source === "feed" ? adjustStackAcresFeed(profileId, -1) : adjustStackAcresInventory(profileId, source, -1);
}

/**
 * Spends one serving from the first place in `servingOrder` that has one. `planServings` in
 * lib/stackacres/feeding.ts predicts the same rule on the client.
 */
async function spendServing(profileId: string, stock: StackAcresStock): Promise<ServingSource | null> {
  for (const source of servingOrder(stock)) {
    if ((await takeServing(profileId, source)) !== null) return source;
  }
  return null;
}

async function refundServing(profileId: string, source: ServingSource): Promise<void> {
  if (source === "feed") {
    await threeTries(
      () => adjustStackAcresFeed(profileId, 1),
      (attempt, error) => console.error("stackacres.feed_refund_failed", { profileId, attempt, error }),
    );
  } else {
    await returnItems(profileId, [{ item: source, quantity: 1 }]);
  }
}

async function spendBedding(profileId: string, stock: StackAcresStock): Promise<boolean> {
  return !requiresBedding(stock) || (await adjustStackAcresInventory(profileId, "straw", -1)) !== null;
}

async function refundBedding(profileId: string, stock: StackAcresStock): Promise<void> {
  if (requiresBedding(stock)) await returnItems(profileId, [{ item: "straw", quantity: 1 }]);
}

/**
 * Feeds every animal that went hungry, as of the moment it did. Runs only inside writes, never a read. Today's
 * allowance is claimed first under the Silo row's version, so two requests cannot both spend it.
 */
async function runFeedSilo(profileId: string, now: Date): Promise<number> {
  const machines = await listStackAcresMachines(profileId);
  const silo = machines.find((machine) => machine.kind === "feed_silo");
  if (!silo) return 0;
  const day = stackacresExchangeDay(now);
  const budget = siloFeedsLeft(silo, day);
  if (budget === 0) return 0;

  const [units, inventory, feed] = await Promise.all([
    // One growing up or at rest eats nothing.
    rowsWithLives(profileId).then((rows) => rows.filter((row) => !row.life?.idle)),
    readStackAcresInventory(profileId),
    readStackAcresFeed(profileId),
  ]);
  const plan = planSiloFeeding(
    units,
    inventory,
    feed,
    budget,
    now,
    new Date(silo.createdAt),
    farmComfort(machines.map((machine) => machine.kind)),
  );
  if (plan.servings === 0) return 0;

  const used = siloFeedsUsed(silo, day);
  const claimed = await writeStackAcresSiloFeeds(silo, day, used + plan.servings);
  if (!claimed) return 0;

  let served = 0;
  for (const feeding of plan.feedings) {
    const unit = units.find((candidate) => candidate.id === feeding.unitId);
    if (!unit) continue;
    const spent: ServingSource[] = [];
    for (const source of feeding.sources) {
      if (!(await spendBedding(profileId, unit.stock))) break;
      const left = await takeServing(profileId, source).catch((error: unknown) => {
        console.error("stackacres.silo_feed_failed", { profileId, unitId: unit.id, error });
        return null;
      });
      if (left === null) {
        await refundBedding(profileId, unit.stock);
        break;
      }
      spent.push(source);
    }
    if (spent.length === 0) continue;

    // Fed at its hunger moment and ready_at left alone: no time is lost.
    const fedAt = new Date(feeding.fedAts[spent.length - 1]);
    let written: StoredStackAcresUnit | null = null;
    try {
      written = await feedStackAcresUnit(unit, fedAt, new Date(unit.readyAt), null, 0);
    } catch (error) {
      console.error("stackacres.silo_feed_failed", { profileId, unitId: unit.id, error });
    }
    if (!written) {
      for (const source of spent) {
        await refundServing(profileId, source);
        await refundBedding(profileId, unit.stock);
      }
      continue;
    }
    served += spent.length;
  }

  if (served < plan.servings) {
    // A lost race here leaves the allowance claimed, never over the cap.
    await writeStackAcresSiloFeeds(claimed, day, used + served).catch(() => null);
  }
  return served;
}

const OUT_OF_FEED = "You are out of feed. Buy a shipment first.";

function fedResult(sources: readonly ServingSource[]): Pick<StackAcresActionResult, "fed"> {
  const toast = feedingToast(sources);
  return toast ? { fed: { toast } } : {};
}

/**
 * Feeds `unit` a serving already spent. A miss is usually a stale read (another write touched this unit), so
 * it is re-read and tried once more, or the client's optimistic "fed" flickers back to hungry.
 */
async function feedWithServing(
  profileId: string,
  unit: StoredStackAcresUnit,
  source: ServingSource,
  now: Date,
  comfort: number,
): Promise<StoredStackAcresUnit | null> {
  const feed = (row: StoredStackAcresUnit) => {
    const { pushed, newStartedAt } = feedPushFor(row, now, comfort);
    return feedStackAcresUnit(row, now, pushed, newStartedAt, servingBonus(row.stock, source, row.feedBonus));
  };
  const fed = await feed(unit);
  if (fed) return fed;
  const fresh = await getStackAcresUnit(profileId, unit.id);
  return fresh && isStackAcresUnitHungry(fresh, now, comfort) ? feed(fresh) : null;
}

/** One meal from the stores: bedding, a serving, then the animal. Whatever left goes back unless it was fed. */
async function serveMeal(
  profileId: string,
  unit: StoredStackAcresUnit,
  now: Date,
  comfort: number,
): Promise<ServingSource | "no-bedding" | "no-feed" | "moved-on"> {
  if (!(await spendBedding(profileId, unit.stock))) return "no-bedding";
  let source: ServingSource | null = null;
  try {
    source = await spendServing(profileId, unit.stock);
    if (source !== null && (await feedWithServing(profileId, unit, source, now, comfort))) return source;
  } catch (error) {
    // The meal can be saved and only its answer lost.
    const after = source === null ? null : await getStackAcresUnit(profileId, unit.id).catch(() => null);
    if (source !== null && after?.lastFedAt && Date.parse(after.lastFedAt) === now.getTime()) return source;
    if (source !== null) await refundServing(profileId, source);
    await refundBedding(profileId, unit.stock);
    throw error;
  }
  if (source !== null) await refundServing(profileId, source);
  await refundBedding(profileId, unit.stock);
  return source === null ? "no-feed" : "moved-on";
}

export async function feedStackAcres(
  token: string,
  unitIdInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  const unitId = parseUnitId(unitIdInput);
  const profile = await ensureProfile(token);

  const unit = await getStackAcresUnit(profile.id, unitId);
  if (!unit || unit.status !== "working") {
    throw await refusal(profile.id, now, "Nothing here eats.", 404);
  }

  const idle = withLives([unit], await readHerd(profile.id))[0].life?.idle;
  if (idle) {
    throw new StackAcresRequestError(idle === "young" ? "It feeds itself while it's growing up." : "It has earned its rest and looks after itself.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  // Read once for this whole call: a Barn widens the window, and the check
  // that refuses a full animal, the push that pays back its starved time and
  // the retry below all have to be asking the same question.
  const comfort = await barnComfortFor(profile.id);

  // Without this a full hen could be fed Spinach over and over, each adding an egg. Checked on the stored row, so
  // a long-unfed hen can still be fed to restart it.
  const hungryAt = hungryAtFor(unit, comfort);
  if (hungryAt === null) {
    throw await refusal(profile.id, now, "Nothing here eats.", 404);
  }
  if (Date.parse(hungryAt) > now.getTime()) {
    throw await refusal(profile.id, now, "Not hungry yet.");
  }

  const served = await serveMeal(profile.id, unit, now, comfort);
  if (served === "no-bedding") throw await refusal(profile.id, now, STRAW_SHORT, 400);
  if (served === "no-feed") throw await refusal(profile.id, now, OUT_OF_FEED, 400);
  if (served === "moved-on") throw await refusal(profile.id, now, "That moved on.");

  await Promise.all([recordStoryEvents(profile.id, [{ kind: "fed", count: 1 }], now), grantSkillXp(profile.id, "husbandry", SKILL_XP.feed)]);
  return { ...(await view(profile, now)), ...fedResult([served]) };
}

/** Feeds a pen, soonest-hungry first, until the feed runs out. Only feeding nobody is refused. */
export async function feedStackAcresPen(
  token: string,
  zone: ZoneId,
  now = new Date(),
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  if (!PEN_ZONE_IDS.includes(zone)) {
    throw await refusal(profile.id, now, "That is not a pen.", 400);
  }

  const comfort = await barnComfortFor(profile.id);
  const hungry = (await rowsWithLives(profile.id))
    .filter((row) => stockZone(row.stock) === zone && isStackAcresUnitHungry(row, now, comfort))
    .sort((a, b) => {
      const ea = effectiveStackAcresCycle(a, now, comfort);
      const eb = effectiveStackAcresCycle(b, now, comfort);
      const hungryA = hungryAtFor({ stock: a.stock, lastFedAt: ea.lastFedAt }, comfort) ?? "";
      const hungryB = hungryAtFor({ stock: b.stock, lastFedAt: eb.lastFedAt }, comfort) ?? "";
      return hungryA.localeCompare(hungryB);
    });
  if (hungry.length === 0) {
    throw await refusal(profile.id, now, "Nobody in this pen is hungry.");
  }

  let outOfBedding = false;
  const sources: ServingSource[] = [];
  for (const unit of hungry) {
    let served: Awaited<ReturnType<typeof serveMeal>>;
    try {
      served = await serveMeal(profile.id, unit, now, comfort);
    } catch (error) {
      // The animals already fed stay fed. Only throw if nothing went through.
      if (sources.length === 0) throw error;
      break;
    }
    if (served === "moved-on") continue;
    if (served === "no-bedding" || served === "no-feed") {
      outOfBedding = served === "no-bedding";
      break;
    }
    sources.push(served);
  }

  const fedCount = sources.length;
  if (fedCount === 0) {
    throw await refusal(profile.id, now, outOfBedding ? STRAW_SHORT : OUT_OF_FEED, 400);
  }
  await Promise.all([recordStoryEvents(profile.id, [{ kind: "fed", count: fedCount }], now), grantSkillXp(profile.id, "husbandry", SKILL_XP.feed * fedCount)]);
  return { ...(await view(profile, now)), ...fedResult(sources) };
}

/** The ledger claim is the whole guard: it returns 1 to exactly one of two simultaneous requests. */
export async function claimStackAcresStarterSeeds(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const claimed = await adjustStackAcresSecretLedger(profile.id, STARTER_SEEDS_LEDGER_KEY, 1);
  if (claimed === 1) {
    let seedLanded = false;
    try {
      const held = await adjustStackAcresSeedStock(profile.id, STARTER_SEED_CROP, STARTER_SEED_COUNT);
      if (held === null) throw new Error("Could not shelve the starter seed.");
      seedLanded = true;
      const sack = await adjustStackAcresInventory(profile.id, "carrot", STARTER_CARROT_COUNT);
      if (sack === null) throw new Error("Could not shelve the starter carrots.");
    } catch (error) {
      // Whatever landed comes back out with the claim, so the next try is not a second helping.
      if (seedLanded) await adjustStackAcresSeedStock(profile.id, STARTER_SEED_CROP, -STARTER_SEED_COUNT).catch(() => null);
      await adjustStackAcresSecretLedger(profile.id, STARTER_SEEDS_LEDGER_KEY, -1).catch(() => null);
      throw error;
    }
  }
  return view(profile, now);
}

function careGiftKey(rungIndex: number): string {
  return `care_gift_rung_${rungIndex}`;
}

/** An atomic upsert returns the new count, so exactly one of two simultaneous claims sees 1. */
async function claimCareGiftRung(profileId: string, rungIndex: number): Promise<boolean> {
  const claimed = await adjustStackAcresSecretLedger(profileId, careGiftKey(rungIndex), 1);
  return claimed === 1;
}

async function claimedCareGiftRungs(profileId: string): Promise<number[]> {
  const held = await Promise.all(
    CARE_GIFT_LADDER.map((_rung, index) =>
      readStackAcresSecretLedgerQty(profileId, careGiftKey(index)),
    ),
  );
  return held.flatMap((quantity, index) => (quantity > 0 ? [index] : []));
}

/**
 * Tends one animal: free, and it moves no clock. `careStackAcresUnit`'s where clause is what enforces once per UTC
 * day; the check here only gives the second tap a sentence.
 */
export async function careForStackAcresAnimal(
  token: string,
  unitIdInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  const unitId = parseUnitId(unitIdInput);
  const profile = await ensureProfile(token);
  const today = stackacresExchangeDay(now);

  const unit = await getStackAcresUnit(profile.id, unitId);
  // Kept in step with `settleStackAcresHerd`, which tends every animal it settles by the same rules.
  if (!unit || !isTendable(unit)) {
    throw await refusal(profile.id, now, "There is nobody here to look after.", 404);
  }

  const stored: AnimalCare = {
    caredOn: unit.caredOn ?? null,
    careStreak: unit.careStreak ?? 0,
    careBonus: unit.careBonus ?? 0,
  };
  const name = await animalNameOf(profile.id, unit);
  if (hasCaredToday(stored, today)) {
    throw await refusal(profile.id, now, `${name} has already had your time today.`);
  }

  const next = applyCare(stored, today);
  const tended = await careStackAcresUnit(unit, next);
  if (!tended) {
    throw await refusal(profile.id, now, `${name} has already had your time today.`);
  }

  const gift = await handOverCareGift(profile.id, next.careStreak);

  await recordStoryEvents(profile.id, [{ kind: "cared", count: 1 }], now);
  return {
    ...(await view(profile, now)),
    cared: {
      unitId: unit.id,
      name,
      streak: next.careStreak,
      bonus: next.careBonus,
      gift,
    },
  };
}

/** Why there is nothing to collect from one that is not at work. */
const IDLE_MESSAGES: Readonly<Record<"young" | "resting", (name: string) => string>> = {
  young: (name) => `${name} is still growing up.`,
  resting: (name) => `${name} has earned a rest.`,
};

const NO_HERD_BOOK = "The herd book isn't open yet.";

/** The farm's animals and its book, both brought up to this moment, for an action about them. */
async function openHerdBook(profileId: string, now: Date): Promise<{ rows: StoredStackAcresUnit[]; herd: StoredHerd; records: Map<string, HerdRecord>; growDay: number }> {
  const [rows, read, growDay] = await Promise.all([listStackAcresUnits(profileId), readHerd(profileId), farmGrowDay(profileId, now)]);
  const herd = await keepHerd(profileId, read, rows, growDay);
  if (!herd) throw new StackAcresRequestError(NO_HERD_BOOK, 503, { round: await snapshots(profileId, now) });
  return { rows, herd, records: new Map(recordsOf(herd, rows).map((record) => [record.unitId, record])), growDay };
}

/**
 * Names an animal. Costs nothing, and a blank puts back the name it came with.
 *
 * The text is the player's own, so it is cleaned and bounded here whatever the
 * browser sent (`animalNameFrom`). Nobody but its owner is ever shown it: an
 * animal is only drawn on the farm it lives on.
 */
export async function nameStackAcresAnimalFor(
  token: string,
  input: { unitId: string; name: string },
  now = new Date(),
): Promise<StackAcresActionResult> {
  const unitId = parseUnitId(input.unitId);
  const profile = await ensureProfile(token);
  const name = animalNameFrom(input.name);
  if (name === null) {
    throw new StackAcresRequestError(`Use up to ${NAME_MAX} characters, with at least one letter or number.`, 400, { round: await snapshots(profile.id, now) });
  }
  const { rows, records, growDay } = await openHerdBook(profile.id, now);
  const row = rows.find((candidate) => candidate.id === unitId);
  if (!row || !isTendable(row)) {
    throw new StackAcresRequestError("There is nobody here to name.", 404, { round: await snapshots(profile.id, now) });
  }
  // A leased animal, a hog or a steer has no page until somebody names it.
  if (!records.has(unitId)) await keepStackAcresHerd(profile.id, growDay, [arrivalOf(row)]);
  if (!(await nameStackAcresAnimal(profile.id, unitId, name === "" ? null : name))) {
    throw new StackAcresRequestError("That moved on.", 409, { round: await snapshots(profile.id, now) });
  }
  return { ...(await view(profile, now)), named: { unitId, name: name === "" ? unitName({ ...row, life: undefined }) : name } };
}

/**
 * Pairs two animals to have young. A SINK: the Gold leaves first and comes back
 * if the write does not land, the order every purchase here keeps. The rules
 * (season, age, kin, today's visit) are `matchProblem`'s; the database holds the
 * one a race could break, a pairing each a farm year.
 */
export async function pairStackAcresAnimalsFor(
  token: string,
  input: { unitId: string; withId: string },
  now = new Date(),
): Promise<StackAcresActionResult> {
  const [unitId, withId] = [parseUnitId(input.unitId), parseUnitId(input.withId)];
  const profile = await ensureProfile(token);
  const today = stackacresExchangeDay(now);
  const { rows, herd, records, growDay } = await openHerdBook(profile.id, now);
  const [a, b] = [records.get(unitId), records.get(withId)];
  if (!a || !b || !isKeptAnimal(a.stock)) {
    throw new StackAcresRequestError("Pick two of your own animals.", 404, { round: await snapshots(profile.id, now) });
  }
  const rowOf = new Map(rows.map((row) => [row.id, row]));
  const nameOf = (record: HerdRecord) => record.name ?? unitName({ id: record.unitId, stock: rowOf.get(record.unitId)!.stock });
  const problem = matchProblem(a, b, { days: herd.days, growDay, tended: (id) => rowOf.get(id)?.caredOn === today, nameOf });
  if (problem) throw new StackAcresRequestError(problem, 409, { round: await snapshots(profile.id, now) });

  const price = pairingPrice(a.stock);
  const { carryDays } = LIVES[a.stock];
  await payForChange(profile.id, now, {
    gold: price,
    reason: "stackacres_pairing",
    short: `Pairing them costs ${price.toLocaleString()} Gold.`,
    change: async () => {
      if (!(await pairStackAcresAnimals(profile.id, unitId, withId, carryDays, yearOf(growDay)))) {
        throw new StackAcresRequestError("That moved on.", 409);
      }
    },
    landed: async () =>
      (await readHerd(profile.id))?.animals.find((animal) => animal.unitId === unitId)?.expecting?.withId === withId,
  });
  return { ...(await viewAfresh(token, now)), paired: { unitId, withId, names: [nameOf(a), nameOf(b)], days: carryDays } };
}

/**
 * Brings home the young one a parent is due. Free: the pairing paid for it. It
 * takes a place in the pen like any other, so a full one keeps the parent
 * waiting, and nothing is lost by waiting.
 *
 * What it is made of is rolled here, once, and written with it.
 */
export async function welcomeStackAcresYoungFor(token: string, input: { unitId: string }, now = new Date()): Promise<StackAcresActionResult> {
  const unitId = parseUnitId(input.unitId);
  const profile = await ensureProfile(token);
  const today = stackacresExchangeDay(now);
  const { rows, herd, records } = await openHerdBook(profile.id, now);
  const parent = records.get(unitId);
  const row = rows.find((candidate) => candidate.id === unitId);
  if (!parent?.expecting || !row || !isKeptAnimal(row.stock)) {
    throw new StackAcresRequestError("There is no young one due.", 404, { round: await snapshots(profile.id, now) });
  }
  if (parent.expecting.dueOn > herd.days) {
    throw new StackAcresRequestError("Not yet. Give it a few more days.", 409, { round: await snapshots(profile.id, now) });
  }
  const other = [...herd.animals, ...herd.gone].find((animal) => animal.unitId === parent.expecting!.withId) ?? parent;
  const wellCared = [unitId, other.unitId].every((id) => {
    const cared = rows.find((candidate) => candidate.id === id);
    return cared ? liveCareStreak({ caredOn: cared.caredOn ?? null, careStreak: cared.careStreak ?? 0, careBonus: 0 }, today) >= 7 : false;
  });
  const def = STACKACRES_CATALOGUE[row.stock];
  const words = KIND_WORDS[row.stock];
  const born = await welcomeStackAcresYoung(profile.id, row, await capacityFor(profile.id, row.stock), {
    stake: def.seedCost,
    yieldQuantity: baseYieldQuantity(row.stock),
    startedAt: now,
    readyAt: new Date(now.getTime() + def.durationMs),
    ...youngOf(parent, other, wellCared, secureRandom),
  });
  if (born === "no-room") {
    throw new StackAcresRequestError(`There's no room for a ${words.young} yet. Make a space and it will be here.`, 409, { round: await snapshots(profile.id, now) });
  }
  if (born === "not-due") {
    throw new StackAcresRequestError("That moved on.", 409, { round: await snapshots(profile.id, now) });
  }
  await standBeside(profile.id, born.unitId, row);
  return { ...(await view(profile, now)), born: { unitId: born.unitId, parentId: unitId } };
}

/**
 * Ray's gift for a care streak, if this one earns a rung nobody has claimed. It comes AFTER the tend is
 * written, never before: a gift handed out for a tend that then lost its race would be feed from nowhere.
 */
async function handOverCareGift(profileId: string, streak: number): Promise<{ servings: number; line: string } | null> {
  const earned = careGiftFor(streak, await claimedCareGiftRungs(profileId));
  if (!earned || !(await claimCareGiftRung(profileId, earned.index))) return null;
  try {
    await adjustStackAcresFeed(profileId, earned.rung.servings);
    return { servings: earned.rung.servings, line: earned.rung.line };
  } catch (error) {
    // The rung stays claimed. Ray is not going to hand the same sack over
    // twice because the barn's own write hiccuped, and a tend that quietly
    // succeeded is a better outcome than one that throws over a gift.
    console.error("stackacres.care_gift_failed", { profileId, error });
    return null;
  }
}

/**
 * Waters a dry crop, spending one unit from the watering can.
 *
 * The mirror of `feedStackAcres` on the crop track, and the same guarantee:
 * ready_at moves forward by however long the soil stood dry, so neglected
 * time is never credited as work, and the yield is untouched.
 *
 * The water is tipped out before the write it pays for and poured back if
 * that write fails, the same order feed keeps. Pipes water for free and
 * never come through here.
 *
 * Watering a crop that is not dry is a no-op: the soil is wet until the next
 * morning, and a second drink the same day would add nothing. Water counts
 * once per growing day per crop.
 */
/** The crop clock a hand-watering writes: settled up to `day`, then marked watered today. Shared by
 *  `waterStackAcres`, `waterStackAcresGroup` and the hired hand, including each one's own
 *  version-guard retry, which needs the identical math against a freshly re-read row. */
function waterClockFor(row: StoredStackAcresUnit, day: number): CropDays {
  const crop = cropDaysOf(row, day);
  if (!crop) throw new StackAcresRequestError("That does not grow in soil.", 400);
  return waterCrop(crop, day, false);
}

/**
 * A hand-watering adds one produce to this cycle, up to the cap. Automatic watering passes the stored value
 * through.
 */
function manualWaterCareBonus(row: StoredStackAcresUnit): number {
  return isStackAcresCrop(row.stock)
    ? Math.min(CARE_BONUS_CAP, (row.careBonus ?? 0) + 1)
    : row.careBonus ?? 0;
}

/** Writes a hand-watering, with the same stale-read retry as `feedWithServing`. */
async function waterByHand(
  profileId: string,
  unit: StoredStackAcresUnit,
  now: Date,
  day: number,
  irrigated: ReadonlySet<string>,
): Promise<StoredStackAcresUnit | null> {
  const water = (row: StoredStackAcresUnit) => waterStackAcresUnit(row, now, waterClockFor(row, day), manualWaterCareBonus(row));
  const watered = await water(unit);
  if (watered) return watered;
  const fresh = await getStackAcresUnit(profileId, unit.id);
  return fresh && fresh.status === "working" && STACKACRES_CATALOGUE[fresh.stock].needsWater && isStackAcresUnitDry(fresh, day, irrigated.has(fresh.id))
    ? water(fresh)
    : null;
}

export async function waterStackAcres(
  token: string,
  unitIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  const unitId = parseUnitId(unitIdInput);
  const profile = await ensureProfile(token);
  const [equipment, rows, day] = await Promise.all([
    readStackAcresEquipment(profile.id),
    listStackAcresUnits(profile.id),
    farmGrowDay(profile.id, now),
  ]);
  const capacity = waterCapacity(equipment);

  const unit = rows.find((row) => row.id === unitId);
  if (!unit || unit.status !== "working") {
    throw await refusal(profile.id, now, "Nothing here to water.", 404);
  }

  if (!STACKACRES_CATALOGUE[unit.stock].needsWater) {
    throw await refusal(profile.id, now, "That does not grow in soil.", 400);
  }
  // Wet ground is a no-op, not a refusal: a phone whose clock runs fast draws a Water button the server disagrees
  // with.
  const irrigated = await irrigatedUnitIdsFor(profile.id, rows);
  if (!isStackAcresUnitDry(unit, day, irrigated.has(unit.id))) return view(profile, now);

  const remaining = await adjustStackAcresWater(profile.id, -1, capacity);
  if (remaining === null) {
    throw await refusal(profile.id, now, "Your watering can is empty. Fill it at the well.", 400);
  }

  let watered: StoredStackAcresUnit | null;
  try {
    watered = await waterByHand(profile.id, unit, now, day, irrigated);
  } catch (error) {
    await adjustStackAcresWater(profile.id, 1, capacity).catch(() => null);
    throw error;
  }
  if (!watered) {
    await adjustStackAcresWater(profile.id, 1, capacity).catch(() => null);
    throw await refusal(profile.id, now, "That moved on.");
  }

  await Promise.all([recordStoryEvents(profile.id, [{ kind: "watered", count: 1 }], now), grantSkillXp(profile.id, "farming", SKILL_XP.water)]);
  return view(profile, now);
}

/** Waters every named unit still dry, until the can runs out. Only watering nobody is refused. */
export async function waterStackAcresGroup(
  token: string,
  unitIdsInput: readonly string[],
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const named = new Set(unitIdsInput.map((id) => parseUnitId(id)));

  const [equipment, rows, day] = await Promise.all([
    readStackAcresEquipment(profile.id),
    listStackAcresUnits(profile.id),
    farmGrowDay(profile.id, now),
  ]);
  const capacity = waterCapacity(equipment);
  const irrigated = await irrigatedUnitIdsFor(profile.id, rows);
  const dry = rows.filter(
    (row) =>
      named.has(row.id) &&
      row.status === "working" &&
      STACKACRES_CATALOGUE[row.stock].needsWater &&
      isStackAcresUnitDry(row, day, irrigated.has(row.id)),
  );
  if (dry.length === 0) {
    throw await refusal(profile.id, now, "Nothing here to water.", 404);
  }

  const poured = await pourWater(profile.id, dry.length, capacity);
  if (poured === 0) {
    throw await refusal(profile.id, now, "Your watering can is empty. Fill it at the well.", 400);
  }
  let wateredCount = 0;
  try {
    await sideBySide(
      dry.slice(0, poured),
      async (unit) => {
        const watered = await waterByHand(profile.id, unit, now, day, irrigated);
        if (watered) wateredCount += 1;
        return watered;
      },
      (row) => row !== null,
      (unit, error) => console.error("stackacres.water_failed", { profileId: profile.id, unitId: unit.id, error }),
    );
  } finally {
    // Whatever wasn't used goes back in the can.
    if (wateredCount < poured) await adjustStackAcresWater(profile.id, poured - wateredCount, capacity).catch(() => null);
  }
  if (wateredCount === 0) throw await refusal(profile.id, now, "That moved on.");

  await Promise.all([recordStoryEvents(profile.id, [{ kind: "watered", count: wateredCount }], now), grantSkillXp(profile.id, "farming", SKILL_XP.water * wateredCount)]);
  return view(profile, now);
}

/** Takes up to `wanted` from the can in one go, and says how much it got. */
async function pourWater(profileId: string, wanted: number, capacity: number): Promise<number> {
  let amount = Math.min(wanted, capacity);
  while (amount > 0) {
    if ((await adjustStackAcresWater(profileId, -amount, capacity)) !== null) return amount;
    amount = Math.min(amount - 1, await readStackAcresWater(profileId, capacity));
  }
  return 0;
}

export async function drawStackAcresWater(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await fillStackAcresWater(profile.id, waterCapacity(await readStackAcresEquipment(profile.id)));
  return view(profile, now);
}

const ENERGY_WRITE_ATTEMPTS = 5;

const ENERGY_BUSY = "Catch your breath and try that again.";

/** Random, so swings that arrived together do not retry together. */
function energyRetryPause(attempt: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, Math.random() * 10 * 2 ** attempt));
}

/** Null when a spend would go below zero. */
async function moveStackAcresEnergy(
  profileId: string,
  delta: number,
  now: Date,
): Promise<StackAcresEnergyAnchor | null> {
  for (let attempt = 0; attempt < ENERGY_WRITE_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await energyRetryPause(attempt);
    const stored = await readStackAcresEnergy(profileId);
    const next = applyEnergyDelta(stored, delta, now);
    if (!next) return null;
    if (await writeStackAcresEnergy(profileId, stored?.version ?? 0, next)) return next;
  }
  throw await refusal(profileId, now, ENERGY_BUSY);
}

/** Writes a level, not a delta, so a swing landing in between is simply overwritten. */
async function restStackAcresEnergy(profileId: string, now: Date): Promise<StackAcresEnergyAnchor> {
  for (let attempt = 0; attempt < ENERGY_WRITE_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await energyRetryPause(attempt);
    const stored = await readStackAcresEnergy(profileId);
    const next = restedEnergy(now);
    if (await writeStackAcresEnergy(profileId, stored?.version ?? 0, next)) return next;
  }
  throw await refusal(profileId, now, ENERGY_BUSY);
}

/**
 * The fish was settled at the bite and is worked out again here (./stackacres-fishing.ts), never taken from the
 * client. `report.cast` (0 to 1) is the player's own reported skill and only moves the odds.
 */
export async function catchStackAcresFish(
  token: string,
  report: CastReport & { hookedAt?: number },
  now = new Date(),
): Promise<StackAcresActionResult> {
  const { bait } = report;
  const profile = await ensureProfile(token);
  const castEnergy = await fitnessDrain(profile.id, FISHING_CAST_ENERGY);
  const spent = await moveStackAcresEnergy(profile.id, -castEnergy, now);
  if (!spent) {
    throw await refusal(profile.id, now, TOO_TIRED_TO_FISH);
  }
  const refundEnergy = () => moveStackAcresEnergy(profile.id, castEnergy, now).catch(() => null);
  if (bait) {
    let baitLeft: number | null;
    try {
      baitLeft = await adjustStackAcresInventory(profile.id, FISHING_BAIT_ITEM, -1);
    } catch (error) {
      await refundEnergy();
      throw error;
    }
    if (baitLeft === null) {
      await refundEnergy();
      throw await refusal(profile.id, now, "You have no radishes for bait.");
    }
  }
  let bite: Bite;
  let news: "new" | "record" | null;
  try {
    const [skills, log] = await Promise.all([readStackAcresSkillXp(profile.id), fishLogOrEmpty(profile.id)]);
    bite = biteFor(profile.id, skills.fishing, report, settledHookedAt(report.hookedAt, now.getTime()));
    news = catchNews(log, bite.species, bite.length);
  } catch (error) {
    if (bait) await adjustStackAcresInventory(profile.id, FISHING_BAIT_ITEM, 1).catch(() => null);
    await refundEnergy();
    throw error;
  }
  const { species } = bite;
  try {
    await adjustStackAcresInventory(profile.id, species, 1);
  } catch (error) {
    if (bait) await adjustStackAcresInventory(profile.id, FISHING_BAIT_ITEM, 1).catch(() => null);
    await refundEnergy();
    throw error;
  }
  await Promise.all([
    recordStoryEvents(profile.id, [{ kind: "fish-caught", species }], now),
    grantSkillXp(profile.id, "fishing", SKILL_XP.fish),
    // The fish is in the bag either way. A hiccup here only costs a line in the log.
    recordStackAcresCatch(profile.id, species, bite.length).catch((error) => console.error("stackacres.fish_log_failed", { profileId: profile.id, species, error })),
  ]);
  return { ...(await view(profile, now)), fishCaught: { ...bite, news } };
}

/** The Fish Log, or an empty one if it can't be read: it is a record, and never a reason the farm won't open. */
async function fishLogOrEmpty(profileId: string): Promise<FishLog> {
  try {
    return await readStackAcresFishLog(profileId);
  } catch (error) {
    console.error("stackacres.fish_log_unread", { profileId, error });
    return EMPTY_FISH_LOG;
  }
}

/** The food debit and the energy credit are one transaction (`eat_homestead_food`). */
export async function eatStackAcresFoodAction(
  token: string,
  itemInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isFoodItem(itemInput)) throw new StackAcresRequestError("You can't eat that.", 400);
  const item: FoodItem = itemInput;
  const profile = await ensureProfile(token);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const stored = await readStackAcresEnergy(profile.id);
    if (energyAt(stored, now) >= ENERGY_MAX) {
      throw await refusal(profile.id, now, "You're full of energy already.");
    }
    const next = applyEnergyDelta(stored, FOOD_ENERGY[item], now);
    if (!next) break;
    const eaten = await eatStackAcresFoodRow(profile.id, item, stored?.version ?? 0, next);
    if (eaten === "eaten") return view(profile, now);
    if (eaten === "no-food") {
      throw await refusal(profile.id, now, `You don't have any ${MACHINE_ITEM_CATALOGUE[item].label} to eat.`);
    }
  }
  throw await refusal(profile.id, now, "That moved on.");
}

const LOUNGE_SNACK_SPEND = "stackacres_lounge_refreshment";

/** The energy lands on the spot and nothing goes in the pack, so a snack can never be sold back. */
export async function buyStackAcresLoungeRefreshment(
  token: string,
  itemInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isLoungeSnack(itemInput)) throw new StackAcresRequestError("The barkeep doesn't serve that.", 400);
  const item = itemInput;
  const { price } = LOUNGE_SNACKS[item];
  const profile = await ensureProfile(token);
  const before = energyAt(await readStackAcresEnergy(profile.id), now);
  if (before >= ENERGY_MAX) {
    throw await refusal(profile.id, now, LOUNGE_FULL_OF_ENERGY);
  }
  const bought = await goldMovesSince(profile.id, LOUNGE_SNACK_SPEND, `${now.toISOString().slice(0, 10)}T00:00:00.000Z`);
  if (bought.length >= LOUNGE_SNACKS_A_DAY) throw await refusal(profile.id, now, LOUNGE_LAST_ORDERS);
  await payForChange(profile.id, now, {
    gold: price,
    reason: LOUNGE_SNACK_SPEND,
    short: `You need ${price.toLocaleString()} Gold.`,
    change: () => moveStackAcresEnergy(profile.id, loungeSnackEnergy(item), now),
    landed: async () => energyAt(await readStackAcresEnergy(profile.id), now) > before,
  });
  return viewAfresh(token, now);
}

// --- The Lantern Lounge ---

async function requireLounge(profileId: string, now: Date): Promise<LoungeState> {
  const state = await readLounge(profileId);
  if (!state) throw await refusal(profileId, now, "The Lounge isn't yours yet.", 404);
  return state;
}

/** Reads, changes and writes under a version guard, a few times. What the kitchen served since is banked first. */
async function changeLounge(
  profileId: string,
  now: Date,
  change: (state: LoungeState) => Partial<Omit<LoungeState, "version">>,
  write: typeof writeLounge = writeLounge,
): Promise<LoungeState> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const state = await requireLounge(profileId, now);
    const settled = settleLounge(state, now);
    const effective = { ...state, stock: settled.stock, till: settled.till };
    let changed: Partial<Omit<LoungeState, "version">>;
    try {
      changed = change(effective);
    } catch (error) {
      throw await withRound(profileId, now, error);
    }
    const next = {
      stock: changed.stock ?? effective.stock,
      till: changed.till ?? effective.till,
      collected: changed.collected ?? state.collected,
    };
    if (await write(profileId, state.version, next)) return { ...next, version: state.version + 1 };
  }
  throw await refusal(profileId, now, "Something else changed in the Lounge. Try again.");
}

export async function buyStackAcresLounge(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  if ((await readLounge(profile.id)) !== null) throw await refusal(profile.id, now, "The Lounge is already yours.");

  await payForChange(profile.id, now, {
    gold: LOUNGE_PRICE,
    reason: "stackacres_lounge_buy",
    short: `The Lounge costs ${LOUNGE_PRICE.toLocaleString()} Gold.`,
    change: async () => {
      if (!(await createLounge(profile.id, newLoungeState(now)))) {
        throw new StackAcresRequestError("The Lounge is already yours.", 409);
      }
    },
    landed: async () => (await readLounge(profile.id)) !== null,
  });
  return viewAfresh(token, now);
}

export async function stockStackAcresLounge(
  token: string,
  input: { item: string; quantity: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  if (!isLoungeMeal(input.item) || !Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw await refusal(profile.id, now, "Choose a meal the kitchen serves and a positive amount.", 400);
  }
  const item = input.item;
  await requireLounge(profile.id, now);
  if ((await adjustStackAcresInventory(profile.id, item, -input.quantity)) === null) {
    throw await refusal(profile.id, now, "You do not have enough of that.", 400);
  }
  const { fill, saved } = shelfFill(item, input.quantity, async () => {
    const lounge = await readLounge(profile.id);
    return lounge && { version: lounge.version, shelf: lounge.stock };
  });
  try {
    await changeLounge(profile.id, now, (state) => ({ stock: fill(state.version, state.stock) }));
  } catch (error) {
    await undoUnlessSaved(error, saved, () => returnItems(profile.id, [{ item, quantity: input.quantity }]));
  }
  return viewAfresh(token, now);
}

/** The till is emptied under its version guard with the receipt written alongside, so it is paid at most once. */
export async function collectStackAcresLoungeTill(token: string, now = new Date()): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  let pay = 0;
  const till = tillPayout<LoungeState>(now, "stackacres_lounge_till", "lounge", () => pay);
  await changeLounge(profile.id, now, (current) => {
    const reading = readLoungeTill(current.till, now);
    if (reading.pay <= 0) throw new StackAcresRequestError("Nothing in the till yet.", 409);
    pay = reading.pay;
    return { till: freshLoungeTill(now), collected: current.collected + reading.pay };
  }, till.write);
  await payReceipt(till.receipt(), profile.id);
  return { ...(await viewAfresh(token, now)), loungePaid: pay };
}

/**
 * Jumps the farm clock to the next 6 AM and fills energy. Energy goes first, so a failed fill leaves the clock
 * alone. Rain falls on both sides of the jump; a failed morning write is only logged, since `settleStackAcresRain`
 * catches up.
 */
export async function sleepStackAcres(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const nowMs = now.getTime();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const offset = await readStackAcresClockOffset(profile.id);
    if (!canSleepAt(gameHourAt(nowMs, offset))) throw new StackAcresRequestError(NOT_SLEEPY, 409);
    await waterRainyCrops(profile.id, now, growDayAt(nowMs, offset));
    await restStackAcresEnergy(profile.id, now);
    const nextOffset = offsetAfterSleep(nowMs, offset);
    if (await writeStackAcresClockOffset(profile.id, offset, nextOffset, now)) {
      try {
        await waterRainyCrops(profile.id, now, growDayAt(nowMs, nextOffset));
      } catch (error) {
        console.error("stackacres.morning_rain_failed", { profileId: profile.id, error });
      }
      return view(profile, now);
    }
  }
  throw new StackAcresRequestError("That moved on.", 409);
}

export async function settleStackAcresRain(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await waterRainyCrops(profile.id, now, await farmGrowDay(profile.id, now));
  return view(profile, now);
}

/**
 * A new farm's clock starts at 6 AM. Skipped once a hand is hired: he is paid by game day, and moving the clock
 * could shift a payday.
 */
export async function beginStackAcresDay(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const offset = await readStackAcresClockOffset(profile.id);
  if (offset === 0 && !(await readStackAcresHiredHand(profile.id))) {
    await writeStackAcresClockOffset(profile.id, 0, offsetAfterSleep(now.getTime(), 0), now);
  }
  return view(profile, now);
}

// --- The Deep Woods ---

function huntView(hunt: StoredHunt, gameDay: number, now: Date): HuntView {
  return {
    tagsLeft: tagsLeftIn(hunt.tags, gameWeekOf(gameDay)),
    daysLeft: daysLeftInWeek(gameDay),
    tagPrice: HUNTING_TAG_PRICE,
    perWeek: HUNTING_TAGS_PER_WEEK,
    quietMs: Math.max(0, hunt.quietUntilMs - now.getTime()),
    owned: hunt.owned,
  };
}

/** How long the woods stay quiet after the arrows go wide. */
const HUNT_SPOOKED_QUIET_MS = 60_000;
/** After a young one or a wounding hit. */
const HUNT_FOUL_QUIET_MS = 5 * 60_000;
const HUNT_ATTEMPT_LIFETIME_MS = 10 * 60_000;

const WOODS_ARE_STILL = "The woods are still. Give it a moment.";

/** The tag goes on the shelf only after the week's count is written; if the shelf fails, Gold and count go back. */
export async function buyStackAcresHuntingTag(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { boughtTag: true }> {
  const profile = await ensureProfile(token);
  const day = await farmGameDay(profile.id, now);
  const week = gameWeekOf(day);
  const hunt = await readStackAcresHunt(profile.id);
  const nextTags = afterBuyingTag(hunt.tags, week);
  if (!nextTags) {
    throw await refusal(profile.id, now, tagLimitMessage(day));
  }
  const tagsHeld = async () => (await readStackAcresInventory(profile.id)).hunting_tag ?? 0;
  const held = await tagsHeld();
  const landed = async () => (await tagsHeld()) > held;

  await payForChange(profile.id, now, {
    gold: HUNTING_TAG_PRICE,
    reason: "stackacres_hunting_tag",
    short: `A Hunting Tag costs ${HUNTING_TAG_PRICE} Gold.`,
    change: async () => {
      if (!(await writeStackAcresHunt(profile.id, hunt.version, { ...hunt, tags: nextTags }, now))) {
        throw new StackAcresRequestError("The store was busy. Try that again.", 409);
      }
      try {
        await adjustStackAcresInventory(profile.id, "hunting_tag", 1);
      } catch (error) {
        if (await landed().catch(() => false)) return;
        const current = await readStackAcresHunt(profile.id).catch(() => null);
        if (current) {
          await writeStackAcresHunt(profile.id, current.version, { ...current, tags: hunt.tags }, now).catch(() => false);
        }
        throw error;
      }
    },
    landed,
  });
  return { ...(await viewAfresh(token, now)), boughtTag: true };
}

/** Bought once and kept. The rifle also wants the Hunting level. */
export async function buyStackAcresHuntingWeapon(
  token: string,
  input: { weapon: HuntingWeapon },
  now = new Date(),
): Promise<StackAcresView & { boughtWeapon: HuntingWeapon }> {
  const profile = await ensureProfile(token);
  const { weapon } = input;
  const label = WEAPON_LABELS[weapon].toLowerCase();
  const hunt = await readStackAcresHunt(profile.id);
  if (hunt.owned[weapon]) throw await refusal(profile.id, now, `You already own the ${label}.`);
  if (weapon === "rifle" && !rifleUnlocked(await readStackAcresSkillXp(profile.id))) {
    throw await refusal(profile.id, now, `The rifle needs Hunting level ${RIFLE_HUNTING_LEVEL}.`);
  }

  await payForChange(profile.id, now, {
    gold: WEAPON_PRICES[weapon],
    reason: "stackacres_hunting_weapon",
    short: `The ${label} costs ${WEAPON_PRICES[weapon].toLocaleString("en-US")} Gold.`,
    change: async () => {
      const owned = { ...hunt.owned, [weapon]: true };
      if (!(await writeStackAcresHunt(profile.id, hunt.version, { ...hunt, owned }, now))) {
        throw new StackAcresRequestError("The store was busy. Try that again.", 409);
      }
    },
    landed: async () => (await readStackAcresHunt(profile.id)).owned[weapon],
  });
  return { ...(await viewAfresh(token, now)), boughtWeapon: weapon };
}

/** The animal is rolled here. A refused sighting quiets the woods for a moment so it cannot be rerolled for free. */
export async function startStackAcresHunt(
  token: string,
  input: { assist: boolean; weapon: HuntingWeapon },
  now = new Date(),
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  const hunt = await readStackAcresHunt(profile.id);
  const { weapon } = input;
  if (!hunt.owned[weapon]) {
    throw await refusal(profile.id, now, `You need a ${WEAPON_LABELS[weapon].toLowerCase()} for that. Ray sells it in the Barn, under Hunting.`);
  }
  if (hunt.quietUntilMs > now.getTime()) {
    throw await refusal(profile.id, now, WOODS_ARE_STILL);
  }

  const [skills, inventory, clockOffset] = await Promise.all([
    readStackAcresSkillXp(profile.id),
    readStackAcresInventory(profile.id),
    readStackAcresClockOffset(profile.id),
  ]);
  const level = levelForXp(skills.hunting);
  const species = rollTrail({ weapon, tag: (inventory.hunting_tag ?? 0) >= 1, hour: gameHourAt(now.getTime(), clockOffset) });

  const stalkEnergy = drainedEnergy(HUNTING_STALK_ENERGY, levelForXp(skills.fitness));
  const spent = await moveStackAcresEnergy(profile.id, -stalkEnergy, now);
  if (!spent) {
    throw await refusal(profile.id, now, TOO_TIRED_TO_HUNT);
  }
  const attempt = {
    id: randomUUID(),
    species,
    weapon,
    seed: randomInt(1, 2 ** 31 - 1),
    assist: input.assist,
    startedAtMs: now.getTime(),
  };
  let landed = false;
  try {
    landed = await writeStackAcresHunt(profile.id, hunt.version, { ...hunt, attempt }, now);
  } finally {
    if (!landed) await moveStackAcresEnergy(profile.id, stalkEnergy, now).catch(() => null);
  }
  if (!landed) {
    throw await refusal(profile.id, now, "The woods were busy. Try that again.");
  }
  return {
    ...(await view(profile, now)),
    huntStarted: { attemptId: attempt.id, species, weapon, level, seed: attempt.seed, assist: attempt.assist },
  };
}

/**
 * The browser reports only its timings; the shot is replayed from the attempt's own seed, so a client cannot claim
 * a clean shot it did not make.
 */
export async function takeStackAcresShot(
  token: string,
  input: { attemptId: string; stalk: number; young?: boolean; antlers?: boolean; arrows: readonly Arrow[] },
  now = new Date(),
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  const hunt = await readStackAcresHunt(profile.id);
  const attempt = hunt.attempt;
  if (!attempt || attempt.id !== input.attemptId) {
    throw await refusal(profile.id, now, "That hunt is over.");
  }
  const elapsed = now.getTime() - attempt.startedAtMs;
  if (elapsed > HUNT_ATTEMPT_LIFETIME_MS) {
    await writeStackAcresHunt(profile.id, hunt.version, { ...hunt, attempt: null }, now).catch(() => false);
    throw await refusal(profile.id, now, "The animal wandered off.");
  }

  const [skills, held] = await Promise.all([readStackAcresSkillXp(profile.id), readStackAcresInventory(profile.id)]);
  const params: ShotParams = {
    species: attempt.species,
    weapon: attempt.weapon,
    level: levelForXp(skills.hunting),
    assist: attempt.assist,
    seed: attempt.seed,
    stalk: input.stalk,
    // Only the browser knows which of the band he raised on. Claiming a grown one gains nothing a grown one would not.
    young: input.young ?? false,
    antlers: input.antlers ?? false,
  };
  const problem = arrowsProblem(params, input.arrows);
  if (problem) throw await refusal(profile.id, now, problem, 400);
  if (elapsed < input.arrows[input.arrows.length - 1].releaseMs + HUNT_MIN_STALK_MS) {
    throw await refusal(profile.id, now, "That shot came too fast.", 400);
  }
  const landed = resolveArrows(params, input.arrows);

  const species = attempt.species;
  const settle = (quietMs: number) =>
    writeStackAcresHunt(
      profile.id,
      hunt.version,
      { ...hunt, attempt: null, quietUntilMs: quietMs > 0 ? now.getTime() + quietMs : hunt.quietUntilMs },
      now,
    );
  const lost = async () => await refusal(profile.id, now, "That shot was already settled.");

  const scored = { zone: landed.zone, species, stalk: input.stalk, shot: landed.score };
  if (landed.zone === "miss") {
    if (!(await settle(HUNT_SPOOKED_QUIET_MS))) throw await lost();
    return {
      ...(await view(profile, now)),
      shot: { ...scored, spooked: landed.miss ? MISS_WORDS[landed.miss] : "It got away.", xp: 0 },
    };
  }

  if (landed.foul) {
    if (!(await settle(HUNT_FOUL_QUIET_MS))) throw await lost();
    // It was taken all the same, so the tag goes with it.
    const spent = isBigGame(species) && (await adjustStackAcresInventory(profile.id, "hunting_tag", -1)) !== null;
    const where = landed.foul === "wounded" && landed.part ? `${PART_WORDS[landed.part]} ` : "";
    const words = `${where}${FOUL_WORDS[landed.foul]}${spent ? " Your tag is spent." : ""}`;
    return { ...(await view(profile, now)), shot: { ...scored, foul: landed.foul, spooked: words, xp: 0 } };
  }

  // Every hit that is not a heart or lung shot was a foul, above.
  const quality = landed.zone as ShotQuality;
  if (!(await settle(0))) throw await lost();

  if (isBigGame(species)) {
    const left = await adjustStackAcresInventory(profile.id, "hunting_tag", -1);
    if (left === null) {
      return {
        ...(await view(profile, now)),
        shot: { ...scored, spooked: "You had no tag left, so you let it go.", xp: 0 },
      };
    }
  }

  let harvest = harvestYield(species, quality);
  const bagged = async (item: MachineItemId) => ((await readStackAcresInventory(profile.id))[item] ?? 0) > (held[item] ?? 0);
  // A fox or a coyote is taken for its pelt alone, so there the pelt is the write that has to land.
  const [first, count] = harvest.quantity > 0 ? [harvest.item, harvest.quantity] : (["pelt", harvest.pelts] as const);
  try {
    await adjustStackAcresInventory(profile.id, first, count);
  } catch (error) {
    await undoUnlessSaved(error, () => bagged(first), async () => {
      if (isBigGame(species)) await adjustStackAcresInventory(profile.id, "hunting_tag", 1);
    });
  }
  if (harvest.quantity > 0 && harvest.pelts > 0) {
    try {
      await adjustStackAcresInventory(profile.id, "pelt", harvest.pelts);
    } catch (error) {
      // The meat is in the bag, so the kill stands and its tag stays spent.
      console.error("stackacres.pelts_failed", { profileId: profile.id, species, error });
      if (!(await bagged("pelt").catch(() => false))) harvest = { ...harvest, pelts: 0 };
    }
  }
  const xp = huntingXp(species, quality);
  await grantSkillXp(profile.id, "hunting", xp);
  return { ...(await view(profile, now)), shot: { ...scored, harvest, xp } };
}

export async function abandonStackAcresHunt(token: string, attemptId: string | undefined, now = new Date()): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  const hunt = await readStackAcresHunt(profile.id);
  if (hunt.attempt && hunt.attempt.id === attemptId) {
    await writeStackAcresHunt(profile.id, hunt.version, { ...hunt, attempt: null }, now).catch(() => false);
  }
  return view(profile, now);
}

const FENCE_IN_THE_WAY = "There's a fence there.";

const GREENHOUSE_IN_THE_WAY = "The Greenhouse is in the way.";

export async function placeStackAcresFencePiece(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);
  if (!isFenceableMapTile(tx, ty)) throw new StackAcresRequestError(FENCE_NOT_HERE, 400);
  const [ownership, greenhouse, beds, sprinklers, paths, buildings] = await Promise.all([
    requireOwnedGround(profile.id, [{ mx: tx, my: ty }], now).then(() => null, (error: unknown) => error),
    readStackAcresGreenhouse(profile.id),
    listStackAcresSoilTiles(profile.id),
    listStackAcresSprinklers(profile.id),
    listStackAcresPaths(profile.id),
    listEmpireBuildings(profile.id),
  ]);
  if (ownership) throw ownership;
  if (builtSquares(buildings).has(`${tx},${ty}`)) {
    throw await refusal(profile.id, now, BUILDING_IN_THE_WAY);
  }
  if (greenhouseCovers(greenhouse, tx, ty)) {
    throw await refusal(profile.id, now, GREENHOUSE_IN_THE_WAY);
  }
  const { tx: sx, ty: sy } = mapToSoilTile(tx, ty);
  if (beds.some((bed) => bed.tx === sx && bed.ty === sy)) {
    throw await refusal(profile.id, now, "There's a bed there.");
  }
  if (sprinklers.some((sprinkler) => sprinkler.tx === sx && sprinkler.ty === sy)) {
    throw await refusal(profile.id, now, "There's a sprinkler there.");
  }
  if (paths.some((piece) => piece.tx === tx && piece.ty === ty)) {
    throw await refusal(profile.id, now, PATH_IN_THE_WAY);
  }
  const outcome = await placeFenceRow(profile.id, tx, ty);
  if (outcome === "short") throw await refusal(profile.id, now, FENCE_NEEDS_WOOD, 400);
  if (outcome === "full") throw await refusal(profile.id, now, FENCE_FULL);
  // "taken" is a second tap on a piece that already went up: nothing to say.
  return view(profile, now);
}

export async function removeStackAcresFencePiece(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await removeFenceRow(profile.id, Math.trunc(input.tx), Math.trunc(input.ty));
  return view(profile, now);
}

export async function placeStackAcresAnimal(
  token: string,
  input: { unitId: string; tx: number; ty: number; area?: "homestead" | "empire" },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const area = input.area ?? "homestead";
  const mapTx = area === "empire" ? FAR_FIELD_MAP_X + input.tx : input.tx;
  const [units, beds, fences, dogs, greenhouse, buildings, obstacleStates] = await Promise.all([
    listStackAcresUnits(profile.id),
    listStackAcresSoilTiles(profile.id),
    listStackAcresFences(profile.id),
    listStackAcresGuardDogs(profile.id),
    readStackAcresGreenhouse(profile.id),
    listEmpireBuildings(profile.id),
    listStackAcresLandObstacleStates(profile.id),
  ]);
  const unit = units.find((candidate) => candidate.id === input.unitId);
  if (!unit || !isHerdStock(unit.stock)) throw new StackAcresRequestError("That isn't one of your animals.", 404);
  await requireLivestockBuilding(profile.id, unit.stock);
  const obstacle = area === "empire" ? farFieldObstacleOnMapTile(input.tx, input.ty) : cropFieldObstacleOnMapTile(input.tx, input.ty);
  if (obstacle && !obstacleStates[obstacle.id]?.clearedAt) throw await refusal(profile.id, now, OVERGROWN_SQUARE);

  if (builtSquares(buildings).has(`${mapTx},${input.ty}`)) {
    throw await refusal(profile.id, now, BUILDING_IN_THE_WAY);
  }

  // A dog's square counts as an animal's: nothing stands on the dog.
  const problem = herdPlacementProblem(mapTx, input.ty, {
    beds: new Set(
      beds.map((bed) => {
        const { mx, my } = soilToMapTile(bed.tx, bed.ty);
        return herdKey(mx, my);
      }),
    ),
    fences: new Set(fences.map((piece) => herdKey(piece.tx, piece.ty))),
    animals: new Set([...herdSquares(units, unit.id), ...dogSquares(dogs)]),
  }, area);
  if (problem) {
    throw await refusal(profile.id, now, HERD_PLACEMENT_MESSAGES[problem], problem === "off_yard" ? 400 : 409);
  }

  if (area === "homestead" && greenhouseCovers(greenhouse, mapTx, input.ty)) {
    throw await refusal(profile.id, now, GREENHOUSE_IN_THE_WAY);
  }

  const outcome = await setStackAcresUnitPosition(profile.id, unit.id, { tx: mapTx, ty: input.ty });
  if (outcome === "missing") throw new StackAcresRequestError("That isn't one of your animals.", 404);
  if (outcome === "taken") {
    throw await refusal(profile.id, now, HERD_PLACEMENT_MESSAGES.occupied);
  }
  return view(profile, now);
}

/** The ground of one map as the herd is set down on it, and whether a square will take an animal with `held` already taken. */
async function herdGroundFor(profileId: string, area: "homestead" | "empire") {
  const [units, beds, fences, dogs, greenhouse, buildings, obstacleStates] = await Promise.all([
    listStackAcresUnits(profileId),
    listStackAcresSoilTiles(profileId),
    listStackAcresFences(profileId),
    listStackAcresGuardDogs(profileId),
    readStackAcresGreenhouse(profileId),
    listEmpireBuildings(profileId),
    listStackAcresLandObstacleStates(profileId),
  ]);
  const built = builtSquares(buildings);
  const bedKeys = new Set(
    beds.map((bed) => {
      const { mx, my } = soilToMapTile(bed.tx, bed.ty);
      return herdKey(mx, my);
    }),
  );
  const fenceKeys = new Set(fences.map((piece) => herdKey(piece.tx, piece.ty)));
  const fits = (tx: number, ty: number, held: ReadonlySet<string>): boolean => {
    if (built.has(`${tx},${ty}`)) return false;
    if (area === "homestead" && greenhouseCovers(greenhouse, tx, ty)) return false;
    const obstacle = area === "empire" ? farFieldObstacleOnMapTile(tx - FAR_FIELD_MAP_X, ty) : cropFieldObstacleOnMapTile(tx, ty);
    if (obstacle && !obstacleStates[obstacle.id]?.clearedAt) return false;
    return herdPlacementProblem(tx, ty, { beds: bedKeys, fences: fenceKeys, animals: held }, area) === null;
  };
  return { units, dogs, fits };
}

/** How far from its parent a young one may be set down, in squares. */
const BESIDE_REACH = 4;

/**
 * Stands a new young one on the nearest open square to its parent. Best effort:
 * it is already born, so a crowded yard only means the player sets it down
 * themselves, like an animal just bought.
 */
async function standBeside(profileId: string, unitId: string, parent: StoredStackAcresUnit): Promise<void> {
  const { mapTx, mapTy } = parent;
  if (!isHerdStock(parent.stock) || mapTx == null || mapTy == null) return;
  try {
    const { units, dogs, fits } = await herdGroundFor(profileId, mapTx >= FAR_FIELD_MAP_X ? "empire" : "homestead");
    const held = new Set([...herdSquares(units), ...dogSquares(dogs)]);
    const near: { tx: number; ty: number; far: number }[] = [];
    for (let dy = -BESIDE_REACH; dy <= BESIDE_REACH; dy += 1) {
      for (let dx = -BESIDE_REACH; dx <= BESIDE_REACH; dx += 1) near.push({ tx: mapTx + dx, ty: mapTy + dy, far: Math.hypot(dx, dy) });
    }
    for (const { tx, ty } of near.sort((a, b) => a.far - b.far)) {
      if (fits(tx, ty, held) && (await setStackAcresUnitPosition(profileId, unitId, { tx, ty })) === "ok") return;
    }
  } catch (error) {
    console.error("stackacres.young_not_placed", { profileId, unitId, error });
  }
}

/**
 * The end of a round-up (lib/stackacres/herd-mind.ts): each animal is set down on the square the player drove
 * it to, and counts as looked after today.
 *
 * NO GOLD MOVES, the same as `placeStackAcresAnimal` and `careForStackAcresAnimal`, whose rules these are. The
 * browser names squares and nothing else: every one is checked here against the map, the beds, the fences, the
 * buildings and everyone else's square, and one that will not do is skipped while the rest settle. Tending is
 * still once per animal per UTC day, guarded in the write itself, so a second round-up the same day moves
 * animals and earns nothing.
 *
 * An animal whose square another one is taking is lifted first, because no two may hold one square even for a
 * moment (the database's unique index). If the answer is lost half way, it waits to be set down again. It is
 * never lost.
 */
export async function settleStackAcresHerd(
  token: string,
  input: { moves: readonly HerdMove[]; area?: "homestead" | "empire" },
  now = new Date(),
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  const area = input.area ?? "homestead";
  const offset = area === "empire" ? FAR_FIELD_MAP_X : 0;
  const { units, dogs, fits: fitsGround } = await herdGroundFor(profile.id, area);

  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const moving = new Map<string, { unit: StoredStackAcresUnit; tx: number; ty: number }>();
  for (const move of input.moves.slice(0, SETTLE_MAX)) {
    const unit = byId.get(move.unitId);
    if (unit && isHerdStock(unit.stock) && !moving.has(unit.id)) moving.set(unit.id, { unit, tx: offset + move.tx, ty: move.ty });
  }
  for (const stock of new Set([...moving.values()].map(({ unit }) => unit.stock))) await requireLivestockBuilding(profile.id, stock);

  // Everyone who is staying put holds their square; everyone being settled has let go of theirs.
  const held = new Set([
    ...herdSquares(units.filter((unit) => !moving.has(unit.id))),
    ...dogSquares(dogs),
  ]);
  const landing: { unit: StoredStackAcresUnit; tx: number; ty: number }[] = [];
  const leaveBe = (move: { unit: StoredStackAcresUnit }) => {
    if (move.unit.mapTx != null && move.unit.mapTy != null) held.add(herdKey(move.unit.mapTx, move.unit.mapTy));
  };
  const fits = ({ tx, ty }: { tx: number; ty: number }) => fitsGround(tx, ty, held);
  // Whoever cannot land keeps the square they had, so nobody else may take it. That can turn down one more, so go round until it stops.
  let waiting = [...moving.values()];
  for (let turned = true; turned; ) {
    turned = false;
    waiting = waiting.filter((move) => {
      if (fits(move)) return true;
      leaveBe(move);
      turned = true;
      return false;
    });
  }
  for (const move of waiting) {
    const key = herdKey(move.tx, move.ty);
    if (held.has(key)) continue;
    held.add(key);
    landing.push(move);
  }
  if (landing.length === 0) {
    throw new StackAcresRequestError("There's no clear ground here for them.", 409, { round: await snapshots(profile.id, now) });
  }

  const wanted = new Set(landing.map((move) => herdKey(move.tx, move.ty)));
  const inTheWay = landing.filter(({ unit, tx, ty }) => {
    if (unit.mapTx == null || unit.mapTy == null || (unit.mapTx === tx && unit.mapTy === ty)) return false;
    return wanted.has(herdKey(unit.mapTx, unit.mapTy));
  });
  await Promise.all(inTheWay.map(({ unit }) => setStackAcresUnitPosition(profile.id, unit.id, null)));
  const outcomes = await Promise.all(
    landing.map(async (move) => ({
      move,
      outcome:
        move.unit.mapTx === move.tx && move.unit.mapTy === move.ty
          ? ("ok" as const)
          : await setStackAcresUnitPosition(profile.id, move.unit.id, { tx: move.tx, ty: move.ty }),
    })),
  );
  const settled = outcomes.filter(({ outcome }) => outcome === "ok").map(({ move }) => move.unit);

  const today = stackacresExchangeDay(now);
  const cares = await Promise.all(
    settled.map(async (unit) => {
      const stored: AnimalCare = { caredOn: unit.caredOn ?? null, careStreak: unit.careStreak ?? 0, careBonus: unit.careBonus ?? 0 };
      if (!isTendable(unit) || hasCaredToday(stored, today)) return 0;
      const next = applyCare(stored, today);
      return (await careStackAcresUnit(unit, next)) ? next.careStreak : 0;
    }),
  );
  const tended = cares.filter((streak) => streak > 0).length;
  let gift: { servings: number; line: string } | null = null;
  if (tended > 0) {
    gift = await handOverCareGift(profile.id, Math.max(...cares));
    await recordStoryEvents(profile.id, [{ kind: "cared", count: tended }], now);
  }
  return { ...(await view(profile, now)), herdSettled: { unitIds: settled.map((unit) => unit.id), tended, gift } };
}

/** Lifts a placed sheep or cow so it can be set down somewhere else. It gives nothing back: it was never sold. */
export async function pickUpStackAcresAnimal(
  token: string,
  input: { unitId: string },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const units = await listStackAcresUnits(profile.id);
  const unit = units.find((candidate) => candidate.id === input.unitId);
  if (!unit || !isHerdStock(unit.stock)) throw new StackAcresRequestError("That isn't one of your animals.", 404);
  const outcome = await setStackAcresUnitPosition(profile.id, unit.id, null);
  if (outcome === "missing") throw new StackAcresRequestError("That isn't one of your animals.", 404);
  return view(profile, now);
}

const ACRE_ALREADY_OWNED = "You already own that acre.";
const ACRE_PRICE_MOVED = "Another acre was just bought, so this one's price went up. Try again.";

async function dogSquareProblem(
  profileId: string,
  tx: number,
  ty: number,
  exceptDogId: string | null,
): Promise<{ problem: ReturnType<typeof dogPlacementProblem>; dogs: GuardDog[] }> {
  const [units, beds, fences, dogs, greenhouse, buildings] = await Promise.all([
    listStackAcresUnits(profileId),
    listStackAcresSoilTiles(profileId),
    listStackAcresFences(profileId),
    listStackAcresGuardDogs(profileId),
    readStackAcresGreenhouse(profileId),
    listEmpireBuildings(profileId),
  ]);
  const debris = cropFieldObstacleOnMapTile(tx, ty);
  if (debris && !(await listStackAcresLandObstacleStates(profileId))[debris.id]?.clearedAt) return { problem: "off_yard", dogs };
  const glass = greenhouse ? greenhouseSquares(greenhouse).map((square) => herdKey(square.tx, square.ty)) : [];
  const problem = dogPlacementProblem(tx, ty, {
    beds: new Set(
      beds.map((bed) => {
        const { mx, my } = soilToMapTile(bed.tx, bed.ty);
        return herdKey(mx, my);
      }),
    ),
    fences: new Set(fences.map((piece) => herdKey(piece.tx, piece.ty))),
    animals: new Set([...herdSquares(units), ...dogSquares(dogs, exceptDogId), ...glass, ...builtSquares(buildings)]),
  });
  return { problem, dogs };
}

function dogRefusal(problem: NonNullable<ReturnType<typeof dogPlacementProblem>>): { status: 400 | 409; message: string } {
  return { status: problem === "off_yard" ? 400 : 409, message: DOG_PLACEMENT_MESSAGES[problem] };
}

export async function buyStackAcresGuardDog(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);
  const { problem, dogs: before } = await dogSquareProblem(profile.id, tx, ty, null);
  if (before.length >= GUARD_DOG_CAP) {
    throw await refusal(profile.id, now, DOG_PLACEMENT_MESSAGES.full);
  }
  if (problem) {
    const { message, status } = dogRefusal(problem);
    throw await refusal(profile.id, now, message, status);
  }

  await payForChange(profile.id, now, {
    gold: GUARD_DOG_GOLD,
    reason: "stackacres_guard_dog",
    short: GUARD_DOG_COSTS,
    change: async () => {
      const outcome = await addGuardDogRow(profile.id, tx, ty);
      if (outcome === "full" || outcome === "taken") {
        throw new StackAcresRequestError(DOG_PLACEMENT_MESSAGES[outcome === "full" ? "full" : "occupied"], 409);
      }
    },
    landed: async () =>
      (await listStackAcresGuardDogs(profile.id))
        .some((dog) => dog.tx === tx && dog.ty === ty && !before.some((old) => old.id === dog.id)),
  });
  return viewAfresh(token, now);
}

export async function buyStackAcresCat(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  // A second request can carry a different payment key, so the key alone doesn't stop a second charge.
  if ((await readStackAcresSecretLedgerQty(profile.id, HOMESTEAD_CAT_FLAG)) > 0) {
    return view(profile, now);
  }
  const correlation = `stackacres-cat:${ledgerScope(profile.id)}`;
  const bought = await spendConfirmedGoldByProfile(profile.id, HOMESTEAD_CAT_GOLD, correlation, "stackacres_buy_cat");
  if (!bought) {
    throw new StackAcresRequestError(`A cat costs ${HOMESTEAD_CAT_GOLD.toLocaleString()} Gold.`, 400);
  }
  try {
    await recordStackAcresCat(profile.id);
  } catch {
    throw new StackAcresRequestError("Your cat is paid for. Try again to bring it home.", 503);
  }
  return viewAfresh(token, now);
}

export async function moveStackAcresGuardDog(
  token: string,
  input: { id: string; tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);
  const { problem, dogs } = await dogSquareProblem(profile.id, tx, ty, input.id);
  if (!dogs.some((dog) => dog.id === input.id)) throw new StackAcresRequestError("That isn't your dog.", 404);
  if (problem) {
    const { message, status } = dogRefusal(problem);
    throw await refusal(profile.id, now, message, status);
  }
  const outcome = await moveGuardDogRow(profile.id, input.id, tx, ty);
  if (outcome === "missing") throw new StackAcresRequestError("That isn't your dog.", 404);
  if (outcome === "taken") {
    throw await refusal(profile.id, now, DOG_PLACEMENT_MESSAGES.occupied);
  }
  return view(profile, now);
}

async function occupiedBuildingKeys(profileId: string, area: BuildingArea): Promise<Set<string>> {
  const [beds, sprinklers, fences, paths, dogs, units, greenhouse, obstacles] = await Promise.all([
    listStackAcresSoilTiles(profileId),
    listStackAcresSprinklers(profileId),
    listStackAcresFences(profileId),
    listStackAcresPaths(profileId),
    listStackAcresGuardDogs(profileId),
    listStackAcresUnits(profileId),
    readStackAcresGreenhouse(profileId),
    listStackAcresLandObstacleStates(profileId),
  ]);
  return takenGround(area, { beds, sprinklers, fences, paths, dogs, units, greenhouse, cleared: clearedObstacleIds(obstacles) });
}

async function offLimitsForFarm(profileId: string, area: BuildingArea): Promise<Set<string>> {
  const acres = area === "homestead" ? await listStackAcresAcres(profileId) : [];
  return offLimitsGround(area, new Set(acres.map((entry) => entry.id)));
}

async function requireLivestockBuilding(profileId: string, stock: StackAcresStock): Promise<void> {
  if (stock !== "hen") return;
  const missing = henHomeMissing(await listEmpireBuildings(profileId), await listStackAcresFences(profileId));
  if (missing) throw new StackAcresRequestError(missing, 409);
}

type EmpireRefusal = { status: 404 | 409; message: string };

/** Checks the layout, then writes against its fingerprint, retrying if it changed in between. */
async function placeEmpireBuildingChecked(
  profileId: string,
  id: string | null,
  kind: EmpireBuildingKind,
  area: BuildingArea,
  tx: number,
  ty: number,
): Promise<{ placed: string } | EmpireRefusal> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const owned = await listEmpireBuildings(profileId);
    if (id !== null && !owned.some((b) => b.id === id)) return { status: 404, message: "That building isn't yours." };
    const beds = await occupiedBuildingKeys(profileId, area);
    const offLimits = await offLimitsForFarm(profileId, area);
    const problem = placementProblemForArea(area, kind, tx, ty, owned.filter(isPlaced), id, [], beds, offLimits);
    if (problem) return { status: 409, message: PLACEMENT_MESSAGES[problem] };
    const outcome = await placeEmpireBuildingRow(profileId, id, kind, area, tx, ty, layoutFingerprint(owned));
    if (typeof outcome === "object") return outcome;
    if (outcome === "overlap") return { status: 409, message: PLACEMENT_MESSAGES.overlap };
    if (outcome === "missing") return { status: 404, message: "That building isn't yours." };
  }
  return { status: 409, message: "Something else moved. Try again." };
}

/** Materials leave first, then Gold, then the building is written. */
export async function buyEmpireBuilding(
  token: string,
  input: { kind: string; area?: BuildingArea; tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  if (!isEmpireBuildingKind(input.kind)) throw new StackAcresRequestError("Not a real building.", 400);
  const kind = input.kind;
  const area = input.area ?? "empire";
  const def = EMPIRE_BUILDINGS[kind];
  const profile = await ensureProfile(token);
  if (!isSoldIn(kind, area)) throw await refusal(profile.id, now, `The ${def.label} isn't for sale here.`);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);
  const before = await listEmpireBuildings(profile.id);
  const beds = await occupiedBuildingKeys(profile.id, area);
  const offLimits = await offLimitsForFarm(profile.id, area);
  const problem = placementProblemForArea(area, kind, tx, ty, before.filter(isPlaced), null, [], beds, offLimits);
  if (problem) throw await refusal(profile.id, now, PLACEMENT_MESSAGES[problem]);

  const { refund: refundMaterials } = await spendStackAcresMaterials(
    profile.id,
    def.materials,
    now,
    (material) =>
      `A ${def.label} needs ${material.quantity.toLocaleString()} ${machineItemNoun(material.item, material.quantity)}.`,
  );
  await payForChange(profile.id, now, {
    gold: def.gold,
    reason: "stackacres_building",
    short: `A ${def.label} costs ${def.gold.toLocaleString()} Gold.`,
    change: async () => {
      const outcome = await placeEmpireBuildingChecked(profile.id, null, kind, area, tx, ty);
      if (!("placed" in outcome)) throw new StackAcresRequestError(outcome.message, outcome.status);
    },
    landed: async () =>
      (await listEmpireBuildings(profile.id))
        .some((b) => b.kind === kind && b.area === area && b.tx === tx && b.ty === ty && !before.some((old) => old.id === b.id)),
    giveBack: refundMaterials,
  });
  return viewAfresh(token, now);
}

async function requireOwnedGround(
  profileId: string,
  tiles: readonly { mx: number; my: number }[],
  now: Date,
): Promise<void> {
  const owned = new Set((await listStackAcresAcres(profileId)).map((entry) => entry.id));
  for (const { mx, my } of tiles) {
    const gate = acreGate(mx, my, owned);
    if (!gate.ok) throw await refusal(profileId, now, acreGateMessage(gate), gate.reason === "treeline" ? 400 : 409);
    const obstacle = cropFieldObstacleOnMapTile(mx, my);
    if (obstacle && !(await listStackAcresLandObstacleStates(profileId))[obstacle.id]?.clearedAt) {
      throw await refusal(profileId, now, OVERGROWN_SQUARE);
    }
  }
}

/**
 * Materials leave first, then Gold, then the row. The price comes from how many acres are owned, never the
 * request.
 */
export async function buyStackAcresAcre(
  token: string,
  input: { acreId: string },
  now = new Date(),
): Promise<StackAcresView> {
  if (!isAcreId(input.acreId) || !acreById(input.acreId)) throw new StackAcresRequestError("Not a real acre.", 400);
  const acreId = input.acreId;
  const profile = await ensureProfile(token);
  const owned = await listStackAcresAcres(profile.id);
  if (owned.some((entry) => entry.id === acreId)) {
    throw await refusal(profile.id, now, ACRE_ALREADY_OWNED);
  }
  const price = acrePrice(owned.length);

  const { refund: refundMaterials } = await spendStackAcresMaterials(
    profile.id,
    [
      { item: "wood", quantity: price.wood },
      { item: "stone", quantity: price.stone },
    ],
    now,
    (material) => `This acre needs ${material.quantity.toLocaleString()} ${machineItemNoun(material.item, material.quantity)}.`,
  );
  await payForChange(profile.id, now, {
    gold: price.gold,
    reason: "stackacres_acre",
    short: `This acre costs ${price.gold.toLocaleString()} Gold.`,
    change: async () => {
      const wrote = await insertStackAcresAcre(profile.id, acreId, owned.length);
      if (wrote !== "added") {
        throw new StackAcresRequestError(wrote === "owned" ? ACRE_ALREADY_OWNED : ACRE_PRICE_MOVED, 409);
      }
    },
    landed: async () => (await listStackAcresAcres(profile.id)).some((entry) => entry.id === acreId),
    giveBack: refundMaterials,
  });
  return viewAfresh(token, now);
}

export async function placeOwnedEmpireBuilding(
  token: string,
  input: { id: string; tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const building = (await listEmpireBuildings(profile.id)).find((b) => b.id === input.id);
  if (!building) throw await refusal(profile.id, now, "That building isn't yours.", 404);
  const outcome = await placeEmpireBuildingChecked(profile.id, building.id, building.kind, building.area ?? "empire", Math.trunc(input.tx), Math.trunc(input.ty));
  if (!("placed" in outcome)) {
    throw await refusal(profile.id, now, outcome.message, outcome.status);
  }
  return view(profile, now);
}

export async function pickUpOwnedEmpireBuilding(token: string, input: { id: string }, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await pickUpEmpireBuildingRow(profile.id, input.id);
  return view(profile, now);
}

// --- The city grocery ---

function requireGroceryOpen(): void {
  if (!groceryOwnershipEnabled()) throw new StackAcresRequestError("The city isn't open yet.", 404);
}

async function requireGrocery(profileId: string, now: Date): Promise<GroceryState> {
  const state = await readGrocery(profileId);
  if (!state) throw await refusal(profileId, now, "The store isn't yours yet.", 404);
  return state;
}

const groceryRatesOf = (state: Pick<GroceryState, "staff" | "layout">) => groceryRates(state.staff, layoutCapacity(state.layout));

/**
 * Reads, changes and writes the store under a version guard, a few times. The till is settled first, so what it
 * earned at the old rate is banked.
 */
async function changeGrocery(
  profileId: string,
  now: Date,
  change: (state: GroceryState) => Partial<Omit<GroceryState, "version">>,
  write: typeof writeGrocery = writeGrocery,
): Promise<GroceryState> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const state = await requireGrocery(profileId, now);
    const effective = settleGrocery(state, profileId, now, state.supply ? await readStackAcresClockOffset(profileId) : 0);
    const changed = change(effective);
    const next = {
      staff: changed.staff ?? effective.staff,
      layout: changed.layout ?? effective.layout,
      stock: changed.stock ?? effective.stock,
      supply: changed.supply ?? effective.supply,
      till: changed.till ?? effective.till,
      collected: changed.collected ?? state.collected,
      loanOwed: changed.loanOwed ?? effective.loanOwed,
    };
    if (await write(profileId, state.version, next)) return { ...next, version: state.version + 1 };
  }
  throw await refusal(profileId, now, "Something else changed in the store. Try again.");
}

/** `changeGrocery`, with a round snapshot on any refusal `change` throws. */
async function changeGroceryChecked(
  profileId: string,
  now: Date,
  change: (state: GroceryState) => Partial<Omit<GroceryState, "version">>,
  write: typeof writeGrocery = writeGrocery,
): Promise<GroceryState> {
  try {
    return await changeGrocery(profileId, now, change, write);
  } catch (error) {
    throw await withRound(profileId, now, error);
  }
}

const firstName = (person: StorePerson) => person.label.split(",")[0];

/** Development only, and free. */
export async function takeOverStackAcresGrocery(token: string, now = new Date()): Promise<StackAcresView> {
  requireGroceryOpen();
  if (!groceryFreeTakeOverEnabled()) throw new StackAcresRequestError("The Market has to be bought from its owner.", 404);
  const profile = await ensureProfile(token);
  await createGrocery(profile.id, await groceryWithAvailableCrew(profile.id, now));
  return view(profile, now);
}

/** A loan with nothing down moves no Gold now. */
export async function buyStackAcresMarket(
  token: string,
  input: { payment: "cash" } | { payment: "loan"; down: number },
  now = new Date(),
): Promise<StackAcresView> {
  requireGroceryOpen();
  const profile = await ensureProfile(token);
  if ((await readGrocery(profile.id)) !== null) throw await refusal(profile.id, now, "The Market is already yours.");

  let owed = 0;
  let due = MARKET_PRICE;
  if (input.payment === "loan") {
    if (!isLoanDown(input.down)) throw await refusal(profile.id, now, "That isn't a down payment the owner will lend on.", 400);
    const terms = loanTerms(input.down);
    owed = terms.owed;
    due = terms.down;
  }

  const open = async () => {
    const created = await createGrocery(profile.id, { ...await groceryWithAvailableCrew(profile.id, now), loanOwed: owed });
    if (!created) throw new StackAcresRequestError("The Market is already yours.", 409);
  };
  if (due > 0) {
    await payForChange(profile.id, now, {
      gold: due,
      reason: "stackacres_market_buy",
      short: `That takes ${due.toLocaleString()} Gold now.`,
      change: open,
      landed: async () => (await readGrocery(profile.id)) !== null,
    });
  } else {
    await open().catch(async (error: unknown) => { throw await withRound(profile.id, now, error); });
  }
  return viewAfresh(token, now);
}

export async function payStackAcresMarketLoan(token: string, input: { amount: number }, now = new Date()): Promise<StackAcresView> {
  requireGroceryOpen();
  const profile = await ensureProfile(token);
  const state = await requireGrocery(profile.id, now);
  const asked = payoff(state.loanOwed, input.amount);
  if (asked <= 0) {
    throw await refusal(profile.id, now, state.loanOwed <= 0 ? "Nothing is owed on the Market." : "Say how much to pay.");
  }
  let applied = 0;
  let left = 0;
  await payForChange(profile.id, now, {
    gold: asked,
    reason: "stackacres_market_loan",
    short: `That takes ${asked.toLocaleString()} Gold.`,
    change: () => changeGroceryChecked(profile.id, now, (current) => {
      applied = payoff(current.loanOwed, asked);
      left = current.loanOwed - applied;
      return { loanOwed: left };
    }),
    landed: async () => {
      const market = await readGrocery(profile.id);
      return applied > 0 && market !== null && market.loanOwed <= left;
    },
  });
  // The till may have paid some of it off while this was in flight: only what was needed is kept.
  if (applied < asked) await refundGoldLedgered(profile.id, asked - applied, `stackacres_market_loan_spare:${profile.id}:${randomUUID()}`);
  return viewAfresh(token, now);
}

export async function hireStackAcresGroceryWorker(token: string, input: { name: string }, now = new Date()): Promise<StackAcresView> {
  requireGroceryOpen();
  const profile = await ensureProfile(token);
  const person = storePerson(input.name);
  if (!person) throw new StackAcresRequestError("Nobody by that name is looking for work.", 404);
  const name = firstName(person);
  const state = await requireGrocery(profile.id, now);
  if (state.staff.includes(person.name)) throw await refusal(profile.id, now, `${name} already works here.`);
  const kitchens = await Promise.all([readRestaurant(profile.id), readRestaurant(profile.id, "bakery")]);
  const elsewhere = kitchens.flatMap(workersAt);
  if (elsewhere.includes(person.name)) throw await refusal(profile.id, now, `${name} works in another kitchen.`);
  if (!applicantsFor(profile.id, now.toISOString().slice(0, 10), [...state.staff, ...elsewhere]).some((p) => p.name === person.name)) {
    throw await refusal(profile.id, now, `${name} isn't looking for work today.`);
  }
  const noPost = noPostFor(person, state);
  if (noPost) throw await refusal(profile.id, now, noPost);

  const fee = hiringFee(person);
  await payForChange(profile.id, now, {
    gold: fee,
    reason: "stackacres_grocery_hire",
    short: `Hiring ${name} costs ${fee.toLocaleString()} Gold.`,
    change: () => changeGroceryChecked(profile.id, now, (current) => {
      if (current.staff.includes(person.name)) throw new StackAcresRequestError(`${name} already works here.`, 409);
      const full = noPostFor(person, current);
      if (full) throw new StackAcresRequestError(full, 409);
      return { staff: [...current.staff, person.name] };
    }),
    landed: async () => (await readGrocery(profile.id))?.staff.includes(person.name) ?? false,
  });
  return viewAfresh(token, now);
}

export async function fireStackAcresGroceryWorker(token: string, input: { name: string }, now = new Date()): Promise<StackAcresView> {
  requireGroceryOpen();
  const profile = await ensureProfile(token);
  await changeGroceryChecked(profile.id, now, (current) => {
    if (!current.staff.includes(input.name)) throw new StackAcresRequestError("They don't work here.", 404);
    return { staff: current.staff.filter((name) => name !== input.name) };
  });
  return view(profile, now);
}

/**
 * The till is emptied under its version guard with the receipt alongside, so it is paid at most once. A full till
 * whose wages ate everything still empties, so the shop opens again.
 */
export async function collectStackAcresGroceryTill(token: string, now = new Date()): Promise<StackAcresActionResult> {
  requireGroceryOpen();
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  let pay = 0;
  let toLoan = 0;
  const till = tillPayout<GroceryState>(now, "stackacres_grocery_till", "grocery", () => pay);
  await changeGroceryChecked(profile.id, now, (current) => {
    const settled = settleTill(current.till, current.stock, groceryRatesOf(current), now);
    const reading = readTill(settled.till, groceryRatesOf(current), now);
    if (reading.pay <= 0 && !reading.full) throw new StackAcresRequestError("Nothing in the till yet.", 409);
    // A share goes to the loan out of the takings only; the wallet is never touched here.
    const split = splitTill(reading.pay, current.loanOwed);
    pay = split.toPlayer;
    toLoan = split.toLoan;
    return {
      till: freshTill(now),
      stock: settled.stock,
      collected: current.collected + reading.pay,
      loanOwed: current.loanOwed - split.toLoan,
    };
  }, till.write);
  await payReceipt(till.receipt(), profile.id);
  return { ...(await viewAfresh(token, now)), groceryPaid: pay, groceryToLoan: toLoan };
}

export async function orderStackAcresGrocery(token: string, input: OrderIntent, now = new Date()) {
  requireGroceryOpen();
  const profile = await ensureProfile(token);
  const day = await farmGrowDay(profile.id, now);
  await changeGroceryChecked(profile.id, now, state => {
    if (input.version !== state.version || input.day !== day) {
      throw new StackAcresRequestError("The offer changed. Check today’s prices.", 409);
    }
    if (input.mode === "stop") {
      if (!state.supply) throw new StackAcresRequestError("No standing orders.", 409);
      return { supply: { ...state.supply, automatic: state.supply.automatic.filter(rule => rule.crop !== input.crop) } };
    }
    if (groceryRatesOf(state).stockCapacityPerHour.produce <= 0) {
      throw new StackAcresRequestError("Staff a produce island before ordering.", 409);
    }
    const result = procure(state, profile.id, day, input, input.mode === "auto");
    if (typeof result === "string") throw new StackAcresRequestError(result, 409);
    return result;
  });
  return view(profile, now);
}

export async function depositStackAcresGroceryStock(
  token: string,
  input: { item: string; quantity: number },
  now = new Date(),
): Promise<StackAcresView> {
  requireGroceryOpen();
  const profile = await ensureProfile(token);
  if (!isMachineItem(input.item) || !Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw await refusal(profile.id, now, "Choose a real farm good and a positive quantity.", 400);
  }
  if (!groceryStockBin(input.item)) {
    throw await refusal(profile.id, now, "That good does not belong in a grocery stock bin.", 400);
  }
  const item = input.item;
  await requireGrocery(profile.id, now);
  if ((await adjustStackAcresInventory(profile.id, item, -input.quantity)) === null) {
    throw await refusal(profile.id, now, "You do not have enough of that good.", 400);
  }
  const { fill, saved } = shelfFill(item, input.quantity, async () => {
    const market = await readGrocery(profile.id);
    return market && { version: market.version, shelf: market.stock };
  });
  try {
    await changeGroceryChecked(profile.id, now, (state) => ({ stock: fill(state.version, state.stock) }));
  } catch (error) {
    await undoUnlessSaved(error, saved, () => returnItems(profile.id, [{ item, quantity: input.quantity }]));
  }
  return viewAfresh(token, now);
}

function arrangeRefusal(layout: readonly GroceryPlacement[]): StackAcresRequestError | null {
  const problem = layoutProblem(layout);
  return problem ? new StackAcresRequestError(ARRANGE_MESSAGES[problem], 409) : null;
}

export async function buyStackAcresGroceryItem(
  token: string,
  input: { kind: string; tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  requireGroceryOpen();
  if (!isGroceryItemKind(input.kind)) throw new StackAcresRequestError("That isn't sold here.", 400);
  const kind = input.kind;
  const def = GROCERY_ITEMS[kind];
  const profile = await ensureProfile(token);
  const item: GroceryPlacement = { id: `${kind}-${randomUUID().slice(0, 8)}`, kind, tx: Math.trunc(input.tx), ty: Math.trunc(input.ty) };
  const state = await requireGrocery(profile.id, now);
  const refused = arrangeRefusal(withItem(state.layout, item));
  if (refused) throw await refusal(profile.id, now, refused.message, refused.status);

  await payForChange(profile.id, now, {
    gold: def.gold,
    reason: "stackacres_grocery_item",
    short: `A ${def.label.toLowerCase()} costs ${def.gold.toLocaleString()} Gold.`,
    change: () => changeGroceryChecked(profile.id, now, (current) => {
      const layout = withItem(current.layout, item);
      const refused = arrangeRefusal(layout);
      if (refused) throw refused;
      return { layout };
    }),
    landed: async () => (await readGrocery(profile.id))?.layout.some(({ id }) => id === item.id) ?? false,
  });
  return viewAfresh(token, now);
}

export async function placeStackAcresGroceryItem(
  token: string,
  input: { id: string; tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  requireGroceryOpen();
  const profile = await ensureProfile(token);
  await changeGroceryChecked(profile.id, now, (current) => {
    const item = current.layout.find((i) => i.id === input.id);
    if (!item) throw new StackAcresRequestError("That isn't in your store.", 404);
    const layout = withItem(current.layout, { ...item, tx: Math.trunc(input.tx), ty: Math.trunc(input.ty) });
    const refused = arrangeRefusal(layout);
    if (refused) throw refused;
    return { layout };
  });
  return view(profile, now);
}

export async function storeStackAcresGroceryItem(token: string, input: { id: string }, now = new Date()): Promise<StackAcresView> {
  requireGroceryOpen();
  const profile = await ensureProfile(token);
  await changeGroceryChecked(profile.id, now, (current) => {
    const item = current.layout.find((i) => i.id === input.id);
    if (!item) throw new StackAcresRequestError("That isn't in your store.", 404);
    const layout = withItem(current.layout, { ...item, tx: null, ty: null });
    const refused = arrangeRefusal(layout);
    if (refused) throw refused;
    return { layout };
  });
  return view(profile, now);
}

// --- The restaurant ---

const SHIFT_IS_ON = "Wait till this shift is over.";

async function groceryWithAvailableCrew(profileId: string, now: Date) {
  const kitchens = await Promise.all([readRestaurant(profileId), readRestaurant(profileId, "bakery")]);
  const employed = new Set(kitchens.flatMap(workersAt));
  const state = newGroceryState(now);
  return { ...state, staff: state.staff.filter((name) => !employed.has(name)) };
}

function workersAt(state: RestaurantState | null): string[] {
  return state?.staff.map((hire) => hire.name) ?? [];
}

async function requireRestaurant(profileId: string, now: Date, venue: Venue, allowWorker = false): Promise<RestaurantState> {
  const state = await readRestaurant(profileId, venue);
  if (!state || (!allowWorker && state.shift.employee)) throw await refusal(profileId, now, `The ${venue} isn't yours yet.`, 404);
  return state;
}

async function changeRestaurant(
  profileId: string,
  now: Date,
  change: (state: RestaurantState, farmNow: number) => Partial<Omit<RestaurantState, "version">>,
  venue: Venue,
  allowWorker = false,
  write: typeof writeRestaurant = writeRestaurant,
): Promise<void> {
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const [state, offset] = await Promise.all([requireRestaurant(profileId, now, venue, allowWorker), readStackAcresClockOffset(profileId)]);
      const farmNow = now.getTime() + offset;
      const settled = settleRestaurant(state, farmNow);
      const { version, ...next } = { ...settled, ...change(settled, farmNow) };
      if (await write(profileId, version, next)) return;
    }
    throw new StackAcresRequestError("Something else changed in the restaurant. Try again.", 409);
  } catch (error) {
    throw await withRound(profileId, now, error);
  }
}

/** Starts one paid ticket, or resumes the unfinished one without refreshing its deadline. */
export async function workStackAcresKitchen(token: string, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const at = now.getTime() + await readStackAcresClockOffset(profile.id);
  const old = await readRestaurant(profile.id, venue);
  if (old && !old.shift.employee) throw await refusal(profile.id, now, "You own this kitchen. Open your menu at the desk.");
  const state = old ? settleRestaurant(old, at) : newRestaurant(profile.id, at, venue);
  if (state.shift.tickets.length) return view(profile, now);
  // A paid shift is worked in the house's own room, which a worker never arranges.
  state.layout = newRestaurant(profile.id, at, venue).layout;
  const next = nextPaidOrder(state, at);
  if (!next) throw await refusal(profile.id, now, "All paid orders are done. Come back tomorrow.");
  const { day, index: orders, id, guest, dish } = next;
  const plan = shiftInput(state).plan;
  const seat = venue === "bakery" ? guestSpot(plan, orders, new Set())! : plan.seats[orders % plan.seats.length];
  state.shift.employee = { day, orders: orders + 1 };
  state.shift.tickets = [{
    id, seat: seat.id, guest, dish, step: "prep", by: null, from: at, orderedAt: at, until: null, scores: {},
  }];
  const saved = old ? await writeRestaurant(profile.id, old.version, state) : await createRestaurant(profile.id, state);
  if (!saved) throw await refusal(profile.id, now, "Another shift just started. Try again.");
  return view(profile, now);
}

export async function buyStackAcresRestaurant(token: string, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const old = await readRestaurant(profile.id, venue);
  if (old && !old.shift.employee) throw await refusal(profile.id, now, `The ${venue} is already yours.`);
  if (old?.till.takings) throw await refusal(profile.id, now, "Collect your wages before buying.");
  const price = priceFor(venue);
  const offset = await readStackAcresClockOffset(profile.id);
  await payForChange(profile.id, now, {
    gold: price,
    reason: "stackacres_restaurant_buy",
    short: `The ${venue} costs ${price.toLocaleString()} Gold.`,
    change: async () => {
      const next = newRestaurant(profile.id, now.getTime() + offset, venue);
      if (venue === "bakery" && old) {
        if (old.shift.recipes) next.shift.recipes = old.shift.recipes;
        if (old.shift.regulars) next.shift.regulars = old.shift.regulars;
      }
      const created = old ? await writeRestaurant(profile.id, old.version, next) : await createRestaurant(profile.id, next);
      if (!created) throw new StackAcresRequestError("The business changed. Try again.", 409);
    },
    landed: async () => {
      const mine = await readRestaurant(profile.id, venue);
      return mine !== null && !mine.shift.employee;
    },
  });
  return viewAfresh(token, now);
}

export async function hireStackAcresRestaurantWorker(token: string, input: { name: string; role: string }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const person = storePerson(input.name);
  const { role } = input;
  if (!person || !isStaffRole(role)) throw await refusal(profile.id, now, "Nobody by that name is looking for work.", 404);
  const name = firstName(person);
  const [state, market, other] = await Promise.all([
    requireRestaurant(profile.id, now, venue), readGrocery(profile.id), readRestaurant(profile.id, venue === "bakery" ? "restaurant" : "bakery"),
  ]);
  const atMarket = [...(market?.staff ?? []), ...workersAt(other)];
  if (atMarket.includes(person.name)) throw await refusal(profile.id, now, `${name} works at another business.`);
  const block = (staff: RestaurantState["staff"]): string | null =>
    staff.some((hire) => hire.name === person.name)
      ? `${name} already works here.`
      : staff.length >= RESTAURANT_MAX_STAFF
        ? `The ${venue} has room for ${RESTAURANT_MAX_STAFF} staff.`
        : null;
  const refused = block(state.staff);
  if (refused) throw await refusal(profile.id, now, refused);
  const taken = [...atMarket, ...state.staff.map((hire) => hire.name)];
  if (!applicantsFor(profile.id, now.toISOString().slice(0, 10), taken).some((p) => p.name === person.name)) {
    throw await refusal(profile.id, now, `${name} isn't looking for work today.`);
  }
  const gold = hiringFee(person);
  await payForChange(profile.id, now, {
    gold,
    reason: "stackacres_restaurant_hire",
    short: `Hiring ${name} costs ${gold.toLocaleString()} Gold.`,
    change: () => changeRestaurant(profile.id, now, (current) => {
      const full = block(current.staff);
      if (full) throw new StackAcresRequestError(full, 409);
      return { staff: [...current.staff, { name: person.name, role }] };
    }, venue),
    landed: async () => workersAt(await readRestaurant(profile.id, venue)).includes(person.name),
  });
  return viewAfresh(token, now);
}

/** Whatever this person had in hand goes back in the queue. */
function putDownWork(state: RestaurantState, name: string, farmNow: number): RestaurantState["shift"] {
  return {
    ...state.shift,
    tickets: state.shift.tickets.map((ticket) => (ticket.by === name && (name !== YOU || ticket.step !== "serve") ? { ...ticket, by: null, from: farmNow, until: null } : ticket)),
    waiting: state.shift.waiting.map((guest) => (guest.by === name ? { ...guest, by: null, seat: null, until: null } : guest)),
  };
}

export async function fireStackAcresRestaurantWorker(token: string, input: { name: string }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    if (!current.staff.some((hire) => hire.name === input.name)) throw new StackAcresRequestError("They don't work here.", 404);
    return { staff: current.staff.filter((hire) => hire.name !== input.name), shift: putDownWork(current, input.name, farmNow) };
  }, venue);
  return view(profile, now);
}

export async function assignStackAcresRestaurantWorker(token: string, input: { name: string; role: string }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const { role } = input;
  if (!isStaffRole(role)) throw await refusal(profile.id, now, "That isn't a job here.", 400);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    if (!current.staff.some((hire) => hire.name === input.name)) throw new StackAcresRequestError("They don't work here.", 404);
    return { staff: current.staff.map((hire) => (hire.name === input.name ? { ...hire, role } : hire)), shift: putDownWork(current, input.name, farmNow) };
  }, venue);
  return view(profile, now);
}

export async function setStackAcresRestaurantMenu(token: string, input: { shift: ShiftId; dishes: readonly string[] }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const dishes = [...new Set(input.dishes)].filter(isDish);
  if (venue === "bakery" && dishes.some((dish) => !BAKED_DISHES.includes(dish))) throw await refusal(profile.id, now, "Choose a baked recipe.", 400);
  if (dishes.length !== input.dishes.length || dishes.length > MENU_RULES.dishesPerMenu) {
    throw await refusal(profile.id, now, `A menu takes up to ${MENU_RULES.dishesPerMenu} dishes.`, 400);
  }
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    if (inService(current, farmNow)) throw new StackAcresRequestError(SHIFT_IS_ON, 409);
    return { menu: { ...current.menu, [input.shift]: dishes } };
  }, venue);
  return view(profile, now);
}

export async function stockStackAcresRestaurant(
  token: string,
  input: { item: string; quantity: number; from: "pack" | "market" },
  now = new Date(),
  venue: Venue = "restaurant",
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const { item, quantity } = input;
  if (!isMachineItem(item) || !isIngredient(item) || !Number.isInteger(quantity) || quantity <= 0) {
    throw await refusal(profile.id, now, "Nothing on the menu uses that.", 400);
  }
  if (venue === "bakery" && !BAKED_DISHES.some((dish) => dishInputs(dish).some((input) => input.item === item))) {
    throw await refusal(profile.id, now, "The bakery doesn't use that.", 400);
  }
  const { fill, saved } = shelfFill(item, quantity, async () => {
    const mine = await readRestaurant(profile.id, venue);
    return mine && { version: mine.version, shelf: mine.fridge };
  });
  // Open during service too: the first dish an empty kitchen can make would otherwise shut its owner out mid-shop.
  const putIn = (current: RestaurantState) => {
    if (fridgeTotal(current.fridge) + quantity > MENU_RULES.fridgeHolds) throw new StackAcresRequestError("The fridge can't hold that much.", 409);
    return { fridge: fill(current.version, current.fridge) };
  };
  await requireRestaurant(profile.id, now, venue);
  if (input.from === "market") {
    const each = deliveryPrice(item);
    if (each === null) throw await refusal(profile.id, now, "The Market doesn't carry that.", 400);
    const gold = each * quantity;
    await payForChange(profile.id, now, {
      gold,
      reason: "stackacres_restaurant_delivery",
      short: `That delivery costs ${gold.toLocaleString()} Gold.`,
      change: () => changeRestaurant(profile.id, now, putIn, venue),
      landed: saved,
    });
    return viewAfresh(token, now);
  }
  if ((await adjustStackAcresInventory(profile.id, item, -quantity)) === null) throw await refusal(profile.id, now, "You do not have enough of that.", 400);
  try {
    await changeRestaurant(profile.id, now, putIn, venue);
  } catch (error) {
    await undoUnlessSaved(error, saved, () => returnItems(profile.id, [{ item, quantity }]));
  }
  return view(profile, now);
}

function checkRestaurantFloor(layout: readonly RestaurantPlacement[], venue: Venue): void {
  const problem = restaurantLayoutProblem(layout, [], venue);
  if (problem) throw new StackAcresRequestError(RESTAURANT_ARRANGE_MESSAGES[problem], 409);
}

export async function buyStackAcresRestaurantItem(token: string, input: { kind: string; tx: number; ty: number }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const { kind } = input;
  if (!isRestaurantItemKind(kind)) throw await refusal(profile.id, now, "That isn't sold here.", 400);
  const { gold, label } = RESTAURANT_ITEMS[kind];
  const piece: RestaurantPlacement = { id: `${kind}-${randomUUID().slice(0, 8)}`, kind, tx: Math.trunc(input.tx), ty: Math.trunc(input.ty) };
  await requireRestaurant(profile.id, now, venue);
  await payForChange(profile.id, now, {
    gold,
    reason: "stackacres_restaurant_item",
    short: `The ${label.toLowerCase()} costs ${gold.toLocaleString()} Gold.`,
    change: () => changeRestaurant(profile.id, now, (current, farmNow) => {
      if (inService(current, farmNow)) throw new StackAcresRequestError(SHIFT_IS_ON, 409);
      const layout = withPiece(current.layout, piece);
      checkRestaurantFloor(layout, venue);
      return { layout };
    }, venue),
    landed: async () => (await readRestaurant(profile.id, venue))?.layout.some(({ id }) => id === piece.id) ?? false,
  });
  return viewAfresh(token, now);
}

/** With no square, the piece goes into storage. */
export async function placeStackAcresRestaurantItem(token: string, input: { id: string; to: { tx: number; ty: number } | null }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    if (inService(current, farmNow)) throw new StackAcresRequestError(SHIFT_IS_ON, 409);
    const piece = current.layout.find((item) => item.id === input.id);
    if (!piece) throw new StackAcresRequestError("That isn't in your restaurant.", 404);
    const layout = withPiece(current.layout, { ...piece, tx: input.to ? Math.trunc(input.to.tx) : null, ty: input.to ? Math.trunc(input.to.ty) : null });
    checkRestaurantFloor(layout, venue);
    return { layout };
  }, venue);
  return view(profile, now);
}

const presentUntil = (state: RestaurantState, farmNow: number) => ({ ...state.shift, presentUntil: farmNow + SERVICE.presentMs });

export async function stockStackAcresDisplay(token: string, { dish, mix }: Recipe, now = new Date()) {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current) => {
    const { recipes = [], display = [] } = current.shift;
    const recipe = recipes.find(r => r.dish === dish && r.mix === mix);
    if (!recipe) throw new StackAcresRequestError("Finish that recipe first.", 409);
    if (!onMenu(current.menu, dish)) throw new StackAcresRequestError("Add that dish to a menu before stocking it.", 409);
    if (display.length >= caseSize(recipes.length)) throw new StackAcresRequestError("The display case is full.", 409);
    const fridge = takeIngredients(current.fridge, recipe.dish);
    if (!fridge) throw new StackAcresRequestError("Stock the fridge for this recipe first.", 409);
    return { fridge, shift: { ...current.shift, display: [...display, recipe] } };
  }, "bakery");
  return view(profile, now);
}

export async function attendStackAcresRestaurant(token: string, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => ({ shift: presentUntil(current, farmNow) }), venue, true);
  return view(profile, now);
}

export async function startStackAcresCooking(token: string, input: { ticket: string }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    const { tickets } = current.shift;
    const ticket = tickets.find((other) => other.id === input.ticket);
    if (!ticket || (ticket.step !== "prep" && ticket.step !== "cook" && ticket.step !== "plate")) throw new StackAcresRequestError("That plate has moved on.", 409);
    if (tickets.some((other) => other.by === YOU)) throw new StackAcresRequestError("Finish the order you have in hand first.", 409);
    if (ticket.by === null && !stationFree(tickets, ticket.step, shiftInput(current).plan)) throw new StackAcresRequestError("Somebody's using that.", 409);
    const mine = { ...ticket, by: YOU, from: farmNow, until: farmNow + (venue === "bakery" ? BAKERY_LOCK_MS : SERVICE.lockMs) };
    return { shift: { ...presentUntil(current, farmNow), tickets: tickets.map((other) => (other === ticket ? mine : other)) } };
  }, venue, true);
  return view(profile, now);
}

/** Hands a cooking game in. The browser sends what was pressed; the score is worked out here. */
export async function finishStackAcresCooking(token: string, input: { ticket: string; presses: readonly number[] }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  let score = 0;
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    const ticket = current.shift.tickets.find((other) => other.id === input.ticket);
    if (!ticket || ticket.by !== YOU || (ticket.step !== "prep" && ticket.step !== "cook" && ticket.step !== "plate")) {
      throw new StackAcresRequestError("The kitchen took that one back.", 409);
    }
    if (farmNow - ticket.from < COOK_MIN_MS[ticket.step]) throw new StackAcresRequestError("That was too quick.", 409);
    const { step } = ticket;
    if (current.shift.employee && !input.presses.length) {
      return { shift: putDownWork(current, YOU, farmNow) };
    }
    const done = { ...ticket, scores: { ...ticket.scores } };
    if (venue === "bakery") {
      const result = bakeryResult(bakeryOrder(current.seed, ticket, current.shift.recipes?.length), step, input.presses, farmNow - ticket.from);
      if (!result) throw new StackAcresRequestError("That bake is incomplete. Try the station again.", 400);
      score = result.score;
      done.bake = { ...ticket.bake, ...result.bake };
    } else {
      score = cookScore(step, cookSeed(current.seed, ticket), input.presses.slice(0, MAX_PRESSES), ticket.dish);
    }
    done.scores[step] = score;
    const shift = presentUntil(current, farmNow);
    if (venue === "bakery" && step === "plate" && done.bake?.mix !== undefined && done.bake.pull !== undefined) {
      const mix = done.bake.mix;
      const recipes = shift.recipes ?? [];
      if (!recipes.some(r => r.dish === done.dish && r.mix === mix)) shift.recipes = [...recipes, { dish: done.dish, mix }];
    }
    advanceTicket(done, farmNow);
    return { shift: { ...shift, tickets: current.shift.tickets.map((other) => (other === ticket ? done : other)) } };
  }, venue, true);
  return { ...(await view(profile, now)), cooked: { score } };
}

export async function pickUpStackAcresRestaurantPlate(token: string, input: { ticket: string }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    const { tickets } = current.shift;
    if (tickets.some((ticket) => ticket.by === YOU)) throw new StackAcresRequestError("Finish the order you have in hand first.", 409);
    const ticket = plateToPickUp(tickets);
    if (ticket?.id !== input.ticket) throw new StackAcresRequestError("That plate has moved on.", 409);
    const plate = { ...ticket, by: YOU, from: farmNow, until: Math.min(farmNow + SERVICE.carryMs, ticket.orderedAt + (current.shift.employee ? EMPLOYEE_PATIENCE : SERVICE.foodPatience)) };
    return { shift: { ...presentUntil(current, farmNow), tickets: tickets.map((other) => (other === ticket ? plate : other)) } };
  }, venue, true);
  return view(profile, now);
}

export async function serveStackAcresRestaurantPlate(token: string, input: { ticket: string; seat: string }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    const { tickets } = current.shift;
    const ticket = carriedPlate(tickets);
    if (ticket?.id !== input.ticket) throw new StackAcresRequestError("You aren't carrying that plate.", 409);
    if (ticket.seat !== input.seat) throw new StackAcresRequestError("Take this plate to the marked guest.", 409);
    const served = { ...ticket };
    advanceTicket(served, farmNow, shiftInput(current).plan);
    const shift = { ...presentUntil(current, farmNow), tickets: tickets.map((other) => (other === ticket ? served : other)) };
    if (venue === "bakery") shift.regulars = recordBakeryVisit(shift.regulars, served);
    if (!shift.employee) return { shift };
    return { shift: { ...shift, served: shift.served + 1 }, till: { ...current.till, takings: current.till.takings + orderWage(served) } };
  }, venue, true);
  return view(profile, now);
}

export async function dropStackAcresCooking(token: string, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => ({ shift: putDownWork(current, YOU, farmNow) }), venue, true);
  return view(profile, now);
}

/** The till is emptied under its version guard with the receipt alongside, so it is paid at most once. */
export async function collectStackAcresRestaurantTill(token: string, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  let pay = 0;
  const till = tillPayout<RestaurantState>(now, "stackacres_restaurant_till", "restaurant", () => pay);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    pay = restaurantTillPay(current.till);
    const full = farmNow >= current.till.openedAt + SERVICE.tillDays * STACKACRES_DAY_MS;
    if (pay <= 0 && !full) throw new StackAcresRequestError("Nothing in the till yet.", 409);
    const shift = { ...current.shift, served: 0, lost: 0 };
    if (venue === "bakery" && !shift.employee) shift.caseSales = { count: 0, takings: 0 };
    return { till: { takings: 0, wages: 0, openedAt: farmNow }, collected: current.collected + pay, shift };
  }, venue, true, till.write);
  await payReceipt(till.receipt(), profile.id);
  return { ...(await viewAfresh(token, now)), restaurantPaid: pay };
}

/** An obstacle with no row has never been touched, so it is standing. */
function clearedObstacleIds(states: Readonly<Record<string, LandObstacleState>>): Set<string> {
  return new Set(Object.entries(states).filter(([, state]) => state.clearedAt !== null).map(([id]) => id));
}

/** Saves one swing at a rock, tree or scrub and answers with the goods it paid. Null when another tap got there first. */
async function landSwing(
  profileId: string,
  current: Awaited<ReturnType<typeof getOrCreateStackAcresLandObstacle>>,
  swing: NonNullable<ReturnType<typeof swingAtLandObstacle>>,
  energy: number,
  now: Date,
): Promise<number | null> {
  if (!(await moveStackAcresEnergy(profileId, -energy, now))) throw await refusal(profileId, now, TOO_TIRED_TO_CLEAR, 400);

  const rest = () => moveStackAcresEnergy(profileId, energy, now).catch(() => null);
  try {
    if (!(await writeStackAcresLandObstacle(current, swing.nextState))) {
      await rest();
      return null;
    }
  } catch (error) {
    const swung = async () => {
      const after = await getOrCreateStackAcresLandObstacle(profileId, current.obstacleId);
      return after.version === current.version + 1 && after.hitsRemaining === swing.nextState.hitsRemaining;
    };
    await undoUnlessSaved(error, swung, rest);
  }

  const given =
    swing.item && swing.quantity > 0 && (await creditGoods(profileId, [{ item: swing.item, quantity: swing.quantity }])) !== null;
  if (given) {
    // Clearing land counts as chopping and mining for the farm board and the travellers.
    if (swing.item === "wood") await recordStoryEvents(profileId, [{ kind: "wood-chopped", count: swing.quantity }], now);
    if (swing.item === "stone") await recordStoryEvents(profileId, [{ kind: "stone-mined", count: swing.quantity }], now);
  }
  await grantSkillXp(profileId, "forestry", swingXp(swing.cleared));
  return given ? swing.quantity : 0;
}

/** One swing. The sector opens by itself when its last obstacle comes down. */
export async function workStackAcresLand(
  token: string,
  obstacleIdInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  const obstacle = landObstacle(obstacleIdInput);
  if (!obstacle) throw new StackAcresRequestError("There is nothing there.", 400);
  const profile = await ensureProfile(token);
  await assertLandReachable(profile.id, obstacle.ground, now);

  const [landEnergy, current, axe] = await Promise.all([
    fitnessDrain(profile.id, LAND_SWING_ENERGY),
    getOrCreateStackAcresLandObstacle(profile.id, obstacle.id),
    readStackAcresAxeLevel(profile.id),
  ]);
  const swing = swingAtLandObstacle(obstacle.kind, current, now, landSwingDamage(obstacle.kind, axe), landTreeThickness(obstacle));
  const paid = swing && (await landSwing(profile.id, current, swing, landEnergy, now));
  if (!swing || paid === null) return { ...(await view(profile, now)), landCleared: null };
  const opened = swing.cleared && (await openIfCleared(profile.id, obstacle.ground, now));
  return {
    ...(await view(profile, now)),
    landCleared: {
      obstacleId: obstacle.id,
      ground: obstacle.ground,
      item: paid > 0 ? swing.item : null,
      quantity: paid,
      cleared: swing.cleared,
      sectorOpened: opened,
    },
  };
}

async function assertLandReachable(profileId: string, ground: ClearingGround, now: Date): Promise<void> {
  if (ground === "cropfields" || ground === "empire") return;
  const requires = STACKACRES_SECTORS[ground].requires;
  if (!requires) return;
  const { sectors } = await readLand(profileId);
  if (isSectorUnlocked(requires, sectors)) return;
  throw await refusal(profileId, now, `${sectorLabel(requires)} comes first.`);
}

async function openIfCleared(profileId: string, ground: ClearingGround, now: Date): Promise<boolean> {
  if (!isClearableSector(ground)) return false;
  const sector = ground;
  const states = await listStackAcresLandObstacleStates(profileId);
  const progress = landClearingProgress(
    sector,
    LAND_OBSTACLES[sector].map((obstacle) => ({
      id: obstacle.id,
      cleared: states[obstacle.id]?.clearedAt != null,
    })),
  );
  if (!progress.done) return false;
  const recorded = await recordStackAcresSectorCleared(profileId, sector, now);
  if (recorded) await recordStoryEvents(profileId, [{ kind: "sector-cleared", sector }], now);
  return recorded;
}

export async function chopStackAcresWoodTree(
  token: string,
  nodeIdInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  if (!isWoodNodeId(nodeIdInput)) throw new StackAcresRequestError("Not a real tree.", 400);
  const nodeId: WoodNodeId = nodeIdInput;
  const profile = await ensureProfile(token);

  // Energy, tree, Wood, XP and revision commit in one transaction (`chop_stackacres_wood_node_spend`), so a swing
  // that does not land changes nothing. A stale energy row is re-read and tried again.
  for (let attempt = 0; attempt < ENERGY_WRITE_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await energyRetryPause(attempt);
    const [stored, current, axe, skills]: [StoredStackAcresEnergy | null, StoredWoodNode, AxeLevel, SkillXp] = await Promise.all([
      readStackAcresEnergy(profile.id),
      getOrCreateStackAcresWoodNode(profile.id, nodeId),
      readStackAcresAxeLevel(profile.id),
      readStackAcresSkillXp(profile.id),
    ]);
    const nextEnergy = applyEnergyDelta(stored, -drainedEnergy(AXE_SWING_ENERGY, levelForXp(skills.fitness)), now);
    if (!nextEnergy) throw await refusal(profile.id, now, TOO_TIRED_TO_CHOP, 400);

    const swing = swingAtWoodNode(current, now, skilledAxeDamage(WOOD_HITS_TO_FELL, axe, levelForXp(skills.forestry)), treeThickness(nodeId));
    if (!swing) return { ...(await view(profile, now)), woodChopped: null };

    const committed = await commitStackAcresWoodSwingSpendingEnergy(
      current,
      swing.nextState,
      swing.woodGained,
      { expectedVersion: stored?.version ?? 0, next: nextEnergy },
      swingXp(swing.felled),
    );
    if (committed.kind === "energy-stale") continue;
    if (committed.kind === "node-stale") return { ...(await view(profile, now)), woodChopped: null };
    adoptCommittedRevision(committed.revision);

    await recordStoryEvents(profile.id, [{ kind: "wood-chopped", count: swing.woodGained }], now);
    return {
      ...(await view(profile, now)),
      woodChopped: { nodeId, quantity: swing.woodGained, felled: swing.felled },
    };
  }
  throw await refusal(profile.id, now, ENERGY_BUSY);
}

/** One swing at a yard boulder, which grows back. */
export async function mineStackAcresStoneNode(
  token: string,
  nodeIdInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  if (!isStoneNodeId(nodeIdInput)) throw new StackAcresRequestError("There is nothing to mine there.", 400);
  const profile = await ensureProfile(token);
  const [energy, current] = await Promise.all([
    fitnessDrain(profile.id, LAND_SWING_ENERGY),
    getOrCreateStackAcresLandObstacle(profile.id, nodeIdInput),
  ]);
  const swing = swingAtStoneNode(current, now);
  const paid = swing && (await landSwing(profile.id, current, swing, energy, now));
  return {
    ...(await view(profile, now)),
    stoneMined: { landed: paid !== null, broke: paid !== null && swing!.cleared, amount: paid ?? 0 },
  };
}

/** Retry-safe: the pick is version-guarded, so a duplicate finds nothing to update and gives no energy. */
export async function gatherStackAcresForage(
  token: string,
  nodeIdInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  if (!isForageNodeId(nodeIdInput)) {
    throw new StackAcresRequestError("There is nothing to pick there.", 400);
  }
  const nodeId: ForageNodeId = nodeIdInput;
  const profile = await ensureProfile(token);

  const gain = forageEnergyGain(energyAt(await readStackAcresEnergy(profile.id), now));
  if (gain <= 0) return { ...(await view(profile, now)), foraged: null };

  const current: StoredForageNode = await getOrCreateStackAcresForageNode(profile.id, nodeId);
  const picked = pickForageNode(current, now);
  if (!picked) {
    return { ...(await view(profile, now)), foraged: null };
  }

  const written = await writeStackAcresForagePick(current, picked.nextState);
  if (!written) {
    return { ...(await view(profile, now)), foraged: null };
  }

  let moved: StackAcresEnergyAnchor | null = null;
  try {
    moved = await moveStackAcresEnergy(profile.id, gain, now);
  } catch (error) {
    await writeStackAcresForagePick(written, current).catch(() => null);
    throw error;
  }
  if (!moved) {
    // Guarded on the row this call just wrote, so a pick that landed in between is left alone.
    await writeStackAcresForagePick(written, current).catch(() => null);
    return { ...(await view(profile, now)), foraged: null };
  }

  await recordStoryEvents(profile.id, [{ kind: "forage-picked", count: picked.berries }], now);
  return {
    ...(await view(profile, now)),
    foraged: { nodeId, berries: picked.berries, energy: gain },
  };
}

export async function clearStackAcresUnit(
  token: string,
  unitIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  const unitId = parseUnitId(unitIdInput);
  const profile = await ensureProfile(token);

  const unit = await getStackAcresUnit(profile.id, unitId);
  if (!unit || unit.status !== "mucked" || unit.muckFee === null) {
    throw await refusal(profile.id, now, "Nothing to clear here.", 404);
  }

  const fee = unit.muckFee;
  await payForChange(profile.id, now, {
    gold: fee,
    reason: "stackacres_clear_muck",
    short: `Clearing this costs ${fee.toLocaleString()} Gold.`,
    change: async () => {
      if (!(await clearStackAcresMuck(unit))) throw new StackAcresRequestError("That moved on.", 409);
    },
    landed: async () => (await getStackAcresUnit(profile.id, unit.id)) === null,
  });

  return viewAfresh(token, now);
}

// --- Hidden secrets ---

/** The attempt is marked before the roll, so a crash can waste a tap but never give a second roll today. */
export async function tapStackAcresSecretZone(
  token: string,
  zoneIdInput: string,
  now = new Date(),
): Promise<StackAcresView & { discovery: SecretItemId | null }> {
  if (!isHiddenZoneId(zoneIdInput)) {
    throw new StackAcresRequestError("There is nothing to find there.", 400);
  }
  const zoneId: HiddenZoneId = zoneIdInput;
  const zone = HIDDEN_ZONES.find((candidate) => candidate.id === zoneId);
  if (!zone) throw new StackAcresRequestError("There is nothing to find there.", 400);
  const profile = await ensureProfile(token);

  const day = stackacresExchangeDay(now);
  const attemptKey = secretZoneAttemptKey(zoneId, day);

  const already = await readStackAcresSecretLedgerQty(profile.id, attemptKey);
  if (already >= 1) {
    return { ...(await view(profile, now)), discovery: null };
  }

  const marked = await adjustStackAcresSecretLedger(profile.id, attemptKey, 1);
  if (marked !== 1) {
    // Another tap marked it first (the count is past 1), so this one does not roll.
    return { ...(await view(profile, now)), discovery: null };
  }

  await recordStoryEvents(profile.id, [{ kind: "secret-zone-tapped", zoneId }], now);

  const found = rollSecretDiscovery(zone, secureRandom);
  let discovery: SecretItemId | null = null;
  if (found) {
    const credited = await adjustStackAcresSecretLedger(profile.id, found, 1);
    if (credited !== null) {
      discovery = found;
    } else {
      console.error("stackacres.secret_discovery_credit_failed", {
        profileId: profile.id,
        zoneId,
        item: found,
      });
    }
  }

  return { ...(await view(profile, now)), discovery };
}

export async function reachStackAcresQuestPlace(
  token: string,
  placeIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isQuestPlaceId(placeIdInput)) {
    throw new StackAcresRequestError("There is nothing to do there.", 400);
  }
  const placeId = placeIdInput;
  const profile = await ensureProfile(token);
  await recordStoryEvents(profile.id, [{ kind: "place-reached", placeId }], now);
  return view(profile, now);
}

export async function donateStackAcresSecretItem(
  token: string,
  itemIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isSecretItemId(itemIdInput)) throw new StackAcresRequestError("Not a real secret.", 400);
  const itemId: SecretItemId = itemIdInput;
  const profile = await ensureProfile(token);

  const held = await readStackAcresSecretLedgerQty(profile.id, itemId);
  if (held < 1) {
    throw await refusal(profile.id, now, `You have no ${SECRET_ITEM_CATALOGUE[itemId].label} to donate.`);
  }

  const remaining = await adjustStackAcresSecretLedger(profile.id, itemId, -1);
  if (remaining === null) {
    throw await refusal(profile.id, now, "That moved on.");
  }

  try {
    // False means it was donated before; the item is spent either way. Only a throw is refunded.
    await markStackAcresDonated(profile.id, itemId);
  } catch (error) {
    const onShow = async () => (await readStackAcresMuseum(profile.id)).includes(itemId);
    await undoUnlessSaved(error, onShow, () => adjustStackAcresSecretLedger(profile.id, itemId, 1));
  }

  return view(profile, now);
}

/** Refused while a boost is armed: a second one would be invisible, and the item wasted. */
export async function consumeStackAcresSecretItem(
  token: string,
  itemIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isSecretItemId(itemIdInput)) throw new StackAcresRequestError("Not a real secret.", 400);
  const itemId: SecretItemId = itemIdInput;
  const profile = await ensureProfile(token);

  const alreadyArmed = await readStackAcresSecretLedgerQty(profile.id, STACKACRES_DICE_BOOST_ARMED_KEY);
  if (alreadyArmed >= 1) {
    throw await refusal(profile.id, now, "You already have a lucky boost armed for your next harvest.");
  }

  const held = await readStackAcresSecretLedgerQty(profile.id, itemId);
  if (held < 1) {
    throw await refusal(profile.id, now, `You have no ${SECRET_ITEM_CATALOGUE[itemId].label} to use.`);
  }

  const remaining = await adjustStackAcresSecretLedger(profile.id, itemId, -1);
  if (remaining === null) {
    throw await refusal(profile.id, now, "That moved on.");
  }

  let armed: number | null = 1;
  try {
    armed = await adjustStackAcresSecretLedger(profile.id, STACKACRES_DICE_BOOST_ARMED_KEY, 1);
  } catch (error) {
    const isArmed = async () => (await readStackAcresSecretLedgerQty(profile.id, STACKACRES_DICE_BOOST_ARMED_KEY)) >= 1;
    await undoUnlessSaved(error, isArmed, () => adjustStackAcresSecretLedger(profile.id, itemId, 1));
  }
  if (armed === null) {
    await adjustStackAcresSecretLedger(profile.id, itemId, 1).catch(() => null);
    throw await refusal(profile.id, now, "Could not arm that boost.");
  }

  return view(profile, now);
}

export async function tradeStackAcresSecretItemToRay(
  token: string,
  itemIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isSecretItemId(itemIdInput)) throw new StackAcresRequestError("Not a real secret.", 400);
  const itemId: SecretItemId = itemIdInput;
  const profile = await ensureProfile(token);

  const held = await readStackAcresSecretLedgerQty(profile.id, itemId);
  if (held < 1) {
    throw await refusal(profile.id, now, `You have no ${SECRET_ITEM_CATALOGUE[itemId].label} to trade.`);
  }

  const day = stackacresExchangeDay(now);
  const [land, capacity, upkeepPaid, cropFieldsUnlocked, acres] = await Promise.all([
    readLand(profile.id),
    readStackAcresCapacity(profile.id),
    readStackAcresUpkeep(profile.id, day),
    readStackAcresCropFieldsUnlocked(profile.id),
    listStackAcresAcres(profile.id),
  ]);
  const fee = upkeepState(
    unlockedPlotCount(land.sectors, capacity, cropFieldsUnlocked),
    upkeepPaid,
    boughtAcreCount(acres),
  ).fee;
  const target = nextUpkeepPaidAfterDiceTrade(upkeepPaid, fee);
  if (target <= upkeepPaid) {
    throw await refusal(profile.id, now, "There is no Land Maintenance owed today to wipe.");
  }

  const remaining = await adjustStackAcresSecretLedger(profile.id, itemId, -1);
  if (remaining === null) {
    throw await refusal(profile.id, now, "That moved on.");
  }

  let raised = true;
  try {
    raised = await raiseStackAcresUpkeep(profile.id, day, target);
  } catch (error) {
    const isPaid = async () => (await readStackAcresUpkeep(profile.id, day)) >= target;
    await undoUnlessSaved(error, isPaid, () => adjustStackAcresSecretLedger(profile.id, itemId, 1));
  }
  if (!raised) {
    await adjustStackAcresSecretLedger(profile.id, itemId, 1).catch(() => null);
    throw await refusal(profile.id, now, "That moved on.");
  }

  return view(profile, now);
}

/** Call only after a guarded write confirms the settlement, or a refetch could re-roll it. */
function rollMuck(stock: StackAcresStock): number | null {
  return secureRandom() < STACKACRES_MUCK_CHANCE ? STACKACRES_CATALOGUE[stock].muckFee : null;
}

interface StackAcresHarvestResult {
  units: number;
  tally: { item: MachineItemId; quantity: number }[];
  /** Every settled yield at today's sell price: a production figure, not Gold paid. */
  gross: number;
  mucked: number;
  crit: boolean;
  critBonus: { item: StackAcresItem; quantity: number }[];
  careBonus: number;
}

/**
 * Collects everything ready (or the named units) into inventory. Muck and the crit are rolled only after the
 * guarded settlements, so a refetch cannot re-roll them. Allowed while banned: it only returns produce already
 * grown.
 */
export async function harvestStackAcres(
  token: string,
  input: { unitIds?: readonly string[] } = {},
  now = new Date(),
): Promise<StackAcresView & { harvest: StackAcresHarvestResult }> {
  const profile = await ensureProfile(token);
  // The Feed Silo settles first, so an animal it would have fed on time is
  // collected on time rather than refused as hungry.
  await runFeedSilo(profile.id, now);
  const [rows, comfort, day, tool] = await Promise.all([
    rowsWithLives(profile.id),
    barnComfortFor(profile.id),
    farmGrowDay(profile.id, now),
    readStackAcresToolTier(profile.id),
  ]);
  // A piped crop is never dry, so it ripens on its own clock; without this it
  // read as dry and could not be brought in.
  const [irrigated, away] = await Promise.all([
    irrigatedUnitIdsFor(profile.id, rows),
    herdAwayFor(profile.id, rows, now),
  ]);
  const roundNow = async (): Promise<StackAcresRoundSnapshot> => ({
    units: toStackAcresUnitSnapshots(rows, now, day, irrigated, comfort, away),
    revision: await readStackAcresRevision(profile.id),
  });

  // One named unit that is not ready gets the specific reason. A batch brings in what it still can: refusing the
  // lot put every other crop back on screen.
  const named = input.unitIds && input.unitIds.length > 0 ? new Set(input.unitIds) : null;
  if (named && named.size === 1) {
    for (const unitId of named) {
      const row = rows.find((candidate) => candidate.id === unitId);
      if (!row || row.status !== "working") {
        throw new StackAcresRequestError("Nothing to collect here.", 404, { round: await roundNow() });
      }
      if (isMarketLivestock(row.stock)) {
        throw new StackAcresRequestError(MARKET_ANIMAL_NOT_COLLECTED, 409, { round: await roundNow() });
      }
      if (row.life?.idle) {
        throw new StackAcresRequestError(IDLE_MESSAGES[row.life.idle](unitName(row)), 409, { round: await roundNow() });
      }
      const wandered = away.get(row.id);
      if (wandered) throw new StackAcresRequestError(herdAwayLine(unitName(row), wandered, now.getTime()), 409, { round: await roundNow() });
      if (isStackAcresUnitHungry(row, now, comfort)) {
        throw new StackAcresRequestError("Feed them first.", 409, { round: await roundNow() });
      }
      if (!isStackAcresUnitReady(row, now, day, irrigated.has(row.id), comfort)) {
        throw new StackAcresRequestError("Not ready yet.", 409, { round: await roundNow() });
      }
    }
  }

  const ready = rows.filter(
    (row) =>
      (!named || named.has(row.id)) &&
      !isMarketLivestock(row.stock) &&
      !away.has(row.id) &&
      isStackAcresUnitReady(row, now, day, irrigated.has(row.id), comfort),
  );
  if (ready.length === 0) {
    throw new StackAcresRequestError("Nothing is ready yet.", 409, { round: await roundNow() });
  }

  const candidateOf = (row: StoredStackAcresUnit): HarvestCandidate => ({
    unitId: row.id,
    stock: row.stock,
    // Rule 3: the snapshot taken at stocking, never a re-read of the
    // catalogue, plus whatever this cycle's feeding and daily tending earned
    // on top. `careBonus` is clamped to CARE_BONUS_CAP at every write and by
    // a CHECK constraint besides, so this sum has a hard ceiling that does
    // not depend on how often the player tended. Its blood and its age come
    // last (`batchFor`): at most two more, and never the last one taken away.
    yieldQuantity: batchFor(row),
  });

  const planned = settleHarvest(ready.map(candidateOf));

  const picked: StoredStackAcresUnit[] = [];
  let mucked = 0;
  const settle = async (row: StoredStackAcresUnit): Promise<boolean> => {
    const muckFee = row.permanent ? null : rollMuck(row.stock);
    // A crop restarts on its own snapshotted days, from today and unwatered; an animal on its real timer.
    const restartCrop = row.permanent && growsByDays(row.stock) ? sownCrop(cropDaysOf(row, day)?.growDays ?? effectiveGrowDays(row.stock), day) : null;
    const restart = row.permanent
      ? {
          readyAt: new Date(
            now.getTime() +
              (restartCrop ? restartCrop.growDays * STACKACRES_DAY_MS : STACKACRES_CATALOGUE[row.stock].durationMs),
          ),
          wateredAt: irrigated.has(row.id) ? now : null,
          crop: restartCrop,
        }
      : null;
    const done = await collectStackAcresUnit(row, now, muckFee, restart);
    // Rule 2: a lost race did not happen here; whoever won it was credited instead.
    if (!done) return false;
    picked.push(row);
    if (muckFee !== null) mucked += 1;
    if (row.soilSlot !== null && enrichesSoil(row.stock)) {
      await markSoilEnriched(profile.id, row.soilSlot);
    }
    return true;
  };
  const settleAll = (batch: readonly StoredStackAcresUnit[]) =>
    sideBySide(batch, settle, (done) => done, (row, error) =>
      console.error("stackacres.harvest_cut_short", { profileId: profile.id, unitId: row.id, ready: ready.length, error }),
    );
  try {
    const lost = new Set((await settleAll(ready)).filter(({ result }) => result === false).map(({ entry }) => entry.id));
    // A guard lost to the Feed Silo or a watering can still be ready: read those again and try once more.
    if (lost.size > 0) {
      const fresh = await rowsWithLives(profile.id);
      await settleAll(fresh.filter((row) => lost.has(row.id) && isStackAcresUnitReady(row, now, day, irrigated.has(row.id), comfort)));
    }
  } catch (error) {
    // What was already picked is off the beds, so it still has to reach the shelf. The rest stays ready.
    if (picked.length === 0) throw error;
    console.error("stackacres.harvest_retry_failed", { profileId: profile.id, picked: picked.length, error });
  }
  // They finish in any order; the answer lists them in the farm's own.
  const place = new Map(ready.map((row, i) => [row.id, i]));
  const settled = picked.sort((a, b) => place.get(a.id)! - place.get(b.id)!);

  if (settled.length === 0) {
    throw await refusal(profile.id, now, "That moved on.");
  }

  // Disarmed atomically before the roll, so two harvests cannot both use one boost. A failed disarm rolls without
  // it.
  const diceBoostArmed =
    (await readStackAcresSecretLedgerQty(profile.id, STACKACRES_DICE_BOOST_ARMED_KEY).catch(() => 0)) >= 1;
  const diceBoost =
    diceBoostArmed &&
    (await adjustStackAcresSecretLedger(profile.id, STACKACRES_DICE_BOOST_ARMED_KEY, -1).catch(() => null)) !==
      null;
  const critChance = effectiveCritChance(stackacresToolTierDef(tool).critChance, diceBoost);

  const critical = rollHarvestCrit(tool, secureRandom, critChance);

  const actual: HarvestSettlement =
    settled.length === ready.length ? planned : settleHarvest(settled.map(candidateOf));

  const critBonusTally = new Map<StackAcresItem, number>();
  if (critical) {
    for (const line of actual.lines) {
      const bonus = critBonusQuantity(line.quantity, tool);
      if (bonus > 0) critBonusTally.set(line.item, (critBonusTally.get(line.item) ?? 0) + bonus);
    }
  }

  const baseTally = harvestTally(actual);

  const finalTally = new Map<MachineItemId, number>();
  for (const { item, quantity } of baseTally) {
    const inventoryItem: MachineItemId = item;
    finalTally.set(inventoryItem, (finalTally.get(inventoryItem) ?? 0) + quantity);
  }
  const straw = actual.lines.filter((line) => line.stock === "wheat").length * 3;
  if (straw > 0) finalTally.set("straw", (finalTally.get("straw") ?? 0) + straw);
  for (const [item, bonus] of critBonusTally) finalTally.set(item, (finalTally.get(item) ?? 0) + bonus);

  // If it can't be shelved the units stay settled, and the answer reports nothing landed.
  const credits = [...finalTally].map(([item, quantity]) => ({ item, quantity }));
  const revision = await creditGoods(profile.id, credits);
  adoptCommittedRevision(revision);
  const credited = revision === null ? [] : credits;

  const settledByStock = new Map<StackAcresStock, number>();
  for (const row of settled) settledByStock.set(row.stock, (settledByStock.get(row.stock) ?? 0) + 1);
  const animalsCollected = settled.filter((row) => isHerdStock(row.stock)).length;
  await Promise.all([
    recordStackAcresHarvests(harvestEntries(profile.id, settled, actual.lines, now)),
    recordStoryEvents(
      profile.id,
      [...settledByStock].map(([stock, count]) => ({ kind: "harvested", stock, count })),
      now,
    ),
    grantSkillXp(profile.id, "farming", SKILL_XP.harvest * (settled.length - animalsCollected)),
    grantSkillXp(profile.id, "husbandry", SKILL_XP.collect * animalsCollected),
  ]);

  return {
    ...(await view(profile, now)),
    harvest: {
      units: settled.length,
      tally: credited,
      gross: actual.gross,
      mucked,
      crit: critical,
      critBonus: [...critBonusTally].map(([item, quantity]) => ({ item, quantity })),
      careBonus: settled.reduce((total, row) => total + (row.careBonus ?? 0), 0),
    },
  };
}

function harvestEntries(
  profileId: string,
  rows: readonly StoredStackAcresUnit[],
  lines: readonly { readonly unitId: string; readonly gold: number }[],
  now: Date,
): StackAcresHarvestEntry[] {
  const gold = new Map(lines.map((line) => [line.unitId, line.gold]));
  return rows.flatMap((row) => {
    const payout = gold.get(row.id);
    if (payout === undefined) return [];
    return [{
      profileId,
      unitId: row.id,
      stock: row.stock,
      stake: row.stake,
      payout,
      startedAt: row.startedAt,
      collectedAt: now.toISOString(),
      // For owned stock `stake` is notional; this flag tells them apart.
      permanent: row.permanent,
    }];
  });
}

/** If the replant fails the harvest still stands and no seed is spent. */
export async function replantStackAcres(
  token: string,
  unitIdInput: string,
  now = new Date(),
): Promise<StackAcresView & { harvest: StackAcresHarvestResult; replanted: boolean; replantError?: string }> {
  const profile = await ensureProfile(token);
  const unitId = parseUnitId(unitIdInput);
  const row = await getStackAcresUnit(profile.id, unitId);
  if (!row || row.status !== "working" || !isStackAcresCrop(row.stock)) {
    throw await refusal(profile.id, now, "Only a ready crop can be replanted.");
  }
  if (row.soilSlot === null) {
    throw await refusal(profile.id, now, "That crop has no bed to replant.");
  }

  const soil = soilMapFor(await listStackAcresSoilTiles(profile.id));
  const bed = soilSlotTile(soil, row.soilSlot);
  if (!bed) {
    throw await refusal(profile.id, now, "That crop's bed is no longer available.");
  }

  const harvested = await harvestStackAcres(token, { unitIds: [unitId] }, now);
  try {
    const replanted = await stockStackAcres(
      token,
      { stock: row.stock, tile: { tx: bed.tx, ty: bed.ty }, exactTile: true },
      now,
    );
    return { ...replanted, harvest: harvested.harvest, replanted: true };
  } catch (error) {
    const message = error instanceof StackAcresRequestError ? error.message : "The bed stayed harvested; replant it when ready.";
    if (!(error instanceof StackAcresRequestError)) {
      console.error("stackacres.replant_failed_after_harvest", { profileId: profile.id, unitId, error });
    }
    return { ...harvested, replanted: false, replantError: message };
  }
}

/** Only animals that are home and fed go. They leave the farm in the same step that writes the receipt. */
export async function shipStackAcresLivestock(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { shipped: StackAcresShipment }> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  await runFeedSilo(profile.id, now);
  const rows = await listStackAcresUnits(profile.id);
  const comfort = await barnComfortFor(profile.id);
  const away = await herdAwayFor(profile.id, rows, now);

  const market = rows.filter((row) => isMarketLivestock(row.stock));
  const ready = market.filter((row) => !away.has(row.id) && isStackAcresUnitReady(row, now, 0, false, comfort));
  if (ready.length === 0) {
    throw await refusal(
      profile.id,
      now,
      market.length === 0 ? "You have no hogs or steers to sell." : "Nothing is ready to sell yet.",
    );
  }

  const lines: ShippedAnimal[] = [];
  for (const row of ready) {
    const line = shippedLine(row);
    if (line) lines.push(line);
  }

  const gold = shipmentGold(lines);
  const receipt = await recordPayout(profile.id, now, {
    kind: "stackacres_ship",
    source: { type: "livestock", units: ready.filter((row) => lines.some((line) => line.unitId === row.id)) },
    gross: gold,
    fee: await landFee(profile.id),
  });
  if (!receipt) {
    throw await refusal(profile.id, now, "That moved on.");
  }

  await recordStackAcresHarvests(harvestEntries(profile.id, ready, lines, now));

  await payReceipt(receipt, profile.id);

  return {
    ...(await viewAfresh(token, now)),
    shipped: { animals: lines, gold, paid: receipt.net },
  };
}

// --- Processing: wheat, machines, Town Contracts ---

/** Takes gathered materials and returns the undo. A short line puts back whatever already left. */
async function spendStackAcresMaterials(
  profileId: string,
  materials: readonly { readonly item: MachineItemId; readonly quantity: number }[],
  now: Date,
  short: (material: { readonly item: MachineItemId; readonly quantity: number }) => string,
): Promise<{ refund: () => Promise<void> }> {
  const taken: { readonly item: MachineItemId; readonly quantity: number }[] = [];
  const refund = () => returnItems(profileId, taken);
  for (const material of materials) {
    const remaining = await adjustStackAcresInventory(profileId, material.item, -material.quantity).catch(async (error) => {
      await refund();
      throw error;
    });
    if (remaining === null) {
      await refund();
      throw await refusal(profileId, now, short(material), 400);
    }
    taken.push(material);
  }
  return { refund };
}

export async function placeStackAcresMachine(
  token: string,
  kindInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isMachineKind(kindInput)) throw new StackAcresRequestError("Not a real machine.", 400);
  const kind: MachineKind = kindInput;
  const def = MACHINE_CATALOGUE[kind];
  const profile = await ensureProfile(token);

  // The Vat, the Cellar and the Farm Kitchen are no longer built (see
  // RETIRED_MACHINE_KINDS). Refused before anything is spent.
  if (isRetiredMachine(kind)) {
    throw await refusal(profile.id, now, `The ${def.label} isn't built any more.`);
  }

  const machines = await listStackAcresMachines(profile.id);
  // The `homestead_machines_one_per_kind` index is the real guard.
  if (machines.some((machine) => machine.kind === kind)) {
    throw await refusal(profile.id, now, `You already have a ${def.label}.`);
  }
  if (machines.length >= MACHINE_CAP) {
    throw await refusal(
      profile.id,
      now,
      `You already have ${MACHINE_CAP} machines placed. That is all the room there is for now.`,
    );
  }

  const { refund: refundMaterials } = await spendStackAcresMaterials(
    profile.id,
    def.materials ?? [],
    now,
    (material) =>
      `A ${def.label} needs ${material.quantity.toLocaleString()} ${machineItemNoun(material.item, material.quantity)}.`,
  );

  const id = randomUUID();
  await payForChange(profile.id, now, {
    gold: def.placeCost,
    reason: "stackacres_machine",
    short: `A ${def.label} costs ${def.placeCost.toLocaleString()} Gold.`,
    change: async () => {
      if (!(await createStackAcresMachine(profile.id, kind, now, id))) {
        throw new StackAcresRequestError(`You already have a ${def.label}.`, 409);
      }
    },
    landed: async () => (await listStackAcresMachines(profile.id)).some((machine) => machine.id === id),
    giveBack: refundMaterials,
  });

  return viewAfresh(token, now);
}

/** Neither the Vat nor the Cellar takes a new batch any more; one sealed before that can still be collected. */
async function requireAgingMachine(profileId: string, kind: "vat" | "cellar", now: Date) {
  const machines = await listStackAcresMachines(profileId);
  const machine = machines.find((candidate) => candidate.kind === kind);
  if (!machine) {
    throw await refusal(
      profileId,
      now,
      kind === "vat" ? "Place a Fermenting Vat first." : "Build the Preserves Cellar first.",
      404,
    );
  }
  return machine;
}

export async function collectStackAcresVat(
  token: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  return collectStackAcresAging(token, "vat", AGING_TIERS, now);
}

export async function collectStackAcresCellar(
  token: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  return collectStackAcresAging(token, "cellar", CELLAR_AGING_TIERS, now);
}

async function collectStackAcresAging(
  token: string,
  kind: "vat" | "cellar",
  tiers: readonly AgingTier[],
  now: Date,
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  const machine = await requireAgingMachine(profile.id, kind, now);
  const place = kind === "vat" ? "the vat" : "the cellar";

  const manifest = await readStackAcresAgingManifest(profile.id, machine.id);
  if (!manifest) {
    throw await refusal(profile.id, now, `Nothing is sealed in ${place}.`, 404);
  }

  const elapsedMs = now.getTime() - Date.parse(manifest.sealedAt);
  const tier = vatTierForElapsed(elapsedMs, tiers);
  if (!tier) {
    throw await refusal(profile.id, now, `Still aging. Come back once it reaches ${tiers[0].label} quality.`);
  }
  const gold = agedGoldValue(manifest.baseGoldValue, tier);

  const receipt = await recordPayout(profile.id, now, {
    kind: `stackacres_${kind}_collect`,
    source: { type: "aging", manifest },
    gross: gold,
    fee: await landFee(profile.id),
  });
  if (!receipt) {
    throw await refusal(profile.id, now, "That batch was already collected.");
  }
  // `vatCollected.gold` below is the batch's full worth; the receipt carries what's left after the land fee.
  await payReceipt(receipt, profile.id);

  return {
    ...(await viewAfresh(token, now)),
    vatCollected: {
      quantity: manifest.quantity,
      tier: tier.tier,
      stars: tier.stars,
      multiplier: tier.multiplier,
      gold,
    },
  };
}

/**
 * Settles everything that became possible since the last call: ripe wheat plots, finished machines, idle queued
 * machines with enough input, the Feed Silo. Polled by the client, idempotent, and moves no Gold.
 */
interface StackAcresWorkResult {
  wheatCollected: number;
  machinesStarted: number;
  machinesCollected: number;
  siloServings: number;
  goal?: ChapterGoal;
}

/** Marks a chapter food as made. Returns it the first time only. A failed write is logged and the
 *  next batch sets it, so it never fails the action that made the food. */
async function recordChapterGoal(profileId: string, item: string): Promise<ChapterGoal | undefined> {
  if (!isChapterGoal(item)) return undefined;
  try {
    return (await recordStackAcresFlag(profileId, chapterMadeKey(item))) ? item : undefined;
  } catch (error) {
    console.error("stackacres.chapter_goal_failed", { profileId, item, error });
    return undefined;
  }
}

/**
 * Takes a queued recipe's inputs and starts the machine under its version guard. "short" (not enough on hand)
 * and "lost" (another call started it) both hand back whatever left.
 */
async function startRecipeRun(
  profileId: string,
  machine: StoredMachine,
  recipeId: RecipeId,
  batches: number,
  now: Date,
): Promise<Date | "short" | "lost"> {
  const def = RECIPE_CATALOGUE[recipeId];
  const taken: { item: MachineItemId; quantity: number }[] = [];
  try {
    for (const input of def.inputs) {
      const quantity = input.quantity * batches;
      if ((await adjustStackAcresInventory(profileId, input.item, -quantity)) === null) {
        await returnItems(profileId, taken);
        return "short";
      }
      taken.push({ item: input.item, quantity });
    }
    // N batches take N times as long, the same wait as N single taps.
    const readyAt = new Date(now.getTime() + def.processingMs * batches);
    if (await startStackAcresMachine(machine, now, readyAt, recipeId, def.output.quantity * batches)) return readyAt;
  } catch (error) {
    const running = async () =>
      (await listStackAcresMachines(profileId)).some(
        ({ id, status, version, startedAt }) =>
          id === machine.id && status === "working" && version === machine.version + 1 && Date.parse(startedAt ?? "") === now.getTime(),
      );
    await undoUnlessSaved(error, running, () => returnItems(profileId, taken));
    return new Date(now.getTime() + def.processingMs * batches);
  }
  await returnItems(profileId, taken);
  return "lost";
}

export async function workStackAcres(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { work: StackAcresWorkResult }> {
  const profile = await ensureProfile(token);
  const siloServings = await runFeedSilo(profile.id, now);

  let wheatCollected = 0;
  const wheatPlots = await listStackAcresWheatPlots(profile.id);
  for (const plot of wheatPlots) {
    if (!isWheatPlotReady(plot, now)) continue;
    const settled = await collectStackAcresWheatPlot(plot, now);
    if (!settled) continue;
    const shelved = await creditGoods(profile.id, [
      { item: "wheat", quantity: WHEAT_YIELD_QUANTITY },
      { item: "straw", quantity: 3 },
    ]);
    if (shelved !== null) wheatCollected += 1;
  }

  let machinesStarted = 0;
  let machinesCollected = 0;
  let goal: ChapterGoal | undefined;
  const processedEvents: StoryEvent[] = [];
  const machines = await listStackAcresMachines(profile.id);
  for (const machine of machines) {
    if (machine.status === "idle") {
      // Instant recipes are the player's choice; auto-starting one would silently spend their goods.
      if (!(AUTO_START_MACHINES as readonly string[]).includes(machine.kind)) continue;
      const recipe = recipesForMachine(machine.kind).find((id) => !isInstantRecipe(id));
      if (!recipe) continue;
      const run = await startRecipeRun(profile.id, machine, recipe, 1, now);
      if (run === "short" || run === "lost") continue;
      machinesStarted += 1;
    } else if (isMachineDone(machine, now)) {
      // Pays what the row snapshotted at the start, so a retune mid-run changes nothing.
      const settled = await collectStackAcresMachine(machine, now);
      if (!settled) continue;
      if (!machine.recipeId || machine.unitsProcessing <= 0) {
        console.error("stackacres.machine_run_missing_recipe", {
          profileId: profile.id,
          machineId: machine.id,
        });
        continue;
      }
      const output = RECIPE_CATALOGUE[machine.recipeId].output.item;
      const credited = machine.unitsProcessing;
      if ((await creditGoods(profile.id, [{ item: output, quantity: credited }])) === null) continue;
      machinesCollected += 1;
      processedEvents.push({ kind: "processed", recipe: machine.recipeId, count: credited });
      goal = (await recordChapterGoal(profile.id, output)) ?? goal;
    }
  }

  await recordStoryEvents(profile.id, processedEvents, now);
  return {
    ...(await view(profile, now)),
    work: {
      wheatCollected,
      machinesStarted,
      machinesCollected,
      siloServings,
      goal,
    },
  };
}

/**
 * An instant recipe debits and credits in one transaction. A queued one debits, then starts the machine under its
 * version guard. A null from the store is a refusal with nothing written, answered 409 so the client can tell it
 * from an ambiguous failure.
 */
interface ProcessRecipeResult {
  recipe: RecipeId;
  produced: { item: MachineProcessedItem; quantity: number } | null;
  readyAt: string | null;
  goal?: ChapterGoal;
}

export async function processRecipe(
  profileId: string,
  recipeId: RecipeId,
  now = new Date(),
  batches = 1,
): Promise<ProcessRecipeResult> {
  const def = RECIPE_CATALOGUE[recipeId];
  const maxBatches = maxBatchesFor(recipeId);
  if (!Number.isInteger(batches) || batches < 1 || batches > maxBatches) {
    throw new StackAcresRequestError(`Run between 1 and ${maxBatches} batches at a time.`, 400);
  }

  const machines = await listStackAcresMachines(profileId);
  const machine = machines.find(
    (candidate) => candidate.kind === def.machine && candidate.status === "idle",
  );
  if (!machine) {
    const owned = machines.some((candidate) => candidate.kind === def.machine);
    throw new StackAcresRequestError(
      owned
        ? `Your ${MACHINE_CATALOGUE[def.machine].label} is already running.`
        : `You need a ${MACHINE_CATALOGUE[def.machine].label} for that.`,
      409,
    );
  }

  const shortfall = () =>
    new StackAcresRequestError(
      `Not enough. ${batches > 1 ? `${batches} batches take` : "One batch takes"} ${def.inputs
        .map((input) => machineItemLabel(input.item, input.quantity * batches))
        .join(" + ")}.`,
      409,
    );

  if (isInstantRecipe(recipeId)) {
    const inputs = scaledInputs(recipeId, batches);
    const output = { item: def.output.item, quantity: def.output.quantity * batches };
    const total =
      inputs.length === 1
        ? await processStackAcresRecipe(profileId, inputs[0], output)
        : await processStackAcresRecipeMulti(profileId, inputs, output);
    if (total === null) throw shortfall();
    return { recipe: recipeId, produced: output, readyAt: null };
  }

  const run = await startRecipeRun(profileId, machine, recipeId, batches, now);
  if (run === "short") throw shortfall();
  if (run === "lost") throw new StackAcresRequestError("That machine just started something else.", 409);
  return { recipe: recipeId, produced: null, readyAt: run.toISOString() };
}

export async function processStackAcresRecipeAction(
  token: string,
  recipeInput: string,
  now = new Date(),
  batches = 1,
): Promise<StackAcresView & { processed: ProcessRecipeResult }> {
  if (!isRecipeId(recipeInput)) throw new StackAcresRequestError("Not a real recipe.", 400);
  const profile = await ensureProfile(token);
  const processed = await processRecipe(profile.id, recipeInput, now, batches);
  // An instant recipe is made right here; a queued one is counted when
  // `workStackAcres` collects it, so it is never counted twice.
  if (processed.produced !== null) {
    processed.goal = await recordChapterGoal(profile.id, processed.produced.item);
    await recordStoryEvents(
      profile.id,
      [{ kind: "processed", recipe: processed.recipe, count: processed.produced.quantity }],
      now,
    );
  }
  return { ...(await view(profile, now)), processed };
}

/**
 * The next order for this farm, from the goods it can make: with one contract at a time, an unfulfillable one
 * blocks every future one. A farm that has never delivered is asked for something small from its beds, on a first
 * ask and after passing on one alike.
 */
async function drawContractFor(profileId: string, now: Date, passed: MachineItemId | null = null) {
  const [machines, units, inventory, filled] = await Promise.all([
    listStackAcresMachines(profileId),
    listStackAcresUnits(profileId),
    readStackAcresInventory(profileId),
    listStackAcresFilledSupply(profileId),
  ]);
  const producible = contractableItems({
    machineKinds: machines.map((machine) => machine.kind),
    ownedStocks: units.map((unit) => unit.stock),
    inventory,
  });
  if (filled.length === 0) return drawFirstContract(producible, inventory, secureRandom, passed);
  return drawContract(producible, secureRandom, { profile: profileId, day: await farmGrowDay(profileId, now) });
}

export async function requestStackAcresContract(
  token: string,
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);

  const existing = await readStackAcresOpenContract(profile.id);
  if (existing) {
    throw await refusal(profile.id, now, "The town already has a contract open for you.");
  }

  const def = await drawContractFor(profile.id, now);
  if (!def) {
    throw await refusal(profile.id, now, "The town has nothing to ask for yet. Place a machine first.");
  }
  // Null means a concurrent tab posted one first; the view shows it.
  await createStackAcresContract(profile.id, def);

  return view(profile, now);
}

/**
 * At most once per UTC day, read off the newest passed contract. The status guard makes a double tap spend one
 * day.
 */
export async function passStackAcresContract(
  token: string,
  now = new Date(),
  expectedContractId?: string,
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);

  const existing = await readStackAcresOpenContract(profile.id);
  if (expectedContractId !== undefined && existing?.id !== expectedContractId) {
    throw await refusal(profile.id, now, "The town order changed. Check the board again.");
  }
  if (!existing) {
    throw await refusal(profile.id, now, "There is no contract to pass on.");
  }

  const today = stackacresExchangeDay(now);
  if (contractPassSpent(await readStackAcresLastContractPassDay(profile.id), today)) {
    throw await refusal(
      profile.id,
      now,
      "You have already passed on an order today. The town will hold this one until tomorrow.",
    );
  }

  const passed = await passStoredContract(existing, now);
  if (!passed) {
    throw await refusal(profile.id, now, "That contract is already settled.");
  }

  const def = await drawContractFor(profile.id, now, existing.item);
  if (def) await createStackAcresContract(profile.id, def);

  return view(profile, now);
}

export async function fulfillStackAcresTownContract(
  token: string,
  now = new Date(),
  expectedContractId?: string,
): Promise<StackAcresView & { contractReward: { gold: number; influence: number } }> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);

  const contract = await readStackAcresOpenContract(profile.id);
  if (expectedContractId !== undefined && contract?.id !== expectedContractId) {
    throw await refusal(profile.id, now, "The town order changed. Check the board again.");
  }
  if (!contract) {
    throw await refusal(profile.id, now, "There is no contract open right now.", 404);
  }

  const inventory = await readStackAcresInventory(profile.id);
  if (!canFulfillContract(inventoryQuantity(inventory, contract.item), contract)) {
    throw await refusal(profile.id, now, `This contract needs ${machineItemLabel(contract.item, contract.quantity)}.`);
  }

  const receipt = await recordPayout(profile.id, now, {
    kind: "stackacres_contract",
    source: { type: "contract", contract },
    gross: contract.goldReward,
    fee: await landFee(profile.id),
  });
  if (!receipt) {
    throw await refusal(profile.id, now, "That contract was already settled.");
  }
  // `contractReward.gold` below is the full reward; the receipt carries what's left after the land fee.
  await payReceipt(receipt, profile.id);

  await recordStoryEvents(profile.id, [{ kind: "contract-fulfilled" }], now);
  return {
    ...(await viewAfresh(token, now)),
    contractReward: { gold: contract.goldReward, influence: contract.influenceReward },
  };
}

function busFarmOf(stocks: readonly StackAcresStock[], machines: readonly MachineKind[], hunts: boolean): BusFarm {
  return { facts: { stocks, machines, hunts }, plots: stocks.length };
}

async function busFarmFor(profileId: string): Promise<BusFarm> {
  const [rows, machines, skills] = await Promise.all([
    listStackAcresUnits(profileId),
    listStackAcresMachines(profileId),
    readStackAcresSkillXp(profileId),
  ]);
  return busFarmOf(rows.map((row) => row.stock), machines.map((machine) => machine.kind), skills.hunting > 0);
}

const BUS_REFUSALS = {
  "not-here": "The town truck isn't here right now.",
  "not-wanted": "The truck has all it needs of that.",
  "none-to-load": "You have none of that in the barn.",
  busy: "The truck was busy. Try that again.",
} as const;

/** Puts goods from the barn on the supply bus. Pays nothing: the Gold comes when the bus leaves. */
export async function loadStackAcresSupplyBus(
  token: string,
  input: { item: string; quantity: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  if (!isMachineItem(input.item) || !Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw await refusal(profile.id, now, "Load a real amount of something the truck wants.", 400);
  }
  // The bus is the Market's mass supply run. Until the Market is theirs, the town's orders are the local ones.
  if ((await readGrocery(profile.id)) === null) {
    throw await refusal(profile.id, now, "The town truck is the Market owner's to load. Take the Market over from Mr. Marlowe first.", 400);
  }
  const result = await loadSupplyBus(profile.id, await busFarmFor(profile.id), input.item, input.quantity, await readStackAcresClockOffset(profile.id), now);
  if (!result.ok) {
    throw await refusal(profile.id, now, BUS_REFUSALS[result.reason], result.reason === "busy" ? 409 : 400);
  }
  return viewAfresh(token, now);
}

export async function settleStackAcresSupplyBuses(token: string, now = new Date()): Promise<StackAcresView & { busSettled: { settled: number; gold: number } }> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  const { unpaid, ...busSettled } = await settleSupplyBuses(profile.id, await readStackAcresClockOffset(profile.id), now);
  // 500, not 503: resending would find the bus already gone.
  if (unpaid) throw new StackAcresRequestError(PAYOUT_OWED, 500);
  return { ...(await viewAfresh(token, now)), busSettled };
}

export async function claimStackAcresFarmBoard(
  token: string,
  code: string,
  now = new Date(),
): Promise<StackAcresView & { farmBoardClaim: { gold: number; influence: number } }> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  const claim = await claimFarmBoardReward(profile.id, code, now);
  if (!claim.ok) {
    throw await refusal(profile.id, now, FARM_BOARD_REFUSALS[claim.reason], 400);
  }
  if (claim.unpaid) throw new StackAcresRequestError(PAYOUT_OWED, 500);
  return {
    ...(await viewAfresh(token, now)),
    farmBoardClaim: { gold: claim.entry.goldReward, influence: claim.entry.influenceReward },
  };
}

/** Stores the job board and the bus's manifest ahead of every action, so a read stays write-free. Never throws. */
export async function prepareStackAcresAction(profileId: string, now = new Date()): Promise<void> {
  await Promise.all([
    storeFarmBoardBeforeAction(profileId, now, async () => {
      const [rows, seedStock, machines] = await Promise.all([
        listStackAcresUnits(profileId),
        readStackAcresSeedStock(profileId),
        listStackAcresMachines(profileId),
      ]);
      return farmBoardFacts(
        rows.map((row) => row.stock),
        seedStock,
        machines.map((machine) => machine.kind),
      );
    }),
    storeSupplyBusBeforeAction(profileId, now, {
      clockOffset: () => readStackAcresClockOffset(profileId),
      ownsMarket: async () => (await readGrocery(profileId)) !== null,
      farm: () => busFarmFor(profileId),
    }),
  ]);
}

const FARM_BOARD_REFUSALS: Record<"unknown" | "unfinished" | "already-claimed" | "conflict" | "paid-out", string> = {
  unknown: "That job is not on your board.",
  unfinished: "That job is not finished yet.",
  "already-claimed": "You have already taken that reward.",
  conflict: "Your board was busy. Try that again.",
  "paid-out": "This job has paid all it can for now. It comes back when the board changes.",
};

/**
 * The goods leave, the fee comes off and a receipt is written in one step. A retry under the same `key` finds the
 * receipt and only finishes the payment.
 */
export async function sellStackAcresItem(
  token: string,
  input: { item: string; quantity: number; buyer: string; key: string },
  now = new Date(),
): Promise<StackAcresView & { sold: { item: MachineItemId; quantity: number; gold: number; net: number } }> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);

  if (!isMachineItem(input.item)) {
    throw await refusal(profile.id, now, "That is not something you can sell.", 400);
  }
  const item: MachineItemId = input.item;
  if (machineItemSellPrice(item) <= 0) {
    throw await refusal(profile.id, now, `${machineItemNoun(item, 1)} is a farm material, not a sale good.`, 400);
  }
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw await refusal(profile.id, now, "Sell a positive amount.", 400);
  }

  if (!isTownBuyer(input.buyer) || !buyerTakes(input.buyer, item)) {
    const rightBuyer = townBuyerFor(item);
    if (rightBuyer === null) {
      throw await refusal(profile.id, now, `Nobody in town buys ${machineItemNoun(item, 2)}. Keep it for building.`, 400);
    }
    const right = TOWN_BUYERS[rightBuyer];
    const asked = isTownBuyer(input.buyer) ? TOWN_BUYERS[input.buyer].name : "They";
    throw await refusal(
      profile.id,
      now,
      `${asked} doesn't buy ${machineItemNoun(item, 2)}. ${right.name} does, at ${right.place}.`,
      400,
    );
  }

  const sale = await recordStackAcresSale({
    farmProfileId: profile.id,
    key: input.key,
    buyer: input.buyer,
    item,
    quantity: input.quantity,
    price: isStackAcresCrop(item) ? marketQuote(profile.id, item, await farmGrowDay(profile.id, now)).price : machineItemSellPrice(item),
    day: stackacresUpkeepDay(now),
    fee: await landFee(profile.id),
  });
  if (sale.kind === "stale") {
    throw new ArcadeRequestError<never, typeof SAVE_GONE_REASON>(FARM_SAVE_GONE, 409, { reason: SAVE_GONE_REASON });
  }
  if (sale.kind === "conflict") throw new StackAcresRequestError("That sale was already made with a different amount.", 409);
  if (sale.kind === "short" || !("receipt" in sale)) {
    throw await refusal(profile.id, now, "Not enough on hand.");
  }
  const { receipt } = sale;

  try {
    await payStackAcresSale(receipt, profile.id);
    return {
      ...(await viewAfresh(token, now)),
      sold: { item, quantity: receipt.quantity, gold: receipt.gross, net: receipt.net },
    };
  } catch (error) {
    // 503: the client sends the same key again, which finds the receipt and finishes it.
    console.error("stackacres.sale_unfinished", { receipt: receipt.id, error });
    throw new StackAcresRequestError("Your sale is saved and the payment is still going through.", 503);
  }
}

// --- Sprinklers ---

/** Stamps the crops a changed sprinkler layout waters, or used to (`before`). */
async function recomputeIrrigation(
  profileId: string,
  now: Date,
  before: ReadonlySet<string>,
): Promise<void> {
  const [rows, sprinklers, purchasedSoil] = await Promise.all([
    listStackAcresUnits(profileId),
    listStackAcresSprinklers(profileId),
    listStackAcresSoilTiles(profileId),
  ]);
  const covered = irrigatedUnitIdsOf(rows, sprinklers, soilMapFor(purchasedSoil));
  await stampIrrigatedCrops(rows, new Set<string>([...covered, ...before]), before, now, await farmGrowDay(profileId, now));
}

export async function placeStackAcresSprinklerPiece(
  token: string,
  input: { tx: number; ty: number; kind: string },
  now = new Date(),
): Promise<StackAcresView> {
  if (!isSprinklerKind(input.kind)) throw new StackAcresRequestError("That isn't a sprinkler.", 400);
  const kind = input.kind;
  const profile = await ensureProfile(token);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);
  if (!isSprinklerSoilTile(tx, ty)) throw new StackAcresRequestError(SPRINKLER_NOT_HERE, 400);
  const { mx, my } = soilToMapTile(tx, ty);
  await requireOwnedGround(profile.id, [{ mx, my }], now);
  const [beds, fences, paths, buildings] = await Promise.all([
    listStackAcresSoilTiles(profile.id),
    listStackAcresFences(profile.id),
    listStackAcresPaths(profile.id),
    listEmpireBuildings(profile.id),
  ]);
  if (builtSquares(buildings).has(`${mx},${my}`)) {
    throw await refusal(profile.id, now, BUILDING_IN_THE_WAY);
  }
  if (paths.some((piece) => piece.tx === mx && piece.ty === my)) {
    throw await refusal(profile.id, now, PATH_IN_THE_WAY);
  }
  const memoryTaken =
    beds.some((bed) => bed.tx === tx && bed.ty === ty) || fences.some((piece) => piece.tx === mx && piece.ty === my);
  // What is being sprinkled before this one goes up, so crops are settled the way they were watered.
  const wasWatering = await irrigatedUnitIdsFor(profile.id, await listStackAcresUnits(profile.id));
  const outcome = await placeSprinklerRow(profile.id, tx, ty, kind, memoryTaken);
  if (outcome === "short") throw await refusal(profile.id, now, sprinklerNeeds(kind), 400);
  if (outcome === "full") throw await refusal(profile.id, now, SPRINKLER_FULL);
  if (outcome === "taken") throw await refusal(profile.id, now, "Something is already there.");
  await recomputeIrrigation(profile.id, now, wasWatering);
  return view(profile, now);
}

export async function removeStackAcresSprinklerPiece(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);
  // What it was watering, read before it goes, so those crops get a fresh start.
  const [rows, before, purchasedSoil] = await Promise.all([
    listStackAcresUnits(profile.id),
    listStackAcresSprinklers(profile.id),
    listStackAcresSoilTiles(profile.id),
  ]);
  const wasWatering = irrigatedUnitIdsOf(rows, before, soilMapFor(purchasedSoil));
  if (await removeSprinklerRow(profile.id, tx, ty)) await recomputeIrrigation(profile.id, now, wasWatering);
  return view(profile, now);
}

export async function placeStackAcresPathPiece(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);
  if (!isPathableMapTile(tx, ty)) throw new StackAcresRequestError(PATH_NOT_HERE, 400);
  await requireOwnedGround(profile.id, [{ mx: tx, my: ty }], now);
  const [greenhouse, beds, fences, sprinklers, buildings] = await Promise.all([
    readStackAcresGreenhouse(profile.id),
    listStackAcresSoilTiles(profile.id),
    listStackAcresFences(profile.id),
    listStackAcresSprinklers(profile.id),
    listEmpireBuildings(profile.id),
  ]);
  if (greenhouseCovers(greenhouse, tx, ty)) {
    throw await refusal(profile.id, now, GREENHOUSE_IN_THE_WAY);
  }
  const { tx: sx, ty: sy } = mapToSoilTile(tx, ty);
  if (builtSquares(buildings).has(`${tx},${ty}`)) {
    throw await refusal(profile.id, now, BUILDING_IN_THE_WAY);
  }
  const memoryTaken =
    beds.some((bed) => bed.tx === sx && bed.ty === sy) ||
    sprinklers.some((sprinkler) => sprinkler.tx === sx && sprinkler.ty === sy) ||
    fences.some((piece) => piece.tx === tx && piece.ty === ty);
  const outcome = await placePathRow(profile.id, tx, ty, memoryTaken);
  if (outcome === "short") throw await refusal(profile.id, now, PATH_NEEDS_STONE, 400);
  if (outcome === "full") throw await refusal(profile.id, now, PATH_FULL);
  if (outcome === "taken") throw await refusal(profile.id, now, "Something is already there.");
  return view(profile, now);
}

export async function removeStackAcresPathPiece(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await removePathRow(profile.id, Math.trunc(input.tx), Math.trunc(input.ty));
  return view(profile, now);
}

export async function placeStackAcresSoilTile(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const inMeadow = await breakGround(profile.id, Math.trunc(input.tx), Math.trunc(input.ty), now);
  // The first bed in the wild land records the Crop Fields milestone. Idempotent upsert, so no read first.
  if (inMeadow) await recordStackAcresCropFieldsUnlocked(profile.id, now);
  await recordStoryEvents(profile.id, [{ kind: "soil-placed", count: 1 }], now);
  return view(profile, now);
}

/** A bed refused on its own is skipped; the row is refused only when none could be dug. */
export async function placeStackAcresSoilRow(
  token: string,
  input: { tiles: readonly { tx: number; ty: number }[] },
  now = new Date(),
): Promise<StackAcresView> {
  const tiles = input.tiles.map((tile) => ({ tx: Math.trunc(tile.tx), ty: Math.trunc(tile.ty) }));
  if (!isStraightRow(tiles)) throw new StackAcresRequestError(HOE_ROW_NOT_STRAIGHT, 400);
  const profile = await ensureProfile(token);
  const [equipment, facts] = await Promise.all([readStackAcresEquipment(profile.id), readGroundFacts(profile.id)]);
  const reach = hoeRowLength(equipment);
  if (reach < 2) throw new StackAcresRequestError(HOE_NEEDED, 403);
  if (tiles.length > reach) throw new StackAcresRequestError(HOE_ROW_TOO_LONG, 403);

  let dug = 0;
  let inMeadow = false;
  let firstRefusal: StackAcresRequestError | null = null;
  for (const { tx, ty } of tiles) {
    try {
      if (await breakGround(profile.id, tx, ty, now, facts)) inMeadow = true;
      dug += 1;
    } catch (error) {
      if (error instanceof StackAcresRequestError) {
        firstRefusal ??= error;
        continue;
      }
      // Something went wrong underneath, not a refusal: keep what already landed.
      if (dug === 0) throw error;
      break;
    }
  }
  if (dug === 0) throw firstRefusal ?? new StackAcresRequestError("There is already a bed there.", 409);

  if (inMeadow) await recordStackAcresCropFieldsUnlocked(profile.id, now);
  await recordStoryEvents(profile.id, [{ kind: "soil-placed", count: dug }], now);
  return view(profile, now);
}

interface GroundFacts {
  fences: ReadonlySet<string>;
  sprinklers: ReadonlySet<string>;
  ownedAcres: ReadonlySet<string>;
  greenhouse: GreenhouseSite | null;
  cleared: ReturnType<typeof clearedObstacleIds>;
  /** Map-tile keys, like the fences' and paths'. */
  built: ReadonlySet<string>;
  paths: ReadonlySet<string>;
}

async function readGroundFacts(profileId: string): Promise<GroundFacts> {
  const [fences, sprinklers, acres, greenhouse, obstacleStates, buildings, paths] = await Promise.all([
    listStackAcresFences(profileId),
    listStackAcresSprinklers(profileId),
    listStackAcresAcres(profileId),
    readStackAcresGreenhouse(profileId),
    listStackAcresLandObstacleStates(profileId),
    listEmpireBuildings(profileId),
    listStackAcresPaths(profileId),
  ]);
  return {
    paths: new Set(paths.map((piece) => `${piece.tx},${piece.ty}`)),
    fences: new Set(fences.map((piece) => `${piece.tx},${piece.ty}`)),
    sprinklers: new Set(sprinklers.map((sprinkler) => `${sprinkler.tx},${sprinkler.ty}`)),
    ownedAcres: new Set(acres.map((entry) => entry.id)),
    greenhouse,
    cleared: clearedObstacleIds(obstacleStates),
    built: builtSquares(buildings),
  };
}

/** Why a bed can't go on this soil square, or null. The first problem wins, in the order a player would meet them. */
function groundProblem(facts: GroundFacts, tx: number, ty: number): { message: string; status: number } | null {
  const { mx, my } = soilToMapTile(tx, ty);
  if (facts.fences.has(`${mx},${my}`)) return { message: FENCE_IN_THE_WAY, status: 409 };
  if (facts.sprinklers.has(`${tx},${ty}`)) return { message: "A sprinkler is in the way.", status: 409 };
  if (facts.paths.has(`${mx},${my}`)) return { message: PATH_IN_THE_WAY, status: 409 };
  if (facts.built.has(`${mx},${my}`)) return { message: BUILDING_IN_THE_WAY, status: 409 };
  const gate = acreGate(mx, my, facts.ownedAcres);
  if (!gate.ok) return { message: acreGateMessage(gate), status: gate.reason === "treeline" ? 400 : 409 };
  if (greenhouseCovers(facts.greenhouse, mx, my)) return { message: GREENHOUSE_IN_THE_WAY, status: 409 };
  if (overgrownSoilTile(tx, ty, facts.cleared)) return { message: OVERGROWN_SQUARE, status: 409 };
  return null;
}

async function breakGround(
  profileId: string,
  tx: number,
  ty: number,
  now: Date,
  known?: GroundFacts,
): Promise<boolean> {
  if (!isHoeableSoilTile(tx, ty)) {
    throw new StackAcresRequestError("The hoe only breaks grass.", 400);
  }
  const problem = groundProblem(known ?? (await readGroundFacts(profileId)), tx, ty);
  if (problem) {
    throw await refusal(profileId, now, problem.message, problem.status);
  }

  // Unevaluated: only the memory store needs the read, the RPC does the same in SQL.
  const inMeadow = isWildSoilTile(tx, ty);
  const outcome = await placeSoilTileRow(
    profileId,
    tx,
    ty,
    SOIL_DEFAULT_TIER,
    async () =>
      (await listStackAcresUnits(profileId))
        .map((unit) => unit.soilSlot)
        .filter((slot): slot is number => slot !== null),
    { inMeadow, now },
  );
  if (outcome.kind === "created") {
    // The database recorded the milestone and the revision with the bed. Only memory mode (no revision)
    // still has the milestone left for the caller to write.
    adoptCommittedRevision(outcome.revision);
    return inMeadow && outcome.revision === null;
  }

  throw await refusal(profileId, now, "There is already a bed there.");
}

/**
 * Moves a bed and every bed touching it. Never remove-then-place: a crop is tied to its bed's `tile_order`, and a
 * reinsert would hand out a new one and strand it.
 */
export async function moveStackAcresSoilTileGroup(
  token: string,
  input: { tx: number; ty: number; toTx: number; toTy: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);
  const toTx = Math.trunc(input.toTx);
  const toTy = Math.trunc(input.toTy);

  const [purchased, sprinklers, obstacleStates, fencePieces, greenhouse, buildings] = await Promise.all([
    listStackAcresSoilTiles(profile.id),
    listStackAcresSprinklers(profile.id),
    listStackAcresLandObstacleStates(profile.id),
    listStackAcresFences(profile.id),
    readStackAcresGreenhouse(profile.id),
    listEmpireBuildings(profile.id),
  ]);
  const soil = soilMapFor(purchased);
  const sprinklerSquares = new Set(sprinklers.map((sprinkler) => `${sprinkler.tx},${sprinkler.ty}`));
  const plan = planSoilGroupRelocation(
    soil, tx, ty, toTx, toTy,
    (x, y) => isHoeableSoilTile(x, y) && !sprinklerSquares.has(`${x},${y}`),
  );

  if (plan.kind === "empty") {
    throw new StackAcresRequestError("There is no bed there to move.", 400);
  }
  if (plan.kind === "no-op") {
    throw new StackAcresRequestError("Pick a different spot to move it to.", 400);
  }
  if (plan.kind === "out-of-bounds") {
    throw new StackAcresRequestError("A bed can only be moved within the Crop Fields.", 400);
  }
  if (plan.kind === "blocked") {
    throw await refusal(profile.id, now, "There is already a bed there.");
  }
  const cleared = clearedObstacleIds(obstacleStates);
  const holding = new Set(plan.moves.map((move) => soilTileKey(move.from.tx, move.from.ty)));
  if (plan.moves.some(({ to }) => !holding.has(soilTileKey(to.tx, to.ty)) && overgrownSoilTile(to.tx, to.ty, cleared))) {
    throw await refusal(profile.id, now, OVERGROWN_SQUARE);
  }

  await requireOwnedGround(
    profile.id,
    plan.moves.filter(({ to }) => !holding.has(soilTileKey(to.tx, to.ty))).map(({ to }) => soilToMapTile(to.tx, to.ty)),
    now,
  );

  const fenced = new Set(fencePieces.map((piece) => fenceKey(piece.tx, piece.ty)));
  if (plan.moves.some(({ to }) => { const { mx, my } = soilToMapTile(to.tx, to.ty); return fenced.has(fenceKey(mx, my)); })) {
    throw await refusal(profile.id, now, FENCE_IN_THE_WAY);
  }

  if (plan.moves.some(({ to }) => { const { mx, my } = soilToMapTile(to.tx, to.ty); return greenhouseCovers(greenhouse, mx, my); })) {
    throw await refusal(profile.id, now, GREENHOUSE_IN_THE_WAY);
  }

  const built = builtSquares(buildings);
  if (plan.moves.some(({ to }) => { const { mx, my } = soilToMapTile(to.tx, to.ty); return built.has(`${mx},${my}`); })) {
    throw await refusal(profile.id, now, BUILDING_IN_THE_WAY);
  }

  // Settle crops against their old watering coverage before applying the new coverage to growth.
  const wateredSquares = sprinklerWateredSquares(sprinklers);
  const changesIrrigation = plan.moves.some(({ from, to }) =>
    wateredSquares.has(soilTileKey(from.tx, from.ty)) !== wateredSquares.has(soilTileKey(to.tx, to.ty)),
  );
  const wasWatering = changesIrrigation
    ? irrigatedUnitIdsOf(await listStackAcresUnits(profile.id), sprinklers, soil)
    : null;
  const outcome = await moveSoilTileGroupRow(profile.id, plan.moves);
  if (outcome.kind === "stale") {
    throw await refusal(profile.id, now, "That layout just changed. Try again.");
  }
  if (outcome.kind === "blocked") {
    throw await refusal(profile.id, now, "There is already a bed there.");
  }

  if (wasWatering) await recomputeIrrigation(profile.id, now, wasWatering);
  return view(profile, now);
}

export async function buyStackAcresSeed(
  token: string,
  input: { crop?: unknown; quantity?: unknown },
  now = new Date(),
): Promise<StackAcresView> {
  const cropInput = input.crop;
  if (typeof cropInput !== "string" || !isStackAcresCrop(cropInput)) {
    throw new StackAcresRequestError("Not a real crop.", 400);
  }
  const crop: StackAcresCrop = cropInput;
  if (!isActiveStock(crop)) {
    throw new StackAcresRequestError(`${SEED_SELLER_NAME} doesn't sell ${STACKACRES_CATALOGUE[crop].label} seed any more.`, 400);
  }
  const profile = await ensureProfile(token);
  const built = await builtMachineKinds(profile.id);
  if (!isSeedUnlocked(crop, built)) {
    throw new StackAcresRequestError(seedLockedMessage(crop, built), 409);
  }
  const quantity = Math.trunc(typeof input.quantity === "number" ? input.quantity : 1);
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > STACKACRES_SEED_BAGS_PER_PURCHASE) {
    throw new StackAcresRequestError(
      `Buy between 1 and ${STACKACRES_SEED_BAGS_PER_PURCHASE} seeds at a time.`,
      400,
    );
  }
  const def = STACKACRES_CATALOGUE[crop];
  const cost = def.seedCost * quantity;
  const held = (await readStackAcresSeedStock(profile.id))[crop] ?? 0;

  await payForChange(profile.id, now, {
    gold: cost,
    reason: "stackacres_seeds",
    short: `${quantity} x ${def.label} seed costs ${cost.toLocaleString()} Gold.`,
    change: async () => {
      // Null means no seeds landed, so the Gold goes back.
      if ((await adjustStackAcresSeedStock(profile.id, crop, quantity)) === null) throw new Error("Could not shelve that seed.");
    },
    landed: async () => ((await readStackAcresSeedStock(profile.id))[crop] ?? 0) > held,
  });

  return viewAfresh(token, now);
}

/**
 * No refund. A crop on the bed goes with it; occupancy is read before the removal, while its tile still exists. A
 * lost race on the abandon means it was already harvested.
 */
export async function removeStackAcresSoilTile(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);

  const [purchased, units] = await Promise.all([
    listStackAcresSoilTiles(profile.id),
    listStackAcresUnits(profile.id),
  ]);
  const soil = soilMapFor(purchased);
  const occupant = units.find(
    (unit) => unit.soilSlot !== null && soilSlotOnTile(soil, unit.soilSlot, tx, ty),
  );

  const removed = await removeSoilTileRow(profile.id, tx, ty);
  if (!removed) {
    throw new StackAcresRequestError("That bed cannot be removed.", 400);
  }

  if (occupant) {
    await abandonStackAcresUnit(occupant);
  }

  return view(profile, now);
}

/** `give_homestead_gift` checks the day gate before touching inventory, so a refused gift costs nothing. */
export async function giveStackAcresGift(
  token: string,
  npcInput: string,
  itemInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  if (!isNpcId(npcInput)) throw new StackAcresRequestError("There is nobody there to give that to.", 400);
  if (!isMachineItem(itemInput)) throw new StackAcresRequestError("That is not something you can give.", 400);
  const npc: NpcId = npcInput;
  const item: MachineItemId = itemInput;
  const profile = await ensureProfile(token);
  const today = stackacresExchangeDay(now);

  const result = await giveStackAcresGift_store(profile.id, npc, item, giftPoints(npc, item), today, rungThresholdsFor(npc));
  const grantedKeepsake = result.grantedRung === null ? null : FRIENDSHIP_LADDER[npc][result.grantedRung].keepsake;
  return {
    ...(await view(profile, now)),
    gift: { npc, points: result.points, outcome: result.outcome, grantedKeepsake },
  };
}

// --- The travelers' story ---

const STORY_WRITE_ATTEMPTS = 3;

function swingXp(finishing: boolean): number {
  return SKILL_XP.swing + (finishing ? SKILL_XP.finishingSwing : 0);
}

async function fitnessDrain(profileId: string, base: number): Promise<number> {
  return drainedEnergy(base, levelForXp((await readStackAcresSkillXp(profileId)).fitness));
}

export async function workOutAtGym(token: string, stationInput: string, now = new Date()): Promise<StackAcresActionResult> {
  if (!isGymStationId(stationInput)) throw new StackAcresRequestError("That isn't gym equipment.", 400);
  const station = stationInput;
  const def = GYM_STATIONS[station];
  const profile = await ensureProfile(token);
  const [stages, skills] = await Promise.all([readStackAcresRevival(profile.id), readStackAcresSkillXp(profile.id)]);
  const before = levelForXp(skills.fitness);
  const block = workOutBlock({ station, gymStage: stages.gym, level: before, energy: Number.POSITIVE_INFINITY });
  if (block) throw await refusal(profile.id, now, workOutBlockMessage(station, block));

  const spent = await moveStackAcresEnergy(profile.id, -def.energy, now);
  if (!spent) throw await refusal(profile.id, now, TOO_TIRED_TO_WORK_OUT);

  // Not `grantSkillXp`, which swallows a failed write: here the XP is the whole payout, so a failure gives the
  // energy back.
  let total: number;
  try {
    total = await addStackAcresSkillXp(profile.id, "fitness", def.xp);
  } catch (error) {
    await moveStackAcresEnergy(profile.id, def.energy, now).catch(() => null);
    console.error("stackacres.fitness_xp_failed", { profileId: profile.id, error });
    throw await refusal(profile.id, now, "The workout didn't count. Try again.", 503);
  }
  const after = levelForXp(total);
  return {
    ...(await view(profile, now)),
    workedOut: { station, xp: def.xp, level: after, leveledUp: after > before },
  };
}

/**
 * Adds XP for work that has already landed. Never moves Gold, and never fails
 * the action: the work is done, so a hiccup here only costs a little XP.
 */
async function grantSkillXp(profileId: string, skill: SkillId, amount: number): Promise<void> {
  if (!(amount >= 1)) return;
  try {
    await addStackAcresSkillXp(profileId, skill, amount);
  } catch (error) {
    console.error("stackacres.skill_xp_failed", { profileId, skill, amount, error });
  }
}

async function recordStoryEvents(
  profileId: string,
  events: readonly StoryEvent[],
  now: Date,
): Promise<void> {
  if (events.length === 0) return;
  // Before the story write, which returns early when no quest listened. Both are best-effort: the action has
  // already settled.
  await recordFarmBoardEvents(profileId, events, now);
  try {
    for (let attempt = 0; attempt < STORY_WRITE_ATTEMPTS; attempt += 1) {
      const current = await readStackAcresStory(profileId);
      const next = events.reduce(applyStoryEvent, current.story);
      // Same object means no open quest listened to any of these.
      if (next === current.story) return;
      if ((await writeStackAcresStory(profileId, next, current.version)) !== null) return;
    }
    console.error("stackacres.story_event_lost_race", { profileId, events });
  } catch (error) {
    console.error("stackacres.story_event_failed", { profileId, events, error });
  }
}

function friendshipPointsByNpc(friendship: Record<NpcId, StackAcresFriendshipView>): Readonly<Partial<Record<NpcId, number>>> {
  const points = {} as Record<NpcId, number>;
  FRIENDSHIP_NPCS.forEach((npc) => {
    points[npc] = friendship[npc].points;
  });
  return points;
}

export async function meetStackAcresTraveler(
  token: string,
  travelerInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  if (!isTravelerId(travelerInput)) throw new StackAcresRequestError("There is nobody there to talk to.", 400);
  const traveler: TravelerId = travelerInput;
  const name = TRAVELER_CATALOGUE[traveler].name;
  const profile = await ensureProfile(token);

  for (let attempt = 0; attempt < STORY_WRITE_ATTEMPTS; attempt += 1) {
    const [current, progress] = await Promise.all([readStackAcresStory(profile.id), readShopProgress(profile.id)]);
    const result = meetTraveler(current.story, traveler, progress);
    if (result.outcome === "locked") {
      throw await refusal(profile.id, now, `${name} is not ready to talk yet.`);
    }
    if (result.outcome === "already-met") {
      return { ...(await view(profile, now)), storyResult: { traveler, outcome: "already-met", granted: [] } };
    }
    if ((await writeStackAcresStory(profile.id, result.story, current.version)) !== null) {
      return { ...(await view(profile, now)), storyResult: { traveler, outcome: "met", granted: [] } };
    }
  }
  throw await refusal(profile.id, now, `${name} was mid-sentence. Try again.`);
}

/** Debits the deliver items and advances the quest in one transaction (`turn_in_homestead_story_quest`). */
export async function turnInStackAcresTravelerQuest(
  token: string,
  travelerInput: string,
  rewardInput: string | undefined,
  now = new Date(),
): Promise<StackAcresActionResult> {
  if (!isTravelerId(travelerInput)) throw new StackAcresRequestError("There is nobody there to talk to.", 400);
  const traveler: TravelerId = travelerInput;
  const name = TRAVELER_CATALOGUE[traveler].name;
  const chosenReward = rewardInput !== undefined && isStoryItemId(rewardInput) ? rewardInput : null;
  const profile = await ensureProfile(token);

  for (let attempt = 0; attempt < STORY_WRITE_ATTEMPTS; attempt += 1) {
    const [current, inventory, tool, cleared, soilTiles, friendshipRows] = await Promise.all([
      readStackAcresStory(profile.id),
      readStackAcresInventory(profile.id),
      readStackAcresToolTier(profile.id),
      readStackAcresSectors(profile.id),
      listStackAcresSoilTiles(profile.id),
      Promise.all(FRIENDSHIP_NPCS.map((npc) => readStackAcresFriendship(profile.id, npc))),
    ]);
    const friendshipPoints = {} as Record<NpcId, number>;
    FRIENDSHIP_NPCS.forEach((npc, index) => {
      friendshipPoints[npc] = friendshipRows[index].points;
    });
    const result = applyTurnIn(
      current.story,
      traveler,
      inventory,
      {
        tool,
        sectorsCleared: cleared.length,
        soilBeds: soilTiles.length,
      },
      chosenReward,
      friendshipPoints,
    );
    if (result.outcome === "not-met") {
      throw await refusal(profile.id, now, `Say hello to ${name} first.`);
    }
    if (result.outcome === "already-done") {
      throw await refusal(profile.id, now, `${name} has already gone home.`);
    }
    if (result.outcome === "quest-locked") {
      const quest = activeQuest(current.story.travelers[traveler], traveler);
      if (quest === null) throw new Error(`${traveler}: quest-locked with no active quest`);
      throw await refusal(profile.id, now, `${quest.title} isn't open to hand in yet.`);
    }
    if (result.outcome === "not-ready") {
      const quest = activeQuest(current.story.travelers[traveler], traveler);
      if (quest === null) throw new Error(`${traveler}: not-ready with no active quest`);
      throw await refusal(profile.id, now, `${quest.title} is not finished yet.`);
    }
    if (result.outcome === "reward-required") {
      throw await refusal(profile.id, now, "Choose one to take.");
    }
    const quest = result.quest;
    if (quest === null) throw new Error(`${traveler}: turn-in ${result.outcome} without a quest`);

    const debits = questFlatObjectives(quest).flatMap((objective) =>
      objective.kind === "deliver" ? [{ item: objective.item, quantity: objective.target }] : [],
    );
    const written = await turnInStackAcresStory(profile.id, result.story, current.version, debits);
    if (written === "insufficient") {
      throw await refusal(profile.id, now, `You do not have everything ${name} asked for.`);
    }
    if (written === "ok") {
      // After the version-guarded write, so it lands once per turn-in. Seed is not
      // money: a failed grant is logged rather than unwinding a quest already handed in.
      let seeds: { crop: StackAcresCrop; quantity: number } | undefined;
      if (quest.seeds) {
        const given = await adjustStackAcresSeedStock(profile.id, quest.seeds.crop, quest.seeds.quantity).catch((error: unknown) => {
          console.error("stackacres.quest_seeds_failed", { profileId: profile.id, quest: quest.id, error });
          return null;
        });
        if (given !== null) seeds = { ...quest.seeds };
      }
      return {
        ...(await view(profile, now)),
        storyResult: { traveler, outcome: result.outcome, granted: result.granted, ...(seeds ? { seeds } : {}) },
      };
    }
  }
  throw await refusal(profile.id, now, `${name} was mid-sentence. Try again.`);
}

export function toStackAcresErrorResponse(error: unknown): NextResponse {
  return toArcadeErrorResponse(error, "That could not be worked.");
}

export async function settleStackAcresRent(token: string, now = new Date()): Promise<StackAcresView & { rentPaid: number }> {
  const profile = await ensureProfile(token);
  const rentPaid = await settleCityRent(profile.id, now);
  return { ...(await viewAfresh(token, now)), rentPaid };
}

export async function buyStackAcresHome(token: string, home: string, now = new Date()): Promise<StackAcresView> {
  if (!isCityHome(home)) throw new StackAcresRequestError("Unknown city home.", 400);
  const profile = await ensureProfile(token);
  const result = await purchaseCityHome(profile.id, home, now);
  if (result !== "bought") throw new StackAcresRequestError(HOME_BLOCKS[result], 409);
  return viewAfresh(token, now);
}

/** Materials leave first, then Gold, then the stage moves, guarded on the stage it was at. */
export async function repairStackAcresInstitution(token: string, institutionInput: string, now = new Date()): Promise<StackAcresView> {
  if (!isInstitutionId(institutionInput)) throw new StackAcresRequestError("There is nothing like that to repair.", 400);
  const institution = institutionInput;
  const label = INSTITUTION_LABELS[institution];
  const profile = await ensureProfile(token);
  const [stages, filled, inventory] = await Promise.all([
    readStackAcresRevival(profile.id),
    listStackAcresFilledSupply(profile.id),
    readStackAcresInventory(profile.id),
  ]);
  const next = nextStage(stages, institution);
  const block = repairBlock({
    institution,
    stages,
    community: communitySupplyFrom(filled),
    held: (item) => inventoryQuantity(inventory, item),
    // Gold is the debit's own answer below, so it can't race a spend elsewhere.
    gold: null,
  });
  if (block) throw await refusal(profile.id, now, repairBlockMessage(block, institution));
  if (!next) throw await refusal(profile.id, now, `The ${label} is fully restored.`);

  const { gold, materials } = next.stage.cost;
  const { refund: refundMaterials } = await spendStackAcresMaterials(
    profile.id,
    materials,
    now,
    (material) => `This repair needs ${machineItemLabel(material.item, material.quantity)}.`,
  );
  await payForChange(profile.id, now, {
    gold,
    reason: "stackacres_repair",
    short: `This repair costs ${gold.toLocaleString()} Gold.`,
    change: async () => {
      if ((await advanceStackAcresRevival(profile.id, institution, next.number - 1)) === null) {
        throw new StackAcresRequestError(`The ${label} was already repaired.`, 409);
      }
    },
    landed: () => confirmRevivalStage(profile.id, institution, next.number),
    giveBack: refundMaterials,
  });
  return viewAfresh(token, now);
}

/** Whether `institution` has reached `stage`, read up to twice, or null when neither read answered. */
async function confirmRevivalStage(profileId: string, institution: InstitutionId, stage: number): Promise<boolean | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return (await readStackAcresRevival(profileId))[institution] >= stage;
    } catch {
      // Read again once.
    }
  }
  return null;
}
