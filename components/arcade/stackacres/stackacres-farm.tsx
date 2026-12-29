"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { browserSupabase } from "@/lib/supabase/browser-client";
import { serverNow, syncServerClock } from "@/lib/stackacres/server-clock";
import {
  dropCachedStackAcresView,
  SAVE_GONE_REASON,
  STACKACRES_OFFLINE_CACHE_PREFIX,
} from "@/lib/stackacres/save-visit";
import { FARM_CHANGED, farmChannelName, farmSignalIsAhead, parseFarmChanged } from "@/lib/stackacres/farm-channel";
import { STARTER_SEED_CROP, starterSeedHint } from "@/lib/stackacres/starter-seeds";
import type { TalkSituation } from "@/lib/stackacres/talk/types";
import { fenceKey, henHomeMissing, type FencePiece } from "@/lib/stackacres/fences";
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
import { useFinePointer, useLandscape, useTabletWidth } from "@/components/use-media-query";
import { rotatePrompt } from "@/lib/stackacres/rotate-prompt";
import { useLandscapeLock } from "./use-landscape-lock";
import { useBackgroundSaveFlush } from "./use-background-save-flush";
import { useAppShell } from "@/components/shell/app-shell";
import { useFarmSite } from "@/components/shell/use-farm-site";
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
import { STACKACRES_YIELDS } from "@/lib/stackacres/items";
import {
  SECRET_ITEM_CATALOGUE,
  SECRET_ITEM_IDS,
  type HiddenZoneId,
  type SecretItemId,
} from "@/lib/stackacres/secrets";
import { HOME_SECTOR, isSectorUnlocked, sectorLabel, type SectorId } from "@/lib/stackacres/sectors";
import { stackacresUpkeepDay, upkeepState, type StackAcresUpkeepState } from "@/lib/stackacres/upkeep";
import { withLocalClockUnit, type StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import { findCascadeTargets } from "@/lib/stackacres/harvest-cascade";
import {
  stockZone,
  stocksInZone,
} from "@/lib/stackacres/world";
import {
  createSoilMap,
  hasSoilTile,
  soilSlotForTile,
  type SoilTile,
} from "@/lib/stackacres/soil";

import { flourChoices } from "@/lib/stackacres/flour-choice";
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
import { machineItemLabel, type MachineItemId } from "@/lib/stackacres/machine-items";
import { FISHING_BAIT_ITEM, castTier, isFishingNight, rollBite, type Bite } from "@/lib/stackacres/fishing";
import { depthTip } from "@/lib/stackacres/fishing-feedback";
import { scoreCatch, startFishingRun } from "@/lib/stackacres/fishing-score";
import { useFishingBook } from "./use-fishing-book";
import { HEIRLOOM_UNLOCK, LEGENDS, LEGEND_UNLOCK, onFeedingSpot, recordOuting, recordTag, waterCount } from "@/lib/stackacres/fishing-trips";
import { EMPTY_FISH_LOG, kindsCaught, type FishLog } from "@/lib/stackacres/fish-log";
import { StackAcresCatchCard, type LandedFish } from "./stackacres-catch-card";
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
import {
  HUNTING_WEAPONS,
  NO_WEAPONS,
  RIFLE_HUNTING_LEVEL,
  WEAPON_LABELS,
  WEAPON_PRICES,
  type HuntingWeapon,
} from "@/lib/stackacres/hunting";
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
import { STACKACRES_TOUR_LOOK, STACKACRES_TOUR_STEPS } from "@/lib/onboarding/tour-steps";
import type { PainterName } from "./stackacres-art";
import { StackAcresBuySection } from "./stackacres-district-panel";
import { StackAcresIcon } from "./stackacres-icon";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";
import { StackAcresGreenhousePanel } from "./stackacres-greenhouse-panel";
import { TownContractsModal, type ContractActionResult } from "./TownContractsModal";
import { WorkshopModal, type ProcessedBatch, type WorkshopActionResult, type WorkSummary } from "./WorkshopModal";
import { CityLounge } from "./city-lounge";
import { FermentingVatModal, type VatActionResult } from "./FermentingVatModal";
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
import { actionToSend, canResend, type SentAction } from "@/lib/stackacres/sent-actions";
import { firstDaysChecklist, firstDaysComplete, firstDaysNext, firstDaysTip, rayAfterList, rayGreeting } from "@/lib/stackacres/first-days";
import { rayMoodGesture, rayPortrait, type RayMood } from "@/lib/stackacres/ray-portrait";
import { StackAcresMillCard } from "./stackacres-mill-card";
import { StackAcresStoryDialogue } from "./stackacres-story-dialogue";
import { useStackAcresStory, type StackAcresStoryController } from "@/lib/stackacres/story/use-stackacres-story";
import { storyEventsForAction } from "@/lib/stackacres/story/predict";
import type { StackAcresStoryView } from "@/lib/stackacres/story/state";
import type { FarmBoardView } from "@/lib/stackacres/farm-board";
import type { StoryIntent } from "@/lib/stackacres/story/dialogue";
import { TRAVELER_CATALOGUE, type TravelerId } from "@/lib/stackacres/story/travelers";
import { StackAcresMapSheet } from "./stackacres-map-sheet";
import { STORY_ITEM_CATALOGUE, isStoryItemId } from "@/lib/stackacres/story/items";
import type { CastOut, StackAcresWorldApi, TapPoint, TravelerUnlocks } from "./world-contract";
import { StackAcresToolbelt } from "./stackacres-toolbelt";
import { StackAcresKitButton } from "./stackacres-kit-button";
import { NO_PLAN, cropWaitReason, liveTools, nextSeed, resolveSmartAction, walksWithoutDigging } from "@/lib/stackacres/smart-action";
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
  isFishingGear,
  isHomesteadTool,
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
import { rentalsReturnedLine, stackacresStockNoun } from "@/lib/stackacres/catalogue";
import { herdAwayLine } from "@/lib/stackacres/herd-risk";
import { unitName } from "@/lib/stackacres/barn";
import { marketQuote, npcLine } from "@/lib/stackacres/regional-supply";
import { calendar, outdoorDays, plantingWindow, regions } from "@/lib/stackacres/regional";
import { inSeason, seedSellerLine } from "@/lib/stackacres/seed-seller";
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

function settleable(): { promise: Promise<void>; settle: () => void } {
  let settle = () => {};
  const promise = new Promise<void>((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
}

/** How many creates a tap on a made-up unit may wait for. Bounded, so a busy farm never holds a tap forever. */
function soilSquareFenceKey(tile: { tx: number; ty: number }): string {
  const { mx, my } = soilToMapTile(tile.tx, tile.ty);
  return fenceKey(mx, my);
}

function acreGateAtSoilTile(tile: { tx: number; ty: number }, owned: ReadonlySet<string>) {
  const { mx, my } = soilToMapTile(tile.tx, tile.ty);
  return acreGate(mx, my, owned);
}

const PROVISIONAL_WAIT_PASSES = 3;

const DEFAULT_RETRY_AFTER_SECONDS = 5;

const NOTICE_MS = 3200;

/** How many extra windows a batch waits for its intent to clear before sending anyway, so a stuck request never holds
 *  taps forever. */
const BATCH_FLUSH_ATTEMPTS = 3;
const RAIN_RETRY_MS = 20_000;
/** How long past the bite a slow answer about the fish is still waited for. */
const BITE_PATIENCE_MS = 1_500;

interface FarmProcessing {
  contract: StackAcresContractRow | null;
  inventory: StackAcresInventory;
  machines: MachineView[];
  wheatPlots: StackAcresWheatPlotSnapshot[];
}

interface StackAcresResponse {
  units: StackAcresUnitSnapshot[];
  /** Strictly higher than any response for an action that finished earlier (lib/server/stackacres-revision-store.ts).
   *  Absent on old responses, which are applied as they come. */
  revision?: number;
  profile: PlayerProfile | null;
  feed: number;
  water?: number;
  energy?: StackAcresEnergyAnchor;
  rainyDays?: number[];
  clock?: { offsetMs: number; serverNowMs: number; fresh?: boolean };
  empire?: EmpireSnapshot;
  grocery?: GroceryView | null;
  lounge?: LoungeView;
  groceryPaid?: number;
  groceryToLoan?: number;
  restaurant?: RestaurantView;
  bakery?: RestaurantView;
  restaurantPaid?: number;
  busSettled?: { gold: number };
  shipped?: StackAcresShipment;
  capacity: Partial<Record<StackAcresStock, number>>;
  sectors: SectorId[];
  upkeep: StackAcresUpkeepState;
  tool?: StackAcresToolTier;
  axe?: AxeLevel;
  cutters?: StackAcresCutter[];
  boughtCutter?: StackAcresBuyableCutter;
  equipment?: StackAcresEquipment[];
  boughtEquipment?: StackAcresBuyableEquipment;
  hand?: HiredHandView | null;
  skills?: SkillXp;
  fishLog?: FishLog;
  hiredHand?: true;
  handChores?: HiredHandChores;
  harvest?: {
    /** Produce credited to inventory. A harvest pays no Gold. */
    tally: { item: MachineItemId; quantity: number }[];
    crit: boolean;
    critBonus: { quantity: number }[];
    careBonus: number;
  };
  replanted?: boolean;
  replantError?: string;
  upgraded?: { to: StackAcresToolTier };
  upkeepCharged?: number;
  // Not folded into `units`: the harvest sweep that pays Gold must never reach it. Optional so an older bundle still
  // reads the response.
  wheatPlots?: StackAcresWheatPlotSnapshot[];
  machines?: (StackAcresMachineSnapshot & { canStart: boolean })[];
  inventory?: StackAcresInventory;
  contract?: StackAcresContractRow | null;
  community?: CommunitySupply;
  revival?: RevivalStages;
  cityHomes?: CityHome[];
  rentDueMs?: number | null;
  rentPaid?: number;
  influence?: number;
  contractReward?: { gold: number; influence: number };
  /** Null until one is placed; `undefined` means an old response or an optimistic patch, never "no vat". */
  vat?: VatContainer | null;
  cellar?: VatContainer | null;
  work?: WorkSummary & { goal?: ChapterGoal };
  processed?: ProcessedBatch & { goal?: ChapterGoal };
  sold?: { item: MachineItemId; quantity: number; gold: number; net: number };
  vatCollected?: { tier: 1 | 2 | 3; gold: number };
  fishCaught?: LandedFish;
  fed?: { toast: string };
  cared?: { gift: { line: string } | null };
  /** Names, ages and bloodlines (lib/stackacres/bloodlines.ts). Null with no book to read; absent on a predicted patch. */
  herd?: HerdBook | null;
  /** Only on `pair-animals` and `welcome-young`: who was paired, and who arrived. */
  paired?: { names: [string, string]; days: number };
  born?: { unitId: string; parentId: string };
  /** Set by a `settle-herd` response: who was settled, and how many of them that was today's visit for. */
  herdSettled?: { unitIds: string[]; tended: number; gift: { servings: number; line: string } | null };
  hunt?: HuntView;
  huntStarted?: HuntStarted;
  shot?: ShotOutcome;
  boughtTag?: true;
  boughtWeapon?: HuntingWeapon;
  woodNodes?: WoodNodeSnapshot[];
  workedOut?: { station: GymStationId; xp: number; level: number; leveledUp: boolean };
  landCleared?: { ground: ClearingGround; sectorOpened: boolean } | null;
  stoneNodes?: StoneNodeSnapshot[];
  forageNodes?: ForageNodeSnapshot[];
  landObstacles?: LandObstacleSnapshot[];
  fences?: FencePiece[];
  sprinklers?: Sprinkler[];
  paths?: PathPiece[];
  acres?: StackAcresAcresView;
  guardDogs?: GuardDog[];
  ownsCat?: boolean;
  made?: ChapterGoal[];
  discovery?: SecretItemId | null;
  secrets?: { held: Partial<Record<SecretItemId, number>>; boostArmed: boolean };
  secretDonations?: Record<SecretItemId, boolean>;
  greenhouse?: GreenhouseSite | null;
  cropFieldsUnlocked?: boolean;
  openingSeen?: boolean;
  soilTiles?: SoilTile[];
  seedStock?: SeedStock;
  error?: string;
  /** A refusal's own view of the units, and how fresh it is. */
  round?: { units: StackAcresUnitSnapshot[]; revision?: number };
  friendship?: Record<NpcId, StackAcresFriendshipView>;
  gift?: {
    npc: NpcId;
    outcome: GiftOutcome | "insufficient-item";
    grantedKeepsake: KeepsakeId | null;
  };
  story?: StackAcresStoryView;
  farmBoard?: FarmBoardView;
  supplyBus?: StackAcresSupplyBusView | null;
  storyResult?: {
    traveler: TravelerId;
    outcome: "met" | "already-met" | "advanced" | "completed" | "reward-required";
    granted: readonly string[];
    seeds?: { crop: StackAcresCrop; quantity: number };
  };
}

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

type StoreTab = "livestock" | "feed" | "equipment" | "hunting";

const STORE_TABS: { id: StoreTab; label: string; icon: PainterName }[] = [
  { id: "livestock", label: "Livestock", icon: "ico-egg" },
  { id: "feed", label: "Feed", icon: "ico-feed" },
  { id: "equipment", label: "Tools", icon: "ico-scythe" },
  { id: "hunting", label: "Hunting", icon: "ico-rifle" },
];

function StoreCost({ amount }: { amount: number }) {
  return (
    <span className="sa-store-cost">
      <StackAcresPixelIcon name="coin" />
      {amount.toLocaleString()}
    </span>
  );
}

function BuyQuantityControls({
  unitPrice,
  maxQuantity,
  gold,
  pending,
  noun,
  onBuy,
}: {
  noun: string;
  unitPrice: number;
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
        <span>Buy {clamped} {noun}{clamped === 1 ? "" : "s"}</span>
        <StoreCost amount={cost} />
      </button>
    </div>
  );
}

function withLocalClock(units: StackAcresUnitSnapshot[], nowMs: number, day: number): StackAcresUnitSnapshot[] {
  return units.map((unit) => withLocalClockUnit(unit, nowMs, day));
}

const NO_CLAIMS: ReadonlySet<ClaimKey> = new Set();

const OFFLINE_RETRY_MS = 5000;
/** The same refusal is not said again this soon: a drag can earn one from every square. */
const REFUSAL_REPEAT_MS = 2_500;
const ACRE_BOUGHT_READ_MS = 5_000;
const UPKEEP_RETRY_MS = 30_000;

/** Sends an action whose answer never came again, as the same intent under the same key. */
interface Replay {
  intent: string;
  sent: SentAction<Action>;
}

const FIRST_RUN_OFF = process.env.NEXT_PUBLIC_STACKACRES_SKIP_FIRST_RUN === "1";
const firstRunAsked = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("firstrun") === "1";

/** The offline copy is for show only: never authority for Gold, inventory, seeds, readiness or a write. Keyed by save
 *  generation. */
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
    if (!parsed.data?.profile?.id || !Array.isArray(parsed.data.units)) return null;
    // The copy says what time it was when it was saved. Read as the time now, the farm's clock would run that far behind.
    const { clock } = parsed.data;
    return clock ? { ...parsed.data, clock: { ...clock, serverNowMs: Date.now() } } : parsed.data;
  } catch {
    return null;
  }
}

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
  // An unknown rung must degrade to a playable one, so this is not a cast.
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
  // All four move together or not at all, so a contract never shows beside inventory from another moment.
  if (data.inventory && data.wheatPlots && data.machines) {
    fields.contract = data.contract ?? null;
    fields.inventory = data.inventory;
    fields.machines = data.machines;
    fields.wheatPlots = data.wheatPlots;
  }
  return fields;
}

function locksClicks(tool: BeltTool): boolean {
  return tool !== "hand" && tool !== "seeds";
}

/** Keyed on the visit: going back to the title starts from scratch, so the next save never opens on what the last one
 *  left in state. */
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
      <RotateScreen />
    </>
  );
}

/** Over the farm and not instead of it: a phone tilted for a moment must not walk the farmer out of the room he is in. */
function RotateScreen() {
  const farmSite = useFarmSite();
  const prompt = rotatePrompt({ mouse: useFinePointer(), wide: useTabletWidth() });
  if (useLandscape()) return null;
  return (
    <div className="sa-rotate">
      <div className="sa-rotate-ground" aria-hidden="true" />
      <div className="sa-rotate-card" role="status" aria-live="polite">
        <StackAcresLogo variant={farmSite ? "site" : "stacked"} className="sa-rotate-logo" alt="" aria-hidden="true" />
        <div className="sa-rotate-stage" aria-hidden="true">
          <span className="sa-rotate-phone">
            <span className="sa-rotate-screen" />
          </span>
          <span className="sa-rotate-farmer" />
        </div>
        <h1>{prompt.title}</h1>
        <p>{prompt.line}</p>
        <HomeScreenButton className="sa-a2hs-button is-primary" />
      </div>
    </div>
  );
}

function StackAcresFarmScreen({
  notice,
  onBackToTitle,
}: {
  notice: string | null;
  onBackToTitle: (notice?: string) => void;
}) {
  const [units, setUnits] = useState<StackAcresUnitSnapshot[]>([]);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [empire, setEmpire] = useState<EmpireSnapshot>(EMPTY_EMPIRE);
  const built = useMemo(() => builtSquares(empire.buildings), [empire.buildings]);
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
  /** This farm's clock offset, and how far the server's clock is ahead. A ref, because the map reads it every frame. */
  const clockRef = useRef({ offsetMs: 0, fresh: false });
  const [clockFresh, setClockFresh] = useState(false);
  /** While a sleep is on its way, the offset it replaced. A response that
   *  still carries that one was read before the sleep landed. */
  const sleepingFrom = useRef<number | null>(null);
  const gameHourNow = useCallback(
    () => (clockRef.current.fresh ? WAKE_HOUR : gameHourAt(serverNow(), clockRef.current.offsetMs)),
    [],
  );
  const gameDayNow = useCallback(() => gameDayAt(serverNow(), clockRef.current.offsetMs), []);
  const growDayNow = useCallback(() => growDayAt(serverNow(), clockRef.current.offsetMs), []);
  const farmNow = useCallback(() => serverNow() + clockRef.current.offsetMs, []);
  const [{ hour: clockHour, day: clockDay, growDay }, setFarmClock] = useState(() => farmClockAt(Date.now(), 0));
  const syncClock = useCallback(() => {
    const { offsetMs, fresh } = clockRef.current;
    const clock = farmClockAt(serverNow(), offsetMs);
    setFarmClock(fresh ? { ...clock, hour: WAKE_HOUR } : clock);
  }, []);
  useEffect(() => {
    const timer = window.setInterval(syncClock, 2000);
    return () => window.clearInterval(timer);
  }, [syncClock]);
  const rainy = rainyDays.includes(growDay);
  const weatherDay = useRef<number | null>(null);
  const [sleepDialog, setSleepDialog] = useState<TapPoint | null>(null);
  const [daySummary, setDaySummary] = useState<StackAcresDaySummaryData | null>(null);
  const daySummaryRef = useRef<StackAcresDaySummaryData>({ watered: 0, ready: 0, earned: 0, spent: 0 });
  const daySummaryOpen = useRef(false);
  const fieldRef = useRef<HTMLDivElement>(null);
  const [capacity, setCapacity] = useState<Partial<Record<StackAcresStock, number>>>({});
  const [toolTier, setToolTier] = useState<StackAcresToolTier>(STACKACRES_STARTING_TIER);
  const [axe, setAxe] = useState<AxeLevel>(1);
  const [cutters, setCutters] = useState<StackAcresCutter[]>([STACKACRES_STARTING_CUTTER]);
  const [pickedCutter, setPickedCutter] = useState<StackAcresCutter | null>(null);
  const [equipment, setEquipment] = useState<StackAcresEquipment[]>([]);
  const canCapacity = useMemo(() => waterCapacity(equipment), [equipment]);
  const [hand, setHand] = useState<HiredHandView | null>(null);
  const [hunt, setHunt] = useState<HuntView | null>(null);
  const [huntAssist, setHuntAssist] = useState(false);
  const [huntGuide, setHuntGuide] = useState(false);
  /** What he means to carry. What he actually takes is one he owns. */
  const [weaponPick, setWeaponPick] = useState<HuntingWeapon>("rifle");
  const ownedWeapons = hunt?.owned ?? NO_WEAPONS;
  const weapon: HuntingWeapon = ownedWeapons[weaponPick] ? weaponPick : ownedWeapons.rifle ? "rifle" : "bow";
  const weaponRef = useRef(weapon);
  useEffect(() => {
    weaponRef.current = weapon;
  }, [weapon]);
  /** Hands an answer to the hunt (hunt-game.tsx), which is set up after `act` is. */
  const beginHunt = useRef<((started: HuntStarted) => void) | null>(null);
  const settleHunt = useRef<((attemptId: string, shot: ShotOutcome) => void) | null>(null);
  const huntAssistRef = useRef(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const on = window.localStorage.getItem("sa-hunt-assist") === "1";
        huntAssistRef.current = on;
        setHuntAssist(on);
        if (window.localStorage.getItem("sa-hunt-weapon") === "bow") setWeaponPick("bow");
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
  const chooseWeapon = useCallback((pick: HuntingWeapon) => {
    setWeaponPick(pick);
    try {
      window.localStorage.setItem("sa-hunt-weapon", pick);
    } catch {
      // Blocked storage: it holds for this visit only.
    }
  }, []);
  const [skills, setSkills] = useState<SkillXp>(NO_SKILL_XP);
  const [fishLog, setFishLog] = useState<FishLog>(EMPTY_FISH_LOG);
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
  const [friendship, setFriendship] = useState<Record<NpcId, StackAcresFriendshipView>>(() => {
    const initial = {} as Record<NpcId, StackAcresFriendshipView>;
    FRIENDSHIP_NPCS.forEach((npc) => {
      initial[npc] = friendshipView(npc, freshFriendship(), new Date());
    });
    return initial;
  });
  type GiftDialogueState =
    | { phase: "greeting"; npc: NpcId; line: string }
    | {
        phase: "result";
        npc: NpcId;
        outcome: GiftOutcome | "insufficient-item";
        grantedKeepsake: KeepsakeId | null;
      };
  const [giftDialogue, setGiftDialogue] = useState<GiftDialogueState | null>(null);
  const [storyView, setStoryView] = useState<StackAcresStoryView | null>(null);
  const [farmBoard, setFarmBoard] = useState<FarmBoardView | null>(null);
  const [supplyBus, setSupplyBus] = useState<StackAcresSupplyBusView | null>(null);
  const [busOpen, setBusOpen] = useState<"homestead" | "city" | false>(false);
  const [sectors, setSectors] = useState<SectorId[]>([HOME_SECTOR]);
  const [soilTiles, setSoilTiles] = useState<SoilTile[]>([]);
  const [seedStock, setSeedStock] = useState<SeedStock>({});
  const [upkeep, setUpkeep] = useState<StackAcresUpkeepState>(() => upkeepState(0, 0));
  const [processing, setProcessing] = useState<FarmProcessing>(() => ({
    contract: null,
    inventory: emptyInventory(),
    machines: [],
    wheatPlots: [],
  }));
  const [vat, setVat] = useState<VatContainer | null>(null);
  const [cellar, setCellar] = useState<VatContainer | null>(null);
  const [clearing, setClearing] = useState<SectorId | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [offline, setOffline] = useState(() => typeof navigator !== "undefined" && !navigator.onLine);
  /** Counts presses refused while offline, so the banner can flash for each one. */
  const [offlineNudge, setOfflineNudge] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const hasLoadedOnce = useRef(false);
  const [worldReady, setWorldReady] = useState(false);
  const [worldEpoch, setWorldEpoch] = useState(0);
  /** The map itself could not be built. Trying again builds a new one. */
  const [worldFailed, setWorldFailed] = useState(false);
  const [worldAttempt, setWorldAttempt] = useState(0);
  const [pendingIntents, setPendingIntents] = useState<ReadonlySet<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [error]);
  const [nearWater, setNearWater] = useState(false);
  const [pinned, setBelt] = useState<BeltTool>("hand");
  const [wasNearWater, setWasNearWater] = useState(nearWater);
  if (nearWater !== wasNearWater) {
    setWasNearWater(nearWater);
    if (!nearWater && isFishingGear(pinned)) setBelt("hand");
  }
  const [front, setFront] = useState<FrontProbe | null>(null);
  const [kitOpen, setKitOpen] = useState(false);
  const [pickedSeed, setSeed] = useState<StackAcresCrop | null>(null);
  const seed =
    pickedSeed && (seedStock[pickedSeed] ?? 0) > 0
      ? pickedSeed
      : STACKACRES_CROPS.find((crop) => (seedStock[crop] ?? 0) > 0) ?? null;
  const [seedWheelOpen, setSeedWheelOpen] = useState(false);
  const [bagOpen, setBagOpen] = useState(false);
  const [armedLift, setArmedLift] = useState<{ tx: number; ty: number } | null>(null);
  const [hoeLifting, setHoeLifting] = useState(false);
  const hoeLifts = pinned === "hoe" && hoeLifting;
  /** The server's time, never the phone's: every timer it is held against came from the server. */
  const [nowMs, setNowMs] = useState(serverNow);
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
  const [chapterCard, setChapterCard] = useState<Chapter | null>(null);
  const [showStore, setShowStore] = useState(false);
  const [showSeedSeller, setShowSeedSeller] = useState(false);
  const [townBuyer, setTownBuyer] = useState<TownBuyerId | null>(null);
  const [showMill, setShowMill] = useState(false);
  const [ownerOpen, setOwnerOpen] = useState(false);
  useEffect(() => {
    if (!showSeedSeller) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowSeedSeller(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [showSeedSeller]);
  useEffect(() => {
    if (!showStore) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowStore(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [showStore]);
  const [storeTab, setStoreTab] = useState<StoreTab>("livestock");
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
      window.setTimeout(() => {
        setStoreSplashes((prev) => prev.filter((splash) => splash.id !== id));
      }, 520);
    },
    [],
  );
  const [showContracts, setShowContracts] = useState(false);
  const [showWorkshop, setShowWorkshop] = useState(false);
  const [showVat, setShowVat] = useState(false);
  const [showGreenhouse, setShowGreenhouse] = useState(false);
  const [showHouse, setShowHouse] = useState(false);
  const [greenhouse, setGreenhouse] = useState<GreenhouseSite | null>(null);
  const [cropFieldsUnlocked, setCropFieldsUnlocked] = useState(false);
  const [woodNodes, setWoodNodes] = useState<WoodNodeSnapshot[]>([]);
  const [stoneNodes, setStoneNodes] = useState<StoneNodeSnapshot[]>([]);
  const [forageNodes, setForageNodes] = useState<ForageNodeSnapshot[]>([]);
  const [landObstacles, setLandObstacles] = useState<LandObstacleSnapshot[]>([]);
  const [fences, setFences] = useState<FencePiece[]>([]);
  const [sprinklers, setSprinklers] = useState<Sprinkler[]>([]);
  const [paths, setPaths] = useState<PathPiece[]>([]);
  const pathAt = useMemo(() => new Set(paths.map((piece) => pathKey(piece.tx, piece.ty))), [paths]);
  const [sprinklerKind, setSprinklerKind] = useState<SprinklerKind>("wooden");
  const sprinklerAt = useMemo(() => new Map(sprinklers.map((sprinkler) => [sprinklerKey(sprinkler.tx, sprinkler.ty), sprinkler])), [sprinklers]);
  const pickCombo = useRef<ComboState | null>(null);
  /** Server answers only: an acre is never guessed. */
  const [acres, setAcres] = useState<StackAcresAcresView>(() => acresView([]));
  const ownedAcres = useMemo(() => new Set(acres.owned), [acres]);
  const [guardDogs, setGuardDogs] = useState<GuardDog[]>([]);
  const [herdBook, setHerdBook] = useState<HerdBook | null>(null);
  const [ownsCat, setOwnsCat] = useState(false);
  const [madeGoals, setMadeGoals] = useState<ChapterGoal[]>([]);
  const fencedSquares = useMemo(() => new Set(fences.map((piece) => fenceKey(piece.tx, piece.ty))), [fences]);
  const lastProcessing = useRef<Pick<StackAcresResponse, "work" | "processed" | "sold" | "vatCollected"> | null>(null);
  const takeProcessingDelta = useCallback(() => {
    const delta = lastProcessing.current;
    lastProcessing.current = null;
    return delta;
  }, []);
  const [influence, setInfluence] = useState(0);
  const [celebrate, setCelebrate] = useState<{ unitId: string } | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    // On again when the effect reruns, as React does in development. Left off, no answer is ever painted.
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [lastCollect, setLastCollect] = useState<{ text: string; nonce: number; hint?: boolean } | null>(null);
  useEffect(() => {
    if (!lastCollect) return;
    const timer = window.setTimeout(() => setLastCollect(null), lastCollect.hint ? 4400 : 2100);
    return () => window.clearTimeout(timer);
  }, [lastCollect]);
  const [rayLine, setRayLine] = useState<{ text: string; mood: RayMood; nonce: number } | null>(null);
  const [townTalk, setTownTalk] = useState<{ name: string; text: string; at: number; until: number }[]>([]);
  const [townChoices, setTownChoices] = useState<TownTalkChoices | null>(null);
  // Nothing plays until a real gesture, which browsers require before audio may start.
  const [hasStarted, setHasStarted] = useState(false);
  useLandscapeLock(hasStarted);
  // Whether Ray's seed pouch has been claimed. A cached copy never says, so an offline visit is never taken for a new
  // farm.
  const [starterClaimed, setStarterClaimed] = useState<boolean | null>(null);
  const [newFarmVisit, setNewFarmVisit] = useState(false);
  /** The same answer, readable the moment the first load lands, before a render has caught up with it. */
  const starterClaimedRef = useRef<boolean | null>(null);
  const slotRef = useRef<string | null>(null);
  const farmFetch = useCallback(async (path: string, init: RequestInit = {}) => {
    const save = slotRef.current;
    if (!save) throw new Error("Choose a farm first.");
    const headers = new Headers(init.headers);
    headers.set("X-StackAcres-Save", save);
    const response = await fetch(path, { ...init, headers });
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
  const [firstFarm, setFirstFarm] = useState(false);
  const [moviePending, setMoviePending] = useState(false);
  const willOpen = (newFarm: boolean) =>
    introOwed({ newFarm, replay: new URLSearchParams(window.location.search).get("intro") === "1", off: FIRST_RUN_OFF });

  const [wardrobe, setWardrobe] = useState<{ state: FarmerWardrobeState; owned: string[]; chosen: boolean; revision: number } | null>(null);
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
  const wornLook: FarmerLook | null = wardrobe?.state.look ?? null;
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
  const noteFirstDaysAction = useRef(firstDays.noteAction);
  useEffect(() => {
    noteFirstDaysAction.current = firstDays.noteAction;
  }, [firstDays.noteAction]);
  // The poker lobby marks the same tour as done, and a poker player's first farm still wants this one.
  const tourProfile = useMemo(
    () => (profile && firstFarm && !FIRST_RUN_OFF ? { ...profile, onboardingTourCompletedAt: null } : profile),
    [profile, firstFarm],
  );
  useOnboardingTour(tourProfile, STACKACRES_TOUR_STEPS, farmFree, STACKACRES_TOUR_LOOK);

  useStackAcresMusic(hasStarted && !openingOn, gameHourNow);
  useFarmPlaytime(hasStarted, farmFetch);

  /** An AudioContext built before a user gesture stays suspended, and every queued cue would then fire at once. */
  useEffect(() => {
    if (!hasStarted) return;
    startAmbience();
    return () => stopAmbience();
  }, [hasStarted]);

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

  /** Action sounds follow the app-wide mute, not the background-sound toggle. */
  useEffect(() => {
    setFarmSfxMuted(!soundEnabled);
  }, [soundEnabled]);

  const [place, setPlace] = useState<ZoneId>("farmstead");
  /** Where the finger that started the request landed. A ref: it must not be a frame behind the response that reads
   *  it. */
  const tapAnchor = useRef<TapPoint | null>(null);
  const [useBait, setUseBait] = useState(false);
  const baitOnHook = useRef(false);

  /** The fish `catch-fish` just landed, kept until the gauge is off the
   *  screen and the map can show it jumping out (see `onWorldFishHooked`). */
  const landedFish = useRef<LandedFish | null>(null);
  /** Whether the cast in the water went in baited, whatever the toggle says since. */
  const baitOnCast = useRef(false);
  /** What is under the float, on its way from the server (`onWorldCastOut`). */
  const biteAsked = useRef<Promise<{ bite: Bite; hookedAt: number } | null> | null>(null);
  /** A fight has the screen: everything pinned over the map steps aside. */
  const [fighting, setFighting] = useState(false);
  const { book, load: loadBook, update: updateBook } = useFishingBook(farmFetch);
  const angler = { book, log: fishLog, update: updateBook };
  const anglerSave = useRef("");
  const [fishingRun, setFishingRun] = useState(() => startFishingRun());
  const [catchCard, setCatchCard] = useState<{ fish: LandedFish; tip: string | null } | null>(null);
  /** What each solo collect's response said, by crop, for `triggerCascade` to read once `act` has resolved. */
  const lastHarvests = useRef(new Map<string, { crit: boolean; units: StackAcresUnitSnapshot[] }>());
  /** The idempotency key of each action whose fate is unknown (a dropped connection). Pressing again reuses it, so it
   *  is a retry and not a second purchase. */
  const pendingKeys = useRef(new Map<string, SentAction<Action>>());
  /** Intents already out. A ref, not state: two presses in one frame would both read the old state. */
  const inFlight = useRef(new Set<string>());
  const unanswered = useRef(new Set<Promise<ContractActionResult>>());
  const actionsSent = useRef(0);
  const batchWindows = useRef(new Map<BatchableAction, { window: ActionBatchWindow; timer: number | null }>());
  const uncertainActions = useRef(new Map<string, SentAction<Action>>());
  const flushSowRef = useRef<() => void>(() => undefined);
  const transitionInProgress = useRef(false);
  const drainInProgress = useRef<Promise<boolean> | null>(null);
  const [savingFarm, setSavingFarm] = useState(false);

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
  /** Outstanding `place-soil-tile` requests by `tx,ty`. Sowing awaits its bed, or the server may not find it yet. */
  const pendingSoilPlacements = useRef(new Map<string, Promise<ContractActionResult>>());
  const swingTails = useRef(new Map<string, Promise<void>>());
  /** Numbers each queued swing, so swings at one target never share an in-flight mark or a retry key. */
  const swingSeq = useRef(0);
  /** Unit-creating requests still out. Until one lands, its crop has a made-up id the server would reject. */
  const pendingUnitCreates = useRef(new Set<Promise<unknown>>());
  /** What every guess in the air is holding: an answer paints everything except these
   *  (lib/stackacres/pending-guesses.ts). */
  const heldGuesses = useRef(new GuessClaims());
  /** The farm as the last accepted answer had it: what a guess that lets go is put back to. */
  const confirmedFarm = useRef<Partial<FarmFields>>({});

  const gold = profile?.unlimitedGold
    ? Number.MAX_SAFE_INTEGER
    : (profile?.goldBalance ?? 0);

  const needGold = (price: number) => `Need ${(price - gold).toLocaleString()} more Gold`;

  const isPending = useCallback(
    (intent: string) => pendingIntents.has(intent),
    [pendingIntents],
  );
  const pendingByPrefix = useCallback(
    (prefix: string) => {
      for (const intent of pendingIntents) {
        if (intent === prefix || intent.startsWith(`${prefix}:`)) return true;
      }
      return false;
    },
    [pendingIntents],
  );
  /** For `act` to read when a response lands. A ref: as a dependency it would rebuild every handler on each tick. */
  const unitsRef = useRef(units);
  useEffect(() => {
    unitsRef.current = units;
  }, [units]);

  const unitsFromLastCreate = useRef<StackAcresUnitSnapshot[] | null>(null);

  /** `body` with made-up unit ids replaced by the real ones, or null when one cannot be matched. What they were is
   *  read before the wait, because the response replaces the list. */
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

  /** How fresh the farm on screen is. Two actions can answer out of order, and an older answer must not undo a newer
   *  one. */
  const revisionRef = useRef(-1);
  const acceptRevision = useCallback((revision: number | undefined, sameToo: boolean): boolean => {
    if (revision === undefined) return true;
    if (revision < revisionRef.current || (revision === revisionRef.current && !sameToo)) return false;
    revisionRef.current = revision;
    return true;
  }, []);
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

  const settleGuess = useCallback(
    (keys: Iterable<ClaimKey>) => {
      const freed = heldGuesses.current.release(keys);
      if (freed.size > 0) layFarm(confirmedFarm.current, { base: "prev", keys: freed });
    },
    [layFarm],
  );

  const applyResponse = useCallback((data: Partial<StackAcresResponse>, own: ReadonlySet<ClaimKey> = NO_CLAIMS, sameToo = false) => {
    // A stale response is dropped whole, never merged field by field: that mix was never a real state of the farm.
    if (!acceptRevision(data.revision, sameToo)) return false;
    const fields = farmFieldsOf(data);
    confirmedFarm.current = { ...confirmedFarm.current, ...fields };
    layFarm(fields, { base: "next", keys: heldGuesses.current.heldBesides(own) });
    if (data.clock) {
      const { offsetMs, serverNowMs, fresh } = data.clock;
      // Keep a sleep's own guess over a response read before it landed.
      const stale = sleepingFrom.current !== null && offsetMs === sleepingFrom.current;
      const held = stale ? clockRef.current.offsetMs : fresh ? offsetAfterSleep(serverNowMs, offsetMs) : offsetMs;
      clockRef.current = { offsetMs: held, fresh: fresh === true };
      syncServerClock(serverNowMs);
      setNowMs(serverNow());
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
    if (data.profile?.id && slotRef.current) {
      const key = `${data.profile.id}:${slotRef.current}`;
      if (key !== anglerSave.current) {
        anglerSave.current = key;
        loadBook(key);
        try {
          setFishingRun(startFishingRun(Number(localStorage.getItem(`sa-fishing-best:${key}`))));
        } catch {
          setFishingRun(startFishingRun());
        }
      }
    }
    if (data.fishLog) setFishLog(data.fishLog);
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
  }, [acceptRevision, layFarm, loadBook, syncClock]);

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
      soilTiles,
      forageNodes,
      landObstacles,
      woodNodes,
      stoneNodes,
      fences,
      ownedAcres: acres.owned,
      inventory: processing.inventory,
      wheatPlots: processing.wheatPlots,
      machines: processing.machines,
      nowMs: serverNow(),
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
    const slot = slotRef.current;
    if (slot === null) return;
    let ok = false;
    // The weather, the boards and the clock change without a new revision. A read no action overlapped is the latest
    // word on them, and on a cached farm of the same revision.
    const sentBefore = actionsSent.current;
    const quiet = unanswered.current.size === 0 && batchWindows.current.size === 0;
    try {
      const response = await farmFetch("/api/stackacres", { cache: "no-store" });
      if (response.status === 429) return;
      if (response.status === 401) {
        window.location.reload();
        return;
      }
      // Treat a 5xx on the first load like a dropped read and show the cached farm. Not a 4xx, which says something
      // about this player.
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
        if (applyResponse(data, NO_CLAIMS, quiet && actionsSent.current === sentBefore && batchWindows.current.size === 0)) cacheStackAcresView(data, slot);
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
    } finally {
      if (mounted.current) {
        if (ok) {
          hasLoadedOnce.current = true;
          setLoadFailed(false);
          setLoaded(true);
        } else if (!hasLoadedOnce.current) {
          setLoadFailed(true);
        }
      }
    }
  }, [applyResponse, farmFetch]);

  const retryLoad = useCallback(() => {
    setLoadFailed(false);
    if (worldFailed) {
      setWorldFailed(false);
      setWorldAttempt((n) => n + 1);
    }
    void refresh();
  }, [refresh, worldFailed]);

  // The first read waits for the title screen, so a farm from another save is never on screen.
  const loadSave = useCallback(
    async (slot: string) => {
      slotRef.current = slot;
      await refresh();
    },
    [refresh],
  );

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

  // The browser only says "online" after a real drop. One failed read of the farm needs asking again.
  useEffect(() => {
    if (!offline) return;
    const timer = window.setInterval(() => {
      if (navigator.onLine) void refresh();
    }, OFFLINE_RETRY_MS);
    return () => window.clearInterval(timer);
  }, [offline, refresh]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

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

  const barnToday = useMemo(() => stackacresExchangeDay(new Date(nowMs)), [nowMs]);
  const barnCards = useMemo(
    () => barnCardsFor(liveUnits, new Date(nowMs), barnToday),
    [liveUnits, nowMs, barnToday],
  );
  const barnWaiting = barnCards.filter((card) => card.canTend || card.status === "hungry").length;
  const hasBarn = processing.machines.some((machine) => machine.kind === "barn");

  const mergedSoilTiles = soilTiles;

  const soilMapForTiles = useMemo(() => createSoilMap(mergedSoilTiles), [mergedSoilTiles]);

  const anyWorking = units.some(
    (unit) =>
      unit.state === "working" ||
      unit.state === "hungry" ||
      unit.state === "dry" ||
      unit.state === "ready",
  ) ||
    energy.level < ENERGY_REGEN_CAP ||
    (cellar !== null && cellar.status !== "empty") ||
    processing.machines.some((machine) => machine.standingRecipe !== null);
  useEffect(() => {
    if (!anyWorking) return;
    const timer = window.setInterval(() => setNowMs(serverNow()), 1000);
    return () => window.clearInterval(timer);
  }, [anyWorking]);

  /** Through a ref: the story hook's `submit` calls `act`, and `act` calls the hook's `noteEvent`. */
  const storyRef = useRef<StackAcresStoryController | null>(null);

  /** Answers what became of the action, for callers with something of their own to undo. */
  const performAction = useCallback(
    async (requested: Action, options?: { after?: Promise<unknown>; replay?: Replay }): Promise<ContractActionResult> => {
      if (offline || (typeof navigator !== "undefined" && !navigator.onLine)) {
        const message = "You are offline. Reconnect to save farm actions.";
        // The banner already says so. A red message on top of it covered the banner; a nudge shows the press was felt.
        if (mounted.current) {
          if (offline) setOfflineNudge((count) => count + 1);
          else setError(message);
        }
        return { ok: false, message };
      }
      // Everything the press changes on screen happens before the first await; only the request waits for a sowing or
      // a bed still in the air.
      const provisional = unitIdsIn(requested).some(isOptimisticUnitId);
      // Swings at one target queue rather than drop (lib/stackacres/swing-queue.ts).
      const swingTarget = options?.replay ? null : queuedSwingTarget(requested);
      const swingAhead = swingTarget ? swingTails.current.get(swingTarget) : undefined;
      const waits = provisional || options?.after !== undefined || swingAhead !== undefined;
      // Any other second press at something already being asked about is a duplicate.
      const pressIntent = options?.replay
        ? options.replay.intent
        : swingTarget ? queuedSwingIntent(swingTarget, ++swingSeq.current) : intentOf(requested);
      if (inFlight.current.has(pressIntent)) {
        return { ok: false, message: "That is already on its way." };
      }
      setError(null);
      // Where this tap was. By the time a harvest is answered the player may be on the next bed.
      const pickedAt = tapAnchor.current;
      // Assume the server says yes. The guess is held until this action lets go in `finally`, which also undoes it on
      // a refusal.
      const guessedFrom = buildPredictContext();
      const patch = predictStackAcresAction(requested, guessedFrom);
      const optimisticApplied = patch !== null;
      if (swingAhead && !patch) {
        tapAnchor.current = null;
        return { ok: false, message: "There is nothing left to swing at." };
      }
      markInFlight(pressIntent);
      const swingGate = swingTarget ? settleable() : null;
      if (swingTarget && swingGate) swingTails.current.set(swingTarget, swingGate.promise);
      if (patch && (requested.action === "chop-tree" || requested.action === "mine-stone")) {
        const tree = requested.action === "chop-tree";
        const swing = tree ? predictedTreeSwing(requested.nodeId, guessedFrom) : predictedStoneSwing(requested.nodeId, guessedFrom);
        if (swing) {
          if (tapAnchor.current) world.current?.floatAt(tapAnchor.current, swingFloatText(swing), "gain");
          world.current?.swingHit(tree ? `tree:${requested.nodeId}` : requested.nodeId, swing.left, swing.total, swing.item);
        }
      }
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
      // A made-up crop is already held by its own sowing; holding it here too would leave it standing beside the real
      // one.
      const ownClaims = new Set(
        createsStackAcresUnit(requested) ? guessed : guessed.filter((key) => !isClaimOnUnit(key, isOptimisticUnitId)),
      );
      heldGuesses.current.claim(ownClaims);
      if (patch) layFarm(patch, { base: "prev", keys: new Set(guessed) });
      const purchaseCue = purchaseCueText(requested);
      if (purchaseCue) setLastCollect({ text: purchaseCue, nonce: Date.now() });
      const createGate = createsStackAcresUnit(requested) ? settleable() : null;
      if (createGate) pendingUnitCreates.current.add(createGate.promise);
      let body: Action = requested;
      let intent = pressIntent;
      // False when the real target is another request's, whose in-flight mark this must not clear.
      let ownsIntent = true;
      // Set only once the outcome is known. Until then the key survives, so the next press is a retry. A resolved
      // `fetch` is not enough: the body may not parse.
      let answered = false;
      let sent: SentAction<Action> | undefined;
      try {
        if (options?.after) await Promise.allSettled([options.after]);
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
          // The sowing's answer swapped in the real crop, undoing the guess above, so guess again for just the
          // touched units.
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
        // A key held from an attempt that never came back makes this a retry; otherwise this is a new intent.
        sent = options?.replay?.sent ?? actionToSend(pendingKeys.current.get(intent), body, newIntentKey, Date.now());
        const { key } = sent;
        pendingKeys.current.set(intent, sent);
        for (const event of storyEventsForAction(body, { units: unitsRef.current })) {
          storyRef.current?.noteEvent(event);
        }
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
          refusedSound();
          // Nothing was written. The refusal carries the true round, so paint it.
          applyResponse(
            {
              ...(data.round ? { units: data.round.units, revision: data.round.revision } : {}),
              ...(data.profile ? { profile: data.profile } : {}),
            },
            ownClaims,
          );
          if (purchaseCue) setLastCollect(null);
          if (!data.round) {
            setError(data.error ?? "That did not go through.");
          } else if (body.action === "collect") {
            setLastCollect(null);
          }
          // Re-read: a refused bed or fence may already stand on the server, and a 500 can mean part of it was saved.
          const stockOrOrder = body.action === "restaurant-stock" || body.action === "pass-contract" || body.action === "fulfill-contract";
          if (optimisticApplied || waits || response.status >= 500 || stockOrOrder) {
            window.setTimeout(() => void refresh(), 0);
          }
          // A banner already says it when the refusal came without a farm to paint.
          return { ok: false, message: data.error ?? "That did not go through.", unsaid: Boolean(data.round && data.error) };
        }
        const levelUps = data.skills && skillXpSeen.current ? levelUpsBetween(skillXpSeen.current, data.skills) : [];
        const confirmedBefore = confirmedFarm.current.units ?? [];
        const goldBefore = confirmedFarm.current.profile?.goldBalance;
        const seedsBefore = confirmedFarm.current.seedStock;
        if (applyResponse(data, ownClaims)) {
          if (slotRef.current !== null) cacheStackAcresView(data, slotRef.current);
          const planting = (body.action === "stock" && body.stock === STARTER_SEED_CROP) || data.replanted;
          if (planting && seedsBefore && data.seedStock && !guessedFrom.machines.some((machine) => machine.kind === "counter")) {
            const hint = starterSeedHint(seedsBefore, data.seedStock);
            if (hint) setLastCollect({ text: hint, nonce: Date.now(), hint: true });
          }
          const moved = data.profile && goldBefore !== undefined ? data.profile.goldBalance - goldBefore : 0;
          if (moved > 0) daySummaryRef.current.earned += moved;
          else daySummaryRef.current.spent -= moved;
        }
        noteFirstDaysAction.current(body, data.harvest?.tally ?? []);
        if (body.action === "water") {
          const beforeById = new Map(confirmedBefore.map((unit) => [unit.id, unit]));
          const actuallyWatered = (data.units ?? []).filter(
            (unit) => isStackAcresCrop(unit.stock) && !beforeById.get(unit.id)?.isWatered && unit.isWatered,
          );
          daySummaryRef.current.watered += new Set(actuallyWatered.map((unit) => unit.id)).size;
        }
        if (body.action === "settle-rent" && data.rentPaid) {
          setLastCollect({ text: `Rent deposited · +${data.rentPaid.toLocaleString()} Gold`, nonce: Date.now() });
        }
        if (daySummaryOpen.current) setDaySummary({ ...daySummaryRef.current });
        // What a tap on the just-made crop will match its provisional id
        // against, recorded before React has committed the list above.
        if (createGate && data.units) unitsFromLastCreate.current = data.units;
        const anchor = tapAnchor.current;
        if ((body.action === "collect" || body.action === "replant") && data.harvest) {
          const { harvest } = data;
          const single = body.action === "collect" && body.unitIds?.length === 1 ? body.unitIds[0] : null;
          if (body.action === "collect" && single) {
            lastHarvests.current.set(single, { crit: harvest.crit, units: data.units ?? [] });
          }
          const landed = harvest.tally.filter((line) => line.quantity > 0);
          if (pickedAt && landed.length > 0) {
            world.current?.floatAt({ x: pickedAt.x, y: pickedAt.y + 16 }, landed.map((line) => `+${machineItemLabel(line.item, line.quantity)}`).join(" · "), "gain");
          }
          const sounded = single ? undefined : unitsRef.current.find((candidate) => candidate.state === "ready");
          if (sounded) collectSound(sounded.stock);
          if (body.action === "collect" && single) setCelebrate({ unitId: single });
          // `1 + critBonus`: the label reads as a total.
          if (body.action === "collect" && single && harvest.crit && harvest.critBonus.length > 0) {
            const total = harvest.tally.reduce((sum, line) => sum + line.quantity, 0);
            const bonus = harvest.critBonus.reduce((sum, line) => sum + line.quantity, 0);
            world.current?.celebrateCrit(single, total > bonus ? total / (total - bonus) : 1 + bonus);
          }
          const taken = body.action === "collect" ? new Set(body.unitIds ?? []) : null;
          const returned = taken ? guessedFrom.units.filter((unit) => taken.has(unit.id) && isLivestock(unit.stock) && !unit.permanent) : [];
          const goodbye = rentalsReturnedLine(returned.map((unit) => unit.stock));
          const cared = harvest.careBonus > 0 ? `Well cared for: +${harvest.careBonus} produce` : null;
          if (cared || goodbye) setLastCollect({ text: [cared, goodbye].filter(Boolean).join(". "), nonce: Date.now() });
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
        if (body.action === "fulfill-contract" && data.contractReward) {
          goldSound();
          setLastCollect({
            text: `Order filled · +${data.contractReward.gold.toLocaleString()} Gold`,
            nonce: Date.now(),
          });
        }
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
        if (body.action === "catch-fish" && data.fishCaught) {
          landedFish.current = data.fishCaught;
        }
        // A hunt moves no Gold either. `start-hunt` says whose trail it is and the map plays the hunt against exactly
        // that; `take-shot` says how the arrows were settled.
        if (body.action === "start-hunt" && data.huntStarted) beginHunt.current?.(data.huntStarted);
        if (body.action === "take-shot" && data.shot) settleHunt.current?.(body.attemptId, data.shot);
        if (body.action === "buy-hunting-weapon" && data.boughtWeapon) {
          goldSound();
          setLastCollect({ text: `${WEAPON_LABELS[data.boughtWeapon]} bought.`, nonce: Date.now() });
        }
        if (body.action === "buy-hunting-tag" && data.boughtTag) {
          goldSound();
          setLastCollect({ text: "Hunting Tag bought.", nonce: Date.now() });
        }
        if (data.landCleared) {
          const { sectorOpened, ground } = data.landCleared;
          if (sectorOpened && isClearableSector(ground)) setLastCollect({ text: `${sectorLabel(ground)} is yours!`, nonce: Date.now() });
        }
        if (body.action === "tap-secret-zone" && data.discovery) {
          const found = SECRET_ITEM_CATALOGUE[data.discovery];
          goldSound();
          setLastCollect({ text: `${found.icon} Found the ${found.label}!`, nonce: Date.now() });
          if (anchor) world.current?.floatAt(anchor, `${found.icon} ${found.label}!`, "gain");
        }
        if (body.action === "work-out" && data.workedOut && anchor) {
          const def = GYM_STATIONS[data.workedOut.station];
          world.current?.gymSession(data.workedOut.station);
          world.current?.floatAt(anchor, `+${data.workedOut.xp} Fitness · -${def.energy} energy`, "gain");
          if (data.workedOut.leveledUp) setLastCollect({ text: `Fitness is now level ${data.workedOut.level}. Hard work wears you out less.`, nonce: Date.now() });
        }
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
        if (body.action === "story-turn-in" && data.storyResult) {
          if (data.storyResult.outcome === "advanced") {
            questStepSound();
            world.current?.emote(data.storyResult.traveler, "note");
          }
          if (data.storyResult.outcome === "completed") {
            goldSound();
            world.current?.emote(data.storyResult.traveler, "sparkle");
          }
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
        if (sent) uncertainActions.current.set(intent, sent);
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
        if (swingTarget && swingGate) {
          swingGate.settle();
          if (swingTails.current.get(swingTarget) === swingGate.promise) swingTails.current.delete(swingTarget);
        }
        if (ownsIntent) clearInFlight(intent);
        // A queued swing's key is its own: the next press is a new swing, never a retry of this one.
        if (answered) uncertainActions.current.delete(intent);
        if (answered || swingTarget) pendingKeys.current.delete(intent);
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

  const act = useCallback((body: Action, options?: { after?: Promise<unknown>; replay?: Replay }) => {
    actionsSent.current += 1;
    const pending = performAction(body, options);
    unanswered.current.add(pending);
    void pending.then(() => unanswered.current.delete(pending), () => unanswered.current.delete(pending));
    return pending;
  }, [performAction]);

  const lastRefusal = useRef({ text: "", at: 0 });
  /** For a tap that shows nothing of its own when the farm says no: the reason, where it was tapped or as a notice. */
  const ask = useCallback((body: Action, options?: { after?: Promise<unknown> }) => {
    const at = tapAnchor.current;
    void act(body, options).then((result) => {
      if (result.ok || !result.unsaid) return;
      const said = lastRefusal.current;
      const now = Date.now();
      if (said.text === result.message && now - said.at < REFUSAL_REPEAT_MS) return;
      lastRefusal.current = { text: result.message, at: now };
      if (at) world.current?.floatAt(at, result.message, "deny");
      else setLastCollect({ text: result.message, nonce: now });
    });
  }, [act]);

  const flushBatchRef = useRef<(kind: BatchableAction, attempt: number) => void>(() => undefined);

  const flushBatch = useCallback(
    (kind: BatchableAction, attempt: number): void => {
      const entry = batchWindows.current.get(kind);
      if (!entry) return;
      if (entry.timer !== null) window.clearTimeout(entry.timer);
      batchWindows.current.delete(kind);
      const collecting = kind === "collect" ? unitsBeingCollected(inFlight.current) : null;
      const body = actionForUnits(
        kind,
        collecting ? entry.window.queued.filter((id) => !collecting.has(id)) : entry.window.queued,
      );
      if (!body) return;
      // The same request can still be out. Waiting a window beats these taps being refused as duplicates.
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

  /** The first press goes out at once; presses within the window after it ride one plural request. */
  const tapBatched = useCallback(
    (kind: BatchableAction, unitId: string): void => {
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

  useEffect(() => () => flushFarmQueues(), [flushFarmQueues]);

  const drainFarm = useCallback(() => {
    // Resume, sleep and leave can overlap: share the outcome, so two events never retry the same uncertain intent.
    if (drainInProgress.current) return drainInProgress.current;
    const drain = async () => {
      do {
        flushFarmQueues();
        await Promise.all([...unanswered.current]);
      } while (unanswered.current.size || batchWindows.current.size);
      // A lost reply may already be committed. Retry the same intent key before
      // leaving, so a false rollback does not become the last thing the player sees.
      // Any answer settles it, a refusal included: performAction drops it from the map.
      let expired = false;
      for (const [intent, sent] of [...uncertainActions.current]) {
        if (canResend(sent, Date.now())) await act(sent.body, { replay: { intent, sent } });
        else {
          uncertainActions.current.delete(intent);
          pendingKeys.current.delete(intent);
          expired = true;
        }
      }
      if (uncertainActions.current.size) {
        await refresh();
        setError("Some farm actions could not be confirmed. Check your connection and try again.");
        return false;
      }
      if (expired) await refresh();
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

  useLayoutEffect(() => {
    if (!story.view) return;
    const unlocked: Record<string, boolean> = {};
    for (const [id, traveler] of Object.entries(story.view.travelers)) unlocked[id] = traveler.unlocked;
    world.current?.setTravelerUnlocks(unlocked as TravelerUnlocks);
  }, [story.view]);

  const clearingProgress = useMemo(
    () =>
      clearing && isClearableSector(clearing)
        ? landClearingProgress(clearing, landObstacles)
        : { cleared: 0, total: 0 },
    [clearing, landObstacles],
  );

  // The way to the first loaf, until it is baked. Ray says it once a visit, and once unasked when his list is done.
  const loafStep = useRef<string | null>(null);
  const rayPointed = useRef(false);
  const rayJob = farmBoard?.lines.some((line) => line.code === "easy_visit_ray" && !line.complete) ?? false;
  const cropTip = useRef<string | null>(null);
  const onWorldRayTap = useCallback(() => {
    if (rayJob && !inFlight.current.has("reach-quest-place")) void act({ action: "reach-quest-place", placeId: "ray_porch" });
    const state = firstDays.state ?? { done: ["letter"], hidden: true };
    if (!state.hidden && cropTip.current) {
      setRayLine({ text: cropTip.current, mood: "happy", nonce: Date.now() });
      return;
    }
    if (!state.hidden && loafStep.current && firstDaysComplete(state) && !rayPointed.current) {
      rayPointed.current = true;
      setRayLine({ text: rayAfterList(loafStep.current), mood: "happy", nonce: Date.now() });
      return;
    }
    if ((state.hidden || !firstDaysNext(state)) && world.current?.startTalk("ray")) return;
    setRayLine({ ...rayGreeting(state, gameHourNow(), rainy), nonce: Date.now() });
  }, [firstDays.state, gameHourNow, rainy, rayJob, act]);

  const onWorldTravelerTap = useCallback(
    (traveler: TravelerId, at: TapPoint) => {
      if (traveler === "ivy" || traveler === "pierre") {
        const view = story.view?.travelers[traveler];
        const hasSomethingToSay = view && view.unlocked && !view.done && (!view.met || view.ready);
        if (!hasSomethingToSay && view?.unlocked && world.current?.startTalk(traveler)) return;
      }
      story.open(traveler, at);
    },
    [story],
  );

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
    // On a conflict (409) take the server's look and say so; saving again is the player's call.
    if (data?.wardrobe && typeof data.revision === "number") {
      wardrobeRevisionRef.current = data.revision;
      setWardrobe({ state: data.wardrobe, owned: data.owned ?? [], chosen: data.chosen ?? true, revision: data.revision });
    }
    if (!response.ok || !data?.wardrobe) return data?.error ?? "That did not go through.";
    if (data.profile) setProfile(data.profile);
    return null;
  }, [farmFetch]);

  const onWorldHouseTap = useCallback(() => {
    panelSound();
    setShowHouse(true);
  }, []);

  const onWorldBedTap = useCallback(
    (at: TapPoint) => {
      if (!canSleepAt(gameHourNow())) {
        refusedSound();
        setLastCollect({ text: NOT_SLEEPY, nonce: Date.now() });
        return;
      }
      panelSound();
      setSleepDialog(at);
    },
    [gameHourNow],
  );

  /** Everything pressed before bed is answered first: arriving after the sleep it would count for the wrong day. */
  const onSleep = useCallback(() => {
    if (transitionInProgress.current) return;
    setSleepDialog(null);
    const whileDark = async () => {
      if (!(await drainFarm())) return;
      const from = clockRef.current.offsetMs;
      const morning = offsetAfterSleep(serverNow(), from);
      sleepingFrom.current = from;
      clockRef.current = { ...clockRef.current, offsetMs: morning };
      syncClock();
      try {
        const result = await act({ action: "sleep" });
        if (!result.ok) {
          // Only this guess is taken back, never an offset the server has sent since.
          if (clockRef.current.offsetMs === morning) clockRef.current = { ...clockRef.current, offsetMs: from };
          syncClock();
          window.setTimeout(() => void refresh(), 0);
        } else {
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

  const onEat = useCallback((item: FoodItem) => act({ action: "eat", item }), [act]);
  /** No optimistic patch: this moves Gold. */
  const onClaimBoard = useCallback((code: string) => act({ action: "claim-farm-board", code }), [act]);
  const builtKinds = useMemo(
    () => new Set(processing.machines.map((machine) => machine.kind)),
    [processing.machines],
  );
  const builtKindsRef = useRef(builtKinds);
  useEffect(() => {
    builtKindsRef.current = builtKinds;
  });
  const made = useMemo(() => new Set(madeGoals), [madeGoals]);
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

  const onGiveGift = useCallback(
    (npc: NpcId, item: MachineItemId) => {
      ask({ action: "give-gift", npc, item });
    },
    [ask],
  );

  const onSeed = useCallback(
    (stock: StackAcresStock) => {
      sowSound();
      ask({ action: "stock", stock });
    },
    [ask],
  );
  const onBuyOutright = useCallback(
    (stock: StackAcresStock) => {
      buySound();
      ask({ action: "buy-stock", stock });
    },
    [ask],
  );
  const onExpand = useCallback(
    (stock: StackAcresStock) => {
      expandSound();
      ask({ action: "expand-capacity", stock });
    },
    [ask],
  );

  const openMap = useCallback(() => {
    mapSound();
    setShowMap(true);
  }, []);
  const readMapPin = useCallback(() => world.current?.mapPin() ?? null, []);

  const [placeTag, setPlaceTag] = useState<{ name: string; n: number } | null>(null);
  const [onEmpireMap, setOnEmpireMap] = useState(false);
  const [onGroceryMap, setOnGroceryMap] = useState(false);
  const [onRestaurantMap, setOnRestaurantMap] = useState(false);
  const [inside, setInside] = useState(false);
  const [loungeOpen, setLoungeOpen] = useState(false);
  const arriveInLounge = useRef(new URLSearchParams(window.location.search).get("lounge") === "1");
  const [loungeCompact, setLoungeCompact] = useState(false);
  const [onHomesteadMap, setOnHomesteadMap] = useState(true);
  const settleIn = useCallback((name: string) => {
    setOnHomesteadMap(name === "The Homestead");
    if (name !== "The Homestead") setBelt((held) => (isHomesteadTool(held) ? "hand" : held));
    setOnEmpireMap(name === "The Far Field");
    setHuntGuide(false);
    setOnGroceryMap(name === "The Market");
    const kitchen = name === "The Restaurant" || name === "The Bakery";
    setOnRestaurantMap(kitchen);
    setEnteringKitchen(false);
    setVenue(name === "The Bakery" ? "bakery" : "restaurant");
    setInside(name === "Barn" || name === "Workshop" || name === "Your House" || name === "The Market" || name === "The Lantern Lounge" || name === "The Gym" || name === "The Post Office" || kitchen);
    if (name !== "The Market") setDesk(null);
  }, []);
  const onPlaceEntered = useCallback((name: string) => {
    setPlaceTag((was) => ({ name, n: (was?.n ?? 0) + 1 }));
    settleIn(name);
  }, [settleIn]);
  useEffect(() => {
    if (!placeTag) return;
    const timer = window.setTimeout(() => setPlaceTag(null), 1900);
    return () => window.clearTimeout(timer);
  }, [placeTag]);

  const farmerTile = useCallback(() => world.current?.farmerTile() ?? null, []);
  const stepOutside = useCallback(() => world.current?.stepOutside() ?? null, []);
  const buildingGround = useMemo<FarmGround>(
    () => ({
      beds: soilTiles, sprinklers, fences, paths, dogs: guardDogs, units: liveUnits, greenhouse,
      cleared: new Set(landObstacles.filter((obstacle) => obstacle.cleared).map((obstacle) => obstacle.id)),
    }),
    [soilTiles, sprinklers, fences, paths, guardDogs, liveUnits, greenhouse, landObstacles],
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
    ownedAcres: acres.owned,
  });
  const herdPlace = useHerdPlace({ active: onHomesteadMap || onEmpireMap, area: onEmpireMap ? "empire" : "homestead", units: liveUnits, dogs: guardDogs, gold, act });
  const openHerd = herdPlace.open;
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
    stepOutside,
  });
  const beginGreenhouse = greenhousePlace.begin;
  const retryUpkeepAfter = useRef(0);
  const onAcreBought = useCallback(() => {
    // Its first day's upkeep is due at once. Let this be read before that notice replaces it.
    retryUpkeepAfter.current = serverNow() + ACRE_BOUGHT_READ_MS;
    setLastCollect({ text: "This acre is yours. Dig, plant and build on it.", nonce: Date.now() });
  }, []);
  const acreDeed = useAcreDeed({
    onBought: onAcreBought,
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
      world.current?.enterKitchen(selectedKitchen.state!);
    }, 0);
    const failed = window.setTimeout(() => setEnteringKitchen(false), 15_000);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(failed);
    };
  }, [enteringKitchen, selectedKitchen]);

  const flour = useMemo(
    () => flourChoices(processing.inventory, processing.contract, processing.machines, bakeryView),
    [processing, bakeryView],
  );
  const restaurant = useRestaurant({
    flour,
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

  const arranging = build.buildMode || arrange.buildMode || restaurant.buildMode || herdPlace.buildMode || greenhousePlace.buildMode;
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
      for (const id of targets) world.current?.popUnit(id);
      const chained = await act({ action: "collect", unitIds: targets });
      if (chained.ok) world.current?.celebrateCascade(targets);
    },
    [act],
  );

  const onTendAnimal = useCallback(
    (unitId: string) => {
      world.current?.animalReact(unitId, "love");
      ask({ action: "care", unitId });
    },
    [ask],
  );

  const feedPen = useCallback(
    (zone: ZoneId) => {
      const resident = liveUnits.find((unit) => stockZone(unit.stock) === zone);
      if (resident) feedSound(resident.stock);
      for (const unit of liveUnits) if (unit.state === "hungry" && stockZone(unit.stock) === zone) world.current?.animalReact(unit.id, null);
      world.current?.farmerAction("harvest");
      ask({ action: "feed-pen", zone });
    },
    [ask, liveUnits],
  );

  const onSowTile = useCallback(
    (tx: number, ty: number, stock: StackAcresCrop) => {
      ask({ action: "stock", stock, tx, ty }, { after: pendingSoilPlacements.current.get(`${tx},${ty}`) });
    },
    [ask],
  );

  const openPenFeed = useCallback(
    (zone: ZoneId, at: TapPoint) => {
      const residents = liveUnits.filter((unit) => stockZone(unit.stock) === zone);
      if (residents.length === 0) return;
      if (!residents.some((unit) => unit.state === "hungry")) {
        world.current?.floatAt(at, "Nobody here is hungry.", "deny");
        return;
      }
      const canEatShelf = residents.some(
        (unit) => unit.state === "hungry" && shelfFeedFor(unit.stock, processing.inventory) > 0,
      );
      if (feed < 1 && !canEatShelf) {
        refusedSound();
        world.current?.floatAt(at, "Hungry, and you have no feed. Ray's Shop in the Barn sells it.", "deny");
        return;
      }
      feedPen(zone);
    },
    [feed, feedPen, liveUnits, processing.inventory],
  );

  const toggleBait = useCallback(() => {
    toolSound();
    setUseBait((on) => !on);
  }, []);

  const pickBeltTool = useCallback((next: BeltTool) => {
    toolSound();
    setError(null);
    setSeedWheelOpen(false);
    setBagOpen(false);
    setKitOpen(false);
    setArmedLift(null);
    setHoeLifting(false);
    setBelt(next);
  }, []);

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

  const onToolKey = useCallback(
    (slot: number) => {
      const next = [...BELT_TOOLS, ...WATER_TOOLS][slot - 1];
      if (!next || (isFishingGear(next) && !nearWater)) return;
      const openWheel = next === "seeds" && (pinned === "seeds" || !seed);
      if (next !== pinned) pickBeltTool(next);
      else if (next === "hoe") return toggleHoeLift();
      if (openWheel) setSeedWheelOpen(true);
      else setLastCollect({ text: BELT_TOOL_DEFS[next].label, nonce: Date.now() });
    },
    [nearWater, pinned, seed, pickBeltTool, toggleHoeLift],
  );

  const pickCutter = useCallback((next: StackAcresCutter) => {
    toolSound();
    setPickedCutter(next);
  }, []);

  useEffect(() => {
    if (!pickedCutter) return;
    try {
      window.localStorage.setItem("sa-cutter", pickedCutter);
    } catch {
      // Storage blocked. The pick still holds for this visit.
    }
  }, [pickedCutter]);

  const onWorldGroundTap = useCallback(
    (zone: ZoneId, at: TapPoint) => {
      setPlace(zone);
      if (PEN_ZONE_IDS.includes(zone)) {
        openPenFeed(zone, at);
        return;
      }
    },
    [openPenFeed],
  );

  const onWorldBarnTap = useCallback(() => {
    panelSound();
    setShowStore(true);
  }, []);

  const onWorldSeedSellerTap = useCallback(() => {
    panelSound();
    setShowSeedSeller(true);
  }, []);

  const onWorldTownBuyerTap = useCallback((buyer: TownBuyerId) => {
    panelSound();
    setTownBuyer(buyer);
  }, []);

  const onWorldMarketOwnerTap = useCallback(() => {
    panelSound();
    setOwnerOpen(true);
  }, []);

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
  const onWorldGiftTo = useCallback((npc: NpcId) => {
    // The map hands over a name it has only cast to a friend's. Someone with no gift lines would crash the page.
    if (!isNpcId(npc)) return;
    setTownChoices(null);
    setGiftDialogue({ npc, phase: "greeting", line: giftGreeting(npc, Math.random()) });
  }, []);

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

  const handAvailable = hand !== null || (soilTiles.length >= HIRED_HAND_BEDS_TO_HIRE && gold >= HIRED_HAND_DAILY_WAGE);
  const handBusy = pendingByPrefix("hire-hand") || pendingByPrefix("dismiss-hand");
  const hireHand = () => {
    buySound();
    setGiftDialogue(null);
    ask({ action: "hire-hand" });
  };
  const dismissHand = () => {
    setGiftDialogue(null);
    ask({ action: "dismiss-hand" });
  };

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
    const card = (name: string, line: string): DockCard => {
      const close = () => {
        setTownTalk((prev) => prev.filter((t) => t.name !== name));
        if (townChoices?.name === name) setTownChoices(null);
      };
      const talk = townChoices?.name === name ? townChoices.choices : [];
      return {
        key: `town-${name}`,
        who: isSpeaker(name) ? name : undefined,
        name: nameOfPerson(name).split(",")[0],
        line,
        // The farm sends people to Cora for seed, so talking to Cora has to lead to the seed as well as the stall does.
        choices: name === SEED_SELLER ? [{ label: "Buy seed", pick: () => { close(); onWorldSeedSellerTap(); } }, ...talk] : talk,
        onClose: close,
      };
    };
    for (const t of townTalk) cards.push({ at: t.at, card: card(t.name, t.text) });
    if (townChoices && !townTalk.some((t) => t.name === townChoices.name)) {
      cards.push({ at: Number.MAX_SAFE_INTEGER, card: card(townChoices.name, "") });
    }
    return cards.sort((a, b) => a.at - b.at).map((c) => c.card);
  }, [rayLine, townTalk, townChoices, onWorldGiftTo, onWorldSeedSellerTap]);

  const loadsBus = supplyBus !== null;
  const onWorldSupplyBusTap = useCallback((area: "homestead" | "city", at: TapPoint) => {
    if (!loadsBus) {
      world.current?.floatAt(at, "Only the Market's owner loads this truck", "deny");
      return;
    }
    panelSound();
    setBusOpen(area);
  }, [loadsBus]);

  const onWorldSignpostTap = useCallback(() => {
    panelSound();
    setShowContracts(true);
  }, []);

  const onWorldWorkshopTap = useCallback(() => {
    panelSound();
    if (millMachine) setShowMill(true);
    else setShowWorkshop(true);
  }, [millMachine]);

  const onWorldOldCoopTap = useCallback(() => {
    setRayLine({ text: `That old coop's had its day. ${henHomeMissing(empire.buildings, fences) ?? "Your hens are better off in the new one."}`, mood: "happy", nonce: Date.now() });
  }, [empire.buildings, fences]);

  const onWorldAwaySpotTap = useCallback((unitId: string) => {
    const unit = liveUnits.find((each) => each.id === unitId);
    if (unit?.away) setRayLine({ text: herdAwayLine(`Your ${stackacresStockNoun(unit.stock, 1)} ${unitName(unit)}`, unit.away, serverNow()), mood: "neutral", nonce: Date.now() });
  }, [liveUnits]);
  const tellAwayRef = useRef(onWorldAwaySpotTap);
  useEffect(() => {
    tellAwayRef.current = onWorldAwaySpotTap;
  }, [onWorldAwaySpotTap]);

  // Ray says it once, the first time the player is out on the farm with an animal missing.
  const toldAway = useRef(new Set<string>());
  const outside = (onHomesteadMap || onEmpireMap) && front !== null;
  const goneIds = liveUnits.filter((unit) => unit.away).map((unit) => unit.id).join(" ");
  useEffect(() => {
    const gone = goneIds.split(" ").filter(Boolean);
    for (const id of toldAway.current) if (!gone.includes(id)) toldAway.current.delete(id);
    const next = gone.find((id) => !toldAway.current.has(id));
    if (!outside || rayLine || !next) return;
    const timer = window.setTimeout(() => {
      toldAway.current.add(next);
      tellAwayRef.current(next);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [outside, rayLine, goneIds]);

  const onWorldWellTap = useCallback(
    (at: TapPoint) => {
      if (water >= canCapacity) {
        world.current?.floatAt(at, "Your watering can is already full.", "deny");
        return;
      }
      waterSound();
      world.current?.floatAt(at, `+${canCapacity - water} water`, "gain");
      ask({ action: "draw-water" });
    },
    [ask, water, canCapacity],
  );

  const onWorldFishHooked = useCallback(
    (at: TapPoint, cast: CastOut) => {
      tapAnchor.current = at;
      const conditions = { water: cast.water, depth: cast.depth, night: isFishingNight(cast.hour), bait: baitOnCast.current };
      const asked = biteAsked.current;
      biteAsked.current = null;
      const precision = onFeedingSpot(cast.spot, cast.depth, cast.power);
      const heirloom = kindsCaught(fishLog) >= HEIRLOOM_UNLOCK;
      // A conservation challenge. No bite, settlement, inventory or run score.
      if (cast.legend) {
        const legend = LEGENDS[cast.water];
        if (!precision || waterCount(fishLog, cast.water) < LEGEND_UNLOCK) {
          world.current?.endFishingCast("escaped");
          world.current?.floatAt(at, "Missed the fin · Release in gold", "hint");
          return;
        }
        let tagged = false;
        setFighting(true);
        world.current?.startFishingGauge({
          species: legend.species, gear: cast.gear, water: cast.water, hour: cast.hour,
          legend: true, known: true, heirloom, raining: cast.rain, fishingLevel: levelForXp(skills.fishing),
          onLanded: (accuracy) => {
            tagged = true;
            world.current?.endFishingCast("landed");
            updateBook((b) => recordTag(b, cast.water, cast.day, cast.gear, accuracy));
          },
          onClosed: () => {
            setFighting(false);
            if (!tagged) world.current?.endFishingCast("escaped");
            else {
              world.current?.revealCatch(null);
              world.current?.floatAt(at, `${legend.name} · Released`, "gain");
            }
          },
        });
        return;
      }
      // Checked before the fight, so a tired player never lands a fish the server would refuse.
      if (energyAt(energy, new Date(serverNow())) < drainedEnergy(FISHING_CAST_ENERGY, levelForXp(skills.fitness))) {
        world.current?.endFishingCast("escaped");
        refusedSound();
        world.current?.floatAt(at, TOO_TIRED_TO_FISH, "deny");
        return;
      }
      panelSound();
      let landing: Promise<unknown> | null = null;
      let accuracy = 0;
      const fight = (known: { bite: Bite; hookedAt?: number }) => {
        if (!mounted.current) return;
        setFighting(true);
        world.current?.startFishingGauge({
          species: known.bite.species,
          precision, heirloom,
          gear: cast.gear,
          water: cast.water,
          hour: cast.hour,
          known: known.hookedAt !== undefined && fishLog[known.bite.species] !== undefined,
          firstFish: Object.keys(fishLog).length === 0,
          raining: rainy,
          fishingLevel: levelForXp(skills.fishing),
          onLanded: (result) => {
            accuracy = result;
            world.current?.endFishingCast("landed");
            landedFish.current = null;
            landing = act({ action: "catch-fish", ...conditions, cast: cast.power, hookedAt: known.hookedAt });
          },
          onEscaped: () => {
            world.current?.endFishingCast("escaped");
            setFishingRun((run) => startFishingRun(run.best));
            updateBook((b) => recordOuting(b, null));
          },
          // After a landed fight, the reveal. Otherwise a no-op after the
          // escape above, and the thing that saves the player from a farmer
          // stuck mid-fight when there was no gauge to fight on:
          // `startFishingGauge` answers a missing map with `onClosed` alone,
          // and the cast is still holding input at that point.
          onClosed: () => {
            setFighting(false);
            if (!landing) {
              world.current?.endFishingCast("escaped");
              return;
            }
            // `act` never rejects. A refusal or a lost connection leaves no
            // fish, and the line comes in empty.
            void landing.then(() => {
              const caught = landedFish.current;
              landedFish.current = null;
              if (!mounted.current) return;
              world.current?.revealCatch(
                caught && {
                  species: caught.species,
                  onShown: () => {
                    const run = scoreCatch(fishingRun, caught.species, cast.power, accuracy, precision);
                    updateBook((b) => recordOuting(b, {
                      fish: caught, accuracy,
                      moment: {
                        bank: cast.bank, day: cast.day, rain: cast.rain, hour: cast.hour, gear: cast.gear,
                        depth: cast.depth, length: caught.length, bait: conditions.bait, precision,
                      },
                    }));
                    setFishingRun(run);
                    setCatchCard({ fish: caught, tip: depthTip(cast.spot, cast.depth, cast.power) });
                    if (run.best > fishingRun.best) {
                      try {
                        localStorage.setItem(`sa-fishing-best:${anglerSave.current}`, String(run.best));
                      } catch {
                        // The record still holds for this visit.
                      }
                    }
                  },
                  onDone: () => setCatchCard(null),
                },
              );
            });
          },
        });
      };
      const guess = () => fight({ bite: rollBite(Math.random, { ...conditions, cast: castTier(cast.power) }) });
      if (!asked) {
        guess();
        return;
      }
      // Nearly always in long before the bite. A slow line gets a little longer, then the fight goes ahead without it.
      void Promise.race([asked, new Promise<null>((resolve) => window.setTimeout(() => resolve(null), BITE_PATIENCE_MS))])
        .then((answer) => (answer ? fight(answer) : guess()));
    },
    [act, energy, fishLog, fishingRun, rainy, skills.fishing, skills.fitness, updateBook],
  );

  /** The float is down: ask what is under it. The hook is baited, or not, from here on. */
  const onWorldCastOut = useCallback(
    (cast: CastOut) => {
      if (cast.legend) {
        biteAsked.current = null;
        baitOnCast.current = false;
        return;
      }
      baitOnCast.current = baitOnHook.current;
      const query = new URLSearchParams({
        water: cast.water,
        depth: cast.depth,
        night: isFishingNight(cast.hour) ? "1" : "0",
        bait: baitOnCast.current ? "1" : "0",
        cast: String(cast.power),
      });
      biteAsked.current = farmFetch(`/api/stackacres/bite?${query}`)
        .then(async (response) => (response.ok ? ((await response.json()) as { bite: Bite; hookedAt: number }) : null))
        .catch(() => null);
    },
    [farmFetch],
  );

  const onWorldGreenhouseTap = useCallback(() => {
    panelSound();
    setShowGreenhouse(true);
  }, []);

  const closeGreenhouse = useCallback(() => {
    panelSound();
    setShowGreenhouse(false);
  }, []);

  const onSowGreenhouse = useCallback(
    (stock: StackAcresStock) => {
      sowSound();
      ask({ action: "stock", stock, inGreenhouse: true });
    },
    [ask],
  );

  const onCollectGreenhouse = useCallback(
    (unitId: string) => {
      const unit = unitsRef.current.find((candidate) => candidate.id === unitId);
      if (unit) collectSound(unit.stock);
      tapBatched("collect", unitId);
    },
    [tapBatched],
  );

  const onWaterGreenhouse = useCallback(
    (unitId: string) => {
      waterSound();
      tapBatched("water", unitId);
    },
    [tapBatched],
  );

  const onWorldSecretZoneTap = useCallback(
    (zoneId: HiddenZoneId, at: TapPoint) => {
      tapAnchor.current = at;
      if (inFlight.current.has("tap-secret-zone")) return;
      void act({ action: "tap-secret-zone", zoneId });
    },
    [act],
  );

  const onSettleContract = useCallback(
    (contractId: string) => act({ action: "fulfill-contract", contractId }),
    [act],
  );

  const onRequestContract = useCallback(
    () => act({ action: "request-contract" }),
    [act],
  );

  const onPassContract = useCallback(
    (contractId: string) => act({ action: "pass-contract", contractId }),
    [act],
  );

  const onWorldGymTap = useCallback(
    (station: GymStationId, at: TapPoint) => {
      const block = workOutBlock({
        station,
        gymStage: revival.gym,
        level: levelForXp(skills.fitness),
        energy: energyAt(energy, new Date(serverNow())),
      });
      if (block) {
        refusedSound();
        world.current?.floatAt(at, workOutBlockMessage(station, block), "hint");
        return;
      }
      tapAnchor.current = at;
      ask({ action: "work-out", station });
    },
    [ask, energy, revival.gym, skills.fitness],
  );

  const onWorldRevivalTap = useCallback((institution: InstitutionId) => {
    panelSound();
    setRevivalOpen(institution);
  }, []);

  /** `lastProcessing` holds what the call just did. Cleared first, so an earlier call's answer is never read as this
   *  one's. */
  const workshopAct = useCallback(
    async (body: Action): Promise<WorkshopActionResult> => {
      takeProcessingDelta();
      const result = await act(body);
      if (!result.ok) return { ok: false, message: result.message };
      const delta = takeProcessingDelta();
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
    async (recipe: RecipeId, batches = 1) => {
      const answer = await workshopAct(batches > 1 ? { action: "process", recipe, batches } : { action: "process", recipe });
      if (answer.ok && recipe === "fish_chowder") updateBook((b) => ({ ...b, chowders: b.chowders + batches }));
      return answer;
    },
    [workshopAct, updateBook],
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

  const onPlaceSoilTile = useCallback(
    (tx: number, ty: number) => {
      const key = `${tx},${ty}`;
      const request = act({ action: "place-soil-tile", tx, ty });
      // Held only until this request settles, so sowing can wait for the bed.
      pendingSoilPlacements.current.set(key, request);
      void request.finally(() => {
        if (pendingSoilPlacements.current.get(key) === request) {
          pendingSoilPlacements.current.delete(key);
        }
      });
    },
    [act],
  );

  const onRemoveSoilTile = useCallback(
    (tx: number, ty: number) => {
      buySound();
      ask({ action: "remove-soil-tile", tx, ty });
    },
    [ask],
  );

  const sowRun = useRef<{ stock: StackAcresCrop; tiles: { tx: number; ty: number }[] } | null>(null);
  const sowTimer = useRef<number | null>(null);

  const flushSowRun = useCallback(() => {
    const run = sowRun.current;
    sowRun.current = null;
    if (sowTimer.current !== null) {
      window.clearTimeout(sowTimer.current);
      sowTimer.current = null;
    }
    if (!run || run.tiles.length === 0) return;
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

  const onSowRow = useCallback(
    (stock: StackAcresCrop, tiles: { tx: number; ty: number }[]) => {
      flushSowRun();
      const waiting = tiles
        .map((tile) => pendingSoilPlacements.current.get(`${tile.tx},${tile.ty}`))
        .filter((pending) => pending !== undefined);
      ask({ action: "stock", stock, tiles }, { after: waiting.length > 0 ? Promise.allSettled(waiting) : undefined });
    },
    [ask, flushSowRun],
  );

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
  const belt: BeltTool = smart.tool ?? pinned;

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
      const plan = resolveSmartAction({ world: square.world ?? null, soil, ctx: beltContext, pinned, nearWater });
      if (plan.world) {
        if (!square.stroke) world.current?.useFront();
        return;
      }
      const animal = unit !== null && isLivestock(unit.stock);
      const tool = !animal && square.picked && locksClicks(pinned) ? pinned : plan.tool ?? pinned;
      const action = resolveBeltAction(tool, soil, beltContext);
      if (walksWithoutDigging(action, square, pinned)) return;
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
      if (action.kind !== "arm-lift" && action.kind !== "lift" && action.kind !== "arm-unfence" && action.kind !== "unfence" && action.kind !== "arm-unsprinkler" && action.kind !== "unsprinkler" && action.kind !== "arm-unpath" && action.kind !== "unpath" && armedLift) {
        setArmedLift(null);
      }
      if (action.kind === "idle" || action.kind === "nothing") {
        const reason = square.stroke ? null : animal && action.kind === "nothing" ? action.reason : cropWaitReason(soil, beltContext);
        if (reason) world.current?.floatAt(square.at, reason, "deny");
        return;
      }
      if (action.kind === "arm-lift" || action.kind === "arm-unfence" || action.kind === "arm-unsprinkler" || action.kind === "arm-unpath") {
        if (square.stroke) return;
        setArmedLift({ tx: action.tx, ty: action.ty });
        world.current?.floatAt(square.at, action.reason, "deny");
        return;
      }
      if (action.kind === "deed") {
        if (square.stroke) return;
        acreDeed.open(action.acreId);
        return;
      }
      const animation = beltAnimation(action);
      if (animation) world.current?.farmerAction(animation, square.at);
      tapAnchor.current = square.at;
      const voice = !square.stroke || sowRun.current === null;
      switch (action.kind) {
        case "water":
          tapBatched("water", action.unitId);
          return;
        case "collect": {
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
          // Not batched: the cascade chains off this request's own result.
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
          ask({ action: "feed", unitId: action.unitId });
          return;
        }
        case "tend":
          if (unit) tendSound(unit.stock);
          onTendAnimal(action.unitId);
          return;
        case "clear":
          muckSound();
          ask({ action: "clear", unitId: action.unitId });
          return;
        case "till":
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
          ask({ action: "place-fence", tx: mx, ty: my });
          return;
        }
        case "unfence": {
          setArmedLift(null);
          const { mx, my } = soilToMapTile(action.tx, action.ty);
          ask({ action: "remove-fence", tx: mx, ty: my });
          return;
        }
        case "sprinkler":
          if (voice) buySound();
          ask({ action: "place-sprinkler", tx: action.tx, ty: action.ty, kind: action.sprinklerKind });
          return;
        case "unsprinkler":
          setArmedLift(null);
          ask({ action: "remove-sprinkler", tx: action.tx, ty: action.ty });
          return;
        case "path": {
          if (voice) buySound();
          const { mx, my } = soilToMapTile(action.tx, action.ty);
          ask({ action: "place-path", tx: mx, ty: my });
          return;
        }
        case "unpath": {
          setArmedLift(null);
          const { mx, my } = soilToMapTile(action.tx, action.ty);
          ask({ action: "remove-path", tx: mx, ty: my });
          return;
        }
      }
    },
    [act, ask, acreDeed, armedLift, beltView, feedPen, liveUnits, nearWater, onTendAnimal, onPlaceSoilRow, onPlaceSoilTile, onRemoveSoilTile, onSowRow, onSowTile, pinned, queueSow, rowRunFor, seed, soilMapForTiles, tapBatched, triggerCascade],
  );

  const districtUnits = useMemo(
    () => liveUnits.filter((unit) => stockZone(unit.stock) === place),
    [liveUnits, place],
  );

  const [tod, setTod] = useState(() => timeOfDay(gameHourAt(Date.now(), 0)));
  useEffect(() => {
    const timer = window.setInterval(() => setTod(timeOfDay(gameHourNow())), 5_000);
    return () => window.clearInterval(timer);
  }, [gameHourNow]);
  useEffect(() => {
    setAmbiencePlace(tod);
  }, [tod]);
  useEffect(() => {
    if (!hasStarted) return;
    setAmbienceRiverUnlocked(isSectorUnlocked("wallow", sectors));
  }, [hasStarted, sectors]);

  useEffect(() => {
    const herd = { hen: 0, pig: 0, cattle: 0 };
    for (const unit of districtUnits) {
      if (unit.state === "mucked") continue;
      if (unit.stock === "hen" || unit.stock === "pig" || unit.stock === "cattle") {
        herd[unit.stock] += 1;
      }
    }
    setAmbienceHerd(herd);
  }, [districtUnits]);
  const shopProgress = useMemo<StackAcresShopProgress>(
    () => ({ sectors, influence, greenhouseBuilt: greenhouse !== null, cropFieldsUnlocked }),
    [sectors, influence, greenhouse, cropFieldsUnlocked],
  );

  const retryRentAfter = useRef(0);
  useEffect(() => {
    if (!hasStarted || rentDueMs === null || nowMs < retryRentAfter.current || serverNow() < rentDueMs) return;
    retryRentAfter.current = nowMs + 30_000;
    void act({ action: "settle-rent" });
  }, [act, hasStarted, nowMs, rentDueMs]);

  /** The server pays a bus once; this guard only stops asking again. */
  const busSentFor = useRef<number | null>(null);
  useEffect(() => {
    if (!supplyBus || !hasStarted || offline) return;
    const left = supplyBus.unsettled || busHasLeft(supplyBus.cycle, clockDay, clockHour);
    if (!left || busSentFor.current === supplyBus.cycle) return;
    const { cycle } = supplyBus;
    busSentFor.current = cycle;
    void act({ action: "settle-supply-bus" }).then((result) => {
      if (!result.ok && busSentFor.current === cycle) busSentFor.current = null;
    });
  }, [supplyBus, hasStarted, offline, clockHour, clockDay, act]);
  const busWasUnsettled = useRef(false);
  useEffect(() => {
    if (!supplyBus) return;
    if (busWasUnsettled.current && !supplyBus.unsettled && supplyBus.last) {
      const { status, paid } = supplyBus.last;
      setLastCollect({
        text: status === "full" ? `The town truck left full: +${paid.toLocaleString()} Gold.` : `The town truck left short: +${paid.toLocaleString()} Gold. The town's shelves will run bare.`,
        nonce: Date.now(),
      });
    }
    busWasUnsettled.current = supplyBus.unsettled;
  }, [supplyBus]);
  useEffect(() => {
    if (!hasStarted || offline || sleepingFrom.current !== null) return;
    if (weatherDay.current !== null && weatherDay.current !== growDay) void refresh();
  }, [growDay, hasStarted, offline, refresh]);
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
      firstDays: firstDays.state ? { state: firstDays.state, hour: clockHour } : undefined,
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
      firstDays.state,
    ],
  );

  const journal = useMemo(() => journalView(journalInput), [journalInput]);
  const previousList = useRef(firstDays.state);
  useEffect(() => {
    const state = firstDays.state;
    const previous = previousList.current;
    const complete = state && firstDaysComplete(state);
    loafStep.current = journal.chapters[0]?.current ? journal.milestoneStep : null;
    cropTip.current = state && !complete && state.done.includes("plant") && ["grow", "sell", "harvest", "water"].includes(journal.now.kind)
      ? journal.now.line : null;

    // A first sale can finish the list. Start Ray's reading time only after the receipt closes.
    if (townBuyer && complete && previous && !firstDaysComplete(previous)) return;
    previousList.current = state;
    if (!state || !previous || state.hidden || previous.hidden || previous === state) return;
    if (complete && !firstDaysComplete(previous) && loafStep.current) {
      const text = rayAfterList(loafStep.current);
      window.setTimeout(() => setRayLine({ text, mood: "happy", nonce: Date.now() }), 0);
    } else if (journal.now.kind === "grow" && (
      (!previous.done.includes("plant") && state.done.includes("plant")) ||
      (!previous.done.includes("water") && state.done.includes("water"))
    )) {
      // The list changes on a confirmed action, never just from seeing a watered bed on load.
      const text = journal.now.line;
      window.setTimeout(() => setLastCollect({ text, hint: true, nonce: Date.now() }), 0);
    }
  }, [journal, firstDays.state, townBuyer]);

  const livestockBuyOptions: BuyOption[] = useMemo(
    () =>
      Array.from(new Set(STACKACRES_LIVESTOCK.map(stockZone)))
        .filter((zone) => isSectorUnlocked(zone, sectors) || stocksInZone(zone).some(isHerdStock))
        .flatMap((zone) =>
          buyOptionsForZone(zone, { units: liveUnits, gold, capacity, inventory: processing.inventory, henHome: henHomeMissing(empire.buildings, fences), hasBarn }),
        ),
    [sectors, liveUnits, gold, capacity, hasBarn, processing.inventory, empire.buildings, fences],
  );
  const lockedPens = useMemo(() => lockedLivestock(sectors), [sectors]);

  const seedWheelItems = useMemo<SeedWheelItem[]>(() => {
    const crops = STACKACRES_CROPS.filter((crop) => (seedStock[crop] ?? 0) > 0 || crop === seed);
    return crops.map((crop) => ({
      stock: crop,
      label: STACKACRES_CATALOGUE[crop].label,
      icon: STOCK_ICON[crop],
      qty: seedStock[crop] ?? 0,
    }));
  }, [seed, seedStock]);

  const savingShot = pendingByPrefix("take-shot");
  const onWorldThicketTap = useCallback(
    (at: TapPoint) => {
      tapAnchor.current = at;
      // Starting another trail replaces the attempt the server needs to settle this shot.
      if (savingShot) {
        world.current?.floatAt(at, "Still saving the last shot.", "deny");
        return;
      }
      if (energyAt(energy, new Date(serverNow())) < drainedEnergy(HUNTING_STALK_ENERGY, levelForXp(skills.fitness))) {
        refusedSound();
        world.current?.floatAt(at, TOO_TIRED_TO_HUNT, "deny");
        return;
      }
      ask({ action: "start-hunt", assist: huntAssistRef.current, weapon: weaponRef.current });
    },
    [ask, energy, savingShot, skills.fitness],
  );

  const onWorldMaySwing = useCallback(
    (at: TapPoint) => {
      if (energyAt(energy, new Date(serverNow())) >= drainedEnergy(AXE_SWING_ENERGY, levelForXp(skills.fitness))) return true;
      refusedSound();
      world.current?.floatAt(at, TOO_TIRED_TO_CHOP, "deny");
      return false;
    },
    [energy, skills.fitness],
  );

  const onWorldTreeTap = useCallback(
    (nodeId: string, at: TapPoint) => {
      tapAnchor.current = at;
      ask({ action: "chop-tree", nodeId });
    },
    [ask],
  );

  const onWorldForageTap = useCallback(
    (nodeId: string, at: TapPoint) => {
      const bush = forageNodes.find((node) => node.nodeId === nodeId);
      if (bush && !bush.ready) {
        world.current?.floatAt(at, "Picked over", "deny");
        return;
      }
      const gain = Math.round(forageEnergyGain(energyAt(energy, new Date(serverNow()))));
      if (gain <= 0) {
        world.current?.floatAt(at, `Berries only help below ${ENERGY_REGEN_CAP}% energy`, "deny");
        return;
      }
      forageSound();
      void act({ action: "gather-forage", nodeId }).then((result) => {
        if (result.ok) world.current?.floatAt(at, `+${gain} energy`, "gain");
      });
    },
    [act, forageNodes, energy],
  );

  const onWorldStoneTap = useCallback(
    (nodeId: string, at: TapPoint) => {
      tapAnchor.current = at;
      ask({ action: "mine-stone", nodeId });
    },
    [ask],
  );

  const onWorldLandTap = useCallback(
    (obstacleId: string, at: TapPoint) => {
      tapAnchor.current = at;
      ask({ action: "work-land", obstacleId });
    },
    [ask],
  );

  // onReady fires before Phaser has painted the frame, so wait two rAF ticks before lifting the loading board.
  const onWorldReady = useCallback(() => {
    // A new map always starts on the Homestead, wherever the last one was when the phone was turned.
    settleIn("The Homestead");
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        setWorldReady(true);
        setWorldEpoch((epoch) => epoch + 1);
      }),
    );
  }, [settleIn]);
  const onWorldLoadFailed = useCallback(() => {
    setWorldReady(false);
    setWorldFailed(true);
  }, []);

  const bootPhase = useMinHoldFade(!loaded || !worldReady, { minMs: 500, fadeMs: 320 });

  useEffect(() => {
    const handle = world.current;
    if (!worldReady || !arriveInLounge.current || !handle) return;
    arriveInLounge.current = false;
    window.history.replaceState(null, "", window.location.pathname);
    handle.enterLounge().catch((error: unknown) => {
      setError(error instanceof Error ? error.message : "The Lounge didn't open.");
    });
  }, [worldReady]);

  useEffect(() => {
    actRef.current = act;
  }, [act]);

  const huntGame = useHuntGame({
    world, act, assist: huntAssist, weapon, level: levelForXp(skills.hunting),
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
  const canPayUpkeep = hasStarted && !offline && bootPhase === "hidden" && upkeep.due > 0 && gold > 0;
  useEffect(() => {
    if (!canPayUpkeep) return;
    const day = stackacresUpkeepDay(new Date(nowMs));
    if (upkeepAskedFor.current === day || nowMs < retryUpkeepAfter.current) return;
    upkeepAskedFor.current = day;
    void act({ action: "pay-upkeep" }).then((result) => {
      if (result.ok) return;
      retryUpkeepAfter.current = serverNow() + UPKEEP_RETRY_MS;
      upkeepAskedFor.current = null;
    });
  }, [canPayUpkeep, nowMs, act]);

  if (!hasStarted) {
    return (
      <StackAcresPlayScreen
        notice={notice}
        onStart={(fresh, first) => {
          setFirstFarm(first);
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
      {showFeedPill && <span title="Feed servings"><StackAcresIcon name="ico-feed" size={24} />{feed} feed</span>}
      <span className="sa-water" title="Fill your watering can at the well">
        <StackAcresIcon name="ico-watering-can" size={24} />{water}/{canCapacity}<span className="sa-sr"> water</span>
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
    <main className={clsx("duel-shell ante-shell sa-shell", fighting && "is-fishing", huntGame.active && "is-hunting")}>
      <HomeScreenNudge />
      {placeTag && (
        <div key={placeTag.n} className="sa-place-tag" role="status">
          {placeTag.name}
        </div>
      )}
      {catchCard && <StackAcresCatchCard fish={catchCard.fish} tip={catchCard.tip} run={fishingRun} derby={book.derby} onDone={() => world.current?.dismissCatch()} onRecast={() => world.current?.castAgain()} />}
      {huntGame.ui}
      {onEmpireMap && !build.buildMode && !huntGame.active && (
        <div className="sa-empire-hud" role="group" aria-label="Far Field">
          <span className="sa-empire-stat" title="Wood">
            <StackAcresPixelIcon name="wood" />
            <strong>{(processing.inventory.wood ?? 0).toLocaleString()} wood</strong>
          </span>
          <button type="button" className="sa-field-hunt" aria-expanded={huntGuide} onClick={() => setHuntGuide(!huntGuide)}>
            <StackAcresIcon name={`ico-${weapon}`} size={20} /> Hunt
          </button>
          {huntGuide && (
            <section className="sa-field-guide" aria-label="Hunting guide">
              <strong>On the trail</strong>
              <span>Follow the tracks. Creep while their heads are down and freeze when one looks up. Get close, then {weapon === "rifle" && ownedWeapons.rifle ? "raise the rifle" : "take aim"} when you like.</span>
              <span>Big game needs a tag{(processing.inventory.hunting_tag ?? 0) === 0 ? " from Ray" : ""}. You have {processing.inventory.hunting_tag ?? 0}, so {(processing.inventory.hunting_tag ?? 0) === 0 ? "you'll be after small game" : weapon === "rifle" ? "you could find anything" : "you could find deer"}.</span>
              {!ownedWeapons.bow && !ownedWeapons.rifle ? (
                <span>You need a bow or a rifle. Ray sells both in the Barn, under Hunting.</span>
              ) : weapon === "bow" ? (
                <span>Bow: hold to draw, drag to aim, let go to loose. It needs you much closer than a rifle does.</span>
              ) : null}
              {ownedWeapons.bow && ownedWeapons.rifle && (
                <div className="sa-hunt-weapons" role="radiogroup" aria-label="What to carry">
                  {HUNTING_WEAPONS.map((each) => (
                    <label key={each}>
                      <input type="radio" name="sa-hunt-weapon" checked={weapon === each} onChange={() => chooseWeapon(each)} />
                      {WEAPON_LABELS[each]}
                    </label>
                  ))}
                </div>
              )}
              <label>
                <input type="checkbox" checked={huntAssist} onChange={(event) => chooseHuntAssist(event.target.checked)} />
                Easy aim · bigger mark, no prime cut
              </label>
              <button type="button" className="sa-cta" disabled={isPending("start-hunt") || savingShot || !(ownedWeapons.bow || ownedWeapons.rifle)}
                onClick={() => {
                  setHuntGuide(false);
                  herdPlace.cancel();
                  const field = fieldRef.current?.getBoundingClientRect();
                  onWorldThicketTap({ x: (field?.width ?? window.innerWidth) / 2, y: (field?.height ?? window.innerHeight) / 2 });
                }}>
                {savingShot ? "Saving the last shot…" : `Track game · ${HUNTING_STALK_ENERGY} energy`}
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
          serverNowMs={serverNow}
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
            {/* A profile that never arrived is "not known yet", not zero. */}
            <strong>{profile?.unlimitedGold ? "∞" : profile ? profile.goldBalance.toLocaleString() : "—"}</strong>
          </span>
          <button type="button" className="sa-music-toggle" aria-label="More" title="Farm menu"
            aria-haspopup="dialog" aria-expanded={showFarmMenu} onClick={() => { journalSound(); setShowFarmMenu(true); }}>
            <StackAcresPixelIcon name="more" />
          </button>
        </div>
      </header>

      {offline && (
        <div key={offlineNudge} className={clsx("sa-offline-banner", offlineNudge > 0 && "is-nudged")} role="status">
          You&apos;re offline. You can look around, but farm work and purchases wait until you reconnect.
        </div>
      )}

      {rainy && <RainNotice inside={inside} />}

      <div className="sa-main">
        <div
          ref={fieldRef}
          className="sa-field"
          data-tour="sa-farm-world"
        >
          {loaded && (
            <StackAcresTopdownWorld
              key={worldAttempt}
              onLoadFailed={onWorldLoadFailed}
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
              buildMode={arranging}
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
              offeredAcre={acreDeed.offered}
              onUseSquare={onUseSquare}
              onToolKey={onToolKey}
              onCancel={onCancelControls}
              useKeyLabel={smart.word || "Use"}
              useKeyWord={smart.word}
              useKeyIcon={smart.kind === "none" ? null : smart.icon}
              useKeyIdle={smart.kind === "none"}
              onFront={setFront}
              smartLit={smart.kind !== "none"}
              angler={angler}
              fishingRun={fishingRun}
              baitHeld={radishesHeld}
              baitOn={useBait}
              onToggleBait={toggleBait}
              fishingGear={isFishingGear(pinned) ? pinned : null}
              onPickGear={pickBeltTool}
              onNearWater={setNearWater}
              celebrate={celebrate}
              onReady={onWorldReady}
              onGroundTap={onWorldGroundTap}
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
              onOldCoopTap={onWorldOldCoopTap}
              onAwaySpotTap={onWorldAwaySpotTap}
              onDockTap={onWorldFishHooked}
              onCastOut={onWorldCastOut}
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
              {(loadFailed || worldFailed) && (
                <>
                  <p>The farm didn&apos;t load.</p>
                  <button type="button" className="sa-loading-action" onClick={retryLoad}>
                    Try again
                  </button>
                </>
              )}
            </StackAcresLoading>
          )}

          <h1 className="sr-only">StackAcres</h1>

          {lastCollect && (
            <p key={lastCollect.nonce} className={lastCollect.hint ? "sa-toast sa-crop-hint" : "sa-toast"} role="status">
              {lastCollect.text}
            </p>
          )}

          <StackAcresKitButton
            seedLabel={seed ? STACKACRES_CATALOGUE[seed].label : null}
            seedsHeld={seed ? seedStock[seed] ?? 0 : starterClaimed ? 0 : null}
            seedIcon={seed ? STOCK_ICON[seed] : null}
            canCycle={nextSeed(STACKACRES_CROPS, seedStock, seed) !== null}
            open={kitOpen && front !== null && !arranging}
            away={front === null || arranging}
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
                onHomestead={onHomesteadMap}
                onOpenBuild={() => {
                  panelSound();
                  setBagOpen(false);
                  setKitOpen(false);
                  build.open();
                }}
                onPickFence={() => pickBeltTool("fence")}
                onPickSprinkler={(kind) => {
                  setSprinklerKind(kind);
                  pickBeltTool("sprinkler");
                }}
                onPickPath={() => pickBeltTool("path")}
                onPickGear={pickBeltTool}
                onToggleBait={toggleBait}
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

          {sleepDialog && (
            <StackAcresSleepDialogue at={sleepDialog} onSleep={onSleep} onClose={() => setSleepDialog(null)} />
          )}

          {daySummary && (
            <StackAcresDaySummary
              data={daySummary}
              onClose={() => {
                daySummaryOpen.current = false;
                setDaySummary(null);
                daySummaryRef.current = { watered: 0, ready: 0, earned: 0, spent: 0 };
              }}
            />
          )}

          <StackAcresDialogDock
            cards={dockCards}
            rayChoice={handAvailable && !handBusy ? {
              label: hand ? `Let ${HIRED_HAND_NAME} go` : `Hire ${HIRED_HAND_NAME} · ${HIRED_HAND_DAILY_WAGE} G/day`,
              pick: hand ? dismissHand : hireHand,
            } : undefined}
          >
            {giftDialogue && (
              <StackAcresFriendshipDialogue
                npc={giftDialogue.npc}
                npcLabel={NPC_GIFT_CATALOGUE[giftDialogue.npc].label}
                inventory={processing.inventory}
                friendship={friendship[giftDialogue.npc]}
                result={giftDialogue}
                busy={pendingByPrefix(`give-gift:${giftDialogue.npc}`)}
                hand={giftDialogue.npc === "ray" && handAvailable ? {
                  hired: hand !== null,
                  name: HIRED_HAND_NAME,
                  wage: HIRED_HAND_DAILY_WAGE,
                  busy: handBusy,
                  onHire: hireHand,
                  onDismiss: dismissHand,
                } : undefined}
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
            line={seedSellerLine(openSeeds, growDay, !firstDays.state || firstDays.state.hidden || firstDaysComplete(firstDays.state), forecast(profile?.id ?? "", growDay + 1).rain)}
          />
          <div className="sa-seed-weather">
          <p className="sa-stock-terms">River Valley · {calendar(growDay).name} {calendar(growDay).date} of 14 · Greenhouses grow year-round</p>
          <p className="sa-stock-yield">{["Today", "Tomorrow", "Day 3"].map((label, i) => {
            const weather = forecast(profile?.id ?? "", growDay + i);
            return label + " " + weather.condition + " " + weather.temperature + "°C";
          }).join(" · ")}</p>
          </div>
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
                  <div className="sa-seed-head">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/stackacres-td/ui/items/crop-${crop}.png`} alt="" width={22} height={30} />
                    <h3>{def.label}</h3>
                    {held > 0 && <span className="sa-seed-held">You have {held}</span>}
                    <StoreCost amount={def.seedCost} />
                  </div>
                  <p className="sa-seed-facts">
                    Ready in {days} {days === 1 ? "day" : "days"} · {inSeason(crop, growDay) ? "In season" : "Out of season"}
                  </p>
                  <p className="sa-seed-facts">Sells for about {(expected * future.price).toLocaleString()} Gold{expected > 1 ? ` (${expected} at ${future.price.toLocaleString()} each)` : ""}</p>
                  <BuyQuantityControls
                    noun="seed"
                    unitPrice={def.seedCost}
                    maxQuantity={STACKACRES_SEED_BAGS_PER_PURCHASE}
                    gold={gold}
                    pending={pending}
                    onBuy={(quantity) => {
                      buySound();
                      ask({ action: "buy-seed", crop, quantity });
                    }}
                  />
                  {risk && <p className="sa-stock-wanted">Weather risk. Hand-water it or plant under glass, or lose one.</p>}
                  {cropPurpose(crop) && <p className="sa-stock-wanted">{cropPurpose(crop)}</p>}
                  {wantedFor && <p className="sa-stock-wanted">{wantedFor}</p>}
                  <details>
                    <summary>Market details</summary>
                    <p>Best outdoors · {plantingWindow(crop)}</p>
                    <p>Town buys at {quote.price} G · {quote.need} needed daily · {quote.shortage ? quote.shortage + " short" : "supplied"}</p>
                    <p>At harvest · {expected} × {future.price} G ≈ {expected * future.price - def.seedCost} G after seed, before care and upkeep</p>
                    {!grocery?.owned && (
                      <p>
                        Market · {stock ? stock + " in stock" : "Sold out"}. {regions[next.region].name} sends {next.quantity} in {next.arrival - growDay}d at 6 AM · {next.wholesale} G each + {next.freight} G freight
                        {next.condition === "Storm" || next.condition === "Frost" ? " · " + next.condition + " delay" : ""}
                      </p>
                    )}
                  </details>
                </div>
              );
            })}
          </div>
          {!isSeedUnlocked(STARTER_SEED_CROP, builtKinds) && (
            <p className="sa-lock-hint">Ray’s starter radishes were a gift. Build the Kitchen Counter to buy more radish seeds here.</p>
          )}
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
          flour={flour}
          market={{ profile: profile?.id ?? "", day: growDay }}
          buyer={townBuyer}
          soldVegetable={firstDays.state?.soldVegetable}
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
            ask({ action: "load-supply-bus", item, quantity });
          }}
          inventory={processing.inventory}
          groceryOwned={Boolean(grocery?.owned)}
          onShipToGrocery={(item, quantity) => {
            sellSound();
            ask({ action: "ship-to-grocery", item, quantity });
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
          aria-label="Ray's Shop"
          onMouseDown={(event) => {
            if (event.currentTarget === event.target) { panelSound(); setShowStore(false); }
          }}
        >
          <div className="sa-store-card">
            <header className="sa-store-head">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={rayPortrait("happy")} alt="" className="sa-store-mark" />
              <h2>Ray&apos;s Shop</h2>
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

            {(() => {
              const tier = influenceTier(influence);
              const next = nextInfluenceTier(influence);
              return (
                <p className="sa-store-favor">
                  <Sparkles size={14} aria-hidden="true" />
                  <strong>{tier.label}</strong>
                  <span>
                    {tier.discountBps > 0
                      ? `${tier.discountBps / 100}% off tools, cutters and feed.`
                      : "No discount yet."}
                    {next &&
                      ` ${(next.threshold - influence).toLocaleString()} more Influence to ${next.label}.`}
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
                    Rent an animal for one batch, or buy one and it stays.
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
                    You have <strong>{feed}</strong> {feed === 1 ? "serving" : "servings"}. A hungry animal makes nothing
                    until you feed it. Sheep and cows eat Straw too.
                  </p>
                  <div className="sa-stock-cards">
                    {Object.entries(STACKACRES_FEED).map(([id, item]) => {
                      const lock = evaluateStackAcresShopLock(item, shopProgress);
                      const price = applyInfluenceDiscount(item.cost, influence);
                      const pending = isPending(`buy-feed:${id}`);
                      return (
                        <div
                          key={id}
                          className={lock.isUnlocked ? "sa-stock-card" : "sa-stock-card is-locked"}
                        >
                          <h3>{item.label}</h3>
                          <p className="sa-stock-terms">{item.servings} servings, {Math.round(price / item.servings)} Gold each</p>
                          {/* The buy key carries the price, so it is only said here when there is no key, or a discount to see. */}
                          {(!lock.isUnlocked || price < item.cost) && (
                            <p className="sa-stock-yield">
                              {price < item.cost && (
                                <span className="sa-stock-was">{item.cost.toLocaleString()}</span>
                              )}{" "}
                              <StoreCost amount={price} />
                            </p>
                          )}
                          {lock.lockHint && (
                            <p className="sa-lock-hint" id={`sa-lock-hint-${id}`}>
                              <Lock size={13} aria-hidden="true" />
                              <span>{lock.lockHint}</span>
                            </p>
                          )}
                          {lock.isUnlocked ? (
                            <BuyQuantityControls
                              noun={id === "feed_sack" ? "sack" : "shipment"}
                              unitPrice={price}
                              maxQuantity={STACKACRES_FEED_SHIPMENTS_PER_PURCHASE}
                              gold={gold}
                              pending={pending}
                              onBuy={(quantity) => {
                                buySound();
                                ask({ action: "buy-feed", itemId: id, quantity });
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
                </>
              )}

              {storeTab === "hunting" && (
                <>
                  <StoreShelf icon="ico-bow">Weapons</StoreShelf>
                  <div className="sa-stock-cards">
                    {HUNTING_WEAPONS.map((each) => {
                      const owned = ownedWeapons[each];
                      const locked = each === "rifle" && levelForXp(skills.hunting) < RIFLE_HUNTING_LEVEL;
                      return (
                        <div key={each} className="sa-stock-card" data-testid={`sa-buy-${each}`}>
                          <StackAcresIcon name={`ico-${each}`} size={40} />
                          <h3>{each === "bow" ? "Bow and arrows" : "Rifle"}</h3>
                          <p className="sa-stock-terms">
                            {each === "bow"
                              ? "For small game and deer. You draw it, and you have to get close."
                              : "Takes everything, boar, elk and bear too. Has a scope and reaches much further."}
                          </p>
                          <p className="sa-stock-yield">
                            <StoreCost amount={WEAPON_PRICES[each]} />
                          </p>
                          {locked && !owned && <p className="sa-sheet-note">Needs Hunting level {RIFLE_HUNTING_LEVEL}.</p>}
                          <button
                            type="button"
                            className="sa-cta"
                            disabled={
                              owned ||
                              locked ||
                              isPending("buy-hunting-weapon") ||
                              !((profile?.unlimitedGold ?? false) || (profile?.goldBalance ?? 0) >= WEAPON_PRICES[each])
                            }
                            onClick={() => {
                              buySound();
                              ask({ action: "buy-hunting-weapon", weapon: each });
                            }}
                          >
                            {owned ? "Owned" : locked ? "Locked" : "Buy"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <StoreShelf icon="ico-huntingtag">Hunting Tags</StoreShelf>
                  <div className="sa-stock-cards">
                    <div className="sa-stock-card" data-testid="sa-buy-hunting-tag">
                      <StackAcresIcon name="ico-huntingtag" size={40} />
                      <h3>Hunting Tag</h3>
                      <p className="sa-stock-terms">
                        Lets you trail big game (deer, boar, elk, bear) in the Deep Woods or Far Field. Boar, elk and bear need the rifle. Small game needs no tag. A miss keeps the tag.
                        A clean shot uses it, and so does a bad one.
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
                          ask({ action: "buy-hunting-tag" });
                        }}
                      >
                        {hunt !== null && hunt.tagsLeft === 0 ? "Sold out this week" : "Buy"}
                      </button>
                    </div>
                  </div>
                  <StoreShelf icon="ico-rifle">Aim</StoreShelf>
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
                  {(["can", "hoe"] as const).map((tool) => (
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
                          <StackAcresIcon name={tool === "hoe" ? "ico-hoe" : "ico-watering-can"} size={32} />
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
                                  ask({ action: "buy-equipment", kind });
                                }}
                              >
                                {!enoughGold ? needGold(def.gold) : "Buy"}
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  </Fragment>
                  ))}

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
                    const next = nextToolTier(toolTier);
                    const listPrice = toolUpgradePrice(toolTier);
                    if (!next || listPrice === null) {
                      return (
                        <p className="sa-sheet-note">
                          You hold the finest tool on the farm. Nothing left to buy here.
                        </p>
                      );
                    }
                    const price = applyInfluenceDiscount(listPrice, influence);
                    const def = stackacresToolTierDef(next);
                    // Unlimited Gold makes the spend a no-op on the server, so never disable on the balance.
                    const affordable =
                      (profile?.unlimitedGold ?? false) || (profile?.goldBalance ?? 0) >= price;
                    const lock = evaluateStackAcresShopLock(def, shopProgress);
                    return (
                      <div className="sa-stock-cards">
                        <div className={lock.isUnlocked ? "sa-stock-card" : "sa-stock-card is-locked"}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={def.sprite} alt="" className="sa-tool-art" width={72} height={72} />
                          <h3>{def.label}</h3>
                          <p className="sa-stock-terms">{def.blurb}</p>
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
                            onClick={() => { buySound(); ask({ action: "upgrade-tool" }); }}
                          >
                            {!lock.isUnlocked ? "Locked" : affordable ? "Buy" : needGold(price)}
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                  <p className="sa-sheet-note">
                    A better spade makes a harvest more likely to come up rich, and a rich harvest
                    brings in extra produce on top.
                  </p>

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
                                  ask({ action: "buy-cutter", cutter: id });
                                }}
                              >
                                {!lock.isUnlocked ? "Locked" : affordable ? "Buy" : needGold(price)}
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  </>
                  )}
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
          flour={flour}
          angler={angler}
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
          inventory={processing.inventory}
          settings={<StackAcresMenuSettings soundEnabled={soundEnabled} onToggleSound={toggleAppSound}
            musicOn={!farmSound.muted} onToggleMusic={farmSound.toggle} />}
          view={journal}
          angler={angler}
          onClaimBoard={onClaimBoard}
          firstDays={{
            state: firstDays.state ? firstDaysChecklist(firstDays.state, liveUnits) : { done: [], hidden: true },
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
      {firstDays.letterOpen && <StackAcresRayLetter onClose={() => {
        panelSound();
        firstDays.closeLetter();
        const tip = firstDays.state && firstDaysTip(firstDays.state);
        if (tip) setLastCollect({ text: tip, nonce: Date.now() });
      }} />}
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
      {showMill && millMachine && (
        <StackAcresMillCard
          flour={flour}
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
          onName={(unitId, name) => { panelSound(); ask({ action: "name-animal", unitId, name }); }}
          onPair={(unitId, withId) => { ask({ action: "pair-animals", unitId, withId }); }}
          onWelcome={(unitId) => { ask({ action: "welcome-young", unitId }); }}
          onGoodbye={(unitId) => { panelSound(); ask({ action: "retire", unitId }); }}
          now={new Date(nowMs)}
          today={barnToday}
          busy={["care", "pair-animals", "welcome-young", "retire"].some(pendingByPrefix)}
          hasBarn={hasBarn}
          onTend={onTendAnimal}
          onBuyCat={onHomesteadMap && !ownsCat ? () => { ask({ action: "buy-cat" }); } : null}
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
