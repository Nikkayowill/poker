"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { browserSupabase } from "@/lib/supabase/browser-client";
import {
  dropCachedStackAcresView,
  SAVE_GONE_REASON,
  STACKACRES_OFFLINE_CACHE_PREFIX,
} from "@/lib/stackacres/save-visit";
import { FARM_CHANGED, farmChannelName, farmSignalIsAhead, parseFarmChanged } from "@/lib/stackacres/farm-channel";
import type { TalkSituation } from "@/lib/stackacres/talk/types";
import { fenceKey, type FencePiece } from "@/lib/stackacres/fences";
import { pathKey, type PathPiece } from "@/lib/stackacres/cobblestone";
import { sprinklerKey, type Sprinkler, type SprinklerKind } from "@/lib/stackacres/sprinklers";
import { dogSquares, type GuardDog } from "@/lib/stackacres/guard-dog";
import { soilToMapTile } from "@/lib/stackacres/hoeable";
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type PointerEvent as ReactPointerEvent,
  type SetStateAction,
  type ReactNode,
} from "react";
import clsx from "clsx";
import {
  Heart,
  Home,
  Lock,
  Moon,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { StackAcresLoading } from "./stackacres-loading";
import { StackAcresLogo } from "@/components/brand/stackacres-logo";
import { useMinHoldFade } from "@/components/loading/use-min-hold-fade";
import { useLandscape } from "@/components/use-landscape";
import { useTightLandscape } from "@/components/use-tight-landscape";
import { useLandscapeLock } from "./use-landscape-lock";
import { useBackgroundSaveFlush } from "./use-background-save-flush";
import { useAppShell } from "@/components/shell/app-shell";
import {
  setAmbienceAwake,
  setAmbienceHerd,
  setAmbiencePlace,
  setAmbienceRiverUnlocked,
  setFarmSfxMuted,
  startAmbience,
  stopAmbience,
} from "@/lib/audio/stackacres-ambience";
import { stopStackAcresMusic, timeOfDay } from "@/lib/audio/stackacres-music";
import {
  buySound,
  collectSound,
  comboSound,
  expandSound,
  feedSound,
  tendSound,
  forageSound,
  goldSound,
  hoeSound,
  journalSound,
  mapSound,
  muckSound,
  panelSound,
  questStepSound,
  refusedSound,
  sellSound,
  sowSound,
  toolSound,
  townFavorSound,
  waterSound,
} from "@/lib/audio/stackacres-sfx";
import { HOE_STRIKE_MS } from "@/lib/stackacres-td/hoe";
import {
  STACKACRES_CATALOGUE,
  STACKACRES_CROPS,
  STACKACRES_FEED,
  STACKACRES_FEED_SHIPMENTS_PER_PURCHASE,
  STACKACRES_LIVESTOCK,
  STACKACRES_SEED_BAGS_PER_PURCHASE,
  cropPurpose,
  isStackAcresCrop,
  isLivestock,
  type SeedStock,
  type StackAcresCrop,
  type StackAcresMarketLivestock,
  type StackAcresStock,
} from "@/lib/stackacres/catalogue";
import { buyOptionsForZone, lockedLivestock, type BuyOption } from "@/lib/stackacres/district-panel";
import { STACKACRES_YIELDS, type StackAcresItem } from "@/lib/stackacres/items";
import {
  SECRET_ITEM_CATALOGUE,
  SECRET_ITEM_IDS,
  type HiddenZoneId,
  type SecretItemId,
} from "@/lib/stackacres/secrets";
import { HOME_SECTOR, isSectorUnlocked, sectorLabel, type SectorId } from "@/lib/stackacres/sectors";
import { stackacresUpkeepDay, upkeepState, type StackAcresUpkeepState } from "@/lib/stackacres/upkeep";
import { withLocalClockUnit, type StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import type { StackAcresTool } from "@/lib/stackacres/tools";
import { findCascadeTargets } from "@/lib/stackacres/harvest-cascade";
import {
  HUD_VIEW_EXPANSION,
  stockZone,
  stocksInZone,
} from "@/lib/stackacres/world";
import {
  createSoilMap,
  hasSoilTile,
  soilSlotForTile,
  type SoilTile,
} from "@/lib/stackacres/soil";

import type { StackAcresContractRow } from "@/lib/stackacres/contracts";
import { emptyInventory, type StackAcresInventory } from "@/lib/stackacres/inventory";
import type { MachineKind, StackAcresMachineSnapshot } from "@/lib/stackacres/machines";
import type { StackAcresWheatPlotSnapshot } from "@/lib/stackacres/wheat-plot";
import type { VatContainer } from "@/lib/stackacres/aging";
import type { RecipeId } from "@/lib/stackacres/recipes";
import {
  FRIENDSHIP_NPCS,
  KEEPSAKE_CATALOGUE,
  NPC_GIFT_CATALOGUE,
  freshFriendship,
  friendshipView,
  type GiftOutcome,
  isGiftableItem,
  isNpcId,
  type KeepsakeId,
  type NpcId,
  type StackAcresFriendshipView,
} from "@/lib/stackacres/friendship";
import { giftGreeting } from "@/lib/stackacres/greetings";
import { INSTITUTION_IDS, type CommunitySupply, type InstitutionId } from "@/lib/stackacres/institutions";
import { HousingSheet } from "./HousingSheet";
import type { CityHome } from "@/lib/stackacres/housing";
import { FRESH_REVIVAL, type RevivalStages } from "@/lib/stackacres/revival";
import { GYM_STATIONS, drainedEnergy, workOutBlock, workOutBlockMessage, type GymStationId } from "@/lib/stackacres/fitness";
import { RevivalSheet } from "./RevivalSheet";
import { machineItemLabel, machineItemNoun, type MachineItemId, type MachineProcessedItem } from "@/lib/stackacres/machine-items";
import { FISHING_BAIT_ITEM, castTier, type FishSpecies } from "@/lib/stackacres/fishing";
import { rollGaugeDifficulty } from "@/lib/stackacres/fishing-gauge";
import {
  NO_SKILL_XP,
  levelForXp,
  levelUpLine,
  levelUpsBetween,
  mergeSkillXp,
  type SkillXp,
} from "@/lib/stackacres/skills";
import { HUNTING_TAG_PRICE } from "@/lib/stackacres/hunting-tags";
import type { HuntStarted, HuntView, ShotOutcome } from "@/lib/stackacres/hunt-types";
import { bestWeapon } from "@/lib/stackacres/hunting";
import { useHuntGame } from "./hunt-game";
import type { WoodNodeSnapshot } from "@/lib/stackacres/wood";
import type { StoneNodeSnapshot } from "@/lib/stackacres/stone-nodes";
import { swingFloatText } from "@/lib/stackacres/swing-preview";
import { queuedSwingIntent, queuedSwingTarget } from "@/lib/stackacres/swing-queue";
import { forageEnergyGain, type ForageNodeSnapshot } from "@/lib/stackacres/forage";
import {
  ACTION_BATCH_WINDOW_MS,
  actionForUnits,
  batchWindowRemainingMs,
  coalesceActionTap,
  reopenActionBatch,
  type ActionBatchWindow,
  type BatchableAction,
} from "@/lib/stackacres/action-batch";
import { PEN_ZONE_IDS, type ZoneId } from "@/lib/stackacres/zones";
import type { PlayerProfile } from "@/lib/profile/types";
import { useOnboardingTour } from "@/lib/onboarding/use-onboarding-tour";
import { STACKACRES_TOUR_STEPS } from "@/lib/onboarding/tour-steps";
import type { PainterName } from "./stackacres-art";
import { StackAcresBuySection } from "./stackacres-district-panel";
import { StackAcresIcon } from "./stackacres-icon";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";
import { StackAcresGreenhousePanel } from "./stackacres-greenhouse-panel";
import { TownContractsModal, type ContractActionResult } from "./TownContractsModal";
import { WorkshopModal, type WorkshopActionResult } from "./WorkshopModal";
import { CityLounge } from "./city-lounge";
import { FermentingVatModal, type VatActionResult } from "./FermentingVatModal";
import { FarmItems } from "./resource-guide-sheet";
import { StackAcresBarnPanel, barnCardsFor } from "./stackacres-barn-panel";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";
import { COAT_WORDS, KIND_WORDS, coatOf, isKeptAnimal, type HerdBook } from "@/lib/stackacres/bloodlines";
import { StackAcresLeaveFarm } from "./stackacres-leave-farm";
import { StackAcresMenuSettings } from "./stackacres-menu-settings";
import { useFarmSound } from "./stackacres-music-toggle";
import { StackAcresPlayScreen } from "./stackacres-play-screen";
import { HomeScreenButton, HomeScreenHost, HomeScreenNudge } from "@/components/pwa/stackacres-home-screen";
import { STOCK_ICON } from "./stock-icon";
import { StackAcresSleepDialogue } from "./stackacres-sleep-dialogue";
import { StackAcresDaySummary, type StackAcresDaySummaryData } from "./stackacres-day-summary";
import { StackAcresFriendshipDialogue } from "./stackacres-friendship-dialogue";
import { StackAcresSectorModal } from "./stackacres-sector-modal";
import { useFarmPlaytime } from "./use-farm-playtime";
import { StackAcresRayLetter } from "./stackacres-first-days";
import { useStackAcresFirstDays } from "./use-stackacres-first-days";
import { StackAcresIntro } from "./stackacres-intro";
import { introOwed, openingStep } from "@/lib/stackacres/intro";
import { firstDaysNext, rayGreeting } from "@/lib/stackacres/first-days";
import { rayMoodGesture, rayPortrait, type RayMood } from "@/lib/stackacres/ray-portrait";
import { StackAcresMillCard } from "./stackacres-mill-card";
import { StackAcresStoryDialogue } from "./stackacres-story-dialogue";
import { useStackAcresStory, type StackAcresStoryController } from "@/lib/stackacres/story/use-stackacres-story";
import { storyEventsForAction } from "@/lib/stackacres/story/predict";
import type { StackAcresStoryView } from "@/lib/stackacres/story/state";
import type { FarmBoardView } from "@/lib/stackacres/farm-board";
import type { StoryIntent } from "@/lib/stackacres/story/dialogue";
import type { QuestPlaceId } from "@/lib/stackacres/story/places";
import { TRAVELER_CATALOGUE, type TravelerId } from "@/lib/stackacres/story/travelers";
import { StackAcresMapSheet } from "./stackacres-map-sheet";
import { STORY_ITEM_CATALOGUE, isStoryItemId } from "@/lib/stackacres/story/items";
import type { StackAcresWorldApi, TapPoint, TravelerUnlocks } from "./world-contract";
import { StackAcresToolbelt } from "./stackacres-toolbelt";
import { StackAcresKitButton } from "./stackacres-kit-button";
import { NO_PLAN, liveTools, nextSeed, resolveSmartAction } from "@/lib/stackacres/smart-action";
import { StackAcresSeedWheel, type SeedWheelItem } from "./stackacres-seed-wheel";
import { StackAcresBag } from "./stackacres-bag";
import {
  beltAnimation,
  resolveBeltAction,
  type BeltContext,
  type BeltTarget,
  type BeltTool,
  BELT_TOOL_DEFS,
  BELT_TOOLS,
  WATER_TOOLS,
} from "@/lib/stackacres/toolbelt";
import type { FrontProbe, UseSquare } from "./world-contract";
import { WATER_CAPACITY, waterCapacity } from "@/lib/stackacres/water-can";
import {
  ENERGY_MAX,
  ENERGY_REGEN_CAP,
  ENERGY_START,
  FISHING_CAST_ENERGY,
  TOO_TIRED_TO_FISH,
  HUNTING_STALK_ENERGY,
  TOO_TIRED_TO_HUNT,
  energyAt,
  type FoodItem,
  type StackAcresEnergyAnchor,
} from "@/lib/stackacres/energy";
import { NOT_SLEEPY, canSleepAt, clockLabel, farmClockAt, gameDayAt, gameHourAt, growDayAt, isNightHour, offsetAfterSleep, WAKE_HOUR } from "@/lib/stackacres/clock";
import { cropsRainMissed, forecast, cropStress } from "@/lib/stackacres/weather";
import { AXE_SWING_ENERGY, TOO_TIRED_TO_CHOP, type AxeLevel, type AxePayment } from "@/lib/stackacres/axe";
import { shelfFeedFor } from "@/lib/stackacres/feeding";
import { StackAcresHouse } from "./stackacres-house";
import { WardrobeSheet } from "./wardrobe-sheet";
import { bakeLookImage, lookPreviewFrames } from "./wardrobe-bake";
import { WARDROBE_CATALOGUE } from "@/lib/stackacres/wardrobe/catalogue";
import { lookKey, sameLook } from "@/lib/stackacres/wardrobe/look";
import type { FarmerLook, FarmerWardrobeState } from "@/lib/stackacres/wardrobe/types";
import { isActiveStock } from "@/lib/stackacres/scope";
import { isSeedUnlocked, seedLockLine } from "@/lib/stackacres/seed-unlocks";
import { SEED_SELLER, SEED_SELLER_NAME } from "@/lib/stackacres/seed-seller";
import type { TownBuyerId } from "@/lib/stackacres/town-buyers";
import type { StackAcresShipment } from "@/lib/stackacres/sale-barn";
import { TownBuyerSheet } from "./town-buyer-sheet";
import { SupplyBusSheet } from "./supply-bus-sheet";
import { busHasLeft, busPhaseAt, type StackAcresSupplyBusView } from "@/lib/stackacres/supply-bus";
import { chapterFinishedBy, chapterMadeBy, type Chapter, type ChapterGoal } from "@/lib/stackacres/chapters";
import { StackAcresChapterCard } from "./stackacres-chapters";
import { StackAcresJournalSheet } from "./stackacres-journal";
import {
  isClearableSector,
  landClearingProgress,
  type ClearingGround,
  type LandObstacleSnapshot,
} from "@/lib/stackacres/land-clearing";
import { journalView, type JournalInput } from "@/lib/stackacres/journal";
import { wantedForLine } from "@/lib/stackacres/recipe-uses";
import { useStackAcresMusic } from "./use-stackacres-music";
import { StackAcresTopdownWorld } from "../stackacres-td/topdown-world";
import {
  STACKACRES_STARTING_TIER,
  nextToolTier,
  stackacresToolTierDef,
  toStackAcresToolTier,
  toolUpgradePrice,
  type StackAcresToolTier,
} from "@/lib/stackacres/equipment";
import {
  STACKACRES_CUTTERS,
  STACKACRES_STARTING_CUTTER,
  heldStackAcresCutter,
  isStackAcresBuyableCutter,
  isStackAcresCutter,
  ownedStackAcresCutters,
  stackacresCutterDef,
  type StackAcresBuyableCutter,
  type StackAcresCutter,
} from "@/lib/stackacres/cutters";
import { isUnbuiltCutter } from "@/lib/stackacres/unbuilt";
import {
  STACKACRES_EQUIPMENT,
  STACKACRES_EQUIPMENT_DEFS,
  canRowLength,
  hoeRowLength,
  tilesAhead,
  workableRun,
  type StackAcresBuyableEquipment,
  type Facing,
  type StackAcresEquipment,
} from "@/lib/stackacres/hoes";
import {
  HIRED_HAND_BEDS_TO_HIRE,
  HIRED_HAND_CHORES_EVERY_MS,
  HIRED_HAND_DAILY_WAGE,
  HIRED_HAND_NAME,
  HIRED_HAND_QUIT,
  type HiredHandChores,
  type HiredHandView,
} from "@/lib/stackacres/hired-hand";
import {
  evaluateStackAcresShopLock,
  type StackAcresShopProgress,
} from "@/lib/stackacres/shop-locks";
import {
  applyInfluenceDiscount,
  influenceTier,
  nextInfluenceTier,
} from "@/lib/stackacres/influence-tiers";
import { type Action, intentOf, newIntentKey, purchaseCueText, unitsBeingCollected } from "@/lib/stackacres/farm-actions";
import {
  createsStackAcresUnit,
  isOptimisticUnitId,
  predictLandSwing,
  predictStackAcresAction,
  predictedStoneSwing,
  predictedTreeSwing,
  unitIdsIn,
  withResolvedUnitIds,
  type FarmPredictContext,
  type MachineView,
} from "@/lib/stackacres/optimistic-actions";
import { sendActionWithRetry } from "@/lib/stackacres/action-retry";
import { EMPTY_EMPIRE, type EmpireSnapshot } from "@/lib/stackacres/empire-buildings";
import { builtSquares, type FarmGround } from "@/lib/stackacres/building-ground";
import { useEmpireBuild } from "./empire-build";
import { useGreenhousePlace } from "./greenhouse-place";
import { greenhouseSiteKey, type GreenhouseGround, type GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import { useHerdPlace } from "./herd-place";
import { useHerdRoundUp } from "./herd-round-up";
import { comboLabel, nextCombo, type ComboState } from "@/lib/stackacres/combo";
import { useAcreDeed } from "./acre-deed";
import { acreGate, acresView, type StackAcresAcresView } from "@/lib/stackacres/acres";
import { herdSquares, isHerdStock } from "@/lib/stackacres/herd";
import { marketQuote, npcLine } from "@/lib/stackacres/regional-supply";
import { calendar, outdoorDays, plantingWindow, regions } from "@/lib/stackacres/regional";
import type { GroceryView } from "@/lib/stackacres/grocery";
import type { Venue } from "@/lib/stackacres/restaurant-menu";
import type { RestaurantView } from "@/lib/stackacres/restaurant";
import type { LoungeView } from "@/lib/stackacres/lounge";
import { useGroceryArrange } from "./grocery-arrange";
import { GroceryDesk, type DeskTab } from "./grocery-desk";
import { MarketOwnerSheet } from "./market-owner-sheet";
import { useRestaurant } from "./use-restaurant";
import type { GroceryScene, TownTalk, TownTalkChoices } from "./world-contract";
import { StackAcresDialogDock, DOCK_MAX, type DockCard } from "./stackacres-dialog-dock";
import { StackAcresSpeech } from "./stackacres-speech";
import { isSpeaker, readMs } from "@/lib/stackacres/speech";
import { nameOfPerson } from "@/lib/stackacres-td/landmark-names";
import {
  GuessClaims,
  guessClaims,
  isClaimOnUnit,
  layFarmField,
  type ClaimKey,
  type FarmFields,
  type GuessField,
  type LayMode,
} from "@/lib/stackacres/pending-guesses";

/** A promise and the handle that settles it, for a gate another call has to
 *  be able to wait on -- see `pendingUnitCreates`. */
function settleable(): { promise: Promise<void>; settle: () => void } {
  let settle = () => {};
  const promise = new Promise<void>((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
}

/** How many rounds of waiting a provisional target gets before the tap is
 *  refused. One is the real case (the create that made it); the extra
 *  passes only cover a create that started while we were already waiting,
 *  and the bound is what stops a busy farm holding a tap open forever. */
/** The fence key of the map square under a soil square: the belt works soil squares, fences stand on map squares. */
function soilSquareFenceKey(tile: { tx: number; ty: number }): string {
  const { mx, my } = soilToMapTile(tile.tx, tile.ty);
  return fenceKey(mx, my);
}

/** Whether the farm owns the wild acre under a soil square (lib/stackacres/acres.ts). */
function acreGateAtSoilTile(tile: { tx: number; ty: number }, owned: ReadonlySet<string>) {
  const { mx, my } = soilToMapTile(tile.tx, tile.ty);
  return acreGate(mx, my, owned);
}

const PROVISIONAL_WAIT_PASSES = 3;

/**
 * StackAcres: a farm of staked crops and livestock, drawn as a place you look
 * around in.
 *
 * THERE IS NO PLOT GRID (see 2026-09-03's CLAUDE.md entry -- "districts hold
 * stock, not plots"), but THE FARM ITSELF IS THE CONTROLS. A tap that lands
 * on a unit's own picture collects, feeds or clears it where it stands; a
 * tap on a district's empty fenced ground drops ./stackacres-radial-menu.tsx
 * beside the finger to seed something there. Nothing opens, nothing has to be
 * travelled to first, and `place` follows the finger rather than the other
 * way round. lib/stackacres/tap-action.ts is what decides which of those a
 * given tap is, off `unitRowAction`, which is the one place that decides
 * what a unit affords.
 *
 * The sidebar that used to hold the deep end is gone. Buying outright and
 * expanding capacity moved to the Supply Store's Livestock shelf. Travelling
 * flies the
 * camera and nothing else -- so the old tap-district / wait / find-the-row /
 * press-Collect loop is gone. Its unit rows STAY, and are not redundant:
 * they remain the only keyboard and screen-reader path to everything a tap
 * on the canvas does, and the canvas is `aria-hidden` by design.
 *
 * The DATABASE is the one thing that did not move: `homestead_plots` (left
 * in place, inert), `homestead_units`, `homestead_capacity`,
 * `homestead_inventory`, `homestead_harvests`, `homestead_feed`,
 * `homestead_exchanges`, `profiles.homestead_access` keep their names --
 * live objects in a production schema, renaming them is a data migration to
 * fix a caption.
 *
 * No poll. Progress is a pure function of the timestamps the server already
 * sent, so a one-second local clock re-derives it and the only refetches are
 * mount and tab-return. The one thing that is NOT derivable is muck, which
 * the server rolls once at settlement -- so a collection response is
 * authoritative about it and the client never guesses.
 */

const DEFAULT_RETRY_AFTER_SECONDS = 5;

/** How long a refusal stays on screen before it fades out. */
const NOTICE_MS = 3200;

/** How many extra windows a batched flush may wait for its own intent to
 *  clear before sending anyway and letting `act` answer. Bounded so a stuck
 *  request can never hold a player's taps forever -- see `flushBatch`. */
const BATCH_FLUSH_ATTEMPTS = 3;
/** How long a rain request that failed waits before it is asked again. */
const RAIN_RETRY_MS = 20_000;

/** The processing track as this component holds it. The full machine
 *  snapshot (with the server's `canStart`), not the farmhand planner's
 *  narrower Pick: the Workshop sheet draws timers and ids off these rows. */
interface FarmProcessing {
  contract: StackAcresContractRow | null;
  inventory: StackAcresInventory;
  machines: MachineView[];
  wheatPlots: StackAcresWheatPlotSnapshot[];
}


interface StackAcresResponse {
  units: StackAcresUnitSnapshot[];
  /** How fresh this response is (lib/server/stackacres-revision-store.ts):
   *  strictly higher than any response for an action that finished earlier,
   *  regardless of which one this browser's fetch happens to see first.
   *  Absent only from a response old enough to predate the guard, which
   *  `applyResponse` reads as "apply it, same as always" rather than drop it
   *  -- see that function's own header. */
  revision?: number;
  /** Null for a cookie-less first visit: the read route never mints a session. */
  profile: PlayerProfile | null;
  feed: number;
  /** Water in the can. Absent from a response older than the can. */
  water?: number;
  /** The energy anchor (lib/stackacres/energy.ts). Absent from a response
   *  older than Chapter 1. */
  energy?: StackAcresEnergyAnchor;
  rainyDays?: number[];
  /** The farm clock (lib/stackacres/clock.ts): this farm's offset and the
   *  server's own now for the read. */
  clock?: { offsetMs: number; serverNowMs: number; fresh?: boolean };
  /** The second map's own resource HUD -- see StackAcresView's own doc
   *  comment. Absent from a response older than it, which the HUD reads as
   *  all-zero, same posture as every other stub-until-built field here. */
  empire?: EmpireSnapshot;
  /** The city grocery (lib/stackacres/grocery.ts): null where owning it isn't open yet, absent from an older response. */
  grocery?: GroceryView | null;
  /** The Lantern Lounge (lib/stackacres/lounge.ts). Absent from an older response. */
  lounge?: LoungeView;
  /** Only on a settled `grocery-collect`: the Gold that emptying actually paid, which may be a moment fresher
   *  than the till's own client-side estimate at the instant it was pressed. */
  groceryPaid?: number;
  /** Only on a settled `grocery-collect`: the part of the till that went to the Market's loan. */
  groceryToLoan?: number;
  /** The restaurant on the City plaza (lib/stackacres/restaurant.ts), absent from an older response. */
  restaurant?: RestaurantView;
  bakery?: RestaurantView;
  /** Only on a settled `restaurant-collect`: the Gold it paid. */
  restaurantPaid?: number;
  /** Only on a settled `settle-supply-bus`: the Gold the truck paid. */
  busSettled?: { settled: number; gold: number };
  /** Only on a settled `ship-livestock`: what each animal fetched at the sale barn. */
  shipped?: StackAcresShipment;
  capacity: Partial<Record<StackAcresStock, number>>;
  /** Land the player may work. Everything else is drawn as wild growth. */
  sectors: SectorId[];
  upkeep: StackAcresUpkeepState;
  /** The equipment rung held. Absent only from a response old enough to
   *  predate the ladder, which `toStackAcresToolTier` reads as the Trowel. */
  tool?: StackAcresToolTier;
  /** The axe held (lib/stackacres/axe.ts). Absent from a response older than it. */
  axe?: AxeLevel;
  /** Grass cutters owned, Scythe first. Absent from a response older than
   *  cutters, which leaves the Scythe alone in hand. */
  cutters?: StackAcresCutter[];
  boughtCutter?: StackAcresBuyableCutter;
  /** The better hoes owned. Absent from a response older than them. */
  equipment?: StackAcresEquipment[];
  boughtEquipment?: StackAcresBuyableEquipment;
  /** Earl, or null when nobody works here. Absent from a response older than him. */
  hand?: HiredHandView | null;
  /** XP in each skill (lib/stackacres/skills.ts). Absent from a response older than skills. */
  skills?: SkillXp;
  hiredHand?: true;
  /** Only on `hand-chores`: what his pass did. */
  handChores?: HiredHandChores;
  collected?: { stock: StackAcresStock; item: StackAcresItem; quantity: number; mucked: boolean };
  harvest?: {
    units: number;
    /** Produce actually credited to inventory -- base yield plus any crit
     *  bonus. Pays no Gold at all; see lib/server/stackacres-service.ts's own
     *  header. */
    tally: { item: StackAcresItem; quantity: number }[];
    /** Every settled unit's yield at today's sell price, before any bonus --
     *  a production figure, not Gold paid (a harvest pays none). */
    gross: number;
    mucked: number;
    /** Whether this sweep rolled a critical harvest. */
    crit: boolean;
    /** Bonus units a crit added, summed per item. Empty when the roll missed. */
    critBonus: { item: StackAcresItem; quantity: number }[];
    /** Extra produce earned by manual crop care in this sweep. */
    careBonus: number;
  };
  replanted?: boolean;
  replantError?: string;
  upgraded?: { from: StackAcresToolTier; to: StackAcresToolTier };
  /** Gold `pay-upkeep` just took for today's land upkeep. */
  upkeepCharged?: number;
  /* The processing track -- wheat, mills, stores, and the one open Town
   * Contract. Deliberately NOT folded into `units`: none of it is a
   * `homestead_units` row, and the harvest sweep that pays Gold must never be
   * able to reach it (lib/stackacres/machine-items.ts). All four are optional
   * so a phone holding a bundle older than this feature keeps working. */
  wheatPlots?: StackAcresWheatPlotSnapshot[];
  machines?: (StackAcresMachineSnapshot & { canStart: boolean })[];
  inventory?: StackAcresInventory;
  contract?: StackAcresContractRow | null;
  /** Units delivered to the shelter and the grocery (lib/stackacres/institutions.ts). */
  community?: CommunitySupply;
  /** How far each Town Revival institution has been repaired (lib/stackacres/revival.ts). */
  revival?: RevivalStages;
  cityHomes?: CityHome[];
  rentDueMs?: number | null;
  rentPaid?: number;
  /** Standing earned to date, for the town board's own header. Optional on the
   *  same terms as the four above. */
  influence?: number;
  /** Only on a settled `fulfill-contract`, and only the amounts -- the purse
   *  itself comes back on `profile` like every other payer's does. */
  contractReward?: { gold: number; influence: number };
  /** The Fermenting Vat's standing: null until one is placed. On every full
   *  view, so `undefined` means an old bundle or an optimistic patch, never
   *  "no vat". */
  vat?: VatContainer | null;
  cellar?: VatContainer | null;
  /** What one Workshop call just did, each set only by its own action's
   *  answer: `work` by the idle-worker pass, `processed` by `process`,
   *  `sold` by `sell`, `vatCollected` by `collect-vat`. The view itself
   *  already carries the resulting state; these are the sheet's own
   *  "here is what that press did" line. */
  work?: {
    wheatCollected: number;
    machinesStarted: number;
    machinesCollected: number;
    siloServings: number;
    goal?: ChapterGoal;
  };
  processed?: {
    recipe: RecipeId;
    produced: { item: MachineProcessedItem; quantity: number } | null;
    readyAt: string | null;
    goal?: ChapterGoal;
  };
  sold?: { item: MachineItemId; quantity: number; gold: number; net: number };
  vatCollected?: { quantity: number; tier: 1 | 2 | 3; stars: 1 | 2 | 3; multiplier: number; gold: number };
  /** Set by a successful `catch-fish` response; every other action's answer
   *  leaves this undefined. Which fish is the server's own dice roll --
   *  `inventory` above already carries the resulting count, this is only
   *  the cast's own "here is what you landed" line. */
  fishCaught?: { species: FishSpecies };
  /** Set by a `feed`/`feed-pen` whose serving earned extra eggs (Spinach). */
  fed?: { toast: string };
  /** Set by a `care` response to what THIS tend did (lib/stackacres/barn.ts).
   *  `gift` is non-null only on the one tend in a farm's life that earns
   *  each of Ray's three rungs. */
  cared?: {
    unitId: string;
    name: string;
    streak: number;
    bonus: number;
    gift: { servings: number; line: string } | null;
  };
  /** Names, ages and bloodlines (lib/stackacres/bloodlines.ts). Null with no book to read; absent on a predicted patch. */
  herd?: HerdBook | null;
  /** Only on `pair-animals` and `welcome-young`: who was paired, and who arrived. */
  paired?: { names: [string, string]; days: number };
  born?: { unitId: string; parentId: string };
  /** Set by a `settle-herd` response: who was settled, and how many of them that was today's visit for. */
  herdSettled?: { unitIds: string[]; tended: number; gift: { servings: number; line: string } | null };
  /** The Hunting Tag counter. Absent from a response older than the Deep Woods. */
  hunt?: HuntView;
  /** Only on `start-hunt`: what the woods turned up. */
  huntStarted?: HuntStarted;
  /** Only on `take-shot`: how the shot went. */
  shot?: ShotOutcome;
  boughtTag?: true;
  /** Set by a `chop-tree` response to what THIS swing did; null when the
   *  swing missed (the tree was already felled by a faster request). Every
   *  other action's answer leaves this undefined. */
  woodChopped?: { nodeId: string; quantity: number; felled: boolean } | null;
  /** Every choppable tree's current chop state, always present -- see
   *  lib/stackacres/wood.ts's `WoodNodeSnapshot`. */
  woodNodes?: WoodNodeSnapshot[];
  /** Set by a `mine-stone` response to what THIS swing did. `landed: false`
   *  means the node was already broken and had not yet regrown. Every other
   *  action's answer leaves this undefined. */
  stoneMined?: { landed: boolean; broke: boolean; amount: number };
  /** Set by a `work-out` response to what THIS session did. Every other action leaves this undefined. */
  workedOut?: { station: GymStationId; xp: number; level: number; leveledUp: boolean };
  /** What one swing at (or one blast on) something standing on unclaimed
   *  land did -- see lib/server/stackacres-service.ts's `workStackAcresLand`.
   *  Null when nothing landed, the same "a lost race says nothing" posture
   *  `woodChopped` takes. */
  landCleared?: {
    obstacleId: string;
    ground: ClearingGround;
    item: MachineItemId | null;
    quantity: number;
    cleared: boolean;
    sectorOpened: boolean;
  } | null;
  /** Every Stone boulder's current mine state, always present -- see
   *  lib/stackacres/stone-nodes.ts's `StoneNodeSnapshot`. */
  stoneNodes?: StoneNodeSnapshot[];
  /** Set by a `gather-forage` response to what THIS pick took. Null means
   *  the bush was already bare. Every other action's answer leaves this
   *  undefined. */
  foraged?: { nodeId: string; berries: number; energy: number } | null;
  /** Every forage bush's current state, always present -- see
   *  lib/stackacres/forage.ts's `ForageNodeSnapshot`. */
  forageNodes?: ForageNodeSnapshot[];
  landObstacles?: LandObstacleSnapshot[];
  /** Every fence piece this farm has put up, by Homestead map square. */
  fences?: FencePiece[];
  /** Every sprinkler this farm has put up, by soil square. */
  sprinklers?: Sprinkler[];
  paths?: PathPiece[];
  /** The wild acres this farm owns and what the next one costs. */
  acres?: StackAcresAcresView;
  /** The guard dogs standing on the Homestead, by map square. */
  guardDogs?: GuardDog[];
  ownsCat?: boolean;
  made?: ChapterGoal[];
  /** Set (to an item id or null) by a `tap-secret-zone` response only --
   *  absent from every other action's answer. */
  discovery?: SecretItemId | null;
  /** Hidden secrets: what is held, and whether a crit boost is armed. Absent
   *  only from a response old enough to predate the feature. */
  secrets?: { held: Partial<Record<SecretItemId, number>>; boostArmed: boolean };
  secretDonations?: Record<SecretItemId, boolean>;
  /** Where the Greenhouse (lib/stackacres/greenhouse.ts) stands, or null while
   *  the farm has none. Absent only from a response old enough to predate the
   *  feature, which `applyResponse` reads as "not yet". */
  greenhouse?: GreenhouseSite | null;
  /** Whether the Crop Fields (lib/stackacres/crop-fields.ts) have been
   *  unlocked. Same "absent means not yet" posture as `greenhouse`. */
  cropFieldsUnlocked?: boolean;
  /** Whether Ray's seed pouch has been handed over (lib/stackacres/starter-seeds.ts), which is how a new farm
   *  is told apart. The name is from when the opening handed it over. Only a live answer is trusted for it:
   *  the offline copy of the farm leaves it out. */
  openingSeen?: boolean;
  /** Purchased soil beds (lib/stackacres/soil.ts). Absent only from a
   *  response old enough to predate the feature, which `applyResponse` reads
   *  as "no purchased tiles yet" -- starter tiles are never carried here, see
   *  `StackAcresView.soilTiles`'s own doc comment. */
  soilTiles?: SoilTile[];
  /** Unplanted crop seeds per crop id. Absent on a response predating Ray's
   *  seed shelf, which reads as an empty shelf. */
  seedStock?: SeedStock;
  error?: string;
  /** A refusal's own view of the units, plus how fresh it is. Absent only
   *  from a response old enough to predate the revision guard (`applyResponse`
   *  then applies it unconditionally, same as before). */
  round?: { units: StackAcresUnitSnapshot[]; revision?: number };
  /** NPC friendship: this player's current gift points and keepsake ladder
   *  progress with every NPC that has one. Absent only from a response old
   *  enough to predate the feature. See lib/stackacres/friendship.ts. */
  friendship?: Record<NpcId, StackAcresFriendshipView>;
  /** Set only by a `give-gift` response; every other action's answer leaves
   *  this undefined. `friendship` above already carries the resulting
   *  state -- this is only the dialogue's own confirmation. */
  gift?: {
    npc: NpcId;
    points: number;
    outcome: GiftOutcome | "insufficient-item";
    grantedKeepsake: KeepsakeId | null;
  };
  /** The travelers' story, straight off `StackAcresView.story`. Always
   *  present on a current server --
   *  optional only so a bundle old enough to predate the feature keeps
   *  working, which leaves every traveler's bubble unreachable rather than
   *  wrong. See lib/stackacres/story/. */
  story?: StackAcresStoryView;
  /** The Daily Farm Board, straight off `StackAcresView.farmBoard`. Optional
   *  for the same reason `story` above is: a bundle that predates the
   *  feature shows no board rather than an empty one. */
  farmBoard?: FarmBoardView;
  /** The supply bus, straight off `StackAcresView.supplyBus`. Null when the server could not read it. */
  supplyBus?: StackAcresSupplyBusView | null;
  /** Set only by a `story-meet`/`story-turn-in` response; every other
   *  action's answer leaves this undefined. `story` above already carries
   *  the resulting standing -- this is only what THIS call just did, so the
   *  dialogue's own "hello" -> "progress" or "done" -> "home" switch can
   *  fire off the same response that produced it rather than waiting for
   *  the next node derivation. */
  storyResult?: {
    traveler: TravelerId;
    outcome: "met" | "already-met" | "advanced" | "completed" | "reward-required";
    granted: readonly string[];
    /** Seed the quest handed over, straight into the pouch. */
    seeds?: { crop: StackAcresCrop; quantity: number };
  };
}

/**
 * A shelf in Ray's store, named and given the painted badge of what is on it.
 *
 * The three shelves shipped as three uppercase kickers with nothing to tell
 * them apart, so the whole sheet read as one wall of body copy and a player
 * scrolling for the exchange window had to read their way to it. The badge is
 * the same vector painter the icon beside a barn row uses, at a size a thumb
 * can find while moving -- the shelves are now told apart by picture first and
 * by wording second.
 */
function StoreShelf({ icon, children }: { icon: PainterName; children: ReactNode }) {
  return (
    <p className="sa-group-label sa-shelf">
      <span className="sa-shelf-badge" aria-hidden="true">
        <StackAcresIcon name={icon} size={22} />
      </span>
      {children}
    </p>
  );
}

/**
 * The Supply Store's own seven shelves. Each is a full screen of the store
 * rather than a stop on one long scroll -- a player who wants soil taps
 * "Soil" and sees only soil, the same "one thing at a time" shape the
 * seed/soil/feed radial menus already use out on the map. Seeds is the one
 * shelf that still scrolls (it is Ray's whole catalogue), and that is fine:
 * a player who opened it already knows it is nothing but seeds.
 *
 * Livestock reuses the `buyOptionsForZone`/`StackAcresBuySection` pair the
 * deleted signpost drawer used, fed every livestock zone that's currently
 * unlocked rather than only whichever one you're standing in -- hens/pigs/
 * cattle used to be buyable only by travelling to their own district (Hen
 * Haven, the Fold, Ox Fields).
 *
 * Nothing here pays Gold. Selling happens in town, to the buyer who takes
 * that good (lib/stackacres/town-buyers.ts, ./town-buyer-sheet.tsx).
 */
type StoreTab = "livestock" | "feed" | "equipment" | "hunting";

const STORE_TABS: { id: StoreTab; label: string; icon: PainterName }[] = [
  { id: "livestock", label: "Livestock", icon: "ico-egg" },
  { id: "feed", label: "Feed", icon: "ico-feed" },
  { id: "equipment", label: "Tools", icon: "ico-scythe" },
  { id: "hunting", label: "Hunting", icon: "ico-bow" },
];

/** A bag/serving/seed price, spelled out unambiguously as Gold rather than
 *  a bare "1,234g" -- a number with a lowercase-letter unit reads as
 *  anything (grams, generic currency) until you already know the game's
 *  shorthand. The coin badge is the same one the header's own balance
 *  uses, so it never needs a second look. */
function StoreCost({ amount }: { amount: number }) {
  return (
    <span className="sa-store-cost">
      <StackAcresPixelIcon name="coin" />
      {amount.toLocaleString()}
    </span>
  );
}

// One request for the whole count: repeated single buys get dropped by the in-flight guard in `act`.
function BuyQuantityControls({
  unitPrice,
  maxQuantity,
  gold,
  pending,
  onBuy,
}: {
  unitPrice: number;
  /** The server's per-request ceiling for this shelf. */
  maxQuantity: number;
  gold: number;
  pending: boolean;
  onBuy: (quantity: number) => void;
}) {
  const [quantity, setQuantity] = useState(1);
  const clamped = Math.min(Math.max(1, quantity), maxQuantity);
  const cost = unitPrice * clamped;
  return (
    <div className="sa-buy-qty-row">
      <div className="sa-qty-stepper" role="group" aria-label="Quantity">
        <button
          type="button"
          className="sa-qty-btn"
          disabled={pending || clamped <= 1}
          aria-label="Decrease quantity"
          onClick={() => setQuantity((q) => Math.max(1, Math.min(maxQuantity, q) - 1))}
        >
          −
        </button>
        <span className="sa-qty-value" aria-live="polite">{clamped}</span>
        <button
          type="button"
          className="sa-qty-btn"
          disabled={pending || clamped >= maxQuantity}
          aria-label="Increase quantity"
          onClick={() => setQuantity((q) => Math.min(maxQuantity, Math.max(1, q) + 1))}
        >
          +
        </button>
      </div>
      <button
        type="button"
        className="sa-cta"
        disabled={pending || gold < cost}
        aria-label={`Buy ${clamped}, ${cost.toLocaleString()} Gold`}
        onClick={() => onBuy(clamped)}
      >
        <span>Buy {clamped} {clamped === 1 ? "seed" : "seeds"}</span>
        <StoreCost amount={cost} />
      </button>
    </div>
  );
}

/** Re-derives readiness, hunger and dry soil locally so a unit flips without a
 *  network trip. See `withLocalClockUnit`. */
function withLocalClock(units: StackAcresUnitSnapshot[], nowMs: number, day: number): StackAcresUnitSnapshot[] {
  return units.map((unit) => withLocalClockUnit(unit, nowMs, day));
}

const NO_CLAIMS: ReadonlySet<ClaimKey> = new Set();

/** The specs turn the first-run prompts (the intro and "make your farmer") off for every fresh farm. */
const FIRST_RUN_OFF = process.env.NEXT_PUBLIC_STACKACRES_SKIP_FIRST_RUN === "1";
/** `?firstrun=1` gives a fresh farm its first run even with FIRST_RUN_OFF: the spec that checks Ray's pouch uses it. */
const firstRunAsked = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("firstrun") === "1";

/** The offline copy is presentation-only. It is never used as authority for
 * Gold, inventory, seeds, readiness, or a write. The server remains the only
 * place where those values become real. Cache by save generation, even for slot 1. */
function cacheStackAcresView(data: Partial<StackAcresResponse>, slot: string): void {
  const profileId = data.profile?.id;
  if (!profileId || !data.units) return;
  try {
    window.localStorage.setItem(
      `${STACKACRES_OFFLINE_CACHE_PREFIX}${slot}`,
      JSON.stringify({ savedAt: Date.now(), data }),
    );
  } catch {
    // Private browsing and full storage are both valid browser states.
  }
}

function readCachedStackAcresView(slot: string): Partial<StackAcresResponse> | null {
  try {
    const raw = window.localStorage.getItem(`${STACKACRES_OFFLINE_CACHE_PREFIX}${slot}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data?: Partial<StackAcresResponse> };
    return parsed.data?.profile?.id && Array.isArray(parsed.data.units) ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The part of an answer a guess can touch, in the shape the farm holds it. */
function farmFieldsOf(data: Partial<StackAcresResponse>): Partial<FarmFields> {
  const fields: Partial<FarmFields> = {};
  if (data.units) fields.units = data.units;
  if (data.profile) fields.profile = data.profile;
  if (typeof data.feed === "number") fields.feed = data.feed;
  if (typeof data.water === "number") fields.water = data.water;
  if (data.energy) fields.energy = data.energy;
  if (data.capacity) fields.capacity = data.capacity;
  if (data.seedStock) fields.seedStock = data.seedStock;
  if (data.sectors) fields.sectors = data.sectors;
  if (data.upkeep) fields.upkeep = data.upkeep;
  // Through toStackAcresToolTier rather than a cast, for the same reason the
  // store reads it that way: an unknown rung must degrade to a playable one.
  if (data.tool) fields.tool = toStackAcresToolTier(data.tool);
  if (data.cutters) fields.cutters = ownedStackAcresCutters(data.cutters);
  if (typeof data.influence === "number") fields.influence = data.influence;
  if (data.greenhouse !== undefined) fields.greenhouse = data.greenhouse;
  if (typeof data.cropFieldsUnlocked === "boolean") fields.cropFieldsUnlocked = data.cropFieldsUnlocked;
  if (data.soilTiles) fields.soilTiles = data.soilTiles;
  if (data.forageNodes) fields.forageNodes = data.forageNodes;
  if (data.landObstacles) fields.landObstacles = data.landObstacles;
  if (data.woodNodes) fields.woodNodes = data.woodNodes;
  if (data.stoneNodes) fields.stoneNodes = data.stoneNodes;
  if (data.fences) fields.fences = data.fences;
  if (data.sprinklers) fields.sprinklers = data.sprinklers;
  if (data.paths) fields.paths = data.paths;
  if (data.guardDogs) fields.guardDogs = data.guardDogs;
  if (typeof data.ownsCat === "boolean") fields.ownsCat = data.ownsCat;
  if (data.made) fields.made = data.made;
  if (data.secrets) fields.secrets = data.secrets;
  if (data.secretDonations) fields.secretDonations = data.secretDonations;
  // All four move together or not at all: a response either carries the
  // processing track or predates it, and a half-applied one would show a
  // contract next to inventory numbers from a different moment.
  if (data.inventory && data.wheatPlots && data.machines) {
    fields.contract = data.contract ?? null;
    fields.inventory = data.inventory;
    fields.machines = data.machines;
    fields.wheatPlots = data.wheatPlots;
  }
  return fields;
}

/** A click with a tool picked by hand uses that tool. The Hand leaves the choice to the Smart Action, and so
 *  does the seed pouch: picking it says what to plant, and the same clicks still dig, water and harvest. */
function locksClicks(tool: BeltTool): boolean {
  return tool !== "hand" && tool !== "seeds";
}

/**
 * The farm, from the title screen on. Going back to the title starts a new one
 * from scratch (`key`), so the next save picked never opens on what the last one
 * left in state: the farm, guesses held from it, the revision, the opening.
 */
export function StackAcresFarm() {
  const [visit, setVisit] = useState<{ id: number; notice: string | null }>({ id: 0, notice: null });
  // Ends one visit only: a late answer from a farm already left must not close the next one.
  const backToTitle = useCallback(
    (notice: string | null = null) => setVisit((now) => (now.id === visit.id ? { id: now.id + 1, notice } : now)),
    [visit.id],
  );
  return (
    <>
      <HomeScreenHost />
      <StackAcresFarmScreen key={visit.id} notice={visit.notice} onBackToTitle={backToTitle} />
    </>
  );
}

/** The farm shell, over the top-down world (components/arcade/stackacres-td/). */
function StackAcresFarmScreen({
  notice,
  onBackToTitle,
}: {
  /** Why the last visit ended, when the player did not choose to leave. */
  notice: string | null;
  onBackToTitle: (notice?: string) => void;
}) {
  const [units, setUnits] = useState<StackAcresUnitSnapshot[]>([]);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  /** The empire district's own resource HUD -- see StackAcresResponse's own
   *  doc comment. Honest zeros until that map's economy exists. */
  const [empire, setEmpire] = useState<EmpireSnapshot>(EMPTY_EMPIRE);
  const built = useMemo(() => builtSquares(empire.buildings), [empire.buildings]);
  /** The city grocery as the server last said, and the manager's desk while it's open. */
  const [grocery, setGrocery] = useState<GroceryView | null>(null);
  const [lounge, setLounge] = useState<LoungeView | null>(null);
  const [bakeryView, setBakeryView] = useState<RestaurantView | null>(null);
  const [venue, setVenue] = useState<Venue>("restaurant");
  const [enteringKitchen, setEnteringKitchen] = useState(false);
  const [restaurantView, setRestaurantView] = useState<RestaurantView | null>(null);
  const [desk, setDesk] = useState<{ tab: DeskTab; focus: string | null } | null>(null);
  const [feed, setFeed] = useState(0);
  const [water, setWater] = useState(WATER_CAPACITY);
  const [energy, setEnergy] = useState<StackAcresEnergyAnchor>(() => ({
    level: ENERGY_START,
    updatedAt: new Date().toISOString(),
  }));
  const [community, setCommunity] = useState<CommunitySupply>({ shelter: 0, grocery: 0 });
  const [revival, setRevival] = useState<RevivalStages>(FRESH_REVIVAL);
  const [rentDueMs, setRentDueMs] = useState<number | null>(null);
  const [cityHomes, setCityHomes] = useState<CityHome[]>([]);
  const [homeOpen, setHomeOpen] = useState<CityHome | null>(null);
  const [revivalOpen, setRevivalOpen] = useState<InstitutionId | null>(null);
  const [rainyDays, setRainyDays] = useState<readonly number[]>([]);
  /**
   * The farm clock (lib/stackacres/clock.ts): this farm's offset, and how far
   * the server's clock is ahead of this device's. A ref, because the map reads
   * it every frame through `gameHourNow`.
   */
  const clockRef = useRef({ offsetMs: 0, skewMs: 0, fresh: false });
  /** A new farm still waiting on its first morning. The clock holds at 6 AM until the opening screens close. */
  const [clockFresh, setClockFresh] = useState(false);
  /** While a sleep is on its way, the offset it replaced. A response that
   *  still carries that one was read before the sleep landed. */
  const sleepingFrom = useRef<number | null>(null);
  const gameHourNow = useCallback(
    () => (clockRef.current.fresh ? WAKE_HOUR : gameHourAt(Date.now() + clockRef.current.skewMs, clockRef.current.offsetMs)),
    [],
  );
  const gameDayNow = useCallback(() => gameDayAt(Date.now() + clockRef.current.skewMs, clockRef.current.offsetMs), []);
  /** The growing day crops are aged against: turns over at 6 AM. */
  const growDayNow = useCallback(() => growDayAt(Date.now() + clockRef.current.skewMs, clockRef.current.offsetMs), []);
  /** The server's now, in ms: what the grocery's till is read against, whatever this device's clock says. */
  const serverNowMs = useCallback(() => Date.now() + clockRef.current.skewMs, []);
  /** The farm's own time in ms, slept-through nights included: what the restaurant's shifts run on. */
  const farmNow = useCallback(() => Date.now() + clockRef.current.skewMs + clockRef.current.offsetMs, []);
  /**
   * The clock on screen, re-read every couple of seconds and whenever the offset moves: the hour, the farm's
   * day number (the supply bus's calendar), and the growing day (turns at 6 AM), which ages the crops.
   */
  const [{ hour: clockHour, day: clockDay, growDay }, setFarmClock] = useState(() => farmClockAt(Date.now(), 0));
  const syncClock = useCallback(() => {
    const { offsetMs, skewMs, fresh } = clockRef.current;
    const clock = farmClockAt(Date.now() + skewMs, offsetMs);
    setFarmClock(fresh ? { ...clock, hour: WAKE_HOUR } : clock);
  }, []);
  useEffect(() => {
    const timer = window.setInterval(syncClock, 2000);
    return () => window.clearInterval(timer);
  }, [syncClock]);
  /** Read off the day rather than kept beside it, so the rain starts and stops at 6 AM without an answer. */
  const rainy = rainyDays.includes(growDay);
  /** The growing day `rainyDays` was sent for. It covers one day either side. */
  const weatherDay = useRef<number | null>(null);
  /** The bed's "Go to sleep?" card, where the bed was tapped, or null. */
  const [sleepDialog, setSleepDialog] = useState<TapPoint | null>(null);
  const [daySummary, setDaySummary] = useState<StackAcresDaySummaryData | null>(null);
  const daySummaryRef = useRef<StackAcresDaySummaryData>({ watered: 0, ready: 0, truckGold: 0, groceryGold: 0, wages: 0 });
  const daySummaryOpen = useRef(false);
  /** The map's own box, so a drag tool can be kept inside it. */
  const fieldRef = useRef<HTMLDivElement>(null);
  const [capacity, setCapacity] = useState<Partial<Record<StackAcresStock, number>>>({});
  const [toolTier, setToolTier] = useState<StackAcresToolTier>(STACKACRES_STARTING_TIER);
  const [axe, setAxe] = useState<AxeLevel>(1);
  // Grass cutters owned, and the one last picked on this device. `cutter` is
  // what is actually in hand: the pick while it is still owned, else the best.
  const [cutters, setCutters] = useState<StackAcresCutter[]>([STACKACRES_STARTING_CUTTER]);
  const [pickedCutter, setPickedCutter] = useState<StackAcresCutter | null>(null);
  // The better hoes bought so far (lib/stackacres/hoes.ts).
  const [equipment, setEquipment] = useState<StackAcresEquipment[]>([]);
  /** What the best can in the shed holds. */
  const canCapacity = useMemo(() => waterCapacity(equipment), [equipment]);
  const [hand, setHand] = useState<HiredHandView | null>(null);
  // The Hunting Tag counter, and the easier aim a player may switch on. The
  // choice is theirs alone and lives in this browser; the server is told with
  // each `start-hunt` and keeps it for that attempt.
  const [hunt, setHunt] = useState<HuntView | null>(null);
  const [huntAssist, setHuntAssist] = useState(false);
  const [huntGuide, setHuntGuide] = useState(false);
  /** Hands an answer to the hunt (hunt-game.tsx), which is set up after `act` is. */
  const beginHunt = useRef<((started: HuntStarted) => void) | null>(null);
  const settleHunt = useRef<((shot: ShotOutcome) => void) | null>(null);
  const huntAssistRef = useRef(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const on = window.localStorage.getItem("sa-hunt-assist") === "1";
        huntAssistRef.current = on;
        setHuntAssist(on);
      } catch {
        // Blocked storage: the standard aim stays.
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  const chooseHuntAssist = useCallback((on: boolean) => {
    huntAssistRef.current = on;
    setHuntAssist(on);
    try {
      window.localStorage.setItem("sa-hunt-assist", on ? "1" : "0");
    } catch {
      // Blocked storage: it holds for this visit only.
    }
  }, []);
  const [skills, setSkills] = useState<SkillXp>(NO_SKILL_XP);
  /** The most skill XP any answer has shown, so a level-up is named once and a first load names none. */
  const skillXpSeen = useRef<SkillXp | null>(null);
  const cutter = heldStackAcresCutter(pickedCutter, cutters);
  const visibleCutters = useMemo(
    () =>
      STACKACRES_CUTTERS.filter(
        (id) =>
          !isUnbuiltCutter(id) || (id !== STACKACRES_STARTING_CUTTER && cutters.includes(id)),
      ),
    [cutters],
  );
  useEffect(() => {
    // Deferred a tick, same as Ray's hello below: react-hooks/set-state-in-effect
    // rejects a synchronous setState in the effect body.
    const timer = window.setTimeout(() => {
      try {
        const stored = window.localStorage.getItem("sa-cutter");
        if (isStackAcresCutter(stored)) setPickedCutter(stored);
      } catch {
        // Blocked storage: the best cutter owned stays in hand.
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  const [showBarn, setShowBarn] = useState(false);
  // NPC friendship. Seeded to a fresh player's own answer for every NPC that
  // has one, rather than an empty object, so a render before the first read lands never has
  // to guard a missing key.
  const [friendship, setFriendship] = useState<Record<NpcId, StackAcresFriendshipView>>(() => {
    const initial = {} as Record<NpcId, StackAcresFriendshipView>;
    FRIENDSHIP_NPCS.forEach((npc) => {
      initial[npc] = friendshipView(npc, freshFriendship(), new Date());
    });
    return initial;
  });
  /**
   * A gift dialogue, one NPC at a time, shown in the dialog dock -- opened by
   * tapping Ivy (the "greeting" phase, a line plus her item picker), closed when
   * the view moves (`onViewMoved`) or by its own close button, or replaced by the
   * "result" phase once a gift answers. A gift result also says WHICH NPC
   * it was for.
   */
  type GiftDialogueState =
    | { phase: "greeting"; npc: NpcId; line: string }
    | {
        phase: "result";
        npc: NpcId;
        outcome: GiftOutcome | "insufficient-item";
        points: number;
        grantedKeepsake: KeepsakeId | null;
      };
  const [giftDialogue, setGiftDialogue] = useState<GiftDialogueState | null>(null);
  /**
   * The travelers' story: the server's own view (Ray plus the ten travelers,
   * lib/stackacres/story/). Fed by every response's `story` field, same
   * "full state, not a diff" posture every other server-owned slice here
   * takes -- `useStackAcresStory` (below) is what turns this into the open
   * bubble and its optimistic tick.
   */
  const [storyView, setStoryView] = useState<StackAcresStoryView | null>(null);
  /**
   * The Daily Farm Board, as the server counted it. Same "full state, not a
   * diff" posture as `storyView` above: every response carries the whole
   * board, so a line that just completed arrives already complete and there
   * is no local reducer to keep in step.
   */
  const [farmBoard, setFarmBoard] = useState<FarmBoardView | null>(null);
  /** The supply bus the town is waiting on (lib/stackacres/supply-bus.ts), and whether its sheet is open. */
  const [supplyBus, setSupplyBus] = useState<StackAcresSupplyBusView | null>(null);
  const [busOpen, setBusOpen] = useState<"homestead" | "city" | false>(false);
  /**
   * Land the player may work, and what keeping it costs today.
   *
   * Seeded to home-only rather than to everything, the same posture the scene
   * takes with its own `locked` default: until the first read lands, drawing
   * a farm on land that might not be cleared is the wrong way to be wrong.
   */
  const [sectors, setSectors] = useState<SectorId[]>([HOME_SECTOR]);
  /** This profile's placed soil beds -- every one of it, since the free
   *  starter grant was removed (see lib/stackacres/soil.ts's own "starter
   *  kit" section). */
  const [soilTiles, setSoilTiles] = useState<SoilTile[]>([]);
  /** Crop seeds bought from Ray but not planted yet -- the ownership filter
   *  that keeps the gel dock from ever offering a crop the player isn't
   *  carrying, see `cropFieldGelItems`. */
  const [seedStock, setSeedStock] = useState<SeedStock>({});
  const [upkeep, setUpkeep] = useState<StackAcresUpkeepState>(() => upkeepState(0, 0));
  /**
   * The processing track (wheat, mills, the one open Town Contract), held as
   * one object rather than four pieces of state: it arrives as a whole in
   * every response, and the panels that read it (contractPosted, the
   * Greenhouse/Mill inventory rows) want it consistent within one render
   * rather than four separately-updated fields that could briefly disagree.
   * Used to also feed the scene's own automated farmhand -- that wiring is
   * gone along with his walk; this state stays for the UI's own sake.
   */
  const [processing, setProcessing] = useState<FarmProcessing>(() => ({
    contract: null,
    inventory: emptyInventory(),
    machines: [],
    wheatPlots: [],
  }));
  /** The Fermenting Vat, or null until one is placed. Its own atom rather
   *  than a fifth field on `processing`: no predictor moves it (the vat's
   *  sheet awaits the server), so it never needs to ride the snapshot. */
  const [vat, setVat] = useState<VatContainer | null>(null);
  const [cellar, setCellar] = useState<VatContainer | null>(null);
  /** The wild district a finger just landed on, if the clearing modal is up. */
  const [clearing, setClearing] = useState<SectorId | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [offline, setOffline] = useState(() => typeof navigator !== "undefined" && !navigator.onLine);
  /** The first read of the farm failed, so the loading screen offers a retry instead of an empty farm. */
  const [loadFailed, setLoadFailed] = useState(false);
  const hasLoadedOnce = useRef(false);
  const [worldReady, setWorldReady] = useState(false);
  // How many maps have come up: the opening has to know if the one it was playing on was replaced.
  const [worldEpoch, setWorldEpoch] = useState(0);
  /**
   * The intents with a request in the air right now, mirrored into render so
   * a button can grey out ITS OWN action while it settles -- and only its
   * own. This replaced a single global `busy` flag that disabled every
   * control on the screen for the whole round trip: with the optimistic
   * layer applying each guess synchronously (see `act`), an unrelated button
   * has no reason to wait. The authoritative copy is the `inFlight` ref
   * below; this is the render-visible shadow of it.
   */
  const [pendingIntents, setPendingIntents] = useState<ReadonlySet<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [error]);
  // Nothing on the map reads a held StackAcresTool any more; the belt replaced it
  // (lib/stackacres/toolbelt.ts). Kept only to satisfy the world contract's own prop.
  const tool: StackAcresTool = "inspect";
  /**
   * The tool belt (lib/stackacres/toolbelt.ts). What is held decides what the
   * Use key and a tap on a square do, which is what replaced tapping a thing
   * and then dragging a token onto it.
   */
  /** He is standing by the dock, so the belt shows the rod and the bait (scene.ts `onNearWater`). */
  const [nearWater, setNearWater] = useState(false);
  /** What he picked by hand in the kit drawer. The Smart Action key falls back to it when nothing fits better. */
  const [pinned, setBelt] = useState<BeltTool>("hand");
  // Walking away from the dock puts the rod down: its slot is gone, so the hand is what is held.
  const [wasNearWater, setWasNearWater] = useState(nearWater);
  if (nearWater !== wasNearWater) {
    setWasNearWater(nearWater);
    if (!nearWater && pinned === "rod") setBelt("hand");
  }
  /** What stands in front of him, said by the map only when his tile, facing or an action changes. Null indoors. */
  const [front, setFront] = useState<FrontProbe | null>(null);
  /** The kit drawer (the belt and the bag) is open. */
  const [kitOpen, setKitOpen] = useState(false);
  /** The crop the seed pouch sows, and whether its wheel is open. Until one is
   *  picked, or once the picked one runs out, the pouch takes the first seed
   *  held, so a new farm with only Ray's wheat can sow without opening the wheel. */
  const [pickedSeed, setSeed] = useState<StackAcresCrop | null>(null);
  const seed =
    pickedSeed && (seedStock[pickedSeed] ?? 0) > 0
      ? pickedSeed
      : STACKACRES_CROPS.find((crop) => (seedStock[crop] ?? 0) > 0) ?? pickedSeed;
  const [seedWheelOpen, setSeedWheelOpen] = useState(false);
  /** The bag page beside the belt: fence, sprinklers, and by the dock the rod and bait. */
  const [bagOpen, setBagOpen] = useState(false);
  /** The one bed the hoe has asked about lifting. Cleared by anything else the player does. */
  const [armedLift, setArmedLift] = useState<{ tx: number; ty: number } | null>(null);
  /** The hoe switched to lifting beds, by a second press on its slot. Off unless chosen: the hoe digs. */
  const [hoeLifting, setHoeLifting] = useState(false);
  const hoeLifts = pinned === "hoe" && hoeLifting;
  const [nowMs, setNowMs] = useState(() => Date.now());
  /** Hidden secrets: what is held, and whether a crit boost is armed. Empty
   *  and unarmed until the first read lands. */
  const [secrets, setSecrets] = useState<{
    held: Partial<Record<SecretItemId, number>>;
    boostArmed: boolean;
  }>({ held: {}, boostArmed: false });
  const [secretDonations, setSecretDonations] = useState<Record<SecretItemId, boolean>>(
    () => Object.fromEntries(SECRET_ITEM_IDS.map((id) => [id, false])) as Record<SecretItemId, boolean>,
  );
  const [showMap, setShowMap] = useState(false);
  const [showFarmMenu, setShowFarmMenu] = useState(false);
  // A changing dismiss handler would refocus Close on every farm update.
  const closeFarmMenu = useCallback(() => {
    panelSound();
    setShowFarmMenu(false);
  }, []);
  const farmSound = useFarmSound();
  const [confirmLeave, setConfirmLeave] = useState(false);
  /** The chapter Ray is congratulating the player on, or null. */
  const [chapterCard, setChapterCard] = useState<Chapter | null>(null);
  /** Where the farmer stood when the map was opened, for its "you are here". */
  const [showStore, setShowStore] = useState(false);
  const [showSeedSeller, setShowSeedSeller] = useState(false);
  /** Which of the City's buyers is open, or null. */
  const [townBuyer, setTownBuyer] = useState<TownBuyerId | null>(null);
  const [showMill, setShowMill] = useState(false);
  /** The Market owner's sale dialog is open. */
  const [ownerOpen, setOwnerOpen] = useState(false);
  useEffect(() => {
    if (!showSeedSeller) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowSeedSeller(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [showSeedSeller]);
  // Escape closes the store, same as every sheet that uses useModalDismiss.
  // The store lives inline in this component rather than in its own file, so
  // it carries its own listener instead of that hook.
  useEffect(() => {
    if (!showStore) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowStore(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [showStore]);
  /** Which shelf of the Supply Store is showing. One category on screen at
   *  a time instead of every shelf stacked in one long scroll -- see the
   *  store's own render block below for why. */
  const [storeTab, setStoreTab] = useState<StoreTab>("livestock");
  /**
   * The store's own splash-ring taps (the close key, each shelf tab) -- see
   * `.sa-store-card`'s own CSS comment for why this is a real, if brief,
   * piece of state instead of a CSS `:active` rule: a ring keyed to `:active`
   * reverts the instant a finger lifts, which cuts the animation off rather
   * than letting it fade, and reads as a pop rather than a splash.
   *
   * One shared array rather than one `useState` per splashable button --
   * `STORE_TABS` renders in a `.map()`, and a hook cannot live inside one.
   * Each entry is tagged with which button it belongs to (`key`) so a
   * button only ever renders its own splashes, never another one's.
   */
  const [storeSplashes, setStoreSplashes] = useState<
    { id: number; key: string; x: number; y: number }[]
  >([]);
  const nextStoreSplashId = useRef(0);
  const addStoreSplash = useCallback(
    (key: string) => (event: ReactPointerEvent<HTMLButtonElement>) => {
      const rect = event.currentTarget.getBoundingClientRect();
      const id = nextStoreSplashId.current++;
      setStoreSplashes((prev) => [
        ...prev,
        { id, key, x: event.clientX - rect.left, y: event.clientY - rect.top },
      ]);
      // Matches sa-splash-ring's 520ms duration -- the DOM node's whole job
      // is done once that animation finishes, so it is removed rather than
      // left to accumulate.
      window.setTimeout(() => {
        setStoreSplashes((prev) => prev.filter((splash) => splash.id !== id));
      }, 520);
    },
    [],
  );
  const [showContracts, setShowContracts] = useState(false);
  const [showWorkshop, setShowWorkshop] = useState(false);
  /** The vat's own sheet, opened from inside the Workshop. */
  const [showVat, setShowVat] = useState(false);
  const [showGreenhouse, setShowGreenhouse] = useState(false);
  /** The player's house panel (./stackacres-house.tsx): the kitchen. */
  const [showHouse, setShowHouse] = useState(false);
  const [greenhouse, setGreenhouse] = useState<GreenhouseSite | null>(null);
  const [cropFieldsUnlocked, setCropFieldsUnlocked] = useState(false);
  /** Every choppable tree's current chop state -- see lib/stackacres/wood.ts.
   *  Empty until the first response lands, same "fresh player" posture
   *  every other server-derived list on this screen starts from. */
  const [woodNodes, setWoodNodes] = useState<WoodNodeSnapshot[]>([]);
  /** Every Stone boulder's current mine state -- see lib/stackacres/
   *  stone-nodes.ts. Same "fresh player" empty-until-first-response posture
   *  as `woodNodes` above. */
  const [stoneNodes, setStoneNodes] = useState<StoneNodeSnapshot[]>([]);
  /** The forage bushes' ready/respawn state, same "state lives in the
   *  snapshot, never in the component" posture as `woodNodes` above. */
  const [forageNodes, setForageNodes] = useState<ForageNodeSnapshot[]>([]);
  /** What is still standing on land being cleared, same posture again
   *  (lib/stackacres/land-clearing.ts). */
  const [landObstacles, setLandObstacles] = useState<LandObstacleSnapshot[]>([]);
  const [fences, setFences] = useState<FencePiece[]>([]);
  const [sprinklers, setSprinklers] = useState<Sprinkler[]>([]);
  const [paths, setPaths] = useState<PathPiece[]>([]);
  const pathAt = useMemo(() => new Set(paths.map((piece) => pathKey(piece.tx, piece.ty))), [paths]);
  /** Which kind the Sprinkler slot puts up. A second press on the slot changes it. */
  const [sprinklerKind, setSprinklerKind] = useState<SprinklerKind>("wooden");
  const sprinklerAt = useMemo(() => new Map(sprinklers.map((sprinkler) => [sprinklerKey(sprinkler.tx, sprinkler.ty), sprinkler])), [sprinklers]);
  /** The run of quick picks, for the floating x2, x3. Feel only. */
  const pickCombo = useRef<ComboState | null>(null);
  /** The wild acres owned. Server answers only: an acre is never guessed. */
  const [acres, setAcres] = useState<StackAcresAcresView>(() => acresView([]));
  const ownedAcres = useMemo(() => new Set(acres.owned), [acres]);
  const [guardDogs, setGuardDogs] = useState<GuardDog[]>([]);
  const [herdBook, setHerdBook] = useState<HerdBook | null>(null);
  const [ownsCat, setOwnsCat] = useState(false);
  const [madeGoals, setMadeGoals] = useState<ChapterGoal[]>([]);
  /** Which map squares hold a piece, for the belt's "is there a fence here". */
  const fencedSquares = useMemo(() => new Set(fences.map((piece) => fenceKey(piece.tx, piece.ty))), [fences]);
  /** Same sidecar for the Workshop and the vat: what the last processing
   *  call's answer said it did. `takeProcessingDelta` reads and clears it. */
  const lastProcessing = useRef<Pick<StackAcresResponse, "work" | "processed" | "sold" | "vatCollected"> | null>(null);
  const takeProcessingDelta = useCallback(() => {
    const delta = lastProcessing.current;
    lastProcessing.current = null;
    return delta;
  }, []);
  /** Standing earned to date. Its own state rather than a fifth field on
   *  `processing`: nothing plans against it, it is a number the town board
   *  displays, and adding it there would widen an object whose whole point is
   *  that its four parts move together. */
  const [influence, setInfluence] = useState(0);
  const [celebrate, setCelebrate] = useState<{ unitId: string; nonce: number } | null>(null);
  const [lastCollect, setLastCollect] = useState<{ text: string; nonce: number } | null>(null);
  useEffect(() => {
    if (!lastCollect) return;
    const timer = window.setTimeout(() => setLastCollect(null), 2100);
    return () => window.clearTimeout(timer);
  }, [lastCollect]);
  /** Ray's own line, when a care streak earns one of his three gifts
   *  (lib/stackacres/barn.ts CARE_GIFT_LADDER). A sentence rather than a
   *  number, so it gets its own quiet banner and a long enough beat to read
   *  it -- the 1.9s toast above is the wrong shape for a quotation. */
  const [rayLine, setRayLine] = useState<{ text: string; mood: RayMood; nonce: number } | null>(null);
  /** What townsfolk have said to the farmer lately, newest last, each up until `until`. */
  const [townTalk, setTownTalk] = useState<{ name: string; text: string; at: number; until: number }[]>([]);
  /** Someone the farmer has stopped, and what he can say to them. */
  const [townChoices, setTownChoices] = useState<TownTalkChoices | null>(null);
  // Gates a tap-to-play splash: nothing plays until the player has made a
  // real gesture, which also doubles as the autoplay-policy unlock every
  // browser requires before it will let audio start on its own.
  const [hasStarted, setHasStarted] = useState(false);
  useLandscapeLock(hasStarted);
  // Whether Ray's seed pouch has been claimed, from the server's first answer. A cached copy of the farm never
  // says, so an offline visit is never treated as a new farm.
  const [starterClaimed, setStarterClaimed] = useState<boolean | null>(null);
  /** This visit opened on a brand new farm. Stays true after the seed pouch is claimed. */
  const [newFarmVisit, setNewFarmVisit] = useState(false);
  /** The same answer, readable the moment the first load lands, before a render has caught up with it. */
  const starterClaimedRef = useRef<boolean | null>(null);
  /** The save picked on the title screen. Nothing is read from the server until there is one. */
  const slotRef = useRef<string | null>(null);
  // Each visit gets a fresh component. Even a queued retry keeps this visit's save.
  const farmFetch = useCallback(async (path: string, init: RequestInit = {}) => {
    const save = slotRef.current;
    if (!save) throw new Error("Choose a farm first.");
    const headers = new Headers(init.headers);
    headers.set("X-StackAcres-Save", save);
    const response = await fetch(path, { ...init, headers });
    // Deleted or replaced from another tab or device: nothing on this screen is real any more.
    if (response.status === 409) {
      const body = (await response.clone().json().catch(() => null)) as { reason?: string; error?: string } | null;
      // A late answer from a farm already left must not silence the next one.
      if (body?.reason === SAVE_GONE_REASON && mounted.current) {
        dropCachedStackAcresView(save);
        stopAmbience();
        stopStackAcresMusic();
        onBackToTitle(body.error);
      }
    }
    return response;
  }, [onBackToTitle]);
  /** The player's own profile for the title screen's settings. The farm's profile can name a save instead. */
  const [playerProfile, setPlayerProfile] = useState<PlayerProfile | null>(null);
  const actRef = useRef<((request: Action) => Promise<ContractActionResult>) | null>(null);
  const claimStarterSeeds = useCallback(async () => {
    const result = await actRef.current?.({ action: "claim-starter-seeds" });
    return result?.ok === true;
  }, []);
  const markStarterClaimed = useCallback(() => {
    starterClaimedRef.current = true;
    setStarterClaimed(true);
  }, []);
  const world = useRef<StackAcresWorldApi | null>(null);
  const currentSave = useCallback(() => slotRef.current, []);
  const firstDays = useStackAcresFirstDays({
    profileId: profile?.id ?? null,
    save: currentSave,
    starterClaimed,
    claimSeeds: claimStarterSeeds,
    onClaimed: markStarterClaimed,
    claimOff: FIRST_RUN_OFF && !firstRunAsked,
  });
  const [newSlot, setNewSlot] = useState(false);
  const [moviePending, setMoviePending] = useState(false);
  const willOpen = (newFarm: boolean) =>
    introOwed({ newFarm, replay: new URLSearchParams(window.location.search).get("intro") === "1", off: FIRST_RUN_OFF });

  // The farmer's look (the wardrobe, ./wardrobe-sheet.tsx): read once the farm starts. `chosen` false means this
  // player has never saved one, which offers "make your farmer" once, as the farm first comes up.
  const [wardrobe, setWardrobe] = useState<{ state: FarmerWardrobeState; owned: string[]; chosen: boolean; revision: number } | null>(null);
  // The revision a look save quotes back. A ref, so the save callback always reads the newest one.
  const wardrobeRevisionRef = useRef(1);
  const [wardrobeSettled, setWardrobeSettled] = useState(false);
  const [mirrorOpen, setMirrorOpen] = useState(false);
  useEffect(() => {
    if (!hasStarted) return;
    let live = true;
    void farmFetch("/api/stackacres/wardrobe", { cache: "no-store" })
      .then(async (response) => (response.ok ? response.json() : null))
      .then((data: { wardrobe: FarmerWardrobeState; owned: string[]; chosen: boolean; revision: number } | null) => {
        if (!live) return;
        if (data) {
          wardrobeRevisionRef.current = data.revision;
          setWardrobe({ state: data.wardrobe, owned: data.owned, chosen: data.chosen, revision: data.revision });
        }
        setWardrobeSettled(true);
      })
      .catch(() => {
        if (live) setWardrobeSettled(true);
      });
    return () => {
      live = false;
    };
  }, [farmFetch, hasStarted]);
  // Draw him in his look once the map is up. Today's farmer keeps the shipped sheet.
  const wornLook: FarmerLook | null = wardrobe?.state.look ?? null;
  // Which look is on which map, so buying a hat or saving an outfit (a new state object, the same look) leaves
  // his sprite alone.
  const drawnLook = useRef<string | null>(null);
  useEffect(() => {
    if (!worldReady || !wornLook) return;
    const want = `${worldEpoch}:${lookKey(wornLook)}`;
    if (drawnLook.current === want) return;
    if (sameLook(wornLook, WARDROBE_CATALOGUE.defaultLook)) {
      world.current?.setFarmerSheet(null);
      drawnLook.current = want;
      return;
    }
    let live = true;
    void bakeLookImage(wornLook)
      .then((image) => {
        if (!live) return;
        world.current?.setFarmerSheet(image);
        drawnLook.current = want;
      })
      .catch(() => {
        // A bake that fails leaves him as he was, never blank.
      });
    return () => {
      live = false;
    };
  }, [worldReady, wornLook, worldEpoch]);


  // The spotlight tour, same mechanism as the lobby and table halves
  // (lib/onboarding/use-onboarding-tour.ts): fires once per profile, server
  // side, across all three screens. Gated on the world actually being loaded
  // and Ray's hello either dismissed or never owed, so it never races either
  // splash for the player's attention.
  const [firstLookClosed, setFirstLookClosed] = useState(false);
  const step = openingStep({
    settled: hasStarted && loaded && wardrobeSettled,
    chosen: wardrobe?.chosen,
    newSlot,
    creatorClosed: firstLookClosed,
    requestCreator: hasStarted && new URLSearchParams(window.location.search).get("farmer") === "1",
    off: FIRST_RUN_OFF,
    moviePending,
  });
  const openingOn = moviePending;
  const farmFree = step === "farm" && !mirrorOpen;
  // `act`, which sees what the farm confirmed, is defined further down and reads this.
  const noteFirstDaysAction = useRef(firstDays.noteAction);
  useEffect(() => {
    noteFirstDaysAction.current = firstDays.noteAction;
  }, [firstDays.noteAction]);
  useOnboardingTour(profile, STACKACRES_TOUR_STEPS, farmFree);

  useStackAcresMusic(hasStarted && !openingOn, gameHourNow);
  useFarmPlaytime(hasStarted, farmFetch);

  /**
   * The ambient soundscape, started by the same gesture the music is.
   *
   * It cannot start any earlier: an AudioContext built before a user gesture
   * comes back suspended, and every cue scheduled against it would queue up
   * and then fire at once the moment it resumed. The tap-to-play splash is
   * that gesture -- it exists for the music for exactly this reason, and the
   * ambience rides on the same one rather than inventing a second prompt.
   * The splash's own Play handler builds the context inside its tap
   * (stackacres-play-screen.tsx); the start here is a no-op after that and a
   * real start only when the farm mounts some other way. Stopping is this
   * effect's job either way.
   */
  useEffect(() => {
    if (!hasStarted) return;
    startAmbience();
    return () => stopAmbience();
  }, [hasStarted]);

  // A farm making noise in a background tab is a battery bug, not atmosphere.
  // Suspends the whole graph rather than muting it, so the scheduler stops
  // doing work too.
  useEffect(() => {
    if (!hasStarted) return;
    const onVisible = () => setAmbienceAwake(!openingOn && document.visibilityState === "visible");
    onVisible();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [hasStarted, openingOn]);

  const { setImmersive, soundEnabled, toggleSound: toggleAppSound } = useAppShell();
  useEffect(() => {
    setImmersive(hasStarted);
  }, [hasStarted, setImmersive]);

  /**
   * The farm's action sounds follow the APP-wide mute, not the farm's own
   * background-sound toggle. Two different promises: the HUD speaker means
   * "stop the noise this place makes", the app mute means "stop telling me my
   * taps landed", and silencing button feedback because someone wanted the
   * birds off would be the wrong reading of either.
   */
  useEffect(() => {
    setFarmSfxMuted(!soundEnabled);
  }, [soundEnabled]);

  // Landscape-only, same posture and same hook as the poker table (see
  // poker-table.tsx) rather than a second orientation check invented here.
  const landscape = useLandscape();
  // A short landscape phone collapses the signpost rail into the compass
  // quick-nav (stackacres-destinations.tsx) and hands the map the screen it
  // used to cover (`viewExpansion`). Also doubles as the HUD's own overflow
  // trigger below -- see that comment for why a width breakpoint doesn't
  // work here.
  const compactNav = useTightLandscape();
  /**
   * No `useArcadeSound` here any more.
   *
   * It was called with `gameSounds: true`, which eagerly fetches the POKER
   * table's cue set (deal, chips, win) -- around 450KB -- on a route that
   * never plays any of them. It was there because two actions used to answer
   * with `play("ui")`. Nothing on this screen answers with a chrome cue any
   * more: every press here is either an action on the farm (its own voice in
   * lib/audio/stackacres-sfx.ts) or a panel moving (`panelSound`), so there
   * is no `tapSound` left to import. The app-wide mute is applied by the
   * shell, which is always mounted, so nothing is left for the hook to do.
   */
  const mounted = useRef(true);
  /**
   * The district the camera was last SENT to, which is not the same as the
   * one it is currently over: the map is unbounded and the player can pan
   * anywhere, so tracking the camera's true position would have this
   * flickering as they crossed the woods. It marks where they chose to go,
   * and it is also the sidebar's whole selection state now -- there is no
   * second "which plot is selected" any more.
   */
  const [place, setPlace] = useState<ZoneId>("farmstead");
  /**
   * Where the finger that started the request in flight landed, so the reward
   * floats out of the thing that was tapped rather than out of the middle of
   * the screen. A ref, not state: nothing renders from it, and it must not be
   * a frame behind the response that reads it.
   */
  const tapAnchor = useRef<TapPoint | null>(null);
  /** The player's "Use radish bait" toggle. Only offered while they hold a
   *  Radish, and only sent as bait while they still do. */
  const [useBait, setUseBait] = useState(false);
  const baitOnHook = useRef(false);

  /** The fish `catch-fish` just landed, kept until the gauge is off the
   *  screen and the map can show it jumping out (see `onWorldFishHooked`). */
  const landedFish = useRef<FishSpecies | null>(null);
  /**
   * Critical Harvest Cascade: what each SOLO collect's response said, keyed
   * by the crop it picked, for `triggerCascade` to read once `act`'s own
   * promise has resolved.
   *
   * A ref, not a return value threaded through `act`: `act`'s declared return
   * type is `ContractActionResult`, owned by TownContractsModal.tsx and about
   * contract settlement, not harvests -- widening it to carry this feature's
   * own payload would be a layering violation for every other caller that
   * already ignores what `act` returns. Keyed by crop because two solo
   * harvests can be in the air at once, and one answer must never be read as
   * the other's. Set only for a one-unit sweep (a tap, never the Harvest-All
   * button) and taken exactly once by `triggerCascade`.
   */
  const lastHarvests = useRef(new Map<string, { crit: boolean; units: StackAcresUnitSnapshot[] }>());
  /**
   * The idempotency key for each action whose fate this browser does not know.
   *
   * Keyed by what the player asked for (`collect:<unitId>`, `stock:hen`), and
   * held ONLY while an attempt at it ended without an answer -- a dropped
   * connection, a request that never came back. That is the one case where
   * pressing again is a retry rather than a second request, and reusing the
   * key is what stops the retry buying a second animal when the first one
   * actually landed.
   *
   * Cleared the moment the server answers at all, success or refusal, because
   * from then on the player pressing again means it: two taps on Seed really
   * are two Sprout Rows, and a key held across them would silently swallow
   * the second.
   */
  const pendingKeys = useRef(new Map<string, string>());
  /**
   * Intents with a request already out for them.
   *
   * The one place every entry point funnels through, so a duplicate press is
   * dropped whether it came from the map, the sidebar or the seed menu -- all
   * three used to lean on the `busy` STATE, which only turns true a render
   * after the request starts and so lets two presses in the same frame both
   * through. Per intent rather than global: two presses at the same hen are
   * one intent pressed twice, feeding one hen and collecting another are not.
   */
  const inFlight = useRef(new Set<string>());
  /** Every action not yet answered, the queued ones too: what a sleep waits for (`onSleep`). */
  const unanswered = useRef(new Set<Promise<ContractActionResult>>());
  const uncertainActions = useRef(new Map<string, { body: Action; key: string }>());
  const flushSowRef = useRef<() => void>(() => undefined);
  const transitionInProgress = useRef(false);
  const drainInProgress = useRef<Promise<boolean> | null>(null);
  const [savingFarm, setSavingFarm] = useState(false);

  /**
   * Add / remove one intent from both the ref (synchronous, what the
   * duplicate guard reads) and the render mirror (what a button reads).
   * Called from `act` and from `send`.
   */
  const markInFlight = useCallback((intent: string) => {
    inFlight.current.add(intent);
    setPendingIntents((prev) => {
      if (prev.has(intent)) return prev;
      const next = new Set(prev);
      next.add(intent);
      return next;
    });
  }, []);
  const clearInFlight = useCallback((intent: string) => {
    inFlight.current.delete(intent);
    setPendingIntents((prev) => {
      if (!prev.has(intent)) return prev;
      const next = new Set(prev);
      next.delete(intent);
      return next;
    });
  }, []);
  /**
   * One tile's outstanding `place-soil-tile` request, keyed by `tx,ty`.
   *
   * `onRadialSeed` awaits this before naming the same tile in a `stock`
   * request -- a fast till-then-plant on one bed used to fire both at once,
   * and when the plant's read of the soil table landed before the till's
   * insert did, the server could not find the bed it was told to plant in.
   * It never refuses over that (a stale tap falls through to the lowest
   * free slot, deliberately -- see `assignSoilSlot`'s own header), so the
   * crop grew on a different or absent bed while the till's own, slower
   * response then overwrote the screen with the truth: the tapped tile's
   * bed with nothing planted on it, and an orphaned crop with nowhere
   * pinned. Waiting here makes the plant request always see the till's
   * outcome, win or lose, before it asks.
   */
  const pendingSoilPlacements = useRef(new Map<string, Promise<ContractActionResult>>());
  /** The last swing queued at each tree, boulder or obstacle (lib/stackacres/swing-queue.ts): settles once its answer is in. */
  const swingTails = useRef(new Map<string, Promise<void>>());
  /** Numbers each queued swing, so swings at one target never share an in-flight mark or a retry key. */
  const swingSeq = useRef(0);
  /**
   * Every unit-creating request still in the air (`stock`, `buy-stock`).
   *
   * While one is out, the crop or animal it made is on screen under an id
   * this browser invented (`sa-optimistic-N`), and a finger is perfectly
   * capable of watering that sprout before the response naming its real row
   * has landed. Sent as-is, that id reached Postgres as a uuid and came back
   * as "invalid input syntax for type uuid", which the player saw as "Could
   * not load that unit" on a crop standing right in front of them.
   * `settleProvisionalTargets` below waits these out and re-points the
   * action at the row the server actually made.
   */
  const pendingUnitCreates = useRef(new Set<Promise<unknown>>());
  /**
   * What every guess still in the air is holding: one crop, one bed, one
   * seed count, the can. An answer paints everything except these, so an
   * answer read before a sibling's write never takes that sibling's guess
   * off the screen. See lib/stackacres/pending-guesses.ts.
   */
  const heldGuesses = useRef(new GuessClaims());
  /**
   * The farm as the last accepted answer had it. A guess that lets go puts
   * what it held back to this, which is right whether its own answer landed,
   * was refused, or lost the race to a newer one.
   */
  const confirmedFarm = useRef<Partial<FarmFields>>({});
  useEffect(() => () => { mounted.current = false; }, []);

  /**
   * The purse every price on this screen is read against. One currency now, so
   * this is simply the player's Gold -- the same balance the poker tables and
   * the Collection spend.
   *
   * An admin account with unlimited Gold can afford anything: the server is
   * the authority on the spend either way, and a button greyed out against a
   * balance that is not real would be a lie.
   */
  const gold = profile?.unlimitedGold
    ? Number.MAX_SAFE_INTEGER
    : (profile?.goldBalance ?? 0);

  /** Whether a given action is mid-flight -- what a button greys itself out
   *  on now, in place of the old screen-wide `busy`. */
  const isPending = useCallback(
    (intent: string) => pendingIntents.has(intent),
    [pendingIntents],
  );
  /** Whether any in-flight intent is `prefix` or `prefix:...` -- for a modal
   *  or menu that fires a family of intents (every gift to one NPC, say)
   *  and greys the whole surface while one is settling, while the rest of
   *  the screen stays live. */
  const pendingByPrefix = useCallback(
    (prefix: string) => {
      for (const intent of pendingIntents) {
        if (intent === prefix || intent.startsWith(`${prefix}:`)) return true;
      }
      return false;
    },
    [pendingIntents],
  );
  /**
   * The unit list as of right now, for `act` to read when a response lands.
   *
   * A ref rather than a dependency: `act` is depended on by every handler on
   * the page, so putting `units` in its dependency array would rebuild all of
   * them on every clock tick of every growing unit. The one thing `act` needs
   * from the list is which stock a collected unit was, and that unit is
   * usually DELETED by the time the response arrives (a clean collect removes
   * the row), so the response itself cannot answer it.
   */
  const unitsRef = useRef(units);
  useEffect(() => {
    unitsRef.current = units;
  }, [units]);

  /**
   * The unit list off the last unit-creating response to land, which is what
   * a provisional id has to be matched against. Deliberately not `unitsRef`:
   * that one is synced by an effect, so it still holds the pre-response list
   * for as long as it takes React to commit the setState the response just
   * made, and the wait below finishes well inside that window.
   */
  const unitsFromLastCreate = useRef<StackAcresUnitSnapshot[] | null>(null);

  /**
   * `body` with any provisional unit id replaced by the real one, or null
   * when a target this browser only guessed at cannot be matched to a row
   * the server made.
   *
   * The optimistic units themselves are gone by the time the create lands
   * (the response replaces the whole list), so what they were has to be read
   * off BEFORE the wait and matched afterwards: same stock kind, and the same
   * bed where the guess named one. A livestock pen, which stands on no bed,
   * matches on kind alone -- and only ever against units that were not
   * already on the farm before the wait started. A create that was refused
   * leaves nothing to match and the tap is refused with it, which is right:
   * the crop it was aimed at never existed.
   */
  const settleProvisionalTargets = useCallback(async (body: Action): Promise<Action | null> => {
    const provisional = unitIdsIn(body).filter(isOptimisticUnitId);
    if (provisional.length === 0) return body;
    const guesses = new Map(
      provisional.map((id) => [id, unitsRef.current.find((unit) => unit.id === id)] as const),
    );
    const knownBefore = new Set(
      unitsRef.current.filter((unit) => !isOptimisticUnitId(unit.id)).map((unit) => unit.id),
    );
    for (let pass = 0; pass < PROVISIONAL_WAIT_PASSES && pendingUnitCreates.current.size > 0; pass += 1) {
      await Promise.allSettled([...pendingUnitCreates.current]);
    }
    if (!mounted.current) return null;
    const landed = unitsFromLastCreate.current;
    if (!landed) return null;
    const arrived = landed.filter((unit) => !knownBefore.has(unit.id));
    const claimed = new Set<string>();
    const real = new Map<string, string>();
    for (const [id, guess] of guesses) {
      if (!guess) continue;
      const onSameBed =
        guess.soilSlot === null
          ? undefined
          : arrived.find(
              (unit) =>
                !claimed.has(unit.id) && unit.stock === guess.stock && unit.soilSlot === guess.soilSlot,
            );
      const match =
        onSameBed ?? arrived.find((unit) => !claimed.has(unit.id) && unit.stock === guess.stock);
      if (!match) continue;
      claimed.add(match.id);
      real.set(id, match.id);
    }
    return withResolvedUnitIds(body, (id) => (isOptimisticUnitId(id) ? real.get(id) ?? null : id));
  }, []);

  /**
   * How fresh the farm on screen is right now, per each response's own
   * `revision` (lib/server/stackacres-revision-store.ts). Two actions can be
   * in flight at once (water a crop, feed a hen), and their full-farm
   * responses can land in an order that does not match which one actually
   * finished last -- without this, whichever response arrived most recently
   * won, so a slower response for an action that finished FIRST could
   * overwrite a faster response for one that finished SECOND, flashing the
   * farm back to the older state until the truly latest response caught up
   * a moment later. `acceptRevision` is what every place that applies a
   * server snapshot calls first: a response with no revision at all predates
   * this guard and is trusted unconditionally, same as before it existed.
   */
  const revisionRef = useRef(-1);
  const acceptRevision = useCallback((revision: number | undefined): boolean => {
    if (revision === undefined) return true;
    if (revision <= revisionRef.current) return false;
    revisionRef.current = revision;
    return true;
  }, []);
  /**
   * The held equipment rung, read the same way `unitsRef` is and for the same
   * reason: `act` needs it to name the multiple a crit just paid ("CRIT! x2"),
   * and it is the only plain VALUE that callback wants. Held in a ref rather
   * than added to its dependency list so buying an upgrade does not give the
   * dispatch a new identity -- every other entry in that list is a stable
   * callback, and this is the file's own convention for a value `act` reads
   * without depending on.
   */
  const toolTierRef = useRef(toolTier);
  useEffect(() => {
    toolTierRef.current = toolTier;
  }, [toolTier]);

  /**
   * Lays `fields` over what is on screen, one setter per field, each through
   * `layFarmField` (see its header for the two modes). Every write to the part
   * of the farm a guess can touch goes through here: an answer, a guess, and a
   * guess letting go.
   */
  const layFarm = useCallback((fields: Partial<FarmFields>, mode: LayMode) => {
    const lay = <F extends GuessField>(field: F, set: Dispatch<SetStateAction<FarmFields[F]>>) => {
      const next = fields[field];
      if (next === undefined) return;
      set((prev) => layFarmField(field, prev, next as FarmFields[F], mode));
    };
    lay("units", setUnits);
    lay("profile", setProfile);
    lay("feed", setFeed);
    lay("water", setWater);
    lay("energy", setEnergy);
    lay("capacity", setCapacity);
    lay("seedStock", setSeedStock);
    lay("sectors", setSectors);
    lay("upkeep", setUpkeep);
    lay("tool", setToolTier);
    lay("cutters", setCutters);
    lay("influence", setInfluence);
    lay("greenhouse", setGreenhouse);
    lay("cropFieldsUnlocked", setCropFieldsUnlocked);
    lay("soilTiles", setSoilTiles);
    lay("forageNodes", setForageNodes);
    lay("landObstacles", setLandObstacles);
    lay("woodNodes", setWoodNodes);
    lay("stoneNodes", setStoneNodes);
    lay("fences", setFences);
    lay("sprinklers", setSprinklers);
    lay("paths", setPaths);
    lay("guardDogs", setGuardDogs);
    lay("ownsCat", setOwnsCat);
    lay("made", setMadeGoals);
    lay("secrets", setSecrets);
    lay("secretDonations", setSecretDonations);
    // Four fields in one atom.
    const { contract, inventory, machines, wheatPlots } = fields;
    if (contract !== undefined || inventory || machines || wheatPlots) {
      setProcessing((prev) => {
        const next: FarmProcessing = {
          contract: contract === undefined ? prev.contract : layFarmField("contract", prev.contract, contract, mode),
          inventory: inventory ? layFarmField("inventory", prev.inventory, inventory, mode) : prev.inventory,
          machines: machines ? layFarmField("machines", prev.machines, machines, mode) : prev.machines,
          wheatPlots: wheatPlots ? layFarmField("wheatPlots", prev.wheatPlots, wheatPlots, mode) : prev.wheatPlots,
        };
        const same =
          next.contract === prev.contract &&
          next.inventory === prev.inventory &&
          next.machines === prev.machines &&
          next.wheatPlots === prev.wheatPlots;
        return same ? prev : next;
      });
    }
  }, []);

  /** A guess letting go: whatever it held that nobody else still holds goes
   *  back to the last accepted answer. */
  const settleGuess = useCallback(
    (keys: Iterable<ClaimKey>) => {
      const freed = heldGuesses.current.release(keys);
      if (freed.size > 0) layFarm(confirmedFarm.current, { base: "prev", keys: freed });
    },
    [layFarm],
  );

  /**
   * Paints a server answer. `own` is what the answering action's own guess
   * holds, which this answer is the truth for; anything held by a guess
   * still in the air keeps that guess.
   */
  const applyResponse = useCallback((data: Partial<StackAcresResponse>, own: ReadonlySet<ClaimKey> = NO_CLAIMS) => {
    // A response that lost the race to a fresher one already on screen is
    // dropped whole rather than merged field by field -- every field here
    // comes off the SAME snapshot read, so a "fresher" `units` next to a
    // stale `profile` from the same response is not a state this farm was
    // ever actually in.
    if (!acceptRevision(data.revision)) return false;
    const fields = farmFieldsOf(data);
    confirmedFarm.current = { ...confirmedFarm.current, ...fields };
    layFarm(fields, { base: "next", keys: heldGuesses.current.heldBesides(own) });
    if (data.clock) {
      const { offsetMs, serverNowMs, fresh } = data.clock;
      // Keep a sleep's own guess over a response read before it landed.
      const stale = sleepingFrom.current !== null && offsetMs === sleepingFrom.current;
      // A fresh farm reads the morning it is about to be given, so the sky and the day are already right.
      const held = stale ? clockRef.current.offsetMs : fresh ? offsetAfterSleep(serverNowMs, offsetMs) : offsetMs;
      clockRef.current = { offsetMs: held, skewMs: serverNowMs - Date.now(), fresh: fresh === true };
      setClockFresh(fresh === true);
      if (data.rainyDays) weatherDay.current = growDayAt(serverNowMs, held);
      syncClock();
    }
    if (data.herd !== undefined) setHerdBook(data.herd);
    if (data.axe) setAxe(data.axe);
    if (data.friendship) setFriendship(data.friendship);
    if (data.empire) setEmpire(data.empire);
    if (data.acres) setAcres(data.acres);
    if (data.equipment) setEquipment(data.equipment);
    if (data.hand !== undefined) setHand(data.hand);
    if (data.hunt) setHunt(data.hunt);
    if (data.skills) {
      const held = data.skills;
      const merged = skillXpSeen.current ? mergeSkillXp(skillXpSeen.current, held) : held;
      skillXpSeen.current = merged;
      setSkills(merged);
    }
    if (data.grocery !== undefined) setGrocery(data.grocery);
    if (data.lounge) setLounge(data.lounge);
    if (data.restaurant) setRestaurantView(data.restaurant);
    if (data.bakery) setBakeryView(data.bakery);
    if (data.rentDueMs !== undefined) setRentDueMs(data.rentDueMs);
    if (data.cityHomes) setCityHomes(data.cityHomes);
    const nextRevival = data.revival;
    if (nextRevival) {
      setRevival((now) => (INSTITUTION_IDS.every((id) => now[id] === nextRevival[id]) ? now : nextRevival));
    }
    const nextCommunity = data.community;
    if (nextCommunity) {
      setCommunity((now) => (now.shelter === nextCommunity.shelter && now.grocery === nextCommunity.grocery ? now : nextCommunity));
    }
    const nextRainyDays = data.rainyDays;
    if (Array.isArray(nextRainyDays)) setRainyDays((days) => (days.join(",") === nextRainyDays.join(",") ? days : nextRainyDays));
    // Trees and boulders go through `layFarm` with the rest of what a guess
    // can hold, so a swing still in the air keeps its health on screen.
    // `!== undefined` rather than a truthiness check: null is the real
    // "no vat placed" answer.
    if (data.vat !== undefined) setVat(data.vat);
    if (data.cellar !== undefined) setCellar(data.cellar);
    if (data.work || data.processed || data.sold || data.vatCollected) {
      lastProcessing.current = {
        work: data.work,
        processed: data.processed,
        sold: data.sold,
        vatCollected: data.vatCollected,
      };
    }
    if (data.story) setStoryView(data.story);
    if (data.farmBoard) setFarmBoard(data.farmBoard);
    if (data.supplyBus !== undefined) setSupplyBus(data.supplyBus);
    return true;
  }, [acceptRevision, layFarm, syncClock]);

  // A new farm's first morning starts once the intro and the farmer creator are out of the way.
  useEffect(() => {
    if (!farmFree || !clockFresh) return;
    let asking = false;
    const begin = async () => {
      if (asking) return;
      asking = true;
      const begun = await farmFetch("/api/stackacres/actions", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "begin-day" }),
      })
        .then((answer) => (answer.ok ? (answer.json() as Promise<Partial<StackAcresResponse>>) : null))
        .catch(() => null);
      asking = false;
      if (begun && mounted.current) applyResponse(begun);
    };
    void begin();
    const retry = window.setInterval(() => void begin(), 5000);
    return () => window.clearInterval(retry);
  }, [farmFree, clockFresh, farmFetch, applyResponse]);

  /**
   * Everything an optimistic prediction reads, gathered off live state. A
   * plain object rebuilt on demand rather than a memo -- it is only ever
   * read once, synchronously, inside `act` before a fetch.
   */
  const buildPredictContext = useCallback(
    (): FarmPredictContext => ({
      profile,
      goldBalance: profile?.goldBalance ?? 0,
      unlimitedGold: profile?.unlimitedGold ?? false,
      units,
      feed,
      water,
      waterCapacity: canCapacity,
      energy,
      capacity,
      seedStock,
      toolTier,
      axe,
      cutters,
      sectors,
      upkeep,
      influence,
      contract: processing.contract,
      secrets,
      secretDonations,
      greenhouse,
      built,
      cropFieldsUnlocked,
      // This profile's placed soil.
      soilTiles,
      // The bushes, so a pick can turn the bush picked-over without waiting on
      // the round trip.
      forageNodes,
      // What is still standing on land being cleared, so a swing counts down
      // under the finger.
      landObstacles,
      woodNodes,
      stoneNodes,
      fences,
      ownedAcres: acres.owned,
      inventory: processing.inventory,
      wheatPlots: processing.wheatPlots,
      machines: processing.machines,
      nowMs: Date.now(),
      skills,
      day: growDayNow(),
    }),
    [
      skills,
      growDayNow,
      profile,
      units,
      feed,
      water,
      canCapacity,
      energy,
      capacity,
      seedStock,
      forageNodes,
      landObstacles,
      woodNodes,
      stoneNodes,
      fences,
      acres,
      toolTier,
      axe,
      cutters,
      sectors,
      upkeep,
      influence,
      processing,
      secrets,
      secretDonations,
      greenhouse,
      built,
      cropFieldsUnlocked,
      soilTiles,
    ],
  );

  // Safe with taps in the air: an answer never paints over what a guess still
  // holds (see heldGuesses), so there is nothing to hold a refresh off for.
  const refresh = useCallback(async () => {
    // Before a save is picked there is no farm to read: the title screen is up.
    const slot = slotRef.current;
    if (slot === null) return;
    let ok = false;
    try {
      const response = await farmFetch("/api/stackacres", { cache: "no-store" });
      if (response.status === 429) return;
      // The pass was rotated or expired under us. Reload so the server
      // component answers with the gate rather than leaving a farm on screen
      // whose every button will now fail.
      if (response.status === 401) {
        window.location.reload();
        return;
      }
      // A captive portal, proxy or briefly unhealthy app server can answer
      // with a valid HTTP error instead of making fetch throw. Treat a 5xx
      // read exactly like a dropped read on the first load: the cached farm
      // is safe to inspect, while actions remain blocked until a real server
      // snapshot arrives. Do not do this for 4xx responses; those can mean
      // the session or account is no longer valid and must not reveal an old
      // farm from this browser.
      if (response.status >= 500) {
        const cached = !hasLoadedOnce.current ? readCachedStackAcresView(slot) : null;
        if (cached && mounted.current) {
          applyResponse(cached);
          setOffline(true);
          hasLoadedOnce.current = true;
          setLoadFailed(false);
          setLoaded(true);
          ok = true;
        }
        return;
      }
      if (!response.ok) return;
      const data = (await response.json()) as Partial<StackAcresResponse>;
      if (!mounted.current) return;
      if (response.ok) {
        if (applyResponse(data)) cacheStackAcresView(data, slot);
        const seen = data.openingSeen;
        if (typeof seen === "boolean") {
          if (starterClaimedRef.current === null && !seen) setNewFarmVisit(true);
          starterClaimedRef.current ??= seen;
          setStarterClaimed((prev) => prev ?? seen);
        }
        setOffline(false);
        ok = true;
      }
    } catch {
      const cached = !hasLoadedOnce.current ? readCachedStackAcresView(slot) : null;
      if (cached && mounted.current) {
        applyResponse(cached);
        setOffline(true);
        hasLoadedOnce.current = true;
        setLoadFailed(false);
        setLoaded(true);
        ok = true;
      }
      // A dropped read after the farm is up leaves the last known farm in place.
    } finally {
      if (mounted.current) {
        if (ok) {
          hasLoadedOnce.current = true;
          setLoadFailed(false);
          setLoaded(true);
        } else if (!hasLoadedOnce.current) {
          // Nothing has ever come back, so there is no farm to leave as it was.
          setLoadFailed(true);
        }
      }
    }
  }, [applyResponse, farmFetch]);

  const retryLoad = useCallback(() => {
    setLoadFailed(false);
    void refresh();
  }, [refresh]);

  // The first read waits for the title screen: the save picked there is the farm
  // that is read, so a farm from another save is never on screen, not even for
  // a moment. It is awaited there, so the farm is ready as the title fades.
  const loadSave = useCallback(
    async (slot: string) => {
      slotRef.current = slot;
      await refresh();
    },
    [refresh],
  );

  // The title screen's settings edit the player, so they get the player's own
  // profile rather than waiting on a save.
  useEffect(() => {
    let live = true;
    void fetch("/api/profile", { cache: "no-store" })
      .then((response) => (response.ok ? (response.json() as Promise<{ profile?: PlayerProfile | null }>) : null))
      .then((data) => {
        if (live && data?.profile) setPlayerProfile(data.profile);
      })
      .catch(() => {
        // The settings row stays disabled; nothing else needs it.
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const onOffline = () => setOffline(true);
    const onOnline = () => {
      setOffline(false);
      void refresh();
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [refresh]);

  // Tab-return is the one moment the server may know something this client
  // does not (another device stocked, a pen the phone slept through).
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  // The server says when this farm moved (lib/stackacres/farm-channel.ts): another device, a hired hand,
  // a timer. A signal only counts if it is ahead of the revision this screen already holds. This tab's own
  // actions signal too, so the fetch waits a beat and re-checks; by then the action's own answer has
  // usually moved the revision forward and nothing is fetched.
  const farmProfileId = profile?.id ?? null;
  useEffect(() => {
    const supabase = browserSupabase();
    if (!supabase || !farmProfileId || !hasStarted) return;
    let disposed = false;
    let dropped = false;
    let timer: number | null = null;
    const channel: RealtimeChannel = supabase
      .channel(farmChannelName(farmProfileId))
      .on("broadcast", { event: FARM_CHANGED }, (message) => {
        const event = parseFarmChanged(message.payload);
        if (!event || !farmSignalIsAhead(event, revisionRef.current)) return;
        if (timer !== null) window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          timer = null;
          if (!disposed && farmSignalIsAhead(event, revisionRef.current)) void refresh();
        }, 500);
      })
      .subscribe((status) => {
        if (disposed) return;
        if (status === "SUBSCRIBED") {
          // Back after a drop: signals sent while it was down are lost, so read the farm again.
          if (dropped) void refresh();
          dropped = false;
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          dropped = true;
        }
      });
    return () => {
      disposed = true;
      if (timer !== null) window.clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [farmProfileId, hasStarted, refresh]);

  const liveUnits = useMemo(
    () => withLocalClock(units, nowMs, growDay),
    [units, nowMs, growDay],
  );

  /** The barn as the HUD pill and the panel both read it. One derivation,
   *  so the badge count and the list can never disagree. */
  const barnToday = useMemo(() => stackacresExchangeDay(new Date(nowMs)), [nowMs]);
  const barnCards = useMemo(
    () => barnCardsFor(liveUnits, new Date(nowMs), barnToday),
    [liveUnits, nowMs, barnToday],
  );
  const barnWaiting = barnCards.filter((card) => card.canTend || card.status === "hungry").length;
  const hasBarn = processing.machines.some((machine) => machine.kind === "barn");

  /** Kept as its own name -- readers below (`radialSoilTile`, the scene push)
   *  don't need to change -- even though there is no longer a starter grant
   *  to merge in. USED TO be `[...starterSoilTiles(CROP_FIELD_BEDS),
   *  ...soilTiles]`; a farm's placed soil is now simply `soilTiles` itself. */
  const mergedSoilTiles = soilTiles;

  const soilMapForTiles = useMemo(() => createSoilMap(mergedSoilTiles), [mergedSoilTiles]);

  const anyWorking = units.some(
    (unit) =>
      unit.state === "working" ||
      unit.state === "hungry" ||
      unit.state === "dry" ||
      unit.state === "ready",
  ) ||
    energy.level < ENERGY_REGEN_CAP || // energy is still refilling
    (cellar !== null && cellar.status !== "empty") || // jars aging in the cellar
    processing.machines.some((machine) => machine.standingRecipe !== null); // the Farm Kitchen banking
  useEffect(() => {
    if (!anyWorking) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [anyWorking]);

  // The bed actually standing at the tap, if any -- the one thing that
  // decides both what the ring/strip offers (a crop needs an empty bed to
  // land on; bare ground only ever offers to till one) and, via
  // `onRadialSeed`, which tile a planting names. Null on bare ground, same
  // as it is outside the Crop Fields entirely.
  /**
   * The travelers' story controller, reached from inside `act` before the
   * hook that owns it exists -- `useStackAcresStory`'s own `submit` prop is
   * a function that calls `act`, and `act`'s own body calls the
   * controller's `noteEvent`, so one of the two has to go through a ref
   * rather than a closure. Kept current by a plain assignment right after
   * the hook call below (no effect needed: this only ever matters inside a
   * later event handler, never during the render that sets it).
   */
  const storyRef = useRef<StackAcresStoryController | null>(null);

  /**
   * Answers what became of one action, for the callers that have to undo
   * something of their own when it did not land -- today that is the town
   * board, whose optimistic debit has to go back on the shelf on any refusal
   * (see TownContractsModal's `handleSettleContract`).
   *
   * Every existing caller ignores it and is unaffected: they call `void
   * act(...)` and let the response repaint the farm, which is still the only
   * thing that makes a change real here.
   */
  const performAction = useCallback(
    async (requested: Action, options?: { after?: Promise<unknown>; replayKey?: string }): Promise<ContractActionResult> => {
      if (offline || (typeof navigator !== "undefined" && !navigator.onLine)) {
        const message = "You are offline. Reconnect to save farm actions.";
        if (mounted.current) setError(message);
        return { ok: false, message };
      }
      // Everything the press changes on screen happens before the first await
      // below. Two things can hold the REQUEST back: a crop tapped the instant
      // it was sown still has an id this browser made up, so the request waits
      // for the sowing to name the real row (`settleProvisionalTargets`), and a
      // seed dropped on a bed hoed a moment ago waits for that bed to exist
      // (`options.after`). Neither is a reason for the crop to wait, so the
      // guess is painted now and only the request is held.
      const provisional = unitIdsIn(requested).some(isOptimisticUnitId);
      // Swings at one tree, boulder or obstacle queue rather than drop: each
      // one counts on screen now and is sent once the swing before it has
      // answered (lib/stackacres/swing-queue.ts).
      const swingTarget = queuedSwingTarget(requested);
      const swingAhead = swingTarget ? swingTails.current.get(swingTarget) : undefined;
      const waits = provisional || options?.after !== undefined || swingAhead !== undefined;
      // Any other second press at something already being asked about is a
      // duplicate, not a second request. Dropped here rather than sent and
      // deduplicated server-side: the cheapest duplicate is the one that never leaves.
      const pressIntent = swingTarget ? queuedSwingIntent(swingTarget, ++swingSeq.current) : intentOf(requested);
      if (inFlight.current.has(pressIntent)) {
        return { ok: false, message: "That is already on its way." };
      }
      setError(null);
      // Assume the server says yes. `predictStackAcresAction` returns the
      // patch a success would produce (or null when the outcome is a dice
      // roll we won't fake). It paints only what it changed, and holds that
      // until this action lets go in `finally`, so no other answer can paint
      // over it meanwhile (see heldGuesses). Letting go also undoes it when
      // the server said no or never answered.
      const guessedFrom = buildPredictContext();
      const patch = predictStackAcresAction(requested, guessedFrom);
      const optimisticApplied = patch !== null;
      // A swing queued behind another that has nothing left to hit (the guess
      // says the tree is already down) is not sent: the server would only
      // answer it with a no-op.
      if (swingAhead && !patch) {
        tapAnchor.current = null;
        return { ok: false, message: "There is nothing left to swing at." };
      }
      markInFlight(pressIntent);
      const swingGate = swingTarget ? settleable() : null;
      if (swingTarget && swingGate) swingTails.current.set(swingTarget, swingGate.promise);
      // A swing at a tree or boulder shows what it pays and the health left
      // right now, off the same guess, like a swing at land being cleared below.
      if (patch && (requested.action === "chop-tree" || requested.action === "mine-stone")) {
        const tree = requested.action === "chop-tree";
        const swing = tree ? predictedTreeSwing(requested.nodeId, guessedFrom) : predictedStoneSwing(requested.nodeId, guessedFrom);
        if (swing) {
          if (tapAnchor.current) world.current?.floatAt(tapAnchor.current, swingFloatText(swing), "gain");
          world.current?.swingHit(tree ? `tree:${requested.nodeId}` : requested.nodeId, swing.left, swing.total, swing.item);
        }
      }
      // A swing at land being cleared floats what it pays and how many swings are left right now, off the same guess,
      // instead of after the server's answer.
      const landSwing = patch ? predictLandSwing(requested, guessedFrom) : null;
      if (landSwing && requested.action === "work-land" && landSwing.item) {
        const item = landSwing.item === "stone" ? "stone" : "wood";
        if (tapAnchor.current && landSwing.quantity > 0) {
          const left = landSwing.cleared ? "Down!" : `${landSwing.swingsLeft} ${landSwing.swingsLeft === 1 ? "swing" : "swings"} left`;
          world.current?.floatAt(tapAnchor.current, `+${landSwing.quantity} ${item === "stone" ? "Stone" : "Wood"} · ${left}`, "gain");
        }
        world.current?.swingHit(`land:${requested.obstacleId}`, landSwing.left, landSwing.total, item);
      }
      const guessed = patch ? guessClaims(guessedFrom, patch) : [];
      // A made-up crop is already held by its own sowing until that lands, so
      // a guess on one does not hold it too; it is carried onto the real row
      // further down. Holding it here would leave the made-up crop standing
      // beside the real one once the sowing answered.
      const ownClaims = new Set(
        createsStackAcresUnit(requested) ? guessed : guessed.filter((key) => !isClaimOnUnit(key, isOptimisticUnitId)),
      );
      heldGuesses.current.claim(ownClaims);
      if (patch) layFarm(patch, { base: "prev", keys: new Set(guessed) });
      // Every shop purchase without its own call-site toast gets one here --
      // see `purchaseCueText`'s own header for why this is the one place to
      // do it and which actions it deliberately skips.
      const purchaseCue = purchaseCueText(requested);
      if (purchaseCue) setLastCollect({ text: purchaseCue, nonce: Date.now() });
      // A create has to be waitable: a tap on the crop it is making needs to
      // know when its real id exists. Registered as the crop appears, not when
      // the request leaves, so a seed still waiting on its bed can already be
      // watered, and settled in `finally`, whatever the outcome.
      const createGate = createsStackAcresUnit(requested) ? settleable() : null;
      if (createGate) pendingUnitCreates.current.add(createGate.promise);
      let body: Action = requested;
      let intent = pressIntent;
      // False only when the real target turned out to be another request's,
      // whose in-flight mark this one must not clear.
      let ownsIntent = true;
      // Set the moment this browser knows what became of the request. While it
      // is false the key survives, so the next press at the same thing is a
      // retry; once it is true the key is dropped and the next press is a new
      // intent. Deliberately NOT set merely because `fetch` resolved: a body
      // that fails to parse leaves the outcome just as unknown as a dropped
      // connection does.
      let answered = false;
      let sentKey: string | undefined;
      try {
        if (options?.after) await Promise.allSettled([options.after]);
        // The swing ahead in the queue answers first. Its gate only ever resolves.
        if (swingAhead) await swingAhead;
        if (provisional) {
          const resolved = await settleProvisionalTargets(requested);
          if (!resolved) {
            // The crop it was aimed at never went in. The guess goes back in
            // `finally`; re-read too, for anything the sowing left behind.
            if (optimisticApplied) window.setTimeout(() => void refresh(), 0);
            const notYet = "That one is not in the ground yet. Give it a second.";
            if (mounted.current) setError(notYet);
            return { ok: false, message: notYet };
          }
          body = resolved;
          clearInFlight(pressIntent);
          intent = intentOf(body);
          if (inFlight.current.has(intent)) {
            ownsIntent = false;
            return { ok: false, message: "That is already on its way." };
          }
          markInFlight(intent);
          // The sowing's answer just swapped the made-up crop for the real one,
          // dry, which would undo the guess above. This render's unit list only
          // knows the made-up crop, so re-guess against the list that answer
          // brought and put just the touched units back, leaving everything
          // else on screen as it now stands. The can and purse were already
          // spent by the first guess.
          const landed = unitsFromLastCreate.current;
          const carriedFrom = landed ? { ...guessedFrom, units: landed } : null;
          const carried = optimisticApplied && carriedFrom ? predictStackAcresAction(body, carriedFrom) : null;
          if (carriedFrom && carried?.units) {
            const moved = guessClaims(carriedFrom, { units: carried.units });
            for (const key of moved) ownClaims.add(key);
            heldGuesses.current.claim(moved);
            layFarm({ units: carried.units }, { base: "prev", keys: new Set(moved) });
          }
        }
        // A key held over from an attempt that never came back makes this press
        // a retry of that one; otherwise it names a new intent.
        const key = options?.replayKey ?? pendingKeys.current.get(intent) ?? newIntentKey();
        sentKey = key;
        pendingKeys.current.set(intent, key);
        // The travelers' story ticks the instant this request is sent, not
        // when it lands -- see storyRef's own header. Every event this action
        // WOULD produce on success, replayed against whichever bubble happens
        // to be open right now; `noteEvent` is a no-op if none is.
        for (const event of storyEventsForAction(body, { units: unitsRef.current })) {
          storyRef.current?.noteEvent(event);
        }
        // A lost answer is retried under the same key with the guess still on
        // screen; the server replays a write that already landed.
        const { response, data } = await sendActionWithRetry<Partial<StackAcresResponse>>(
          (attempt, signal) =>
            farmFetch("/api/stackacres/actions", {
              method: "POST",
              cache: "no-store",
              keepalive: true,
              signal,
              headers: { "Content-Type": "application/json", "X-Action-Attempt": String(attempt) },
              body: JSON.stringify({ ...body, key }),
            }),
        );
        if (response.status === 429) {
          // Rejected before it reached the farm, so the server applied
          // nothing. The guess goes back when this action lets go in
          // `finally`.
          answered = true;
          if (waits) window.setTimeout(() => void refresh(), 0);
          const header = Number(response.headers.get("Retry-After"));
          const seconds = Number.isFinite(header) && header > 0 ? header : DEFAULT_RETRY_AFTER_SECONDS;
          const tooFast = `Too many taps. Give it ${seconds}s.`;
          if (mounted.current) setError(tooFast);
          return { ok: false, message: tooFast };
        }
        if (response.status === 401) {
          answered = true;
          window.location.reload();
          return { ok: false, message: "Your pass expired. Reloading." };
        }
        answered = true;
        if (!mounted.current) return { ok: false, message: "Left the farm." };
        if (!response.ok) {
          // A dull knock on wood, never a buzzer: most refusals here are "you
          // cannot afford that yet", which is ordinary and frequent, and a
          // harsh error tone on an ordinary event teaches a player to dread
          // their own farm.
          refusedSound();
          // Nothing was written, so the guess goes back when this action lets
          // go in `finally`. The refusal carries the true round; paint it (a
          // stale one is dropped like any answer), and only raise a banner
          // when there is no round to speak for itself.
          applyResponse(
            {
              ...(data.round ? { units: data.round.units, revision: data.round.revision } : {}),
              ...(data.profile ? { profile: data.profile } : {}),
            },
            ownClaims,
          );
          // A refused purchase takes its own instant toast back too -- left
          // standing, "Bought a Hen!" would sit on screen next to the refusal
          // banner claiming the opposite.
          if (purchaseCue) setLastCollect(null);
          if (!data.round) {
            setError(data.error ?? "That did not go through.");
          } else if (body.action === "collect") {
            // Take back the "on its way" promise from above -- the round
            // repainted silently because there was nothing to collect after
            // all, and nothing is actually inbound.
            setLastCollect(null);
          }
          // Re-read, so the farm shows the server's truth rather than what this
          // browser thought it could send. The round only carries units, and a
          // refused bed or fence may well be standing on the server already.
          // A 500 can mean part of it was saved (a payout still owed), so read then too.
          if (optimisticApplied || waits || response.status >= 500) window.setTimeout(() => void refresh(), 0);
          return { ok: false, message: data.error ?? "That did not go through." };
        }
        // This action's own claims are the one thing this answer is the truth
        // for, so they do not shield it.
        const levelUps = data.skills && skillXpSeen.current ? levelUpsBetween(skillXpSeen.current, data.skills) : [];
        const confirmedBefore = confirmedFarm.current.units ?? [];
        if (applyResponse(data, ownClaims) && slotRef.current !== null) cacheStackAcresView(data, slotRef.current);
        noteFirstDaysAction.current(body.action);
        if (body.action === "water") {
          const beforeById = new Map(confirmedBefore.map((unit) => [unit.id, unit]));
          const actuallyWatered = (data.units ?? []).filter(
            (unit) => isStackAcresCrop(unit.stock) && !beforeById.get(unit.id)?.isWatered && unit.isWatered,
          );
          daySummaryRef.current.watered += new Set(actuallyWatered.map((unit) => unit.id)).size;
        }
        if (body.action === "grocery-collect" && data.groceryPaid) {
          daySummaryRef.current.groceryGold += data.groceryPaid;
        }
        if (body.action === "settle-rent" && data.rentPaid) {
          setLastCollect({ text: `Rent deposited · +${data.rentPaid.toLocaleString()} Gold`, nonce: Date.now() });
        }
        if (body.action === "settle-supply-bus" && data.busSettled) {
          daySummaryRef.current.truckGold += data.busSettled.gold;
        }
        if (daySummaryOpen.current) setDaySummary({ ...daySummaryRef.current });
        // What a tap on the just-made crop will match its provisional id
        // against, recorded before React has committed the list above.
        if (createGate && data.units) unitsFromLastCreate.current = data.units;
        // Where the finger that asked for this landed, if it was a tap on the
        // map rather than a sidebar row -- the reward floats out of the thing
        // that was tapped. A sidebar press leaves this null and the toast
        // below is the whole answer, same as it always was.
        const anchor = tapAnchor.current;
        if ((body.action === "collect" || body.action === "replant") && data.harvest) {
          const { harvest } = data;
          const single = body.action === "collect" && body.unitIds?.length === 1 ? body.unitIds[0] : null;
          // Critical Harvest Cascade: stash it for `triggerCascade` to pick
          // up once this call has fully returned -- see lastHarvests' own
          // header.
          if (body.action === "collect" && single) {
            lastHarvests.current.set(single, { crit: harvest.crit, units: data.units ?? [] });
          }
          // A tapped crop already sounded on the press; a sweep sounds here
          // with the loudest thing it brought in.
          const sounded = single ? undefined : unitsRef.current.find((candidate) => candidate.state === "ready");
          if (sounded) collectSound(sounded.stock);
          if (body.action === "collect" && single) setCelebrate({ unitId: single, nonce: Date.now() });
          // A critical harvest shows on the crop itself: the crit flash names
          // the multiple the ladder just paid. `1 + critBonus` because the
          // label reads as a total ("CRIT! x2" for a bonus of 1).
          if (body.action === "collect" && single && harvest.crit && harvest.critBonus.length > 0) {
            // The multiple the pick really paid: everything it brought in over what it would have.
            const total = harvest.tally.reduce((sum, line) => sum + line.quantity, 0);
            const bonus = harvest.critBonus.reduce((sum, line) => sum + line.quantity, 0);
            world.current?.celebrateCrit(single, total > bonus ? total / (total - bonus) : 1 + bonus);
          }
          if (harvest.careBonus > 0) {
            setLastCollect({
              text: `Well cared for: +${harvest.careBonus} produce`,
              nonce: Date.now(),
            });
          }
          if (body.action === "replant" && data.replanted === false) {
            setError(data.replantError ?? "Harvested, but the bed needs replanting.");
          }
        }
        if (body.action === "pay-upkeep" && data.upkeepCharged) {
          setLastCollect({ text: `Land upkeep paid: ${data.upkeepCharged.toLocaleString()} Gold`, nonce: Date.now() });
        }
        if (body.action === "upgrade-tool" && data.upgraded) {
          goldSound();
          setLastCollect({
            text: `${stackacresToolTierDef(data.upgraded.to).label} in hand`,
            nonce: Date.now(),
          });
        }
        // A new cutter goes straight into your hand. The Scythe is one tap
        // away in the picker beside the Mow key.
        if (body.action === "buy-cutter" && data.boughtCutter) {
          goldSound();
          setPickedCutter(data.boughtCutter);
          setLastCollect({
            text: `${stackacresCutterDef(data.boughtCutter).label} in hand`,
            nonce: Date.now(),
          });
        }
        if (body.action === "hire-hand" && data.hiredHand) {
          goldSound();
          setLastCollect({ text: `${HIRED_HAND_NAME} is on the farm. He waters, picks and sows your beds.`, nonce: Date.now() });
        }
        if (body.action === "hand-chores" && data.handChores) {
          const chores = data.handChores;
          daySummaryRef.current.watered += chores.watered.length;
          daySummaryRef.current.wages += chores.wagePaid;
          if (chores.quit) setLastCollect({ text: HIRED_HAND_QUIT, nonce: Date.now() });
          else if (chores.wagePaid > 0) {
            setLastCollect({ text: `Paid ${HIRED_HAND_NAME} ${chores.wagePaid} Gold for the day`, nonce: Date.now() });
          }
          world.current?.handChores([
            ...chores.watered.map((unitId) => ({ unitId, kind: "water" as const })),
            ...chores.harvested.map((unitId) => ({ unitId, kind: "harvest" as const })),
          ]);
        }
        if (body.action === "buy-equipment" && data.boughtEquipment) {
          goldSound();
          setLastCollect({
            text: STACKACRES_EQUIPMENT_DEFS[data.boughtEquipment].tool === "can"
              ? "A better can. It holds more water. Hold still to pour a whole row."
              : "A better hoe. It works more beds with each press.",
            nonce: Date.now(),
          });
        }
        // A delivered contract sounds and toasts like the other Gold payer
        // does, so the two ways money arrives on this farm feel like the same
        // event rather than two features.
        if (body.action === "fulfill-contract" && data.contractReward) {
          goldSound();
          setLastCollect({
            text: `Order filled · +${data.contractReward.gold.toLocaleString()} Gold`,
            nonce: Date.now(),
          });
        }
        // The vat is the third Gold payer, and it answers like the other two.
        if (body.action === "collect-vat" && data.vatCollected) {
          goldSound();
          setLastCollect({
            text: `Vat opened · +${data.vatCollected.gold.toLocaleString()} Gold`,
            nonce: Date.now(),
          });
        }
        if ((body.action === "feed" || body.action === "feed-pen") && data.fed) {
          setLastCollect({ text: data.fed.toast, nonce: Date.now() });
        }
        // A tend pays no Gold and needs no toast of its own -- the card
        // settles under the finger. Ray's care gift does, though: it is the
        // one thing about the barn routine the player would otherwise never
        // see happen, and it happens exactly three times in a farm's life.
        const careGift = body.action === "care" ? data.cared?.gift : body.action === "settle-herd" ? data.herdSettled?.gift : null;
        if (careGift) setRayLine({ text: careGift.line, mood: "happy", nonce: Date.now() });
        if (body.action === "pair-animals" && data.paired) {
          const { names, days } = data.paired;
          goldSound();
          setLastCollect({ text: `${names[0]} is expecting, in ${days} farm days`, nonce: Date.now() });
        }
        if (body.action === "welcome-young" && data.born) {
          const { unitId } = data.born;
          const baby = data.herd?.animals.find((animal) => animal.unitId === unitId);
          const coat = baby ? coatOf(baby.coat) : "plain";
          if (baby && isKeptAnimal(baby.stock)) {
            tendSound(baby.stock);
            setLastCollect({ text: `A new ${KIND_WORDS[baby.stock].young}!${coat === "plain" ? "" : ` And a ${COAT_WORDS[coat].toLowerCase()} coat!`} Tap it in Animals to name it`, nonce: Date.now() });
          }
        }
        if (body.action === "settle-herd" && data.herdSettled) {
          const { unitIds, tended } = data.herdSettled;
          setLastCollect({ text: `${unitIds.length} settled${tended > 0 ? ` · ${tended} looked after today` : ""}`, nonce: Date.now() });
        }
        // A cast pays no Gold -- it fills the shelf, same as a harvest. This
        // is the server's dice roll, the first point anything knows which fish
        // it was. The map shows it once the gauge is gone (`onWorldFishHooked`).
        if (body.action === "catch-fish" && data.fishCaught) {
          landedFish.current = data.fishCaught.species;
        }
        // A hunt moves no Gold either. `start-hunt` says whose trail it is and the map plays the hunt against exactly
        // that; `take-shot` says how the arrows were settled.
        if (body.action === "start-hunt" && data.huntStarted) beginHunt.current?.(data.huntStarted);
        if (body.action === "take-shot" && data.shot) settleHunt.current?.(data.shot);
        if (body.action === "buy-hunting-tag" && data.boughtTag) {
          goldSound();
          setLastCollect({ text: "Hunting Tag bought.", nonce: Date.now() });
        }
        // Chopping, mining and clearing are answered in the scene: the swing,
        // the strike and the pieces bursting into his hands. Only a sector
        // opening gets a line of its own.
        if (data.landCleared) {
          const { sectorOpened, ground } = data.landCleared;
          if (sectorOpened && isClearableSector(ground)) setLastCollect({ text: `${sectorLabel(ground)} is yours!`, nonce: Date.now() });
        }
        // The zone's own optimistic puff already fired on the press (see
        // stackacres-scene.ts's `secretDiscoveryPuff`, called from the
        // dispatch itself). This is the SECOND, more celebratory beat --
        // fired only once the real answer is in -- for an actual find; a
        // miss stays exactly as quiet as the puff already made it, matching
        // the "a growing crop stays silent" refusal posture elsewhere on
        // this map.
        if (body.action === "tap-secret-zone" && data.discovery) {
          const found = SECRET_ITEM_CATALOGUE[data.discovery];
          goldSound();
          setLastCollect({ text: `${found.icon} Found the ${found.label}!`, nonce: Date.now() });
          if (anchor) world.current?.floatAt(anchor, `${found.icon} ${found.label}!`, "gain");
        }
        // A session at the Gym floats what it earned and where that leaves Fitness.
        if (body.action === "work-out" && data.workedOut && anchor) {
          const def = GYM_STATIONS[data.workedOut.station];
          world.current?.gymSession(data.workedOut.station);
          world.current?.floatAt(anchor, `+${data.workedOut.xp} Fitness · ${def.energy} energy`, "gain");
          if (data.workedOut.leveledUp) setLastCollect({ text: `Fitness is now level ${data.workedOut.level}. Hard work wears you out less.`, nonce: Date.now() });
        }
        // The dialogue moves from "greeting" to "result" here, on the one
        // response a gift ever gives -- a decline never reaches this
        // function at all.
        if (body.action === "give-gift" && data.gift) {
          setGiftDialogue((prev) => (prev ? { phase: "result", ...data.gift! } : null));
          if (data.gift.outcome === "gifted") {
            panelSound();
            if (anchor) world.current?.floatAt(anchor, "🎁", "gain");
            world.current?.emote(body.npc, "heart");
          }
          if (data.gift.grantedKeepsake) {
            const keepsake = KEEPSAKE_CATALOGUE[data.gift.grantedKeepsake];
            goldSound();
            setLastCollect({
              text: `${keepsake.icon} ${NPC_GIFT_CATALOGUE[data.gift.npc].label} gives you their ${keepsake.label}`,
              nonce: Date.now(),
            });
          }
        }
        // The travelers' story. Unlike the gift dialogue above,
        // there is no separate "phase" state to flip here -- the bubble's
        // node is derived straight off `storyView` (see `dialogueNodeFor`),
        // and `data.story`, already applied a few lines up, is what moves
        // it from "hello" to "progress" or from "done" to "home" on its
        // own. This block is only the toast for a traveler's line finishing.
        if (body.action === "story-turn-in" && data.storyResult) {
          if (data.storyResult.outcome === "advanced") {
            questStepSound();
            world.current?.emote(data.storyResult.traveler, "note");
          }
          if (data.storyResult.outcome === "completed") {
            goldSound();
            world.current?.emote(data.storyResult.traveler, "sparkle");
          }
          // A quest's own reward can land on any turn-in, not only the
          // line's last one; the line's keepsake only ever lands alongside a
          // "completed" outcome. Both can be present at once on a line's
          // final quest that also declares its own `rewards`.
          const granted = data.storyResult.granted.filter(isStoryItemId).map((id) => STORY_ITEM_CATALOGUE[id]);
          const seeds = data.storyResult.seeds;
          const gifts = [
            ...granted.map((item) => `${item.icon} ${item.label}`),
            ...(seeds ? [`${seeds.quantity} ${STACKACRES_CATALOGUE[seeds.crop].label} seed`] : []),
          ];
          if (gifts.length > 0) {
            setLastCollect({ text: `${TRAVELER_CATALOGUE[data.storyResult.traveler].name} gives you ${gifts.join(", ")}`, nonce: Date.now() });
          }
        }
        if (levelUps.length > 0) setLastCollect({ text: levelUpLine(levelUps[0]), nonce: Date.now() });
        return { ok: true, reward: data.contractReward, groceryPaid: data.groceryPaid, groceryToLoan: data.groceryToLoan, restaurantPaid: data.restaurantPaid, shipped: data.shipped };
      } catch {
        if (sentKey) uncertainActions.current.set(intent, { body, key: sentKey });
        // The outcome is unknown -- the write may well have committed. The
        // guess goes back in `finally` so nothing false is on screen, then
        // the re-read shows the truth.
        window.setTimeout(() => void refresh(), 0);
        const unreachable = "Could not reach the farm. Check your connection.";
        if (mounted.current) setError(unreachable);
        return { ok: false, message: unreachable };
      } finally {
        // Lets go of the guess. After a success this changes nothing (its
        // answer is already on screen); otherwise it puts back what the last
        // accepted answer had.
        settleGuess(ownClaims);
        if (createGate) {
          pendingUnitCreates.current.delete(createGate.promise);
          createGate.settle();
        }
        // The next swing in the queue goes now. The last one out clears the queue.
        if (swingTarget && swingGate) {
          swingGate.settle();
          if (swingTails.current.get(swingTarget) === swingGate.promise) swingTails.current.delete(swingTarget);
        }
        if (ownsIntent) clearInFlight(intent);
        // A queued swing's key is its own: the next press is a new swing, never a retry of this one.
        if (answered) uncertainActions.current.delete(intent);
        if (answered || swingTarget) pendingKeys.current.delete(intent);
        // One request, one anchor. Leaving it set would float the NEXT
        // action's reward out of the last place a finger happened to be.
        tapAnchor.current = null;
      }
    },
    [
      applyResponse,
      farmFetch,
      offline,
      refresh,
      markInFlight,
      clearInFlight,
      buildPredictContext,
      settleProvisionalTargets,
      layFarm,
      settleGuess,
    ],
  );

  // Track full outcomes, including requests that wait for a provisional bed.
  const act = useCallback((body: Action, options?: { after?: Promise<unknown>; replayKey?: string }) => {
    const pending = performAction(body, options);
    unanswered.current.add(pending);
    void pending.then(() => unanswered.current.delete(pending), () => unanswered.current.delete(pending));
    return pending;
  }, [performAction]);

  /* ---------------------------------------------------------------- */
  /* Batched tool taps                                                 */
  /* ---------------------------------------------------------------- */

  /**
   * One open window per batchable action, with the timer that will close it.
   * See lib/stackacres/action-batch.ts for the rule; this is the clock and
   * the `act` call that module deliberately does not own.
   */
  const batchWindows = useRef(new Map<BatchableAction, { window: ActionBatchWindow; timer: number | null }>());

  /** Sends a window's trailing batch, or waits out one more window when the
   *  leading request is somehow still in the air. Held in a ref because the
   *  timer it arms calls it again. */
  const flushBatchRef = useRef<(kind: BatchableAction, attempt: number) => void>(() => undefined);

  const flushBatch = useCallback(
    (kind: BatchableAction, attempt: number): void => {
      const entry = batchWindows.current.get(kind);
      if (!entry) return;
      if (entry.timer !== null) window.clearTimeout(entry.timer);
      batchWindows.current.delete(kind);
      // A crop some harvest already in the air names is on its way.
      const collecting = kind === "collect" ? unitsBeingCollected(inFlight.current) : null;
      const body = actionForUnits(
        kind,
        collecting ? entry.window.queued.filter((id) => !collecting.has(id)) : entry.window.queued,
      );
      if (!body) return;
      // The same request can still be in the air (the same crops, or the same
      // water anchor). Waiting a window is the difference between these taps
      // landing late and being refused as duplicates.
      if (inFlight.current.has(intentOf(body)) && attempt < BATCH_FLUSH_ATTEMPTS) {
        const reopened = reopenActionBatch(kind, entry.window.queued, Date.now());
        batchWindows.current.set(kind, {
          window: reopened,
          timer: window.setTimeout(() => flushBatchRef.current(kind, attempt + 1), ACTION_BATCH_WINDOW_MS),
        });
        return;
      }
      void act(body);
    },
    [act],
  );

  useEffect(() => {
    flushBatchRef.current = flushBatch;
  }, [flushBatch]);


  /**
   * A water or harvest press, coalesced.
   *
   * The first press goes out immediately, so a single tap is exactly as
   * responsive as it was before this existed. Presses that land inside the
   * next 200ms ride one plural request instead of one each -- the same
   * `unitIds` body the water can's group drop and the Harvest Cascade
   * already send, so the server, the route's own validation and the
   * optimistic prediction all see a shape they already handle.
   */
  const tapBatched = useCallback(
    (kind: BatchableAction, unitId: string): void => {
      // A second press at a crop already being harvested is the same press.
      // (A second press at a crop already being watered is left to `act`'s
      // own duplicate guard, which keys water per crop.)
      if (kind === "collect" && unitsBeingCollected(inFlight.current).has(unitId)) return;
      const open = batchWindows.current.get(kind);
      if (open?.timer != null) window.clearTimeout(open.timer);
      const tap = coalesceActionTap(open?.window ?? null, kind, unitId, Date.now());
      if (tap.flush) void act(tap.flush);
      if (tap.send) void act(tap.send);
      if (tap.full) {
        batchWindows.current.set(kind, { window: tap.window, timer: null });
        flushBatchRef.current(kind, 0);
        return;
      }
      // Nothing queued behind the leading press: no timer to arm, and the
      // next press inside the window arms its own.
      const timer =
        tap.window.queued.length > 0
          ? window.setTimeout(
              () => flushBatchRef.current(kind, 0),
              batchWindowRemainingMs(tap.window, Date.now()),
            )
          : null;
      batchWindows.current.set(kind, { window: tap.window, timer });
    },
    [act],
  );

  const flushFarmQueues = useCallback(() => {
    flushSowRef.current();
    for (const kind of [...batchWindows.current.keys()]) flushBatchRef.current(kind, BATCH_FLUSH_ATTEMPTS);
  }, []);

  // Unmount cannot await a save; it still sends both queues with the visit's target.
  useEffect(() => () => flushFarmQueues(), [flushFarmQueues]);

  const drainFarm = useCallback(() => {
    // Resume, sleep and leave can overlap. Share the outcome so two lifecycle
    // events cannot retry the same uncertain intent against one another.
    if (drainInProgress.current) return drainInProgress.current;
    const drain = async () => {
      let failed = false;
      do {
        flushFarmQueues();
        const results = await Promise.all([...unanswered.current]);
        if (results.some((result) => !result.ok)) failed = true;
      } while (unanswered.current.size || batchWindows.current.size);
      // A lost reply may already be committed. Retry the same intent key before
      // leaving, so a false rollback does not become the last thing the player sees.
      for (const [intent, retry] of [...uncertainActions.current]) {
        if ((await act(retry.body, { replayKey: retry.key })).ok) uncertainActions.current.delete(intent);
        else failed = true;
      }
      if (uncertainActions.current.size || failed) {
        await refresh();
        setError("Some farm actions could not be confirmed. Check your connection and try again.");
        return false;
      }
      return true;
    };
    const pending = drain();
    drainInProgress.current = pending;
    const clear = () => { drainInProgress.current = null; };
    void pending.then(clear, clear);
    return pending;
  }, [act, flushFarmQueues, refresh]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushFarmQueues();
      else if (!transitionInProgress.current) void drainFarm();
    };
    const onPageHide = () => flushFarmQueues();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [drainFarm, flushFarmQueues]);

  useBackgroundSaveFlush(hasStarted, flushFarmQueues);

  const leaveFarm = useCallback(async () => {
    if (transitionInProgress.current) return;
    transitionInProgress.current = true;
    setSavingFarm(true);
    try {
      if (await drainFarm()) onBackToTitle();
    } finally {
      transitionInProgress.current = false;
      if (mounted.current) setSavingFarm(false);
    }
  }, [drainFarm, onBackToTitle]);

  /**
   * The travelers' story. `submit` posts the one intent a committing choice
   * in the bubble sends, through the exact same `act` (and so the exact
   * same optimistic/rollback/retry machinery) every other action here uses;
   * a refusal there rejects, and the hook leaves the bubble on its current
   * node either way (see the hook's own header). Rejecting on `!ok` rather
   * than swallowing it is what lets a "You do not have everything he
   * asked for" refusal reach `act`'s own error banner instead of vanishing.
   */
  const storySubmit = useCallback(
    async (intent: StoryIntent) => {
      const result = await act(
        intent.action === "story-meet"
          ? { action: "story-meet", traveler: intent.traveler }
          : { action: "story-turn-in", traveler: intent.traveler },
      );
      if (!result.ok) throw new Error(result.message);
    },
    [act],
  );
  const story = useStackAcresStory({ view: storyView, submit: storySubmit });
  useEffect(() => {
    storyRef.current = story;
  });

  // Shows/hides each traveler as their own unlock is met (nobody stands on
  // the farm before that -- see `setTravelerUnlocks` in the scene). "Push,
  // never rebuild": an unchanged unlock set is a no-op on the scene's side.
  // useLayoutEffect because `story.view` is server-confirmed.
  useLayoutEffect(() => {
    if (!story.view) return;
    const unlocked: Record<string, boolean> = {};
    for (const [id, traveler] of Object.entries(story.view.travelers)) unlocked[id] = traveler.unlocked;
    world.current?.setTravelerUnlocks(unlocked as TravelerUnlocks);
  }, [story.view]);

  /** How far this sector's clearing has got, for its sheet. */
  const clearingProgress = useMemo(
    () =>
      clearing && isClearableSector(clearing)
        ? landClearingProgress(clearing, landObstacles)
        : { cleared: 0, total: 0 },
    [clearing, landObstacles],
  );

  // No wild sector is waiting on a traveler any more (2026-09-28: the four that
  // were are gone, ../../../lib/stackacres/zones.ts's own header) -- the sheet's
  // `opener` prop, for "this gate opens when X arrives", is always null now.

  // No effect needed to disarm the retire confirmation on district change:
  // StackAcresUnitRows only ever renders the current district's own units
  // (districtUnits, below), so a unit armed elsewhere simply has no row left
  // to show the confirmation on until the player travels back to it.
  /**
   * Every handler below answers its own press with its own sound rather than
   * the app's generic chrome click. Sowing, harvesting and paying to expand a
   * pen used to be audibly the same event, which made the one surface in
   * StackChips where the press IS the game feel like a form. See
   * lib/audio/stackacres-sfx.ts.
   *
   * The sound fires on the PRESS, not on the response: the server round trip
   * is real, and a farm that stays silent for 200ms after every tap feels
   * broken however fast it eventually answers. A press that turns out to be
   * refused gets the wooden knock on top of it, from `act`.
   */
  /* ---------------------------------------------------------------- */
  /* NPC friendship                                                     */
  /* ---------------------------------------------------------------- */

  /**
   * Ray is the farm's mentor. Tapped, he points at the next first-days job while that list is out,
   * and otherwise passes the time of day (lib/stackacres/first-days.ts).
   */
  const onWorldRayTap = useCallback(() => {
    const state = firstDays.state ?? { done: ["letter"], hidden: true };
    // While the first-days list is still out, Ray points at the next job. After that he just talks.
    if ((state.hidden || !firstDaysNext(state)) && world.current?.startTalk("ray")) return;
    setRayLine({ ...rayGreeting(state, gameHourNow(), rainy), nonce: Date.now() });
  }, [firstDays.state, gameHourNow, rainy]);

  /**
   * A finger landed on one of the story travelers. `at` is already
   * the point over their head (the scene computed it), not the finger --
   * see stackacres-scene.ts's `travelerHeadPoint`. `story.open` only decides
   * which node to show; nothing here calls the server unless the fallback
   * below fires, and only a committing button inside the bubble ever
   * reaches `storySubmit`.
   *
   * Ivy retains the active traveler/friendship flow. Pierre's tap points back
   * to his town buying and kitchen role instead of opening a quest bubble.
   */
  const onWorldTravelerTap = useCallback(
    (traveler: TravelerId, at: TapPoint) => {
      if (traveler === "ivy" || traveler === "pierre") {
        const view = story.view?.travelers[traveler];
        const hasSomethingToSay = view && view.unlocked && !view.done && (!view.met || view.ready);
        // A quest to give or hand in comes first. Otherwise they talk (lib/stackacres/talk/).
        if (!hasSomethingToSay && view?.unlocked && world.current?.startTalk(traveler)) return;
      }
      story.open(traveler, at);
    },
    [story],
  );

  /** The looking-glass by the bed opens the wardrobe. */
  const onWorldMirrorTap = useCallback(() => {
    panelSound();
    setMirrorOpen(true);
  }, []);

  const wardrobeAct = useCallback(async (body: Record<string, unknown>): Promise<string | null> => {
    const savesLook = body.action === "save-look" || body.action === "save-outfit";
    const response = await farmFetch("/api/stackacres/wardrobe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(savesLook ? { ...body, expectedRevision: wardrobeRevisionRef.current } : body),
    });
    const data = (await response.json().catch(() => null)) as
      | {
          wardrobe?: FarmerWardrobeState;
          owned?: string[];
          chosen?: boolean;
          revision?: number;
          profile?: PlayerProfile;
          error?: string;
        }
      | null;
    // The server's look is the truth. On a conflict (409) take it as is and say so; saving again is the
    // player's call, so a stale copy never loops back over a newer one.
    if (data?.wardrobe && typeof data.revision === "number") {
      wardrobeRevisionRef.current = data.revision;
      setWardrobe({ state: data.wardrobe, owned: data.owned ?? [], chosen: data.chosen ?? true, revision: data.revision });
    }
    if (!response.ok || !data?.wardrobe) return data?.error ?? "That did not go through.";
    if (data.profile) setProfile(data.profile);
    return null;
  }, [farmFetch]);

  /** The player's house: its own panel, nothing to do with Ray. */
  const onWorldHouseTap = useCallback(() => {
    panelSound();
    setShowHouse(true);
  }, []);

  /** The bed: by night it offers sleep, by day it says when you can. */
  const onWorldBedTap = useCallback(
    (at: TapPoint) => {
      if (!canSleepAt(gameHourNow())) {
        refusedSound();
        setError(NOT_SLEEPY);
        return;
      }
      panelSound();
      setSleepDialog(at);
    },
    [gameHourNow],
  );

  /**
   * Sleep: the clock jumps to 6 AM here while the view is dark, then the
   * server is asked. A refusal puts the old offset back, and `act` shows why.
   * The confirmed response also opens the nightly accounting screen.
   *
   * Everything pressed before bed is answered first. A watering or a swing that
   * reached the server after the sleep would be counted against the new day: the
   * crop would lose its night, and the swing would come out of the morning's energy.
   */
  const onSleep = useCallback(() => {
    if (transitionInProgress.current) return;
    setSleepDialog(null);
    const whileDark = async () => {
      if (!(await drainFarm())) return;
      const from = clockRef.current.offsetMs;
      const morning = offsetAfterSleep(Date.now() + clockRef.current.skewMs, from);
      sleepingFrom.current = from;
      clockRef.current = { ...clockRef.current, offsetMs: morning };
      syncClock();
      try {
        const result = await act({ action: "sleep" });
        if (!result.ok) {
          // Only this guess is taken back, never an offset the server has sent since.
          if (clockRef.current.offsetMs === morning) clockRef.current = { ...clockRef.current, offsetMs: from };
          syncClock();
          // Another device may have slept already; read the farm's real clock.
          window.setTimeout(() => void refresh(), 0);
        } else {
          // The morning's farm. `unitsRef` still holds last night's until React commits this answer.
          daySummaryRef.current.ready = (confirmedFarm.current.units ?? []).filter((unit) => unit.state === "ready").length;
          daySummaryOpen.current = true;
          setDaySummary({ ...daySummaryRef.current });
        }
      } finally {
        sleepingFrom.current = null;
      }
    };
    transitionInProgress.current = true;
    const finish = async () => {
      try {
        if (world.current) await world.current.sleep(whileDark);
        else await whileDark();
      } finally {
        transitionInProgress.current = false;
      }
    };
    void finish();
  }, [act, syncClock, refresh, drainFarm]);

  /** The Eat tab in the player's house (./stackacres-kitchen.tsx). */
  const onEat = useCallback((item: FoodItem) => act({ action: "eat", item }), [act]);
  /**
   * Taking a finished Farm Board line's reward, from the Journal.
   *
   * No optimistic patch: this is the one board interaction that moves Gold,
   * and the server's own answer carries both the new balance and the line
   * marked claimed. Guessing at it would mean showing a payout that a
   * refusal then has to take back.
   */
  const onClaimBoard = useCallback((code: string) => act({ action: "claim-farm-board", code }), [act]);
  /** Built machine kinds, for the seed locks (lib/stackacres/seed-unlocks.ts). */
  const builtKinds = useMemo(
    () => new Set(processing.machines.map((machine) => machine.kind)),
    [processing.machines],
  );
  const builtKindsRef = useRef(builtKinds);
  useEffect(() => {
    builtKindsRef.current = builtKinds;
  });
  const made = useMemo(() => new Set(madeGoals), [madeGoals]);
  /** Cora's stall: the seeds this farm can buy now, and the rest grouped by what unlocks them. */
  const { openSeeds, lockedSeedGroups } = useMemo(() => {
    const active = STACKACRES_CROPS.filter(isActiveStock);
    const groups = new Map<string, string[]>();
    for (const crop of active) {
      const line = seedLockLine(crop, builtKinds);
      if (line) groups.set(line, [...(groups.get(line) ?? []), STACKACRES_CATALOGUE[crop].label]);
    }
    return {
      openSeeds: active.filter((crop) => isSeedUnlocked(crop, builtKinds)),
      lockedSeedGroups: [...groups].map(([line, labels]) => ({ line, labels: labels.join(", ") })),
    };
  }, [builtKinds]);
  const millMachine = processing.machines.find((machine) => machine.kind === "mill") ?? null;
  const onOpenCellar = useCallback(async () => {
    takeProcessingDelta();
    const result = await act({ action: "collect-cellar" });
    if (!result.ok) return { ok: false, message: result.message };
    return { ok: true, gold: takeProcessingDelta()?.vatCollected?.gold };
  }, [act, takeProcessingDelta]);
  const radishesHeld = processing.inventory[FISHING_BAIT_ITEM] ?? 0;
  useEffect(() => {
    baitOnHook.current = useBait && radishesHeld > 0;
  }, [useBait, radishesHeld]);

  /** The only path that ever sends `give-gift`. There is no
   *  optimistic animation to fire on the press -- a gift's own reward (a
   *  keepsake) only ever shows once the server confirms it, the same
   *  "nothing to guess" posture a secret-item donation already takes. */
  const onGiveGift = useCallback(
    (npc: NpcId, item: MachineItemId) => {
      void act({ action: "give-gift", npc, item });
    },
    [act],
  );




  const onSeed = useCallback(
    (stock: StackAcresStock) => {
      sowSound();
      void act({ action: "stock", stock });
    },
    [act],
  );
  const onBuyOutright = useCallback(
    (stock: StackAcresStock) => {
      buySound();
      void act({ action: "buy-stock", stock });
    },
    [act],
  );
  const onExpand = useCallback(
    (stock: StackAcresStock) => {
      expandSound();
      void act({ action: "expand-capacity", stock });
    },
    [act],
  );


  /** The map button. The map only shows where the farmer is; the gates between places are walked through. */
  const openMap = useCallback(() => {
    mapSound();
    setShowMap(true);
  }, []);
  /** Where the farmer is standing, read off the scene each time the map asks, since React cannot watch him walk. */
  const readMapPin = useCallback(() => world.current?.mapPin() ?? null, []);

  // The view moving under whatever is pinned to it closes both screen-
  // anchored panels the same way -- neither is anchored to the world, so
  // both go away rather than drift off what they were opened on.
  // Where the farmer just arrived, for a moment. The counter keys the tag, so going through two doors quickly
  // replays it rather than leaving the first one fading.
  const [placeTag, setPlaceTag] = useState<{ name: string; n: number } | null>(null);
  /**
   * Whether the farmer is standing on the empire district, so its own
   * resource HUD (Gold/Wood/Wheat/Workers, top-left) can stay up rather than
   * fading like `placeTag` -- unlike that banner, this has to persist for as
   * long as the player is there. Keyed off the same display name the scene
   * hands `onPlaceEntered` (scene.ts's AREA_NAMES.empire, "The Far Field")
   * rather than a shared import, since scene.ts pulls in Phaser and this file
   * must not force that into the shell's own bundle.
   */
  const [onEmpireMap, setOnEmpireMap] = useState(false);
  /** The same for the grocery, whose Arrange key and desk are only there. */
  const [onGroceryMap, setOnGroceryMap] = useState(false);
  const [onRestaurantMap, setOnRestaurantMap] = useState(false);
  const [inside, setInside] = useState(false);
  const [loungeOpen, setLoungeOpen] = useState(false);
  // Coming back from a card table: the farmer starts inside the Lounge, not on the Homestead.
  const arriveInLounge = useRef(new URLSearchParams(window.location.search).get("lounge") === "1");
  const [loungeCompact, setLoungeCompact] = useState(false);
  /** The farmer is out on the Homestead itself (not a room, the City or the Far Field): where the herd is set down. */
  const [onHomesteadMap, setOnHomesteadMap] = useState(true);
  const onPlaceEntered = useCallback((name: string) => {
    setPlaceTag((was) => ({ name, n: (was?.n ?? 0) + 1 }));
    setOnHomesteadMap(name === "The Homestead");
    setOnEmpireMap(name === "The Far Field");
    setHuntGuide(false);
    setOnGroceryMap(name === "The Grocery");
    const kitchen = name === "The Restaurant" || name === "The Bakery";
    setOnRestaurantMap(kitchen);
    setEnteringKitchen(false);
    setVenue(name === "The Bakery" ? "bakery" : "restaurant");
    setInside(name === "Barn" || name === "Workshop" || name === "Your House" || name === "The Grocery" || name === "The Lantern Lounge" || name === "The Gym" || name === "The Post Office" || kitchen);
    if (name !== "The Grocery") setDesk(null);
  }, []);
  useEffect(() => {
    if (!placeTag) return;
    const timer = window.setTimeout(() => setPlaceTag(null), 1900);
    return () => window.clearTimeout(timer);
  }, [placeTag]);

  const farmerTile = useCallback(() => world.current?.farmerTile() ?? null, []);
  const buildingGround = useMemo<FarmGround>(
    () => ({ beds: soilTiles, sprinklers, fences, paths, dogs: guardDogs, units: liveUnits, greenhouse }),
    [soilTiles, sprinklers, fences, paths, guardDogs, liveUnits, greenhouse],
  );
  const build = useEmpireBuild({
    active: onEmpireMap || onHomesteadMap,
    area: onEmpireMap ? "empire" : "homestead",
    empire,
    gold: profile?.goldBalance ?? 0,
    unlimitedGold: profile?.unlimitedGold ?? false,
    act,
    farmerTile,
    ground: buildingGround,
    landObstacles,
  });
  const herdPlace = useHerdPlace({ active: onHomesteadMap || onEmpireMap, area: onEmpireMap ? "empire" : "homestead", units: liveUnits, dogs: guardDogs, gold, act });
  const openHerd = herdPlace.open;
  /** What already stands on the yard, for the Greenhouse's green and red squares. */
  const greenhouseGround = useMemo<GreenhouseGround>(
    () => ({
      beds: new Set(
        soilTiles.map((tile) => {
          const { mx, my } = soilToMapTile(tile.tx, tile.ty);
          return greenhouseSiteKey(mx, my);
        }),
      ),
      fences: new Set(fences.map((piece) => greenhouseSiteKey(piece.tx, piece.ty))),
      animals: new Set([...herdSquares(liveUnits), ...dogSquares(guardDogs)]),
      buildings: built,
    }),
    [soilTiles, fences, liveUnits, guardDogs, built],
  );
  const greenhousePlace = useGreenhousePlace({
    active: onHomesteadMap,
    greenhouse,
    ground: greenhouseGround,
    gold: profile?.goldBalance ?? 0,
    unlimitedGold: profile?.unlimitedGold ?? false,
    inventory: processing.inventory,
    act,
    farmerTile,
  });
  const beginGreenhouse = greenhousePlace.begin;
  const acreDeed = useAcreDeed({
    active: onHomesteadMap,
    acres,
    gold,
    unlimitedGold: profile?.unlimitedGold ?? false,
    inventory: processing.inventory,
    act,
  });
  const arrange = useGroceryArrange({
    active: onGroceryMap && grocery?.owned === true,
    grocery,
    gold: profile?.goldBalance ?? 0,
    unlimitedGold: profile?.unlimitedGold ?? false,
    act,
    farmerTile,
  });
  // What the grocery room draws and who works in it: the owner's, or the store as it was built.
  const groceryLayout = arrange.layout;
  const groceryStaff = grocery?.owned ? grocery.staff : null;
  const groceryScene = useMemo<GroceryScene | null>(
    () => (groceryLayout && groceryStaff ? { layout: groceryLayout, staff: groceryStaff } : null),
    [groceryLayout, groceryStaff],
  );
  const onJobBoardTap = useCallback(() => setDesk({ tab: "hiring", focus: null }), []);
  const onStoreDeskTap = useCallback(() => setDesk({ tab: "till", focus: null }), []);
  const selectedKitchen = venue === "bakery" ? bakeryView : restaurantView;
  useEffect(() => {
    if (!enteringKitchen || !selectedKitchen?.state) return;
    const timer = window.setTimeout(() => {
      // Keep the selected venue mounted through the asynchronous map transition.
      world.current?.enterKitchen(selectedKitchen.state!);
    }, 0);
    const failed = window.setTimeout(() => setEnteringKitchen(false), 15_000);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(failed);
    };
  }, [enteringKitchen, selectedKitchen]);

  const restaurant = useRestaurant({
    view: selectedKitchen,
    businesses: { restaurant: restaurantView, bakery: bakeryView, grocery, lounge },
    venue,
    onEnter: () => setEnteringKitchen(true),
    onDismissSale: () => setVenue("restaurant"),
    here: onRestaurantMap,
    gold: profile?.goldBalance ?? 0,
    unlimitedGold: profile?.unlimitedGold ?? false,
    inventory: processing.inventory,
    act,
    farmNow,
    farmerTile,
  });

  const roundUp = useHerdRoundUp({ active: onHomesteadMap || onEmpireMap, busy: herdPlace.buildMode || build.buildMode || greenhousePlace.buildMode, area: onEmpireMap ? "empire" : "homestead", units: liveUnits, dogs: guardDogs.length, world, act });

  /** Right click or Escape over the farm: put away whatever is half started. Sheets and dialogs close themselves. */
  const onCancelControls = () => {
    setSeedWheelOpen(false);
    setBagOpen(false);
    setKitOpen(false);
    setArmedLift(null);
    build.cancel();
    arrange.cancel();
    restaurant.cancel();
    herdPlace.cancel();
    roundUp.cancel();
    greenhousePlace.cancel();
  };
  const onRestaurantStaffTap = restaurant.onStaffTap;
  const onStaffTap = useCallback(
    (name: string) => (onRestaurantMap ? onRestaurantStaffTap(name) : setDesk({ tab: "staff", focus: name })),
    [onRestaurantMap, onRestaurantStaffTap],
  );
  const onLoungeDoorTap = useCallback(() => {
    panelSound();
    setLoungeCompact(false);
    setLoungeOpen(true);
  }, []);
  const onLoungeCardTableTap = useCallback(() => {
    panelSound();
    setLoungeCompact(true);
    setLoungeOpen(true);
  }, []);
  const onDeskArrange = useCallback(() => {
    setDesk(null);
    arrange.openTray();
  }, [arrange]);

  const onViewMoved = useCallback(() => {
    setGiftDialogue(null);
    setSleepDialog(null);
    story.close();
  }, [story]);

  /**
   * Critical Harvest Cascade: a solo tap that just crit chains into other
   * ready units standing in the same district, each collected through the
   * exact same `collect` action a second tap would have sent -- see
   * lib/stackacres/harvest-cascade.ts's own header for why that is the
   * entire write path (no new RPC, no separate Gold or inventory call at
   * all) and why this goes exactly one generation deep.
   *
   * Called ONLY from onWorldUnitTap's own collect branch, and only after
   * that branch's own `act(...)` call has fully settled. `originUnitId`/
   * `originStock` are the just-tapped unit as it stood BEFORE the harvest,
   * handed in by the caller's own closure rather than re-read here: a
   * consumed, non-permanent crop is gone from `units` the instant it
   * settles, so there would be nothing left in state to look its stock up
   * from afterward.
   */
  const triggerCascade = useCallback(
    async (originUnitId: string, originStock: StackAcresStock) => {
      const result = lastHarvests.current.get(originUnitId);
      lastHarvests.current.delete(originUnitId);
      if (!result || !result.crit) return;
      const targets = findCascadeTargets(
        result.units,
        stockZone(originStock),
        new Set([originUnitId]),
      );
      if (targets.length === 0) return;
      // Local-optimistic: pop every chained unit immediately, before the
      // follow-up request is even sent -- the same "answer the touch, let
      // the network answer later" contract onWorldUnitTap's own popUnit
      // already keeps for the tap that started this chain.
      for (const id of targets) world.current?.popUnit(id);
      const chained = await act({ action: "collect", unitIds: targets });
      if (chained.ok) world.current?.celebrateCascade(targets);
    },
    [act],
  );

  /**
   * A finger landed on a unit's own picture. It pops immediately -- before
   * anything has been sent, which is the whole point: the farm answers the
   * touch, and the network answers a moment later. What happens next is
   * `tapActionFor`'s call, off `unitRowAction`.
   *
   * A refusal never leaves the browser. There is no room on a canvas for a
   * disabled button with a title attribute explaining itself, so the reason
   * floats where the finger was instead.
   */
  /**
   * A tap in a pen, or on one of its animals. Floats the feed scoop with an
   * arrow to the pen's trough when anything there is hungry, and says why
   * not otherwise. Feeding is per pen now, never per animal.
   */
  /** Feeds everyone hungry in a pen. The one place `feed-pen` is sent. */
  /** Tends one animal. Spends nothing, so there is no affordability check
   *  here -- the only thing that can refuse it is having already tended it
   *  today, which `predictStackAcresAction` and the server both catch. */
  const onTendAnimal = useCallback(
    (unitId: string) => {
      world.current?.animalReact(unitId, "love");
      void act({ action: "care", unitId });
    },
    [act],
  );

  const feedPen = useCallback(
    (zone: ZoneId) => {
      const resident = liveUnits.find((unit) => stockZone(unit.stock) === zone);
      if (resident) feedSound(resident.stock);
      for (const unit of liveUnits) if (unit.state === "hungry" && stockZone(unit.stock) === zone) world.current?.animalReact(unit.id, null);
      world.current?.farmerAction("harvest");
      void act({ action: "feed-pen", zone });
    },
    [act, liveUnits],
  );

  /**
   * Sows one bed with the seed on the wheel. The single-tile half of what
   * `onRadialSeed` used to do; the whole-block drop it also did is gone, replaced
   * by holding Use and walking the row, so a bed is only ever sown by a farmer
   * standing on it.
   *
   * If this exact bed was just tilled and that request has not answered yet, the
   * request waits for it (see `pendingSoilPlacements`) but the seed shows at once. Ignored either way: a refusal
   * there leaves the tile bedless, which `assignSoilSlot` already handles.
   */
  const onSowTile = useCallback(
    (tx: number, ty: number, stock: StackAcresCrop) => {
      // The seed shows at once; only the request waits for a bed hoed a moment ago.
      void act({ action: "stock", stock, tx, ty }, { after: pendingSoilPlacements.current.get(`${tx},${ty}`) });
    },
    [act],
  );

  const openPenFeed = useCallback(
    (zone: ZoneId, at: TapPoint) => {
      const residents = liveUnits.filter((unit) => stockZone(unit.stock) === zone);
      if (residents.length === 0) return;
      if (!residents.some((unit) => unit.state === "hungry")) {
        world.current?.floatAt(at, "Nobody here is hungry.", "deny");
        return;
      }
      // Hens and cattle eat off the shelf before the Feed Sack (lib/stackacres/feeding.ts).
      const canEatShelf = residents.some(
        (unit) => unit.state === "hungry" && shelfFeedFor(unit.stock, processing.inventory) > 0,
      );
      if (feed < 1 && !canEatShelf) {
        refusedSound();
        world.current?.floatAt(at, "No feed left in the barn.", "deny");
        return;
      }
      // Sent on the press. It used to float a scoop to be dragged into the
      // trough; the farmer is standing at the trough by the time this fires now,
      // so the walk IS the gesture and a second one on top of it is just delay.
      feedPen(zone);
    },
    [feed, feedPen, liveUnits, processing.inventory],
  );

  /**
   * A belt slot was pressed (`StackAcresToolbelt`). One slot is always held, so
   * pressing the held one again is a no-op rather than putting it down -- there
   * is no "nothing in hand" state to drop back to, and `hand` already is that
   * state. The seed pouch's own second press opens its wheel instead, which the
   * belt handles before it ever calls this.
   */
  const pickBeltTool = useCallback((next: BeltTool) => {
    toolSound();
    setError(null);
    setSeedWheelOpen(false);
    setBagOpen(false);
    setKitOpen(false);
    // Putting the hoe down forgets whichever bed it had asked about lifting, so
    // the question never outlives the tool that asked it. Picking any tool sets
    // the hoe back to digging: lifting is only ever on while it is chosen.
    setArmedLift(null);
    setHoeLifting(false);
    setBelt(next);
  }, []);

  /** A second press on the held Hoe: switch it between digging and lifting beds. */
  const toggleHoeLift = useCallback(() => {
    toolSound();
    setError(null);
    setArmedLift(null);
    setHoeLifting(!hoeLifting);
    setLastCollect({
      text: hoeLifting ? "The hoe digs again." : "The hoe now lifts beds. Press Use twice on an empty bed to lift it.",
      nonce: Date.now(),
    });
  }, [hoeLifting]);

  /** A number key, counted along the belt. Pressing the held one again is the slot's second press. */
  const onToolKey = useCallback(
    (slot: number) => {
      const next = [...BELT_TOOLS, ...WATER_TOOLS][slot - 1];
      if (!next || (next === "rod" && !nearWater)) return;
      const openWheel = next === "seeds" && (pinned === "seeds" || !seed);
      if (next !== pinned) pickBeltTool(next);
      else if (next === "hoe") return toggleHoeLift();
      if (openWheel) setSeedWheelOpen(true);
      else setLastCollect({ text: BELT_TOOL_DEFS[next].label, nonce: Date.now() });
    },
    [nearWater, pinned, seed, pickBeltTool, toggleHoeLift],
  );

  /** Scythe or Mower, from the picker beside the Mow key or the shop. */
  const pickCutter = useCallback((next: StackAcresCutter) => {
    toolSound();
    setPickedCutter(next);
  }, []);

  // Remembered on this device only. Which blade swings is client-side
  // scenery, so there is nothing for the server to keep.
  useEffect(() => {
    if (!pickedCutter) return;
    try {
      window.localStorage.setItem("sa-cutter", pickedCutter);
    } catch {
      // Storage blocked. The pick still holds for this visit.
    }
  }, [pickedCutter]);

  /** A finger landed on a district's fenced ground and hit nothing. That is
   *  "I want something HERE", answered where the finger is. */
  const onWorldGroundTap = useCallback(
    (zone: ZoneId, at: TapPoint) => {
      setPlace(zone);
      // A pen's ground is for feeding what lives there, not for building.
      // Stocking a pen is in the side panel.
      if (PEN_ZONE_IDS.includes(zone)) {
        openPenFeed(zone, at);
        return;
      }
      // Anywhere else, a tap on bare ground is just somewhere to stand. It used
      // to open the seed ring here; the belt replaced that, and the map only
      // routes a pen's ground to this callback now (scene.ts's `fire`), so the
      // branch above is the whole of it.
    },
    [openPenFeed],
  );

  /** A finger landed on the barn -- Ray's Supply Store's entryway. Nothing
   *  goes to the server. (Ray's own gift dialogue no longer shortcuts here;
   *  the barn is the only door to the store for now.) */
  const onWorldBarnTap = useCallback(() => {
    panelSound();
    setShowStore(true);
  }, []);

  /** A finger landed on Cora at the city market. Nothing goes to the server. */
  const onWorldSeedSellerTap = useCallback(() => {
    panelSound();
    setShowSeedSeller(true);
  }, []);

  /** A finger landed on one of the City's buyers. Nothing goes to the server. */
  const onWorldTownBuyerTap = useCallback((buyer: TownBuyerId) => {
    panelSound();
    setTownBuyer(buyer);
  }, []);

  /** A finger landed on the Market's owner or one of his men. Nothing goes to the server until a payment is picked. */
  const onWorldMarketOwnerTap = useCallback(() => {
    panelSound();
    setOwnerOpen(true);
  }, []);

  /** What townsfolk can react to when the farmer stops them (lib/stackacres/talk/). Read fresh on every tap. */
  const talkSituation = useCallback(
    (npc: string): TalkSituation => {
      const known = isNpcId(npc) ? npc : null;
      const view = known ? friendship[known] : null;
      const wanted = known ? (Object.keys(processing.inventory) as MachineItemId[]).filter((item) => isGiftableItem(item) && (processing.inventory[item] ?? 0) > 0).length : 0;
      return {
        rainy,
        revival,
        fitness: levelForXp(skills.fitness),
        community,
        holding: processing.inventory,
        points: view?.points ?? 0,
        giftedToday: view?.giftedToday ?? false,
        wanted,
      };
    },
    [friendship, processing.inventory, rainy, revival, community, skills.fitness],
  );

  /** A townsperson spoke to the farmer: their card joins the dock, replacing their last one. */
  const onWorldTownTalk = useCallback((talk: TownTalk) => {
    const now = Date.now();
    setTownTalk((prev) =>
      [
        ...prev.filter((t) => t.name !== talk.name),
        { name: talk.name, text: talk.text, at: now, until: now + Math.max(talk.ms, readMs(talk.text)) },
      ].slice(-DOCK_MAX),
    );
  }, []);
  const onWorldTownChoices = useCallback((open: TownTalkChoices | null) => setTownChoices(open), []);
  /** "Give a gift" on someone's card: the same picker Beara's tap opens, with no opening line of its own. */
  const onWorldGiftTo = useCallback((npc: NpcId) => {
    setTownChoices(null);
    setGiftDialogue({ npc, phase: "greeting", line: giftGreeting(npc, Math.random()) });
  }, []);

  // Cards that close themselves go once they have been read: Ray's word, and the townsfolk's, though not the line
  // of someone the farmer is still talking with.
  useEffect(() => {
    const ends = [...townTalk.map((t) => t.until), ...(rayLine ? [rayLine.nonce + readMs(rayLine.text)] : [])];
    if (ends.length === 0) return;
    const timer = window.setTimeout(() => {
      const now = Date.now();
      setTownTalk((prev) => prev.filter((t) => t.until > now || t.name === townChoices?.name));
      setRayLine((prev) => (prev && prev.nonce + readMs(prev.text) > now ? prev : null));
    }, Math.max(0, Math.min(...ends) - Date.now()) + 50);
    return () => window.clearTimeout(timer);
  }, [townTalk, rayLine, townChoices]);

  const dockCards = useMemo(() => {
    const cards: { at: number; card: DockCard }[] = [];
    if (rayLine) {
      cards.push({
        at: rayLine.nonce,
        card: {
          key: `ray-${rayLine.nonce}`,
          who: "ray",
          name: "Ray",
          line: rayLine.text,
          gesture: rayMoodGesture(rayLine.mood, rayLine.nonce),
          choices: [{ label: "Give a gift", pick: () => { setRayLine(null); onWorldGiftTo("ray"); } }],
          onClose: () => setRayLine(null),
        },
      });
    }
    const card = (name: string, line: string): DockCard => ({
      key: `town-${name}`,
      who: isSpeaker(name) ? name : undefined,
      name: nameOfPerson(name).split(",")[0],
      line,
      choices: townChoices?.name === name ? townChoices.choices : undefined,
      onClose: () => {
        setTownTalk((prev) => prev.filter((t) => t.name !== name));
        if (townChoices?.name === name) setTownChoices(null);
      },
    });
    for (const t of townTalk) cards.push({ at: t.at, card: card(t.name, t.text) });
    // Stopped someone who has not said anything yet: their card, with what he can say.
    if (townChoices && !townTalk.some((t) => t.name === townChoices.name)) {
      cards.push({ at: Number.MAX_SAFE_INTEGER, card: card(townChoices.name, "") });
    }
    return cards.sort((a, b) => a.at - b.at).map((c) => c.card);
  }, [rayLine, townTalk, townChoices, onWorldGiftTo]);

  /** A finger landed on the truck: load at the Homestead, or inspect its unloading in Town Square. */
  const onWorldSupplyBusTap = useCallback((area: "homestead" | "city") => {
    panelSound();
    setBusOpen(area);
  }, []);

  /** A finger landed on the signpost, the Town Board's entryway now that
   *  the places list is gone. Same shape as `onWorldBarnTap`. */
  const onWorldSignpostTap = useCallback(() => {
    panelSound();
    setShowContracts(true);
  }, []);

  /** A finger landed on the Workshop building. Same shape
   *  as `onWorldBarnTap`. */
  const onWorldWorkshopTap = useCallback(() => {
    panelSound();
    // Once there is a Mill, the windmill opens the Mill on its own: the everyday wheat-to-flour job without
    // the whole Workshop sheet. The Workshop is a button away on that card.
    if (millMachine) setShowMill(true);
    else setShowWorkshop(true);
  }, [millMachine]);

  /** Fills the watering can. Tapping the yard's well does this, and so does
   *  the ring on a well the player dug. */
  const onWorldWellTap = useCallback(
    (at: TapPoint) => {
      if (water >= canCapacity) {
        world.current?.floatAt(at, "Your watering can is already full.", "deny");
        return;
      }
      waterSound();
      world.current?.floatAt(at, `+${canCapacity - water} water`, "gain", "ico-water");
      void act({ action: "draw-water" });
    },
    [act, water, canCapacity],
  );

  /**
   * A fish has taken the line. The map has already played the cast out and has
   * the farmer locked on the dock with a bent rod (scene.ts's `beginCast`);
   * this opens the gauge over it, which is the part that can be missed.
   *
   * Only landing one sends `catch-fish`. Either way the outcome goes back to
   * the map through `endFishingCast` so the farmer acts it out -- the gauge is
   * its own Phaser scene and cannot reach him itself.
   *
   * The species here is DIFFICULTY ONLY, rolled locally from the odds the
   * cast's own distance gives, to pick how hard the fight is; the fish this
   * cast actually lands is the server's roll inside `catch-fish`, so the
   * gauge's copy stays species-free.
   *
   * A landed fish is shown once both the answer is in and the gauge has
   * closed, the way Stardew waits for its fishing bar to go before the fish
   * comes out of the water: it jumps into the farmer's hands and he holds it
   * up with "+1 Trout" over it (`revealCatch`).
   */
  const onWorldFishHooked = useCallback(
    (at: TapPoint, castPower: number) => {
      tapAnchor.current = at;
      // Checked before the fight, so a tired player is never made to land a
      // fish the server would refuse. The server checks again on `catch-fish`.
      if (energyAt(energy, new Date()) < drainedEnergy(FISHING_CAST_ENERGY, levelForXp(skills.fitness))) {
        world.current?.endFishingCast("escaped");
        refusedSound();
        world.current?.floatAt(at, TOO_TIRED_TO_FISH, "deny");
        return;
      }
      panelSound();
      let landing: Promise<unknown> | null = null;
      world.current?.startFishingGauge({
        species: rollGaugeDifficulty(castTier(castPower)),
        title: "Something's on the line!",
        landedHint: "Reeling it in...",
        fishingLevel: levelForXp(skills.fishing),
        onLanded: () => {
          world.current?.endFishingCast("landed");
          landedFish.current = null;
          // Read at the moment of landing so a toggle flipped mid-fight counts.
          landing = act({ action: "catch-fish", bait: baitOnHook.current, cast: castPower });
        },
        onEscaped: () => {
          world.current?.endFishingCast("escaped");
          // No catch, no cost: the line just went slack. Said out at the
          // bobber, where the player was already looking.
          world.current?.floatAt(at, "It got away.", "deny");
        },
        // After a landed fight, the reveal. Otherwise a no-op after the
        // escape above, and the thing that saves the player from a farmer
        // stuck mid-fight when there was no gauge to fight on:
        // `startFishingGauge` answers a missing map with `onClosed` alone,
        // and the cast is still holding input at that point.
        onClosed: () => {
          if (!landing) {
            world.current?.endFishingCast("escaped");
            return;
          }
          // `act` never rejects. A refusal or a lost connection leaves no
          // fish, and the line comes in empty.
          void landing.then(() => {
            const species = landedFish.current;
            landedFish.current = null;
            if (!mounted.current) return;
            if (!species) {
              world.current?.revealCatch(null);
              return;
            }
            setLastCollect({ text: `Caught ${machineItemLabel(species, 1)}!`, nonce: Date.now() });
            world.current?.revealCatch({ species, noun: machineItemNoun(species, 1) });
          });
        },
      });
    },
    [act, energy, skills.fishing, skills.fitness],
  );

  /**
   * A finger landed on the built Greenhouse (lib/stackacres/greenhouse.ts).
   * Opens its panel: the beds inside.
   */
  const onWorldGreenhouseTap = useCallback(() => {
    panelSound();
    setShowGreenhouse(true);
  }, []);

  /** Closes the Greenhouse panel, sound first, the same shape
   *  `onWorldBarnTap`'s own modal takes on the way out. */
  const closeGreenhouse = useCallback(() => {
    panelSound();
    setShowGreenhouse(false);
  }, []);

  const onSowGreenhouse = useCallback(
    (stock: StackAcresStock) => {
      sowSound();
      void act({ action: "stock", stock, inGreenhouse: true });
    },
    [act],
  );

  const onCollectGreenhouse = useCallback(
    (unitId: string) => {
      // Six slots side by side in one panel: the same press-down-the-list
      // burst `onCollect` batches for, for the same reason.
      const unit = unitsRef.current.find((candidate) => candidate.id === unitId);
      if (unit) collectSound(unit.stock);
      tapBatched("collect", unitId);
    },
    [tapBatched],
  );

  /** Waters one housed crop from the can. The map does not draw what grows
   *  under glass, so the panel's Water button is the only way to it. Batched
   *  like the can on the map, so a run down the slots is one request. */
  const onWaterGreenhouse = useCallback(
    (unitId: string) => {
      waterSound();
      tapBatched("water", unitId);
    },
    [tapBatched],
  );

  /**
   * A finger landed on one of the three hidden discovery spots. The scene has
   * already fired its own local, optimistic `secretDiscoveryPuff` by the time
   * this callback runs (see stackacres-scene.ts's own dispatch) -- all this
   * does is call the server and, on the response, layer the second,
   * celebratory beat if it actually found something (see the `discovery`
   * handling in `act`'s own response branch above).
   */
  const onWorldSecretZoneTap = useCallback(
    (zoneId: HiddenZoneId, at: TapPoint) => {
      tapAnchor.current = at;
      if (inFlight.current.has("tap-secret-zone")) return;
      void act({ action: "tap-secret-zone", zoneId });
    },
    [act],
  );

  /**
   * A finger landed on one of a quest's own named spots. Unlike a hidden
   * zone there is nothing to discover here, so there is no local puff or
   * `discovery` response to layer on -- the server's own `story` slice in
   * the response is all that moves.
   */
  const onWorldQuestPlaceTap = useCallback(
    (placeId: QuestPlaceId, at: TapPoint) => {
      tapAnchor.current = at;
      if (inFlight.current.has("reach-quest-place")) return;
      void act({ action: "reach-quest-place", placeId });
    },
    [act],
  );

  /**
   * A finger landed on land nobody has cleared. There is nothing standing
   * there to act on, so this is a question rather than an action: what is
   * under the growth, what it costs, and what is still in the way.
   *
   * A full modal rather than the radial menu the fenced ground gets, and
   * deliberately: the seed menu is a fast, repeatable choice between things
   * you already understand, and this is a permanent purchase with conditions
   * on it. It is worth stopping for.
   */
  /**
   * The town board's two actions, handed down as promises rather than as
   * fire-and-forget calls: the sheet debits its own shelf before either goes
   * out and has to know whether to put it back. See `act`'s own doc for why
   * it answers at all.
   */
  const onSettleContract = useCallback(
    () => act({ action: "fulfill-contract" }),
    [act],
  );

  const onRequestContract = useCallback(
    () => act({ action: "request-contract" }),
    [act],
  );

  const onPassContract = useCallback(
    () => act({ action: "pass-contract" }),
    [act],
  );

  /**
   * A tap on one of the Gym's stations. Refused here, in words, while the Gym is still a fixer-upper or the station
   * has nothing left to teach; the server checks all of it again. A session itself is the server's answer.
   */
  const onWorldGymTap = useCallback(
    (station: GymStationId, at: TapPoint) => {
      const block = workOutBlock({
        station,
        gymStage: revival.gym,
        level: levelForXp(skills.fitness),
        energy: energyAt(energy, new Date()),
      });
      if (block) {
        refusedSound();
        world.current?.floatAt(at, workOutBlockMessage(station, block), "hint");
        return;
      }
      tapAnchor.current = at;
      void act({ action: "work-out", station });
    },
    [act, energy, revival.gym, skills.fitness],
  );

  /** A City building that stands for a Town Revival institution was tapped: its repair sheet. */
  const onWorldRevivalTap = useCallback((institution: InstitutionId) => {
    panelSound();
    setRevivalOpen(institution);
  }, []);

  /**
   * The Workshop's actions, adapted from `act`'s fixed `ContractActionResult`
   * shape: `lastProcessing` is where the
   * answer's own "what this call just did" lands, taken once, right after
   * the call that set it. Cleared first so a stale delta from an earlier
   * call can never be read as this one's.
   */
  const workshopAct = useCallback(
    async (body: Action): Promise<WorkshopActionResult> => {
      takeProcessingDelta();
      const result = await act(body);
      if (!result.ok) return { ok: false, message: result.message };
      const delta = takeProcessingDelta();
      // The server names a chapter food only the first time it's made.
      const goal = delta?.work?.goal ?? delta?.processed?.goal;
      const finished = goal ? chapterMadeBy(goal) : null;
      if (finished) {
        setChapterCard(finished);
        townFavorSound();
        world.current?.emote("farmer", "sparkle");
      }
      return { ok: true, work: delta?.work, processed: delta?.processed, sold: delta?.sold };
    },
    [act, takeProcessingDelta],
  );
  const onPlaceMachine = useCallback(
    async (kind: MachineKind) => {
      const result = await workshopAct({ action: "place-machine", kind });
      // Only once the server has said yes, so a refused build never celebrates.
      const finished = result.ok ? chapterFinishedBy(kind, new Set([...builtKindsRef.current, kind])) : null;
      if (finished) {
        setChapterCard(finished);
        townFavorSound();
        world.current?.emote("farmer", "sparkle");
      }
      return result;
    },
    [workshopAct],
  );
  const onProcessRecipe = useCallback(
    (recipe: RecipeId, batches = 1) =>
      workshopAct(batches > 1 ? { action: "process", recipe, batches } : { action: "process", recipe }),
    [workshopAct],
  );
  const onWork = useCallback(() => workshopAct({ action: "work" }), [workshopAct]);
  const onUpgradeAxe = useCallback(
    (pay: AxePayment) => {
      buySound();
      return workshopAct({ action: "upgrade-axe", pay });
    },
    [workshopAct],
  );
  const onSell = useCallback(
    (buyer: TownBuyerId, item: MachineItemId, quantity: number) => {
      sellSound();
      return workshopAct({ action: "sell", buyer, item, quantity });
    },
    [workshopAct],
  );
  /** Hank's sale barn: a feeder pig or calf is a one-cycle lease, and shipping sells every ready one. */
  const onBuyFeeder = useCallback(
    (stock: StackAcresMarketLivestock) => {
      buySound();
      return act({ action: "stock", stock });
    },
    [act],
  );
  const onShipLivestock = useCallback(() => {
    sellSound();
    return act({ action: "ship-livestock" });
  }, [act]);

  /** The vat's two actions, same adapter, its own result shape. */
  const vatAct = useCallback(
    async (body: Action): Promise<VatActionResult> => {
      takeProcessingDelta();
      const result = await act(body);
      if (!result.ok) return { ok: false, message: result.message };
      return { ok: true, collected: takeProcessingDelta()?.vatCollected };
    },
    [act, takeProcessingDelta],
  );
  const onCollectVat = useCallback(() => vatAct({ action: "collect-vat" }), [vatAct]);

  /**
   * Tilling a bed straight out of the radial ring, or dragged across N tiles
   * by the soil brush -- see optimistic-actions.ts's `place-soil-tile` case.
   * The bed appears the instant this fires (deterministic: bare ground or
   * occupied is all there is to guess now that a bed is one tile), the same
   * posture `onPlacePipe` below already takes; the toast is flavour on top
   * of that, not a stand-in for a picture that has not arrived yet.
   */
  const onPlaceSoilTile = useCallback(
    (tx: number, ty: number) => {
      const key = `${tx},${ty}`;
      const request = act({ action: "place-soil-tile", tx, ty });
      // Held only until this exact request settles -- see
      // `pendingSoilPlacements`'s own header -- so `onRadialSeed` can wait
      // out a till it just fired before planting the same bed.
      pendingSoilPlacements.current.set(key, request);
      void request.finally(() => {
        if (pendingSoilPlacements.current.get(key) === request) {
          pendingSoilPlacements.current.delete(key);
        }
      });
    },
    [act],
  );

  /** Removing a purchased bed. Same optimistic posture as `onPlaceSoilTile`
   *  above -- the bed vanishes on the tap, not on the round trip. */
  const onRemoveSoilTile = useCallback(
    (tx: number, ty: number) => {
      buySound();
      void act({ action: "remove-soil-tile", tx, ty });
    },
    [act],
  );

  /**
   * Hold-tap lift, tap-to-drop: relocates the contiguous group of beds
   * touching the lifted tile so it lands on the tapped destination, whatever
   * crop stands on it carried along. Same optimistic posture as
   * `onPlaceSoilTile` above -- the group appears to have moved the instant
   * this fires (deterministic, see optimistic-actions.ts's
   * `move-soil-tile-group` case); a refusal (already a bed there, outside
   * the Crop Fields) rolls back through `act`'s own snapshot restore, the
   * same as every other tile action.
   */
  /**
   * A stroke's sowing, waiting to go out as one request.
   *
   * Holding Use and walking a row works a bed every time the farmer steps onto
   * one, four or five a second. Water and harvest presses already coalesce
   * through `tapBatched` (lib/stackacres/action-batch.ts), which batches by unit
   * id; sowing is by TILE and `stock` takes `tiles`, which that cannot express,
   * so it gets this one.
   *
   * `place-soil-tile` is deliberately not batched at all: it spends a bag of soil
   * per bed and the server has no grouped form, so hoeing a row is still one
   * request per bed.
   */
  const sowRun = useRef<{ stock: StackAcresCrop; tiles: { tx: number; ty: number }[] } | null>(null);
  /** The one timer that closes the run's window. Its own ref, not a field on the
   *  run, so nothing mutates an object the run's own closure already captured. */
  const sowTimer = useRef<number | null>(null);

  const flushSowRun = useCallback(() => {
    const run = sowRun.current;
    sowRun.current = null;
    if (sowTimer.current !== null) {
      window.clearTimeout(sowTimer.current);
      sowTimer.current = null;
    }
    if (!run || run.tiles.length === 0) return;
    // Wait out any bed in this run that was hoed a moment ago and has not come
    // back yet, the same as a single sowing does (see `onSowTile`).
    const waiting = run.tiles
      .map((tile) => pendingSoilPlacements.current.get(`${tile.tx},${tile.ty}`))
      .filter((pending) => pending !== undefined);
    void act(
      run.tiles.length === 1
        ? { action: "stock", stock: run.stock, tx: run.tiles[0].tx, ty: run.tiles[0].ty }
        : { action: "stock", stock: run.stock, tiles: run.tiles },
      { after: waiting.length > 0 ? Promise.allSettled(waiting) : undefined },
    );
  }, [act]);

  useEffect(() => { flushSowRef.current = flushSowRun; }, [flushSowRun]);

  /** Adds one bed to the sowing run, flushing first if the crop changed mid-row. */
  const queueSow = useCallback(
    (stock: StackAcresCrop, tx: number, ty: number) => {
      if (sowRun.current && sowRun.current.stock !== stock) flushSowRun();
      const tiles = sowRun.current?.tiles ?? [];
      const already = tiles.some((tile) => tile.tx === tx && tile.ty === ty);
      sowRun.current = { stock, tiles: already ? tiles : [...tiles, { tx, ty }] };
      if (sowTimer.current === null) {
        sowTimer.current = window.setTimeout(() => {
          sowTimer.current = null;
          flushSowRun();
        }, ACTION_BATCH_WINDOW_MS);
      }
    },
    [flushSowRun],
  );

  /** A better hoe's row: one request for the whole row, each bed held like a single till is. */
  const onPlaceSoilRow = useCallback(
    (tiles: { tx: number; ty: number }[]) => {
      const request = act({ action: "place-soil-tile", tx: tiles[0].tx, ty: tiles[0].ty, tiles });
      for (const tile of tiles) {
        const key = `${tile.tx},${tile.ty}`;
        pendingSoilPlacements.current.set(key, request);
        void request.finally(() => {
          if (pendingSoilPlacements.current.get(key) === request) pendingSoilPlacements.current.delete(key);
        });
      }
    },
    [act],
  );

  /** A better hoe's row, sown: the row sown in one request, after any of its beds still being hoed. */
  const onSowRow = useCallback(
    (stock: StackAcresCrop, tiles: { tx: number; ty: number }[]) => {
      flushSowRun();
      const waiting = tiles
        .map((tile) => pendingSoilPlacements.current.get(`${tile.tx},${tile.ty}`))
        .filter((pending) => pending !== undefined);
      void act({ action: "stock", stock, tiles }, { after: waiting.length > 0 ? Promise.allSettled(waiting) : undefined });
    },
    [act, flushSowRun],
  );


  /**
   * The farmer is standing on a square with a belt tool in hand: he walked to a
   * tapped one and arrived, or the Use key fired on the one under his feet.
   *
   * This is the whole of watering, sowing, hoeing and picking now. It replaced
   * two flows: the tap-then-drag-a-token gesture (a second on its own before
   * anything was even sent) and the seed ring on bare ground. The action is
   * resolved off the held tool by `resolveBeltAction`, which is pure and tested,
   * so this only has to send it and give it a voice.
   *
   * A stroke (Use held while walking a row) stays silent on a refusal: one
   * floated line per bed walked over would bury the map in text. A single press
   * says why, the same as a tap always has.
   */
  /** What the belt needs to read a square: the target at a tile, and what the farmer holds. */
  const beltView = useCallback(() => {
    const targetFor = (tile: { tx: number; ty: number } | null, on: StackAcresUnitSnapshot | null): BeltTarget => ({
      unit: on,
      tile,
      bedded: tile ? hasSoilTile(soilMapForTiles, tile.tx, tile.ty) : false,
      armed: Boolean(tile && armedLift && armedLift.tx === tile.tx && armedLift.ty === tile.ty),
      fenced: tile ? fencedSquares.has(soilSquareFenceKey(tile)) : false,
      sprinkler: tile ? sprinklerAt.get(sprinklerKey(tile.tx, tile.ty)) ?? null : null,
      pathed: tile ? pathAt.has(soilSquareFenceKey(tile)) : false,
      gate: tile ? acreGateAtSoilTile(tile, ownedAcres) : undefined,
    });
    const beltContext: BeltContext = {
      water,
      feed,
      shelfFeed: processing.inventory,
      gold,
      nowMs,
      seed,
      seedsHeld: seed ? seedStock[seed] ?? 0 : 0,
      wood: processing.inventory.wood ?? 0,
      stone: processing.inventory.stone ?? 0,
      sprinklerKind,
      hoeLifts,
      careDay: barnToday,
    };
    return { targetFor, beltContext };
  }, [armedLift, fencedSquares, sprinklerAt, pathAt, ownedAcres, soilMapForTiles, water, feed, processing.inventory, gold, nowMs, seed, seedStock, sprinklerKind, hoeLifts, barnToday]);

  /**
   * What the Smart Action key will do, from what the map says is in front of him. The map only
   * reports when his tile, his facing or an action changes; this re-reads the farm (water, seeds,
   * crops) against that, and costs a handful of comparisons.
   */
  const { smart, live } = useMemo(() => {
    if (!front) return { smart: NO_PLAN, live: new Set<BeltTool>() as ReadonlySet<BeltTool> };
    const { targetFor, beltContext } = beltView();
    const on = front.square.unitId ? liveUnits.find((candidate) => candidate.id === front.square.unitId) ?? null : null;
    const soil = targetFor(front.square.tile, on);
    return {
      smart: resolveSmartAction({ world: front.world, soil, ctx: beltContext, pinned, nearWater }),
      live: liveTools(soil, beltContext, nearWater),
    };
  }, [front, beltView, liveUnits, pinned, nearWater]);
  /** The belt tool at work this moment: the one the plan names, else the one he pinned. */
  const belt: BeltTool = smart.tool ?? pinned;

  /**
   * The row a better hoe, a better can (or the seed pouch) would work from the square in front of him: each
   * bed the belt would till, plant or water, in a line, up to what the best one reaches. Null when there is no
   * better tool, no square, or the belt is holding something else. A single bed is a run of one.
   *
   * A hoe or the pouch stops at the first bed it can't work. A can waters the thirsty ones and walks past a
   * bed that's already wet, so a row with a gap in it still gets poured.
   */
  const rowRunFor = useCallback(
    (tile: { tx: number; ty: number } | null, facing: Facing | undefined, tool: BeltTool = belt) => {
      if ((tool !== "hoe" && tool !== "seeds" && tool !== "can") || !tile || !facing) return null;
      const reach = tool === "can" ? canRowLength(equipment) : hoeRowLength(equipment);
      if (reach < 2) return null;
      const { targetFor, beltContext } = beltView();
      const want = tool === "hoe" ? "till" : tool === "can" ? "water" : "plant";
      let left = tool === "can" ? beltContext.water : beltContext.seedsHeld;
      const works = (next: { tx: number; ty: number }): boolean => {
        if (want !== "till" && left < 1) return false;
        const slot = soilSlotForTile(soilMapForTiles, next.tx, next.ty);
        const on = slot === null ? null : liveUnits.find((candidate) => candidate.soilSlot === slot) ?? null;
        if (resolveBeltAction(tool, targetFor(next, on), beltContext).kind !== want) return false;
        left -= 1;
        return true;
      };
      const ahead = tilesAhead(tile, facing, reach);
      const run = want === "water" ? ahead.filter(works) : workableRun(ahead, works);
      return { want, run } as const;
    },
    [equipment, belt, beltView, soilMapForTiles, liveUnits],
  );

  const [workPreview, setWorkPreview] = useState<readonly { tx: number; ty: number }[]>([]);
  /** The Use key has been held still: show the squares a release will work, or clear them. */
  const onUseCharge = useCallback(
    (square: UseSquare | null) => {
      const found = square ? rowRunFor(square.tile, square.facing) : null;
      setWorkPreview(found && found.run.length > 0 ? found.run : []);
    },
    [rowRunFor],
  );

  const onUseSquare = useCallback(
    (square: UseSquare) => {
      const unit = square.unitId ? liveUnits.find((candidate) => candidate.id === square.unitId) ?? null : null;
      const { targetFor, beltContext } = beltView();
      const soil = targetFor(square.tile, unit);
      // Decided from this very square rather than last render's, so a stroke across a row picks the right job at every step.
      const plan = resolveSmartAction({ world: square.world ?? null, soil, ctx: beltContext, pinned, nearWater });
      if (plan.world) {
        // A person, counter, tree, rock or bush: the map's own tap path, with its own energy check and swing. A stroke never reaches for one.
        if (!square.stroke) world.current?.useFront();
        return;
      }
      const tool = square.picked && locksClicks(pinned) ? pinned : plan.tool ?? pinned;
      const action = resolveBeltAction(tool, soil, beltContext);
      // Held and let go over a row a better hoe or can reaches, the whole row is worked; a plain press is one bed.
      const found = square.row ? rowRunFor(square.tile, square.facing, tool) : null;
      if (found && found.run.length > (found.want === "water" ? 0 : 1)) {
        const { want, run } = found;
        if (armedLift) setArmedLift(null);
        tapAnchor.current = square.at;
        if (want === "water") {
          const ids = run.flatMap((next) => {
            const slot = soilSlotForTile(soilMapForTiles, next.tx, next.ty);
            const on = slot === null ? null : liveUnits.find((candidate) => candidate.soilSlot === slot) ?? null;
            return on ? [on.id] : [];
          });
          const body = actionForUnits("water", ids);
          if (body) {
            world.current?.rowImpact(run, "water");
            void act(body);
          }
          return;
        }
        world.current?.farmerAction(want === "till" ? "hoe" : "plant", square.at);
        world.current?.rowImpact(run, want === "till" ? "hoe" : "plant");
        if (want === "till") {
          window.setTimeout(hoeSound, HOE_STRIKE_MS);
          onPlaceSoilRow(run);
        } else if (seed) {
          sowSound();
          onSowRow(seed, run);
        }
        return;
      }
      // Anything that is not the second half of a lift disarms it, so an armed
      // bed never sits waiting through a walk across the farm.
      if (action.kind !== "arm-lift" && action.kind !== "lift" && action.kind !== "arm-unfence" && action.kind !== "unfence" && action.kind !== "arm-unsprinkler" && action.kind !== "unsprinkler" && action.kind !== "arm-unpath" && action.kind !== "unpath" && armedLift) {
        setArmedLift(null);
      }
      if (action.kind === "idle") return;
      if (action.kind === "arm-lift" || action.kind === "arm-unfence" || action.kind === "arm-unsprinkler" || action.kind === "arm-unpath") {
        if (square.stroke) return;
        setArmedLift({ tx: action.tx, ty: action.ty });
        world.current?.floatAt(square.at, action.reason, "deny");
        return;
      }
      if (action.kind === "deed") {
        // A stroke walking a row into unowned ground asks once, on a press, not on every square.
        if (square.stroke) return;
        acreDeed.open(action.acreId);
        return;
      }
      // Nothing to do here: the key is already away, so a press that still lands says nothing.
      if (action.kind === "nothing") return;
      // Act it out where he stands, before the request goes anywhere: the
      // optimistic patch inside `act` lands in the same tick, so the swing and
      // the change on the ground are one beat rather than two.
      const animation = beltAnimation(action);
      if (animation) world.current?.farmerAction(animation, square.at);
      tapAnchor.current = square.at;
      // A stroke crosses four or five beds a second, so the tool's sound plays
      // once at the top of a run rather than once per bed; the continuous swing
      // animation carries the rest. No run gathering means this is the first bed.
      const voice = !square.stroke || sowRun.current === null;
      switch (action.kind) {
        case "water":
          // The splash is the scene's, on the frame the can tips (farmerAction above).
          // `tapBatched` sends the first press straight away and folds anything
          // within the window behind it into one plural request, so a lone crop
          // never pays for a batch it is not part of.
          tapBatched("water", action.unitId);
          return;
        case "collect": {
          // Already on its way: a second pull would play for nothing.
          if (unitsBeingCollected(inFlight.current).has(action.unitId)) return;
          const picked = liveUnits.find((candidate) => candidate.id === action.unitId);
          if (picked) collectSound(picked.stock);
          const combo = nextCombo(pickCombo.current, Date.now());
          pickCombo.current = combo;
          const comboText = comboLabel(combo.count);
          if (comboText) {
            comboSound(combo.count);
            world.current?.floatAt(square.at, comboText, "gain");
          }
          world.current?.pullCrop(action.unitId);
          // NOT batched, even mid-stroke: the Critical Harvest Cascade chains off
          // THIS request's own settled result, and a batched send has no promise
          // to hand back to the press that joined it. Its own intent names this
          // crop, so a harvest already in the air never blocks it.
          void act({ action: "collect", unitIds: [action.unitId] }).then((result) => {
            if (result.ok && picked) void triggerCascade(action.unitId, picked.stock);
            else lastHarvests.current.delete(action.unitId);
          });
          return;
        }
        case "replant": {
          const picked = liveUnits.find((candidate) => candidate.id === action.unitId);
          if (picked) collectSound(picked.stock);
          world.current?.pullCrop(action.unitId);
          void act({ action: "replant", unitId: action.unitId }).then((result) => {
            if (!result.ok) setError(result.message ?? "That crop could not be replanted.");
          });
          return;
        }
        case "feed": {
          const zone = unit ? stockZone(unit.stock) : null;
          if (zone && PEN_ZONE_IDS.includes(zone)) {
            feedPen(zone);
            return;
          }
          if (unit) feedSound(unit.stock);
          world.current?.animalReact(action.unitId, null);
          void act({ action: "feed", unitId: action.unitId });
          return;
        }
        case "tend":
          if (unit) tendSound(unit.stock);
          onTendAnimal(action.unitId);
          return;
        case "clear":
          muckSound();
          void act({ action: "clear", unitId: action.unitId });
          return;
        case "till":
          // On the blade's strike, the same beat the scene drops the clod on.
          if (voice) window.setTimeout(hoeSound, HOE_STRIKE_MS);
          onPlaceSoilTile(action.tx, action.ty);
          return;
        case "lift":
          setArmedLift(null);
          onRemoveSoilTile(action.tx, action.ty);
          return;
        case "plant":
          if (voice) sowSound();
          if (square.stroke) {
            queueSow(action.stock, action.tx, action.ty);
            return;
          }
          onSowTile(action.tx, action.ty, action.stock);
          return;
        case "fence": {
          if (voice) buySound();
          const { mx, my } = soilToMapTile(action.tx, action.ty);
          void act({ action: "place-fence", tx: mx, ty: my });
          return;
        }
        case "unfence": {
          setArmedLift(null);
          const { mx, my } = soilToMapTile(action.tx, action.ty);
          void act({ action: "remove-fence", tx: mx, ty: my });
          return;
        }
        case "sprinkler":
          if (voice) buySound();
          void act({ action: "place-sprinkler", tx: action.tx, ty: action.ty, kind: action.sprinklerKind });
          return;
        case "unsprinkler":
          setArmedLift(null);
          void act({ action: "remove-sprinkler", tx: action.tx, ty: action.ty });
          return;
        case "path": {
          if (voice) buySound();
          const { mx, my } = soilToMapTile(action.tx, action.ty);
          void act({ action: "place-path", tx: mx, ty: my });
          return;
        }
        case "unpath": {
          setArmedLift(null);
          const { mx, my } = soilToMapTile(action.tx, action.ty);
          void act({ action: "remove-path", tx: mx, ty: my });
          return;
        }
      }
    },
    [act, acreDeed, armedLift, beltView, feedPen, liveUnits, nearWater, onTendAnimal, onPlaceSoilRow, onPlaceSoilTile, onRemoveSoilTile, onSowRow, onSowTile, pinned, queueSow, rowRunFor, seed, soilMapForTiles, tapBatched, triggerCascade],
  );

  const onMoveSoilTileGroup = useCallback(
    (tx: number, ty: number, toTx: number, toTy: number) => {
      buySound();
      void act({ action: "move-soil-tile-group", tx, ty, toTx, toTy });
    },
    [act],
  );


  const districtUnits = useMemo(
    () => liveUnits.filter((unit) => stockZone(unit.stock) === place),
    [liveUnits, place],
  );

  /**
   * The soundscape follows the player: which district they travelled to, and
   * what hour the farm clock says. `timeOfDay` is the music's own, so the two
   * layers can never disagree about whether it is night.
   *
   * Re-read on its own interval rather than derived from `nowMs`: that clock
   * only ticks while something is growing, so a farm sitting idle across 6pm
   * would keep its daylight birds until the player did something.
   */
  // The first read is before any snapshot, so it is the shared clock; the
  // interval below picks up this farm's own offset.
  const [tod, setTod] = useState(() => timeOfDay(gameHourAt(Date.now(), 0)));
  useEffect(() => {
    // A game day is 15 minutes, so the soundscape looks every 5 seconds.
    const timer = window.setInterval(() => setTod(timeOfDay(gameHourNow())), 5_000);
    return () => window.clearInterval(timer);
  }, [gameHourNow]);
  useEffect(() => {
    setAmbiencePlace(tod);
  }, [tod]);
  /**
   * The river bed: a permanent, farm-wide fact (has the Sheep Pens' mud
   * hollow been cleared), not a positional one -- see
   * lib/stackacres/ambience-plan.ts's `riverBedGain` for why it rides the
   * same `sectors` state the map and the shop lock already read, rather than
   * which district the camera happens to be over.
   */
  useEffect(() => {
    if (!hasStarted) return;
    setAmbienceRiverUnlocked(isSectorUnlocked("wallow", sectors));
  }, [hasStarted, sectors]);

  /**
   * Standing in Ox Fields with no cattle should sound like empty ground;
   * standing there with three should sound like you keep cattle. Only the
   * animals in the district being listened to count -- a cow four districts
   * away is not audible from here.
   */
  useEffect(() => {
    const herd = { hen: 0, pig: 0, cattle: 0 };
    for (const unit of districtUnits) {
      // A mucked unit has nothing standing on it to make a noise.
      if (unit.state === "mucked") continue;
      if (unit.stock === "hen" || unit.stock === "pig" || unit.stock === "cattle") {
        herd[unit.stock] += 1;
      }
    }
    setAmbienceHerd(herd);
  }, [districtUnits]);
  /**
   * What Ray's shelf is allowed to look at when it decides which rows are
   * open -- the same four facts the SERVER reads before it takes any Gold
   * (`readShopProgress` in lib/server/stackacres-service.ts), fed through the
   * same pure evaluator. That is the whole reason this is a struct and not
   * four loose props: a greyed-out card and the refusal behind it have to be
   * two renderings of one answer, never two answers.
   */
  const shopProgress = useMemo<StackAcresShopProgress>(
    () => ({ sectors, influence, greenhouseBuilt: greenhouse !== null, cropFieldsUnlocked }),
    [sectors, influence, greenhouse, cropFieldsUnlocked],
  );

  /**
   * What the Journal (lib/stackacres/journal.ts) reads: the chip's line and
   * the sheet behind it come off this one derivation.
   *
   * It reads `liveUnits` rather than `units`, so a crop the optimistic layer
   * has already moved off dry is off the "gone dry" line at the same instant
   * the bed on screen darkens. Nothing here is fetched and nothing is stored.
   */
  // The clock only prompts a request. The server computes and credits all full unpaid hours.
  const retryRentAfter = useRef(0);
  useEffect(() => {
    if (!hasStarted || rentDueMs === null || nowMs < retryRentAfter.current || serverNowMs() < rentDueMs) return;
    retryRentAfter.current = nowMs + 30_000;
    void act({ action: "settle-rent" });
  }, [act, hasStarted, nowMs, rentDueMs, serverNowMs]);

  /**
   * A bus that has left is sent off by asking the server once. The server pays what was loaded (and the bonus on
   * a full one) the one time; the guard here only stops this browser asking again for the same bus.
   */
  const busSentFor = useRef<number | null>(null);
  useEffect(() => {
    if (!supplyBus || !hasStarted) return;
    const left = supplyBus.unsettled || busHasLeft(supplyBus.cycle, clockDay, clockHour);
    if (!left || busSentFor.current === supplyBus.cycle) return;
    busSentFor.current = supplyBus.cycle;
    void act({ action: "settle-supply-bus" });
  }, [supplyBus, hasStarted, clockHour, clockDay, act]);
  /** And says how it went, once, when a bus that was waiting has been sent off. */
  const busWasUnsettled = useRef(false);
  useEffect(() => {
    if (!supplyBus) return;
    if (busWasUnsettled.current && !supplyBus.unsettled && supplyBus.last) {
      const { status, paid } = supplyBus.last;
      setLastCollect({
        text: status === "full" ? `The bus left full. ${paid.toLocaleString()} Gold.` : `The bus left short: ${paid.toLocaleString()} Gold. The town's shelves will run bare.`,
        nonce: Date.now(),
      });
    }
    busWasUnsettled.current = supplyBus.unsettled;
  }, [supplyBus]);
  /** A day that turned over with nothing asked of the server has run off the end of the forecast: read the farm again. */
  useEffect(() => {
    if (!hasStarted || offline || sleepingFrom.current !== null) return;
    if (weatherDay.current !== null && weatherDay.current !== growDay) void refresh();
  }, [growDay, hasStarted, offline, refresh]);
  /** Rain waters the crops as you wake. A farm that was awake at 6 AM asks for it here, once for each set of dry crops. */
  const rainAskedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!rainy || !hasStarted || offline || sleepingFrom.current !== null) return;
    const missed = cropsRainMissed(liveUnits, isOptimisticUnitId);
    if (missed.length === 0) return;
    const asking = `${growDay}:${missed.join(",")}`;
    if (rainAskedFor.current === asking) return;
    rainAskedFor.current = asking;
    void act({ action: "settle-rain" }).then((result) => {
      if (result.ok) return;
      window.setTimeout(() => {
        if (rainAskedFor.current === asking) rainAskedFor.current = null;
      }, RAIN_RETRY_MS);
    });
  }, [rainy, growDay, liveUnits, hasStarted, offline, act]);
  const journalInput = useMemo<JournalInput>(
    () => ({
      gold,
      inventory: processing.inventory,
      built: builtKinds,
      made,
      units: liveUnits,
      contract: processing.contract,
      vat,
      cellar,
      story: storyView,
      farmBoard,
      progress: shopProgress,
      machines: processing.machines,
      woodNodes,
      stoneNodes,
      forageNodes,
      seedStock,
      water,
      nowMs,
      acrePrice: acres.price,
      newFarm: newFarmVisit,
      skills,
      bus: supplyBus ? { view: supplyBus, phase: busPhaseAt(clockDay, clockHour), hour: clockHour } : null,
      market: grocery ? { owned: grocery.owned, loanOwed: grocery.loanOwed, day: clockDay, hour: clockHour } : undefined,
      community,
      revival,
    }),
    [
      gold,
      community,
      revival,
      processing.inventory,
      processing.contract,
      processing.machines,
      builtKinds, made,
      liveUnits,
      vat,
      cellar,
      storyView,
      farmBoard,
      shopProgress,
      woodNodes,
      stoneNodes,
      forageNodes,
      seedStock,
      water,
      nowMs,
      acres.price,
      skills,
      supplyBus,
      grocery,
      clockDay,
      clockHour,
      newFarmVisit,
    ],
  );

  const journal = useMemo(() => journalView(journalInput), [journalInput]);

  /** The Supply Store's Livestock shelf: every livestock kind whose own
   *  district is unlocked, not just whichever one `place` happens to be --
   *  the store is opened from the barn, not from standing in a district, so
   *  it has no single zone of its own the way the signpost drawer's
   *  `buyOptions` above does. A kind whose district is still locked (the
   *  Fold, Ox Fields, until the sector ladder opens them) shows below as a
   *  greyed card instead (`lockedPens`), whose button opens that land's
   *  clearing sheet. */
  const livestockBuyOptions: BuyOption[] = useMemo(
    () =>
      // Sheep and cattle are set down wherever the player likes (lib/stackacres/herd.ts),
      // so their old districts no longer gate them.
      Array.from(new Set(STACKACRES_LIVESTOCK.map(stockZone)))
        .filter((zone) => isSectorUnlocked(zone, sectors) || stocksInZone(zone).some(isHerdStock))
        .flatMap((zone) =>
          buyOptionsForZone(zone, { units: liveUnits, gold, capacity, inventory: processing.inventory }),
        ),
    [sectors, liveUnits, gold, capacity, processing.inventory],
  );
  const lockedPens = useMemo(() => lockedLivestock(sectors), [sectors]);

  /**
   * The crops the seed wheel offers: everything the barn holds seed for, best
   * first, plus whatever is already on the wheel so a pouch that just ran dry
   * still shows what it was sowing rather than emptying itself.
   */
  const seedWheelItems = useMemo<SeedWheelItem[]>(() => {
    const crops = STACKACRES_CROPS.filter((crop) => (seedStock[crop] ?? 0) > 0 || crop === seed);
    return crops.map((crop) => ({
      stock: crop,
      label: STACKACRES_CATALOGUE[crop].label,
      icon: STOCK_ICON[crop],
      qty: seedStock[crop] ?? 0,
    }));
  }, [seed, seedStock]);


  /** Produce in the barn, in catalogue order so the list never reshuffles. */

  /**
   * A finger landed on the Deep Woods' brush. The server decides whose trail he
   * finds (`start-hunt`); the map then plays the hunt against exactly that. With
   * no Hunting Tag in the pack it is always a rabbit's.
   */
  const onWorldThicketTap = useCallback(
    (at: TapPoint) => {
      tapAnchor.current = at;
      // Checked before the request, so a tired player is not sent to the
      // server for a refusal. The server checks again.
      if (energyAt(energy, new Date()) < drainedEnergy(HUNTING_STALK_ENERGY, levelForXp(skills.fitness))) {
        refusedSound();
        world.current?.floatAt(at, TOO_TIRED_TO_HUNT, "deny");
        return;
      }
      void act({ action: "start-hunt", assist: huntAssistRef.current });
    },
    [act, energy, skills.fitness],
  );

  /** Checked before he swings the axe or clears land, so a tired farmer is
   *  told so instead of swinging at nothing. The server checks again. */
  const onWorldMaySwing = useCallback(
    (at: TapPoint) => {
      if (energyAt(energy, new Date()) >= drainedEnergy(AXE_SWING_ENERGY, levelForXp(skills.fitness))) return true;
      refusedSound();
      world.current?.floatAt(at, TOO_TIRED_TO_CHOP, "deny");
      return false;
    },
    [energy, skills.fitness],
  );

  /**
   * The farmer has walked up to one of the Homestead's own trees and is
   * already swinging (the scene plays the swing, and refuses the tap itself
   * when the tree is still growing back). One tap is one swing.
   */
  const onWorldTreeTap = useCallback(
    (nodeId: string, at: TapPoint) => {
      // `act` guesses the swing: the bar, the falling Wood and the float come
      // with the blow, and a quick run of swings queues instead of being dropped.
      tapAnchor.current = at;
      void act({ action: "chop-tree", nodeId });
    },
    [act],
  );

  /**
   * A finger landed on one of the Homestead's forage bushes.
   *
   * Fires the pick straight off, like a swing at a tree, and the optimistic
   * layer adds the energy before the server answers
   * (lib/stackacres/optimistic-actions.ts). A farmer who is already half full
   * isn't hungry, so the bush is left alone.
   */
  const onWorldForageTap = useCallback(
    (nodeId: string, at: TapPoint) => {
      const bush = forageNodes.find((node) => node.nodeId === nodeId);
      // A bare bush says so rather than sending a request the server will
      // only refuse: the picked-over art is already on screen, so a silent
      // no-op would read as a dropped tap.
      if (bush && !bush.ready) {
        world.current?.floatAt(at, "Picked over", "deny");
        return;
      }
      if (forageEnergyGain(energyAt(energy, new Date())) <= 0) {
        world.current?.floatAt(at, "Not hungry", "deny");
        return;
      }
      forageSound();
      void act({ action: "gather-forage", nodeId });
    },
    [act, forageNodes, energy],
  );

  /** A swing at one of the Mine's own boulders. Same split as `onWorldTreeTap`. */
  const onWorldStoneTap = useCallback(
    (nodeId: string, at: TapPoint) => {
      tapAnchor.current = at;
      void act({ action: "mine-stone", nodeId });
    },
    [act],
  );

  /** A swing at something standing on land being cleared. Same split as `onWorldTreeTap`. */
  const onWorldLandTap = useCallback(
    (obstacleId: string, at: TapPoint) => {
      tapAnchor.current = at;
      void act({ action: "work-land", obstacleId });
    },
    [act],
  );

  // stackacres-scene.ts fires onReady synchronously once the scene is built
  // and the camera framed -- before Phaser's own render loop has actually
  // painted that frame to the canvas. Waiting two rAF ticks closes that gap
  // so the loading overlay doesn't drop a beat before the world.
  const onWorldReady = useCallback(() => {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        setWorldReady(true);
        setWorldEpoch((epoch) => epoch + 1);
      }),
    );
  }, []);

  const bootPhase = useMinHoldFade(!loaded || !worldReady, { minMs: 500, fadeMs: 320 });

  // A return from a card table (?lounge=1) puts the farmer inside the Lounge once the world is up.
  useEffect(() => {
    const handle = world.current;
    if (!worldReady || !arriveInLounge.current || !handle) return;
    arriveInLounge.current = false;
    window.history.replaceState(null, "", "/games/stackacres");
    handle.enterLounge().catch((error: unknown) => {
      setError(error instanceof Error ? error.message : "The Lounge didn't open.");
    });
  }, [worldReady]);

  // Callbacks set up once (the pouch claim, a hunt's shot) reach the server through whatever `act` is now.
  useEffect(() => {
    actRef.current = act;
  }, [act]);

  const huntGame = useHuntGame({
    world, act, assist: huntAssist, weapon: bestWeapon(skills), level: levelForXp(skills.hunting),
    toast: (text) => setLastCollect({ text, nonce: Date.now() }),
  });
  useEffect(() => {
    beginHunt.current = huntGame.begin;
    settleHunt.current = huntGame.settle;
  });

  // Today's land upkeep comes out of Gold once the farm is on screen (past Play
  // and the loading board, so the line saying so is seen), instead of standing
  // in the HUD as a bill. Asked once per day per visit; the server takes at
  // most what is held and never twice for the same day.
  // Earl works while the farm is open and on screen: every so often the server
  // is asked to pay his wage if a new day is owed and let him take a pass at the
  // beds. It decides everything; a call too soon after the last does nothing.
  // `act` is a new function on most renders, and every answer renders, so the
  // timer reads it through a ref. Depending on it directly restarted the timer
  // and asked again on every answer, about twice a second.
  const handWorking = hand !== null && hasStarted && bootPhase === "hidden";
  const actForHand = useRef(act);
  useEffect(() => {
    actForHand.current = act;
  }, [act]);
  useEffect(() => {
    if (!handWorking) return;
    const ask = () => {
      if (document.visibilityState === "visible") void actForHand.current({ action: "hand-chores" });
    };
    ask();
    const timer = window.setInterval(ask, HIRED_HAND_CHORES_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [handWorking]);

  const upkeepAskedFor = useRef<string | null>(null);
  const canPayUpkeep = hasStarted && bootPhase === "hidden" && upkeep.due > 0 && gold > 0;
  useEffect(() => {
    if (!canPayUpkeep) return;
    const day = stackacresUpkeepDay(new Date(nowMs));
    if (upkeepAskedFor.current === day) return;
    upkeepAskedFor.current = day;
    void act({ action: "pay-upkeep" });
  }, [canPayUpkeep, nowMs, act]);

  // After every hook above, same position poker-table.tsx gates its own
  // render at. A full replacement, not an overlay -- the farm itself never
  // mounts in portrait, so there is nothing underneath to half-render or to
  // trap a tap on. `useLandscape`'s server snapshot defaults to landscape, so
  // this never flashes on desktop and only ever shows up on a real portrait
  // phone once the client has actually checked.
  if (!landscape) {
    return (
      <main className="game-shell sa-rotate">
        {/* The Homestead itself behind the ask, and a phone tipping onto its side with the
            farmer walking across it once it lands: the picture says it before the words do. */}
        <div className="sa-rotate-ground" aria-hidden="true" />
        <div className="sa-rotate-card" role="status" aria-live="polite">
          <StackAcresLogo variant="stacked" className="sa-rotate-logo" alt="" aria-hidden="true" />
          <div className="sa-rotate-stage" aria-hidden="true">
            <span className="sa-rotate-phone">
              <span className="sa-rotate-screen" />
            </span>
            <span className="sa-rotate-farmer" />
          </div>
          <h1>Turn your phone sideways</h1>
          <p>The farm opens in landscape. Nothing happening? Turn off your phone&apos;s rotation lock.</p>
          <HomeScreenButton className="sa-a2hs-button is-primary" />
        </div>
      </main>
    );
  }

  // Same full-replacement posture as the orientation gate above, and it runs
  // after that check on purpose: a portrait phone sees "turn sideways" first,
  // and the splash's own gesture only needs to happen once the farm can
  // actually render. Data keeps loading underneath it (the fetch effect
  // already ran on mount), so the farm is ready the instant a player taps
  // through rather than waiting on the splash's own fade.
  if (!hasStarted) {
    return (
      <StackAcresPlayScreen
        notice={notice}
        onStart={(fresh) => {
          setNewSlot(fresh);
          setMoviePending(willOpen(fresh));
          setHasStarted(true);
        }}
        onSaveChosen={loadSave}
        willOpen={willOpen}
        profile={playerProfile}
        onProfileSaved={setPlayerProfile}
      />
    );
  }


  const hasAnimals = liveUnits.some((unit) => isLivestock(unit.stock));
  const showFeedPill = feed > 0 || hasAnimals;
  const menuTools = (
    <>
      {showFeedPill && <span title="Feed servings"><StackAcresPixelIcon name="sack" />{feed} feed</span>}
      <span className="sa-water" title="Fill your watering can at the well">
        <StackAcresPixelIcon name="water" />{water}/{canCapacity}<span className="sa-sr"> water</span>
      </span>
      {(barnCards.length > 0 || onHomesteadMap) && (
        <button type="button" data-label={barnCards.length ? "Animals" : "Pets"}
          onClick={() => { panelSound(); setShowFarmMenu(false); setShowBarn(true); }}>
          <Heart size={16} aria-hidden="true" />
          {barnCards.length ? "Animals" : "Pets"}
          {barnWaiting > 0 && <strong>{barnWaiting}</strong>}
        </button>
      )}
      <button type="button" aria-label="Return to home screen" title="Return to home screen"
        onClick={() => { panelSound(); setShowFarmMenu(false); setConfirmLeave(true); }}>
        <Home size={16} aria-hidden="true" /> Home
      </button>
    </>
  );

  return (
    <main className="duel-shell ante-shell sa-shell">
      <HomeScreenNudge />
      {placeTag && (
        <div key={placeTag.n} className="sa-place-tag" role="status">
          {placeTag.name}
        </div>
      )}
      {huntGame.ui}
      {onEmpireMap && !build.buildMode && !huntGame.active && (
        <div className="sa-empire-hud" role="group" aria-label="Far Field">
          <span className="sa-empire-stat" title="Wood">
            <StackAcresPixelIcon name="wood" />
            <strong>{(processing.inventory.wood ?? 0).toLocaleString()} wood</strong>
          </span>
          <button type="button" className="sa-field-hunt" aria-expanded={huntGuide} onClick={() => setHuntGuide(!huntGuide)}>
            <StackAcresIcon name="ico-bow" size={20} /> Hunt
          </button>
          {huntGuide && (
            <section className="sa-field-guide" aria-label="Hunting guide">
              <strong>On the trail</strong>
              <span>Follow the tracks. Creep while their heads are down and freeze when one looks up. Get close, then take aim.</span>
              <span>Deer and boar need a tag. You have {processing.inventory.hunting_tag ?? 0}, so {(processing.inventory.hunting_tag ?? 0) > 0 ? "you could find any of them" : "you'll be after rabbits"}.</span>
              <label>
                <input type="checkbox" checked={huntAssist} onChange={(event) => chooseHuntAssist(event.target.checked)} />
                Easy aim · bigger mark, no prime cut
              </label>
              <button type="button" className="sa-cta" disabled={isPending("start-hunt")}
                onClick={() => {
                  setHuntGuide(false);
                  const field = fieldRef.current?.getBoundingClientRect();
                  onWorldThicketTap({ x: (field?.width ?? window.innerWidth) / 2, y: (field?.height ?? window.innerHeight) / 2 });
                }}>
                Track game · {HUNTING_STALK_ENERGY} energy
              </button>
              <button type="button" className="sa-field-hunt" onClick={() => { setHuntGuide(false); huntGame.practice(); }}>Practice the shot, free</button>
              <button type="button" className="sa-field-hunt" onClick={() => setHuntGuide(false)}>Keep exploring</button>
            </section>
          )}
        </div>
      )}
      {build.controls}
      {arrange.controls}
      {restaurant.ui}
      {herdPlace.controls}
      {roundUp.controls}
      {greenhousePlace.controls}
      {acreDeed.controls}
      {desk && grocery && (
        <GroceryDesk
          grocery={grocery}
          tab={desk.tab}
          onTab={(tab) => setDesk({ tab, focus: null })}
          focus={desk.focus}
          gold={profile?.goldBalance ?? 0}
          unlimitedGold={profile?.unlimitedGold ?? false}
          inventory={processing.inventory}
          act={act}
          serverNowMs={serverNowMs}
          onArrange={onDeskArrange}
          onClose={() => setDesk(null)}
        />
      )}
      <header className="floor-bar">
        <div className="floor-bar-left">
          <button type="button" className="htp-trigger" onClick={openMap}>
            <StackAcresPixelIcon name="map" /> Map
          </button>
        </div>
        <div className="sa-hud">
          {/* The farm clock, in the row with Energy and Gold rather than hanging under it. */}
          <button type="button" className="sa-clock" popoverTarget="sa-forecast" title="Farm time and regional forecast">
            {isNightHour(clockHour) ? <Moon size={14} aria-hidden="true" /> : <Sun size={14} aria-hidden="true" />}
            <strong>{clockLabel(clockHour)}</strong>
          </button>
          <section popover="auto" id="sa-forecast" className="sa-forecast" aria-label="Regional forecast">
            <button type="button" className="sa-store-close" aria-label="Close forecast" popoverTarget="sa-forecast" popoverTargetAction="hide">
              <X size={16} aria-hidden="true" />
            </button>
            <h2>{calendar(growDay).name} · Day {calendar(growDay).date} of 14</h2>
            <table>
              <thead><tr><th>Region</th><th>Today</th><th>Tomorrow</th><th>Day 3</th></tr></thead>
              <tbody>
                {Object.entries(regions).map(([region, { name }]) => (
                  <tr key={region}>
                    <th scope="row">{name}</th>
                    {[0, 1, 2].map(i => {
                      const weather = forecast(profile?.id ?? "", growDay + i, region as keyof typeof regions);
                      return <td key={i}>{weather.temperature}°C<br />{weather.condition}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p>River Valley is home. Rain waters outdoor crops. Frost and storms delay deliveries a day.</p>
            <p>Cool soil keeps potatoes, cabbage, celery and broccoli damp for an extra day. Greenhouses protect against extremes.</p>
            <p>One day lasts 15 minutes. Sleep from 6 PM to refill energy.</p>
          </section>
          <span
            className="sa-energy"
            title="Energy. Fishing, chopping and clearing land use it. Eat at your house to fill it up."
          >
            <StackAcresPixelIcon name="energy" />
            <span className="sa-sr">Energy</span>
            <strong>{Math.round(100 * energyAt(energy, new Date(nowMs)) / ENERGY_MAX)}%</strong>
          </span>
          <span className="gold-balance floor-wallet" data-tour="sa-gold-balance" title="Gold">
            <StackAcresPixelIcon name="coin" />
            {/* A profile that never arrived (the paired land/unit fetch threw,
                so the whole /api/stackacres response was discarded) is "we
                don't know yet," not "zero" -- this once read as broke for a
                fully funded account. */}
            <strong>{profile?.unlimitedGold ? "∞" : profile ? profile.goldBalance.toLocaleString() : "—"}</strong>
          </span>
          <button type="button" className="sa-music-toggle" aria-label="More" title="Farm menu"
            aria-haspopup="dialog" aria-expanded={showFarmMenu} onClick={() => { journalSound(); setShowFarmMenu(true); }}>
            <StackAcresPixelIcon name="more" />
          </button>
        </div>
      </header>

      {offline && (
        <div className="sa-offline-banner" role="status">
          Offline: your farm is available to look around, but planting, watering,
          harvesting, fishing, and purchases wait until you reconnect.
        </div>
      )}

      {rainy && <RainNotice inside={inside} />}

      <div className="sa-main">
        {/* The world. Everything after it inside .sa-field is chrome pinned
            over the canvas; the canvas itself is the only thing that moves
            when the player drags. */}
        <div
          ref={fieldRef}
          className="sa-field"
          data-tour="sa-farm-world"
        >
          {loaded && (
            <StackAcresTopdownWorld
              getSaveKey={currentSave}
              units={liveUnits}
              woodNodes={woodNodes}
              stoneNodes={stoneNodes}
              forageNodes={forageNodes}
              landObstacles={landObstacles}
              fences={fences}
              sprinklers={sprinklers}
              paths={paths}
              onUseCharge={onUseCharge}
              hoeChargeable={!smart.world && ((hoeRowLength(equipment) > 1 && ((belt === "hoe" && !hoeLifts) || belt === "seeds")) || (canRowLength(equipment) > 1 && belt === "can"))}
              workPreview={workPreview}
              sprinklerPreview={belt === "sprinkler" ? sprinklerKind : null}
              guardDogs={guardDogs}
              ownsCat={ownsCat}
              empireBuildings={build.shown}
              buildMode={build.buildMode || arrange.buildMode || restaurant.buildMode || herdPlace.buildMode || greenhousePlace.buildMode}
              buildGhost={build.ghost}
              onBuildTap={
                onGroceryMap
                  ? arrange.onBuildTap
                  : onRestaurantMap
                  ? restaurant.onBuildTap
                  : (onEmpireMap || onHomesteadMap) && build.buildMode
                    ? build.onBuildTap
                    : greenhousePlace.buildMode
                      ? greenhousePlace.onBuildTap
                      : herdPlace.onBuildTap
              }
              grocery={groceryScene}
              groceryGhost={arrange.ghost}
              onJobBoardTap={onJobBoardTap}
              onStoreDeskTap={onStoreDeskTap}
              onStaffTap={onStaffTap}
              restaurant={onRestaurantMap || enteringKitchen ? restaurant.scene : restaurantView?.owned ? restaurantView.state : null}
              restaurantGhost={restaurant.ghost}
              onRestaurantTap={(what) => {
                if (what === "bakery") {
                  setVenue("bakery");
                  if (bakeryView?.owned) setEnteringKitchen(true);
                  else restaurant.onTap("bakery");
                } else restaurant.onTap(what);
              }}
              farmNow={farmNow}
              onLoungeDoorTap={onLoungeDoorTap}
              onLoungeCardTableTap={onLoungeCardTableTap}
              handHired={hand !== null}
              greenhouse={greenhouse}
              greenhouseGhost={greenhousePlace.ghost}
              onUseSquare={onUseSquare}
              onToolKey={onToolKey}
              onCancel={onCancelControls}
              useKeyLabel={smart.word || "Use"}
              useKeyWord={smart.word}
              useKeyIcon={smart.kind === "none" ? null : smart.icon}
              useKeyIdle={smart.kind === "none"}
              onFront={setFront}
              smartLit={smart.kind !== "none"}
              rodHeld={belt === "rod"}
              onNearWater={setNearWater}
              tool={tool}
              cutter={cutter}
              viewExpansion={compactNav ? HUD_VIEW_EXPANSION : 1}
              celebrate={celebrate}
              onReady={onWorldReady}
              onGroundTap={onWorldGroundTap}
              onSoilMoveCommitted={onMoveSoilTileGroup}
              onBarnTap={onWorldBarnTap}
              onSeedSellerTap={onWorldSeedSellerTap}
              onTownBuyerTap={onWorldTownBuyerTap}
              onMarketOwnerTap={onWorldMarketOwnerTap}
              onTownTalk={onWorldTownTalk}
              onTownChoices={onWorldTownChoices}
              onGiftTo={onWorldGiftTo}
              talkSituation={talkSituation}
              onHomeTap={setHomeOpen}
              onRevivalTap={onWorldRevivalTap}
              onGymTap={onWorldGymTap}
              onSupplyBusTap={onWorldSupplyBusTap}
              marketForSale={grocery !== null && !grocery.owned}
              shelvesBare={supplyBus?.bareShelves ?? false}
              millRunning={millMachine?.status === "working" && millMachine.readyAt !== null}
              rainy={rainy}
              rainyDays={rainyDays}
              revival={revival}
              onSignpostTap={onWorldSignpostTap}
              rayLetter={firstDays.letterOnStep}
              onRayLetterTap={() => { panelSound(); firstDays.openLetter(); }}
              onWorkshopTap={onWorldWorkshopTap}
              onWellTap={onWorldWellTap}
              onDockTap={onWorldFishHooked}
              onThicketTap={onWorldThicketTap}
              onTreeTap={onWorldTreeTap}
              maySwing={onWorldMaySwing}
              onStoneTap={onWorldStoneTap}
              onForageTap={onWorldForageTap}
              onLandTap={onWorldLandTap}
              onGreenhouseTap={onWorldGreenhouseTap}
              onRayTap={onWorldRayTap}
              onHouseTap={onWorldHouseTap}
              onBedTap={onWorldBedTap}
              clockHour={gameHourNow}
              clockDay={gameDayNow}
              onMirrorTap={onWorldMirrorTap}
              onTravelerTap={onWorldTravelerTap}
              onSecretZoneTap={onWorldSecretZoneTap}
              onQuestPlaceTap={onWorldQuestPlaceTap}
              onViewMoved={onViewMoved}
              onPlaceEntered={onPlaceEntered}
              soilTiles={mergedSoilTiles}
              api={world}
            />
          )}
          {loungeOpen && (
            <CityLounge
              gold={profile?.unlimitedGold ? Number.POSITIVE_INFINITY : profile?.goldBalance ?? null}
              energy={energyAt(energy, new Date(nowMs))}
              inventory={processing.inventory}
              lounge={lounge}
              act={act}
              compact={loungeCompact}
              onClose={() => {
                setLoungeOpen(false);
                setLoungeCompact(false);
              }}
            />
          )}
          {bootPhase !== "hidden" && (
            <StackAcresLoading hiding={bootPhase === "hiding"}>
              {loadFailed && (
                <>
                  <p>The farm didn&apos;t load.</p>
                  <button type="button" className="sa-loading-action" onClick={retryLoad}>
                    Try again
                  </button>
                </>
              )}
            </StackAcresLoading>
          )}


          {/* The masthead pill (logo, and before that the pen/field counts) that
              used to sit here is gone -- the signpost below is what a player
              actually reads on this screen, and it now takes the band this
              freed up. The page still needs its own heading for the a11y
              tree, just with no visual footprint to reclaim the space for. */}
          <h1 className="sr-only">StackAcres</h1>

          {lastCollect && (
            <p key={lastCollect.nonce} className="sa-toast" role="status">
              {lastCollect.text}
            </p>
          )}

          {/* The tool belt, top left. The places list is gone and so is the old
              tool dock: Shop, Town Board and Workshop are walked up
              to (Ray, the signpost, the windmill), and the ground is worked with
              whichever slot is held plus the Use key across from the thumb stick. */}
          <StackAcresKitButton
            seedIcon={seed ? STOCK_ICON[seed] : null}
            canCycle={nextSeed(STACKACRES_CROPS, seedStock, seed) !== null}
            open={kitOpen && front !== null}
            away={front === null}
            onCycle={() => {
              const next = nextSeed(STACKACRES_CROPS, seedStock, seed);
              if (!next) return;
              toolSound();
              setSeed(next);
            }}
            onToggle={() => {
              panelSound();
              setSeedWheelOpen(false);
              if (kitOpen) setBagOpen(false);
              setKitOpen((open) => !open);
            }}
          />

          {/* The drawer, the bag and the seed wheel open in one row above the keys (65-stackacres-kit.css). */}
          <div className="sa-kit-stack">
            {kitOpen && front && (
            <StackAcresToolbelt
              held={pinned}
              live={live}
              onPick={pickBeltTool}
              hoeLifts={hoeLifts}
              onToggleHoeLift={toggleHoeLift}
              seed={seed}
              seedIcon={seed ? STOCK_ICON[seed] : null}
              seedsHeld={seed ? seedStock[seed] ?? 0 : 0}
              water={water}
              waterMax={canCapacity}
              onOpenSeeds={() => {
                panelSound();
                setBagOpen(false);
                setSeedWheelOpen(true);
              }}
              sprinklerKind={sprinklerKind}
              bagOpen={bagOpen}
              onToggleBag={() => {
                panelSound();
                setSeedWheelOpen(false);
                setBagOpen((open) => !open);
              }}
            />
            )}

            {bagOpen && kitOpen && (
              <StackAcresBag
                held={pinned}
                sprinklerKind={sprinklerKind}
                nearWater={nearWater}
                baitOn={useBait}
                baitHeld={radishesHeld}
                canBuild={onEmpireMap || onHomesteadMap}
                onOpenBuild={() => {
                  panelSound();
                  setBagOpen(false);
                  build.open();
                }}
                onPickFence={() => pickBeltTool("fence")}
                onPickSprinkler={(kind) => {
                  setSprinklerKind(kind);
                  pickBeltTool("sprinkler");
                }}
                onPickPath={() => pickBeltTool("path")}
                onPickRod={() => pickBeltTool("rod")}
                onToggleBait={() => {
                  toolSound();
                  setUseBait((on) => !on);
                }}
                onClose={() => setBagOpen(false)}
              />
            )}

            {seedWheelOpen && (
              <StackAcresSeedWheel
                items={seedWheelItems}
                picked={seed}
                onPick={(stock) => {
                  toolSound();
                  setSeed(stock);
                  setBelt("seeds");
                  setSeedWheelOpen(false);
                }}
                onClose={() => setSeedWheelOpen(false)}
              />
            )}
          </div>

          {/* The bed's "Go to sleep?" card, pinned where the bed was tapped. */}
          {sleepDialog && (
            <StackAcresSleepDialogue at={sleepDialog} onSleep={onSleep} onClose={() => setSleepDialog(null)} />
          )}

          {daySummary && (
            <StackAcresDaySummary
              data={daySummary}
              onClose={() => {
                daySummaryOpen.current = false;
                setDaySummary(null);
                daySummaryRef.current = { watered: 0, ready: 0, truckGold: 0, groceryGold: 0, wages: 0 };
              }}
            />
          )}

          {/* Every conversation the farmer is in, as cards along the bottom: Ivy's dialogs wait for an answer, Ray's
              word and the townsfolk's lines close themselves. A second speaker's card joins the first. */}
          <StackAcresDialogDock cards={dockCards}>
            {giftDialogue && (
              <StackAcresFriendshipDialogue
                npc={giftDialogue.npc}
                npcLabel={NPC_GIFT_CATALOGUE[giftDialogue.npc].label}
                inventory={processing.inventory}
                friendship={friendship[giftDialogue.npc]}
                result={giftDialogue}
                busy={pendingByPrefix(`give-gift:${giftDialogue.npc}`)}
                hand={
                  giftDialogue.npc === "ray" && (hand || (soilTiles.length >= HIRED_HAND_BEDS_TO_HIRE && gold >= HIRED_HAND_DAILY_WAGE))
                    ? {
                        hired: hand !== null,
                        name: HIRED_HAND_NAME,
                        wage: HIRED_HAND_DAILY_WAGE,
                        busy: pendingByPrefix("hire-hand") || pendingByPrefix("dismiss-hand"),
                        onHire: () => {
                          buySound();
                          setGiftDialogue(null);
                          void act({ action: "hire-hand" });
                        },
                        onDismiss: () => {
                          setGiftDialogue(null);
                          void act({ action: "dismiss-hand" });
                        },
                      }
                    : undefined
                }
                onGift={(item) => onGiveGift(giftDialogue.npc, item)}
                onClose={() => setGiftDialogue(null)}
              />
            )}
            {story.dialogue && (
              <StackAcresStoryDialogue
                traveler={story.dialogue.traveler}
                node={story.dialogue.node}
                busy={story.busy}
                onChoose={(choice) => void story.choose(choice)}
                onClose={story.close}
              />
            )}
          </StackAcresDialogDock>


        </div>
      </div>

      {showSeedSeller && (
        <div
          className="sa-store-scrim"
          role="dialog"
          aria-modal="true"
          aria-label="Seed seller"
          onMouseDown={(event) => {
            if (event.currentTarget === event.target) { panelSound(); setShowSeedSeller(false); }
          }}
        >
          <div className="sa-store-card">
            <header className="sa-store-head">
              <h2>{SEED_SELLER_NAME}&rsquo;s Seeds</h2>
              <button
                type="button"
                className="sa-store-close"
                aria-label="Close"
                onClick={() => { panelSound(); setShowSeedSeller(false); }}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </header>
            <div className="sa-store-panel">
          <StackAcresSpeech
            who={SEED_SELLER}
            name={SEED_SELLER_NAME}
            line="Ray sent you? Wheat is a forgiving crop. It grows without watering. The rest can wait."
          />
          <p className="sa-stock-terms">River Valley · {calendar(growDay).name} {calendar(growDay).date} of 14 · Greenhouses grow year-round</p>
          <p className="sa-stock-yield">{["Today", "Tomorrow", "Day 3"].map((label, i) => {
            const weather = forecast(profile?.id ?? "", growDay + i);
            return label + " " + weather.condition + " " + weather.temperature + "°C";
          }).join(" · ")}</p>
          <div className="sa-stock-cards">
            {openSeeds.map((crop) => {
              const def = STACKACRES_CATALOGUE[crop];
              const held = seedStock[crop] ?? 0;
              const days = outdoorDays(crop, growDay);
              const quote = marketQuote(profile?.id ?? "", crop, growDay);
              const future = marketQuote(profile?.id ?? "", crop, growDay + days);
              const risk = STACKACRES_YIELDS[crop].quantity > 1 && cropStress(profile?.id ?? "", crop, growDay, days) >= 4;
              const expected = STACKACRES_YIELDS[crop].quantity - Number(risk);
              const { stock, next } = npcLine(profile?.id ?? "", crop, growDay);
              const pending = isPending(`buy-seed:${crop}`);
              const wantedFor = wantedForLine(STACKACRES_YIELDS[crop].item);
              return (
                <div key={crop} className="sa-stock-card sa-seed-plan">
                  <h3>{def.label}</h3>
                  <p className="sa-stock-yield">
                    <StoreCost amount={def.seedCost} /> / seed
                  </p>
                  <p className="sa-stock-wanted">Best outdoors · {plantingWindow(crop)} · {days} {days === 1 ? "day" : "days"}</p>
                  {risk &&
                    <p className="sa-stock-wanted">Weather risk · one fewer outdoors. Hand-water for a bonus or plant under glass.</p>}
                  <p className="sa-stock-yield">Town buys at {quote.price} G · {quote.need} needed daily · {quote.shortage ? quote.shortage + " short" : "supplied"}</p>
                  <p className="sa-stock-wanted">At harvest · {expected} × {future.price} G ≈ {expected * future.price - def.seedCost} G after seed, before care and upkeep</p>
                  {!grocery?.owned && (
                    <details>
                      <summary>Grocery · {stock ? stock + " in stock" : "Sold out"} · Next delivery</summary>
                      {regions[next.region].name} sends {next.quantity} in {next.arrival - growDay}d at 6 AM · {next.wholesale} G each + {next.freight} G freight
                      {next.condition === "Storm" || next.condition === "Frost" ? " · " + next.condition + " delay" : ""}
                    </details>
                  )}
                  {cropPurpose(crop) && <p className="sa-stock-wanted">{cropPurpose(crop)}</p>}
                  {wantedFor && <p className="sa-stock-wanted">{wantedFor}</p>}
                  <BuyQuantityControls
                    unitPrice={def.seedCost}
                    maxQuantity={STACKACRES_SEED_BAGS_PER_PURCHASE}
                    gold={gold}
                    pending={pending}
                    onBuy={(quantity) => {
                      buySound();
                      void act({ action: "buy-seed", crop, quantity });
                    }}
                  />
                  <p className="sa-sheet-note">{held} in your pouch</p>
                </div>
              );
            })}
          </div>
          {lockedSeedGroups.map((group) => (
            <p key={group.line} className="sa-lock-hint">
              <Lock size={13} aria-hidden="true" />
              <span>
                {group.line}: {group.labels}
              </span>
            </p>
          ))}
            </div>
          </div>
        </div>
      )}

      {ownerOpen && (
        <MarketOwnerSheet
          gold={profile?.goldBalance ?? 0}
          unlimitedGold={profile?.unlimitedGold ?? false}
          act={act}
          onClose={() => { panelSound(); setOwnerOpen(false); }}
        />
      )}

      {townBuyer && (
        <TownBuyerSheet
          market={{ profile: profile?.id ?? "", day: growDay }}
          buyer={townBuyer}
          inventory={processing.inventory}
          isPending={isPending}
          onSell={onSell}
          onClose={() => { panelSound(); setTownBuyer(null); }}
          saleBarn={
            townBuyer === "sale-barn"
              ? { units: liveUnits, capacity, hasBarn, gold, onBuyFeeder, onShip: onShipLivestock }
              : undefined
          }
        />
      )}

      {busOpen && supplyBus && (
        <SupplyBusSheet
          bus={supplyBus}
          location={busOpen}
          hour={clockHour}
          isPending={isPending}
          onLoad={(item, quantity) => {
            sellSound();
            void act({ action: "load-supply-bus", item, quantity });
          }}
          inventory={processing.inventory}
          groceryOwned={Boolean(grocery?.owned)}
          onShipToGrocery={(item, quantity) => {
            sellSound();
            void act({ action: "ship-to-grocery", item, quantity });
          }}
          onClose={() => {
            panelSound();
            setBusOpen(false);
          }}
        />
      )}

      {showStore && (
        <div
          className="sa-store-scrim"
          role="dialog"
          aria-modal="true"
          aria-label="Supply store"
          onMouseDown={(event) => {
            // The backdrop itself, never a press that bubbled out of the card.
            if (event.currentTarget === event.target) { panelSound(); setShowStore(false); }
          }}
        >
          <div className="sa-store-card">
            {/* One line: a small Ray portrait, the store's own brand (not his
                name -- see stackacres-ray-welcome.tsx for where his own voice
                still lives), and a close key. Used to be a two-line header
                plus a whole status card (the daily Gold ceiling and Land
                Maintenance) sitting above the tabs -- StackAcres dropped that
                ceiling entirely (lib/stackacres/exchange.ts), and Land
                Maintenance is paid out of Gold when the farm opens, so
                neither needed a home here. */}
            <header className="sa-store-head">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={rayPortrait("happy")} alt="" className="sa-store-mark" />
              <h2>StackAcres Supply Co.</h2>
              <button
                type="button"
                className="sa-store-close"
                aria-label="Close"
                onPointerDown={addStoreSplash("close")}
                onClick={() => { panelSound(); setShowStore(false); }}
              >
                <X size={16} aria-hidden="true" />
                {storeSplashes
                  .filter((splash) => splash.key === "close")
                  .map((splash) => (
                    <span
                      key={splash.id}
                      className="sa-splash"
                      style={{ left: splash.x, top: splash.y }}
                      aria-hidden="true"
                    />
                  ))}
              </button>
            </header>

            {/* Why some prices in here are struck through. The same rung is
                named in the Town Contracts sheet, where it is EARNED -- this
                is where it gets SPENT, and a discount the player cannot see
                the reason for reads as a pricing glitch rather than as
                something they were paid. Progress to the next rung rides
                along because the shop is where wanting it happens. */}
            {(() => {
              const tier = influenceTier(influence);
              const next = nextInfluenceTier(influence);
              return (
                <p className="sa-store-favor">
                  <Sparkles size={14} aria-hidden="true" />
                  <strong>{tier.label}</strong>
                  <span>
                    {/* Named shelves, not "everything" -- the discount reaches
                        tools, cutters and feed only. See the rung-up banner in
                        TownContractsModal.tsx for the same wording and why. */}
                    {tier.discountBps > 0
                      ? `${tier.discountBps / 100}% off tools, cutters and feed`
                      : "no discount yet"}
                    {next &&
                      ` — ${(next.threshold - influence).toLocaleString()} Influence to ${next.label}`}
                  </span>
                </p>
              );
            })()}

            <div className="sa-store-tabs" role="tablist" aria-label="Store shelf">
              {STORE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={storeTab === tab.id}
                  className={clsx("sa-store-tab", storeTab === tab.id && "sa-store-tab-active")}
                  onPointerDown={addStoreSplash(tab.id)}
                  onClick={() => { panelSound(); setStoreTab(tab.id); }}
                >
                  <StackAcresIcon name={tab.icon} size={18} />
                  <span>{tab.label}</span>
                  {storeSplashes
                    .filter((splash) => splash.key === tab.id)
                    .map((splash) => (
                      <span
                        key={splash.id}
                        className="sa-splash"
                        style={{ left: splash.x, top: splash.y }}
                        aria-hidden="true"
                      />
                    ))}
                </button>
              ))}
            </div>

            <div key={storeTab} className="sa-store-panel" role="tabpanel">
              {storeTab === "livestock" && (
                <>
                  <p className="sa-sheet-note">
                    Buy an animal outright, or Cycle Lease one for a single production run.
                  </p>
                  <div className="sa-panel-section">
                    <StackAcresBuySection
                      options={livestockBuyOptions}
                      isPending={isPending}
                      onSeed={onSeed}
                      onBuyOutright={onBuyOutright}
                      onExpand={onExpand}
                    />
                  </div>
                  {lockedPens.length > 0 && (
                    <div className="sa-stock-cards">
                      {lockedPens.map((pen) => (
                        <div key={pen.stock} className="sa-stock-card is-locked sa-locked-pen">
                          <h3>
                            <StackAcresIcon name={STOCK_ICON[pen.stock]} size={20} />
                            {pen.label}
                          </h3>
                          <p className="sa-lock-hint">
                            <Lock size={13} aria-hidden="true" />
                            <span>Clear {pen.sectorLabel} to keep these</span>
                          </p>
                          <button
                            type="button"
                            className="sa-cta"
                            onClick={() => { panelSound(); setClearing(pen.sector); }}
                          >
                            Unlock {pen.sectorLabel}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {storeTab === "feed" && (
                <>
                  <p className="sa-sheet-note">
                    A hungry pen stops working until you feed it. Keep a shipment in the barn.
                  </p>
                  <div className="sa-stock-cards">
                    {/* Locked rows are shown greyed rather than dropped. A shelf
                        that silently shortens teaches nothing: the Bulk
                        Shipment going missing looks like a bug, whereas the
                        Bulk Shipment sitting there saying what it wants is the
                        progression being legible. (The wild-ground rule in
                        sectors.ts is the opposite and stays so -- that is
                        about the WORLD, where a padlock floating over a field
                        would be nonsense; this is a shop.) */}
                    {Object.entries(STACKACRES_FEED).map(([id, item]) => {
                      const lock = evaluateStackAcresShopLock(item, shopProgress);
                      // Town Favor discount -- same read as the tool tier card
                      // below, and the same price upgradeStackAcresTool's
                      // sibling buyStackAcresFeed will actually charge.
                      const price = applyInfluenceDiscount(item.cost, influence);
                      const pending = isPending(`buy-feed:${id}`);
                      return (
                        <div
                          key={id}
                          className={lock.isUnlocked ? "sa-stock-card" : "sa-stock-card is-locked"}
                        >
                          <h3>{item.label}</h3>
                          <p className="sa-stock-terms">{item.servings} servings</p>
                          <p className="sa-stock-yield">
                            {price < item.cost && (
                              <span className="sa-stock-was">{item.cost.toLocaleString()}</span>
                            )}{" "}
                            <StoreCost amount={price} />{" "}
                            <span>({Math.round(price / item.servings)} each)</span>
                          </p>
                          {lock.lockHint && (
                            <p className="sa-lock-hint" id={`sa-lock-hint-${id}`}>
                              <Lock size={13} aria-hidden="true" />
                              <span>{lock.lockHint}</span>
                            </p>
                          )}
                          {lock.isUnlocked ? (
                            <BuyQuantityControls
                              unitPrice={price}
                              maxQuantity={STACKACRES_FEED_SHIPMENTS_PER_PURCHASE}
                              gold={gold}
                              pending={pending}
                              onBuy={(quantity) => {
                                buySound();
                                void act({ action: "buy-feed", itemId: id, quantity });
                              }}
                            />
                          ) : (
                            <button
                              type="button"
                              className="sa-cta"
                              disabled
                              aria-describedby={lock.lockHint ? `sa-lock-hint-${id}` : undefined}
                            >
                              Locked
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <p className="sa-sheet-note">
                    You have <strong>{feed}</strong> {feed === 1 ? "serving" : "servings"} in the
                    barn.
                  </p>
                </>
              )}

              {storeTab === "hunting" && (
                <>
                  <StoreShelf icon="ico-huntingtag">Hunting Tags</StoreShelf>
                  <div className="sa-stock-cards">
                    <div className="sa-stock-card" data-testid="sa-buy-hunting-tag">
                      <StackAcresIcon name="ico-huntingtag" size={40} />
                      <h3>Hunting Tag</h3>
                      <p className="sa-stock-terms">
                        Lets you trail deer and boar in the Deep Woods or Far Field. Rabbits need no tag. Only grown animals,
                        and only a clean shot uses the tag.
                      </p>
                      <p className="sa-stock-yield">
                        <StoreCost amount={hunt?.tagPrice ?? HUNTING_TAG_PRICE} />
                      </p>
                      <p className="sa-sheet-note">
                        You hold {processing.inventory.hunting_tag ?? 0}.{" "}
                        {hunt
                          ? `${hunt.tagsLeft} of ${hunt.perWeek} on sale this game week${
                              hunt.tagsLeft === 0
                                ? `, back in ${hunt.daysLeft} game ${hunt.daysLeft === 1 ? "day" : "days"}`
                                : ""
                            }.`
                          : ""}
                      </p>
                      <button
                        type="button"
                        className="sa-cta"
                        disabled={
                          isPending("buy-hunting-tag") ||
                          (hunt !== null && hunt.tagsLeft === 0) ||
                          !((profile?.unlimitedGold ?? false) || (profile?.goldBalance ?? 0) >= (hunt?.tagPrice ?? HUNTING_TAG_PRICE))
                        }
                        onClick={() => {
                          buySound();
                          void act({ action: "buy-hunting-tag" });
                        }}
                      >
                        {hunt !== null && hunt.tagsLeft === 0 ? "Sold out this week" : "Buy"}
                      </button>
                    </div>
                  </div>
                  <StoreShelf icon="ico-bow">Aim</StoreShelf>
                  <label className="sa-sheet-note" data-testid="sa-hunt-assist">
                    <input
                      type="checkbox"
                      checked={huntAssist}
                      onChange={(event) => chooseHuntAssist(event.target.checked)}
                    />{" "}
                    Easy aim: a bigger mark, but no prime cut.
                  </label>
                  <button type="button" className="sa-cta" onClick={() => { panelSound(); setShowStore(false); huntGame.practice(); }}>
                    Practice the shot, free
                  </button>
                </>
              )}

              {storeTab === "equipment" && (
                <>
                  <StoreShelf icon="toolGoldenSpade">Spade</StoreShelf>
                  <div className="sa-tool-rack">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={stackacresToolTierDef(toolTier).sprite}
                      alt=""
                      className="sa-tool-art"
                      width={96}
                      height={96}
                    />
                    <div className="sa-tool-copy">
                      <h3>{stackacresToolTierDef(toolTier).label}</h3>
                      <p className="sa-stock-terms">{stackacresToolTierDef(toolTier).blurb}</p>
                    </div>
                  </div>
                  {(() => {
                    // The ladder is walked one rung at a time and the SERVER
                    // decides from what -- this only renders the next rung's
                    // price, so there is no list of rungs here to get out of
                    // step with the server's own idea of which one is next.
                    const next = nextToolTier(toolTier);
                    const listPrice = toolUpgradePrice(toolTier);
                    if (!next || listPrice === null) {
                      return (
                        <p className="sa-sheet-note">
                          You hold the finest tool on the farm. Nothing left to buy here.
                        </p>
                      );
                    }
                    // Town Favor discount, read off the same Influence total
                    // the server will charge against -- see
                    // influence-tiers.ts and upgradeStackAcresTool's identical
                    // read server-side.
                    const price = applyInfluenceDiscount(listPrice, influence);
                    const def = stackacresToolTierDef(next);
                    // `unlimitedGold` makes spendGold a no-op server-side, so
                    // a profile carrying it can always afford this --
                    // disabling the button on their balance would be the
                    // client refusing a purchase the server would have
                    // allowed.
                    const affordable =
                      (profile?.unlimitedGold ?? false) || (profile?.goldBalance ?? 0) >= price;
                    // Unlimited Gold is a purse exemption, not a progression
                    // one: the milestone gate is about what the farm has
                    // done, so it applies to every account the same way.
                    const lock = evaluateStackAcresShopLock(def, shopProgress);
                    return (
                      <div className="sa-stock-cards">
                        <div className={lock.isUnlocked ? "sa-stock-card" : "sa-stock-card is-locked"}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={def.sprite} alt="" className="sa-tool-art" width={72} height={72} />
                          <h3>{def.label}</h3>
                          <p className="sa-stock-terms">{def.blurb}</p>
                          {/* The price stays visible while locked,
                              deliberately -- the sector modal shows its
                              clearing cost to somebody who does not qualify
                              yet for the same reason: you cannot decide to
                              save up for a number you have never been
                              shown. */}
                          <p className="sa-stock-yield">
                            {price < listPrice && (
                              <span className="sa-stock-was">{listPrice.toLocaleString()}</span>
                            )}{" "}
                            <StoreCost amount={price} />
                          </p>
                          {lock.lockHint && (
                            <p className="sa-lock-hint" id="sa-lock-hint-tool">
                              <Lock size={13} aria-hidden="true" />
                              <span>{lock.lockHint}</span>
                            </p>
                          )}
                          <button
                            type="button"
                            className="sa-cta"
                            disabled={!lock.isUnlocked || isPending("upgrade-tool") || !affordable}
                            aria-describedby={lock.lockHint ? "sa-lock-hint-tool" : undefined}
                            onClick={() => { buySound(); void act({ action: "upgrade-tool" }); }}
                          >
                            {!lock.isUnlocked ? "Locked" : affordable ? "Buy" : "Not enough Gold"}
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                  <p className="sa-sheet-note">
                    A better spade makes a harvest more likely to come up rich, and a rich harvest
                    brings in extra produce on top.
                  </p>

                  {/* Grass cutters, kept apart from the spades so a spade
                      never mows the meadow. An owned one gets a Use button,
                      the same swap the picker beside the Mow key offers. */}
                  {visibleCutters.length > 0 && (
                  <>
                  <StoreShelf icon="ico-scythe">Cut the Grass</StoreShelf>
                  <div className="sa-stock-cards">
                    {visibleCutters.map((id) => {
                      const def = stackacresCutterDef(id);
                      const owned = cutters.includes(id);
                      const lock = evaluateStackAcresShopLock(def, shopProgress);
                      const listPrice = def.price ?? 0;
                      const price = applyInfluenceDiscount(listPrice, influence);
                      const affordable =
                        (profile?.unlimitedGold ?? false) || (profile?.goldBalance ?? 0) >= price;
                      const hintId = `sa-lock-hint-${id}`;
                      return (
                        <div
                          key={id}
                          className={owned || lock.isUnlocked ? "sa-stock-card" : "sa-stock-card is-locked"}
                        >
                          <StackAcresIcon name={def.icon as PainterName} size={72} className="sa-tool-art" />
                          <h3>{def.label}</h3>
                          <p className="sa-stock-terms">{def.blurb}</p>
                          {owned ? (
                            <button
                              type="button"
                              className="sa-cta"
                              disabled={cutter === id}
                              onClick={() => pickCutter(id)}
                            >
                              {cutter === id ? "In hand" : "Use"}
                            </button>
                          ) : (
                            <>
                              <p className="sa-stock-yield">
                                {price < listPrice && (
                                  <span className="sa-stock-was">{listPrice.toLocaleString()}</span>
                                )}{" "}
                                <StoreCost amount={price} />
                              </p>
                              {lock.lockHint && (
                                <p className="sa-lock-hint" id={hintId}>
                                  <Lock size={13} aria-hidden="true" />
                                  <span>{lock.lockHint}</span>
                                </p>
                              )}
                              <button
                                type="button"
                                className="sa-cta"
                                disabled={!lock.isUnlocked || isPending("buy-cutter") || !affordable}
                                aria-describedby={lock.lockHint ? hintId : undefined}
                                onClick={() => {
                                  if (!isStackAcresBuyableCutter(id)) return;
                                  buySound();
                                  void act({ action: "buy-cutter", cutter: id });
                                }}
                              >
                                {!lock.isUnlocked ? "Locked" : affordable ? "Buy" : "Not enough Gold"}
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  </>
                  )}

                  {/* Better hoes and cans. Bought once each; the second of each needs the first. */}
                  {(["hoe", "can"] as const).map((tool) => (
                  <Fragment key={tool}>
                  <StoreShelf icon={tool === "hoe" ? "ico-hoe" : "ico-watering-can"}>{tool === "hoe" ? "Hoes" : "Watering cans"}</StoreShelf>
                  <div className="sa-stock-cards">
                    {STACKACRES_EQUIPMENT.filter((kind) => STACKACRES_EQUIPMENT_DEFS[kind].tool === tool).map((kind) => {
                      const def = STACKACRES_EQUIPMENT_DEFS[kind];
                      const owned = equipment.includes(kind);
                      const locked = def.needs !== null && !equipment.includes(def.needs);
                      const enoughGold = (profile?.unlimitedGold ?? false) || (profile?.goldBalance ?? 0) >= def.gold;
                      return (
                        <div className="sa-stock-card" key={kind} data-testid={`sa-buy-${kind}`}>
                          <StackAcresPixelIcon name={tool === "hoe" ? "hoe" : "water"} />
                          <h3>{def.label}</h3>
                          <p className="sa-stock-terms">{def.blurb}</p>
                          {owned ? (
                            <p className="sa-sheet-note">Yours.</p>
                          ) : locked && def.needs ? (
                            <p className="sa-sheet-note">Get the {STACKACRES_EQUIPMENT_DEFS[def.needs].label} first.</p>
                          ) : (
                            <>
                              <p className="sa-stock-yield">
                                <StoreCost amount={def.gold} />
                              </p>
                              <button
                                type="button"
                                className="sa-cta"
                                disabled={isPending(`buy-equipment:${kind}`) || !enoughGold}
                                onClick={() => {
                                  buySound();
                                  void act({ action: "buy-equipment", kind });
                                }}
                              >
                                {!enoughGold ? "Not enough Gold" : "Buy"}
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  </Fragment>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {moviePending && loaded && step === "loading" && <div className="sa-opening-wait" />}
      {(step === "creator" || mirrorOpen) && wardrobe && (
        <WardrobeSheet
          catalogue={WARDROBE_CATALOGUE}
          state={wardrobe.state}
          owned={new Set(wardrobe.owned)}
          gold={profile?.unlimitedGold ? Number.POSITIVE_INFINITY : (profile?.goldBalance ?? 0)}
          first={step === "creator"}
          renderPreview={lookPreviewFrames}
          onSave={(look) => wardrobeAct({ action: "save-look", look })}
          onSaveOutfit={(slot, look) => wardrobeAct({ action: "save-outfit", slot, look })}
          onBuy={(item) => {
            buySound();
            return wardrobeAct({ action: "buy", item });
          }}
          onClose={() => {
            panelSound();
            if (step === "creator") setFirstLookClosed(true);
            setMirrorOpen(false);
          }}
        />
      )}
      {showHouse && (
        <StackAcresHouse
          onClose={() => { panelSound(); setShowHouse(false); }}
          energy={energyAt(energy, new Date(nowMs))}
          inventory={processing.inventory}
          nowMs={nowMs}
          machines={processing.machines}
          goldBalance={profile ? (profile.unlimitedGold ? Infinity : profile.goldBalance) : null}
          busy={isPending}
          onBuild={onPlaceMachine}
          onMake={onProcessRecipe}
          onCollect={onWork}
          cellar={cellar}
          onOpenCellar={onOpenCellar}
          onEat={onEat}
        />
      )}

      {confirmLeave && (
        <StackAcresLeaveFarm
          saving={savingFarm}
          onStay={() => { if (!savingFarm) { panelSound(); setConfirmLeave(false); } }}
          onLeave={() => { panelSound(); void leaveFarm(); }}
        />
      )}

      {showFarmMenu && (
        <StackAcresJournalSheet
          tools={menuTools}
          items={<FarmItems inventory={processing.inventory} />}
          settings={<StackAcresMenuSettings soundEnabled={soundEnabled} onToggleSound={toggleAppSound}
            musicOn={!farmSound.muted} onToggleMusic={farmSound.toggle} />}
          view={journal}
          onClaimBoard={onClaimBoard}
          firstDays={{
            state: firstDays.state ?? { done: [], hidden: true },
            onReadLetter: () => { setShowFarmMenu(false); firstDays.openLetter(); },
            onHide: firstDays.hide,
            onShow: firstDays.show,
          }}
          onClose={closeFarmMenu}
        />
      )}

      {chapterCard && (
        <StackAcresChapterCard chapter={chapterCard} built={builtKinds} onClose={() => setChapterCard(null)} />
      )}

      {showMap && (
        <StackAcresMapSheet
          readPin={readMapPin}
          onClose={() => { mapSound(); setShowMap(false); }}
        />
      )}

      {clearing && (
        <StackAcresSectorModal
          sector={clearing}
          unlocked={sectors}
          unitCount={units.length}
          upkeepOutstanding={upkeep.due}
          opener={null}
          progress={clearingProgress}
          onClose={() => { panelSound(); setClearing(null); }}
        />
      )}

      {step === "movie" && <StackAcresIntro look={wornLook} muted={farmSound.muted} onDone={() => setMoviePending(false)} />}
      {firstDays.letterOpen && <StackAcresRayLetter onClose={() => { panelSound(); firstDays.closeLetter(); }} />}
      {showGreenhouse && greenhouse && (
        <StackAcresGreenhousePanel
          units={liveUnits}
          seedStock={seedStock}
          water={water}
          busy={pendingByPrefix("stock")}
          onSow={onSowGreenhouse}
          onWater={onWaterGreenhouse}
          onCollect={onCollectGreenhouse}
          onClose={closeGreenhouse}
        />
      )}
      {homeOpen && (
        <HousingSheet
          key={homeOpen}
          home={homeOpen}
          owned={cityHomes}
          unlocked={revival.shelter >= 1}
          gold={profile?.unlimitedGold ? null : gold}
          busy={isPending(`buy-home:${homeOpen}`)}
          onBuy={() => act({ action: "buy-home", home: homeOpen })}
          onClose={() => setHomeOpen(null)}
        />
      )}
      {revivalOpen && (
        <RevivalSheet
          institution={revivalOpen}
          stages={revival}
          community={community}
          held={(item) => processing.inventory[item] ?? 0}
          gold={profile?.unlimitedGold ? null : gold}
          busy={isPending(`repair-institution:${revivalOpen}`)}
          onRepair={() => act({ action: "repair-institution", institution: revivalOpen })}
          onClose={() => { panelSound(); setRevivalOpen(null); }}
        />
      )}
      {showContracts && (
        <TownContractsModal
          inventory={processing.inventory}
          contract={processing.contract}
          community={community}
          influence={influence}
          busy={isPending("fulfill-contract") || isPending("request-contract") || isPending("pass-contract")}
          onSettle={onSettleContract}
          onRequest={onRequestContract}
          onPass={onPassContract}
          onClose={() => { panelSound(); setShowContracts(false); }}
        />
      )}
      {/* The vat's sheet replaces the Workshop while it is up rather than
          stacking a second scrim over it, so one Escape closes one sheet;
          closing the vat lands back in the Workshop. */}
      {showMill && millMachine && (
        <StackAcresMillCard
          mill={millMachine}
          inventory={processing.inventory}
          isPending={isPending}
          onMill={(batches) => void onProcessRecipe("flour", batches)}
          onCollect={() => void onWork()}
          onOpenWorkshop={() => {
            panelSound();
            setShowMill(false);
            setShowWorkshop(true);
          }}
          onClose={() => {
            panelSound();
            setShowMill(false);
          }}
        />
      )}
      {showWorkshop && !showVat && (
        <WorkshopModal
          inventory={processing.inventory}
          machines={processing.machines}
          vat={vat}
          goldBalance={profile?.goldBalance ?? 0}
          unlimitedGold={profile?.unlimitedGold ?? false}
          isPending={isPending}
          onPlaceMachine={onPlaceMachine}
          onProcess={onProcessRecipe}
          onWork={onWork}
          onOpenVat={() => { panelSound(); setShowVat(true); }}
          axe={axe}
          onUpgradeAxe={onUpgradeAxe}
          greenhouse={greenhouse}
          onRaiseGreenhouse={
            beginGreenhouse
              ? () => {
                  panelSound();
                  setShowWorkshop(false);
                  beginGreenhouse();
                }
              : null
          }
          onClose={() => { panelSound(); setShowWorkshop(false); }}
        />
      )}
      {showWorkshop && showVat && (
        <FermentingVatModal
          vat={vat}
          busy={isPending("collect-vat")}
          onCollect={onCollectVat}
          onClose={() => { panelSound(); setShowVat(false); }}
        />
      )}

      {showBarn && (
        <StackAcresBarnPanel
          units={liveUnits}
          book={herdBook}
          growDay={growDay}
          gold={gold}
          onName={(unitId, name) => { panelSound(); void act({ action: "name-animal", unitId, name }); }}
          onPair={(unitId, withId) => { void act({ action: "pair-animals", unitId, withId }); }}
          onWelcome={(unitId) => { void act({ action: "welcome-young", unitId }); }}
          onGoodbye={(unitId) => { panelSound(); void act({ action: "retire", unitId }); }}
          now={new Date(nowMs)}
          today={barnToday}
          busy={["care", "pair-animals", "welcome-young", "retire"].some(pendingByPrefix)}
          hasBarn={hasBarn}
          onTend={onTendAnimal}
          onBuyCat={onHomesteadMap && !ownsCat ? () => { void act({ action: "buy-cat" }); } : null}
          catPurchaseDisabled={isPending("buy-cat")}
          onBuyDog={herdPlace.buyDog ? () => {
            panelSound();
            setShowBarn(false);
            herdPlace.buyDog?.();
          } : null}
          onRoundUp={
            roundUp.open
              ? () => {
                  panelSound();
                  setShowBarn(false);
                  roundUp.open?.();
                }
              : null
          }
          onMoveAnimals={
            openHerd
              ? () => {
                  panelSound();
                  setShowBarn(false);
                  openHerd();
                }
              : null
          }
          onClose={() => { panelSound(); setShowBarn(false); }}
        />
      )}

      {/* Refusals pop up mid-screen, over any open sheet, and fade on their own.
          The server only ever sends text written for the player
          (lib/server/public-error.ts). */}
      {error && (
        <p className="sa-notice" role="alert">
          {error}
        </p>
      )}
    </main>
  );
}

function RainNotice({ inside }: { inside: boolean }) {
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setExpired(true), 3200);
    return () => window.clearTimeout(timer);
  }, []);
  if (expired || inside) return null;
  return <div className="sa-rain" aria-label="Rainy day" role="status"><span>Rainy day · outdoor crops are watered</span></div>;
}
