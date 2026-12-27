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
  capFor,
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
  BARN_CAPACITY_BONUS,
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
import { farFieldObstacleKeys, farFieldObstacleOnMapTile } from "@/lib/stackacres/far-field-obstacles";
import { isHoeableSoilTile, isWildSoilTile, mapToSoilTile, soilToMapTile } from "@/lib/stackacres/hoeable";
import {
  COOP_BELT_FENCE_HINT,
  FENCE_FULL,
  FENCE_NEEDS_WOOD,
  FENCE_NOT_HERE,
  fenceKey,
  isFenceableMapTile,
  type FencePiece,
} from "@/lib/stackacres/fences";
import { HERD_AWAY_MESSAGES, herdAway, type HerdAway } from "@/lib/stackacres/herd-risk";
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
  type AcreAddition,
} from "./stackacres-acre-store";
import {
  listStackAcresFences,
  placeStackAcresFence as placeFenceRow,
  removeStackAcresFence as removeFenceRow,
  stackAcresFenceFromBatchRow,
} from "./stackacres-fence-store";
import {
  COOP_FENCE_HINT,
  EMPIRE_BUILDINGS,
  PLACEMENT_MESSAGES,
  placementProblemForArea,
  isEmpireBuildingKind,
  hasFencedCoop,
  isPlaced,
  layoutFingerprint,
  type EmpireBuilding,
  type EmpireBuildingKind,
  type BuildingArea,
  type EmpireSnapshot,
} from "@/lib/stackacres/empire-buildings";
import { BUILDING_IN_THE_WAY, builtSquares, takenGround } from "@/lib/stackacres/building-ground";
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
import { BAKED_DISHES, type Venue, MENU_RULES, dishInputs, deliveryPrice, fridgeTotal, isDish, isIngredient, type ShiftId } from "@/lib/stackacres/restaurant-menu";
import { COOK_MIN_MS, MAX_PRESSES, cookScore } from "@/lib/stackacres/restaurant-cooking";
import { EMPLOYEE_PATIENCE, MAX_PAID_ORDERS, orderWage, SERVICE, YOU, advanceTicket, carriedPlate, cookSeed, isStaffRole, plateToPickUp, stationFree } from "@/lib/stackacres/restaurant-shift";
import {
  LOUNGE_FULL_OF_ENERGY,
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
import { STORE_SHOPPERS, storePerson, type StorePerson } from "@/lib/stackacres-td/store-cast";
import { SOIL_DEFAULT_TIER } from "@/lib/stackacres/soil-tiers";
import { enrichedGrowthMultiplier, enrichesSoil, isSoilTileEnriched } from "@/lib/stackacres/soil-enrich";
import {
  listStackAcresSoilTiles,
  stackAcresSoilTileFromBatchRow,
  type SoilTileDbRow,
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
  type StoredStory,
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
  recordStackAcresHarvest,
  recordStackAcresSectorCleared,
  retireStackAcresUnit,
  waterStackAcresUnit,
  createStackAcresContract,
  createStackAcresMachine,
  createStackAcresWheatPlot,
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
  type ContractDbRow,
  type UnitDbRow,
  type WheatPlotDbRow,
  type MachineDbRow,
  type VatManifestDbRow,
  type WoodNodeDbRow,
  type LandObstacleDbRow,
  type ForageNodeDbRow,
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
  creditGoldByProfile,
  creditGoldByProfileLedgered,
  debitGoldByProfile,
  ensureProfile,
  spendConfirmedGoldByProfile,
  spendGoldByProfile,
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
import { FISHING_BAIT_ITEM, castTier, pickCaughtFish, type FishSpecies } from "@/lib/stackacres/fishing";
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
import { feedingToast, requiresBedding, servingBonus, servingOrder, type ServingSource } from "@/lib/stackacres/feeding";
import { planSiloFeeding, siloFeedsLeft, siloFeedsUsed } from "@/lib/stackacres/feed-silo";
import { isSeedUnlocked, seedLockedMessage } from "@/lib/stackacres/seed-unlocks";
import { SEED_SELLER_NAME, SEED_SELLER_WHERE } from "@/lib/stackacres/seed-seller";
import { TOWN_BUYERS, buyerTakes, isTownBuyer, townBuyerFor } from "@/lib/stackacres/town-buyers";
import { STARTER_CARROT_COUNT, STARTER_SEED_COUNT, STARTER_SEED_CROP, STARTER_SEEDS_LEDGER_KEY } from "@/lib/stackacres/starter-seeds";
import {
  bestWeapon,
  harvestYield,
  huntingXp,
  isBigGame,
  rollTrail,
} from "@/lib/stackacres/hunting";
import { MISS_WORDS, arrowsProblem, resolveArrows, type Arrow, type ShotParams } from "@/lib/stackacres/hunt-shot";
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
import { OVERGROWN_SQUARE, overgrownSoilTile } from "@/lib/stackacres/crop-field-obstacles";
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
  isStoneNodeId,
  stoneNodeSnapshot,
  type StoneNodeId,
  type StoneNodeSnapshot,
} from "@/lib/stackacres/stone-nodes";
import { mineStoneNodeForProfile, readAllStoneNodes } from "./stone-node-store";
import { sowStackAcresCrop } from "./stackacres-sow-store";
import { inventoryQuantity, type StackAcresInventory } from "@/lib/stackacres/inventory";
import {
  WHEAT_DURATION_MS,
  WHEAT_PLOT_CAP,
  WHEAT_SEED_COST,
  WHEAT_YIELD_QUANTITY,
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
 * Everything between a StackAcres request and the player's purse.
 *
 * ONE CURRENCY NOW. This used to run on two: Bushels inside the farm, Gold
 * outside it, joined by a daily exchange window. A harvest is valued and paid
 * in Gold in one step, so Bushels had nothing left to denominate and are gone,
 * along with the barn and the store shelf that stood between a crop and its
 * money.
 *
 * A HARVEST NO LONGER PAYS GOLD, TO ANYONE, FOR ANY ITEM (2026-09-10). It used
 * to pay every collected unit's value directly. That is gone: `harvestStackAcres`
 * now always credits the shared processing inventory (./inventory.ts) -- the
 * same door wheat, flour, milk and wool already used -- and the only ways an
 * item there becomes Gold are `sellStackAcresItem` (any item, any time, at its
 * own sell price) and a fulfilled Town Contract (`fulfillStackAcresTownContract`,
 * a premium price for Flour/Cheese/Cloth specifically).
 *
 * StackAcres HAS NO CAP ON EARNING (2026-09-12, Kayo's call, reversing the flat
 * daily ceiling this comment used to defend). The more you play, the more it
 * pays; there is no daily bucket to fill and nothing here throttles how much
 * Gold a payer credits. See lib/stackacres/exchange.ts's header for the day
 * this changed and why the forage drone's price went up instead of keeping a
 * cap.
 *
 * THE GOLD PATHS:
 *
 *   * NINE SPEND. `expandStackAcresCapacity` buys a slot, `buyStackAcresStock`
 *     buys stock outright, `stockStackAcres` buys a cycle's seed,
 *     `buyStackAcresFeed` buys a shipment, `clearStackAcresUnit` pays a muck
 *     fee, `upgradeStackAcresTool` buys a rung of the equipment ladder,
 *     `buyStackAcresCutter` buys the Mower,
 *     `sowStackAcresWheat` buys wheat seed, `placeStackAcresMachine` buys a
 *     machine outright. All sinks. Land Maintenance is a tenth,
 *     but it never moves Gold on its own -- see its own section below.
 *   * THREE PAY, uncapped: `sellStackAcresItem`, the baseline door from
 *     inventory to Gold; `fulfillStackAcresTownContract`, which trades
 *     processed goods for a premium in Gold and Town Influence; and
 *     `collectStackAcresVat`, the Fermenting Vat's own aged-Cheese payout
 *     (lib/stackacres/aging.ts). Nothing else here may credit Gold.
 *
 * THE CRITICAL HARVEST used to ride inside the harvest's own Gold payout. It
 * does not pay Gold any more, for the same reason harvest itself does not: a
 * crit (`critBonusQuantity`, lib/stackacres/equipment.ts) adds bonus UNITS to
 * a settled line, credited into the same inventory line as the rest of that
 * line's produce -- extra Eggs, not extra Gold.
 *
 * Every refund goes through `refundGold` rather than calling
 * `creditGoldByProfile` directly. A payout never credits from this file: it
 * writes a receipt in the same step that empties its source
 * (./stackacres-payout-store.ts, ./stackacres-sale-store.ts) and the receipt
 * is what gets paid, so it survives a failed payment.
 *
 * LAND MAINTENANCE IS NETTED OFF A PAYOUT NOW (2026-09-12, Kayo's call),
 * not a standalone wallet debit -- it used to be assessed as a side effect of
 * every mutating action regardless of whether that action earned anything,
 * which meant a farm sitting on savings paid rent just for being watered.
 * The sale, the sale barn, the vat, the cellar and contracts take at most
 * today's still-due fee off the top, in the same step that writes the
 * receipt. A farm that never sells anything simply never pays Land
 * Maintenance; that is the intended trade of taxing income instead of
 * savings, not an oversight. Curve and reasoning for the fee itself are
 * unchanged in lib/stackacres/upkeep.ts.
 *
 * BOUNTIFUL HARVEST (mono-crop/crop-rotation sweep bonuses) IS RETIRED
 * OUTRIGHT, not relocated -- a sweep-composition bonus has no clean meaning
 * against "sum what was gathered into inventory," and re-deriving one for the
 * new model was explicitly out of scope for this pass. `lib/stackacres/bounty.ts`
 * is deleted.
 *
 * A StackAcres unit is a *guaranteed* win -- nothing here can lose your seed,
 * animals go hungry but never die -- with ONE narrow exception: a `spoils`
 * unit (the Hen Coop, see lib/stackacres/catalogue.ts) that is still hungry
 * at its own readyAt voids that one cycle's payout, by design, as the game's
 * one deliberate case of neglect costing more than time (`feedStackAcres`'s
 * own doc comment states the general rule this departs from). The animal
 * itself is never lost and every cycle after it is fed keeps paying in full,
 * so the ordering discipline every staked service restates still applies:
 *
 *   1. **The money leaves the purse before the thing it pays for exists.**
 *      Buying capacity, stock, seed or feed debits Gold before the write
 *      lands. Either write failing refunds. Selling reverses the direction
 *      but keeps the same shape: the GOODS leave inventory before the Gold
 *      they are worth is reserved.
 *   2. **Payment lands only after the version-guarded settlement write is
 *      confirmed.** collectStackAcresUnit returns null on a lost race, a stale
 *      version, or a not-actually-ready row, and null must never pay: the
 *      writer that wins the race is the one that is paid.
 *   3. **Settlement credits the yield snapshotted at stocking, never a
 *      re-read of the catalogue.** A retune between stocking and harvest
 *      gives the player what they agreed to. The per-item VALUE is read live,
 *      because that is the price of produce at the moment it is sold and no
 *      agreement was made about it.
 *
 * There is no rule 4 (escrow released exactly once): no second party.
 *
 * THE MUCK ROLL is the one thing here that is not a pure function of
 * timestamps, and it lives in exactly one place: rollMuck, called once per
 * unit inside the harvest, after the guarded write has confirmed which rows
 * settled. Rolling it anywhere a read can reach would let a player reroll it
 * by pulling to refresh. Bought stock is not rolled at all.
 *
 * THERE IS NO PLOT ANY MORE (see 2026-09-03's CLAUDE.md entry -- "districts
 * hold stock, not plots"). Every action here takes a `unitId` instead of a
 * `plotIndex`, buying a plot is gone, and buying capacity replaces it as the
 * Gold sink that bounds how much of one kind a player can run at once.
 */

/** Refuses a StackAcres request in a way the player can act on. */
export class StackAcresRequestError extends ArcadeRequestError<StackAcresRoundSnapshot> {
  readonly name = "StackAcresRequestError";
}

export interface StackAcresView {
  units: StackAcresUnitSnapshot[];
  /** Names, ages and bloodlines (lib/stackacres/bloodlines.ts). Null while there is no book to read. */
  herd: HerdBook | null;
  profile: PlayerProfile;
  feed: number;
  /** Water left in the watering can (lib/stackacres/water-can.ts). */
  water: number;
  /** Energy as of this read, already settled for regen (lib/stackacres/
   *  energy.ts). The client runs `energyAt` on it to tick the HUD. */
  energy: StackAcresEnergyAnchor;
  /** Whether the current growing day has rain. */
  rainy: boolean;
  /** The rainy growing days among yesterday, today and tomorrow (lib/stackacres/weather.ts). */
  rainyDays: number[];
  /** Purchased extra capacity slots, by stock kind. */
  capacity: Partial<Record<StackAcresStock, number>>;
  /**
   * Land the player may work. DERIVED, not just the stored clear list -- see
   * `unlockedSectors` in lib/stackacres/sectors.ts, which also counts any
   * district they already keep stock in. The client draws everything else as
   * wild ground.
   */
  sectors: SectorId[];
  /** Today's Land Maintenance: what it is charged on, what is owed, and what
   *  the next harvest will be docked. */
  upkeep: StackAcresUpkeepState;
  /** The equipment rung this player holds. Never null -- a player who has
   *  bought nothing holds the free starting Trowel. */
  tool: StackAcresToolTier;
  /** The axe held (lib/stackacres/axe.ts). Sets how many swings a tree takes. */
  axe: AxeLevel;
  /** Grass cutters owned, Scythe first. Which one is in hand is the client's
   *  choice; see lib/stackacres/cutters.ts. */
  cutters: StackAcresCutter[];
  /** Wheat growing toward a Mill. See lib/stackacres/wheat-plot.ts's header
   *  for why this is not part of `units`. */
  wheatPlots: StackAcresWheatPlotSnapshot[];
  /** Processing buildings placed on the farm. */
  machines: (StackAcresMachineSnapshot & { canStart: boolean })[];
  /** What a wheat plot's harvest and a Mill's output sit as. */
  inventory: StackAcresInventory;
  /** The town's one open request, or null when there is not one. */
  contract: StackAcresContractRow | null;
  /** Units delivered to the shelter and the grocery, added up from every filled supply order
   *  (lib/stackacres/institutions.ts). */
  community: CommunitySupply;
  /** How far each institution has been repaired (lib/stackacres/revival.ts). */
  revival: RevivalStages;
  cityHomes: CityHome[];
  rentDueMs: number | null;
  /** Town Influence earned to date, total. */
  influence: number;
  /** Hidden secrets: how many of each secret item this player currently
   *  holds, and whether a Lucky Poker Dice crit boost is armed for their
   *  very next harvest. A missing key in `held` means 0, same convention
   *  `capacity` already uses for a stock kind nobody has bought a slot for. */
  secrets: { held: Partial<Record<SecretItemId, number>>; boostArmed: boolean };
  /** Whether this player has ever donated each secret item to Ray -- see
   *  lib/stackacres/secrets.ts's own header for why a secret item is its own
   *  small registry rather than a member of `StackAcresItem`. */
  secretDonations: Record<SecretItemId, boolean>;
  /** Where this player's Greenhouse stands (lib/stackacres/greenhouse.ts), or null while they have none.
   *  Permanent once built; gates the `inGreenhouse` option on `stock`. */
  greenhouse: GreenhouseSite | null;
  /** Whether this farm has seen the opening. It ends with Ray's seed pouch, which is claimed once per
   *  farm (lib/stackacres/opening.ts), so a farm with no claim is owed it. Only the read route
   *  (`readStackAcres`) sets it: the client asks once on load, so an action's answer skips the read. */
  openingSeen?: boolean;
  /** Whether this player has unlocked the Crop Fields
   *  (lib/stackacres/crop-fields.ts). Permanent once true; gates sowing any
   *  crop and placing any soil bed. Used to be a `SectorId` ("meadow") in
   *  `sectors` above -- see that module's own header on the 2026-09-08
   *  district merge that made this a standalone flag instead. */
  cropFieldsUnlocked: boolean;
  /** The sprinklers this farm has put up (lib/stackacres/sprinklers.ts). A crop one
   *  waters is already reflected in `units` (its `isWatered`/`state`), not re-derived here. */
  sprinklers: Sprinkler[];
  /** The cobblestone path pieces this farm has laid (lib/stackacres/cobblestone.ts), on map squares of the shared plane. */
  paths: PathPiece[];
  /** This profile's soil beds on the Crop Fields' own lattice
   *  (lib/stackacres/soil.ts) -- every one of it, since the free starter
   *  grant was removed (see that file's own "starter kit" section). */
  soilTiles: SoilTile[];
  /** Seeds of each crop bought from Ray but not planted yet
   *  (`homestead_seed_stock`). A missing crop and 0 mean the same thing.
   *  Livestock is never a key here -- see SeedStock's own doc comment. */
  seedStock: SeedStock;
  /** NPC friendship: this player's gift points and claimed keepsake ladder
   *  with every NPC that has one (FRIENDSHIP_NPCS). See
   *  lib/stackacres/friendship.ts's own header. */
  friendship: Record<NpcId, StackAcresFriendshipView>;
  /** The Fermenting Vat: null until the player has placed one (see
   *  `machines`, kind `"vat"`), otherwise its current seal (if any) and what
   *  each tier of it is worth. See lib/stackacres/aging.ts. */
  vat: VatContainer | null;
  /** The Preserves Cellar (Chapter 5): null until placed, otherwise the jars
   *  aging inside it, on its own slower ladder. Same shape as `vat`. */
  cellar: VatContainer | null;
  /** The Daily Farm Board (lib/stackacres/farm-board.ts): two objectives for
   *  today and one for this week, drawn from work this farm can already do,
   *  with progress as this server has counted it. Empty when a board could
   *  not be read -- a side panel must not stop a farm loading. */
  farmBoard: FarmBoardView;
  /** The supply bus (lib/stackacres/supply-bus.ts): the order the town is waiting on, what is loaded and how the last bus left. Null when it could not be read. */
  supplyBus: StackAcresSupplyBusView | null;
  /** The travelers' story (lib/stackacres/story/): every traveler's unlock,
   *  quest and readiness as this server derives it, and the story items
   *  held. The bubble renders straight off this; a tap never asks the
   *  server what to say. */
  story: StackAcresStoryView;
  /** Every choppable tree's current chop state (lib/stackacres/wood.ts,
   *  lib/stackacres/tree-nodes.ts): whether it can be chopped right now, how
   *  many swings are left in this cycle, and (while regrowing) how far along
   *  its respawn clock is. One entry per `WOOD_NODE_IDS`, always present --
   *  the same "every key present" posture `secretDonations` above takes. */
  woodNodes: WoodNodeSnapshot[];
  /** Every Stone boulder's current mine state (lib/stackacres/stone-nodes.ts):
   *  whether it can be mined right now, how many swings are left before it
   *  breaks, and (while regrowing) how far along its respawn clock is. Same
   *  "every key present" posture as `woodNodes` above -- one entry per
   *  `STONE_NODE_IDS`, global rather than per-profile (see
   *  lib/server/stone-node-store.ts's own header). */
  stoneNodes: StoneNodeSnapshot[];
  /** Every forageable bush's current state (lib/stackacres/forage.ts):
   *  whether it can be picked right now, WHICH SEED it is carrying, and
   *  (while regrowing) how far along its clock is. Same "every key present"
   *  posture as `woodNodes` above -- one entry per `FORAGE_NODE_IDS`. The
   *  crop is in the snapshot rather than only in the pick's answer so the
   *  client can name the seed before it is picked. */
  forageNodes: ForageNodeSnapshot[];
  /** What is still standing on the land being cleared
   *  (lib/stackacres/land-clearing.ts). One entry per obstacle on every
   *  sector that is taken by clearing it, down or not, so the map can draw
   *  the field and the sheet can count the job. */
  landObstacles: LandObstacleSnapshot[];
  /** Every fence piece this farm has put up (lib/stackacres/fences.ts), by Homestead map square. */
  fences: FencePiece[];
  /** The wild land's acres this farm owns, and what the next one costs (lib/stackacres/acres.ts). */
  acres: StackAcresAcresView;
  /** The guard dogs standing on this farm (lib/stackacres/guard-dog.ts), by Homestead map square. */
  guardDogs: GuardDog[];
  ownsCat: boolean;
  /** The chapter foods this farm has made at least once. */
  made: ChapterGoal[];
  /** The better hoes this farm owns (lib/stackacres/hoes.ts). */
  equipment: StackAcresEquipment[];
  /** The hired hand (lib/stackacres/hired-hand.ts), or null when nobody works here. */
  hand: HiredHandView | null;
  /** XP in each skill (lib/stackacres/skills.ts). Levels come from it; the server alone adds to it. */
  skills: SkillXp;
  /** The Hunting Tag counter and how long the woods stay quiet (lib/stackacres/hunting-tags.ts). */
  hunt: HuntView;
  /** The farm clock (lib/stackacres/clock.ts): this farm's offset, and the
   *  server's `now` for this read, so the client can correct for its own
   *  clock being off. `fresh` is a farm that has not had its first morning
   *  yet: the client asks for it once (`begin-day`). */
  clock: { offsetMs: number; serverNowMs: number; fresh: boolean };
  /** How fresh this snapshot is, per lib/server/stackacres-revision-store.ts:
   *  strictly higher than any response for an action that finished earlier,
   *  regardless of which one this browser's fetch happens to see first. The
   *  client drops a response whose revision is not higher than the one
   *  already applied, so two actions in flight at once can never have the
   *  earlier-finishing one's stale response clobber the later one's. */
  revision: number;
  /**
   * The second map's own resource HUD (docs/stackacres-second-map-direction.md
   * section 6a): Gold is the existing shared balance above, Wood, Wheat and
   * Metal are what the shared inventory holds, and Workers is the city
   * grocery's staff.
   */
  empire: EmpireSnapshot;
  /** The city grocery, owned or not; null where owning it isn't open yet (lib/stackacres/grocery.ts). */
  grocery: GroceryView | null;
  /** The Lantern Lounge, owned or not (lib/stackacres/lounge.ts). */
  lounge: LoungeView;
  /** The restaurant on the City plaza (lib/stackacres/restaurant.ts). */
  restaurant: RestaurantView;
  bakery: RestaurantView;
}

/**
 * The working crops a sprinkler could water, each on the bed it stands on.
 * A crop with no bed (it scatters) is nobody's to sprinkle. Livestock has no
 * thirst, so it is skipped.
 */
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

/**
 * The whole hydration picture for one farm: which working crops a sprinkler
 * waters right now. ONE PLACE, called by every site that needs it (`snapshots`,
 * the view builder and the sprinkler place and pick-up), so a crop's
 * `isWatered` cannot disagree with itself depending on which action last
 * answered.
 */
function irrigatedUnitIdsOf(
  rows: readonly StoredStackAcresUnit[],
  sprinklers: readonly Sprinkler[],
  soil: SoilMap,
): ReadonlySet<string> {
  return sprinkledUnitIds(sprinklers, sprinklableCrops(rows, soil));
}

/** Which of `rows` a sprinkler waters right now. Every readiness and
 *  dryness check on the server has to be given this, or a sprinkled crop reads
 *  as dry: its `lastWateredAt` only moves when the layout changes. */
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
 * Marks watered, on growing day `day`, every working crop in `stampIds` whose soil reads dry, so
 * pulling the water later starts the drought from here rather than retroactively. Each crop is
 * first settled to today the way it was watered until now: `before` is the coverage as it stood
 * before the change that called this, so a crop a sprinkler has been watering since last week keeps
 * its days, and one a sprinkler only just reached does not get credit for days it was dry. A lost
 * version race is harmless: the next stamp settles it.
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

/** A crop just sown onto a bed a water source already reaches, or sown in the
 *  rain, is watered from the start, so a null `lastWateredAt` only ever means
 *  seed nobody has watered. */
async function waterIrrigatedCrops(profileId: string, now: Date): Promise<void> {
  const rows = await listStackAcresUnits(profileId);
  const covered = await irrigatedUnitIdsFor(profileId, rows);
  const day = await farmGrowDay(profileId, now);
  await stampIrrigatedCrops(rows, covered, covered, now, day);
  await waterRainyCrops(profileId, now, day);
}

/**
 * Rain is free irrigation: on a rainy growing day it waters every thirsty outdoor crop, and on a dry one it
 * does nothing. Safe to ask for as often as you like, since a crop already wet today is skipped. Crops under
 * a sprinkler are skipped too: they are never dry, and settling one as if it had no sprinkler would take
 * back the days it has grown since its row was last written.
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

/** The full slot space for one farm: every bed it has dug. Both server callers that show the
 *  player their soil go through here so they cannot disagree about what a farm can plant on. */
function mergedSoilTiles(purchased: readonly SoilTile[]): SoilTile[] {
  return [...purchased];
}

function soilMapFor(purchased: readonly SoilTile[]): SoilMap {
  return createSoilMap(mergedSoilTiles(purchased));
}

function parseUnitId(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new StackAcresRequestError("Not a real unit.", 400);
  }
  return value;
}

/** What a refusal's `round` carries: the units, plus the revision this farm
 *  is at right now (a plain read -- a refusal changed nothing, so nothing is
 *  bumped here). See stackacres-revision-store.ts's own header for why the
 *  client needs this on a refusal too, not only on a success. */
interface StackAcresRoundSnapshot {
  units: StackAcresUnitSnapshot[];
  revision: number;
}

/**
 * This farm's hunger-window multiplier: wider with a Barn placed, 1 without
 * (lib/stackacres/barn.ts).
 *
 * Takes machine kinds rather than reading them, so every caller that has
 * already listed the machines pays nothing for this -- which is `view`, the
 * one hot path. Only the error/refusal paths below reach for
 * `barnComfortFor`, which does its own read.
 */
function farmComfort(machineKinds: readonly MachineKind[]): number {
  return barnComfort(machineKinds.includes("barn"));
}

/** `farmComfort` for a caller that has not already read the machines. */
async function barnComfortFor(profileId: string): Promise<number> {
  const machines = await listStackAcresMachines(profileId);
  return farmComfort(machines.map((machine) => machine.kind));
}

/**
 * Which placed sheep and cows are away tonight (lib/stackacres/herd-risk.ts).
 * Derived from the fences and the server clock alone, so a read stays
 * write-free and a refetch cannot change the answer. Callers that already hold
 * the fences pass them; otherwise they are read, and only when something is
 * placed to be at risk.
 */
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

/** Whether each secret item has ever been donated (see `readStackAcresMuseum`
 *  in stackacres-store.ts's own header for why that table's read/write pair
 *  outlived the produce-discovery feature it was originally built for).
 *  Total over `SecretItemId`, so a legacy or partial row never leaves an
 *  item undefined. */
function secretItemDonations(donated: readonly string[]): Record<SecretItemId, boolean> {
  return Object.fromEntries(
    SECRET_ITEM_IDS.map((itemId) => [itemId, donated.includes(itemId)]),
  ) as Record<SecretItemId, boolean>;
}

/** Strips the profile id off a stored contract row -- the client-safe shape
 *  every other view already follows (StoredStackAcresUnit -> StackAcresUnitSnapshot
 *  does the same thing). */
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
 * The revision for the action running right now, bumped at most once.
 *
 * The bump has to land after the action's write and before `view()` reads
 * the farm back. Bumping after the read (as this used to) let a response
 * whose read missed a sibling's write carry a higher number than the
 * sibling's own response, so the client painted the older farm over the
 * newer one: a hoed bed flicked back to grass, a harvested crop came back.
 * Stamped this way, a response numbered N was read after every write
 * numbered N or lower.
 */
interface RevisionScope {
  profileId: string;
  /** null once a bump has failed. */
  revision: Promise<number | null> | null;
}
const revisionScope = new AsyncLocalStorage<RevisionScope>();

/** Never throws: the action's write has already landed by now, and a throw
 *  would release its intent key and let a retry run it a second time. */
function bumpRevisionOnce(scope: RevisionScope): Promise<number | null> {
  scope.revision ??= bumpStackAcresRevision(scope.profileId).catch((error: unknown) => {
    console.error("stackacres.revision_bump_failed", { profileId: scope.profileId, error });
    return null;
  });
  return scope.revision;
}

/** An atomic commit already bumped the revision inside its own transaction. Hand that number to the
 *  scope so `view()` and `runStackAcresAction` use it instead of bumping a second time. */
function adoptCommittedRevision(revision: number | null): void {
  const scope = revisionScope.getStore();
  if (scope && revision !== null) scope.revision = Promise.resolve(revision);
}

/**
 * `revision` is deliberately NOT one more entry in this function's own
 * per-profile fan-out below (see lib/server/stackacres-read-budget.test.ts's
 * own header on why that count is a tripwire, not a style rule). Inside an
 * action (`runStackAcresAction`) it is bumped here, before the reads, see
 * `revisionScope`. Outside one it stays the placeholder, and the callers
 * that need the true number (`readStackAcres`, the replay/in-flight
 * branches) read it themselves before calling this.
 */
/**
 * The ~37-way per-profile fan-out below, batched into one Postgres round
 * trip when Supabase is configured (`stackacres_read_batch`, migration
 * 20260914011736, widened by 20260928232207) instead of ~37 separate
 * PostgREST round trips -- see that migration's own header for exactly which
 * reads this covers. Stone's global read stays outside it, since it isn't
 * per-profile at all. Memory
 * mode has no batch to speak of (there is no network round trip to save
 * there in the first place) and keeps running every one of the original
 * individual reads, unchanged -- this function's whole job is choosing
 * between the two and handing the SAME local variables to the rest of
 * `view()` either way, so everything below this point reads identically
 * regardless of which branch ran.
 */
async function view(profile: PlayerProfile, now: Date, placeholderRevision = 0): Promise<StackAcresView> {
  const scope = revisionScope.getStore();
  const revision =
    (scope && scope.profileId === profile.id ? await bumpRevisionOnce(scope) : null) ?? placeholderRevision;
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
  const [batch, stoneNodeRows, fallback, equipment, storedHand, sprinklers, skills, paths, storedHunt, storedLounge, storedRestaurant, storedBakery, filledSupply, revival, housing, storedHerd] = await Promise.all([
    supabase ? readStackAcresBatch(profile.id, day) : Promise.resolve(null),
    readAllStoneNodes(now),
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
          // One nested Promise.all rather than spreading SECRET_ITEM_IDS.map(...)
          // into this array literal: a spread of a variable-length array would
          // widen every sibling element's inferred type too, since Promise.all's
          // tuple overload needs a fixed-length literal to keep each position's own
          // type. Nesting keeps this array a fixed-length literal.
          Promise.all(SECRET_ITEM_IDS.map((itemId) => readStackAcresSecretLedgerQty(profile.id, itemId))),
          readStackAcresGreenhouse(profile.id),
          readStackAcresCropFieldsUnlocked(profile.id),
          listStackAcresSoilTiles(profile.id),
          readStackAcresSeedStock(profile.id),
          // Nested Promise.all for the same reason SECRET_ITEM_IDS's own read
          // above is: FRIENDSHIP_NPCS is variable-length, and spreading it into
          // this array literal would widen every sibling element's inferred type.
          Promise.all(FRIENDSHIP_NPCS.map((npc) => readStackAcresFriendship(profile.id, npc))),
          listStackAcresAgingManifests(profile.id),
          readStackAcresCutters(profile.id),
          readStackAcresStory(profile.id),
          readStackAcresEnergy(profile.id),
          readStackAcresClockOffset(profile.id),
          // Folded into the batch RPC on the live path (see this function's
          // header) -- still individual reads here in memory mode.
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
    rows = (batch.units as unknown as UnitDbRow[]).map(stackAcresUnitFromBatchRow);
    feed = stackAcresFeedFromBatchRow(batch.feed as { servings: number | string } | null);
    water = stackAcresWaterFromBatchRow(batch.water as { level: number | string } | null, waterCapacity(equipment));
    capacity = stackAcresCapacityFromBatchRows(batch.capacity as { stock: string; extra_slots: number | string }[]);
    cleared = stackAcresSectorsFromBatchRows(batch.sectors as { sector: string }[]);
    upkeepPaid = stackAcresUpkeepFromBatchRow(batch.upkeep as { bushels: number | string } | null);
    donated = stackAcresMuseumFromBatchRows(batch.museum as { item_id: string }[]);
    tool = stackAcresToolTierFromBatchRow(batch.tool as { tier?: unknown } | null);
    wheatRows = (batch.wheat_plots as unknown as WheatPlotDbRow[]).map(wheatPlotFromRow);
    machineRows = (batch.machines as unknown as MachineDbRow[]).map(machineFromRow);
    inventory = stackAcresInventoryFromBatchRows(batch.inventory as { item: string; quantity: number | string }[]);
    contract = stackAcresOpenContractFromBatchRow(batch.contract as ContractDbRow | null);
    influence = stackAcresInfluenceFromBatchRow(batch.influence as { influence: number | string } | null);
    const secretLedgerRows = batch.secret_ledger as { item_id: string; quantity: number | string }[];
    boostArmedQty = stackAcresSecretLedgerQtyFromBatchRows(secretLedgerRows, STACKACRES_DICE_BOOST_ARMED_KEY);
    catQty = stackAcresSecretLedgerQtyFromBatchRows(secretLedgerRows, HOMESTEAD_CAT_FLAG);
    made = CHAPTER_GOALS.filter((goal) => stackAcresSecretLedgerQtyFromBatchRows(secretLedgerRows, chapterMadeKey(goal)) > 0);
    heldQtys = SECRET_ITEM_IDS.map((itemId) => stackAcresSecretLedgerQtyFromBatchRows(secretLedgerRows, itemId));
    greenhouse = stackAcresGreenhouseFromBatchRow(batch.greenhouse);
    cropFieldsUnlocked = stackAcresCropFieldsUnlockedFromBatchRow(batch.crop_fields);
    soilTiles = (batch.soil_tiles as unknown as SoilTileDbRow[]).map(stackAcresSoilTileFromBatchRow);
    seedStock = stackAcresSeedStockFromBatchRows(batch.seed_stock as { crop: string; quantity: number | string }[]);
    const friendshipRows = batch.friendship as {
      npc: string;
      points: number | string;
      last_gifted_day: string | null;
      last_greeted_day: string | null;
      claimed_rungs: number[] | null;
    }[];
    storedFriendships = FRIENDSHIP_NPCS.map((npc) => stackAcresFriendshipFromBatchRows(friendshipRows, npc));
    agingManifests = (batch.aging_manifests as unknown as VatManifestDbRow[]).map(vatManifestFromRow);
    cutters = stackAcresCuttersFromBatchRows(batch.cutters as { cutter: unknown }[]);
    storedStory = stackAcresStoryFromBatchRow(batch.story as { story: StoredStory; version: number | string } | null);
    storedEnergy = stackAcresEnergyFromBatchRow(
      (batch.energy ?? null) as { level: number | string; updated_at: string; version: number | string } | null,
    );
    clockOffset = stackAcresClockFromBatchRow((batch.clock ?? null) as { offset_ms: number | string } | null);
    woodNodeStates = stackAcresWoodNodeStatesFromBatchRows((batch.wood_nodes ?? []) as unknown as WoodNodeDbRow[]);
    forageNodeStates = stackAcresForageNodeStatesFromBatchRows((batch.forage_nodes ?? []) as unknown as ForageNodeDbRow[]);
    landObstacleStates = stackAcresLandObstacleStatesFromBatchRows(
      (batch.land_obstacles ?? []) as unknown as LandObstacleDbRow[],
    );
    fences = ((batch.fences ?? []) as { tx: number | string; ty: number | string }[]).map(stackAcresFenceFromBatchRow);
    guardDogs = ((batch.guard_dogs ?? []) as { id: unknown; tx: number | string; ty: number | string }[]).map(
      stackAcresGuardDogFromBatchRow,
    );
    axe = stackAcresAxeLevelFromBatchRow((batch.axe ?? null) as { level?: unknown } | null);
    empireBuildings = (
      (batch.empire_buildings ?? []) as { id: unknown; kind: unknown; area?: unknown; tx: number | string | null; ty: number | string | null }[]
    ).flatMap((row) => {
      const building = stackAcresEmpireBuildingFromBatchRow(row);
      return building ? [building] : [];
    });
    groceryState = groceryOwnershipEnabled()
      ? stackAcresGroceryFromBatchRow(batch.grocery as Parameters<typeof stackAcresGroceryFromBatchRow>[0])
      : null;
    ownedAcres = stackAcresAcresFromBatchRows((batch.acres ?? []) as { acre_id: string; source: string }[]);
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
  // The Daily Farm Board. A read only shows it: a period with no stored board
  // shows the one its first action will store, and nothing is written here.
  // See lib/server/stackacres-farm-board-service.ts. On the live path the rows
  // ride in the batch, so a board that already exists costs no read at all.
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
  const supplyBus = await supplyBusView(profile.id, busFarmOf(units.map((unit) => unit.stock), machineRows.map((row) => row.kind), skills.hunting > 0), inventory, clockOffset, now, groceryState !== null).catch((error) => {
    console.error("stackacres.supply_bus_view_failed", { profileId: profile.id, error });
    return null;
  });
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
    // Reported, never charged, from here: a read must not move a purse. The
    // charge happens inside a harvest, netted out of what it pays.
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
    soilTiles: mergedSoilTiles(soilTiles),
    seedStock,
    friendship,
    vat,
    cellar,
    farmBoard,
    supplyBus,
    // Off the same derived `sectors`, influence and flags Ray's shop locks
    // read (see readShopProgress), so a traveler's "Requires: ..." and the
    // shelf's can never disagree.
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
    stoneNodes: stoneNodeRows.map((row) => stoneNodeSnapshot(row, now)),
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
    hunt: huntView(storedHunt, gameDayAt(now.getTime(), clockOffset), now),
    clock: { offsetMs: clockOffset, serverNowMs: now.getTime(), fresh: clockOffset === 0 && !storedHand },
    revision,
    // Wood and Wheat are the shared inventory's: the barn the Far
    // Field's buildings are paid from. Workers are the city grocery's staff.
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

/**
 * Hands back Gold that was just taken for something that then did not happen.
 *
 * THE ONLY REASON THIS EXISTS as a function rather than several inline calls:
 * it keeps `creditGoldByProfile` down to four call sites in this file -- this
 * refund helper, `sellStackAcresItem`, `fulfillStackAcresTownContract` and
 * `collectStackAcresVat` -- so "Gold is credited only by a payer that
 * reserves against the ceiling first" is a claim a test can hold by reading
 * the source, instead of a count that has to be edited every time a refund is
 * added. See the header.
 *
 * Never throws. A refund is already the failure path; turning it into a
 * second failure would leave the player short AND looking at a different
 * error than the one that actually happened.
 */
async function refundGold(profileId: string, gold: number): Promise<void> {
  if (gold <= 0) return;
  await creditGoldByProfile(profileId, gold).catch(() => null);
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
export async function finishPendingPayments(farmProfileId: string): Promise<void> {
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
    throw new StackAcresRequestError("Not enough on hand.", 409, { round: await snapshots(farmProfileId, now) });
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
 * The same for a spend made through the Gold ledger. The refund is credited
 * under the spend's own correlation id, so it lands once and the nightly
 * orphan sweep (reconcileOrphanedGoldDebits) sees the debit as settled
 * instead of refunding it a second time.
 */
async function refundGoldLedgered(profileId: string, gold: number, spent: string): Promise<void> {
  if (gold <= 0) return;
  await creditGoldByProfileLedgered(profileId, gold, spent, "stackacres_refund").catch((error) =>
    console.error("stackacres.refund_failed", { profileId, gold, spent, error }),
  );
}

/**
 * Marks a ledgered spend as having bought what it paid for. Without this the
 * nightly orphan sweep treats the debit as stranded and hands the Gold back.
 * Best effort, like the other games' confirms.
 */
async function confirmGoldSpent(spent: string): Promise<void> {
  await confirmGoldDebitLedgered(spent).catch((error) =>
    console.error("stackacres.confirm_failed", { spent, error }),
  );
}

/**
 * Picks the bed a crop about to be sown will stand in, and reports what that
 * bed does to its cycle.
 *
 * READ-ONLY: it moves nothing and can only make the sow slower to answer,
 * never wrong. A crop with nowhere to stand gets `slot: null` and the plain
 * multiplier -- and, since 2026-09-09, `stockStackAcres` treats that as a
 * refusal for an open-air crop rather than sowing onto the rank-hash
 * fallback (see its own comment at the call). The null answer itself is
 * kept rather than thrown here so the Greenhouse and livestock cases, which
 * are ALWAYS null and always fine, stay one plain return.
 *
 * `tile`, when given, is the bed the player actually tapped to open the
 * seed menu -- honoured exactly when it names a real, unoccupied bed, so a
 * planting lands where the player was looking rather than on whatever the
 * lowest free slot happens to be. A stale tap (the bed filled a beat
 * earlier, or names ground with no bed at all) falls straight through to
 * the same "lowest free slot" pick every other sow uses, never a refusal.
 *
 * The slot this returns is the chosen bed's own `order` (see `soilSlotTile`
 * in lib/stackacres/soil.ts), which is what makes it mean the same bed on
 * both sides of the wire and go on meaning it after other beds are bought
 * or removed.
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

/** The machine kinds this player has built, for the seed locks
 *  (lib/stackacres/seed-unlocks.ts). */
async function builtMachineKinds(profileId: string): Promise<Set<MachineKind>> {
  return new Set((await listStackAcresMachines(profileId)).map((machine) => machine.kind));
}

/** Spends a bed's enrichment once a crop has actually been sown on it.
 *  Never throws: the crop is already planted, and a failed flag write must
 *  not undo that or hand the seed back. At worst the bed stays enriched. */
async function spendSoilEnrichment(profileId: string, slot: number | null, enriched: boolean): Promise<void> {
  if (!enriched || slot === null) return;
  await setStackAcresSoilTileEnriched(profileId, slot, false).catch((error: unknown) => {
    console.error("stackacres.soil_enrich_spend_failed", { profileId, slot, error });
  });
}

/** Marks a bed enriched after a bean harvest. Never throws: the harvest has
 *  already settled and must still be credited if this write fails. */
async function markSoilEnriched(profileId: string, slot: number): Promise<void> {
  await setStackAcresSoilTileEnriched(profileId, slot, true).catch((error: unknown) => {
    console.error("stackacres.soil_enrich_mark_failed", { profileId, slot, error });
  });
}

/**
 * Everything any action can add to the view, beyond the farm itself -- a
 * harvest, for one, has to say what it brought in and what it paid. A
 * replayed intent only has to remember this much (see `replayDelta`).
 */
export type StackAcresActionResult = StackAcresView & {
  harvest?: unknown;
  /** Set by `collectStackAcresGroceryTill` to the Gold THIS emptying paid out. */
  groceryPaid?: number;
  /** The part of what the till held that went to the Market's loan. */
  groceryToLoan?: number;
  /** Set by `collectStackAcresLoungeTill` to the Gold THIS emptying paid out. */
  loungePaid?: number;
  /** Set only by emptying the restaurant till: what it paid. */
  restaurantPaid?: number;
  /** Set only by a finished cooking game: how it was scored, 0 to 1. */
  cooked?: { score: number };
  /** Set by `shipStackAcresLivestock` to what THIS load sold for. */
  shipped?: StackAcresShipment;
  /** Set (to an item id or null) by `tapStackAcresSecretZone`; every other
   *  action leaves this undefined. */
  discovery?: unknown;
  /** Set by `giveStackAcresGift` to what THIS gift just did -- never named
   *  `friendship`, which is StackAcresView's own always-present current
   *  standing and would collide with it in this intersection. */
  gift?: {
    npc: NpcId;
    points: number;
    outcome: "gifted" | "already-gifted-today" | "insufficient-item";
    grantedKeepsake: KeepsakeId | null;
  };
  /** Set by `collectStackAcresVat` to what THIS collection just paid --
   *  never named `vat`, which is StackAcresView's own always-present current
   *  standing and would collide with it in this intersection. */
  vatCollected?: {
    quantity: number;
    tier: 1 | 2 | 3;
    stars: 1 | 2 | 3;
    multiplier: number;
    gold: number;
  };
  /** Set by `workStackAcresLand` to what THIS blow
   *  did: what it paid, whether the obstacle came down, and whether that was
   *  the last one standing on the sector. Null when the blow found nothing
   *  left to hit. */
  landCleared?: {
    obstacleId: string;
    ground: ClearingGround;
    item: MachineRawItem | null;
    quantity: number;
    cleared: boolean;
    sectorOpened: boolean;
  } | null;
  /** Set by `catchStackAcresFish` to which fish THIS cast landed -- every
   *  other action leaves this undefined. */
  fishCaught?: { species: FishSpecies };
  /** Set by `feedStackAcres`/`feedStackAcresPen` when a serving earned extra
   *  eggs (Spinach), with the line to show. Absent on a plain feeding. */
  fed?: { toast: string };
  /** Set by `careForStackAcresAnimal` to what THIS tend just did -- the
   *  animal's name, the streak it landed on, the capped bonus now riding on
   *  its batch, and Ray's gift on the one tend in the farm's life that earns
   *  each rung. Every other action leaves this undefined. */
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
  /** Set by `takeStackAcresShot` to how the shot went. */
  shot?: ShotOutcome;
  /** Set by `buyStackAcresHuntingTag` when a tag was bought. */
  boughtTag?: true;
  /** Set by `chopStackAcresWoodTree` to what THIS swing did -- null when the
   *  swing missed its tree entirely (already felled by a faster request),
   *  every other action leaves this undefined. `felled` is true only on the
   *  swing that actually brought the tree down. */
  woodChopped?: { nodeId: WoodNodeId; quantity: number; felled: boolean } | null;
  /** Set by `mineStackAcresStoneNode` to what THIS swing just did -- every
   *  other action leaves this undefined. `landed: false` means the node was
   *  already broken and had not yet regrown, so nothing was mined. */
  stoneMined?: { landed: boolean; broke: boolean; amount: number };
  /** Set by `workOutAtGym` to what the session did: the Fitness XP it earned and the level that leaves. */
  workedOut?: { station: GymStationId; xp: number; level: number; leveledUp: boolean };
  /** Set by `gatherStackAcresForage` to what THIS pick took -- null when the
   *  bush was bare (picked by a faster request), and undefined for every
   *  other action. */
  foraged?: { nodeId: ForageNodeId; berries: number; energy: number } | null;
  /** Set by `meetStackAcresTraveler`/`turnInStackAcresTravelerQuest` to what
   *  THIS call just did -- never named `story`, which is StackAcresView's
   *  own always-present standing and would collide with it in this
   *  intersection. `granted` lists what this turn-in handed over: the
   *  quest's own reward (if any) plus the traveler's line keepsake on the
   *  quest that finished their whole line -- both only the first time each
   *  item is granted. */
  storyResult?: {
    traveler: TravelerId;
    outcome: "met" | "already-met" | "advanced" | "completed" | "reward-required" | "quest-locked";
    granted: readonly StoryItemId[];
    /** Seed the quest handed over, if it hands any. */
    seeds?: { crop: StackAcresCrop; quantity: number };
  };
};

/**
 * Every key a view carries. What a result has beyond these is the action's
 * own answer. A full Record, so a new view field does not compile until it is
 * listed here, and so can never be stored as part of a replay.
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

/**
 * The part of a result a duplicate has to be told a second time: everything
 * the action answered on top of its view (`sold`, `greet`, `woodChopped` and
 * the rest), so a retried request reads exactly like the original.
 *
 * Never the view: a replay is answered with a freshly read one, so a duplicate
 * can only ever hand back numbers at least as current as the original did.
 * Storing the view instead would mean a request replayed ten minutes later
 * repainted the farm as it looked ten minutes ago.
 */
function replayDelta(result: StackAcresActionResult): Record<string, unknown> | null {
  const delta = Object.fromEntries(
    Object.entries(result).filter(([key, value]) => !VIEW_KEYS.has(key) && value !== undefined),
  );
  return Object.keys(delta).length > 0 ? delta : null;
}

/**
 * Runs one action at most once per intent.
 *
 * `key` is the client's own name for what it is trying to do, and this is the
 * only thing standing between a duplicated request and a double spend for the
 * four actions that CREATE something -- `stock`, `buy-stock`, `buy-feed` and
 * `expand-capacity` have no row to version-guard, so nothing else can tell a
 * duplicate from a second deliberate purchase. See
 * ./stackacres-intent-store.ts for why the other six were already safe.
 *
 * `key` is optional, and a request without one runs exactly as it always did.
 * That is deliberate: the guard belongs to callers who can name their intent,
 * and an older client (or a phone that reloaded mid-deploy) must not start
 * failing because it does not send one.
 *
 * Three outcomes, and NONE of them is a refusal -- a duplicate that sounds
 * like a denial is the bug this exists to avoid:
 *
 *   * **fresh** -- nobody has claimed this intent. Run it, then record the
 *     small delta a twin would need. A throw releases the claim, because a
 *     refusal did not happen and the player's next press must be a real
 *     attempt.
 *   * **replay** -- the twin already finished. Answer with a fresh view plus
 *     the delta it recorded, so the duplicate reads exactly like the original
 *     succeeding.
 *   * **in-flight** -- the twin is still running. Answer with the farm as it
 *     stands; the client's own clock re-reads a second later and picks up
 *     whatever the twin lands.
 */
export async function runStackAcresAction(
  token: string,
  key: string | null,
  action: string,
  run: () => Promise<StackAcresActionResult>,
  now = new Date(),
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);

  // `run()`'s own `view()` bumps the revision between the write and the read
  // (see `revisionScope`). The bump here only covers an action that never
  // read the farm back. Best-effort either way: a failed bump keeps the
  // placeholder rather than fail an action that already landed.
  const bumped = async (): Promise<StackAcresActionResult> => {
    const scope: RevisionScope = { profileId: profile.id, revision: null };
    const result = await revisionScope.run(scope, run);
    const revision = await bumpRevisionOnce(scope);
    return revision === null ? result : { ...result, revision };
  };

  if (!key) return bumped();

  const claim = await claimStackAcresIntent(profile.id, key, action, now.getTime());
  if (claim.kind === "replay") {
    // Revision read BEFORE the view, not alongside it in a Promise.all: the
    // twin that actually wrote can bump the counter in the gap between two
    // concurrent reads, and whichever order they land in, `acceptRevision`
    // on the client trusts the number completely. Reading it second could
    // pair a just-bumped (fresher) number with a view snapshot taken a moment
    // earlier -- fresher revision, staler data -- which the client accepts as
    // the new truth and paints, flashing the farm back a step before the
    // real answer (already in flight) catches up. Reading it first can only
    // pair a number with data at least that fresh, never staler.
    const revision = await readStackAcresRevision(profile.id);
    const result = await view(profile, now);
    return { ...result, ...(claim.result ?? {}), revision };
  }
  if (claim.kind === "in-flight") {
    // Same ordering, same reason -- see the "replay" branch just above.
    const revision = await readStackAcresRevision(profile.id);
    const result = await view(profile, now);
    return { ...result, revision };
  }

  try {
    const result = await bumped();
    await completeStackAcresIntent(profile.id, key, replayDelta(result));
    return result;
  } catch (error) {
    await releaseStackAcresIntent(profile.id, key);
    throw error;
  }
}

/**
 * The whole farm, as the client renders it.
 *
 * THERE IS NO STARTING GRANT ANY MORE. There used to be one -- 150 Bushels,
 * handed over on the first read -- because a farm with no Bushels could not
 * stock anything and so could not begin. Seed is bought with Gold now, and
 * every player already has Gold from the daily grant, the streak and the
 * backstop, so the farm needs no faucet of its own to get started. Deleting it
 * removes a credit path rather than converting one, which is the direction
 * this file's header says to prefer.
 */
export async function readStackAcres(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  // Revision first, then the view, for the same reason as the replay branch
  // in `runStackAcresAction`. Read in parallel, an action could bump the
  // number between the two reads, and this read would then claim a revision
  // its view never saw. The client would paint it and then drop that
  // action's own answer as not newer.
  const revision = await readStackAcresRevision(profile.id);
  const [result, starterClaimed] = await Promise.all([
    view(profile, now),
    readStackAcresSecretLedgerQty(profile.id, STARTER_SEEDS_LEDGER_KEY),
  ]);
  return { ...result, revision, openingSeen: starterClaimed >= 1 };
}

/** How many of `stock` this player may OCCUPY a slot with at once right now
 *  (working or mucked -- see `countOccupiedStackAcresUnits`'s own comment
 *  for why mucked still counts). Crops have no ceiling any more (catalogue.ts
 *  STACKACRES_BASE_CAP's header) -- only livestock still runs a bounded pen. */
async function capacityFor(profileId: string, stock: StackAcresStock): Promise<number> {
  if (!isLivestock(stock)) return Number.POSITIVE_INFINITY;
  const [capacity, machines] = await Promise.all([
    readStackAcresCapacity(profileId),
    listStackAcresMachines(profileId),
  ]);
  // The Barn's slots sit OUTSIDE `STACKACRES_MAX_EXTRA_CAP`, which is why
  // they are added here rather than folded into `extraSlots` -- a Barn does
  // not use up a purchase the player could still make. Mirrored exactly by
  // `homestead_units_enforce_stock_shape`, which is the real guard; this is
  // the friendly refusal in front of it, and the two must agree.
  const barnSlots = machines.some((machine) => machine.kind === "barn") ? BARN_CAPACITY_BONUS : 0;
  return capFor(capacity[stock] ?? 0) + barnSlots;
}

/* ------------------------------------------------------------------ */
/* Land: what is cleared, and what keeping it costs                    */
/* ------------------------------------------------------------------ */

/**
 * Reads the land a player may work and what they own on it. A PURE READ:
 * nothing here moves a purse.
 *
 * IT USED TO CHARGE, and `landGate` then refused to let an unpaid farm grow --
 * that was the Bushel version. StackAcres has been through two designs since:
 * a standalone daily wallet debit (nothing here to gate, since a debit that
 * can't reach the balance just doesn't collect), and now (2026-09-12,
 * the current one) a fee netted off whichever payout next
 * pays the player Gold. Neither of the last two ever needed a gate: a debit
 * or a skim that clamps at zero, rather than going into debt, has nothing for
 * a gate to protect and no arrears to chase.
 *
 * The sectors and units are handed back together rather than read separately,
 * and that is not premature tidiness: every caller needs both a line later
 * (which land is open, how much stock is going), and re-reading them made the
 * hot stocking path do four queries where two will do.
 */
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
 * Today's land upkeep, taken from Gold when the farm opens (Kayo, 2026-10-02).
 * The fee itself is unchanged: cleared plots past the free three, plus each
 * bought acre. A payout's own cut still covers whatever
 * this could not, so a player short on Gold is never put into debt.
 *
 * Takes at most what the player holds. Keyed by day and target, so a second tab
 * or a retry finds its debit already made and does not take it again. The debit
 * goes first; if raising the paid total then loses or fails, the Gold goes back.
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
  if (!paid.success || paid.alreadyApplied) return { ...(await view(await ensureProfile(token), now)), upkeepCharged: 0 };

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
  return { ...(await view(await ensureProfile(token), now)), upkeepCharged: taken };
}

/**
 * What Ray's shop is allowed to know about this farm before it sells
 * anything -- see lib/stackacres/shop-locks.ts.
 *
 * Three reads, in parallel, rather than the whole `view()`: a gate check runs
 * BEFORE the Gold moves and `view()` runs after it, so building the entire
 * farm twice per purchase to answer one boolean would double the cost of
 * every shelf button on the screen. Deliberately narrow for a second reason
 * too -- a progress struct that cannot see the purse cannot accidentally
 * become a second place that decides whether somebody can afford something.
 *
 * Land comes through `readLand` above rather than by unioning the cleared
 * rows and the units here. That is the whole point: a second, subtly
 * different idea of which land is yours is the one bug this gate cannot
 * afford, so there is exactly one place that derivation is written.
 */
async function readShopProgress(profileId: string): Promise<StackAcresShopProgress> {
  const [{ sectors }, influence, greenhouse, cropFieldsUnlocked] = await Promise.all([
    readLand(profileId),
    readStackAcresInfluence(profileId),
    readStackAcresGreenhouse(profileId),
    readStackAcresCropFieldsUnlocked(profileId),
  ]);
  return { sectors, influence, greenhouseBuilt: greenhouse !== null, cropFieldsUnlocked };
}

/**
 * Refuses a purchase the farm has not unlocked yet, before a piece of Gold
 * moves.
 *
 * THIS IS THE SECURITY BOUNDARY, not the greyed-out card. The shelf disables
 * a locked row, but the shelf is a browser: a hand-rolled POST, a stale tab
 * or a replayed request all arrive here with a
 * perfectly well-formed body naming a real item. So the check sits on the
 * near side of `spendGoldByProfile` in every gated path -- refusing after the
 * debit would mean a refund, and a refund is a second money path where a
 * plain "no" will do.
 *
 * Costs nothing on an ungated row, and nothing extra on a row that passes:
 * the reads are skipped outright when the entry carries no lock, and the
 * refusal's snapshot is only built once there is actually a refusal to send.
 * Most of Ray's shelf is ungated and must not pay for this.
 */
async function requireUnlockedShopEntry(
  entry: StackAcresShopLock & { label: string },
  profileId: string,
  now: Date,
): Promise<void> {
  if (!entry.requiredQuestFlag && !entry.minimumMilestone) return;
  const state = evaluateStackAcresShopLock(entry, await readShopProgress(profileId));
  if (state.isUnlocked) return;
  throw new StackAcresRequestError(stackacresShopLockRefusal(entry.label, state), 409, {
    round: await snapshots(profileId, now),
  });
}

/** Refuses an action aimed at land nobody has cleared yet. The client hides
 *  these controls entirely (a locked sector paints no pens to tap), so this
 *  is the guard against a hand-rolled request rather than a UI state. */
function requireOpenSector(sectors: readonly SectorId[], zone: ZoneId, what: string): void {
  if (isSectorUnlocked(zone, sectors)) return;
  throw new StackAcresRequestError(
    `${sectorLabel(zone)} is still under wild growth. Clear the land before you keep ${what} there.`,
    409,
  );
}

/** `requireOpenSector` for a kind of stock. Sheep and cattle stand wherever the player puts them on the
 *  Homestead (lib/stackacres/herd.ts), so the Fold and Cattle Pasture, whose maps are gone, no longer gate
 *  them. Their price and their capacity slots still do. */
function requireOpenStockSector(sectors: readonly SectorId[], stock: StackAcresStock, what: string): void {
  if (isHerdStock(stock)) return;
  requireOpenSector(sectors, stockZone(stock), what);
}


/**
 * Builds the Greenhouse, exactly once, on the yard square the player chose.
 *
 * GOLD leaves once, as `GREENHOUSE_BUILD_GOLD`, and never comes back in. The price is taken before the
 * Greenhouse exists, and handed back, once, if it does not get built: a refused write or a lost race.
 * The Flour and Cloth leave inside `buildStackAcresGreenhouseRow`'s own database transaction, together
 * with the row that records where it stands, so the goods never need refunding. The square is checked
 * against the yard, the beds, the fences and the animals here, never taken on trust from the request.
 */
export async function buildStackAcresGreenhouse(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const site: GreenhouseSite = { tx: Math.trunc(input.tx), ty: Math.trunc(input.ty) };

  // Checked here for a clean 400/409 ahead of the database's own row-locked
  // RPC, the same "checked here, enforced for real there" split every other
  // action in this file already takes.
  const [inventory, existing, beds, fences, units, dogs, buildings] = await Promise.all([
    readStackAcresInventory(profile.id),
    readStackAcresGreenhouse(profile.id),
    listStackAcresSoilTiles(profile.id),
    listStackAcresFences(profile.id),
    listStackAcresUnits(profile.id),
    listStackAcresGuardDogs(profile.id),
    listEmpireBuildings(profile.id),
  ]);
  const check = greenhouseBuildCheck(
    inventory,
    profile.unlimitedGold ? Number.POSITIVE_INFINITY : Math.max(0, profile.goldBalance),
    existing !== null,
  );
  if (check.alreadyBuilt) {
    throw new StackAcresRequestError("The Greenhouse already stands.", 409, {
      round: await snapshots(profile.id, now),
    });
  }
  const problem = greenhousePlacementProblem(site, {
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
    throw new StackAcresRequestError(GREENHOUSE_PROBLEM_MESSAGES[problem], problem === "ground" ? 400 : 409, {
      round: await snapshots(profile.id, now),
    });
  }
  if (!check.ok) {
    const short = check.lines.find((line) => !line.met);
    throw new StackAcresRequestError(
      !check.gold.met
        ? `The Greenhouse costs ${GREENHOUSE_BUILD_GOLD.toLocaleString()} Gold.`
        : short
          ? `Building the Greenhouse needs ${short.needed.toLocaleString()} ${short.item} (you have ${short.held.toLocaleString()}).`
          : "Not yet.",
      400,
      { round: await snapshots(profile.id, now) },
    );
  }

  const paid = await debitGoldByProfile(profile.id, GREENHOUSE_BUILD_GOLD);
  if (!paid) {
    throw new StackAcresRequestError(`The Greenhouse costs ${GREENHOUSE_BUILD_GOLD.toLocaleString()} Gold.`, 400, {
      round: await snapshots(profile.id, now),
    });
  }
  const giveBack = async () => {
    if (!profile.unlimitedGold) await refundGold(profile.id, GREENHOUSE_BUILD_GOLD);
  };

  let wrote: boolean;
  try {
    wrote = await buildStackAcresGreenhouseRow(profile.id, site);
  } catch (error) {
    // The write may have landed with only its answer lost; then it is theirs and stays paid for.
    const landed = await readStackAcresGreenhouse(profile.id)
      .then((row) => row !== null)
      .catch(() => false);
    if (!landed) {
      await giveBack();
      throw error;
    }
    wrote = true;
  }
  if (!wrote) {
    // Another tab either built it, or beat this one to the same materials,
    // between the check above and now. The RPC spent nothing for this call.
    await giveBack();
    throw new StackAcresRequestError(
      "That didn't go through -- check your materials and try again.",
      409,
      { round: await snapshots(profile.id, now) },
    );
  }

  return view(await ensureProfile(token), now);
}

/**
 * Buys one extra capacity slot for a kind, at the flat per-kind price, IN ANY
 * ORDER -- there is nothing to unlock first, the same reasoning that
 * flattened the old plot ladder. Replaces `buyStackAcresPlot`.
 *
 * LIVESTOCK ONLY: a crop has no cap to raise (catalogue.ts's
 * STACKACRES_BASE_CAP header), so there is nothing this can sell it. Rejected
 * up front rather than silently charging Gold for a no-op.
 */
export async function expandStackAcresCapacity(
  token: string,
  stockInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isStackAcresStock(stockInput)) throw new StackAcresRequestError("Not a real stock.", 400);
  if (!isLivestock(stockInput)) {
    throw new StackAcresRequestError("Crops have no capacity to expand -- there is no ceiling to raise.", 400);
  }
  const stock: StackAcresLivestock = stockInput;
  const def = STACKACRES_CATALOGUE[stock];
  const profile = await ensureProfile(token);

  // Buying room is taking on more land, so both land rules apply: the ground
  // has to be cleared, and the fee on what is already kept has to be settled.
  const land = await readLand(profile.id);
  requireOpenStockSector(land.sectors, stock, `${def.label}s`);

  const capacity = await readStackAcresCapacity(profile.id);
  const extraSlots = capacity[stock] ?? 0;
  if (extraSlots >= STACKACRES_MAX_EXTRA_CAP) {
    throw new StackAcresRequestError(`Every ${def.label} slot is already expanded.`, 409, {
      round: await snapshots(profile.id, now),
    });
  }

  const price = stackacresCapacityPrice(stock);
  // Rule 1: every stake leaves before the slot exists, materials first and
  // Gold second. A pen slot is the ONE repeatable material cost in the game
  // (nine of them across the three kinds), which is what keeps the trees
  // worth chopping after the Mill and the Loom are up -- see
  // STACKACRES_CAPACITY_MATERIALS for why it is timber and never stone.
  const { refund: refundMaterials } = await spendStackAcresMaterials(
    profile.id,
    stackacresCapacityMaterials(stock),
    now,
    (material) =>
      `Another ${def.label} slot needs ${material.quantity.toLocaleString()} ${machineItemNoun(material.item, material.quantity)}.`,
  );

  const debited = await spendGoldByProfile(profile.id, price);
  if (!debited) {
    await refundMaterials();
    throw new StackAcresRequestError(`Expanding ${def.label} capacity costs ${price.toLocaleString()} Gold.`, 400);
  }

  const next = await adjustStackAcresCapacity(profile.id, stock, 1);
  if (next === null) {
    // Lost the race against the DB's own 0..3 bound (another tab expanded
    // this same kind between the read above and now): refund.
    await refundGold(profile.id, price);
    await refundMaterials();
    throw new StackAcresRequestError(`Every ${def.label} slot is already expanded.`, 409, {
      round: await snapshots(profile.id, now),
    });
  }

  return view(debited, now);
}

/**
 * Buys the next rung of the equipment ladder, with Gold.
 *
 * A SINK, like every other Gold path in this file bar the exchange window --
 * see the header. Nothing is refunded, nothing is sold back, and a rung once
 * bought is a permanent fact about the account.
 *
 * Rule 1 throughout: the Gold is debited before the rung is written, and a
 * write that loses its race refunds. The store's write is guarded on the rung
 * the caller was last seen holding, which is what makes a double-tapped
 * upgrade charge exactly once -- two racing requests both debit, exactly one
 * matches, and the loser is refunded here.
 *
 * Takes no argument beyond the token on purpose. The client does not name the
 * rung it wants: the ladder is walked one step at a time from whatever the
 * SERVER says is currently held, so a stale or hand-edited request cannot
 * skip a rung or re-buy one.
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
    throw new StackAcresRequestError("You already hold the finest tool on the farm.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  // Before the money, not after it. The rung the ladder offers next is the
  // only one this request can name (see the doc comment above), so the gate
  // has exactly one entry to evaluate and no index off the wire to trust.
  await requireUnlockedShopEntry(stackacresToolTierDef(next), profile.id, now);

  // Town Favor: a permanent discount off the list price, keyed to cumulative
  // Influence -- see lib/stackacres/influence-tiers.ts. Read once, right
  // before the price is fixed, so the amount refunded on any failure below
  // matches exactly what was charged.
  const price = applyInfluenceDiscount(listPrice, await readStackAcresInfluence(profile.id));

  // Rule 1: the Gold leaves first. Null is "cannot afford", not an error --
  // spendGoldByProfile is the authority.
  const debited = await spendGoldByProfile(profile.id, price);
  if (!debited) {
    throw new StackAcresRequestError(
      `A ${stackacresToolTierDef(next).label} costs ${price.toLocaleString()} Gold.`,
      400,
    );
  }

  let settled: StackAcresToolTier | null;
  try {
    settled = await upgradeStackAcresToolTier(profile.id, current, next);
  } catch (error) {
    // Through refundGold, never creditGoldByProfile directly: that is what
    // keeps the credit function down to two call sites and lets the currency
    // wall assert "there is one payout" rather than count refunds.
    await refundGold(profile.id, price);
    throw error;
  }
  if (!settled) {
    // Lost the race against another tab buying the same rung. A lost race did
    // not happen, so it must not be paid for.
    await refundGold(profile.id, price);
    throw new StackAcresRequestError("That was already bought.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  return { ...(await view(debited, now)), upgraded: { from: current, to: settled } };
}

/**
 * Makes or buys the next axe at the Workshop (lib/stackacres/axe.ts): from
 * Wood and Stone, or for Gold instead, whichever the player picks. Walked one
 * level at a time from what the server says is held, so a request never names
 * a level. Rule 1: the materials or Gold leave first, then the level write,
 * guarded on the level it was read at; a lost race or a failed write puts
 * back exactly what was taken.
 */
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
    throw new StackAcresRequestError("Your axe is already the best there is.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  let refund: () => Promise<void>;
  if (pay === "materials") {
    ({ refund } = await spendStackAcresMaterials(
      profile.id,
      def.materials,
      now,
      () => `The ${def.label} takes ${def.materials!.map((m) => `${m.quantity} ${m.item === "wood" ? "Wood" : "Stone"}`).join(" and ")}.`,
    ));
  } else {
    const price = def.gold;
    const debited = await spendGoldByProfile(profile.id, price);
    if (!debited) {
      throw new StackAcresRequestError(`The ${def.label} costs ${price.toLocaleString()} Gold.`, 400, {
        round: await snapshots(profile.id, now),
      });
    }
    refund = () => refundGold(profile.id, price);
  }

  let settled: AxeLevel | null;
  try {
    settled = await upgradeStackAcresAxeLevel(profile.id, current, next);
  } catch (error) {
    await refund();
    throw error;
  }
  if (!settled) {
    await refund();
    throw new StackAcresRequestError("That axe was already made.", 409, { round: await snapshots(profile.id, now) });
  }
  return { ...(await view(profile, now)), axeUpgraded: { from: current, to: settled, pay } };
}

/**
 * Buys a cutter (the Mower), with Gold. Same order as the spade ladder above:
 * the shop gate, then the debit, then a write guarded on the row not existing
 * yet, refunding if it finds the cutter was already bought.
 */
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
    throw new StackAcresRequestError(`You already own the ${def.label}.`, 409, {
      round: await snapshots(profile.id, now),
    });
  }
  await requireUnlockedShopEntry(def, profile.id, now);

  // Town Favor applies here like every other Ray's-shop price.
  const price = applyInfluenceDiscount(listPrice, await readStackAcresInfluence(profile.id));

  // Rule 1: the Gold leaves first.
  const debited = await spendGoldByProfile(profile.id, price);
  if (!debited) {
    throw new StackAcresRequestError(`The ${def.label} costs ${price.toLocaleString()} Gold.`, 400);
  }

  let recorded: boolean;
  try {
    recorded = await recordStackAcresCutter(profile.id, cutter);
  } catch (error) {
    await refundGold(profile.id, price);
    throw error;
  }
  if (!recorded) {
    // Another tab bought it between the read above and the write.
    await refundGold(profile.id, price);
    throw new StackAcresRequestError("That was already bought.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  return { ...(await view(debited, now)), boughtCutter: cutter };
}

/**
 * Buys a better hoe at the Supply Store (lib/stackacres/hoes.ts). The Wide Hoe
 * needs the Steel Hoe first.
 *
 * Rule 1: the Gold leaves first, and only then is the row written, guarded by
 * its primary key. A write that lands nothing (another tab bought it first) or
 * fails outright gives it back, once. A write whose answer was lost but which
 * did land is kept and stays paid for.
 */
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
    throw new StackAcresRequestError(`You already own the ${def.label}.`, 409, { round: await snapshots(profile.id, now) });
  }
  if (def.needs && !owned.includes(def.needs)) {
    throw new StackAcresRequestError(`Get the ${STACKACRES_EQUIPMENT_DEFS[def.needs].label} first.`, 400, {
      round: await snapshots(profile.id, now),
    });
  }

  const paid = await debitGoldByProfile(profile.id, def.gold);
  if (!paid) {
    throw new StackAcresRequestError(`The ${def.label} costs ${def.gold.toLocaleString()} Gold.`, 400, {
      round: await snapshots(profile.id, now),
    });
  }
  const giveBack = async () => {
    if (!profile.unlimitedGold) await refundGold(profile.id, def.gold);
  };

  let recorded: boolean;
  try {
    recorded = await recordStackAcresEquipment(profile.id, kind);
  } catch (error) {
    const landed = await readStackAcresEquipment(profile.id)
      .then((owned) => owned.includes(kind))
      .catch(() => false);
    if (!landed) {
      await giveBack();
      throw error;
    }
    recorded = true;
  }
  if (!recorded) {
    await giveBack();
    throw new StackAcresRequestError("That was already bought.", 409, { round: await snapshots(profile.id, now) });
  }
  return { ...(await view(await ensureProfile(token), now)), boughtEquipment: kind };
}

function handView(hand: StoredHiredHand): HiredHandView {
  return { name: hand.name, wage: HIRED_HAND_DAILY_WAGE, paidThroughDay: hand.paidThroughDay };
}

/**
 * The start of a new unit's clock. A crop is counted in growing days (`growDays` after the bed's soil
 * and the Greenhouse have had their say, snapshotted here for good) and carries a nominal `readyAt`
 * only for estimates; an animal keeps its real-time `readyAt`.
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

/**
 * Hires Earl at Ray's (lib/stackacres/hired-hand.ts). Rule 1: today's wage
 * leaves first, then the row is written, guarded by its primary key. A write
 * that lands nothing (another tab hired him first) or fails without landing
 * gives the Gold back.
 */
export async function hireStackAcresHand(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { hiredHand: true }> {
  const profile = await ensureProfile(token);
  if (await readStackAcresHiredHand(profile.id)) {
    throw new StackAcresRequestError(HIRED_HAND_ALREADY, 409, { round: await snapshots(profile.id, now) });
  }
  if ((await listStackAcresSoilTiles(profile.id)).length < HIRED_HAND_BEDS_TO_HIRE) {
    throw new StackAcresRequestError(HIRED_HAND_NOT_ENOUGH_BEDS, 409, { round: await snapshots(profile.id, now) });
  }
  const today = await farmGameDay(profile.id, now);
  const correlation = `hired-hand:${profile.id}:hire:${randomUUID()}`;
  const paid = await spendGoldByProfileLedgered(profile.id, HIRED_HAND_DAILY_WAGE, correlation, "stackacres_hired_hand");
  if (!paid.success) {
    throw new StackAcresRequestError(HIRED_HAND_CANT_PAY, 400, { round: await snapshots(profile.id, now) });
  }

  let hired: StoredHiredHand | null;
  try {
    hired = await insertStackAcresHiredHand(profile.id, HIRED_HAND_NAME, today, now);
  } catch (error) {
    hired = await readStackAcresHiredHand(profile.id).catch(() => null);
    if (!hired) {
      await refundGoldLedgered(profile.id, HIRED_HAND_DAILY_WAGE, correlation);
      throw error;
    }
  }
  if (!hired) {
    await refundGoldLedgered(profile.id, HIRED_HAND_DAILY_WAGE, correlation);
    throw new StackAcresRequestError(HIRED_HAND_ALREADY, 409, { round: await snapshots(profile.id, now) });
  }
  await confirmGoldSpent(correlation);
  return { ...(await view(await ensureProfile(token), now)), hiredHand: true };
}

/**
 * Sows each bed the hand just picked with the crop that came off it, from the
 * player's own seed, and waters it from his well so it starts growing straight
 * away. A crop owned outright regrows by itself and is skipped. A bed whose
 * crop is out of seed is left bare and he goes on to the next; a bed the
 * player sowed in the meantime is refused by the sow itself and skipped.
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

/** Lets the hand go. Whatever was paid for today stays paid; nothing is owed after. */
export async function dismissStackAcresHand(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await deleteStackAcresHiredHand(profile.id);
  return view(profile, now);
}

/**
 * Pays today's wage if it is owed, then lets the hand take one pass at the
 * beds. The browser asks for this every so often while the farm is open; it
 * names nothing, so the server picks the beds.
 *
 * THE WAGE. Charged at most once per game day and only from here, so days the
 * farm sat closed are never billed. The debit is keyed by the day, so a second
 * tab finds it already made. It goes first; then `paid_through_day` moves on
 * under the version guard. If that loses to another tab, a fresh read decides:
 * a row already paid through today keeps the Gold (it was this same day's one
 * debit), anything else gets it back. A wage that can't be paid ends the job.
 *
 * THE PASS. Claimed by moving `chores_at` under the version guard, so two tabs
 * can't both take one. Watering is the hand's own, from the well: it never
 * touches the player's can. Harvesting goes through `harvestStackAcres`, so
 * produce lands in inventory exactly as if the player had picked it. Each bed
 * he picks he sows again with the same crop through `stockStackAcres`, so the
 * seed comes off the player's shelf and no Gold moves. A crop that is out of
 * seed leaves its bed bare; the others still go back in.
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
      return { ...(await view(await ensureProfile(token), now)), handChores: { ...NO_HAND_CHORES, quit: left } };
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
      await giveBack();
      throw error;
    }
    if (!moved) {
      await giveBack();
      return { ...(await view(await ensureProfile(token), now)), handChores: NO_HAND_CHORES };
    }
    hand = moved;
    await confirmGoldSpent(correlation);
    if (!paid.alreadyApplied) wagePaid = HIRED_HAND_DAILY_WAGE;
  }

  const idle = async () => ({
    ...(await view(await ensureProfile(token), now)),
    handChores: { ...NO_HAND_CHORES, wagePaid },
  });
  if (!hiredHandChoresDue(Date.parse(hand.choresAt), now.getTime())) return idle();
  if (!(await updateStackAcresHiredHand(hand, { choresAt: now }))) return idle();

  const rows = await listStackAcresUnits(profile.id);
  const irrigated = await irrigatedUnitIdsFor(profile.id, rows);
  const day = await farmGrowDay(profile.id, now);
  const picked = pickHiredHandChores(rows, day, irrigated);

  const watered: string[] = [];
  for (const id of picked.water) {
    const unit = rows.find((row) => row.id === id);
    if (!unit) continue;
    // A miss means the player or a sprinkler got there first. Nothing was spent, so it is just skipped.
    if (await waterStackAcresUnit(unit, now, waterClockFor(unit, day))) watered.push(id);
  }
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
      const final = sown > 0 ? { ...done, ...(await view(await ensureProfile(token), now)) } : done;
      return { ...final, handChores: { watered, harvested: picked.harvest, wagePaid, quit: false } };
    }
  }
  return {
    ...(await view(await ensureProfile(token), now)),
    handChores: { watered, harvested: [], wagePaid, quit: false },
  };
}

/**
 * Buys an animal or a crop OUTRIGHT, with Gold.
 *
 * The difference from stockStackAcres, and the reason both exist: a sowing
 * buys ONE CYCLE and is consumed by its own harvest, so it is gone once
 * collected and you buy another. Bought stock is permanent and re-sows itself
 * forever -- you own the cow, you do not own one cow-cycle. That is what makes
 * 33,500 Gold and 670 Gold honest prices for the same animal: they are not
 * the same thing. With one currency the gap between them is finally legible on
 * the shelf, which it never was while one price was in Bushels.
 *
 * Cash on the counter. Nothing here is financed, there is no balance and no
 * credit -- the Gold either leaves the purse now or the sale does not happen.
 *
 * Rule 1 throughout: the Gold is debited before the unit exists, and every
 * failure path after that refunds it. A cap violation is caught before the
 * debit ever happens; the database's own trigger is the real guard against a
 * race.
 */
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
  requireOpenStockSector(land.sectors, stock, `${def.label}s`);

  const [occupied, cap] = await Promise.all([
    countOccupiedStackAcresUnits(profile.id, stock),
    capacityFor(profile.id, stock),
  ]);
  if (occupied >= cap) {
    throw new StackAcresRequestError(
      `You already have ${cap} ${def.label}${cap === 1 ? "" : "s"} going. Retire or clear one first, or expand capacity.`,
      409,
      { round: await snapshots(profile.id, now) },
    );
  }

  // Buying a crop outright puts a plant in the ground exactly like sowing
  // one does, so it needs a bed the same way (`stockStackAcres`'s own gate).
  // Without this the Buy outright button was the way around it: it never
  // asked for a slot, so a crop bought on an untilled farm stood in the
  // grass on the rank-hash fallback. Livestock has no bed to need. Read
  // before the Gold leaves, so a failed read here costs the player nothing.
  let soilAssignment = await assignSoilSlot(profile.id, stock, false, null);
  if (isStackAcresCrop(stock) && soilAssignment.slot === null) {
    throw new StackAcresRequestError(
      `${def.label} needs a bed to go into. Hoe a bed on the grass by the house first.`,
      409,
      { round: await snapshots(profile.id, now) },
    );
  }

  // Rule 1: the Gold leaves first. Null is "cannot afford", not an error --
  // spendGoldByProfile is the authority.
  const debited = await spendGoldByProfile(profile.id, price);
  if (!debited) {
    throw new StackAcresRequestError(`A ${def.label} costs ${price.toLocaleString()} Gold.`, 400, {
      round: await snapshots(profile.id, now),
    });
  }

  const baseYield = baseYieldQuantity(stock);
  try {
    // Same race the sow path runs: the slot was only read, so a concurrent
    // sow can take it before this insert lands and the partial unique index
    // catches it. Two re-picks, then stand on the fallback rather than fail
    // a purchase over contention -- the farm did have a free bed.
    for (let attempt = 0; ; attempt += 1) {
      try {
        await createStackAcresUnit(profile.id, {
          stock,
          // The one-cycle seed cost is what lands in `stake`, notionally: nothing
          // was paid at that price here. The column is required for a working row
          // and carries `check (stake > 0)`, so writing the catalogue's own figure
          // keeps the ledger describing what is standing there, and `permanent`
          // below is what tells a dashboard the difference. The outright price is
          // deliberately NOT stored: it is spent, gone, and re-derivable from the
          // stock whenever it is needed.
          stake: def.seedCost,
          yieldQuantity: baseYield,
          startedAt: now,
          // Snapshotted here for good, the same as the sow path: the bed's
          // growth multiplier is baked into the crop's `growDays` once and never
          // re-derived at collection.
          ...cropStart(profile.id, stock, def.durationMs, soilAssignment.growthMultiplier, false, now, buyDay, true),
          lastFedAt: def.hungerMs === null ? null : now,
          // Dry seed until watered, same as the sow path.
          lastWateredAt: null,
          permanent: true,
          soilSlot: soilAssignment.slot,
        });
        break;
      } catch (error) {
        if (!(error instanceof SoilSlotConflictError)) throw error;
        if (attempt >= 2) {
          // Three straight losses to a racing sow, not "nothing tilled" --
          // the gate above already confirmed a free bed existed. Refusing
          // here, instead of falling onto the wrapping rank-hash fallback,
          // is what keeps a crop from ever landing on a tile another one
          // already owns.
          throw new StackAcresRequestError(
            `${def.label}'s bed was just taken by another purchase. Try again.`,
            409,
            { round: await snapshots(profile.id, now) },
          );
        }
        soilAssignment = await assignSoilSlot(profile.id, stock, false, null);
        // The race took the last free bed: refuse (the catch below refunds) rather than plant in the grass.
        if (isStackAcresCrop(stock) && soilAssignment.slot === null) {
          throw new StackAcresRequestError(`${def.label}'s bed was just taken by another purchase. Try again.`, 409, {
            round: await snapshots(profile.id, now),
          });
        }
      }
    }
  } catch (error) {
    // The database refused (the trigger's own cap/ceiling race) or threw for
    // any other reason, and nothing came into existence, so the player must
    // not have paid for it.
    await refundGold(profile.id, price);
    throw error;
  }

  await spendSoilEnrichment(profile.id, soilAssignment.slot, soilAssignment.enriched);
  // A water source under the new crop waters it from the start.
  await waterIrrigatedCrops(profile.id, now);
  return view(debited, now);
}

/**
 * Sows one cycle of a crop or an animal, with Gold.
 *
 * A SINK, and the cheapest way into the farm: the seed price is a fiftieth of
 * what the same tier costs outright (see STACKACRES_SEED_MULTIPLE_TO_OWN),
 * and it buys exactly one harvest rather than an animal that keeps going.
 *
 * The yield and readiness written here are snapshots (rule 3): the catalogue
 * is read exactly once, now, and never again for this unit.
 */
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
  requireOpenStockSector(land.sectors, stock, `${def.label}s`);
  // The Farmstead itself is a HOME sector -- always open -- so
  // `requireOpenSector` above passes trivially for every crop (they are all
  // zoned there since the 2026-09-08 district merge; see stockZone's own
  // header). There is no second gate behind it any more: the Crop Fields
  // stopped being land you buy and became land you break yourself
  // (`placeStackAcresSoilTile`), so the only thing a crop out there needs is
  // a bed to go in, and a bed out there is itself the proof the ground was
  // cleared.

  if (inGreenhouse && !isGreenhouseStock(stock)) {
    throw new StackAcresRequestError("The Greenhouse only houses crops.", 400, {
      round: await snapshots(profile.id, now),
    });
  }

  // The caps are what bound this faucet; see lib/stackacres/catalogue.ts.
  // Checked here for a clean 409, enforced for real by the advisory-locked
  // trigger in the migration, which two racing requests cannot squeeze past.
  const [occupied, cap, greenhouseStands, greenhouseOccupied] = await Promise.all([
    countOccupiedStackAcresUnits(profile.id, stock),
    capacityFor(profile.id, stock),
    inGreenhouse ? readStackAcresGreenhouse(profile.id) : Promise.resolve(null),
    inGreenhouse ? countGreenhouseStackAcresUnits(profile.id) : Promise.resolve(0),
  ]);
  if (occupied >= cap) {
    throw new StackAcresRequestError(
      isMarketLivestock(stock)
        ? `You already have ${cap} ${def.label.toLowerCase()}s. Sell one at the sale barn first.`
        : `You already have ${cap} ${def.label}${cap === 1 ? "" : "s"} going. Collect from or clear one first, or expand capacity.`,
      409,
      { round: await snapshots(profile.id, now) },
    );
  }
  if (inGreenhouse && greenhouseStands === null) {
    throw new StackAcresRequestError("Build the Greenhouse first.", 409, {
      round: await snapshots(profile.id, now),
    });
  }
  if (inGreenhouse && greenhouseOccupied >= GREENHOUSE_SLOT_CAP) {
    throw new StackAcresRequestError(
      `The Greenhouse is full: ${greenhouseOccupied} of ${GREENHOUSE_SLOT_CAP} slots already growing.`,
      409,
      { round: await snapshots(profile.id, now) },
    );
  }

  // Rule 1: the seed is paid for first -- but crops and livestock pay in two
  // different currencies now. Livestock still spends Gold straight out of
  // the purse, unchanged: there is no "hen seed" bought ahead of time. A crop
  // spends one seed off the shelf instead -- the Gold for it already left at
  // Cora's stall (buyStackAcresSeed), so charging Gold again here would be a
  // second debit for the same seed. Either way a null/refusal here means
  // nothing was sown.
  const baseYield = baseYieldQuantity(stock);
  let debited: PlayerProfile | null;
  if (isLivestock(stock)) {
    debited = await spendGoldByProfile(profile.id, def.seedCost);
    if (!debited) {
      throw new StackAcresRequestError(
        isMarketLivestock(stock)
          ? `A ${STACKACRES_MARKET_ANIMALS[stock].feederLabel.toLowerCase()} costs ${def.seedCost.toLocaleString()} Gold.`
          : `${def.label} seed costs ${def.seedCost.toLocaleString()} Gold.`,
        400,
        { round: await snapshots(profile.id, now) },
      );
    }
  } else {
    // Checked here for the clean refusal and its order; the seed itself is taken inside the sow
    // transaction below (`sowStackAcresCrop`), so a refused sow never spends it.
    if (((await readStackAcresSeedStock(profile.id))[stock] ?? 0) < 1) {
      throw new StackAcresRequestError(
        `You have no ${def.label} seeds. ${SEED_SELLER_NAME} sells them at ${SEED_SELLER_WHERE}.`,
        400,
        { round: await snapshots(profile.id, now) },
      );
    }
    debited = profile;
  }

  // Which bed this crop is going into, and what that bed does for it.
  //
  // OPEN-AIR CROPS ONLY. Livestock never stands on a bed (`cropSpot` never
  // ran for one), and a Greenhouse crop stands on the glasshouse's own
  // sub-grid instead, so both keep a null slot and the plain multiplier. The
  // two effects do not stack for the additional reason that they would
  // otherwise multiply into a cycle far shorter than either was tuned for.
  let soilAssignment = await assignSoilSlot(profile.id, stock, inGreenhouse, tile, exactTile);

  // A crop needs a bed under it (2026-09-09). `assignSoilSlot` answers
  // `slot: null` for "this farm has no free bed anywhere" -- it used to sow
  // regardless, onto the hash-scatter fallback, which put vegetables in the
  // grass with nothing tilled. That is a refusal now, not a fallback: the
  // seed already spent above comes back, exactly as the insert failing
  // below would return it. OPEN-AIR CROPS ONLY, same as the assignment
  // itself -- a Greenhouse crop stands on the glasshouse's own sub-grid and
  // `assignSoilSlot` always says null for it, so gating on that alone would
  // refuse every Greenhouse sow; livestock never has a bed to need.
  if (!inGreenhouse && isStackAcresCrop(stock) && soilAssignment.slot === null) {
    throw new StackAcresRequestError(
      `${def.label} needs a bed to go into. Hoe a bed on the grass by the house first.`,
      409,
      { round: await snapshots(profile.id, now) },
    );
  }

  try {
    // `assignSoilSlot` only reads; a second sow can read the same free slot
    // before this insert lands, and the database's own partial unique index
    // on (profile_id, soil_slot) is what actually catches that -- surfaced
    // here as `SoilSlotConflictError`. Re-picking a slot and trying again a
    // couple of times resolves an honest race; past that, the third loss
    // still sows onto the wrapping rank-hash path (slot: null) rather than
    // fail a purchase over pure contention -- the farm demonstrably HAD a
    // free bed (the gate above passed), it just lost it to a racing sow, and
    // that is not the "nothing tilled" case the gate refuses.
    for (let attempt = 0; ; attempt += 1) {
      // Snapshotted at stocking, never re-derived at collection -- the same
      // rule `yieldQuantity`/`stake` already follow. Outside the Greenhouse
      // (or for a stock kind it does not accept) the greenhouse term is
      // exactly `def.durationMs`, unchanged.
      //
      // The soil term is snapshotted by the same act of writing `ready_at`:
      // once the row carries an absolute instant, retuning
      // `ENRICHED_GROWTH_MULTIPLIER` cannot reach back and change
      // what an already-growing crop returns -- the rule the Ante Up wager
      // ladders and `GREENHOUSE_GROWTH_MULTIPLIER` both state for themselves.
      // Rounded once, at the end, so the two multipliers cannot each round.
      try {
        const entry = {
          stock,
          stake: def.seedCost,
          yieldQuantity: baseYield,
          startedAt: now,
          ...cropStart(profile.id, stock, def.durationMs, soilAssignment.growthMultiplier, inGreenhouse, now, sowDay),
          // An animal counts as fed the moment it arrives; a crop never eats.
          lastFedAt: def.hungerMs === null ? null : now,
          // A crop goes in as dry seed and starts growing once it is watered.
          lastWateredAt: null,
          permanent: false,
          housedIn: inGreenhouse ? ("greenhouse" as const) : null,
          soilSlot: soilAssignment.slot,
        };
        if (isStackAcresCrop(stock)) {
          // Seed, unit, the bed's enrichment and the revision commit together or not at all.
          const sown = await sowStackAcresCrop(profile.id, entry, soilAssignment.enriched ? soilAssignment.slot : null);
          if (sown.kind === "no-seed") {
            throw new StackAcresRequestError(
              `You have no ${def.label} seeds. ${SEED_SELLER_NAME} sells them at ${SEED_SELLER_WHERE}.`,
              400,
              { round: await snapshots(profile.id, now) },
            );
          }
          if (sown.kind === "slot-taken") throw new SoilSlotConflictError();
          adoptCommittedRevision(sown.revision);
        } else {
          await createStackAcresUnit(profile.id, entry);
        }
        break;
      } catch (error) {
        if (!(error instanceof SoilSlotConflictError)) throw error;
        if (exactTile || attempt >= 2) {
          // Same refusal `buyStackAcresStock` makes on the identical race:
          // three losses in a row means another sow keeps taking the free
          // bed out from under this one, not that there was never a bed.
          // Refusing here is what keeps this crop from ever sharing a tile
          // with the one that won it.
          throw new StackAcresRequestError(
            `${def.label}'s bed was just taken by another sow. Try again.`,
            409,
            { round: await snapshots(profile.id, now) },
          );
        }
        soilAssignment = await assignSoilSlot(profile.id, stock, inGreenhouse, tile, exactTile);
        // The race took the last free bed: refuse (the catch below refunds the seed) rather than plant in the grass.
        if (!inGreenhouse && isStackAcresCrop(stock) && soilAssignment.slot === null) {
          throw new StackAcresRequestError(`${def.label}'s bed was just taken by another sow. Try again.`, 409, {
            round: await snapshots(profile.id, now),
          });
        }
      }
    }
  } catch (error) {
    // The database refused outright -- the trigger raising on a cap race or a
    // ceiling desync arrives HERE as a throw -- and nothing came into
    // existence, so the player must not have paid for it. Livestock paid Gold
    // above, so that comes back. A crop's seed is only taken inside the sow
    // transaction, which rolled back whole, so there is nothing to return.
    if (isLivestock(stock)) await refundGold(profile.id, def.seedCost);
    throw error;
  }

  // A water source under the new crop waters it from the start.
  await waterIrrigatedCrops(profile.id, now);
  return view(debited, now);
}

/**
 * Sows the same crop across a whole contiguous block of bare, same-tier beds
 * at once instead of one at a time -- the planting equivalent of
 * `waterStackAcresGroup` below. What dropping a Crop Fields gel-dock seed
 * token on a bare bed that's part of a >=2x2 block sends (`plantableTileGroup`,
 * lib/stackacres/soil.ts); a lone bed still goes through `stockStackAcres`
 * above, unchanged.
 *
 * Crops only -- livestock and the Greenhouse have no open bed lattice to
 * group over, and crops are the one stock kind with no cap to race
 * (STACKACRES_BASE_CAP is livestock-only), so this skips both the cap check
 * and the Greenhouse branch `stockStackAcres` still carries.
 *
 * Every named tile is planted only if it is STILL a real, unoccupied bed
 * right now -- same trust posture `waterStackAcresGroup` takes toward its own
 * unit-id list. Unlike a single sow, a tile that lost the race for its own
 * exact slot is skipped rather than retried onto some OTHER free bed
 * elsewhere on the farm: scattering one of a dozen requested crops off to a
 * random tile far outside the block the player just dragged over would read
 * as a bug, not a courtesy. Running out of seed partway stops the batch
 * early (same as the watering can running dry); planting nowhere at all,
 * because every tile in the block filled in the meantime, is the only real
 * refusal.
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
  requireOpenSector(land.sectors, zone, `${def.label}s`);
  // No Crop Fields gate here either -- see `stockStackAcres`. A row of beds
  // is a row of ground this farm already broke.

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
    // A client sending the same tile twice (or a group larger than what its
    // own flood fill actually found) must not cost two seeds for one bed.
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
      // An unexpected DB error, not just a lost race for this one bed --
      // stop rather than keep hammering it, but keep whatever already
      // landed (same posture `waterStackAcresGroup` takes on its own
      // mid-batch throw).
      if (plantedCount === 0) throw error;
      break;
    }
    // Out of seed: the batch stops, as the watering can does when it runs dry.
    if (sown.kind === "no-seed") break;
    // Lost the race for this exact tile to something else -- move on
    // rather than retry it onto a different bed (see this function's own
    // header on why).
    if (sown.kind === "slot-taken") continue;
    adoptCommittedRevision(sown.revision);
    takenSlots.add(slot);
    plantedCount += 1;
  }

  if (plantedCount === 0) {
    throw new StackAcresRequestError(
      `${def.label}'s bed just filled. Try tapping bare ground again.`,
      409,
      { round: await snapshots(profile.id, now) },
    );
  }

  await waterIrrigatedCrops(profile.id, now);
  return view(profile, now);
}

/**
 * Sends bought stock away. NO REFUND, and the UI has to say so before it asks
 * -- see STACKACRES_RETIRE_REFUND.
 *
 * This is not an undo. It exists because permanent stock holds its slot
 * forever and three permanent cattle fill the cattle cap: without a way out,
 * buying three would lock a player out of ever keeping anything else and the
 * prize would be a trap. Refunding would make owning stock somewhere to park
 * Gold and take it back out again, which is the one shape this subsystem is
 * built not to have.
 */
export async function retireStackAcresStock(
  token: string,
  unitIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  const unitId = parseUnitId(unitIdInput);
  const profile = await ensureProfile(token);

  const unit = await getStackAcresUnit(profile.id, unitId);
  if (!unit || !unit.permanent) {
    throw new StackAcresRequestError("There is nothing here to retire.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  const retired = await retireStackAcresUnit(unit);
  if (!retired) {
    throw new StackAcresRequestError("That moved on.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  return view(profile, now);
}

/** Buys shipments of feed. Pure sink: Gold out, servings in.
 *
 * Bulk, same as `buyStackAcresSeed`: a `quantity` up to
 * STACKACRES_FEED_SHIPMENTS_PER_PURCHASE moves in one request instead of one
 * shipment per click, so a player mashing Buy no longer races the server's
 * own round trip and gets back fewer shipments than presses. */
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

  // The shelf greys this row out, and that is presentation; this is the
  // check. `itemId` came off the wire, so a request naming the Bulk Shipment
  // from a farm that has never seen the Fold reaches exactly here and stops.
  await requireUnlockedShopEntry(item, profile.id, now);

  // Town Favor discount -- see upgradeStackAcresTool's identical comment
  // and lib/stackacres/influence-tiers.ts.
  const unitPrice = applyInfluenceDiscount(item.cost, await readStackAcresInfluence(profile.id));
  const price = unitPrice * quantity;

  // Rule 1: the Gold leaves before the servings land.
  const debited = await spendGoldByProfile(profile.id, price);
  if (!debited) {
    throw new StackAcresRequestError(
      `${quantity} x ${item.label} costs ${price.toLocaleString()} Gold.`,
      400,
    );
  }

  try {
    await adjustStackAcresFeed(profile.id, item.servings * quantity);
  } catch (error) {
    await refundGold(profile.id, price);
    throw error;
  }

  await recordStoryEvents(profile.id, [{ kind: "feed-bought", servings: item.servings * quantity }], now);
  return view(debited, now);
}

/**
 * What feeding a unit right now pushes its readyAt to, and whether that write
 * also needs to catch the row's startedAt up to a fast-forwarded spoil cycle.
 * Shared by `feedStackAcres` and `feedStackAcresPen` so both feeding paths
 * compute this exactly the same way.
 *
 * Seeded from `effectiveStackAcresCycle` rather than the row's raw fields, so
 * a `spoils` unit (the Hen Coop) that spoiled one or more cycles unfed feeds
 * its CURRENT, already-voided-through cycle -- never the stale one -- and
 * `newStartedAt` comes back non-null only when there was a cycle to catch up,
 * which is exactly when the write needs to persist it. For every other row
 * `effectiveStackAcresCycle` is the identity, so this is byte-for-byte the
 * same push it always computed.
 */
function feedPushFor(
  unit: StoredStackAcresUnit,
  now: Date,
  comfort = 1,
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

/**
 * Feeds a hungry animal, spending one serving.
 *
 * A hungry unit's clock is frozen, and this is where that is actually made
 * true: ready_at moves forward by however long the animal spent waiting, so
 * the time it was neglected is not silently credited as work. The yield is
 * untouched -- neglect costs you time, never Gold.
 *
 * THE ONE EXCEPTION: a `spoils` unit (the Hen Coop) that is still hungry at
 * its own readyAt voids that cycle instead of freezing it -- see `spoils` in
 * lib/stackacres/catalogue.ts. `feedPushFor` already fast-forwards past any
 * such voided cycles, and this is also where that catch-up gets written back
 * to the row, so the stored clock does not stay stale after the player who
 * fed it moves on.
 */
/**
 * Spends one serving for `stock`, from the first place in `servingOrder` that has one: feed made for
 * the animal, then the bought Feed Sack, then (hens only) the Wheat, Lettuce and Cabbage the farm grows
 * for the mill and the kitchen. Returns where it came from, or null when there was none. `planServings`
 * in lib/stackacres/feeding.ts is the same rule, which the client predicts with.
 */
async function spendServing(profileId: string, stock: StackAcresStock): Promise<ServingSource | null> {
  for (const source of servingOrder(stock)) {
    const left = source === "feed"
      ? await adjustStackAcresFeed(profileId, -1)
      : await adjustStackAcresInventory(profileId, source, -1);
    if (left !== null) return source;
  }
  return null;
}

/** Hands a serving back to wherever `spendServing` took it from. */
async function refundServing(profileId: string, source: ServingSource): Promise<void> {
  if (source === "feed") {
    await adjustStackAcresFeed(profileId, 1).catch(() => null);
  } else {
    await adjustStackAcresInventory(profileId, source, 1).catch(() => null);
  }
}

/** Sheep and cattle use one Straw as bedding each time their hunger cycle is
 * reset. Coop construction consumes the bedding Straw once. */
async function spendBedding(profileId: string, stock: StackAcresStock): Promise<boolean> {
  return !requiresBedding(stock) || (await adjustStackAcresInventory(profileId, "straw", -1)) !== null;
}

async function refundBedding(profileId: string, stock: StackAcresStock): Promise<void> {
  if (requiresBedding(stock)) await adjustStackAcresInventory(profileId, "straw", 1).catch(() => null);
}

/**
 * The Feed Silo's lazy settlement: feeds every animal that went hungry, as of
 * the moment it went hungry, from the barn (lib/stackacres/feed-silo.ts).
 * Runs only inside writes (`workStackAcres`, `harvestStackAcres`), never in a
 * read. Returns how many servings it handed out.
 *
 * Today's allowance is claimed on the Silo row first, under its version
 * guard, so two requests cannot both spend it. Each serving then leaves the
 * barn before the unit write that uses it, and a lost unit write refunds its
 * servings. Unused allowance is handed back at the end.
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
    let beddingSpent = 0;
    for (const source of feeding.sources) {
      if (!(await spendBedding(profileId, unit.stock))) break;
      const left =
        source === "feed"
          ? await adjustStackAcresFeed(profileId, -1)
          : await adjustStackAcresInventory(profileId, source, -1);
      if (left === null) {
        await refundBedding(profileId, unit.stock);
        break;
      }
      spent.push(source);
      beddingSpent += 1;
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
      for (const source of spent) await refundServing(profileId, source);
      for (let i = 0; i < beddingSpent; i += 1) await refundBedding(profileId, unit.stock);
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

const NEEDS_BEDDING = "You need Straw bedding before this animal can eat.";
const OUT_OF_FEED = "You are out of feed. Buy a shipment first.";

/** What a feeding tells the player, when a serving earned extra eggs. */
function fedResult(sources: readonly ServingSource[]): Pick<StackAcresActionResult, "fed"> {
  const toast = feedingToast(sources);
  return toast ? { fed: { toast } } : {};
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
    throw new StackAcresRequestError("Nothing here eats.", 404, {
      round: await snapshots(profile.id, now),
    });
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

  // Only an animal whose last meal has worn off eats. Without this a full hen
  // could be fed Spinach over and over, each serving adding an egg. Checked
  // on the stored row, not the spoil-adjusted cycle, so a long-unfed hen can
  // still be fed to restart it.
  const hungryAt = hungryAtFor(unit, comfort);
  if (hungryAt === null) {
    throw new StackAcresRequestError("Nothing here eats.", 404, {
      round: await snapshots(profile.id, now),
    });
  }
  if (Date.parse(hungryAt) > now.getTime()) {
    throw new StackAcresRequestError("Not hungry yet.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  const { pushed, newStartedAt } = feedPushFor(unit, now, comfort);

  // Rule 1 again, in servings rather than Gold: the feed is spent before the
  // write it pays for. Null is "not enough", which reads exactly like a lost
  // race because it is one.
  const beddingSpent = await spendBedding(profile.id, unit.stock);
  if (!beddingSpent) {
    throw new StackAcresRequestError(NEEDS_BEDDING, 400, {
      round: await snapshots(profile.id, now),
    });
  }
  const source = await spendServing(profile.id, unit.stock);
  if (source === null) {
    await refundBedding(profile.id, unit.stock);
    throw new StackAcresRequestError(OUT_OF_FEED, 400, {
      round: await snapshots(profile.id, now),
    });
  }

  // Extra eggs for a hen, extra weight for a hog or steer (capped). Worked
  // out against the row it is written to, so a retry on a fresher row
  // re-checks the cap.
  let fed: StoredStackAcresUnit | null;
  try {
    fed = await feedStackAcresUnit(unit, now, pushed, newStartedAt, servingBonus(unit.stock, source, unit.feedBonus));
    // Same version-guard retry as feedStackAcresPen below, and for the same
    // reason: a miss here almost always means this function's own read at
    // the top went stale for this one unit (irrigation/auto-feed tick, or an
    // overlapping request on the same animal), not a real refusal. Without
    // it, the optimistic patch already showing "fed" on screen gets rolled
    // back a beat later purely because of a read that was a hair too old --
    // the flicker back to hungry the player sees is this exact gap.
    if (!fed) {
      const freshUnit = await getStackAcresUnit(profile.id, unit.id);
      if (freshUnit && freshUnit.status === "working" && isStackAcresUnitHungry(freshUnit, now, comfort)) {
        const retryPush = feedPushFor(freshUnit, now, comfort);
        fed = await feedStackAcresUnit(
          freshUnit,
          now,
          retryPush.pushed,
          retryPush.newStartedAt,
          servingBonus(freshUnit.stock, source, freshUnit.feedBonus),
        );
      }
    }
  } catch (error) {
    await refundServing(profile.id, source);
    await refundBedding(profile.id, unit.stock);
    throw error;
  }
  if (!fed) {
    await refundServing(profile.id, source);
    await refundBedding(profile.id, unit.stock);
    throw new StackAcresRequestError("That moved on.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  await Promise.all([recordStoryEvents(profile.id, [{ kind: "fed", count: 1 }], now), grantSkillXp(profile.id, "husbandry", SKILL_XP.feed)]);
  return { ...(await view(profile, now)), ...fedResult([source]) };
}

/**
 * Feeds the hungry animals in one pen, one serving each, soonest-hungry
 * first, until the pen is fed or the feed runs out. What dropping the feed
 * scoop on a pen's trough sends.
 *
 * Each serving is spent before the write it pays for and handed back if that
 * one write fails, the same order `feedStackAcres` keeps, so one animal that
 * moved on never costs the others their meal. Running out partway is not an
 * error. Only feeding nobody at all is refused.
 */
export async function feedStackAcresPen(
  token: string,
  zone: ZoneId,
  now = new Date(),
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  if (!PEN_ZONE_IDS.includes(zone)) {
    throw new StackAcresRequestError("That is not a pen.", 400, {
      round: await snapshots(profile.id, now),
    });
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
    throw new StackAcresRequestError("Nobody in this pen is hungry.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  let fedCount = 0;
  let outOfBedding = false;
  const sources: ServingSource[] = [];
  for (const unit of hungry) {
    const beddingSpent = await spendBedding(profile.id, unit.stock);
    if (!beddingSpent) {
      outOfBedding = true;
      break;
    }
    const source = await spendServing(profile.id, unit.stock);
    if (source === null) {
      await refundBedding(profile.id, unit.stock);
      break;
    }

    const { pushed, newStartedAt } = feedPushFor(unit, now, comfort);

    let fed: StoredStackAcresUnit | null;
    try {
      fed = await feedStackAcresUnit(unit, now, pushed, newStartedAt, servingBonus(unit.stock, source, unit.feedBonus));
      // See waterStackAcresGroup's matching retry for why: a version-guard
      // miss here is almost always this same drop's own top-of-function read
      // going stale for one animal in the pen, not a real refusal, and
      // without a retry it is the one that silently flashes back to hungry
      // while the rest of the pen stays fed.
      if (!fed) {
        const freshUnit = await getStackAcresUnit(profile.id, unit.id);
        if (freshUnit && isStackAcresUnitHungry(freshUnit, now, comfort)) {
          const retryPush = feedPushFor(freshUnit, now, comfort);
          fed = await feedStackAcresUnit(
            freshUnit,
            now,
            retryPush.pushed,
            retryPush.newStartedAt,
            servingBonus(freshUnit.stock, source, freshUnit.feedBonus),
          );
        }
      }
    } catch (error) {
      await refundServing(profile.id, source);
      await refundBedding(profile.id, unit.stock);
      // The animals already fed stay fed. Only throw if nothing went through.
      if (fedCount === 0) throw error;
      break;
    }
    if (!fed) {
      await refundServing(profile.id, source);
      await refundBedding(profile.id, unit.stock);
      continue;
    }
    fedCount += 1;
    sources.push(source);
  }

  if (fedCount === 0) {
    throw new StackAcresRequestError(outOfBedding ? NEEDS_BEDDING : OUT_OF_FEED, 400, {
      round: await snapshots(profile.id, now),
    });
  }
  await Promise.all([recordStoryEvents(profile.id, [{ kind: "fed", count: fedCount }], now), grantSkillXp(profile.id, "husbandry", SKILL_XP.feed * fedCount)]);
  return { ...(await view(profile, now)), ...fedResult(sources) };
}

/**
 * Ray's starter pouch of carrot seed and a few carrots from his cellar (lib/stackacres/starter-seeds.ts). No Gold moves.
 *
 * The claim comes first and is the whole guard: `adjustStackAcresSecretLedger` hands back 1 to exactly one
 * of two simultaneous requests, so a second tap never gets a second pouch. If the seed then fails to land the
 * claim is handed back so Ray can try again, the same order a purchase keeps.
 */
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

/** The secret-ledger key one of Ray's care-gift rungs is claimed under. The
 *  ledger is the free-form per-player flag counter its own migration says it
 *  is; see the barn-routine migration for why this needs no table. */
function careGiftKey(rungIndex: number): string {
  return `care_gift_rung_${rungIndex}`;
}

/**
 * Claims one care-gift rung, exactly once for the life of the farm.
 *
 * `adjustStackAcresSecretLedger` is an atomic upsert that returns the
 * POST-increment quantity, so of two requests that both try to claim the
 * same rung at the same instant, exactly one is handed back 1. That is the
 * whole guard -- no lock, no read-then-write, and no way for a second tap to
 * be given a second sack.
 */
async function claimCareGiftRung(profileId: string, rungIndex: number): Promise<boolean> {
  const claimed = await adjustStackAcresSecretLedger(profileId, careGiftKey(rungIndex), 1);
  return claimed === 1;
}

/** Which of Ray's care-gift rungs this farm has already been handed. */
async function claimedCareGiftRungs(profileId: string): Promise<number[]> {
  const held = await Promise.all(
    CARE_GIFT_LADDER.map((_rung, index) =>
      readStackAcresSecretLedgerQty(profileId, careGiftKey(index)),
    ),
  );
  return held.flatMap((quantity, index) => (quantity > 0 ? [index] : []));
}

/**
 * Tends one animal: the barn routine's daily interaction (lib/stackacres/barn.ts).
 *
 * WHERE GOLD ENTERS: nowhere. WHERE GOLD LEAVES: nowhere. This is the
 * direction doc's "never charge Gold per basic action" taken literally --
 * tending costs no Gold, no feed and no energy, and it is the only action on
 * the farm that spends nothing at all. What it pays is extra PRODUCE on the
 * batch the animal is already growing, capped at CARE_BONUS_CAP for the
 * cycle, which reaches Gold only through a sale.
 *
 * IT MOVES NO CLOCK. Not `ready_at`, not `last_fed_at`. A tend cannot make
 * an animal ready sooner, cannot un-starve it and cannot be used in place of
 * feeding it -- which is what keeps it from being a second, free feed
 * button.
 *
 * ONE PER ANIMAL PER UTC DAY, and the guard that actually enforces that is
 * in the UPDATE's own where clause (`careStackAcresUnit`), not this
 * function's check. The check here exists to give the second tap a sentence
 * rather than a lost race.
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
    throw new StackAcresRequestError("There is nobody here to look after.", 404, {
      round: await snapshots(profile.id, now),
    });
  }

  const stored: AnimalCare = {
    caredOn: unit.caredOn ?? null,
    careStreak: unit.careStreak ?? 0,
    careBonus: unit.careBonus ?? 0,
  };
  const name = await animalNameOf(profile.id, unit);
  if (hasCaredToday(stored, today)) {
    throw new StackAcresRequestError(
      `${name} has already had your time today.`,
      409,
      { round: await snapshots(profile.id, now) },
    );
  }

  const next = applyCare(stored, today);
  const tended = await careStackAcresUnit(unit, next);
  if (!tended) {
    // Either a version race or the day guard firing on a duplicate that beat
    // the check above. Both mean the same thing to the player, and neither
    // spent anything, so there is nothing to refund.
    throw new StackAcresRequestError(
      `${name} has already had your time today.`,
      409,
      { round: await snapshots(profile.id, now) },
    );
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
  const debited = await spendGoldByProfile(profile.id, price);
  if (!debited) {
    throw new StackAcresRequestError(`Pairing them costs ${price.toLocaleString()} Gold.`, 400, { round: await snapshots(profile.id, now) });
  }
  let paired = false;
  try {
    paired = await pairStackAcresAnimals(profile.id, unitId, withId, LIVES[a.stock].carryDays, yearOf(growDay));
  } catch (error) {
    // A lost answer may have landed. The book says which, and only a pairing that is not there is refunded.
    paired = (await readHerd(profile.id))?.animals.find((animal) => animal.unitId === unitId)?.expecting?.withId === withId;
    if (!paired) {
      await refundGold(profile.id, price);
      throw error;
    }
  }
  if (!paired) {
    await refundGold(profile.id, price);
    throw new StackAcresRequestError("That moved on.", 409, { round: await snapshots(profile.id, now) });
  }
  return { ...(await view(debited, now)), paired: { unitId, withId, names: [nameOf(a), nameOf(b)], days: LIVES[a.stock].carryDays } };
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

/** Manual watering is a small positive interaction, not just a penalty
 * avoided. Each real hand-water adds at most one produce unit to this crop's
 * current cycle, capped with the same hard ceiling as animal care. Automatic
 * irrigation and the hired hand pass the stored value through unchanged. */
function manualWaterCareBonus(row: StoredStackAcresUnit): number {
  return isStackAcresCrop(row.stock)
    ? Math.min(CARE_BONUS_CAP, (row.careBonus ?? 0) + 1)
    : row.careBonus ?? 0;
}

export async function waterStackAcres(
  token: string,
  unitIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  const unitId = parseUnitId(unitIdInput);
  const profile = await ensureProfile(token);
  const capacity = waterCapacity(await readStackAcresEquipment(profile.id));

  const unit = await getStackAcresUnit(profile.id, unitId);
  if (!unit || unit.status !== "working") {
    throw new StackAcresRequestError("Nothing here to water.", 404, {
      round: await snapshots(profile.id, now),
    });
  }

  if (!STACKACRES_CATALOGUE[unit.stock].needsWater) {
    throw new StackAcresRequestError("That does not grow in soil.", 400, {
      round: await snapshots(profile.id, now),
    });
  }
  // Wet ground is a NO-OP, not a refusal, and the distinction matters on a
  // phone. `withLocalClock` decides dryness from the device's own clock, so a
  // handset running a few minutes fast paints a faded crop with a Water button
  // over ground the server still calls wet -- and an error banner for pressing
  // the button the app just drew is a bug the player cannot act on.
  //
  // Returning early rather than watering is what keeps the guard: nothing is
  // written, so the thirst clock is not reset and there is no free top-up to
  // farm. No water is spent on this path either. A crop a water source
  // waters is never dry, so watering it is the same no-op.
  const rows = await listStackAcresUnits(profile.id);
  const irrigated = await irrigatedUnitIdsFor(profile.id, rows);
  const day = await farmGrowDay(profile.id, now);
  if (!isStackAcresUnitDry(unit, day, irrigated.has(unit.id))) return view(profile, now);

  const remaining = await adjustStackAcresWater(profile.id, -1, capacity);
  if (remaining === null) {
    throw new StackAcresRequestError("Your watering can is empty. Fill it at the well.", 400, {
      round: await snapshots(profile.id, now),
    });
  }

  let watered: StoredStackAcresUnit | null;
  try {
    watered = await waterStackAcresUnit(unit, now, waterClockFor(unit, day), manualWaterCareBonus(unit));
    // Same version-guard retry as waterStackAcresGroup below, and for the
    // same reason: a miss here almost always means this function's own read
    // at the top went stale for this one unit (irrigation's auto-water tick,
    // or an overlapping request on the same crop), not a real refusal.
    // Without it, the optimistic patch already painted watered on screen
    // gets rolled back a beat later purely because of a read that was a
    // hair too old -- that round trip back to thirsty is the flicker.
    if (!watered) {
      const fresh = await getStackAcresUnit(profile.id, unit.id);
      if (
        fresh &&
        fresh.status === "working" &&
        STACKACRES_CATALOGUE[fresh.stock].needsWater &&
        isStackAcresUnitDry(fresh, day, irrigated.has(fresh.id))
      ) {
        watered = await waterStackAcresUnit(fresh, now, waterClockFor(fresh, day), manualWaterCareBonus(fresh));
      }
    }
  } catch (error) {
    await adjustStackAcresWater(profile.id, 1, capacity).catch(() => null);
    throw error;
  }
  if (!watered) {
    await adjustStackAcresWater(profile.id, 1, capacity).catch(() => null);
    throw new StackAcresRequestError("That moved on.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  await Promise.all([recordStoryEvents(profile.id, [{ kind: "watered", count: 1 }], now), grantSkillXp(profile.id, "farming", SKILL_XP.water)]);
  return view(profile, now);
}

/**
 * Waters every named unit that is still dry at write time, one serving each,
 * stopping early once the can runs dry -- the mirror of `feedStackAcresPen`
 * on the crop track. What dropping the water can on a >=2x2 block of thirsty
 * crops sends; a lone tile still goes through `waterStackAcres` above.
 *
 * The group is never trusted as a shape -- it is only how the client decided
 * to ask. Each named id is watered only if it is still dry right now, same
 * posture `harvestStackAcres`'s named set takes toward its own list. Running
 * out partway, or a few names having moved on, is not an error; watering
 * nobody at all is.
 */
export async function waterStackAcresGroup(
  token: string,
  unitIdsInput: readonly string[],
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const capacity = waterCapacity(await readStackAcresEquipment(profile.id));
  const named = new Set(unitIdsInput.map((id) => parseUnitId(id)));

  const rows = await listStackAcresUnits(profile.id);
  const irrigated = await irrigatedUnitIdsFor(profile.id, rows);
  const day = await farmGrowDay(profile.id, now);
  const dry = rows.filter(
    (row) =>
      named.has(row.id) &&
      row.status === "working" &&
      STACKACRES_CATALOGUE[row.stock].needsWater &&
      isStackAcresUnitDry(row, day, irrigated.has(row.id)),
  );
  if (dry.length === 0) {
    throw new StackAcresRequestError("Nothing here to water.", 404, {
      round: await snapshots(profile.id, now),
    });
  }

  let wateredCount = 0;
  for (const unit of dry) {
    const remaining = await adjustStackAcresWater(profile.id, -1, capacity);
    if (remaining === null) break;

    let watered: StoredStackAcresUnit | null;
    try {
      watered = await waterStackAcresUnit(unit, now, waterClockFor(unit, day), manualWaterCareBonus(unit));
      // A version-guard miss here almost always means THIS SAME drop's own
      // read at the top of the function is a beat stale for this one unit --
      // a second in-flight action on the same crop (irrigation's own auto-
      // water stamp, or an overlapping tap) landed in the gap between that
      // read and this write. Without a retry the unit is silently dropped
      // from an otherwise-successful group response: the player sees every
      // OTHER tile in the drop stay watered and this one alone flash back to
      // thirsty a moment later, which reads as random and unfixable. One
      // fresh re-read and a second attempt closes that window; if the row
      // has moved on for a real reason (already watered, harvested, etc.)
      // the retry's own dryness check below skips it same as before.
      if (!watered) {
        const fresh = await getStackAcresUnit(profile.id, unit.id);
        if (
          fresh &&
          fresh.status === "working" &&
          STACKACRES_CATALOGUE[fresh.stock].needsWater &&
          isStackAcresUnitDry(fresh, day, irrigated.has(fresh.id))
        ) {
          watered = await waterStackAcresUnit(fresh, now, waterClockFor(fresh, day), manualWaterCareBonus(fresh));
        }
      }
    } catch (error) {
      await adjustStackAcresWater(profile.id, 1, capacity).catch(() => null);
      // Whatever already went through stays watered. Only throw if nothing did.
      if (wateredCount === 0) throw error;
      break;
    }
    if (!watered) {
      await adjustStackAcresWater(profile.id, 1, capacity).catch(() => null);
      continue;
    }
    wateredCount += 1;
  }

  if (wateredCount === 0) {
    throw new StackAcresRequestError("Your watering can is empty. Fill it at the well.", 400, {
      round: await snapshots(profile.id, now),
    });
  }
  await Promise.all([recordStoryEvents(profile.id, [{ kind: "watered", count: wateredCount }], now), grantSkillXp(profile.id, "farming", SKILL_XP.water * wateredCount)]);
  return view(profile, now);
}

/** Fills the watering can at the well. Free, and a no-op on a full can. */
export async function drawStackAcresWater(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await fillStackAcresWater(profile.id, waterCapacity(await readStackAcresEquipment(profile.id)));
  return view(profile, now);
}

/** Tries at moving energy before giving up on a busy row. */
const ENERGY_WRITE_ATTEMPTS = 5;

/** What the player is told when every try lost to another swing. */
const ENERGY_BUSY = "Catch your breath and try that again.";

/**
 * A short random wait before trying the energy write again. Swings that
 * arrive together would otherwise retry together and collide again.
 */
function energyRetryPause(attempt: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, Math.random() * 10 * 2 ** attempt));
}

/**
 * Moves energy by `delta` with a version-guarded write, retrying after a
 * short random wait when another write lands in between. Returns null when a
 * spend would go below zero. Swings, casts and stalks spend energy, and a
 * swing that misses gets it back through here too.
 */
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
  throw new StackAcresRequestError(ENERGY_BUSY, 409, { round: await snapshots(profileId, now) });
}

/**
 * Fills energy to full, as a night's sleep does. Same version-guarded retry as
 * `moveStackAcresEnergy`, but it writes a level instead of a delta, so a swing
 * landing in between is simply overwritten by the rested level.
 */
async function restStackAcresEnergy(profileId: string, now: Date): Promise<StackAcresEnergyAnchor> {
  for (let attempt = 0; attempt < ENERGY_WRITE_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await energyRetryPause(attempt);
    const stored = await readStackAcresEnergy(profileId);
    const next = restedEnergy(now);
    if (await writeStackAcresEnergy(profileId, stored?.version ?? 0, next)) return next;
  }
  throw new StackAcresRequestError(ENERGY_BUSY, 409, { round: await snapshots(profileId, now) });
}

/**
 * A completed cast at the dock. Which fish it lands is decided HERE, never
 * by the client -- the drag-in/wait/drag-out gesture only decides when a
 * cast is complete, same separation `harvestStackAcres` keeps between "the
 * tap happened" and "here is what it was worth".
 *
 * A cast costs FISHING_CAST_ENERGY. The energy is spent before the fish is
 * credited and handed back if that credit fails, the same order Gold keeps.
 * A baited cast spends one Radish the same way, right after the energy, and
 * lands from better odds (`BAIT_FISH_WEIGHTS` in lib/stackacres/fishing.ts).
 *
 * `cast` is the power bar the throw was let go on, 0 to 1. It sets how far out
 * the float landed and so the odds (`castTier`); the route checks its range.
 * Like the gauge's "landed", it is the player's own skill reported by the
 * client, and the worst it can buy is a mid cast's better cousin, never a
 * fish the energy was not spent on.
 */
export async function catchStackAcresFish(
  token: string,
  bait: boolean,
  cast: number,
  now = new Date(),
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  const castEnergy = await fitnessDrain(profile.id, FISHING_CAST_ENERGY);
  const spent = await moveStackAcresEnergy(profile.id, -castEnergy, now);
  if (!spent) {
    throw new StackAcresRequestError(TOO_TIRED_TO_FISH, 409, {
      round: await snapshots(profile.id, now),
    });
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
      throw new StackAcresRequestError("You have no radishes for bait.", 409, {
        round: await snapshots(profile.id, now),
      });
    }
  }
  const species: FishSpecies = pickCaughtFish(secureRandom, bait, castTier(cast));
  try {
    await adjustStackAcresInventory(profile.id, species, 1);
  } catch (error) {
    if (bait) await adjustStackAcresInventory(profile.id, FISHING_BAIT_ITEM, 1).catch(() => null);
    await refundEnergy();
    throw error;
  }
  await Promise.all([recordStoryEvents(profile.id, [{ kind: "fish-caught", species }], now), grantSkillXp(profile.id, "fishing", SKILL_XP.fish)]);
  return { ...(await view(profile, now)), fishCaught: { species } };
}

/**
 * Eats one food (energy.ts's FOOD_ITEMS) from inventory for energy. The food
 * debit and the energy credit are one transaction (`eat_homestead_food`), so
 * neither can land without the other. Refused at full energy; below that,
 * anything past the cap is lost, and the kitchen shows the real gain.
 */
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
      throw new StackAcresRequestError("You're full of energy already.", 409, {
        round: await snapshots(profile.id, now),
      });
    }
    const next = applyEnergyDelta(stored, FOOD_ENERGY[item], now);
    if (!next) break;
    const eaten = await eatStackAcresFoodRow(profile.id, item, stored?.version ?? 0, next);
    if (eaten === "eaten") return view(profile, now);
    if (eaten === "no-food") {
      throw new StackAcresRequestError(`You don't have any ${MACHINE_ITEM_CATALOGUE[item].label} to eat.`, 409, {
        round: await snapshots(profile.id, now),
      });
    }
  }
  throw new StackAcresRequestError("That moved on.", 409, { round: await snapshots(profile.id, now) });
}

/**
 * Buys a snack at the Lounge bar. The energy lands on the spot and nothing goes in the pack, so a snack can
 * never be sold back for more than it cost. Refused at full energy before any Gold is taken. Rule 1: the Gold
 * leaves first, and goes back if the energy can't be written.
 */
export async function buyStackAcresLoungeRefreshment(
  token: string,
  itemInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isLoungeSnack(itemInput)) throw new StackAcresRequestError("The barkeep doesn't serve that.", 400);
  const item = itemInput;
  const { price } = LOUNGE_SNACKS[item];
  const profile = await ensureProfile(token);
  if (energyAt(await readStackAcresEnergy(profile.id), now) >= ENERGY_MAX) {
    throw new StackAcresRequestError(LOUNGE_FULL_OF_ENERGY, 409, { round: await snapshots(profile.id, now) });
  }
  const correlation = `lounge-snack:${profile.id}:${randomUUID()}`;
  const paid = await spendGoldByProfileLedgered(profile.id, price, correlation, "stackacres_lounge_refreshment");
  if (!paid.success) throw new StackAcresRequestError(`You need ${price.toLocaleString()} Gold.`, 400, { round: await snapshots(profile.id, now) });
  try {
    await moveStackAcresEnergy(profile.id, loungeSnackEnergy(item), now);
  } catch (error) {
    await refundGoldLedgered(profile.id, price, correlation);
    throw error;
  }
  await confirmGoldSpent(correlation);
  return view(await ensureProfile(token), now);
}

/* ------------------------------------------------------------------------ */
/* The Lantern Lounge business (lib/stackacres/lounge.ts)                    */
/* ------------------------------------------------------------------------ */

/**
 * GOLD: enters when the till is emptied. Leaves as the price of the Lounge, paid before it is written as the
 * player's and given back, once, if that write doesn't land.
 */

async function requireLounge(profileId: string, now: Date): Promise<LoungeState> {
  const state = await readLounge(profileId);
  if (!state) throw new StackAcresRequestError("The Lounge isn't yours yet.", 404, { round: await snapshots(profileId, now) });
  return state;
}

/**
 * Reads the Lounge, works out the change and writes it if nothing else wrote in between, otherwise reads it
 * again, a few times. What the kitchen served since the last write is banked first, so every change banks it.
 */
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
      if (error instanceof StackAcresRequestError && !error.round) {
        throw new StackAcresRequestError(error.message, error.status, { round: await snapshots(profileId, now) });
      }
      throw error;
    }
    const next = {
      stock: changed.stock ?? effective.stock,
      till: changed.till ?? effective.till,
      collected: changed.collected ?? state.collected,
    };
    if (await write(profileId, state.version, next)) return { ...next, version: state.version + 1 };
  }
  throw new StackAcresRequestError("Something else changed in the Lounge. Try again.", 409, { round: await snapshots(profileId, now) });
}

/** Buys the Lantern Lounge from Marlowe. Rule 1: the Gold leaves first, and goes back if the Lounge can't be written. */
export async function buyStackAcresLounge(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const refuse = async (message: string, status = 409) =>
    new StackAcresRequestError(message, status, { round: await snapshots(profile.id, now) });
  if ((await readLounge(profile.id)) !== null) throw await refuse("The Lounge is already yours.");

  const correlation = `lounge-buy:${profile.id}:${randomUUID()}`;
  const paid = await spendGoldByProfileLedgered(profile.id, LOUNGE_PRICE, correlation, "stackacres_lounge_buy");
  if (!paid.success) throw await refuse(`The Lounge costs ${LOUNGE_PRICE.toLocaleString()} Gold.`, 400);
  try {
    if (!(await createLounge(profile.id, newLoungeState(now)))) {
      throw new StackAcresRequestError("The Lounge is already yours.", 409);
    }
  } catch (error) {
    await refundGoldLedgered(profile.id, LOUNGE_PRICE, correlation);
    if (error instanceof StackAcresRequestError && !error.round) throw await refuse(error.message, error.status);
    throw error;
  }
  await confirmGoldSpent(correlation);
  return view(await ensureProfile(token), now);
}

/** Puts cooked meals from the pack into the Lounge kitchen. The meals leave the pack first and go back if the stock can't be written. */
export async function stockStackAcresLounge(
  token: string,
  input: { item: string; quantity: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  if (!isLoungeMeal(input.item) || !Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw new StackAcresRequestError("Choose a meal the kitchen serves and a positive amount.", 400, { round: await snapshots(profile.id, now) });
  }
  const item = input.item;
  await requireLounge(profile.id, now);
  if ((await adjustStackAcresInventory(profile.id, item, -input.quantity)) === null) {
    throw new StackAcresRequestError("You do not have enough of that.", 400, { round: await snapshots(profile.id, now) });
  }
  try {
    await changeLounge(profile.id, now, (state) => ({ stock: { ...state.stock, [item]: (state.stock[item] ?? 0) + input.quantity } }));
  } catch (error) {
    await adjustStackAcresInventory(profile.id, item, input.quantity).catch(() => null);
    throw error;
  }
  return view(await ensureProfile(token), now);
}

/**
 * Empties the Lounge till. Rule 2: the till is emptied first, guarded on the version it was read at, and only
 * once that write has landed is the pay credited, under that version's own ledger key, so what it held is
 * paid at most once.
 */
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
  return { ...(await view(await ensureProfile(token), now)), loungePaid: pay };
}

/**
 * Sleeps in the farmhouse bed: this farm's clock jumps to the next 6 AM
 * (lib/stackacres/clock.ts) and energy is filled to full. Only from 6 PM to
 * 6 AM. Crops, animals, machines and Gold carry on exactly as they were. The
 * write is a compare-and-set on the old offset; a second sleep that loses the
 * race re-reads, finds it morning, and is refused. Energy is filled first, so
 * a failed fill leaves the clock where it was and the player can try again.
 *
 * Rain falls on both sides of the jump: today's before the clock moves, so a
 * wet day counts overnight, and the new morning's after. Once the clock has
 * moved the night is over, so a morning write that fails is logged rather
 * than thrown. Those crops stay dry until the browser asks for the rain
 * again (`settleStackAcresRain`).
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

/**
 * Lets today's rain fall on a farm that was awake when the day turned over.
 * The browser asks when it is raining and a crop outdoors is still dry; the
 * server decides whether it is really raining.
 */
export async function settleStackAcresRain(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await waterRainyCrops(profile.id, now, await farmGrowDay(profile.id, now));
  return view(profile, now);
}

/**
 * A new farm's first morning: its clock starts at 6 AM, so nobody's first
 * minutes are spent in the dark. Written once, and only for a farm that has
 * never slept and has no hired hand, since the hand's wage is paid by game
 * day and moving the clock under one could shift a payday. A farm that is
 * already started is returned as it is.
 */
export async function beginStackAcresDay(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const offset = await readStackAcresClockOffset(profile.id);
  if (offset === 0 && !(await readStackAcresHiredHand(profile.id))) {
    await writeStackAcresClockOffset(profile.id, 0, offsetAfterSleep(now.getTime(), 0), now);
  }
  return view(profile, now);
}

/* ------------------------------------------------------------------ */
/* The Deep Woods                                                      */
/* ------------------------------------------------------------------ */

function huntView(hunt: StoredHunt, gameDay: number, now: Date): HuntView {
  return {
    tagsLeft: tagsLeftIn(hunt.tags, gameWeekOf(gameDay)),
    daysLeft: daysLeftInWeek(gameDay),
    tagPrice: HUNTING_TAG_PRICE,
    perWeek: HUNTING_TAGS_PER_WEEK,
    quietMs: Math.max(0, hunt.quietUntilMs - now.getTime()),
  };
}

/** How long the woods stay quiet after the arrows go wide. */
const HUNT_SPOOKED_QUIET_MS = 60_000;
/** A stalk older than this is dropped. */
const HUNT_ATTEMPT_LIFETIME_MS = 10 * 60_000;
/** The least a stalk can take on top of the shot's own time. */
const HUNT_MIN_STALK_MS = 2_000;

const WOODS_ARE_STILL = "The woods are still. Give it a moment.";

/**
 * Buys a Hunting Tag at the Supply Store. Rule 1: the Gold leaves first, then
 * the week's count is written, guarded by its version; a write that lands
 * nothing refunds. The tag only goes on the shelf once that write is
 * confirmed, and if the shelf will not take it the Gold and the count are
 * handed back.
 */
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
    throw new StackAcresRequestError(tagLimitMessage(day), 409, { round: await snapshots(profile.id, now) });
  }

  const paid = await debitGoldByProfile(profile.id, HUNTING_TAG_PRICE);
  if (!paid) {
    throw new StackAcresRequestError(`A Hunting Tag costs ${HUNTING_TAG_PRICE} Gold.`, 400, {
      round: await snapshots(profile.id, now),
    });
  }
  const giveBack = async () => {
    if (!profile.unlimitedGold) await refundGold(profile.id, HUNTING_TAG_PRICE);
  };

  let landed: boolean;
  try {
    landed = await writeStackAcresHunt(profile.id, hunt.version, { ...hunt, tags: nextTags }, now);
  } catch (error) {
    await giveBack();
    throw error;
  }
  if (!landed) {
    await giveBack();
    throw new StackAcresRequestError("The store was busy. Try that again.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  try {
    await adjustStackAcresInventory(profile.id, "hunting_tag", 1);
  } catch (error) {
    await giveBack();
    const current = await readStackAcresHunt(profile.id).catch(() => null);
    if (current) {
      await writeStackAcresHunt(profile.id, current.version, { ...current, tags: hunt.tags }, now).catch(() => false);
    }
    throw error;
  }
  return { ...(await view(await ensureProfile(token), now)), boughtTag: true };
}

/**
 * He picks up a trail. WHOSE it is is rolled here and nowhere else, by the bow
 * he carries, the hour, and whether there is a tag in the pack, so the browser
 * only ever plays the hunt it is handed. It costs a stalk's energy.
 */
export async function startStackAcresHunt(
  token: string,
  input: { assist: boolean },
  now = new Date(),
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  const hunt = await readStackAcresHunt(profile.id);
  if (hunt.quietUntilMs > now.getTime()) {
    throw new StackAcresRequestError(WOODS_ARE_STILL, 409, { round: await snapshots(profile.id, now) });
  }

  const [skills, inventory, clockOffset] = await Promise.all([
    readStackAcresSkillXp(profile.id),
    readStackAcresInventory(profile.id),
    readStackAcresClockOffset(profile.id),
  ]);
  const level = levelForXp(skills.hunting);
  const weapon = bestWeapon(skills);
  const species = rollTrail({ weapon, tag: (inventory.hunting_tag ?? 0) >= 1, hour: gameHourAt(now.getTime(), clockOffset) });

  const stalkEnergy = drainedEnergy(HUNTING_STALK_ENERGY, levelForXp(skills.fitness));
  const spent = await moveStackAcresEnergy(profile.id, -stalkEnergy, now);
  if (!spent) {
    throw new StackAcresRequestError(TOO_TIRED_TO_HUNT, 409, { round: await snapshots(profile.id, now) });
  }
  const attempt = {
    id: randomUUID(),
    species,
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
    throw new StackAcresRequestError("The woods were busy. Try that again.", 409, {
      round: await snapshots(profile.id, now),
    });
  }
  return {
    ...(await view(profile, now)),
    huntStarted: { attemptId: attempt.id, species, weapon, level, seed: attempt.seed, assist: attempt.assist },
  };
}

/**
 * Settles a shot. The browser reports only what the hands did: when each arrow
 * was drawn and loosed, and where it was aimed. Where the animal stood, the
 * shake, the wind and what was hit are replayed here from the attempt's own seed
 * (lib/stackacres/hunt-shot.ts), so a client cannot claim a shot it did not
 * make. `stalk` is how well the approach went, which the map scores as it is
 * played: it only sets how close and calm the animal is, and even a perfect one
 * leaves the arrow to be earned. The attempt is cleared by one version-guarded
 * write, and only after that write is confirmed does anything go on the
 * shelf (money-ordering rule 2).
 *
 * Arrows that go wide leave the animal unhurt and keep the tag.
 */
export async function takeStackAcresShot(
  token: string,
  input: { attemptId: string; stalk: number; arrows: readonly Arrow[] },
  now = new Date(),
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  const hunt = await readStackAcresHunt(profile.id);
  const attempt = hunt.attempt;
  if (!attempt || attempt.id !== input.attemptId) {
    throw new StackAcresRequestError("That hunt is over.", 409, { round: await snapshots(profile.id, now) });
  }
  const elapsed = now.getTime() - attempt.startedAtMs;
  if (elapsed > HUNT_ATTEMPT_LIFETIME_MS) {
    await writeStackAcresHunt(profile.id, hunt.version, { ...hunt, attempt: null }, now).catch(() => false);
    throw new StackAcresRequestError("The animal wandered off.", 409, { round: await snapshots(profile.id, now) });
  }

  const skills = await readStackAcresSkillXp(profile.id);
  const params: ShotParams = {
    species: attempt.species,
    weapon: bestWeapon(skills),
    level: levelForXp(skills.hunting),
    assist: attempt.assist,
    seed: attempt.seed,
    stalk: input.stalk,
  };
  const problem = arrowsProblem(params, input.arrows);
  if (problem) throw new StackAcresRequestError(problem, 400, { round: await snapshots(profile.id, now) });
  if (elapsed < input.arrows[input.arrows.length - 1].releaseMs + HUNT_MIN_STALK_MS) {
    throw new StackAcresRequestError("That shot came too fast.", 400, { round: await snapshots(profile.id, now) });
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
  const lost = async () => new StackAcresRequestError("That shot was already settled.", 409, {
    round: await snapshots(profile.id, now),
  });

  const scored = { zone: landed.zone, species, stalk: input.stalk, shot: landed.score };
  if (landed.zone === "miss") {
    if (!(await settle(HUNT_SPOOKED_QUIET_MS))) throw await lost();
    return {
      ...(await view(profile, now)),
      shot: { ...scored, spooked: landed.miss ? MISS_WORDS[landed.miss] : "It got away.", xp: 0 },
    };
  }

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

  const harvest = harvestYield(species, landed.zone);
  try {
    await adjustStackAcresInventory(profile.id, harvest.item, harvest.quantity);
    if (harvest.pelts > 0) await adjustStackAcresInventory(profile.id, "pelt", harvest.pelts);
  } catch (error) {
    if (isBigGame(species)) await adjustStackAcresInventory(profile.id, "hunting_tag", 1).catch(() => null);
    throw error;
  }
  const xp = huntingXp(species, landed.zone);
  await grantSkillXp(profile.id, "hunting", xp);
  return { ...(await view(profile, now)), shot: { ...scored, harvest, xp } };
}

/** Gives the stalk up. No cost and no cooldown: walking away is allowed. */
export async function abandonStackAcresHunt(token: string, now = new Date()): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  const hunt = await readStackAcresHunt(profile.id);
  if (hunt.attempt) await writeStackAcresHunt(profile.id, hunt.version, { ...hunt, attempt: null }, now).catch(() => false);
  return view(profile, now);
}

const FENCE_IN_THE_WAY = "There's a fence there.";

const GREENHOUSE_IN_THE_WAY = "The Greenhouse is in the way.";

/**
 * Puts one fence piece up on a Homestead map square (lib/stackacres/fences.ts).
 *
 * Open grass only, and never on a bed. The Wood leaves in the same
 * transaction the piece goes up in (`place_homestead_fence`), so there is
 * nothing to refund. No Gold moves.
 */
export async function placeStackAcresFencePiece(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);
  if (!isFenceableMapTile(tx, ty)) throw new StackAcresRequestError(FENCE_NOT_HERE, 400);
  // The square is checked against five things; they are read together, then judged in this order.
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
    throw new StackAcresRequestError(BUILDING_IN_THE_WAY, 409, { round: await snapshots(profile.id, now) });
  }
  if (greenhouseCovers(greenhouse, tx, ty)) {
    throw new StackAcresRequestError(GREENHOUSE_IN_THE_WAY, 409, { round: await snapshots(profile.id, now) });
  }
  const { tx: sx, ty: sy } = mapToSoilTile(tx, ty);
  if (beds.some((bed) => bed.tx === sx && bed.ty === sy)) {
    throw new StackAcresRequestError("There's a bed there.", 409, { round: await snapshots(profile.id, now) });
  }
  if (sprinklers.some((sprinkler) => sprinkler.tx === sx && sprinkler.ty === sy)) {
    throw new StackAcresRequestError("There's a sprinkler there.", 409, { round: await snapshots(profile.id, now) });
  }
  if (paths.some((piece) => piece.tx === tx && piece.ty === ty)) {
    throw new StackAcresRequestError(PATH_IN_THE_WAY, 409, { round: await snapshots(profile.id, now) });
  }
  const outcome = await placeFenceRow(profile.id, tx, ty);
  if (outcome === "short") throw new StackAcresRequestError(FENCE_NEEDS_WOOD, 400, { round: await snapshots(profile.id, now) });
  if (outcome === "full") throw new StackAcresRequestError(FENCE_FULL, 409, { round: await snapshots(profile.id, now) });
  // "taken" is a second tap on a piece that already went up: nothing to say.
  return view(profile, now);
}

/** Pulls one fence piece up and gives its Wood back, in one transaction (`remove_homestead_fence`). */
export async function removeStackAcresFencePiece(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await removeFenceRow(profile.id, Math.trunc(input.tx), Math.trunc(input.ty));
  return view(profile, now);
}

/**
 * Sets a sheep or a cow down on a Homestead map square, or moves it there
 * (lib/stackacres/herd.ts). The square is checked against the map, the beds, the
 * fences and the other animals here, never taken on trust from the request.
 *
 * NO GOLD MOVES. The animal was paid for when it was bought; placing and moving
 * it cost and refund nothing, so there is no debit here to order or undo. The
 * database's unique index on the square settles two racing placements.
 */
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
    area === "empire" ? listStackAcresLandObstacleStates(profile.id) : Promise.resolve({} as Record<string, LandObstacleState>),
  ]);
  const unit = units.find((candidate) => candidate.id === input.unitId);
  if (!unit || !isHerdStock(unit.stock)) throw new StackAcresRequestError("That isn't one of your animals.", 404);
  await requireLivestockBuilding(profile.id, unit.stock);
  if (area === "empire") {
    const obstacle = farFieldObstacleOnMapTile(input.tx, input.ty);
    if (obstacle && !obstacleStates[obstacle.id]?.clearedAt) {
      throw new StackAcresRequestError(OVERGROWN_SQUARE, 409, { round: await snapshots(profile.id, now) });
    }
  }

  if (builtSquares(buildings).has(`${mapTx},${input.ty}`)) {
    throw new StackAcresRequestError(BUILDING_IN_THE_WAY, 409, { round: await snapshots(profile.id, now) });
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
    throw new StackAcresRequestError(HERD_PLACEMENT_MESSAGES[problem], problem === "off_yard" ? 400 : 409, {
      round: await snapshots(profile.id, now),
    });
  }

  if (area === "homestead" && greenhouseCovers(greenhouse, mapTx, input.ty)) {
    throw new StackAcresRequestError(GREENHOUSE_IN_THE_WAY, 409, { round: await snapshots(profile.id, now) });
  }

  const outcome = await setStackAcresUnitPosition(profile.id, unit.id, { tx: mapTx, ty: input.ty });
  if (outcome === "missing") throw new StackAcresRequestError("That isn't one of your animals.", 404);
  if (outcome === "taken") {
    throw new StackAcresRequestError(HERD_PLACEMENT_MESSAGES.occupied, 409, { round: await snapshots(profile.id, now) });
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
    area === "empire" ? listStackAcresLandObstacleStates(profileId) : Promise.resolve({} as Record<string, LandObstacleState>),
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
    if (area === "empire") {
      const obstacle = farFieldObstacleOnMapTile(tx - FAR_FIELD_MAP_X, ty);
      if (obstacle && !obstacleStates[obstacle.id]?.clearedAt) return false;
    }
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
    throw new StackAcresRequestError("There's no open grass here for them.", 409, { round: await snapshots(profile.id, now) });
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

/**
 * The beds, fences, animals and other dogs a dog's square is checked against
 * (lib/stackacres/guard-dog.ts). `exceptDogId` is the dog being moved, whose
 * own square is not in its own way.
 */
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
  // The Greenhouse and every building count as something standing there: the message is the dog's own "Something is already standing there."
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

/**
 * Buys a guard dog and sets it down at (tx, ty) (lib/stackacres/guard-dog.ts).
 *
 * Rule 1: the Gold leaves first, then the dog is written; a refused or failed
 * write gives the Gold back, once. The square and the cap are checked before
 * anything is spent, so a plainly wrong tap costs nothing, and checked again by
 * the write under its lock, so two taps at once cannot both land.
 */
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
    throw new StackAcresRequestError(DOG_PLACEMENT_MESSAGES.full, 409, { round: await snapshots(profile.id, now) });
  }
  if (problem) {
    const refusal = dogRefusal(problem);
    throw new StackAcresRequestError(refusal.message, refusal.status, { round: await snapshots(profile.id, now) });
  }

  const paid = await debitGoldByProfile(profile.id, GUARD_DOG_GOLD);
  if (!paid) throw new StackAcresRequestError(GUARD_DOG_COSTS, 400, { round: await snapshots(profile.id, now) });
  const giveBack = async () => {
    if (!profile.unlimitedGold) await refundGold(profile.id, GUARD_DOG_GOLD);
  };

  let outcome: Awaited<ReturnType<typeof addGuardDogRow>>;
  try {
    outcome = await addGuardDogRow(profile.id, tx, ty);
  } catch (error) {
    // The write may have landed with only its answer lost; then the dog is theirs and stays paid for.
    const landed = await listStackAcresGuardDogs(profile.id)
      .then((dogs) => dogs.some((dog) => dog.tx === tx && dog.ty === ty && !before.some((old) => old.id === dog.id)))
      .catch(() => false);
    if (!landed) {
      await giveBack();
      throw error;
    }
    return view(await ensureProfile(token), now);
  }
  if (outcome === "full" || outcome === "taken") {
    await giveBack();
    throw new StackAcresRequestError(DOG_PLACEMENT_MESSAGES[outcome === "full" ? "full" : "occupied"], 409, {
      round: await snapshots(profile.id, now),
    });
  }
  return view(await ensureProfile(token), now);
}

/** A one-time Gold purchase. Retries use the same debit and finish recording ownership. */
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
  return view(await ensureProfile(token), now);
}

/** Moves a dog the player owns to another square. No Gold moves. */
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
    const refusal = dogRefusal(problem);
    throw new StackAcresRequestError(refusal.message, refusal.status, { round: await snapshots(profile.id, now) });
  }
  const outcome = await moveGuardDogRow(profile.id, input.id, tx, ty);
  if (outcome === "missing") throw new StackAcresRequestError("That isn't your dog.", 404);
  if (outcome === "taken") {
    throw new StackAcresRequestError(DOG_PLACEMENT_MESSAGES.occupied, 409, { round: await snapshots(profile.id, now) });
  }
  return view(profile, now);
}

/** The squares of `area` a building may not cover: anything the player has dug, laid or set down there. */
async function occupiedBuildingKeys(profileId: string, area: BuildingArea): Promise<Set<string>> {
  const [beds, sprinklers, fences, paths, dogs, units, greenhouse] = await Promise.all([
    listStackAcresSoilTiles(profileId),
    listStackAcresSprinklers(profileId),
    listStackAcresFences(profileId),
    listStackAcresPaths(profileId),
    listStackAcresGuardDogs(profileId),
    listStackAcresUnits(profileId),
    readStackAcresGreenhouse(profileId),
  ]);
  return takenGround(area, { beds, sprinklers, fences, paths, dogs, units, greenhouse });
}

const HEN_COOP_REQUIRED = `Build and place a Chicken Coop first. ${COOP_FENCE_HINT}`;

/** A coop is usable only when it is placed and at least four fence pieces touch its footprint. */
async function requireLivestockBuilding(profileId: string, stock: StackAcresStock): Promise<void> {
  const needsCoop = stock === "hen";
  const needsBarn = stock === "cattle" || stock === "pig" || isMarketLivestock(stock);
  if (!needsCoop && !needsBarn) return;

  const buildings = (await listEmpireBuildings(profileId)).filter(isPlaced);
  if (needsBarn) {
    // Ray's original Homestead Barn is a permanent starter landmark, so it
    // counts even though it is map art rather than an empire_buildings row.
    // It is always present in the Homestead map, so no database row is needed.
    return;
  }
  if (!needsCoop) return;

  if (!buildings.some((building) => building.kind === "coop")) throw new StackAcresRequestError(HEN_COOP_REQUIRED, 409);
  if (!hasFencedCoop(buildings, await listStackAcresFences(profileId))) {
    throw new StackAcresRequestError(`${COOP_FENCE_HINT} ${COOP_BELT_FENCE_HINT}`, 409);
  }
}

/** Why a Far Field spot is refused, in the same words the build bar shows. */
type EmpireRefusal = { status: 404 | 409; message: string };

/**
 * Checks the Far Field's rules against the layout as it stands, then writes the building, refused by the
 * database if the layout changed in between (another tab, a second tap). Then it checks again, a few times.
 * Returns the building's id, or why it can't go there.
 */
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
    const standing = area === "empire"
      ? farFieldObstacleKeys(clearedObstacleIds(await listStackAcresLandObstacleStates(profileId)))
      : new Set<string>();
    const problem = placementProblemForArea(area, kind, tx, ty, owned.filter(isPlaced), id, [], beds, standing);
    if (problem) return { status: 409, message: PLACEMENT_MESSAGES[problem] };
    const outcome = await placeEmpireBuildingRow(profileId, id, kind, area, tx, ty, layoutFingerprint(owned));
    if (typeof outcome === "object") return outcome;
    if (outcome === "overlap") return { status: 409, message: PLACEMENT_MESSAGES.overlap };
    if (outcome === "missing") return { status: 404, message: "That building isn't yours." };
  }
  return { status: 409, message: "Something else moved. Try again." };
}

/**
 * Buys a Far Field building and puts it down at (tx, ty) (lib/stackacres/empire-buildings.ts).
 *
 * Rule 1: Wood and Metal leave first, then Gold, and only then is the building written. If anything after
 * the materials fails or is refused, everything taken so far goes back, once. Only what actually moved goes
 * back: an account with unlimited Gold was never charged, and a building whose write landed but whose answer
 * was lost is kept and paid for rather than refunded.
 */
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
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);
  // Refused up front when the spot is plainly wrong, so nothing is spent for it.
  const before = await listEmpireBuildings(profile.id);
  const beds = await occupiedBuildingKeys(profile.id, area);
  const standing = area === "empire"
    ? farFieldObstacleKeys(clearedObstacleIds(await listStackAcresLandObstacleStates(profile.id)))
    : new Set<string>();
  const problem = placementProblemForArea(area, kind, tx, ty, before.filter(isPlaced), null, [], beds, standing);
  if (problem) throw new StackAcresRequestError(PLACEMENT_MESSAGES[problem], 409, { round: await snapshots(profile.id, now) });

  const { refund: refundMaterials } = await spendStackAcresMaterials(
    profile.id,
    def.materials,
    now,
    (material) =>
      `A ${def.label} needs ${material.quantity.toLocaleString()} ${machineItemNoun(material.item, material.quantity)}.`,
  );
  let paid: boolean;
  try {
    paid = await debitGoldByProfile(profile.id, def.gold);
  } catch (error) {
    await refundMaterials();
    throw error;
  }
  if (!paid) {
    await refundMaterials();
    throw new StackAcresRequestError(`A ${def.label} costs ${def.gold.toLocaleString()} Gold.`, 400, {
      round: await snapshots(profile.id, now),
    });
  }
  const giveBack = async () => {
    if (!profile.unlimitedGold) await refundGold(profile.id, def.gold);
    await refundMaterials();
  };

  let outcome: Awaited<ReturnType<typeof placeEmpireBuildingChecked>> | undefined;
  try {
    outcome = await placeEmpireBuildingChecked(profile.id, null, kind, area, tx, ty);
  } catch (error) {
    // The write may have landed with only its answer lost; then the building is theirs and stays paid for.
    const landed = await listEmpireBuildings(profile.id)
      .then((owned) => owned.some((b) => b.kind === kind && b.area === area && b.tx === tx && b.ty === ty && !before.some((old) => old.id === b.id)))
      .catch(() => false);
    if (!landed) {
      await giveBack();
      throw error;
    }
  }
  if (outcome !== undefined && !("placed" in outcome)) {
    await giveBack();
    throw new StackAcresRequestError(outcome.message, outcome.status, { round: await snapshots(profile.id, now) });
  }
  return view(await ensureProfile(token), now);
}

/**
 * Refuses a bed or a fence piece on wild ground the farm does not own
 * (lib/stackacres/acres.ts). The yard is never refused.
 */
async function requireOwnedGround(
  profileId: string,
  tiles: readonly { mx: number; my: number }[],
  now: Date,
): Promise<void> {
  const owned = new Set((await listStackAcresAcres(profileId)).map((entry) => entry.id));
  for (const { mx, my } of tiles) {
    const gate = acreGate(mx, my, owned);
    if (gate.ok) continue;
    throw new StackAcresRequestError(acreGateMessage(gate), gate.reason === "treeline" ? 400 : 409, {
      round: await snapshots(profileId, now),
    });
  }
}

/**
 * Buys one acre of the wild land (lib/stackacres/acres.ts), so beds and fences
 * may go on it.
 *
 * Money order: Wood and Stone leave, then the Gold, and only then is the row
 * written. If the Gold will not leave, or the write fails or finds the acre
 * already owned, everything taken goes back once. Only what actually moved goes
 * back: an account with unlimited Gold was never charged. The price comes from
 * how many acres the farm already owns, never from the request.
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
    throw new StackAcresRequestError(ACRE_ALREADY_OWNED, 409, { round: await snapshots(profile.id, now) });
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
  let paid: boolean;
  try {
    paid = await debitGoldByProfile(profile.id, price.gold);
  } catch (error) {
    await refundMaterials();
    throw error;
  }
  if (!paid) {
    await refundMaterials();
    throw new StackAcresRequestError(`This acre costs ${price.gold.toLocaleString()} Gold.`, 400, {
      round: await snapshots(profile.id, now),
    });
  }
  const giveBack = async () => {
    if (!profile.unlimitedGold) await refundGold(profile.id, price.gold);
    await refundMaterials();
  };

  let wrote: AcreAddition;
  try {
    wrote = await insertStackAcresAcre(profile.id, acreId, owned.length);
  } catch (error) {
    // The write may have landed with only its answer lost; then the acre is theirs and stays paid for.
    const landed = await listStackAcresAcres(profile.id)
      .then((held) => held.some((entry) => entry.id === acreId))
      .catch(() => false);
    if (!landed) {
      await giveBack();
      throw error;
    }
    wrote = "added";
  }
  if (wrote !== "added") {
    await giveBack();
    throw new StackAcresRequestError(wrote === "owned" ? ACRE_ALREADY_OWNED : ACRE_PRICE_MOVED, 409, {
      round: await snapshots(profile.id, now),
    });
  }
  return view(await ensureProfile(token), now);
}

/** Moves a Far Field building the player owns, or puts one down out of storage. Free. */
export async function placeOwnedEmpireBuilding(
  token: string,
  input: { id: string; tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const building = (await listEmpireBuildings(profile.id)).find((b) => b.id === input.id);
  if (!building) throw new StackAcresRequestError("That building isn't yours.", 404, { round: await snapshots(profile.id, now) });
  const outcome = await placeEmpireBuildingChecked(profile.id, building.id, building.kind, building.area ?? "empire", Math.trunc(input.tx), Math.trunc(input.ty));
  if (!("placed" in outcome)) {
    throw new StackAcresRequestError(outcome.message, outcome.status, { round: await snapshots(profile.id, now) });
  }
  return view(profile, now);
}

/** Picks a Far Field building up into storage, to put down again later for free. */
export async function pickUpOwnedEmpireBuilding(token: string, input: { id: string }, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  // A second tap on one already picked up has nothing to do and nothing to say.
  await pickUpEmpireBuildingRow(profile.id, input.id);
  return view(profile, now);
}

/* ------------------------------------------------------------------------ */
/* The city grocery (lib/stackacres/grocery.ts)                              */
/* ------------------------------------------------------------------------ */

/**
 * GOLD: enters when the till is emptied (takings less wages, never below nothing). Leaves as a hiring fee and
 * as the price of a fixture or piece of decor, each paid before the change is written and given back, once,
 * if the change doesn't land. Firing, moving and storing are free.
 */

function requireGroceryOpen(): void {
  if (!groceryOwnershipEnabled()) throw new StackAcresRequestError("The city isn't open yet.", 404);
}

async function requireGrocery(profileId: string, now: Date): Promise<GroceryState> {
  const state = await readGrocery(profileId);
  if (!state) throw new StackAcresRequestError("The store isn't yours yet.", 404, { round: await snapshots(profileId, now) });
  return state;
}

const groceryRatesOf = (state: Pick<GroceryState, "staff" | "layout">) => groceryRates(state.staff, layoutCapacity(state.layout));

/**
 * Reads the store, works out the change, and writes it if nothing else wrote in between; otherwise reads it
 * again and works the change out afresh, a few times. `change` gets the store as it stands and returns it as
 * it should be, or throws a refusal. Before the store's rate can change, what the till earned at the old rate
 * is banked, so every change banks it.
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
  throw new StackAcresRequestError("Something else changed in the store. Try again.", 409, { round: await snapshots(profileId, now) });
}

/**
 * Runs a grocery change and makes sure any refusal it throws carries a round snapshot, the same as every other
 * refusal in this file -- `changeGrocery`'s own retry-exhausted throw already has one, but a refusal thrown
 * from inside its `change` callback (the person or item isn't there any more, the arrangement doesn't work)
 * otherwise wouldn't.
 */
async function changeGroceryChecked(
  profileId: string,
  now: Date,
  change: (state: GroceryState) => Partial<Omit<GroceryState, "version">>,
  write: typeof writeGrocery = writeGrocery,
): Promise<GroceryState> {
  try {
    return await changeGrocery(profileId, now, change, write);
  } catch (error) {
    if (error instanceof StackAcresRequestError && !error.round) {
      throw new StackAcresRequestError(error.message, error.status, { round: await snapshots(profileId, now) });
    }
    throw error;
  }
}

const firstName = (person: StorePerson) => person.label.split(",")[0];

/** Takes the city grocery over, with the crew and floor plan it came with. Development only, and free. */
export async function takeOverStackAcresGrocery(token: string, now = new Date()): Promise<StackAcresView> {
  requireGroceryOpen();
  if (!groceryFreeTakeOverEnabled()) throw new StackAcresRequestError("The Market has to be bought from its owner.", 404);
  const profile = await ensureProfile(token);
  // A second tap after it's already theirs has nothing to do.
  await createGrocery(profile.id, await groceryWithAvailableCrew(profile.id, now));
  return view(profile, now);
}

/**
 * Buys the Market from its owner (lib/stackacres/market-deal.ts), outright or on a loan with something down.
 * Rule 1: what is paid now leaves the wallet first, then the store is written as the player's; if that does
 * not land (it was bought a moment ago) the Gold goes back, once. A loan with nothing down moves no Gold now.
 */
export async function buyStackAcresMarket(
  token: string,
  input: { payment: "cash" } | { payment: "loan"; down: number },
  now = new Date(),
): Promise<StackAcresView> {
  requireGroceryOpen();
  const profile = await ensureProfile(token);
  const refuse = async (message: string, status = 409) =>
    new StackAcresRequestError(message, status, { round: await snapshots(profile.id, now) });
  if ((await readGrocery(profile.id)) !== null) throw await refuse("The Market is already yours.");

  let owed = 0;
  let due = MARKET_PRICE;
  if (input.payment === "loan") {
    if (!isLoanDown(input.down)) throw await refuse("That isn't a down payment the owner will lend on.", 400);
    const terms = loanTerms(input.down);
    owed = terms.owed;
    due = terms.down;
  }

  const correlation = `market-buy:${profile.id}:${randomUUID()}`;
  if (due > 0) {
    const paid = await spendGoldByProfileLedgered(profile.id, due, correlation, "stackacres_market_buy");
    if (!paid.success) throw await refuse(`That takes ${due.toLocaleString()} Gold now.`, 400);
  }
  try {
    const created = await createGrocery(profile.id, { ...await groceryWithAvailableCrew(profile.id, now), loanOwed: owed });
    if (!created) throw new StackAcresRequestError("The Market is already yours.", 409);
  } catch (error) {
    if (due > 0) await refundGoldLedgered(profile.id, due, correlation);
    if (error instanceof StackAcresRequestError && !error.round) throw await refuse(error.message, error.status);
    throw error;
  }
  if (due > 0) await confirmGoldSpent(correlation);
  return view(await ensureProfile(token), now);
}

/**
 * Pays the Market's loan down from the wallet, by what was asked or what is left, whichever is less. Rule 1:
 * the Gold leaves first, then the balance is written down; if that does not land, or the till paid some of it
 * off in the meantime, the Gold that was not needed goes back, once.
 */
export async function payStackAcresMarketLoan(token: string, input: { amount: number }, now = new Date()): Promise<StackAcresView> {
  requireGroceryOpen();
  const profile = await ensureProfile(token);
  const state = await requireGrocery(profile.id, now);
  const asked = payoff(state.loanOwed, input.amount);
  if (asked <= 0) {
    throw new StackAcresRequestError(state.loanOwed <= 0 ? "Nothing is owed on the Market." : "Say how much to pay.", 409, {
      round: await snapshots(profile.id, now),
    });
  }
  const correlation = `market-loan:${profile.id}:${randomUUID()}`;
  const paid = await spendGoldByProfileLedgered(profile.id, asked, correlation, "stackacres_market_loan");
  if (!paid.success) {
    throw new StackAcresRequestError(`That takes ${asked.toLocaleString()} Gold.`, 400, { round: await snapshots(profile.id, now) });
  }
  let applied = 0;
  try {
    await changeGroceryChecked(profile.id, now, (current) => {
      applied = payoff(current.loanOwed, asked);
      return { loanOwed: current.loanOwed - applied };
    });
  } catch (error) {
    await refundGoldLedgered(profile.id, asked, correlation);
    throw error;
  }
  // The till may have paid some of it off while this was in flight: only what was needed is kept.
  if (applied < asked) await refundGoldLedgered(profile.id, asked - applied, `${correlation}:spare`);
  await confirmGoldSpent(correlation);
  return view(await ensureProfile(token), now);
}

/**
 * Hires someone off today's Help Wanted board. Rule 1: the hiring fee leaves the wallet first, then they're
 * written onto the staff; if that doesn't land (they were hired a moment ago, their post filled), the fee goes
 * back, once.
 */
export async function hireStackAcresGroceryWorker(token: string, input: { name: string }, now = new Date()): Promise<StackAcresView> {
  requireGroceryOpen();
  const profile = await ensureProfile(token);
  const person = storePerson(input.name);
  if (!person) throw new StackAcresRequestError("Nobody by that name is looking for work.", 404);
  const name = firstName(person);
  const state = await requireGrocery(profile.id, now);
  const refuse = async (message: string, status = 409) =>
    new StackAcresRequestError(message, status, { round: await snapshots(profile.id, now) });
  if (state.staff.includes(person.name)) throw await refuse(`${name} already works here.`);
  const kitchens = await Promise.all([readRestaurant(profile.id), readRestaurant(profile.id, "bakery")]);
  const elsewhere = kitchens.flatMap(workersAt);
  if (elsewhere.includes(person.name)) throw await refuse(`${name} works in another kitchen.`);
  if (!applicantsFor(profile.id, now.toISOString().slice(0, 10), [...state.staff, ...elsewhere]).some((p) => p.name === person.name)) {
    throw await refuse(`${name} isn't looking for work today.`);
  }
  const noPost = noPostFor(person, state);
  if (noPost) throw await refuse(noPost);

  const fee = hiringFee(person);
  const correlation = `grocery-hire:${profile.id}:${person.name}:${randomUUID()}`;
  const paid = await spendGoldByProfileLedgered(profile.id, fee, correlation, "stackacres_grocery_hire");
  if (!paid.success) throw await refuse(`Hiring ${name} costs ${fee.toLocaleString()} Gold.`, 400);
  try {
    await changeGroceryChecked(profile.id, now, (current) => {
      if (current.staff.includes(person.name)) throw new StackAcresRequestError(`${name} already works here.`, 409);
      const full = noPostFor(person, current);
      if (full) throw new StackAcresRequestError(full, 409);
      return { staff: [...current.staff, person.name] };
    });
  } catch (error) {
    await refundGoldLedgered(profile.id, fee, correlation);
    throw error;
  }
  await confirmGoldSpent(correlation);
  return view(await ensureProfile(token), now);
}

/** Lets someone go. They're back among the townsfolk looking for work, and nothing is owed either way. */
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
 * Empties the till. Rule 2: the till is emptied first, guarded on the version it was read at, and only once
 * that write has landed is the pay credited, under that version's own ledger key, so it's paid at most once
 * for what it held. A full till whose wages ate everything still empties, so the shop opens again.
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
    // While the Market is on a loan, a share of the takings goes to it. The rest is the player's, and no
    // more than the takings are ever taken: the wallet is never touched here.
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
  return { ...(await view(await ensureProfile(token), now)), groceryPaid: pay, groceryToLoan: toLoan };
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

/** Deposits farm goods into the owned store, whether carried to its stockroom or sent by the farm truck. */
export async function depositStackAcresGroceryStock(
  token: string,
  input: { item: string; quantity: number },
  now = new Date(),
): Promise<StackAcresView> {
  requireGroceryOpen();
  const profile = await ensureProfile(token);
  if (!isMachineItem(input.item) || !Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw new StackAcresRequestError("Choose a real farm good and a positive quantity.", 400, { round: await snapshots(profile.id, now) });
  }
  if (!groceryStockBin(input.item)) {
    throw new StackAcresRequestError("That good does not belong in a grocery stock bin.", 400, { round: await snapshots(profile.id, now) });
  }
  const item = input.item;
  if ((await adjustStackAcresInventory(profile.id, input.item, -input.quantity)) === null) {
    throw new StackAcresRequestError("You do not have enough of that good.", 400, { round: await snapshots(profile.id, now) });
  }
  try {
    await changeGroceryChecked(profile.id, now, (state) => ({
      stock: { ...state.stock, [item]: (state.stock[item] ?? 0) + input.quantity },
    }));
  } catch (error) {
    await adjustStackAcresInventory(profile.id, input.item, input.quantity).catch(() => null);
    throw error;
  }
  return view(await ensureProfile(token), now);
}

/** Why the store can't be laid out like this, in the words the arrange bar shows. */
function arrangeRefusal(layout: readonly GroceryPlacement[]): StackAcresRequestError | null {
  const problem = layoutProblem(layout);
  return problem ? new StackAcresRequestError(ARRANGE_MESSAGES[problem], 409) : null;
}

/**
 * Buys a fixture or a piece of decor and puts it down at (tx, ty). Rule 1: the Gold leaves first, then it's
 * written into the layout; if that doesn't land, the Gold goes back, once.
 */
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
  const refusal = arrangeRefusal(withItem(state.layout, item));
  if (refusal) throw new StackAcresRequestError(refusal.message, refusal.status, { round: await snapshots(profile.id, now) });

  const correlation = `grocery-buy:${profile.id}:${item.id}`;
  const paid = await spendGoldByProfileLedgered(profile.id, def.gold, correlation, "stackacres_grocery_item");
  if (!paid.success) {
    throw new StackAcresRequestError(`A ${def.label.toLowerCase()} costs ${def.gold.toLocaleString()} Gold.`, 400, {
      round: await snapshots(profile.id, now),
    });
  }
  try {
    await changeGroceryChecked(profile.id, now, (current) => {
      const layout = withItem(current.layout, item);
      const refused = arrangeRefusal(layout);
      if (refused) throw refused;
      return { layout };
    });
  } catch (error) {
    await refundGoldLedgered(profile.id, def.gold, correlation);
    throw error;
  }
  await confirmGoldSpent(correlation);
  return view(await ensureProfile(token), now);
}

/** Moves a fixture or piece of decor the store owns, or puts one down out of storage. Free. */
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

/** Picks a fixture or piece of decor up into storage, to put down again later for free. */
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

/* ------------------------------------------------------------------ */
/* The restaurant (lib/stackacres/restaurant.ts)                        */
/* ------------------------------------------------------------------ */

const SHIFT_IS_ON = "Wait till this shift is over.";

async function restaurantRefusal(profileId: string, now: Date, message: string, status = 409): Promise<StackAcresRequestError> {
  return new StackAcresRequestError(message, status, { round: await snapshots(profileId, now) });
}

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
  if (!state || (!allowWorker && state.shift.employee)) throw await restaurantRefusal(profileId, now, `The ${venue} isn't yours yet.`, 404);
  return state;
}

/**
 * Settles the restaurant up to now, works out the change, and writes it if nothing else wrote in between;
 * otherwise reads it again, a few times. `change` gets the restaurant as it stands and the farm time.
 */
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
    if (error instanceof StackAcresRequestError && !error.round) throw await restaurantRefusal(profileId, now, error.message, error.status);
    throw error;
  }
}

/** Start one employer-supplied ticket. Resume an unfinished order without refreshing its deadline. */
export async function workStackAcresKitchen(token: string, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const at = now.getTime() + await readStackAcresClockOffset(profile.id);
  const old = await readRestaurant(profile.id, venue);
  if (old && !old.shift.employee) throw await restaurantRefusal(profile.id, now, "You own this kitchen. Open your menu at the desk.");
  const state = old ? settleRestaurant(old, at) : newRestaurant(profile.id, at, venue);
  if (state.shift.tickets.length) return view(profile, now);
  // A paid shift is worked in the house's own room, which a worker never arranges.
  state.layout = newRestaurant(profile.id, at, venue).layout;
  const day = Math.floor(at / STACKACRES_DAY_MS);
  const prior = state.shift.employee;
  const orders = prior?.day === day ? prior.orders : 0;
  if (orders >= MAX_PAID_ORDERS) throw await restaurantRefusal(profile.id, now, "All paid orders are done. Come back tomorrow.");
  const dishes = venue === "bakery" ? BAKED_DISHES : [...state.menu.lunch, ...state.menu.dinner];
  const seats = shiftInput(state).plan.seats;
  const seat = seats[orders % seats.length];
  state.shift.employee = { day, orders: orders + 1 };
  state.shift.tickets = [{
    id: `work-${day}-${orders}`, seat: seat.id, guest: STORE_SHOPPERS[(state.seed + orders) % STORE_SHOPPERS.length],
    dish: dishes[orders % dishes.length], step: "prep", by: null, from: at, orderedAt: at, until: null, scores: {},
  }];
  const saved = old ? await writeRestaurant(profile.id, old.version, state) : await createRestaurant(profile.id, state);
  if (!saved) throw await restaurantRefusal(profile.id, now, "Another shift just started. Try again.");
  return view(profile, now);
}

/** Buys the restaurant. Rule 1: the Gold leaves first, then it is written as the player's; if that doesn't land the Gold goes back, once. */
export async function buyStackAcresRestaurant(token: string, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const old = await readRestaurant(profile.id, venue);
  if (old && !old.shift.employee) throw await restaurantRefusal(profile.id, now, `The ${venue} is already yours.`);
  if (old?.till.takings) throw await restaurantRefusal(profile.id, now, "Collect your wages before buying.");
  const price = priceFor(venue);
  const offset = await readStackAcresClockOffset(profile.id);
  const correlation = `restaurant-buy:${profile.id}:${randomUUID()}`;
  const paid = await spendGoldByProfileLedgered(profile.id, price, correlation, "stackacres_restaurant_buy");
  if (!paid.success) throw await restaurantRefusal(profile.id, now, `The ${venue} costs ${price.toLocaleString()} Gold.`, 400);
  let created = false;
  try {
    const next = newRestaurant(profile.id, now.getTime() + offset, venue);
    created = old ? await writeRestaurant(profile.id, old.version, next) : await createRestaurant(profile.id, next);
  } catch (error) {
    await refundGoldLedgered(profile.id, price, correlation);
    throw error;
  }
  if (!created) {
    await refundGoldLedgered(profile.id, price, correlation);
    throw await restaurantRefusal(profile.id, now, "The business changed. Try again.");
  }
  await confirmGoldSpent(correlation);
  return view(await ensureProfile(token), now);
}

/** Spends `gold`, makes the change, and gives the Gold back once if the change doesn't land. */
async function payForRestaurantChange(
  profileId: string,
  now: Date,
  cost: { gold: number; correlation: string; reason: string; short: string },
  change: Parameters<typeof changeRestaurant>[2],
  venue: Venue,
): Promise<void> {
  const paid = await spendGoldByProfileLedgered(profileId, cost.gold, cost.correlation, cost.reason);
  if (!paid.success) throw await restaurantRefusal(profileId, now, cost.short, 400);
  try {
    await changeRestaurant(profileId, now, change, venue);
  } catch (error) {
    await refundGoldLedgered(profileId, cost.gold, cost.correlation);
    throw error;
  }
  await confirmGoldSpent(cost.correlation);
}

/** Hires someone off today's board into a role. They are the Market's own people, and nobody works both places. */
export async function hireStackAcresRestaurantWorker(token: string, input: { name: string; role: string }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const person = storePerson(input.name);
  const { role } = input;
  if (!person || !isStaffRole(role)) throw await restaurantRefusal(profile.id, now, "Nobody by that name is looking for work.", 404);
  const name = firstName(person);
  const [state, market, other] = await Promise.all([
    requireRestaurant(profile.id, now, venue), readGrocery(profile.id), readRestaurant(profile.id, venue === "bakery" ? "restaurant" : "bakery"),
  ]);
  const atMarket = [...(market?.staff ?? []), ...workersAt(other)];
  if (atMarket.includes(person.name)) throw await restaurantRefusal(profile.id, now, `${name} works at another business.`);
  const block = (staff: RestaurantState["staff"]): string | null =>
    staff.some((hire) => hire.name === person.name)
      ? `${name} already works here.`
      : staff.length >= RESTAURANT_MAX_STAFF
        ? `The ${venue} has room for ${RESTAURANT_MAX_STAFF} staff.`
        : null;
  const refused = block(state.staff);
  if (refused) throw await restaurantRefusal(profile.id, now, refused);
  const taken = [...atMarket, ...state.staff.map((hire) => hire.name)];
  if (!applicantsFor(profile.id, now.toISOString().slice(0, 10), taken).some((p) => p.name === person.name)) {
    throw await restaurantRefusal(profile.id, now, `${name} isn't looking for work today.`);
  }
  const gold = hiringFee(person);
  await payForRestaurantChange(
    profile.id,
    now,
    { gold, correlation: `restaurant-hire:${profile.id}:${person.name}:${randomUUID()}`, reason: "stackacres_restaurant_hire", short: `Hiring ${name} costs ${gold.toLocaleString()} Gold.` },
    (current) => {
      const full = block(current.staff);
      if (full) throw new StackAcresRequestError(full, 409);
      return { staff: [...current.staff, { name: person.name, role }] };
    },
    venue,
  );
  return view(await ensureProfile(token), now);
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
  if (!isStaffRole(role)) throw await restaurantRefusal(profile.id, now, "That isn't a job here.", 400);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    if (!current.staff.some((hire) => hire.name === input.name)) throw new StackAcresRequestError("They don't work here.", 404);
    return { staff: current.staff.map((hire) => (hire.name === input.name ? { ...hire, role } : hire)), shift: putDownWork(current, input.name, farmNow) };
  }, venue);
  return view(profile, now);
}

/** Sets what one shift serves. Only between shifts. */
export async function setStackAcresRestaurantMenu(token: string, input: { shift: ShiftId; dishes: readonly string[] }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const dishes = [...new Set(input.dishes)].filter(isDish);
  if (venue === "bakery" && dishes.some((dish) => !BAKED_DISHES.includes(dish))) throw await restaurantRefusal(profile.id, now, "Choose a baked recipe.", 400);
  if (dishes.length !== input.dishes.length || dishes.length > MENU_RULES.dishesPerMenu) {
    throw await restaurantRefusal(profile.id, now, `A menu takes up to ${MENU_RULES.dishesPerMenu} dishes.`, 400);
  }
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    if (inService(current, farmNow)) throw new StackAcresRequestError(SHIFT_IS_ON, 409);
    return { menu: { ...current.menu, [input.shift]: dishes } };
  }, venue);
  return view(profile, now);
}

/**
 * Puts ingredients in the fridge, from the pack for nothing or delivered by the Market for Gold. Whichever pays
 * leaves first and goes back, once, if the fridge can't take them.
 */
export async function stockStackAcresRestaurant(
  token: string,
  input: { item: string; quantity: number; from: "pack" | "market" },
  now = new Date(),
  venue: Venue = "restaurant",
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const { item, quantity } = input;
  if (!isMachineItem(item) || !isIngredient(item) || !Number.isInteger(quantity) || quantity <= 0) {
    throw await restaurantRefusal(profile.id, now, "Nothing on the menu uses that.", 400);
  }
  if (venue === "bakery" && !BAKED_DISHES.some((dish) => dishInputs(dish).some((input) => input.item === item))) {
    throw await restaurantRefusal(profile.id, now, "The bakery doesn't use that.", 400);
  }
  const putIn = (current: RestaurantState, farmNow: number) => {
    if (inService(current, farmNow)) throw new StackAcresRequestError(SHIFT_IS_ON, 409);
    if (fridgeTotal(current.fridge) + quantity > MENU_RULES.fridgeHolds) throw new StackAcresRequestError("The fridge can't hold that much.", 409);
    return { fridge: { ...current.fridge, [item]: (current.fridge[item] ?? 0) + quantity } };
  };
  await requireRestaurant(profile.id, now, venue);
  if (input.from === "market") {
    const each = deliveryPrice(item);
    if (each === null) throw await restaurantRefusal(profile.id, now, "The Market doesn't carry that.", 400);
    const gold = each * quantity;
    await payForRestaurantChange(
      profile.id,
      now,
      { gold, correlation: `restaurant-delivery:${profile.id}:${randomUUID()}`, reason: "stackacres_restaurant_delivery", short: `That delivery costs ${gold.toLocaleString()} Gold.` },
      putIn,
      venue,
    );
    return view(await ensureProfile(token), now);
  }
  if ((await adjustStackAcresInventory(profile.id, item, -quantity)) === null) throw await restaurantRefusal(profile.id, now, "You do not have enough of that.", 400);
  try {
    await changeRestaurant(profile.id, now, putIn, venue);
  } catch (error) {
    await adjustStackAcresInventory(profile.id, item, quantity).catch(() => null);
    throw error;
  }
  return view(profile, now);
}

function checkRestaurantFloor(layout: readonly RestaurantPlacement[]): void {
  const problem = restaurantLayoutProblem(layout);
  if (problem) throw new StackAcresRequestError(RESTAURANT_ARRANGE_MESSAGES[problem], 409);
}

/** Buys a piece of furniture and puts it down. */
export async function buyStackAcresRestaurantItem(token: string, input: { kind: string; tx: number; ty: number }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const { kind } = input;
  if (!isRestaurantItemKind(kind)) throw await restaurantRefusal(profile.id, now, "That isn't sold here.", 400);
  const { gold, label } = RESTAURANT_ITEMS[kind];
  const piece: RestaurantPlacement = { id: `${kind}-${randomUUID().slice(0, 8)}`, kind, tx: Math.trunc(input.tx), ty: Math.trunc(input.ty) };
  await requireRestaurant(profile.id, now, venue);
  await payForRestaurantChange(
    profile.id,
    now,
    { gold, correlation: `restaurant-item:${profile.id}:${piece.id}`, reason: "stackacres_restaurant_item", short: `The ${label.toLowerCase()} costs ${gold.toLocaleString()} Gold.` },
    (current, farmNow) => {
      if (inService(current, farmNow)) throw new StackAcresRequestError(SHIFT_IS_ON, 409);
      const layout = withPiece(current.layout, piece);
      checkRestaurantFloor(layout);
      return { layout };
    },
    venue,
  );
  return view(await ensureProfile(token), now);
}

/** Moves a piece, puts one down out of storage, or (with no square) puts it into storage. Free, between shifts. */
export async function placeStackAcresRestaurantItem(token: string, input: { id: string; to: { tx: number; ty: number } | null }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    if (inService(current, farmNow)) throw new StackAcresRequestError(SHIFT_IS_ON, 409);
    const piece = current.layout.find((item) => item.id === input.id);
    if (!piece) throw new StackAcresRequestError("That isn't in your restaurant.", 404);
    const layout = withPiece(current.layout, { ...piece, tx: input.to ? Math.trunc(input.to.tx) : null, ty: input.to ? Math.trunc(input.to.ty) : null });
    checkRestaurantFloor(layout);
    return { layout };
  }, venue);
  return view(profile, now);
}

const presentUntil = (state: RestaurantState, farmNow: number) => ({ ...state.shift, presentUntil: farmNow + SERVICE.presentMs });

/** The player is in the room: play the shift out ticket by ticket until this runs out. */
export async function attendStackAcresRestaurant(token: string, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => ({ shift: presentUntil(current, farmNow) }), venue, true);
  return view(profile, now);
}

/** Takes a ticket's next kitchen step, from the queue or out of a cook's hands. The hold runs out by itself. */
export async function startStackAcresCooking(token: string, input: { ticket: string }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    const { tickets } = current.shift;
    const ticket = tickets.find((other) => other.id === input.ticket);
    if (!ticket || (ticket.step !== "prep" && ticket.step !== "cook" && ticket.step !== "plate")) throw new StackAcresRequestError("That plate has moved on.", 409);
    if (tickets.some((other) => other.by === YOU)) throw new StackAcresRequestError("Finish the order you have in hand first.", 409);
    if (ticket.by === null && !stationFree(tickets, ticket.step, shiftInput(current).plan)) throw new StackAcresRequestError("Somebody's using that.", 409);
    const mine = { ...ticket, by: YOU, from: farmNow, until: farmNow + SERVICE.lockMs };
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
    score = cookScore(step, cookSeed(current.seed, ticket), input.presses.slice(0, MAX_PRESSES), ticket.dish);
    const done = { ...ticket, scores: { ...ticket.scores, [step]: score } };
    advanceTicket(done, farmNow);
    return { shift: { ...presentUntil(current, farmNow), tickets: current.shift.tickets.map((other) => (other === ticket ? done : other)) } };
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
    advanceTicket(served, farmNow);
    const shift = { ...presentUntil(current, farmNow), tickets: tickets.map((other) => (other === ticket ? served : other)) };
    if (!shift.employee) return { shift };
    return { shift: { ...shift, served: shift.served + 1 }, till: { ...current.till, takings: current.till.takings + orderWage(served) } };
  }, venue, true);
  return view(profile, now);
}

/** Walks away from a station: the ticket goes straight back in the queue. Nothing to let go of is fine. */
export async function dropStackAcresCooking(token: string, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => ({ shift: putDownWork(current, YOU, farmNow) }), venue, true);
  return view(profile, now);
}

/** Empties the till. Rule 2: it is emptied first, guarded on its version, and only then is the pay credited under that version's key. */
export async function collectStackAcresRestaurantTill(token: string, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  let pay = 0;
  const till = tillPayout<RestaurantState>(now, "stackacres_restaurant_till", "restaurant", () => pay);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    pay = restaurantTillPay(current.till);
    const full = farmNow >= current.till.openedAt + SERVICE.tillDays * STACKACRES_DAY_MS;
    if (pay <= 0 && !full) throw new StackAcresRequestError("Nothing in the till yet.", 409);
    return { till: { takings: 0, wages: 0, openedAt: farmNow }, collected: current.collected + pay, shift: { ...current.shift, served: 0, lost: 0 } };
  }, venue, true, till.write);
  await payReceipt(till.receipt(), profile.id);
  return { ...(await view(await ensureProfile(token), now)), restaurantPaid: pay };
}

/** The obstacles this farm has cleared, off its stored rows. An obstacle with
 *  no row has never been touched, so it is standing. */
function clearedObstacleIds(states: Readonly<Record<string, LandObstacleState>>): Set<string> {
  return new Set(Object.entries(states).filter(([, state]) => state.clearedAt !== null).map(([id]) => id));
}

/**
 * One swing at something standing on land being cleared
 * (lib/stackacres/land-clearing.ts).
 *
 * This is how land is taken. There is no purchase: the sector opens by
 * itself the moment its last obstacle comes down, which is what
 * `openIfCleared` below does. The swing pays its materials into the barn the
 * same way a chopped tree does.
 *
 * Energy goes before the swing and comes back if the swing turns out not to
 * land, the same order `catchStackAcresFish` keeps. Version-guarded, so two
 * rapid taps cannot both land the blow that clears the same obstacle.
 */
export async function workStackAcresLand(
  token: string,
  obstacleIdInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  const obstacle = landObstacle(obstacleIdInput);
  if (!obstacle) throw new StackAcresRequestError("There is nothing there.", 400);
  const profile = await ensureProfile(token);
  await assertLandReachable(profile.id, obstacle.ground, now);

  const landEnergy = await fitnessDrain(profile.id, LAND_SWING_ENERGY);
  const spent = await moveStackAcresEnergy(profile.id, -landEnergy, now);
  if (!spent) throw new StackAcresRequestError(TOO_TIRED_TO_CLEAR, 400, { round: await snapshots(profile.id, now) });

  const [current, axe] = await Promise.all([
    getOrCreateStackAcresLandObstacle(profile.id, obstacle.id),
    readStackAcresAxeLevel(profile.id),
  ]);
  const swing = swingAtLandObstacle(obstacle.kind, current, now, landSwingDamage(obstacle.kind, axe), landTreeThickness(obstacle));
  const written = swing ? await writeStackAcresLandObstacle(current, swing.nextState) : null;
  if (!swing || !written) {
    // Already down, or another tap got there first. Nothing happened, so the
    // energy goes back. A refund that loses every try leaves the energy spent
    // rather than turn a missed swing into an error.
    await moveStackAcresEnergy(profile.id, landEnergy, now).catch(() => null);
    return { ...(await view(profile, now)), landCleared: null };
  }

  if (swing.item && swing.quantity > 0) {
    await adjustStackAcresInventory(profile.id, swing.item, swing.quantity);
    // Clearing land counts as chopping and mining for the farm board and the travellers.
    if (swing.item === "wood") await recordStoryEvents(profile.id, [{ kind: "wood-chopped", count: swing.quantity }], now);
    if (swing.item === "stone") await recordStoryEvents(profile.id, [{ kind: "stone-mined", count: swing.quantity }], now);
  }
  const [, opened] = await Promise.all([
    grantSkillXp(profile.id, "forestry", swingXp(swing.cleared)),
    swing.cleared ? openIfCleared(profile.id, obstacle.ground, now) : Promise.resolve(false),
  ]);
  return {
    ...(await view(profile, now)),
    landCleared: {
      obstacleId: obstacle.id,
      ground: obstacle.ground,
      item: swing.item,
      quantity: swing.quantity,
      cleared: swing.cleared,
      sectorOpened: opened,
    },
  };
}

/** The Pasture is reached through the Fold, so its ground cannot be worked
 *  until the Fold is open. The map says the same thing with a fence. The Crop
 *  Fields are part of the farm itself, so nothing comes before them. */
async function assertLandReachable(profileId: string, ground: ClearingGround, now: Date): Promise<void> {
  if (ground === "cropfields" || ground === "empire") return;
  const requires = STACKACRES_SECTORS[ground].requires;
  if (!requires) return;
  const { sectors } = await readLand(profileId);
  if (isSectorUnlocked(requires, sectors)) return;
  throw new StackAcresRequestError(`${sectorLabel(requires)} comes first.`, 409, {
    round: await snapshots(profileId, now),
  });
}

/** Records the sector as cleared once nothing is left standing on it. No
 *  Gold moves: the land was taken by the work, not bought. The Crop Fields
 *  were always yours, so clearing them opens nothing. */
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

/**
 * One swing at a tree (lib/stackacres/wood.ts): fills the shelf with Wood,
 * same as a catch or a bagged stalk -- moves no Gold.
 *
 * VERSION-GUARDED, UNLIKE A STALK. A stalk has no persisted world object to
 * race over; a tree does (`StoredWoodNode`), so two rapid taps chopping the
 * same tree race on its row's own version -- see
 * `writeStackAcresWoodNodeSwing`'s own header for why that closes the
 * double-collect window a bare read-then-credit would leave open. A lost
 * race is a quiet no-op here (no Wood, current snapshot back), not an error:
 * the loser's tap simply arrived a beat after the tree was already felled.
 */
export async function chopStackAcresWoodTree(
  token: string,
  nodeIdInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  if (!isWoodNodeId(nodeIdInput)) throw new StackAcresRequestError("Not a real tree.", 400);
  const nodeId: WoodNodeId = nodeIdInput;
  const profile = await ensureProfile(token);

  // The energy, the tree, the Wood, the Forestry XP and the revision commit in one transaction
  // (`chop_stackacres_wood_node_spend`). A swing that does not land, or throws, changes nothing, so
  // there is no energy to hand back. The energy row can move between the read and the commit (another
  // swing, a meal), so a stale one is re-read and tried again, as `moveStackAcresEnergy` always did.
  for (let attempt = 0; attempt < ENERGY_WRITE_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await energyRetryPause(attempt);
    const [stored, current, axe, skills]: [StoredStackAcresEnergy | null, StoredWoodNode, AxeLevel, SkillXp] = await Promise.all([
      readStackAcresEnergy(profile.id),
      getOrCreateStackAcresWoodNode(profile.id, nodeId),
      readStackAcresAxeLevel(profile.id),
      readStackAcresSkillXp(profile.id),
    ]);
    const nextEnergy = applyEnergyDelta(stored, -drainedEnergy(AXE_SWING_ENERGY, levelForXp(skills.fitness)), now);
    if (!nextEnergy) throw new StackAcresRequestError(TOO_TIRED_TO_CHOP, 400, { round: await snapshots(profile.id, now) });

    // The axe sets how many swings a tree takes and Forestry can save one. What it pays does not change.
    const swing = swingAtWoodNode(current, now, skilledAxeDamage(WOOD_HITS_TO_FELL, axe, levelForXp(skills.forestry)), treeThickness(nodeId));
    // Not choppable (felled between the tap and this request): a quiet no-op, and no energy was taken.
    if (!swing) return { ...(await view(profile, now)), woodChopped: null };

    const committed = await commitStackAcresWoodSwingSpendingEnergy(
      current,
      swing.nextState,
      swing.woodGained,
      { expectedVersion: stored?.version ?? 0, next: nextEnergy },
      swingXp(swing.felled),
    );
    if (committed.kind === "energy-stale") continue;
    // A lost race (another swing wrote the tree first): a quiet no-op.
    if (committed.kind === "node-stale") return { ...(await view(profile, now)), woodChopped: null };
    adoptCommittedRevision(committed.revision);

    await recordStoryEvents(profile.id, [{ kind: "wood-chopped", count: swing.woodGained }], now);
    return {
      ...(await view(profile, now)),
      woodChopped: { nodeId, quantity: swing.woodGained, felled: swing.felled },
    };
  }
  throw new StackAcresRequestError(ENERGY_BUSY, 409, { round: await snapshots(profile.id, now) });
}

/**
 * One swing at one of the Mine's three Stone nodes.
 *
 * The node itself is GLOBAL, not per-profile (see lib/server/
 * stone-node-store.ts's own header), so this is not a per-player row this
 * function needs to guard against a race the way `harvestStackAcres` guards
 * a unit -- `mineStoneNode` already applies the swing under the node row's
 * own version-guarded update, so a lost race here reads back as a swing
 * that simply did not land, never a double-collection.
 *
 * Every landed swing pays `STONE_PER_SWING` (lib/stackacres/stone-nodes.ts).
 * `mineStoneNode` reads the node's real hit count and regrow window off its
 * own stored row, never off anything this call passes.
 *
 * Free like `bagStackAcresQuarry`: a swing costs nothing to attempt, so
 * there is nothing to refund if the node turns out to be down.
 */
export async function mineStackAcresStoneNode(
  token: string,
  nodeIdInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  if (!isStoneNodeId(nodeIdInput)) throw new StackAcresRequestError("There is nothing to mine there.", 400);
  const nodeId: StoneNodeId = nodeIdInput;
  const profile = await ensureProfile(token);

  // The Forestry XP commits with the swing, so a landed swing cannot lose it.
  const outcome = await mineStoneNodeForProfile(profile.id, nodeId, now, { swing: SKILL_XP.swing, finishing: SKILL_XP.finishingSwing });
  if (!outcome.landed) {
    return {
      ...(await view(profile, now)),
      stoneMined: { landed: false, broke: false, amount: 0 },
    };
  }
  adoptCommittedRevision(outcome.revision);

  await recordStoryEvents(profile.id, [{ kind: "stone-mined", count: outcome.yield }], now);
  return {
    ...(await view(profile, now)),
    stoneMined: { landed: true, broke: outcome.broke, amount: outcome.yield },
  };
}

/**
 * One pick at one of the Homestead's four forage bushes: eats the berries and gives back a little energy
 * (lib/stackacres/forage.ts).
 *
 * WHAT MAKES THIS SAFE TO RETRY is the version-guarded write a chop uses: `writeStackAcresForagePick` bumps the
 * row's version, so a duplicated request finds nothing to update and gives no energy. Nothing is rolled.
 *
 * A farmer already at the regen cap isn't hungry: nothing is eaten and the bush stays full. Berries never lift
 * energy past that cap, so cooked food still matters.
 *
 * Free to attempt, like a chop: no Gold moves in either direction. If the energy credit itself fails, the pick
 * is put back rather than spending the bush for nothing.
 */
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
    // Bare right now: the bush was picked between the tap and this request
    // landing. A quiet no-op, the same posture a lost chop race takes.
    return { ...(await view(profile, now)), foraged: null };
  }

  const written = await writeStackAcresForagePick(current, picked.nextState);
  if (!written) {
    // Lost the race: another request (or this one, retried) picked first.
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
    // Put the bush back rather than charging a pick for energy that never arrived, guarded on the row this call
    // just wrote so a pick that landed in between is left where it is.
    await writeStackAcresForagePick(written, current).catch(() => null);
    return { ...(await view(profile, now)), foraged: null };
  }

  await recordStoryEvents(profile.id, [{ kind: "forage-picked", count: picked.berries }], now);
  return {
    ...(await view(profile, now)),
    foraged: { nodeId, berries: picked.berries, energy: gain },
  };
}

/** Pays the maintenance fee on a mucked unit, clearing it -- see
 *  clearStackAcresMuck in the store for why this removes the row. */
export async function clearStackAcresUnit(
  token: string,
  unitIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  const unitId = parseUnitId(unitIdInput);
  const profile = await ensureProfile(token);

  const unit = await getStackAcresUnit(profile.id, unitId);
  if (!unit || unit.status !== "mucked" || unit.muckFee === null) {
    throw new StackAcresRequestError("Nothing to clear here.", 404, {
      round: await snapshots(profile.id, now),
    });
  }

  const fee = unit.muckFee;
  const debited = await spendGoldByProfile(profile.id, fee);
  if (!debited) {
    throw new StackAcresRequestError(
      `Clearing this costs ${fee.toLocaleString()} Gold.`,
      400,
      { round: await snapshots(profile.id, now) },
    );
  }

  let cleared: StoredStackAcresUnit | null;
  try {
    cleared = await clearStackAcresMuck(unit);
  } catch (error) {
    await refundGold(profile.id, fee);
    throw error;
  }
  if (!cleared) {
    await refundGold(profile.id, fee);
    throw new StackAcresRequestError("That moved on.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  return view(debited, now);
}

/* ------------------------------------------------------------------ */
/* Hidden secrets: three small discovery spots, one collectible          */
/* ------------------------------------------------------------------ */

/**
 * Taps one hidden zone, rolling that zone's own once-a-day chance to turn up
 * a secret item.
 *
 * MOVES NO GOLD AT ALL, and needs no ceiling reservation -- this is a pure
 * item-ledger mutation, riding this feature's own `homestead_secret_ledger`
 * table (see lib/server/stackacres-store.ts's `adjustStackAcresSecretLedger`).
 *
 * The daily gate, not the odds, is the real throttle (see
 * lib/stackacres/secrets.ts's own header on `discoveryChance`), and it is
 * enforced the same way a version guard enforces "settle at most once"
 * elsewhere in this file: the attempt is MARKED FIRST, before the roll, so a
 * crash between marking and rolling can never be replayed into a second try
 * at today's odds -- the worst a crash here costs the player is a wasted tap,
 * never a free extra roll.
 *
 * Already-attempted-today is a NO-OP WITH THE CURRENT STATE, not a refusal --
 * the same "a growing crop stays silent rather than erroring" posture the
 * 2026-09-04 sound pass gave client-side refusals. The zone really was
 * tapped; it simply has nothing more to give until tomorrow.
 */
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

  // Marks the attempt BEFORE rolling -- see the header above.
  const marked = await adjustStackAcresSecretLedger(profile.id, attemptKey, 1);
  if (marked !== 1) {
    // Could not record the attempt, or another tap marked it first (the count
    // is past 1). Either way this request does not roll.
    return { ...(await view(profile, now)), discovery: null };
  }

  // A marked attempt is a spot searched, found or not -- what Miles asks for.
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

/**
 * Records that the farmer reached a quest place -- a "go to X" objective's
 * whole job. Unlike `tapStackAcresSecretZone`, there is no daily throttle and
 * no roll: this moves no Gold and no item, only a `place-reached` story
 * event, so it is safe to record every time the tap lands, including a
 * repeat tap after the objective it feeds is already satisfied or the quest
 * that asked for it has moved on.
 */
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

/**
 * Donates a held secret item to Ray, exactly once per item -- writes through
 * `markStackAcresDonated` at the storage layer (see stackacres-store.ts's own
 * header on why that idempotency-guarded flag still exists). `lucky_poker_dice`
 * is not a `StackAcresItem`, and `markStackAcresDonated` takes a bare string,
 * so this rides it without needing any type of its own.
 *
 * Rule 1's shape, applied to an item instead of Gold: the item leaves the
 * ledger before the donation is recorded, and a failure recording it refunds
 * the item.
 */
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
    throw new StackAcresRequestError(
      `You have no ${SECRET_ITEM_CATALOGUE[itemId].label} to donate.`,
      409,
      { round: await snapshots(profile.id, now) },
    );
  }

  const remaining = await adjustStackAcresSecretLedger(profile.id, itemId, -1);
  if (remaining === null) {
    throw new StackAcresRequestError("That moved on.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  try {
    // Whether this returns true (a genuine first donation) or false (already
    // in the register) is not this function's concern -- either way the item
    // is spent on the ritual. Only a THROW here means the donation did not
    // actually land, which is what earns a refund.
    await markStackAcresDonated(profile.id, itemId);
  } catch (error) {
    // Best-effort: a real failure here must surface as the donation's own
    // error, not get replaced by a second failure from the refund attempt.
    await adjustStackAcresSecretLedger(profile.id, itemId, 1).catch(() => null);
    throw error;
  }

  return view(profile, now);
}

/**
 * Consumes a held secret item to arm a one-shot crit-chance boost for the
 * player's very next harvest -- see lib/stackacres/secrets.ts's
 * `effectiveCritChance`, which `harvestStackAcres` reads this same ledger key
 * through.
 *
 * REFUSED OUTRIGHT, with no mutation, if a boost is already armed:
 * `effectiveCritChance` only ever reads a boolean "armed" state, not a count,
 * so a second armed boost stacked on the first would be invisible -- a player
 * must not be able to burn a second dice for nothing.
 */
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
    throw new StackAcresRequestError(
      "You already have a lucky boost armed for your next harvest.",
      409,
      { round: await snapshots(profile.id, now) },
    );
  }

  const held = await readStackAcresSecretLedgerQty(profile.id, itemId);
  if (held < 1) {
    throw new StackAcresRequestError(`You have no ${SECRET_ITEM_CATALOGUE[itemId].label} to use.`, 409, {
      round: await snapshots(profile.id, now),
    });
  }

  const remaining = await adjustStackAcresSecretLedger(profile.id, itemId, -1);
  if (remaining === null) {
    throw new StackAcresRequestError("That moved on.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  let armed: number | null;
  try {
    armed = await adjustStackAcresSecretLedger(profile.id, STACKACRES_DICE_BOOST_ARMED_KEY, 1);
  } catch (error) {
    // Best-effort: a real failure here must surface as the arming attempt's
    // own error, not get replaced by a second failure from the refund.
    await adjustStackAcresSecretLedger(profile.id, itemId, 1).catch(() => null);
    throw error;
  }
  if (armed === null) {
    await adjustStackAcresSecretLedger(profile.id, itemId, 1).catch(() => null);
    throw new StackAcresRequestError("Could not arm that boost.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  return view(profile, now);
}

/**
 * Trades a held secret item to Ray for an instant wipe of today's
 * remaining Land Maintenance -- see lib/stackacres/secrets.ts's
 * `nextUpkeepPaidAfterDiceTrade`, which raises today's paid-toward-upkeep
 * total the exact same raise-to/clamped-at-the-fee way a harvest's own
 * maintenance charge does.
 *
 * NEVER CALLS creditGoldByProfile: this only reshapes a target that
 * `raiseStackAcresUpkeep` (already reserved against nothing -- it moves no
 * Gold either, only reduces a future deduction) accepts or refuses. Refused
 * up front, before the item is even spent, when there is nothing left to
 * wipe today -- the same "check before the debit" shape every capacity/cap
 * ceiling in this file already uses.
 */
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
    throw new StackAcresRequestError(`You have no ${SECRET_ITEM_CATALOGUE[itemId].label} to trade.`, 409, {
      round: await snapshots(profile.id, now),
    });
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
    throw new StackAcresRequestError("There is no Land Maintenance owed today to wipe.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  const remaining = await adjustStackAcresSecretLedger(profile.id, itemId, -1);
  if (remaining === null) {
    throw new StackAcresRequestError("That moved on.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  let raised: boolean;
  try {
    raised = await raiseStackAcresUpkeep(profile.id, day, target);
  } catch (error) {
    // Best-effort: a real failure here must surface as the upkeep write's
    // own error, not get replaced by a second failure from the refund.
    await adjustStackAcresSecretLedger(profile.id, itemId, 1).catch(() => null);
    throw error;
  }
  if (!raised) {
    // Another tab settled today's bill (or raised it further) between the
    // read above and now -- the trade did not happen, so it must not be
    // spent for.
    await adjustStackAcresSecretLedger(profile.id, itemId, 1).catch(() => null);
    throw new StackAcresRequestError("That moved on.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  return view(profile, now);
}

/**
 * Decides whether a settled unit needs maintenance. The only randomness in
 * the feature, deliberately reachable from exactly one call site, and only
 * after a guarded write has confirmed a settlement actually happened.
 */
function rollMuck(stock: StackAcresStock): number | null {
  return secureRandom() < STACKACRES_MUCK_CHANCE ? STACKACRES_CATALOGUE[stock].muckFee : null;
}

/** What one harvest brought in, as the client renders the toast. */
export interface StackAcresHarvestResult {
  /** How many fields and pens were brought in together. */
  units: number;
  /** Produce actually credited to inventory, summed per item -- base yield
   *  plus any crit bonus folded in. See `critBonus` below for what it
   *  contributed. */
  tally: { item: MachineItemId; quantity: number }[];
  /** Every settled unit's yield valued at today's sell price, before any
   *  bonus -- a production figure for the ledger, not Gold paid (a harvest pays none) and not what landed in inventory
   *  (see `tally` for that). */
  gross: number;
  /** How many of the settled units came up weather-worn. */
  mucked: number;
  /** Whether this sweep rolled a critical harvest. */
  crit: boolean;
  /** Bonus units a crit added, summed per item. Empty when the roll missed. */
  critBonus: { item: StackAcresItem; quantity: number }[];
  /** Extra produce earned by manual crop care in this sweep. */
  careBonus: number;
}

/**
 * Brings in every ready field and pen at once and credits the lot to
 * inventory. Pays no Gold at all -- see this file's own header.
 *
 * THIS IS THE WHOLE HARVEST LOOP NOW, and it is a single credit rather than a
 * priced payout. What a sweep brought in is tallied by `settleHarvest` in
 * lib/stackacres/harvest.ts, which is pure and where the arithmetic is
 * tested; this function's own job is the guarded settlement and the bonuses
 * that ride on top of it.
 *
 * ALLOWED WHILE BANNED, same posture as resigning a duel: it only returns
 * produce already grown, and stranding a crop inside a suspended account's
 * farm forever is a punishment nobody designed.
 *
 * THE ORDER:
 *
 *   1. Tally the sweep (no Gold, no reservation -- there is nothing left to
 *      reserve against a ceiling that harvest no longer touches).
 *   2. Settle each unit under its own version guard. A unit that loses its
 *      race is simply not in the sweep -- null never credits.
 *   3. Roll the crit ONCE for the sweep, alongside the muck roll and for the
 *      same reason: after the guarded writes, so a refetch cannot re-roll
 *      it. A crit adds bonus UNITS to each settled line (`critBonusQuantity`,
 *      lib/stackacres/equipment.ts), not Gold.
 *   4. Re-tally against what actually settled.
 *   5. Credit inventory once per item (base + crit bonus), write the ledger.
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
  const rows = await rowsWithLives(profile.id);
  // A piped crop is never dry, so it ripens on its own clock; without this it
  // read as dry and could not be brought in.
  const irrigated = await irrigatedUnitIdsFor(profile.id, rows);
  // A Barn widens every hunger window, and readiness is gated on hunger, so
  // a collect has to ask the comforted question or a Barn farm would be
  // refused produce its own view says is ready.
  const comfort = await barnComfortFor(profile.id);
  // A sheep or cow that wandered off in the night cannot be collected from
  // today. The roll is a fact of its id and the server's day, so asking again
  // gives the same answer; the animal and its finished cycle are untouched.
  const away = await herdAwayFor(profile.id, rows, now);
  const day = await farmGrowDay(profile.id, now);
  const roundNow = async (): Promise<StackAcresRoundSnapshot> => ({
    units: toStackAcresUnitSnapshots(rows, now, day, irrigated, comfort, away),
    revision: await readStackAcresRevision(profile.id),
  });

  // A named set is the single-tap path; no set at all is "bring in everything
  // that is ready". Naming ONE unit that is not ready is answered with the
  // specific reason, because that tap was aimed at that unit and "nothing is
  // ready" would be a lie about it. A batch or a cascade brings in whatever it
  // still can: a crop in it may already have been picked by a tap that landed
  // first, and refusing the lot put every other crop in it back on screen.
  const named = input.unitIds && input.unitIds.length > 0 ? new Set(input.unitIds) : null;
  if (named && named.size === 1) {
    for (const unitId of named) {
      const row = rows.find((candidate) => candidate.id === unitId);
      if (!row || row.status !== "working") {
        throw new StackAcresRequestError("Nothing to collect here.", 404, { round: await roundNow() });
      }
      // A hog or steer makes nothing to collect. It is sold whole at the sale barn.
      if (isMarketLivestock(row.stock)) {
        throw new StackAcresRequestError(MARKET_ANIMAL_NOT_COLLECTED, 409, { round: await roundNow() });
      }
      if (row.life?.idle) {
        throw new StackAcresRequestError(IDLE_MESSAGES[row.life.idle](unitName(row)), 409, { round: await roundNow() });
      }
      const wandered = away.get(row.id);
      if (wandered) throw new StackAcresRequestError(HERD_AWAY_MESSAGES[wandered], 409, { round: await roundNow() });
      if (isStackAcresUnitHungry(row, now, comfort)) {
        throw new StackAcresRequestError("Feed them first.", 409, { round: await roundNow() });
      }
      // The client's clock is decoration; this is the answer that counts. An animal's timer is
      // backed by the store's own ready_at guard, and a crop by the row's version.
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

  // The tool, for the crit roll below. A crit pays bonus inventory now, not
  // Gold, so there is no reservation to size ahead of it any more -- see
  // lib/stackacres/equipment.ts's own header.
  const tool = await readStackAcresToolTier(profile.id);

  // Step 2. Bought stock never mucks and never leaves: the animal stays and
  // starts its next cycle the moment you take what it made. Muck is the cost
  // of turning ground over between sowings, and there is no gap between
  // sowings here to charge for.
  const settled: StoredStackAcresUnit[] = [];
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
          // A water source waters the new cycle from its start.
          wateredAt: irrigated.has(row.id) ? now : null,
          crop: restartCrop,
        }
      : null;
    const done = await collectStackAcresUnit(row, now, muckFee, restart);
    // Rule 2: a lost race did not happen here; whoever won it was credited instead.
    if (!done) return false;
    settled.push(row);
    if (muckFee !== null) mucked += 1;
    if (row.soilSlot !== null && enrichesSoil(row.stock)) {
      await markSoilEnriched(profile.id, row.soilSlot);
    }
    return true;
  };
  const lost: StoredStackAcresUnit[] = [];
  for (const row of ready) {
    if (!(await settle(row))) lost.push(row);
  }
  // A row can lose its guard only because something else stamped it (the Feed
  // Silo, a pipe watering it) and still be ready. Read those again and try
  // once more; one another harvest took is no longer working and is skipped.
  if (lost.length > 0) {
    const fresh = await rowsWithLives(profile.id);
    for (const was of lost) {
      const row = fresh.find((candidate) => candidate.id === was.id);
      if (row && isStackAcresUnitReady(row, now, day, irrigated.has(row.id), comfort)) await settle(row);
    }
  }

  if (settled.length === 0) {
    throw new StackAcresRequestError("That moved on.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  // A consumed Lucky Poker Dice (lib/stackacres/secrets.ts) arms a one-shot
  // crit-CHANCE boost for the very next harvest -- it widens the odds, never
  // the bonus itself. It is spent by being LIVE for this harvest, not refunded
  // on a miss, the same "you paid for a chance, not a guarantee" rule every
  // other crit-chance rung on the tool ladder already lives by. Claimed with
  // the atomic disarm before the roll, so two harvests in the air at once
  // cannot both roll with one boost. A disarm that fails (lost to a sibling,
  // or a hiccup) rolls without it and leaves the harvest standing.
  const diceBoostArmed =
    (await readStackAcresSecretLedgerQty(profile.id, STACKACRES_DICE_BOOST_ARMED_KEY)) >= 1;
  const diceBoost =
    diceBoostArmed &&
    (await adjustStackAcresSecretLedger(profile.id, STACKACRES_DICE_BOOST_ARMED_KEY, -1).catch(() => null)) !==
      null;
  const critChance = effectiveCritChance(stackacresToolTierDef(tool).critChance, diceBoost);

  // Step 3. The crit, rolled ONCE for the sweep and only now -- after the
  // guarded writes, beside the muck roll, for the identical reason: anything
  // reachable from a read can be re-rolled by pulling to refresh. Rolled at
  // `critChance`, not the tool's own base chance, so a claimed dice boost
  // actually applies.
  const critical = rollHarvestCrit(tool, secureRandom, critChance);

  // Step 4. Re-tally against what actually settled.
  const actual: HarvestSettlement =
    settled.length === ready.length ? planned : settleHarvest(settled.map(candidateOf));

  // Bonus units from a crit, one line at a time -- extra of whatever that
  // line already brought in, credited into the same tally position as the
  // rest of it. Valued off what actually settled, so a unit that lost its
  // race gets no crit bonus either.
  const critBonusTally = new Map<StackAcresItem, number>();
  if (critical) {
    for (const line of actual.lines) {
      const bonus = critBonusQuantity(line.quantity, tool);
      if (bonus > 0) critBonusTally.set(line.item, (critBonusTally.get(line.item) ?? 0) + bonus);
    }
  }

  const baseTally = harvestTally(actual);

  // Step 5. Credit inventory once per item -- base plus any crit bonus.
  // Best-effort per item, same posture the old Gold credit took: the
  // settlement above is already durable, and a credit hiccup here must not
  // turn a settled harvest into an error response, only report less than
  // what actually landed in the barn.
  const finalTally = new Map<MachineItemId, number>();
  for (const { item, quantity } of baseTally) {
    const inventoryItem: MachineItemId = item;
    finalTally.set(inventoryItem, (finalTally.get(inventoryItem) ?? 0) + quantity);
  }
  // Each successfully harvested wheat bed contributes three straw. A harvest crit adds only grain.
  const straw = actual.lines.filter((line) => line.stock === "wheat").length * 3;
  if (straw > 0) finalTally.set("straw", (finalTally.get("straw") ?? 0) + straw);
  for (const [item, bonus] of critBonusTally) finalTally.set(item, (finalTally.get(item) ?? 0) + bonus);

  // One transaction pays every item and bumps the revision, so a failed call paid nothing and trying
  // again cannot pay twice. Three tries; if all fail the units stay settled, the full tally is logged
  // for a manual credit, and the answer reports nothing landed.
  const credits = [...finalTally].map(([item, quantity]) => ({ item, quantity }));
  let credited: { item: MachineItemId; quantity: number }[] = [];
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      adoptCommittedRevision(await creditStackAcresHarvest(profile.id, credits));
      credited = credits;
      break;
    } catch (error) {
      console.error("stackacres.harvest_credit_failed", { profileId: profile.id, credits, attempt, error });
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 150));
    }
  }

  for (const line of actual.lines) {
    const row = settled.find((candidate) => candidate.id === line.unitId);
    if (!row) continue;
    await recordStackAcresHarvest({
      profileId: profile.id,
      unitId: line.unitId,
      stock: line.stock,
      stake: row.stake,
      // The line's own value at today's sell price -- a production figure,
      // not Gold paid (a harvest pays none). See lib/stackacres/harvest.ts's
      // own header on why `homestead_harvests.payout` still reads this way.
      payout: line.gold,
      startedAt: row.startedAt,
      collectedAt: now.toISOString(),
      // Bought stock spends nothing per cycle, so `stake` above is notional
      // for these rows. The flag is what lets a dashboard tell the difference
      // rather than counting a seed price nobody paid.
      permanent: row.permanent,
    });
  }

  // Step 7. The travelers' story counts what settled, one event per stock
  // kind, each carrying how many units of it came in -- after the credits
  // above, so a story hiccup can never cost a harvest (see recordStoryEvents).
  const settledByStock = new Map<StackAcresStock, number>();
  for (const row of settled) settledByStock.set(row.stock, (settledByStock.get(row.stock) ?? 0) + 1);
  const animalsCollected = settled.filter((row) => isHerdStock(row.stock)).length;
  await Promise.all([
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

/**
 * Brings in one ready crop and immediately sows the same crop back into the
 * same bed. This is intentionally a single server action so the client never
 * has to guess which bed became free or send a second request with a stale
 * crop id.
 *
 * Harvest settlement remains the authority and happens first. If the player
 * has no seed, or the bed was changed by another action in the small gap
 * between settlement and sowing, the harvest still stands and the seed is
 * never consumed. That is the safe failure mode: a missed replant is visible,
 * but produce and seeds cannot disappear together.
 */
export async function replantStackAcres(
  token: string,
  unitIdInput: string,
  now = new Date(),
): Promise<StackAcresView & { harvest: StackAcresHarvestResult; replanted: boolean; replantError?: string }> {
  const profile = await ensureProfile(token);
  const unitId = parseUnitId(unitIdInput);
  const row = await getStackAcresUnit(profile.id, unitId);
  if (!row || row.status !== "working" || !isStackAcresCrop(row.stock)) {
    throw new StackAcresRequestError("Only a ready crop can be replanted.", 409, {
      round: await snapshots(profile.id, now),
    });
  }
  if (row.soilSlot === null) {
    throw new StackAcresRequestError("That crop has no bed to replant.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  const soil = soilMapFor(await listStackAcresSoilTiles(profile.id));
  const bed = soilSlotTile(soil, row.soilSlot);
  if (!bed) {
    throw new StackAcresRequestError("That crop's bed is no longer available.", 409, {
      round: await snapshots(profile.id, now),
    });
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

/**
 * Sends every ready hog and steer to Hank's sale barn and pays for the load.
 *
 * Only animals that are home and fed go: one that wandered off in the night
 * or is hungry stays on the farm, the same rule `collect` keeps. Each one is
 * taken off the farm by its own version-guarded delete, which lands at most
 * once, so two shipments racing for the same hog can only ever pay for it
 * once between them. The Gold is added up over the rows that actually came
 * off, the day's upkeep is taken out of it the way a sale does, and it is
 * paid in ONE ledgered credit keyed by those rows.
 */
export async function shipStackAcresLivestock(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { shipped: StackAcresShipment }> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  // The Feed Silo settles first, so an animal it would have fed on time ships on time.
  await runFeedSilo(profile.id, now);
  const rows = await listStackAcresUnits(profile.id);
  const comfort = await barnComfortFor(profile.id);
  const away = await herdAwayFor(profile.id, rows, now);

  const market = rows.filter((row) => isMarketLivestock(row.stock));
  const ready = market.filter((row) => !away.has(row.id) && isStackAcresUnitReady(row, now, 0, false, comfort));
  if (ready.length === 0) {
    throw new StackAcresRequestError(
      market.length === 0 ? "You have no hogs or steers to sell." : "Nothing is ready to sell yet.",
      409,
      { round: await snapshots(profile.id, now) },
    );
  }

  const lines: ShippedAnimal[] = [];
  for (const row of ready) {
    const line = shippedLine(row);
    if (line) lines.push(line);
  }

  // The animals leave and the Gold owed for them is written down in one step.
  const gold = shipmentGold(lines);
  const receipt = await recordPayout(profile.id, now, {
    kind: "stackacres_ship",
    source: { type: "livestock", units: ready.filter((row) => lines.some((line) => line.unitId === row.id)) },
    gross: gold,
    fee: await landFee(profile.id),
  });
  if (!receipt) {
    throw new StackAcresRequestError("That moved on.", 409, { round: await snapshots(profile.id, now) });
  }

  for (const row of ready) {
    const line = lines.find((candidate) => candidate.unitId === row.id);
    if (!line) continue;
    await recordStackAcresHarvest({
      profileId: profile.id,
      unitId: row.id,
      stock: row.stock,
      stake: row.stake,
      payout: line.gold,
      startedAt: row.startedAt,
      collectedAt: now.toISOString(),
      permanent: row.permanent,
    });
  }

  await payReceipt(receipt, profile.id);

  return {
    ...(await view(await ensureProfile(token), now)),
    shipped: { animals: lines, gold, paid: receipt.net },
  };
}

/* ------------------------------------------------------------------ */
/* Processing: wheat, machines, Town Contracts                         */
/* ------------------------------------------------------------------ */

/**
 * LEGACY: sows one wheat plot, with Gold. Wheat is a bed crop now, so no route
 * or client reaches this; it stays only so `workStackAcres` keeps a tested path
 * for collecting any plot that was sown before that. Delete it with the
 * `homestead_wheat_plots` table once none are left (there were none in flight
 * on 2026-09-19).
 */
export async function sowStackAcresWheat(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);

  const plots = await listStackAcresWheatPlots(profile.id);
  if (plots.length >= WHEAT_PLOT_CAP) {
    throw new StackAcresRequestError(
      `You already have ${WHEAT_PLOT_CAP} Wheat plots growing. Wait for one to ripen.`,
      409,
      { round: await snapshots(profile.id, now) },
    );
  }

  // Rule 1: the Gold leaves first.
  const debited = await spendGoldByProfile(profile.id, WHEAT_SEED_COST);
  if (!debited) {
    throw new StackAcresRequestError(
      `Wheat seed costs ${WHEAT_SEED_COST.toLocaleString()} Gold.`,
      400,
      { round: await snapshots(profile.id, now) },
    );
  }

  try {
    await createStackAcresWheatPlot(profile.id, {
      startedAt: now,
      readyAt: new Date(now.getTime() + WHEAT_DURATION_MS),
    });
  } catch (error) {
    await refundGold(profile.id, WHEAT_SEED_COST);
    throw error;
  }

  return view(debited, now);
}

/** Places a machine outright, with Gold. A pure sink, never sold back --
 *  same category as `expandStackAcresCapacity`. */
/**
 * Spends a purchase's gathered materials, and hands back the undo.
 *
 * ONE HELPER FOR BOTH BUYERS (a machine, a pen slot), so
 * rule 1's refund path is written once. Materials go before Gold everywhere
 * this is used: a handful of Wood is cheaper to put back than a Gold spend
 * that then fails, and `adjustStackAcresInventory` returning null is the
 * authority on "not enough", never a count read beforehand.
 *
 * A short line throws, having already put back whatever left. The returned
 * `refund` is for the caller's own later failures (the Gold spend, the write
 * the spend paid for) and is safe to call once.
 */
async function spendStackAcresMaterials(
  profileId: string,
  materials: readonly { readonly item: MachineItemId; readonly quantity: number }[],
  now: Date,
  short: (material: { readonly item: MachineItemId; readonly quantity: number }) => string,
): Promise<{ refund: () => Promise<void> }> {
  const taken: { readonly item: MachineItemId; readonly quantity: number }[] = [];
  const refund = async (): Promise<void> => {
    for (const material of taken) {
      await adjustStackAcresInventory(profileId, material.item, material.quantity);
    }
  };
  for (const material of materials) {
    const remaining = await adjustStackAcresInventory(profileId, material.item, -material.quantity);
    if (remaining === null) {
      await refund();
      throw new StackAcresRequestError(short(material), 400, { round: await snapshots(profileId, now) });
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
    throw new StackAcresRequestError(`The ${def.label} isn't built any more.`, 409, {
      round: await snapshots(profile.id, now),
    });
  }

  const machines = await listStackAcresMachines(profile.id);
  // One of each kind, checked here for a clean 409; the database's own
  // `homestead_machines_one_per_kind` index is the guard a race cannot get
  // past, and `createStackAcresMachine` treats its 23505 like a lost race.
  if (machines.some((machine) => machine.kind === kind)) {
    throw new StackAcresRequestError(`You already have a ${def.label}.`, 409, {
      round: await snapshots(profile.id, now),
    });
  }
  if (machines.length >= MACHINE_CAP) {
    throw new StackAcresRequestError(
      `You already have ${MACHINE_CAP} machines placed. That is all the room there is for now.`,
      409,
      { round: await snapshots(profile.id, now) },
    );
  }

  // Rule 1: every stake leaves before the machine exists. Materials go
  // first (cheaper to refund a handful of Wood or Stone than Gold if the
  // Gold spend then comes up short), Gold second.
  const { refund: refundMaterials } = await spendStackAcresMaterials(
    profile.id,
    def.materials ?? [],
    now,
    (material) =>
      `A ${def.label} needs ${material.quantity.toLocaleString()} ${machineItemNoun(material.item, material.quantity)}.`,
  );

  const debited = await spendGoldByProfile(profile.id, def.placeCost);
  if (!debited) {
    await refundMaterials();
    throw new StackAcresRequestError(`A ${def.label} costs ${def.placeCost.toLocaleString()} Gold.`, 400, {
      round: await snapshots(profile.id, now),
    });
  }

  try {
    await createStackAcresMachine(profile.id, kind, now);
  } catch (error) {
    await refundGold(profile.id, def.placeCost);
    await refundMaterials();
    throw error;
  }

  return view(debited, now);
}

/** The player's own aging machine (the Vat or the Preserves Cellar), or a
 *  404. Neither takes a new batch any more; a batch sealed before that can
 *  still be collected. */
async function requireAgingMachine(profileId: string, kind: "vat" | "cellar", now: Date) {
  const machines = await listStackAcresMachines(profileId);
  const machine = machines.find((candidate) => candidate.kind === kind);
  if (!machine) {
    throw new StackAcresRequestError(
      kind === "vat" ? "Place a Fermenting Vat first." : "Build the Preserves Cellar first.",
      404,
      { round: await snapshots(profileId, now) },
    );
  }
  return machine;
}

/**
 * Collects whatever tier the sealed batch has reached and pays for it.
 *
 * The manifest is deleted under a once-only guard and the receipt for its Gold,
 * less today's Land Maintenance, is written in the same step.
 */
export async function collectStackAcresVat(
  token: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  return collectStackAcresAging(token, "vat", AGING_TIERS, now);
}

/** The Preserves Cellar's collect: the Vat's, on the Cellar's ladder. */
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
    throw new StackAcresRequestError(`Nothing is sealed in ${place}.`, 404, {
      round: await snapshots(profile.id, now),
    });
  }

  const elapsedMs = now.getTime() - Date.parse(manifest.sealedAt);
  const tier = vatTierForElapsed(elapsedMs, tiers);
  if (!tier) {
    throw new StackAcresRequestError(
      `Still aging. Come back once it reaches ${tiers[0].label} quality.`,
      409,
      { round: await snapshots(profile.id, now) },
    );
  }
  const gold = agedGoldValue(manifest.baseGoldValue, tier);

  // The batch leaves and the Gold owed for it is written down in one step.
  const receipt = await recordPayout(profile.id, now, {
    kind: `stackacres_${kind}_collect`,
    source: { type: "aging", manifest },
    gross: gold,
    fee: await landFee(profile.id),
  });
  if (!receipt) {
    throw new StackAcresRequestError("That batch was already collected.", 409, {
      round: await snapshots(profile.id, now),
    });
  }
  // `vatCollected.gold` below is the batch's full worth; the receipt carries what's left after the land fee.
  await payReceipt(receipt, profile.id);

  return {
    ...(await view(await ensureProfile(token), now)),
    // Named for the Vat, which came first; the Cellar's collect fills the
    // same field.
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
 * The idle-worker pass: brings in every ripe wheat plot, starts every idle
 * machine that now has enough input, and collects every machine that has
 * finished. NO GOLD MOVES HERE AT ALL -- everything below is inventory only.
 *
 * THIS IS THE WORKER'S WHOLE "TASK QUEUE" for now, and the shape is
 * deliberate. StackAcres has never run a background job -- every clock in it
 * (a crop's growth, an animal's hunger, a Mill's own countdown) is a pure
 * function of `now`, settled lazily by whichever request happens to touch it
 * next; see ./units.ts's header. A literal ticking queue that assigns a
 * worker to a task and waits on it would be the first exception to that in
 * the whole feature. So instead: the client calls this action periodically
 * (a short poll, the same shape the PvP duel and cribbage shells already run
 * as a Realtime backup), and each call does every piece of work that has
 * become possible since the last one, all at once, all idempotent. A second
 * call a moment later simply finds nothing left to do.
 *
 * A walking NPC once answered this call on the client, as pure presentation
 * over an already-settled write; he was scrapped 2026-09-04. The property he
 * relied on still holds and is worth stating for whatever replaces him: this
 * function settles the work and says what it settled, so anything animating
 * the result reads that afterwards and never gates it.
 *
 * Every step here is its own guarded, at-most-once settlement, and a step
 * failing (a lost race to a second tab, most likely) never blocks the steps
 * after it -- there is no reservation to release and no Gold to refund,
 * since nothing here spends any.
 */
export interface StackAcresWorkResult {
  wheatCollected: number;
  machinesStarted: number;
  machinesCollected: number;
  /** Servings the Feed Silo handed out on this pass. */
  siloServings: number;
  /** Set when this pass collected the farm's first bread. */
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

export async function workStackAcres(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { work: StackAcresWorkResult }> {
  const profile = await ensureProfile(token);
  const siloServings = await runFeedSilo(profile.id, now);

  let wheatCollected = 0;
  const wheatPlots = await listStackAcresWheatPlots(profile.id);
  for (const plot of wheatPlots) {
    if (!isWheatPlotReadyRow(plot, now)) continue;
    const settled = await collectStackAcresWheatPlot(plot, now);
    if (!settled) continue; // Lost race to a concurrent call; nothing to credit.
    try {
      await adjustStackAcresInventory(profile.id, "wheat", WHEAT_YIELD_QUANTITY);
      wheatCollected += 1;
    } catch (error) {
      console.error("stackacres.wheat_credit_failed", { profileId: profile.id, plotId: plot.id, error });
      continue;
    }
    try {
      // Wheat keeps its established inventory ID for live-farm compatibility;
      // Straw is the new predictable byproduct reserved for the coop/bedding
      // economy. It is credited separately so a material-write hiccup cannot
      // make an already-settled Wheat plot appear uncollected.
      await adjustStackAcresInventory(profile.id, "straw", 3);
    } catch (error) {
      console.error("stackacres.straw_credit_failed", { profileId: profile.id, plotId: plot.id, error });
    }
  }

  let machinesStarted = 0;
  let machinesCollected = 0;
  let goal: ChapterGoal | undefined;
  // What each collected run made, for the travelers' story (see the end).
  const processedEvents: StoryEvent[] = [];
  const machines = await listStackAcresMachines(profile.id);
  for (const machine of machines) {
    if (machine.status === "idle") {
      // INSTANT recipes are never auto-started here. They have no run to
      // collect, so starting one on the player's behalf would silently spend
      // their milk the moment a poll came round -- a Dairy is a choice
      // (`processRecipe`), a Mill is a queue. Only queued recipes belong to
      // the worker pass.
      if (!(AUTO_START_MACHINES as readonly string[]).includes(machine.kind)) continue;
      const recipe = recipesForMachine(machine.kind).find((id) => !isInstantRecipe(id));
      if (!recipe) continue;
      const def = RECIPE_CATALOGUE[recipe];
      // Rule 1: every input leaves inventory before the run that consumes it
      // exists. `adjustStackAcresInventory` is the real, atomic guard -- a
      // prior read of the inventory (in `view`) can be stale, but this call
      // cannot be. Looped rather than a single call so it works for any
      // recipe, however many inputs it takes.
      const debited: { item: MachineItemId; quantity: number }[] = [];
      let short = false;
      for (const input of def.inputs) {
        const afterDebit = await adjustStackAcresInventory(profile.id, input.item, -input.quantity);
        if (afterDebit === null) {
          short = true;
          break;
        }
        debited.push(input);
      }
      if (short) {
        // Not enough on hand for every input; give back whatever already
        // left before trying the next machine.
        for (const input of debited) {
          await adjustStackAcresInventory(profile.id, input.item, input.quantity).catch(() => null);
        }
        continue;
      }
      const started = await startStackAcresMachine(
        machine,
        now,
        new Date(now.getTime() + def.processingMs),
        recipe,
        def.output.quantity,
      );
      if (!started) {
        // Lost the race to start this exact machine (a concurrent call got
        // there first): give every input back, exactly like `feedStackAcres`
        // refunds a spent serving on a lost race.
        for (const input of def.inputs) {
          await adjustStackAcresInventory(profile.id, input.item, input.quantity).catch(() => null);
        }
        continue;
      }
      machinesStarted += 1;
    } else if (isMachineDone(machine, now)) {
      // Read off the ROW, not off RECIPE_CATALOGUE: what this batch pays was
      // snapshotted when it started, so a retune landing mid-run cannot
      // change it. A row with no snapshot predates the migration that added
      // the column and is skipped rather than guessed at -- it collects on
      // the next pass once someone repairs it, and guessing would be the one
      // way to credit an output the player never started.
      const settled = await collectStackAcresMachine(machine, now);
      if (!settled) continue; // Lost race; nothing to credit.
      if (!machine.recipeId || machine.unitsProcessing <= 0) {
        console.error("stackacres.machine_run_missing_recipe", {
          profileId: profile.id,
          machineId: machine.id,
        });
        continue;
      }
      const output = RECIPE_CATALOGUE[machine.recipeId].output.item;
      const credited = machine.unitsProcessing;
      try {
        await adjustStackAcresInventory(profile.id, output, credited);
        machinesCollected += 1;
        processedEvents.push({ kind: "processed", recipe: machine.recipeId, count: credited });
        goal = (await recordChapterGoal(profile.id, output)) ?? goal;
      } catch (error) {
        console.error("stackacres.machine_output_credit_failed", {
          profileId: profile.id,
          machineId: machine.id,
          error,
        });
      }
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

/** ./wheat-plot.ts's own `isWheatPlotReady`, restated under a name that does
 *  not collide with the store's row type in this file's import list. */
function isWheatPlotReadyRow(row: Pick<StoredWheatPlot, "readyAt">, now: Date): boolean {
  return Date.parse(row.readyAt) <= now.getTime();
}

/**
 * Runs one batch of a recipe for this player.
 *
 * TAKES A PROFILE ID, NOT A SESSION TOKEN, unlike every other exported action
 * in this file. That is deliberate: this is the piece the atomicity argument
 * lives in, and keeping authentication out of it means a test can drive the
 * money-shaped path directly without minting a session.
 * `processStackAcresRecipe` below is the token-taking wrapper the route uses,
 * and it is the only caller that should exist.
 *
 * TWO PACINGS, one entry point (see lib/stackacres/recipes.ts's header):
 *
 *   - An INSTANT recipe (Dairy, Loom, Stew Pot, Counter) settles in one RPC:
 *     the input debit and the output credit are one transaction, so there is
 *     no window where the milk is gone and the cheese never arrived. No queue
 *     row is written at all. A run of several batches is the same one
 *     transaction with every quantity scaled.
 *   - A QUEUED recipe (Mill, Oven) debits the input, then starts the machine under
 *     its version guard, snapshotting `recipe_id`/`units_processing` onto the
 *     row. A lost start refunds the input, exactly as `workStackAcres` does.
 *
 * NO GOLD MOVES HERE, in either branch. Every input and output is inventory.
 *
 * `null` from the store is a REFUSAL, never a partial write -- it means the
 * player did not have enough, checked under a row lock. That is answered as a
 * 409 so the client can tell it apart from an ambiguous failure and roll its
 * optimistic update back; see lib/stackacres/optimistic-recipe.ts.
 */
export interface ProcessRecipeResult {
  recipe: RecipeId;
  /** Set for an instant recipe: the byproduct is already in the inventory.
   *  Null for a queued one, which has only just started. */
  produced: { item: MachineProcessedItem; quantity: number } | null;
  /** Set for a queued recipe: when `workStackAcres` will be able to collect
   *  it. Null for an instant one, which has nothing to collect. */
  readyAt: string | null;
  /** Set when this made the farm's first of a chapter food. */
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
    // One transaction: every input's negative delta under its own row lock,
    // then the positive delta on the byproduct. Null means the lock-guarded
    // check refused some input and NOTHING was written. A one-input recipe
    // uses the single-input RPC; the rest need the multi one. Either way a run
    // of N batches is one call with every quantity times N.
    const inputs = scaledInputs(recipeId, batches);
    const output = { item: def.output.item, quantity: def.output.quantity * batches };
    const total =
      inputs.length === 1
        ? await processStackAcresRecipe(profileId, inputs[0], output)
        : await processStackAcresRecipeMulti(profileId, inputs, output);
    if (total === null) throw shortfall();
    return { recipe: recipeId, produced: output, readyAt: null };
  }

  // Rule 1: every input leaves inventory before the run that consumes it
  // exists. Looped, since the Oven's queued recipes take several inputs.
  const debited: { item: MachineItemId; quantity: number }[] = [];
  let short = false;
  for (const input of def.inputs) {
    const afterDebit = await adjustStackAcresInventory(profileId, input.item, -input.quantity * batches);
    if (afterDebit === null) {
      short = true;
      break;
    }
    debited.push(input);
  }
  if (short) {
    for (const input of debited) {
      await adjustStackAcresInventory(profileId, input.item, input.quantity * batches).catch(() => null);
    }
    throw shortfall();
  }

  // A run of N batches takes N times as long and pays N times the output when collected: the same wait as N
  // single taps, started with one.
  const readyAt = new Date(now.getTime() + def.processingMs * batches);
  const started = await startStackAcresMachine(
    machine,
    now,
    readyAt,
    recipeId,
    def.output.quantity * batches,
  );
  if (!started) {
    // Lost the race to start this exact machine; give every input back.
    for (const input of def.inputs) {
      await adjustStackAcresInventory(profileId, input.item, input.quantity * batches).catch(() => null);
    }
    throw new StackAcresRequestError("That machine just started something else.", 409);
  }

  return { recipe: recipeId, produced: null, readyAt: readyAt.toISOString() };
}

/** The route's entry point: resolves the session, then runs `processRecipe`
 *  and returns the refreshed view alongside what it made. */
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

/** The goods a contract may ask this farm for: a machine for them and every input within reach
 *  (lib/stackacres/contracts.ts's `contractableItems`). */
async function contractableFor(profileId: string) {
  const [machines, units, inventory] = await Promise.all([
    listStackAcresMachines(profileId),
    listStackAcresUnits(profileId),
    readStackAcresInventory(profileId),
  ]);
  return contractableItems({
    machineKinds: machines.map((machine) => machine.kind),
    ownedStocks: units.map((unit) => unit.stock),
    inventory,
  });
}

/** Posts a new open Town Contract, if this player does not already have one.
 *  Spends and moves nothing -- see lib/stackacres/contracts.ts's header for
 *  why there is ever only one. */
export async function requestStackAcresContract(
  token: string,
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);

  const existing = await readStackAcresOpenContract(profile.id);
  if (existing) {
    throw new StackAcresRequestError("The town already has a contract open for you.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  // Only ever ask for goods this farm has a machine for. With one open
  // contract at a time and no way to cancel one, an unfulfillable contract is
  // not a bad draw -- it is a permanent block on every future one. See
  // lib/stackacres/contracts.ts's header.
  const producible = await contractableFor(profile.id);
  const def = drawContract(producible, secureRandom, { profile: profile.id, day: await farmGrowDay(profile.id, now) });
  if (!def) {
    throw new StackAcresRequestError(
      "The town has nothing to ask for yet. Place a machine first.",
      409,
      { round: await snapshots(profile.id, now) },
    );
  }
  // A null here means a concurrent tab posted one first -- not an error, the
  // view below simply shows whichever one won.
  await createStackAcresContract(profile.id, def);

  return view(profile, now);
}

/**
 * Passes on the open contract and draws another, at most once per UTC day.
 *
 * MOVES NOTHING. No Gold, no goods, no Influence -- a pass is the release
 * valve on a board that is one slot wide and has no cancel (see
 * lib/stackacres/contracts.ts's header), so it is the one contract path with
 * no money ordering to get right.
 *
 * THE DAY LIMIT IS READ OFF THE ROWS, not stored as a counter: the newest
 * passed contract's `resolved_at` is when the last pass was spent. Same
 * "derive it from a permanent fact" posture as the milestone flags, and it
 * means there is no counter to reset at midnight.
 *
 * The status guard on the write is what makes a double-tapped pass spend one
 * day rather than two: the second request finds the row already passed and
 * is refused before it can draw anything.
 */
export async function passStackAcresContract(
  token: string,
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);

  const existing = await readStackAcresOpenContract(profile.id);
  if (!existing) {
    throw new StackAcresRequestError("There is no contract to pass on.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  const today = stackacresExchangeDay(now);
  if (contractPassSpent(await readStackAcresLastContractPassDay(profile.id), today)) {
    throw new StackAcresRequestError(
      "You have already passed on an order today. The town will hold this one until tomorrow.",
      409,
      { round: await snapshots(profile.id, now) },
    );
  }

  const passed = await passStoredContract(existing, now);
  if (!passed) {
    // Another tab resolved it first -- filled or passed. Either way this
    // request must not also spend the day.
    throw new StackAcresRequestError("That contract is already settled.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  // Draw the replacement the same way `requestStackAcresContract` does, off
  // what this farm can actually make. A farm with no machine left to make
  // anything simply ends up with an empty board, exactly as it would after
  // filling one.
  const producible = await contractableFor(profile.id);
  const def = drawContract(producible, secureRandom, { profile: profile.id, day: await farmGrowDay(profile.id, now) });
  if (def) await createStackAcresContract(profile.id, def);

  return view(profile, now);
}

/**
 * Trades a fulfilled contract's processed goods for Gold and Town Influence.
 *
 * The goods leave, the contract closes, Influence lands and a receipt for the
 * Gold (less today's Land Maintenance) is written in one step, then the receipt
 * is paid. The contract can only be closed once.
 */
export async function fulfillStackAcresTownContract(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { contractReward: { gold: number; influence: number } }> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);

  const contract = await readStackAcresOpenContract(profile.id);
  if (!contract) {
    throw new StackAcresRequestError("There is no contract open right now.", 404, {
      round: await snapshots(profile.id, now),
    });
  }

  const inventory = await readStackAcresInventory(profile.id);
  if (!canFulfillContract(inventoryQuantity(inventory, contract.item), contract)) {
    throw new StackAcresRequestError(
      `This contract needs ${machineItemLabel(contract.item, contract.quantity)}.`,
      409,
      { round: await snapshots(profile.id, now) },
    );
  }

  // The goods leave, the contract closes, the Influence lands and the Gold owed is written down in one step.
  const receipt = await recordPayout(profile.id, now, {
    kind: "stackacres_contract",
    source: { type: "contract", contract },
    gross: contract.goldReward,
    fee: await landFee(profile.id),
  });
  if (!receipt) {
    throw new StackAcresRequestError("That contract was already settled.", 409, {
      round: await snapshots(profile.id, now),
    });
  }
  // `contractReward.gold` below is the full reward; the receipt carries what's left after the land fee.
  await payReceipt(receipt, profile.id);

  await recordStoryEvents(profile.id, [{ kind: "contract-fulfilled" }], now);
  return {
    ...(await view(await ensureProfile(token), now)),
    contractReward: { gold: contract.goldReward, influence: contract.influenceReward },
  };
}

/** What the supply bus needs to know of a farm. */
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

/** Stores the supply bus's manifest before an action runs, once the bus is a day away. Never throws; moves nothing. */
export async function storeStackAcresSupplyBusBeforeAction(token: string, now = new Date()): Promise<void> {
  const profile = await ensureProfile(token);
  await storeSupplyBusBeforeAction(profile.id, await busFarmFor(profile.id), await readStackAcresClockOffset(profile.id), now, async () => (await readGrocery(profile.id)) !== null);
}

const BUS_REFUSALS = {
  "not-here": "The bus isn't at the market square right now.",
  "not-wanted": "The bus has all it needs of that.",
  "none-to-load": "You have none of that in the barn.",
  busy: "The bus was busy. Try that again.",
} as const;

/** Puts goods from the barn on the supply bus. Pays nothing: the Gold comes when the bus leaves. */
export async function loadStackAcresSupplyBus(
  token: string,
  input: { item: string; quantity: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  if (!isMachineItem(input.item) || !Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw new StackAcresRequestError("Load a real amount of something the bus wants.", 400, { round: await snapshots(profile.id, now) });
  }
  // The bus is the Market's mass supply run. Until the Market is theirs, the town's orders are the local ones.
  if ((await readGrocery(profile.id)) === null) {
    throw new StackAcresRequestError("The supply bus is for the Market. Take it over from Mr. Marlowe first.", 400, { round: await snapshots(profile.id, now) });
  }
  const result = await loadSupplyBus(profile.id, await busFarmFor(profile.id), input.item, input.quantity, await readStackAcresClockOffset(profile.id), now);
  if (!result.ok) {
    throw new StackAcresRequestError(BUS_REFUSALS[result.reason], result.reason === "busy" ? 409 : 400, { round: await snapshots(profile.id, now) });
  }
  return view(await ensureProfile(token), now);
}

/** Sends off every supply bus that has left, paying what was loaded (and the bonus on a full one). Once each. */
export async function settleStackAcresSupplyBuses(token: string, now = new Date()): Promise<StackAcresView & { busSettled: { settled: number; gold: number } }> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  const { unpaid, ...busSettled } = await settleSupplyBuses(profile.id, await readStackAcresClockOffset(profile.id), now);
  // 500, not 503: resending would find the bus already gone.
  if (unpaid) throw new StackAcresRequestError(PAYOUT_OWED, 500);
  return { ...(await view(await ensureProfile(token), now)), busSettled };
}

/**
 * Takes one finished Daily Farm Board line's reward.
 *
 * A CLAIM, not an auto-credit, and lib/stackacres/farm-board.ts's
 * `advanceFarmBoard` has the reasoning: a reward that fired inside whatever
 * action happened to finish a line would put a Gold credit in every farm
 * action, which is the one thing the currency wall below exists to stop.
 * The money itself is not moved here -- `claimFarmBoardReward` records the
 * claim with a payout receipt and pays that, so this function holds no faucet
 * of its own and a retried tap pays nothing twice.
 *
 * Refusals are plain 400s with a line the Journal can show. An unfinished
 * line is the common one (two taps racing the same last swing); a code this
 * deploy no longer has is the other.
 */
export async function claimStackAcresFarmBoard(
  token: string,
  code: string,
  now = new Date(),
): Promise<StackAcresView & { farmBoardClaim: { gold: number; influence: number } }> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  const claim = await claimFarmBoardReward(profile.id, code, now);
  if (!claim.ok) {
    throw new StackAcresRequestError(FARM_BOARD_REFUSALS[claim.reason], 400, {
      round: await snapshots(profile.id, now),
    });
  }
  if (claim.unpaid) throw new StackAcresRequestError(PAYOUT_OWED, 500);
  return {
    ...(await view(await ensureProfile(token), now)),
    farmBoardClaim: { gold: claim.entry.goldReward, influence: claim.entry.influenceReward },
  };
}

/**
 * Stores today's and this week's Farm Board before an action runs, if either
 * is not stored yet. The route calls it ahead of every action, which is what
 * lets a read stay write-free. It never throws and moves no Gold.
 */
export async function storeStackAcresFarmBoardBeforeAction(token: string, now = new Date()): Promise<void> {
  const profile = await ensureProfile(token);
  await storeFarmBoardBeforeAction(profile.id, now, async () => {
    const [rows, seedStock, machines] = await Promise.all([
      listStackAcresUnits(profile.id),
      readStackAcresSeedStock(profile.id),
      listStackAcresMachines(profile.id),
    ]);
    return farmBoardFacts(
      rows.map((row) => row.stock),
      seedStock,
      machines.map((machine) => machine.kind),
    );
  });
}

const FARM_BOARD_REFUSALS: Record<"unknown" | "unfinished" | "already-claimed" | "conflict", string> = {
  unknown: "That job is not on your board.",
  unfinished: "That job is not finished yet.",
  "already-claimed": "You have already taken that reward.",
  conflict: "Your board was busy. Try that again.",
};

/**
 * Sells inventory for Gold, at any time, at that item's own sell price. The
 * new baseline income path -- see this file's own header for why this,
 * `fulfillStackAcresTownContract` and `collectStackAcresVat` are the only
 * three functions here that may ever credit Gold.
 *
 *   1. The goods leave, today's Land Maintenance comes off and a receipt is
 *      written, all in one step (lib/server/stackacres-sale-store.ts).
 *   2. The receipt is paid, keyed on its own id. A retry under the same `key`
 *      finds the receipt and only finishes the payment.
 */
export async function sellStackAcresItem(
  token: string,
  input: { item: string; quantity: number; buyer: string; key: string },
  now = new Date(),
): Promise<StackAcresView & { sold: { item: MachineItemId; quantity: number; gold: number; net: number } }> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);

  if (!isMachineItem(input.item)) {
    throw new StackAcresRequestError("That is not something you can sell.", 400, {
      round: await snapshots(profile.id, now),
    });
  }
  const item: MachineItemId = input.item;
  if (machineItemSellPrice(item) <= 0) {
    throw new StackAcresRequestError(`${machineItemNoun(item, 1)} is a farm material, not a sale good.`, 400, {
      round: await snapshots(profile.id, now),
    });
  }
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw new StackAcresRequestError("Sell a positive amount.", 400, {
      round: await snapshots(profile.id, now),
    });
  }

  // Each item has one buyer in town (lib/stackacres/town-buyers.ts). The
  // wrong one turns it away before anything moves.
  if (!isTownBuyer(input.buyer) || !buyerTakes(input.buyer, item)) {
    const rightBuyer = townBuyerFor(item);
    if (rightBuyer === null) {
      throw new StackAcresRequestError(
        `Nobody in town buys ${machineItemNoun(item, 2)}. Keep it for building.`,
        400,
        { round: await snapshots(profile.id, now) },
      );
    }
    const right = TOWN_BUYERS[rightBuyer];
    const asked = isTownBuyer(input.buyer) ? TOWN_BUYERS[input.buyer].name : "They";
    throw new StackAcresRequestError(
      `${asked} doesn't buy ${machineItemNoun(item, 2)}. ${right.name} does, at ${right.place}.`,
      400,
      { round: await snapshots(profile.id, now) },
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
    throw new StackAcresRequestError("Not enough on hand.", 409, { round: await snapshots(profile.id, now) });
  }
  const { receipt } = sale;

  try {
    await payStackAcresSale(receipt, profile.id);
    return {
      ...(await view(await ensureProfile(token), now)),
      sold: { item, quantity: receipt.quantity, gold: receipt.gross, net: receipt.net },
    };
  } catch (error) {
    // 503: the client sends the same key again, which finds the receipt and finishes it.
    console.error("stackacres.sale_unfinished", { receipt: receipt.id, error });
    throw new StackAcresRequestError("Your sale is saved and the payment is still going through.", 503);
  }
}

/* ------------------------------------------------------------------ */
/* Sprinklers                                                          */
/* ------------------------------------------------------------------ */

/**
 * Stamps the crops a sprinkler layout waters, after it changes, so pulling a
 * sprinkler later starts the drought from that moment rather than
 * retroactively. `before` is the coverage as it stood before the change, which
 * is also who gets the fresh start when a sprinkler is picked up. A lost version race is harmless:
 * the next layout change, or a manual Water, settles it.
 */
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

/**
 * Puts one sprinkler up on a soil square (lib/stackacres/sprinklers.ts).
 *
 * Open grass only, and never on a bed, a fence piece or another sprinkler.
 * The Wood and Stone leave in the same transaction the sprinkler goes up in
 * (`place_homestead_sprinkler`), so there is nothing to refund. No Gold moves.
 */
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
    throw new StackAcresRequestError(BUILDING_IN_THE_WAY, 409, { round: await snapshots(profile.id, now) });
  }
  if (paths.some((piece) => piece.tx === mx && piece.ty === my)) {
    throw new StackAcresRequestError(PATH_IN_THE_WAY, 409, { round: await snapshots(profile.id, now) });
  }
  const memoryTaken =
    beds.some((bed) => bed.tx === tx && bed.ty === ty) || fences.some((piece) => piece.tx === mx && piece.ty === my);
  // What is being sprinkled before this one goes up, so crops are settled the way they were watered.
  const wasWatering = await irrigatedUnitIdsFor(profile.id, await listStackAcresUnits(profile.id));
  const outcome = await placeSprinklerRow(profile.id, tx, ty, kind, memoryTaken);
  if (outcome === "short") throw new StackAcresRequestError(sprinklerNeeds(kind), 400, { round: await snapshots(profile.id, now) });
  if (outcome === "full") throw new StackAcresRequestError(SPRINKLER_FULL, 409, { round: await snapshots(profile.id, now) });
  if (outcome === "taken") throw new StackAcresRequestError("Something is already there.", 409, { round: await snapshots(profile.id, now) });
  await recomputeIrrigation(profile.id, now, wasWatering);
  return view(profile, now);
}

/** Picks one sprinkler up and gives its Wood and Stone back, in one transaction (`remove_homestead_sprinkler`). */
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

/**
 * Lays one cobblestone path piece on a map square (lib/stackacres/cobblestone.ts).
 *
 * Open grass only, on the Homestead or the Far Field, and never on a bed, a fence piece, a sprinkler, a building
 * or another path. The Stone leaves in the same transaction the piece goes down in (`place_homestead_path`), so
 * there is nothing to refund. No Gold moves.
 */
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
    throw new StackAcresRequestError(GREENHOUSE_IN_THE_WAY, 409, { round: await snapshots(profile.id, now) });
  }
  const { tx: sx, ty: sy } = mapToSoilTile(tx, ty);
  if (builtSquares(buildings).has(`${tx},${ty}`)) {
    throw new StackAcresRequestError(BUILDING_IN_THE_WAY, 409, { round: await snapshots(profile.id, now) });
  }
  const memoryTaken =
    beds.some((bed) => bed.tx === sx && bed.ty === sy) ||
    sprinklers.some((sprinkler) => sprinkler.tx === sx && sprinkler.ty === sy) ||
    fences.some((piece) => piece.tx === tx && piece.ty === ty);
  const outcome = await placePathRow(profile.id, tx, ty, memoryTaken);
  if (outcome === "short") throw new StackAcresRequestError(PATH_NEEDS_STONE, 400, { round: await snapshots(profile.id, now) });
  if (outcome === "full") throw new StackAcresRequestError(PATH_FULL, 409, { round: await snapshots(profile.id, now) });
  if (outcome === "taken") throw new StackAcresRequestError("Something is already there.", 409, { round: await snapshots(profile.id, now) });
  return view(profile, now);
}

/** Picks one path piece up and gives its Stone back, in one transaction (`remove_homestead_path`). */
export async function removeStackAcresPathPiece(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await removePathRow(profile.id, Math.trunc(input.tx), Math.trunc(input.ty));
  return view(profile, now);
}

/**
 * Breaks ground: a brand new one-tile bed on bare ground. Free -- the hoe
 * costs nothing, so nothing is spent and nothing is refunded. See
 * `plantSoilTile` in lib/stackacres/soil.ts, the pure version of this same
 * decision.
 *
 * Any grass on the Homestead with nothing standing on it, read off the map
 * itself (lib/stackacres/hoeable.ts) rather than off the client's tapped
 * coordinate. Two refusals, and they are the whole check -- no land is bought,
 * so there is no unlock to refuse against:
 *
 * - Not grass, or something stands there: the road, the pond, a building.
 *
 * Breaking the first bed inside the Crop Fields is what records that milestone.
 */
export async function placeStackAcresSoilTile(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const inMeadow = await breakGround(profile.id, Math.trunc(input.tx), Math.trunc(input.ty), now);
  // Breaking ground out in the wild land IS clearing the Crop Fields -- there is no
  // gate, no price and no modal any more, so the milestone the rest of the
  // game hangs off (travellers arriving, the tool tiers, the crossbreeding
  // shelf) is recorded off the first bed rather than off a purchase. Once
  // set it never unsets, the same as every other permanent row, so lifting
  // that bed again does not take the Crop Fields back. A bed on the
  // Homestead's grass is not Crop Fields ground and records nothing.
  //
  // Run without a read first: the writer is an ignore-duplicates upsert
  // (one round trip, idempotent), where "is it set already?" would cost a
  // read and still race the other tab.
  if (inMeadow) await recordStackAcresCropFieldsUnlocked(profile.id, now);
  await recordStoryEvents(profile.id, [{ kind: "soil-placed", count: 1 }], now);
  return view(profile, now);
}

/**
 * A better hoe's row: a straight line of 2 to 5 new beds in one request
 * (lib/stackacres/hoes.ts). The row can be no longer than the best hoe the farm
 * owns reaches, and a farm with none may not send one.
 * Each bed goes through exactly what a single bed does, so the rules and the
 * cost per bed (nothing) are the same. A bed refused on its own (a road, a bed
 * already there) is skipped and the rest are still dug; the row is refused
 * only when none of it could be.
 */
export async function placeStackAcresSoilRow(
  token: string,
  input: { tiles: readonly { tx: number; ty: number }[] },
  now = new Date(),
): Promise<StackAcresView> {
  const tiles = input.tiles.map((tile) => ({ tx: Math.trunc(tile.tx), ty: Math.trunc(tile.ty) }));
  if (!isStraightRow(tiles)) throw new StackAcresRequestError(HOE_ROW_NOT_STRAIGHT, 400);
  const profile = await ensureProfile(token);
  // The row's beds are checked against the same ground, so it is read once for all of them.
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

/**
 * One new bed on bare ground, checked and written: the whole of what the hoe
 * does to one square. Free -- nothing is spent and nothing is refunded. True
 * when the bed is out in the wild land, which is the Crop Fields milestone.
 * Throws a `StackAcresRequestError` for a square the hoe may not break.
 */
/** What stands on a farm's ground that a new bed has to keep clear of, read once. */
interface GroundFacts {
  fences: ReadonlySet<string>;
  sprinklers: ReadonlySet<string>;
  ownedAcres: ReadonlySet<string>;
  greenhouse: GreenhouseSite | null;
  cleared: ReturnType<typeof clearedObstacleIds>;
  /** Squares a building stands on, as map-tile keys like the fences'. */
  built: ReadonlySet<string>;
  /** Squares with a cobblestone path laid, as map-tile keys. */
  paths: ReadonlySet<string>;
}

/** The six reads a bed's square is checked against, together: one wait, not six. */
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
    throw new StackAcresRequestError(problem.message, problem.status, { round: await snapshots(profileId, now) });
  }

  // The slots the crops are holding, so the new bed's order clears them --
  // see `nextSoilOrder` in lib/stackacres/soil.ts. Passed unevaluated: the
  // memory store is the only one that needs the read, and the RPC does the
  // same arithmetic in SQL.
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

  // Both remaining outcomes ("occupied" and a lost race for the same bare
  // cell) read as the same thing to the player -- there is already a bed there.
  throw new StackAcresRequestError("There is already a bed there.", 409, {
    round: await snapshots(profileId, now),
  });
}

/**
 * Slides an already-placed bed -- and every bed touching it, one contiguous
 * group -- to a new spot on the same lattice, whatever crop stands on it
 * carried along for free. Hold-tap lift, tap-to-drop on the client
 * (stackacres-scene.ts); nothing is spent and nothing is refunded, since
 * this only ever moves ground the player already bought.
 *
 * NEVER remove-then-place. A crop's position is `soilSlot`, which is a bed's
 * `tile_order` (lib/stackacres/soil.ts), not a coordinate -- as long as a
 * tile keeps that order while its tx/ty change, every crop standing on it
 * keeps resolving to the same bed. Removing and reinserting would hand out
 * a NEW order, stranding the bed's crop, and
 * (per `removeStackAcresSoilTile` above) delete the occupant outright.
 *
 * The group and its legality are recomputed HERE from a fresh read, never
 * trusted from the client: `planSoilGroupRelocation` is the identical pure
 * function the client's own optimistic guess runs, so the two only disagree
 * when the client's guess is stale -- which the store's own exists-check
 * (ST005) catches, same posture `place_homestead_soil_tile`'s exists-check
 * takes for a fresh placement.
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

  // No unlock check: a bed can only be here because this farm broke the
  // ground itself, which is what records the flag in the first place.
  const [purchased, sprinklers, obstacleStates, fencePieces, greenhouse, buildings] = await Promise.all([
    listStackAcresSoilTiles(profile.id),
    listStackAcresSprinklers(profile.id),
    listStackAcresLandObstacleStates(profile.id),
    listStackAcresFences(profile.id),
    readStackAcresGreenhouse(profile.id),
    listEmpireBuildings(profile.id),
  ]);
  const soil = soilMapFor(purchased);
  // A sprinkler's square is not open ground for a bed.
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
    throw new StackAcresRequestError("There is already a bed there.", 409, {
      round: await snapshots(profile.id, now),
    });
  }
  const cleared = clearedObstacleIds(obstacleStates);
  const holding = new Set(plan.moves.map((move) => soilTileKey(move.from.tx, move.from.ty)));
  if (plan.moves.some(({ to }) => !holding.has(soilTileKey(to.tx, to.ty)) && overgrownSoilTile(to.tx, to.ty, cleared))) {
    throw new StackAcresRequestError(OVERGROWN_SQUARE, 409, { round: await snapshots(profile.id, now) });
  }

  await requireOwnedGround(
    profile.id,
    plan.moves.filter(({ to }) => !holding.has(soilTileKey(to.tx, to.ty))).map(({ to }) => soilToMapTile(to.tx, to.ty)),
    now,
  );

  const fenced = new Set(fencePieces.map((piece) => fenceKey(piece.tx, piece.ty)));
  if (plan.moves.some(({ to }) => { const { mx, my } = soilToMapTile(to.tx, to.ty); return fenced.has(fenceKey(mx, my)); })) {
    throw new StackAcresRequestError(FENCE_IN_THE_WAY, 409, { round: await snapshots(profile.id, now) });
  }

  if (plan.moves.some(({ to }) => { const { mx, my } = soilToMapTile(to.tx, to.ty); return greenhouseCovers(greenhouse, mx, my); })) {
    throw new StackAcresRequestError(GREENHOUSE_IN_THE_WAY, 409, { round: await snapshots(profile.id, now) });
  }

  const built = builtSquares(buildings);
  if (plan.moves.some(({ to }) => { const { mx, my } = soilToMapTile(to.tx, to.ty); return built.has(`${mx},${my}`); })) {
    throw new StackAcresRequestError(BUILDING_IN_THE_WAY, 409, { round: await snapshots(profile.id, now) });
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
    throw new StackAcresRequestError("That layout just changed -- try again.", 409, {
      round: await snapshots(profile.id, now),
    });
  }
  if (outcome.kind === "blocked") {
    throw new StackAcresRequestError("There is already a bed there.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  if (wasWatering) await recomputeIrrigation(profile.id, now, wasWatering);
  return view(profile, now);
}

/**
 * Buys seeds of one crop from Cora at the market in town. Rule 1: the Gold
 * leaves before the seeds exist, and a failed credit refunds it.
 *
 * THE SHOP NEVER PLANTS ANYTHING. It sells a seed; `stockStackAcres` decides
 * where and when one gets planted and spends it. That split is why this
 * function has no district/capacity check of its own -- those are enforced
 * at planting, same as they always were.
 *
 * The price is read from `STACKACRES_CATALOGUE[crop].seedCost`, never from
 * the request -- the same per-tier price a crop always cost to plant, now
 * paid up front instead of at stocking time. `isStackAcresCrop` refuses an
 * unknown or livestock id outright rather than degrading, unlike soil's
 * tier degradation: there is no "cheapest crop" a hostile body should be
 * allowed to fall back onto.
 */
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

  const debited = await spendGoldByProfile(profile.id, cost);
  if (!debited) {
    throw new StackAcresRequestError(
      `${quantity} x ${def.label} seed costs ${cost.toLocaleString()} Gold.`,
      400,
      { round: await snapshots(profile.id, now) },
    );
  }

  try {
    const held = await adjustStackAcresSeedStock(profile.id, crop, quantity);
    // A credit cannot go negative, so null here means the row moved under us
    // rather than "not enough" -- either way no seeds landed, so the Gold
    // goes back.
    if (held === null) throw new Error("Could not shelve that seed.");
  } catch (error) {
    await refundGold(profile.id, cost);
    throw error;
  }

  return view(debited, now);
}

/**
 * Removes one purchased soil tile. No refund -- a placed bed is a spent
 * sink, matching every other retire/clear convention here (see
 * `removeStackAcresPipeTile`, `retireStackAcresStock`). Refuses for a
 * starter tile or a missing coordinate; the store's own `origin = 'purchased'`
 * guard is what makes that refusal unconditional rather than trusted from the
 * client's own idea of which tile it tapped.
 *
 * A crop standing on the bed goes with it. The client warns and makes the
 * player confirm before this ever fires (stackacres-farm.tsx's remove-bed
 * ring item), but that is a courtesy, not the authority -- this resolves the
 * same `soilSlotOnTile` question itself and deletes the occupant
 * (`abandonStackAcresUnit`) once the bed is actually gone, with no refund of
 * whatever seed money already went into it. Occupancy is read BEFORE the
 * removal, while the tile this crop's slot names still exists to be found;
 * a lost race on the abandon (the crop was harvested or cleared a moment
 * earlier) is left alone rather than retried -- there is nothing left to
 * take.
 *
 * EVERY OTHER CROP IS LEFT ALONE, and that is the whole point of a slot
 * being a bed's `order` rather than its place in the bed list. Under the
 * old index-into-`orderedSoilTiles` shape this call quietly moved every crop
 * ordered after the removed bed onto its neighbour's bed, so lifting a bed
 * in one corner shuffled a row of lettuce in another (2026-09-14). Nothing
 * here renumbers anything now because there is nothing left to renumber.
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

/**
 * Gives one unit of a processing-track item to an NPC as a gift, advancing
 * friendship with them for the UTC day. No spend against Gold or the daily
 * ceiling either way -- see lib/stackacres/friendship.ts's own header for
 * why a ladder rung pays a keepsake, never Gold: this file's own "currency
 * wall" test pins `creditGoldByProfile` to exactly three call sites, and a
 * friendship reward is not a fourth.
 *
 * Re-validates `npc`/`item` independently of the route's own zod schema,
 * same posture `donateStackAcresSecretItem` already takes: this is the
 * function of record, and the route is only its first caller.
 *
 * The store's own RPC (`give_homestead_gift`) is the whole idempotency
 * story here -- it checks the day gate BEFORE touching inventory, so a
 * refused gift never costs the player the item they tried to give, and
 * `runStackAcresAction`'s intent-key wrapper (see the route) covers a
 * duplicated request the same way every other action here is covered.
 */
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

/* ------------------------------------------------------------------ */
/* The travelers' story                                                */
/* ------------------------------------------------------------------ */

/** How many times a story write is re-read and retried after losing a
 *  version race before giving up. Two farm actions landing in the same
 *  instant is the common case this covers; more than that is a client
 *  hammering the route, which the rate limiter already answers. */
const STORY_WRITE_ATTEMPTS = 3;

/**
 * Advances every open traveler quest by what an action just did, inside
 * that action -- see lib/stackacres/story/state.ts's `applyStoryEvent`.
 *
 * Called AFTER the action's own settlement is durable, and best-effort like
 * every other side effect a harvest folds in: a story hiccup must never turn
 * a settled, credited action into an error response. Version-guarded and
 * retried, so two actions landing together each count; the client replays
 * the same events locally and this server view overwrites its guess.
 *
 * `now` is the ACTION'S own clock, threaded rather than read here, because
 * the Daily Farm Board below keys on the UTC day it falls in -- a `new
 * Date()` in this function would put a Chrono-DeLorean day's work on the
 * real day's board, and would make every test that passes a fixed `now`
 * count against whatever today happens to be.
 */
/** XP for one landed swing, with the extra for the one that fells or breaks. */
function swingXp(finishing: boolean): number {
  return SKILL_XP.swing + (finishing ? SKILL_XP.finishingSwing : 0);
}

/** What hard work that costs `base` energy costs this farmer, after their Fitness (lib/stackacres/fitness.ts). */
async function fitnessDrain(profileId: string, base: number): Promise<number> {
  return drainedEnergy(base, levelForXp((await readStackAcresSkillXp(profileId)).fitness));
}

/**
 * One session at one of the Community Gym's stations (lib/stackacres/fitness.ts).
 *
 * The Gym has to be repaired far enough to open the station, and the station only teaches up to its own Fitness
 * level. A session costs energy and nothing else: the energy is spent first, and the Fitness XP is granted only
 * once it has been, so a refused session never pays out. Gold neither enters nor leaves.
 */
export async function workOutAtGym(token: string, stationInput: string, now = new Date()): Promise<StackAcresActionResult> {
  if (!isGymStationId(stationInput)) throw new StackAcresRequestError("That isn't gym equipment.", 400);
  const station = stationInput;
  const def = GYM_STATIONS[station];
  const profile = await ensureProfile(token);
  const [stages, skills] = await Promise.all([readStackAcresRevival(profile.id), readStackAcresSkillXp(profile.id)]);
  const before = levelForXp(skills.fitness);
  const block = workOutBlock({ station, gymStage: stages.gym, level: before, energy: Number.POSITIVE_INFINITY });
  if (block) throw new StackAcresRequestError(workOutBlockMessage(station, block), 409, { round: await snapshots(profile.id, now) });

  const spent = await moveStackAcresEnergy(profile.id, -def.energy, now);
  if (!spent) throw new StackAcresRequestError(TOO_TIRED_TO_WORK_OUT, 409, { round: await snapshots(profile.id, now) });

  // Not `grantSkillXp`: that one swallows a failed write because the work it follows already paid out. Here the XP is
  // the whole payout, so a failed write gives the energy back and says so instead of floating XP that was never saved.
  // Two sessions that race past the station's cap can overshoot it by what the energy spend allows (the spend is
  // guarded, so a full tank is a few sessions), never by more.
  let total: number;
  try {
    total = await addStackAcresSkillXp(profile.id, "fitness", def.xp);
  } catch (error) {
    await moveStackAcresEnergy(profile.id, def.energy, now).catch(() => null);
    console.error("stackacres.fitness_xp_failed", { profileId: profile.id, error });
    throw new StackAcresRequestError("The workout didn't count. Try again.", 503, { round: await snapshots(profile.id, now) });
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
  // The Daily Farm Board listens to the same stream, and BEFORE the story
  // write: the story returns early when no open quest cared about any of
  // these events, and the board still did. Best-effort on its own inside,
  // so it can neither fail this action nor delay the story write behind a
  // retry of its own.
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

/** The points half of a friendship view, per NPC -- what `questRequirementMet`
 *  reads for a `{kind: "friendship"}` requirement. Built off the already-read
 *  `friendship` view rather than a second friendship read. */
function friendshipPointsByNpc(friendship: Record<NpcId, StackAcresFriendshipView>): Readonly<Partial<Record<NpcId, number>>> {
  const points = {} as Record<NpcId, number>;
  FRIENDSHIP_NPCS.forEach((npc) => {
    points[npc] = friendship[npc].points;
  });
  return points;
}

/**
 * Accepts a traveler's first quest -- what the bubble's "I'll help" sends.
 * Moves no Gold and touches no inventory. The unlock is re-derived here off
 * the same shop progress the store's own locks read (see readShopProgress),
 * so a hand-rolled POST for a locked traveler is refused the same way the
 * greyed-out bubble already is. A second accept is a harmless no-op.
 */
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
      throw new StackAcresRequestError(`${name} is not ready to talk yet.`, 409, {
        round: await snapshots(profile.id, now),
      });
    }
    if (result.outcome === "already-met") {
      return { ...(await view(profile, now)), storyResult: { traveler, outcome: "already-met", granted: [] } };
    }
    if ((await writeStackAcresStory(profile.id, result.story, current.version)) !== null) {
      return { ...(await view(profile, now)), storyResult: { traveler, outcome: "met", granted: [] } };
    }
  }
  throw new StackAcresRequestError(`${name} was mid-sentence. Try again.`, 409, {
    round: await snapshots(profile.id, now),
  });
}

/**
 * Hands in a traveler's active quest -- what the bubble's turn-in button
 * sends. Refuses before touching anything (not met, already home, an
 * objective still short), and only then debits the quest's deliver items
 * and advances the line in ONE transaction (`turn_in_homestead_story_quest`),
 * so a refused turn-in never costs an item and a lost race costs nothing
 * twice. The last quest of a line grants that traveler's keepsake, a story
 * item inside the same document -- never Gold, and never a machine item:
 * the currency wall below pins Gold to its four sites and this is not one.
 */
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
    // The durable half of `StoryFacts`: work a player can only do once is
    // read off the farm here rather than counted, so doing it before the
    // quest was accepted still counts. See StoryFacts' own header.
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
      throw new StackAcresRequestError(`Say hello to ${name} first.`, 409, {
        round: await snapshots(profile.id, now),
      });
    }
    if (result.outcome === "already-done") {
      throw new StackAcresRequestError(`${name} has already gone home.`, 409, {
        round: await snapshots(profile.id, now),
      });
    }
    if (result.outcome === "quest-locked") {
      const quest = activeQuest(current.story.travelers[traveler], traveler);
      if (quest === null) throw new Error(`${traveler}: quest-locked with no active quest`);
      throw new StackAcresRequestError(`${quest.title} isn't open to hand in yet.`, 409, {
        round: await snapshots(profile.id, now),
      });
    }
    if (result.outcome === "not-ready") {
      const quest = activeQuest(current.story.travelers[traveler], traveler);
      if (quest === null) throw new Error(`${traveler}: not-ready with no active quest`);
      throw new StackAcresRequestError(`${quest.title} is not finished yet.`, 409, {
        round: await snapshots(profile.id, now),
      });
    }
    if (result.outcome === "reward-required") {
      throw new StackAcresRequestError("Choose one to take.", 409, {
        round: await snapshots(profile.id, now),
      });
    }
    const quest = result.quest;
    if (quest === null) throw new Error(`${traveler}: turn-in ${result.outcome} without a quest`);

    const debits = questFlatObjectives(quest).flatMap((objective) =>
      objective.kind === "deliver" ? [{ item: objective.item, quantity: objective.target }] : [],
    );
    const written = await turnInStackAcresStory(profile.id, result.story, current.version, debits);
    if (written === "insufficient") {
      throw new StackAcresRequestError(`You do not have everything ${name} asked for.`, 409, {
        round: await snapshots(profile.id, now),
      });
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
  throw new StackAcresRequestError(`${name} was mid-sentence. Try again.`, 409, {
    round: await snapshots(profile.id, now),
  });
}

/** Maps a thrown error to the response every StackAcres route sends. */
export function toStackAcresErrorResponse(error: unknown): NextResponse {
  return toArcadeErrorResponse(error, "That could not be worked.");
}

export async function settleStackAcresRent(token: string, now = new Date()): Promise<StackAcresView & { rentPaid: number }> {
  const profile = await ensureProfile(token);
  const rentPaid = await settleCityRent(profile.id, now);
  return { ...(await view(await ensureProfile(token), now)), rentPaid };
}

export async function buyStackAcresHome(token: string, home: string, now = new Date()): Promise<StackAcresView> {
  if (!isCityHome(home)) throw new StackAcresRequestError("Unknown city home.", 400);
  const profile = await ensureProfile(token);
  const result = await purchaseCityHome(profile.id, home, now);
  if (result !== "bought") throw new StackAcresRequestError(HOME_BLOCKS[result], 409);
  return view(await ensureProfile(token), now);
}

/**
 * Repairs the next stage of one Town Revival institution (lib/stackacres/revival.ts).
 *
 * Money order, the same as buying a Far Field building: the materials leave, then the Gold, and only then is
 * the stage moved on, guarded on the stage it was at. If the stage moved under us (a second tab) or anything
 * after the materials fails, everything taken goes back once. Gold enters nowhere here.
 */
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
  if (block) throw new StackAcresRequestError(repairBlockMessage(block, institution), 409, { round: await snapshots(profile.id, now) });
  if (!next) throw new StackAcresRequestError(`The ${label} is fully restored.`, 409, { round: await snapshots(profile.id, now) });

  const { gold, materials } = next.stage.cost;
  const { refund: refundMaterials } = await spendStackAcresMaterials(
    profile.id,
    materials,
    now,
    (material) => `This repair needs ${machineItemLabel(material.item, material.quantity)}.`,
  );
  let paid: boolean;
  try {
    paid = await debitGoldByProfile(profile.id, gold);
  } catch (error) {
    await refundMaterials();
    throw error;
  }
  if (!paid) {
    await refundMaterials();
    throw new StackAcresRequestError(`This repair costs ${gold.toLocaleString()} Gold.`, 400, { round: await snapshots(profile.id, now) });
  }
  const giveBack = async () => {
    if (!profile.unlimitedGold) await refundGold(profile.id, gold);
    await refundMaterials();
  };

  let advanced: number | null;
  try {
    advanced = await advanceStackAcresRevival(profile.id, institution, next.number - 1);
  } catch (error) {
    // The write may have landed with only its answer lost; then the repair stands and stays paid for. If even the
    // re-read fails we can't tell, and refunding then could hand out a free stage, so nothing goes back.
    const landed = await confirmRevivalStage(profile.id, institution, next.number);
    if (landed === null) {
      throw new StackAcresRequestError("Couldn't confirm the repair. Reload to see where it stands.", 503);
    }
    if (!landed) {
      await giveBack();
      throw error;
    }
    advanced = next.number;
  }
  if (advanced === null) {
    await giveBack();
    throw new StackAcresRequestError(`The ${label} was already repaired.`, 409, { round: await snapshots(profile.id, now) });
  }
  return view(await ensureProfile(token), now);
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
