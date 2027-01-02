"use client";

import { inventoryQuantity } from "@/lib/stackacres/inventory";
import { serverNow, syncServerClock } from "@/lib/stackacres/server-clock";
import {
  dropCachedStackAcresView,
  SAVE_GONE_REASON,
} from "@/lib/stackacres/save-visit";
import type { TalkSituation } from "@/lib/stackacres/talk/types";
import { coopFenceSquares, fenceKey, henHomeMissing, type FencePiece } from "@/lib/stackacres/fences";
import { PATH_KIND_DEFS, nextPathKind, pathKey, type PathKind, type PathPiece } from "@/lib/stackacres/cobblestone";
import { sprinklerKey, type Sprinkler, type SprinklerKind } from "@/lib/stackacres/sprinklers";
import { dogSquares, type GuardDog } from "@/lib/stackacres/guard-dog";
import { mapToSoilTile, soilToMapTile } from "@/lib/stackacres/hoeable";
import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
  useSyncExternalStore,
} from "react";
import clsx from "clsx";
import {
  Heart,
  Home,
  X,
} from "lucide-react";
import { StackAcresLoading } from "./stackacres-loading";
import { StackAcresLogo } from "@/components/brand/stackacres-logo";
import { useMinHoldFade } from "@/components/loading/use-min-hold-fade";
import { useFinePointer, useLandscape, useTabletWidth } from "@/components/use-media-query";
import { rotatePrompt } from "@/lib/stackacres/rotate-prompt";
import { useLandscapeLock } from "./use-landscape-lock";
import { useAppShell } from "@/components/shell/app-shell";
import { useFarmSite } from "@/components/shell/use-farm-site";
import {
  setAmbienceAwake,
  setAmbienceHerd,
  setFarmSfxMuted,
  startAmbience,
  stopAmbience,
} from "@/lib/audio/stackacres-ambience";
import { stopStackAcresMusic } from "@/lib/audio/stackacres-music";
import {
  buySound,
  collectSound,
  expandSound,
  eatSound,
  feedSound,
  forageSound,
  journalSound,
  mapSound,
  morningSound,
  panelSound,
  refusedSound,
  sellSound,
  sowSound,
  toolSound,
  townFavorSound,
  petSound,
  pourSound,
  scoopSound,
} from "@/lib/audio/stackacres-sfx";
import {
  STACKACRES_CATALOGUE,
  STACKACRES_CROPS,
  STACKACRES_LIVESTOCK,
  isLivestock,
  type SeedStock,
  type StackAcresCrop,
  type StackAcresMarketLivestock,
  type StackAcresStock,
} from "@/lib/stackacres/catalogue";
import { buyOptionsForZone, type BuyOption } from "@/lib/stackacres/district-panel";
import { HOME_SECTOR, isSectorUnlocked, type SectorId } from "@/lib/stackacres/sectors";
import { stackacresUpkeepDay, upkeepState, type StackAcresUpkeepState } from "@/lib/stackacres/upkeep";
import { withLocalClockUnit, type StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import { findCascadeTargets } from "@/lib/stackacres/harvest-cascade";
import {
  stockZone,
  stocksInZone,
} from "@/lib/stackacres/world";
import {
  createSoilMap,
  type SoilTile,
} from "@/lib/stackacres/soil";

import { flourChoices } from "@/lib/stackacres/flour-choice";
import { emptyInventory } from "@/lib/stackacres/inventory";
import { withMachineClock, type MachineKind } from "@/lib/stackacres/machines";
import type { RecipeId } from "@/lib/stackacres/recipes";
import {
  FRIENDSHIP_NPCS,
  NPC_GIFT_CATALOGUE,
  freshFriendship,
  friendshipView,
  isGiftableItem,
  isNpcId,
  type NpcId,
  type StackAcresFriendshipView,
} from "@/lib/stackacres/friendship";
import { pleasedToSee } from "@/lib/stackacres/talk/gifts";
import { INSTITUTION_IDS, type CommunitySupply, type InstitutionId } from "@/lib/stackacres/institutions";
import { HousingSheet } from "./HousingSheet";
import { isCityHome, type CityHome } from "@/lib/stackacres/housing";
import type { CropSales } from "@/lib/stackacres/crop-pay";
import { FRESH_REVIVAL, NEVER_REPAIRED, type RepairedDaysAgo, type RevivalStages } from "@/lib/stackacres/revival";
import { GYM_STATIONS, hasEnergyFor, workOutBlock, workOutBlockMessage, type GymStationId } from "@/lib/stackacres/fitness";
import { RevivalSheet } from "./RevivalSheet";
import { type MachineItemId } from "@/lib/stackacres/machine-items";
import { FISHING_BAIT_ITEM } from "@/lib/stackacres/fishing";
import { startFishingRun } from "@/lib/stackacres/fishing-score";
import { useFishingBook } from "./use-fishing-book";
import { useTalkMemory } from "./use-talk-memory";
import { EMPTY_FISH_LOG, type FishLog } from "@/lib/stackacres/fish-log";
import { StackAcresCatchCard, type LandedFish } from "./stackacres-catch-card";
import { DailyFishingResult } from "./daily-fishing";
import {
  NO_SKILL_XP,
  levelForXp,
  mergeSkillXp,
  type SkillXp,
} from "@/lib/stackacres/skills";
import type { HuntStarted, HuntView, ShotOutcome } from "@/lib/stackacres/hunt-types";
import {
  HUNTING_WEAPONS,
  NO_WEAPONS,
  WEAPON_LABELS,
  type HuntingWeapon,
} from "@/lib/stackacres/hunting";
import { useHuntGame } from "./hunt-game";
import type { WoodNodeSnapshot } from "@/lib/stackacres/wood";
import type { StoneNodeSnapshot } from "@/lib/stackacres/stone-nodes";
import { forageEnergyGain, type ForageNodeSnapshot } from "@/lib/stackacres/forage";
import {
  type ActionBatchWindow,
  type BatchableAction,
} from "@/lib/stackacres/action-batch";
import { PEN_ZONE_IDS, type ZoneId } from "@/lib/stackacres/zones";
import type { PlayerProfile } from "@/lib/profile/types";
import { useOnboardingTour } from "@/lib/onboarding/use-onboarding-tour";
import { STACKACRES_DESKTOP_TOUR_STEPS, STACKACRES_TOUR_LOOK, STACKACRES_TOUR_STEPS } from "@/lib/onboarding/tour-steps";
import { StackAcresIcon } from "./stackacres-icon";
import { FarmHudResources } from "./farm-hud-resources";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";
import { StackAcresGreenhousePanel } from "./stackacres-greenhouse-panel";
import { TownContractsModal } from "./TownContractsModal";
import { orderProgress } from "@/lib/stackacres/order-help";
import type { FarmActionResult } from "./farm-action-result";
import { WorkshopModal } from "./WorkshopModal";
import type { WorkshopActionResult } from "./workshop-action-result";
import { CityLounge } from "./city-lounge";
import { StackAcresBarnPanel, barnCardsFor } from "./stackacres-barn-panel";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";
import { type HerdBook } from "@/lib/stackacres/bloodlines";
import { StackAcresLeaveFarm } from "./stackacres-leave-farm";
import { StackAcresMenuSettings } from "./stackacres-menu-settings";
import { useFarmSound } from "./stackacres-music-toggle";
import { StackAcresPlayScreen } from "./stackacres-play-screen";
import { StackAcresFullscreenKey, StackAcresTurnButton } from "./fullscreen-controls";
import { useFullscreenKey } from "./use-fullscreen";
import { usePageZoomGuard } from "./use-page-zoom-guard";
import { useDialogFocus } from "./use-dialog-focus";
import { useKeyboardRoom } from "./use-keyboard-room";
import { useGamepadMenus } from "./use-gamepad-menus";
import { useControlPrefsOnPage } from "../stackacres-td/control-prefs";
import { useWakeLock } from "./use-wake-lock";
import { useKeyLabel, withKey } from "../stackacres-td/use-key-label";
import { HomeScreenButton, HomeScreenHost } from "@/components/pwa/stackacres-home-screen";
import { StackAcresCookieNotice } from "./stackacres-cookie-notice";
import { STOCK_ICON } from "./stock-icon";
import { StackAcresSleepDialogue } from "./stackacres-sleep-dialogue";
import { StackAcresDaySummary } from "./stackacres-day-summary";
import { chapterReady, chaptersSettled, STORY_CHAPTERS } from "@/lib/stackacres/story-chapters";
import { visitorOn, VISITORS } from "@/lib/stackacres/visitors";
import { farmKnown } from "@/lib/stackacres/talk/farm-known";
import type { Sold } from "@/lib/stackacres/talk/sold";
import { gatheringNotice } from "@/lib/stackacres/gatherings";
import { neighboursPage, peoplePage } from "@/lib/stackacres/people-page";
import { readTalkRecord } from "@/lib/stackacres/talk/memory";
import { FRIEND_FROM } from "@/lib/stackacres/closeness";
import { StackAcresFriendshipDialogue } from "./stackacres-friendship-dialogue";
import { useFarmPlaytime } from "./use-farm-playtime";
import { StackAcresRayLetter } from "./stackacres-first-days";
import { STARTER_SEED_CROP } from "@/lib/stackacres/starter-seeds";
import { useStackAcresFirstDays } from "./use-stackacres-first-days";
import { StackAcresIntro } from "./stackacres-intro";
import { introOwed, openingStep } from "@/lib/stackacres/intro";
import { firstDaysChecklist, rayGreeting, RAY_ON_BREAD, RAY_ON_STEW } from "@/lib/stackacres/first-days";
import { earlyNight } from "@/lib/stackacres/early-night";
import { DayTally, type DayTallyData } from "@/lib/stackacres/day-tally";
import { StackAcresGoalTag } from "./stackacres-goal-tag";
import { rayStory } from "@/lib/stackacres/ray-story";
import type { RayHenStage } from "@/lib/stackacres/ray-hen";
import { rayLead, rayNote } from "@/lib/stackacres/ray-guide";
import { useDesktopBelt } from "../stackacres-td/use-input-mode";
import { farmGoal } from "@/lib/stackacres/goal";
import { rayMoodGesture, type RayMood } from "@/lib/stackacres/ray-portrait";
import { StackAcresMillCard } from "./stackacres-mill-card";
import type { FarmBoardView } from "@/lib/stackacres/farm-board";
import { StackAcresMapSheet } from "./stackacres-map-sheet";
import type { StackAcresWorldApi, TapPoint } from "./world-contract";
import { StackAcresToolbelt } from "./stackacres-toolbelt";
import { StackAcresKitButton } from "./stackacres-kit-button";
import { nextSeed } from "@/lib/stackacres/smart-action";
import { StackAcresSeedWheel, type SeedWheelItem } from "./stackacres-seed-wheel";
import { Campfire } from "./lunch";
import { StackAcresBag } from "./stackacres-bag";
import {
  type BeltTool,
  BELT_TOOL_DEFS,
  QUICK_TOOLS,
  BELT_TOOLS,
  WATER_TOOLS,
  isFishingGear,
  isHomesteadTool,
} from "@/lib/stackacres/toolbelt";
import { createSquareAhead } from "./square-ahead";
import { WATER_CAPACITY, waterCapacity } from "@/lib/stackacres/water-can";
import {
  ENERGY_REGEN_CAP,
  ENERGY_START,
  HUNTING_STALK_ENERGY,
  TOO_TIRED_TO_HUNT,
  FISHING_CAST_ENERGY,
  energyAt,
  type FoodItem,
  type StackAcresEnergyAnchor,
} from "@/lib/stackacres/energy";
import { NOT_SLEEPY, canSleepAt, clockLabel, farmClockAt, gameDayAt, gameHourAt, growDayAt, isNightHour, offsetAfterSleep, WAKE_HOUR } from "@/lib/stackacres/clock";
import { cropsRainMissed, forecast } from "@/lib/stackacres/weather";
import { atRisk } from "@/lib/stackacres/pen-trouble";
import { actionForUnits } from "@/lib/stackacres/action-batch";
import { herdNews } from "@/lib/stackacres/herd-news";
import { plantingOutlook } from "@/lib/stackacres/planting-outlook";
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
import { SEED_SELLER } from "@/lib/stackacres/seed-seller";
import type { TownBuyerId } from "@/lib/stackacres/town-buyers";
import { MarketSetup } from "./market-setup";
import type { MarketProgress } from "@/lib/stackacres/town-trade";
import { marketOpen } from "@/lib/stackacres-td/shifts";
import { newRestaurant } from "@/lib/stackacres/restaurant";
import { TownBuyerSheet } from "./town-buyer-sheet";
import { SupplyBusSheet } from "./supply-bus-sheet";
import { busHasLeft, busPhaseAt, type StackAcresSupplyBusView } from "@/lib/stackacres/supply-bus";
import { chapterFinishedBy, chapterMadeBy, type Chapter, type ChapterGoal } from "@/lib/stackacres/chapters";
import { StackAcresChapterCard } from "./stackacres-chapters";
import { StackAcresJournalSheet } from "./stackacres-journal";
import {
  type LandObstacleSnapshot,
} from "@/lib/stackacres/land-clearing";
import { journalView, type JournalInput } from "@/lib/stackacres/journal";
import { useStackAcresMusic } from "./use-stackacres-music";
import { StackAcresTopdownWorld } from "../stackacres-td/topdown-world";
import {
  STACKACRES_STARTING_TIER,
  type StackAcresToolTier,
} from "@/lib/stackacres/equipment";
import {
  STACKACRES_CUTTERS,
  STACKACRES_STARTING_CUTTER,
  heldStackAcresCutter,
  isStackAcresCutter,
  type StackAcresCutter,
} from "@/lib/stackacres/cutters";
import { isUnbuiltCutter } from "@/lib/stackacres/unbuilt";
import {
  canRowLength,
  hoeRowLength,
  type StackAcresEquipment,
} from "@/lib/stackacres/hoes";
import {
  HIRED_HAND_BEDS_TO_HIRE,
  HIRED_HAND_CHORES_EVERY_MS,
  HIRED_HAND_DAILY_WAGE,
  HIRED_HAND_NAME,
  HIRED_HAND_WAGE_LABEL,
  hiredHandTerms,
  type HiredHandView,
} from "@/lib/stackacres/hired-hand";
import {
  type StackAcresShopProgress,
} from "@/lib/stackacres/shop-locks";
import { type Action } from "@/lib/stackacres/farm-actions";
import {
  isOptimisticUnitId,
  type FarmPredictContext,
} from "@/lib/stackacres/optimistic-actions";
import { EMPTY_EMPIRE, isPlaced, type EmpireSnapshot } from "@/lib/stackacres/empire-buildings";
import { cropFieldObstacleKeys } from "@/lib/stackacres/crop-field-obstacles";
import { builtSquares, offLimitsGround, takenGround, type FarmGround } from "@/lib/stackacres/building-ground";
import { useEmpireBuild } from "./empire-build";
import { useGreenhousePlace } from "./greenhouse-place";
import { greenhouseSiteKey, type GreenhouseGround, type GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import { useHerdPlace } from "./herd-place";
import { useHerdRoundUp } from "./herd-round-up";
import { useAcreDeed } from "./acre-deed";
import { acresView, type StackAcresAcresView } from "@/lib/stackacres/acres";
import { herdSquares, isHerdStock } from "@/lib/stackacres/herd";
import { stackacresStockNoun } from "@/lib/stackacres/catalogue";
import { herdAwayLine } from "@/lib/stackacres/herd-risk";
import { barnComfort, unitName } from "@/lib/stackacres/barn";
import { calendar, regions } from "@/lib/stackacres/regional";
import { skyKey, skyOf, sunHour } from "@/lib/stackacres-td/sky";
import { SKY_WORDS, SkyIcon } from "./sky-icon";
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
import { isSpeaker, readMs } from "@/lib/stackacres/speech";
import { nameOfPerson } from "@/lib/stackacres-td/landmark-names";
import {
  GuessClaims,
  layFarmField,
  type ClaimKey,
  type FarmFields,
  type GuessField,
  type LayMode,
} from "@/lib/stackacres/pending-guesses";
import { TownStock, SpadeUpgrade } from "./town-stock";
import { SeedSellerSheet } from "./seed-seller-sheet";
import { type FarmProcessing, type StackAcresResponse, cacheStackAcresView, farmFieldsOf, readCachedStackAcresView } from "./farm-response";
import { useStoredPreference } from "@/components/use-stored-preference";
import { type GiftDialogueState } from "./farm-screen-shared";
import { useFieldWork } from "./use-field-work";
import { StackAcresPlacingStrip } from "./stackacres-placing-strip";
import { useHouseArrange } from "./house-arrange";
import { STARTING_HOUSE_LAYOUT, type HousePlacement } from "@/lib/stackacres/house-layout";
import { useFishingCatch, type CatchCardState } from "./use-fishing-catch";
import { useFarmActions } from "./use-farm-actions";
import { useFarmRefresh } from "./use-farm-refresh";

const NOTICE_MS = 3200;
const RAIN_RETRY_MS = 20_000;
const SILO_RETRY_MS = 30_000;
const SILO_SAYS_AFTER_MS = 2_400;

function withLocalClock(units: StackAcresUnitSnapshot[], nowMs: number, day: number, hasBarn: boolean): StackAcresUnitSnapshot[] {
  return units.map((unit) => withLocalClockUnit(unit, nowMs, day, barnComfort(hasBarn)));
}

const NO_CLAIMS: ReadonlySet<ClaimKey> = new Set();

const ACRE_BOUGHT_READ_MS = 5_000;
const UPKEEP_RETRY_MS = 30_000;

const OUTDOOR_PLACES = new Set(["The Homestead", "The Far Field", "Town Square", "Country Road", "The Deep Woods"]);
const FIRST_RUN_OFF = process.env.NEXT_PUBLIC_STACKACRES_SKIP_FIRST_RUN === "1";
/** Whether the page address carries `?name=1`. Read when asked, since the address changes without a reload. */
const urlAsks = (name: string) => typeof window !== "undefined" && new URLSearchParams(window.location.search).get(name) === "1";
const firstRunAsked = urlAsks("firstrun");

/** Keyed on the visit: going back to the title starts from scratch, so the next save never opens on what the last one
 *  left in state. */
export function StackAcresFarm() {
  const [visit, setVisit] = useState<{ id: number; notice: string | null }>({ id: 0, notice: null });
  // Ends one visit only: a late answer from a farm already left must not close the next one.
  const backToTitle = useCallback(
    (notice: string | null = null) => setVisit((now) => (now.id === visit.id ? { id: now.id + 1, notice } : now)),
    [visit.id],
  );
  // Here, not on the screen below: going back to the title is still inside the game and stays full screen.
  useFullscreenKey();
  usePageZoomGuard();
  useDialogFocus();
  useKeyboardRoom();
  useGamepadMenus();
  useControlPrefsOnPage();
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
        <StackAcresLogo variant="wordmark" className="sa-rotate-logo" alt="" aria-hidden="true" />
        <h1>{prompt.title}</h1>
        <p>{prompt.line}</p>
        {prompt.turn && <StackAcresTurnButton label={prompt.turn} />}
        <HomeScreenButton className="sa-a2hs-button is-primary" />
        <StackAcresCookieNotice farmSite={farmSite} />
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
  const [house, setHouse] = useState<readonly HousePlacement[]>(STARTING_HOUSE_LAYOUT);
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
  const [repaired, setRepaired] = useState<RepairedDaysAgo>(NEVER_REPAIRED);
  const [rentDueMs, setRentDueMs] = useState<number | null>(null);
  const [cityHomes, setCityHomes] = useState<CityHome[]>([]);
  const [homesElsewhere, setHomesElsewhere] = useState(0);
  const [cropSales, setCropSales] = useState<CropSales | null>(null);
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
    const next = fresh ? { ...clock, hour: WAKE_HOUR } : clock;
    setFarmClock((prev) => prev.hour === next.hour && prev.day === next.day && prev.growDay === next.growDay ? prev : next);
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => startTransition(syncClock), 2000);
    return () => window.clearInterval(timer);
  }, [syncClock]);
  const rainy = rainyDays.includes(growDay);
  // What the forecast calls today, for the clock's mark and for how the map looks. The server alone says whether it rains.
  const todaySky = skyOf(rainy, forecast(profile?.id ?? "", growDay));
  const weatherDay = useRef<number | null>(null);
  const [sleepDialog, setSleepDialog] = useState<TapPoint | null>(null);
  const [daySummary, setDaySummary] = useState<DayTallyData | null>(null);
  /** From lights out until the summary closes, the day being summed up. The clock is already on the next one. */
  const dayEnding = useRef<number | null>(null);
  /** The player and their save, "" until the farm is read. */
  const anglerSave = useRef("");
  const tallyRef = useRef<DayTally | null>(null);
  const dayTally = useCallback(() => {
    tallyRef.current ??= new DayTally(() => ({ save: anglerSave.current || null, day: dayEnding.current ?? growDayNow() }));
    return tallyRef.current;
  }, [growDayNow]);
  const daySummaryOpen = useRef(false);
  const fieldRef = useRef<HTMLDivElement>(null);
  const [capacity, setCapacity] = useState<Partial<Record<StackAcresStock, number>>>({});
  const [toolTier, setToolTier] = useState<StackAcresToolTier>(STACKACRES_STARTING_TIER);
  const [axe, setAxe] = useState<AxeLevel>(1);
  const [cutters, setCutters] = useState<StackAcresCutter[]>([STACKACRES_STARTING_CUTTER]);
  // Kept on the device between visits. Until one is picked, the best cutter owned is in hand.
  const [pickedCutter, setPickedCutter] = useStoredPreference<StackAcresCutter | null>({
    key: "sa-cutter",
    fallback: null,
    parse: (raw) => (isStackAcresCutter(raw) ? raw : null),
  });
  const [meals, setMeals] = useState<import("@/lib/stackacres/lunch").LunchItem[]>([]);
  const [equipment, setEquipment] = useState<StackAcresEquipment[]>([]);
  const canCapacity = useMemo(() => waterCapacity(equipment), [equipment]);
  const [hand, setHand] = useState<HiredHandView | null>(null);
  const [hunt, setHunt] = useState<HuntView | null>(null);
  const huntAssistRef = useRef(false);
  // "1" is how an earlier version stored it.
  const [huntAssist, chooseHuntAssist] = useStoredPreference<boolean>({
    key: "sa-hunt-assist",
    fallback: false,
    parse: (raw) => raw === "true" || raw === "1",
    apply: (on) => {
      huntAssistRef.current = on;
    },
  });
  const [huntGuide, setHuntGuide] = useState(false);
  /** What he means to carry. What he actually takes is one he owns. */
  const [weaponPick, chooseWeapon] = useStoredPreference<HuntingWeapon>({
    key: "sa-hunt-weapon",
    fallback: "rifle",
    parse: (raw) => (raw === "bow" ? "bow" : "rifle"),
  });
  const ownedWeapons = hunt?.owned ?? NO_WEAPONS;
  const weapon: HuntingWeapon = ownedWeapons[weaponPick] ? weaponPick : ownedWeapons.rifle ? "rifle" : "bow";
  const weaponRef = useRef(weapon);
  useEffect(() => {
    weaponRef.current = weapon;
  }, [weapon]);
  /** Hands an answer to the hunt (hunt-game.tsx), which is set up after `act` is. */
  const beginHunt = useRef<((started: HuntStarted) => void) | null>(null);
  const settleHunt = useRef<((attemptId: string, shot: ShotOutcome) => void) | null>(null);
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
  const [showBarn, setShowBarn] = useState(false);
  const [friendship, setFriendship] = useState<Record<NpcId, StackAcresFriendshipView>>(() => {
    const initial = {} as Record<NpcId, StackAcresFriendshipView>;
    FRIENDSHIP_NPCS.forEach((npc) => {
      initial[npc] = friendshipView(npc, freshFriendship(), new Date());
    });
    return initial;
  });
  const [giftDialogue, setGiftDialogue] = useState<GiftDialogueState | null>(null);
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
  }));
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
  const desktop = useDesktopBelt();
  const [automatic, setAutomatic] = useState(false);
  const [pinned, setBelt] = useState<BeltTool>("hand");
  const [wasNearWater, setWasNearWater] = useState(nearWater);
  if (nearWater !== wasNearWater) {
    setWasNearWater(nearWater);
    if (!nearWater && isFishingGear(pinned)) setBelt("hand");
  }
  const [squareAhead] = useState(createSquareAhead);
  const hasSquareAhead = useSyncExternalStore(squareAhead.subscribe, () => squareAhead.get() !== null, () => false);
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
  const [showMap, setShowMap] = useState(false);
  const [showFarmMenu, setShowFarmMenu] = useState<false | "today" | "people">(false);
  // A changing dismiss handler would refocus Close on every farm update.
  const closeFarmMenu = useCallback(() => {
    panelSound();
    setShowFarmMenu(false);
  }, []);
  const farmSound = useFarmSound();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [chapterCard, setChapterCard] = useState<Chapter | null>(null);
  const [showSeedSeller, setShowSeedSeller] = useState(false);
  const [rayHen, setRayHen] = useState<RayHenStage>("home");
  const [talkingCoop, setTalkingCoop] = useState(false);
  const [marketProgress, setMarketProgress] = useState<MarketProgress>("unlicensed");
  const [postOffice, setPostOffice] = useState(false);
  const [townBuyer, setTownBuyer] = useState<TownBuyerId | null>(null);
  const [lastSold, setLastSold] = useState<Sold | null>(null);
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
  const [showContracts, setShowContracts] = useState(false);
  const [showWorkshop, setShowWorkshop] = useState(false);
  const [showGreenhouse, setShowGreenhouse] = useState(false);
  const [fireId, setFireId] = useState<string | null>(null);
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
  /** Server answers only: an acre is never guessed. */
  const [acres, setAcres] = useState<StackAcresAcresView>(() => acresView([]));
  const ownedAcres = useMemo(() => new Set(acres.owned), [acres]);
  const [guardDogs, setGuardDogs] = useState<GuardDog[]>([]);
  const [herdBook, setHerdBook] = useState<HerdBook | null>(null);
  const [ownsCat, setOwnsCat] = useState(false);
  const [madeGoals, setMadeGoals] = useState<ChapterGoal[]>([]);
  const fencedSquares = useMemo(() => new Set(fences.map((piece) => fenceKey(piece.tx, piece.ty))), [fences]);
  const lastProcessing = useRef<Pick<StackAcresResponse, "work" | "processed" | "sold"> | null>(null);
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
  useWakeLock(hasStarted);
  const mapKey = useKeyLabel("map");
  const menuKey = useKeyLabel("menu");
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
    if (response.status === 401 && mounted.current && slotRef.current === save) {
      stopAmbience();
      stopStackAcresMusic();
      onBackToTitle();
    }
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
  const actRef = useRef<((request: Action) => Promise<FarmActionResult>) | null>(null);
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
    introOwed({ newFarm, replay: urlAsks("intro"), off: FIRST_RUN_OFF });

  const [wardrobe, setWardrobe] = useState<{ state: FarmerWardrobeState; owned: string[]; chosen: boolean; revision: number } | null>(null);
  const wardrobeRevisionRef = useRef(1);
  const [wardrobeSettled, setWardrobeSettled] = useState(false);
  const [wardrobeAttempt, setWardrobeAttempt] = useState(0);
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
  }, [farmFetch, hasStarted, wardrobeAttempt]);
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
    requestCreator: hasStarted && urlAsks("farmer"),
    off: FIRST_RUN_OFF,
    moviePending,
  });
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
  useOnboardingTour(tourProfile, desktop ? STACKACRES_DESKTOP_TOUR_STEPS : STACKACRES_TOUR_STEPS, farmFree && hasSquareAhead, STACKACRES_TOUR_LOOK);

  useFarmPlaytime(hasStarted, farmFetch);

  /** An AudioContext built before a user gesture stays suspended, and every queued cue would then fire at once. */
  useEffect(() => {
    if (!hasStarted) return;
    startAmbience();
    return () => stopAmbience();
  }, [hasStarted]);

  useEffect(() => {
    if (!hasStarted) return;
    const onVisible = () => setAmbienceAwake(!moviePending && document.visibilityState === "visible");
    onVisible();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [hasStarted, moviePending]);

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
  /** A fight has the screen: everything pinned over the map steps aside. */
  const [fighting, setFighting] = useState(false);
  const { book, load: loadBook, update: updateBook } = useFishingBook(farmFetch);
  const { load: loadTalk, talked: onTalkRemembered, record: talkRecord } = useTalkMemory(farmFetch, currentSave);
  const angler = { book, log: fishLog, update: updateBook };
  const [fishingRun, setFishingRun] = useState(() => startFishingRun());
  const [catchCard, setCatchCard] = useState<CatchCardState | null>(null);
  /** What each solo collect's response said, by crop, for `triggerCascade` to read once `act` has resolved. */
  const lastHarvests = useRef(new Map<string, { crit: boolean; units: StackAcresUnitSnapshot[] }>());
  /** The idempotency key of each action whose fate is unknown (a dropped connection). Pressing again reuses it, so it
   *  is a retry and not a second purchase. */
  /** Intents already out. A ref, not state: two presses in one frame would both read the old state. */
  const inFlight = useRef(new Set<string>());
  const unanswered = useRef(new Set<Promise<FarmActionResult>>());
  const actionsSent = useRef(0);
  const batchWindows = useRef(new Map<BatchableAction, { window: ActionBatchWindow; timer: number | null }>());
  const flushSowRef = useRef<() => void>(() => undefined);
  const transitionInProgress = useRef(false);
  const [savingFarm, setSavingFarm] = useState(false);

  /** Outstanding `place-soil-tile` requests by `tx,ty`. Sowing awaits its bed, or the server may not find it yet. */
  const pendingSoilPlacements = useRef(new Map<string, Promise<FarmActionResult>>());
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
    const { contract, inventory, machines } = fields;
    if (contract !== undefined || inventory || machines) {
      setProcessing((prev) => {
        const next: FarmProcessing = {
          contract: contract === undefined ? prev.contract : layFarmField("contract", prev.contract, contract, mode),
          inventory: inventory ? layFarmField("inventory", prev.inventory, inventory, mode) : prev.inventory,
          machines: machines ? layFarmField("machines", prev.machines, machines, mode) : prev.machines,
        };
        const same =
          next.contract === prev.contract &&
          next.inventory === prev.inventory &&
          next.machines === prev.machines;
        return same ? prev : next;
      });
    }
  }, []);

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
    if (data.equipment) {
      setEquipment(data.equipment);
      setMeals(data.lunch ?? []);
    }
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
        loadTalk(slotRef.current);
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
    if (data.house) setHouse(data.house);
    if (data.rentDueMs !== undefined) setRentDueMs(data.rentDueMs);
    if (data.cityHomes) setCityHomes(data.cityHomes);
    if (data.homesElsewhere !== undefined) setHomesElsewhere(data.homesElsewhere);
    if (data.cropSales) setCropSales(data.cropSales);
    const nextRepaired = data.repairedDaysAgo;
    if (nextRepaired) setRepaired((now) => (INSTITUTION_IDS.every((id) => now[id] === nextRepaired[id]) ? now : nextRepaired));
    const nextRevival = data.revival;
    if (nextRevival) {
      setRevival((now) => (INSTITUTION_IDS.every((id) => now[id] === nextRevival[id]) ? now : nextRevival));
    }
    const nextCommunity = data.community;
    if (nextCommunity) {
      setCommunity((now) => (
        now.shelter === nextCommunity.shelter && now.grocery === nextCommunity.grocery &&
        now.lastDelivery?.item === nextCommunity.lastDelivery?.item &&
        now.lastDelivery?.quantity === nextCommunity.lastDelivery?.quantity ? now : nextCommunity
      ));
    }
    const nextRainyDays = data.rainyDays;
    if (Array.isArray(nextRainyDays)) setRainyDays((days) => (days.join(",") === nextRainyDays.join(",") ? days : nextRainyDays));
    if (data.work || data.processed || data.sold) {
      lastProcessing.current = {
        work: data.work,
        processed: data.processed,
        sold: data.sold,
      };
    }
    if (data.farmBoard) setFarmBoard(data.farmBoard);
    if (data.rayHen) setRayHen(data.rayHen);
    if (data.marketProgress) setMarketProgress(data.marketProgress);
    if (data.supplyBus !== undefined) setSupplyBus(data.supplyBus);
    return true;
  }, [acceptRevision, layFarm, loadBook, loadTalk, syncClock]);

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
      greenhouse,
      built,
      cropFieldsUnlocked,
      soilTiles,
      forageNodes,
      landObstacles,
      woodNodes,
      stoneNodes,
      fences,
      paths,
      sprinklers,
      guardDogs,
      ownedAcres: acres.owned,
      inventory: processing.inventory,
      machines: processing.machines,
      nowMs: serverNow(),
      skills,
      day: growDayNow(),
      rainy: rainyDays.includes(growDayNow()),
    }),
    [
      rainyDays,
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
      paths,
      sprinklers,
      guardDogs,
      acres,
      toolTier,
      axe,
      cutters,
      sectors,
      upkeep,
      influence,
      processing,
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
      if (response.status === 401) return;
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
      if (applyResponse(data, NO_CLAIMS, quiet && actionsSent.current === sentBefore && batchWindows.current.size === 0)) cacheStackAcresView(data, slot);
      const seen = data.openingSeen;
      if (typeof seen === "boolean") {
        if (starterClaimedRef.current === null && !seen) setNewFarmVisit(true);
        starterClaimedRef.current ??= seen;
        setStarterClaimed((prev) => prev ?? seen);
      }
      setOffline(false);
      ok = true;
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
  useFarmRefresh({ setOffline, refresh, offline, profile, hasStarted, revisionRef });

  const hasBarn = processing.machines.some((machine) => machine.kind === "barn");
  const liveUnits = useMemo(
    () => withLocalClock(units, nowMs, growDay, hasBarn),
    [units, nowMs, growDay, hasBarn],
  );

  const barnToday = useMemo(() => stackacresExchangeDay(new Date(nowMs)), [nowMs]);
  const barnCards = useMemo(
    () => barnCardsFor(liveUnits, new Date(nowMs), barnToday),
    [liveUnits, nowMs, barnToday],
  );
  const barnWaiting = barnCards.filter((card) => card.canTend || card.status === "hungry").length;

  const soilMapForTiles = useMemo(() => createSoilMap(soilTiles), [soilTiles]);

  const anyWorking = units.some(
    (unit) =>
      unit.state === "working" ||
      unit.state === "hungry" ||
      unit.state === "dry" ||
      unit.state === "ready",
  ) ||
    processing.machines.some((machine) => machine.status === "working") ||
    energy.level < ENERGY_REGEN_CAP;
  useEffect(() => {
    if (!anyWorking) return;
    const timer = window.setInterval(() => startTransition(() => setNowMs(serverNow())), 1000);
    return () => window.clearInterval(timer);
  }, [anyWorking]);
  const { drainFarm, act, ask, tapBatched } = useFarmActions({ offline, mountedRef: mounted, setOfflineNudge, setError, inFlightRef: inFlight, tapAnchorRef: tapAnchor, buildPredictContext, worldRef: world, heldGuessesRef: heldGuesses, layFarm, setLastCollect, refresh, farmFetch, applyResponse, skillXpSeenRef: skillXpSeen, confirmedFarmRef: confirmedFarm, slotRef, dayTally, noteFirstDaysActionRef: noteFirstDaysAction, daySummaryOpenRef: daySummaryOpen, setDaySummary, lastHarvestsRef: lastHarvests, unitsRef, setCelebrate, setPickedCutter, setRayLine, landedFishRef: landedFish, beginHuntRef: beginHunt, settleHuntRef: settleHunt, setGiftDialogue, actionsSentRef: actionsSent, unansweredRef: unanswered, batchWindowsRef: batchWindows, flushSowRef, transitionInProgressRef: transitionInProgress, hasStarted, setPendingIntents });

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

  const newToFarm = useRef(false);
  useEffect(() => {
    newToFarm.current = firstDays.state !== null && !firstDays.state.hidden && !firstDays.state.done.includes("pick");
  }, [firstDays.state]);
  const onWorldBedTap = useCallback(
    (at: TapPoint) => {
      if (!canSleepAt(gameHourNow()) && !(newToFarm.current && earlyNight(gameHourNow(), unitsRef.current))) {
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
      dayEnding.current = growDayNow();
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
          dayTally().add({ ready: (confirmedFarm.current.units ?? []).filter((unit) => unit.state === "ready").length });
          daySummaryOpen.current = true;
          setDaySummary(dayTally().get());
          morningSound(sprinklers.length > 0);
        }
      } finally {
        sleepingFrom.current = null;
        if (!daySummaryOpen.current) dayEnding.current = null;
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
  }, [act, syncClock, refresh, drainFarm, dayTally, growDayNow, sprinklers.length]);

  const onEat = useCallback((item: FoodItem) => {
    eatSound(item);
    return act({ action: "eat", item });
  }, [act]);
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
      if (!line) continue;
      const label = STACKACRES_CATALOGUE[crop].label;
      const note = crop === STARTER_SEED_CROP ? `${label} (Ray gave you the first seeds)` : label;
      groups.set(line, [...(groups.get(line) ?? []), note]);
    }
    return {
      openSeeds: active.filter((crop) => isSeedUnlocked(crop, builtKinds)),
      lockedSeedGroups: [...groups].map(([line, labels]) => ({ line, labels: labels.join(", ") })),
    };
  }, [builtKinds]);
  const millMachine = processing.machines.find((machine) => machine.kind === "mill") ?? null;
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
  const [building, setBuilding] = useState<string | null>(null);
  const [loungeOpen, setLoungeOpen] = useState(false);
  const arriveInLounge = useRef(urlAsks("lounge"));
  const [loungeCompact, setLoungeCompact] = useState(false);
  const [onHomesteadMap, setOnHomesteadMap] = useState(true);
  const [atHome, setAtHome] = useState(false);
  const settleIn = useCallback((name: string) => {
    setTalkingCoop(false);
    setOnHomesteadMap(name === "The Homestead");
    if (name !== "The Homestead") setBelt((held) => (isHomesteadTool(held) ? "hand" : held));
    setOnEmpireMap(name === "The Far Field");
    setAtHome(name === "Your House");
    setHuntGuide(false);
    setOnGroceryMap(name === "The Market");
    const kitchen = name === "The Restaurant" || name === "The Bakery";
    setOnRestaurantMap(kitchen);
    setEnteringKitchen(false);
    setVenue(name === "The Bakery" ? "bakery" : "restaurant");
    setBuilding(OUTDOOR_PLACES.has(name) ? null : name);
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
  /** With a fence in hand, the squares beside a coop where it would count. */
  const coopFenceGuide = useMemo(() => {
    if (pinned !== "fence" || !onHomesteadMap) return null;
    const blocked = new Set([...takenGround("homestead", buildingGround), ...built, ...offLimitsGround("homestead", ownedAcres)]);
    const squares = coopFenceSquares(empire.buildings, fences, blocked);
    return squares.length > 0 ? squares.map(({ tx, ty }) => mapToSoilTile(tx, ty)) : null;
  }, [pinned, onHomesteadMap, buildingGround, built, ownedAcres, empire.buildings, fences]);
  const build = useEmpireBuild({
    active: onEmpireMap || onHomesteadMap,
    area: onEmpireMap ? "empire" : "homestead",
    empire,
    inventory: processing.inventory,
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
      debris: cropFieldObstacleKeys(buildingGround.cleared),
    }),
    [soilTiles, fences, liveUnits, guardDogs, built, buildingGround.cleared],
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
  const groceryTakings = grocery?.owned ? Math.floor(grocery.till.takings) : 0;
  const groceryScene = useMemo<GroceryScene | null>(
    () => (groceryLayout && groceryStaff ? { layout: groceryLayout, staff: groceryStaff, takings: groceryTakings } : null),
    [groceryLayout, groceryStaff, groceryTakings],
  );
  const onJobBoardTap = useCallback(() => setDesk({ tab: "hiring", focus: null }), []);
  const onStoreDeskTap = useCallback((tab: "till" | "stock") => setDesk({ tab, focus: null }), []);
  const selectedKitchen = venue === "bakery" ? bakeryView : restaurantView;
  // Both rooms have a public floor before the first conversation creates a saved view.
  const [publicBakery] = useState(() => ({ ...newRestaurant("visitor", nowMs, "bakery"), version: 0 }));
  const [publicRestaurant] = useState(() => ({ ...newRestaurant("visitor", nowMs), version: 0 }));
  const kitchenRoom = selectedKitchen?.state ?? (venue === "bakery" ? publicBakery : publicRestaurant);
  useEffect(() => {
    if (!enteringKitchen) return;
    const timer = window.setTimeout(() => {
      world.current?.enterKitchen(kitchenRoom);
    }, 0);
    const failed = window.setTimeout(() => setEnteringKitchen(false), 15_000);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(failed);
    };
  }, [enteringKitchen, kitchenRoom]);

  const flour = useMemo(
    () => flourChoices(processing.inventory, processing.contract, processing.machines, bakeryView),
    [processing, bakeryView],
  );
  const restaurant = useRestaurant({
    flour,
    view: selectedKitchen,
    businesses: { restaurant: restaurantView, bakery: bakeryView, grocery, lounge },
    venue,
    here: onRestaurantMap,
    gold: profile?.goldBalance ?? 0,
    unlimitedGold: profile?.unlimitedGold ?? false,
    inventory: processing.inventory,
    act,
    farmNow,
    farmerTile,
  });

  const houseArrange = useHouseArrange({ active: atHome, covered: showHouse, saved: house, act, farmerTile });

  const arranging = houseArrange.buildMode || build.buildMode || arrange.buildMode || restaurant.buildMode || herdPlace.buildMode || greenhousePlace.buildMode;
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
    houseArrange.cancel();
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
  }, []);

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
        world.current?.floatAt(at, "Hungry, and you have no feed. The General Store sells it.", "deny");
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

  const [pathKind, setPathKind] = useState<PathKind>("cobble");
  const pickBeltTool = useCallback((next: BeltTool) => {
    toolSound();
    setError(null);
    setSeedWheelOpen(false);
    setBagOpen(false);
    setKitOpen(false);
    setArmedLift(null);
    setHoeLifting(false);
    setAutomatic(false);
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
      if (next !== pinned || automatic) pickBeltTool(next);
      else if (next === "hoe") return toggleHoeLift();
      else if (next === "path") {
        const tile = nextPathKind(pathKind);
        setPathKind(tile);
        setLastCollect({ text: PATH_KIND_DEFS[tile].label, nonce: Date.now() });
        return;
      }
      if (openWheel) setSeedWheelOpen(true);
      else setLastCollect({ text: BELT_TOOL_DEFS[next].label, nonce: Date.now() });
    },
    [nearWater, pinned, automatic, seed, pathKind, pickBeltTool, toggleHoeLift],
  );

  const onToolStep = useCallback(
    (way: -1 | 1) => {
      // The everyday four, and by the water the rod and the net, which the number keys reach there too.
      const round: readonly BeltTool[] = nearWater ? [...QUICK_TOOLS, ...WATER_TOOLS] : QUICK_TOOLS;
      const held = round.indexOf(pinned);
      // From a tool that is not on the round, either bumper comes back to the hand.
      const next = round[held < 0 ? 0 : (held + way + round.length) % round.length]!;
      pickBeltTool(next);
      // An empty pouch asks which seed, as its number key does.
      if (next === "seeds" && !seed) setSeedWheelOpen(true);
      else setLastCollect({ text: BELT_TOOL_DEFS[next].label, nonce: Date.now() });
    },
    [pinned, nearWater, seed, pickBeltTool],
  );

  const pickCutter = useCallback((next: StackAcresCutter) => {
    toolSound();
    setPickedCutter(next);
  }, [setPickedCutter]);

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

  const onWorldSeedSellerTap = useCallback(() => {
    panelSound();
    setShowSeedSeller(true);
  }, []);

  const { learn } = firstDays;
  const onWorldTownBuyerTap = useCallback((buyer: TownBuyerId) => {
    panelSound();
    if (buyer === "sale-barn") learn("barn");
    setTownBuyer(buyer);
  }, [learn]);

  const onWorldMarketOwnerTap = useCallback(() => {
    panelSound();
    setOwnerOpen(true);
  }, []);

  const stories = useMemo(
    () => Object.fromEntries(Object.keys(STORY_CHAPTERS).map((npc) => [npc, chaptersSettled(friendship[npc as NpcId])])) as Partial<Record<NpcId, number>>,
    [friendship],
  );
  const farmHeardOf = useMemo(
    () => farmKnown({ stock: units.map((unit) => unit.stock), herd: herdBook, fishLog, skills, cat: ownsCat, dogs: guardDogs.length }),
    [units, herdBook, fishLog, skills, ownsCat, guardDogs.length],
  );
  const rayRetired = rayHen === "given";
  const peopleRows = useMemo(() => peoplePage(friendship, rayRetired), [friendship, rayRetired]);
  const readNeighbours = useCallback(() => {
    const save = currentSave();
    return neighboursPage(save ? readTalkRecord(save) : {}, gameDayNow());
  }, [currentSave, gameDayNow]);
  const lead = useMemo(() => rayLead(firstDays.state, {
    day: clockDay, people: peopleRows, record: talkRecord, caughtFish: farmHeardOf.fishKinds > 0,
    bakedBread: made.has("bread"), contract: processing.contract,
  }), [firstDays.state, clockDay, peopleRows, talkRecord, farmHeardOf.fishKinds, made, processing.contract]);
  const { rememberNews } = firstDays;
  const readLead = useCallback(() => {
    if (lead) rememberNews(lead.id, clockDay);
  }, [lead, clockDay, rememberNews]);
  const friendCount = useMemo(() => FRIENDSHIP_NPCS.filter((npc) => friendship[npc].points >= FRIEND_FROM).length, [friendship]);
  const friendsInTown = useMemo(() => VISITORS.filter((npc) => friendship[npc].points >= FRIEND_FROM), [friendship]);
  const visitorToday = useCallback((day: number) => visitorOn(day, friendsInTown), [friendsInTown]);
  const storyChapters = useCallback((npc: string) => (isNpcId(npc) ? (stories[npc] ?? 0) : 0), [stories]);
  const onStoryHeard = useCallback(
    (npc: NpcId, chapter: number) => {
      ask({ action: "hear-story", npc, chapter });
    },
    [ask],
  );

  const talkSituation = useCallback(
    (npc: string): TalkSituation => {
      const known = isNpcId(npc) ? npc : null;
      const view = known ? friendship[known] : null;
      const wanted = known ? (Object.keys(processing.inventory) as MachineItemId[]).filter((item) => isGiftableItem(item) && (processing.inventory[item] ?? 0) > 0).length : 0;
      return {
        rainy,
        rayRetired,
        revival,
        repaired,
        landlord: isCityHome(npc) && cityHomes.includes(npc),
        homes: cityHomes.length,
        farm: farmHeardOf,
        sold: lastSold,
        friends: friendCount,
        fitness: levelForXp(skills.fitness),
        community,
        holding: processing.inventory,
        owns: { market: grocery?.owned ?? false, restaurant: restaurantView?.owned ?? false, bakery: bakeryView?.owned ?? false },
        points: view?.points ?? 0,
        giftedToday: view?.giftedToday ?? false,
        wanted,
        loved: view?.lovedGift ?? null,
        firstGift: view?.firstGift ?? null,
        chapter: known && view ? chapterReady(known, view, pendingByPrefix(`hear-story:${known}`)) : null,
        stories,
      };
    },
    [friendship, friendCount, farmHeardOf, lastSold, stories, pendingByPrefix, processing.inventory, rainy, rayRetired, revival, repaired, cityHomes, community, skills.fitness, grocery?.owned, restaurantView?.owned, bakeryView?.owned],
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
  const giving = useCallback(() => giftDialogue !== null, [giftDialogue]);
  const onWorldTownChoices = useCallback((open: TownTalkChoices | null) => setTownChoices(open), []);
  const onWorldGiftTo = useCallback((npc: NpcId, line = pleasedToSee(npc, Math.random())) => {
    // The map hands over a name it has only cast to a friend's. Someone with no gift lines would crash the page.
    if (!isNpcId(npc)) return;
    setTownChoices(null);
    // The gift card carries on the conversation, so their other card goes: one person never talks from two cards.
    setTownTalk((prev) => prev.filter((talk) => talk.name !== npc));
    setGiftDialogue({ npc, phase: "greeting", line });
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
      const talk = townChoices?.name === name ? [...townChoices.choices] : [];
      if (name === "ray" && lead && firstDays.state?.rayNews?.day !== clockDay && talk.length) {
        talk.unshift({ label: `What about ${lead.name}?`, pick: () => {
          close();
          readLead();
          setRayLine({ text: lead.line, mood: "happy", nonce: Date.now() });
        } });
      }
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
  }, [rayLine, townTalk, townChoices, onWorldGiftTo, onWorldSeedSellerTap, lead, firstDays.state?.rayNews?.day, clockDay, readLead]);

  const loadsBus = supplyBus !== null;
  const onWorldSupplyBusTap = useCallback((area: "homestead" | "city", at: TapPoint) => {
    if (!loadsBus) {
      world.current?.floatAt(at, "Only the Market's owner loads this truck", "deny");
      return;
    }
    panelSound();
    setBusOpen(area);
  }, [loadsBus]);

  const onWorldSignpostTap = useCallback((counter = false) => {
    setPostOffice(counter);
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
  const outside = (onHomesteadMap || onEmpireMap) && hasSquareAhead;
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
      scoopSound();
      world.current?.floatAt(at, `+${canCapacity - water} water`, "gain");
      ask({ action: "draw-water" });
    },
    [ask, water, canCapacity],
  );
  const { onWorldFishHooked, onWorldCastOut } = useFishingCatch({ tapAnchorRef: tapAnchor, fishLog, worldRef: world, setFighting, skills, updateBook, energy, mountedRef: mounted, rainy, landedFishRef: landedFish, act, setFishingRun, fishingRun, setCatchCard, anglerSaveRef: anglerSave, baitOnHookRef: baitOnHook, farmFetch, refresh });

  const onWorldGreenhouseTap = useCallback(() => {
    panelSound();
    setShowGreenhouse(true);
  }, []);

  const closeGreenhouse = useCallback(() => {
    panelSound();
    setShowGreenhouse(false);
  }, []);

  const onSowGreenhouse = useCallback(
    (stock: StackAcresStock, beds: number) => {
      sowSound();
      ask({ action: "stock", stock, inGreenhouse: true, ...(beds > 1 ? { beds } : {}) });
    },
    [ask],
  );

  const onCollectGreenhouse = useCallback(
    (unitIds: string[]) => {
      const unit = unitsRef.current.find((candidate) => candidate.id === unitIds[0]);
      if (unit) collectSound(unit.stock);
      const every = unitIds.length > 1 ? actionForUnits("collect", unitIds) : null;
      if (every) ask(every);
      else tapBatched("collect", unitIds[0]);
    },
    [ask, tapBatched],
  );

  const onWaterGreenhouse = useCallback(
    (unitIds: string[]) => {
      pourSound();
      const every = unitIds.length > 1 ? actionForUnits("water", unitIds) : null;
      if (every) ask(every);
      else tapBatched("water", unitIds[0]);
    },
    [ask, tapBatched],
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
      const answer = await workshopAct({ action: "process", recipe, ...(batches > 1 && { batches }) });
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
    async (buyer: TownBuyerId, item: MachineItemId, quantity: number) => {
      sellSound();
      const result = await workshopAct({ action: "sell", buyer, item, quantity });
      // Only a sale that went through is anything for the town to talk about.
      if (result.ok) setLastSold({ item, day: gameDayNow() });
      return result;
    },
    [workshopAct, gameDayNow],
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
  const desktopField = desktop && hasSquareAhead && (onHomesteadMap || onEmpireMap);
  const manual = desktopField && !automatic;
  const { onUseCharge, smart, belt, workPreview, placement, onUseSquare, live } = useFieldWork({ act, pendingSoilPlacementsRef: pendingSoilPlacements, ask, flushSowRef, soilMapForTiles, armedLift, fencedSquares, sprinklerAt, pathAt, pathKind, built, greenhouse, landObstacles, ownedAcres, water, feed, processing, gold, nowMs, seed, seedStock, sprinklerKind, hoeLifts, barnToday, squareAhead, liveUnits, guardDogs, pinned, manual, nearWater, equipment, worldRef: world, setArmedLift, tapAnchorRef: tapAnchor, acreDeed, tapBatched, inFlightRef: inFlight, triggerCascade, lastHarvestsRef: lastHarvests, setError, feedPen, onTendAnimal, onSowTile });

  const districtUnits = useMemo(
    () => liveUnits.filter((unit) => stockZone(unit.stock) === place),
    [liveUnits, place],
  );

  useStackAcresMusic({ step, clockHour, growDay, sky: todaySky, building });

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
        text: status === "full" ? `The town truck left full: +${paid.toLocaleString()} Gold.` : `The town truck left short: +${paid.toLocaleString()} Gold. The Market looks bare until the next one. Sales don't change.`,
        nonce: Date.now(),
      });
    }
    busWasUnsettled.current = supplyBus.unsettled;
  }, [supplyBus]);
  useEffect(() => {
    if (!hasStarted || offline || sleepingFrom.current !== null) return;
    if (weatherDay.current !== null && weatherDay.current !== growDay) void refresh();
  }, [growDay, hasStarted, offline, refresh]);
  /** Looked at once, as the farm opens: what the Feed Silo owes from the time away. Not for hunger that comes on
   *  during the visit, or it would get to every hen before a bonus crop could. */
  const siloLooked = useRef(false);
  const [siloLine, setSiloLine] = useState<string | null>(null);
  useEffect(() => {
    if (siloLooked.current || !hasStarted || offline || liveUnits.length === 0) return;
    siloLooked.current = true;
    if (!processing.machines.some((machine) => machine.kind === "feed_silo")) return;
    if (!liveUnits.some((unit) => unit.state === "hungry" && !isOptimisticUnitId(unit.id))) return;
    void act({ action: "run-silo" }).then((result) => {
      if (result.ok) {
        if (result.siloLine) setSiloLine(result.siloLine);
        return;
      }
      // Looked at again later, not on the next clock tick: the units change every second.
      window.setTimeout(() => {
        siloLooked.current = false;
      }, SILO_RETRY_MS);
    });
  }, [processing.machines, liveUnits, hasStarted, offline, act]);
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
  const workshops = empire.buildings.filter(building => building.kind === "woodshed");
  const workshop = workshops.some(isPlaced) ? "placed" : workshops.length ? "stored" : "unbuilt";
  const unfenced = useMemo(
    () => liveUnits.filter((unit) => atRisk(unit, fencedSquares, liveUnits, guardDogs)).length,
    [liveUnits, fencedSquares, guardDogs],
  );
  const coop = useMemo(() => {
    const coops = empire.buildings.filter((building) => building.kind === "coop");
    return { state: coops.some(isPlaced) ? "placed" as const : coops.length ? "stored" as const : "unbuilt" as const, missing: henHomeMissing(empire.buildings, fences) };
  }, [empire.buildings, fences]);
  const journalInput = useMemo<JournalInput>(
    () => ({
      gold,
      feed,
      coop,
      inventory: processing.inventory,
      workshop,
      built: builtKinds,
      made,
      units: liveUnits,
      contract: processing.contract,
      farmBoard,
      progress: shopProgress,
      machines: withMachineClock(processing.machines, new Date(nowMs)),
      woodNodes,
      stoneNodes,
      forageNodes,
      seedStock,
      water,
      nowMs,
      acrePrice: acres.price,
      newFarm: newFarmVisit,
      marketProgress,
      firstDays: firstDays.state ? { state: firstDays.state, hour: clockHour } : undefined,
      skills,
      bus: supplyBus ? { view: supplyBus, phase: busPhaseAt(clockDay, clockHour), hour: clockHour } : null,
      market: grocery ? { owned: grocery.owned, loanOwed: grocery.loanOwed, day: clockDay, hour: clockHour } : undefined,
      community,
      revival,
      herdNews: herdNews(herdBook, liveUnits, growDay, barnToday),
      beds: soilTiles.length,
      unfenced,
    }),
    [
      gold,
      community,
      revival,
      processing.inventory,
      processing.contract,
      processing.machines,
      workshop, coop, feed, builtKinds, made,
      liveUnits,
      herdBook,
      growDay,
      barnToday,
      soilTiles.length,
      unfenced,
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
      marketProgress,
      grocery,
      clockDay,
      clockHour,
      newFarmVisit,
      firstDays.state,
    ],
  );

  const journal = useMemo(() => journalView(journalInput), [journalInput]);
  const loafNext = journal.chapters[0]?.current ? journal.milestoneStep : null;
  const loafAt = journal.milestoneAt;
  const loafMaking = processing.machines.some((machine) => machine.status !== "idle" && (machine.recipeId === "flour" || machine.recipeId === "bread"));
  // The first chapter's goal is at no building only while its kitchen is up and the wheat is still in the ground.
  const loafGrowing = journal.chapters[0]?.goal?.at === null;
  const kitchen = useMemo(() => journal.chapters.flatMap((chapter) => chapter.steps).filter((step) => !step.built && step.place === "House"), [journal.chapters]);
  const stewAhead = journal.chapters[1]?.current ?? false;
  const canFish = energyAt(energy, new Date(nowMs)) >= 3 * FISHING_CAST_ENERGY;
  const bareBeds = Math.max(0, soilTiles.length - liveUnits.filter((unit) => unit.soilSlot !== null).length);
  const goal = useMemo(
    () => farmGoal({ gold, marketProgress, state: firstDays.state, units: liveUnits, inventory: processing.inventory, seedStock, hour: clockHour, loafStep: loafNext, loafAt, loafMaking, loafGrowing, loafBusy: journal.milestoneBusy, jobs: farmBoard?.lines, kitchen, stewAhead, openSeeds, bareBeds, canFish, day: growDay }),
    [gold, marketProgress, firstDays.state, liveUnits, processing.inventory, seedStock, clockHour, loafNext, loafAt, loafMaking, loafGrowing, journal.milestoneBusy, farmBoard, kitchen, stewAhead, openSeeds, bareBeds, canFish, growDay],
  );
  const checklist = firstDays.state && firstDaysChecklist(firstDays.state, liveUnits);
  const controls = !desktop ? "touch" : automatic ? "smart" : "manual";
  const storyFarm = {
    stage: rayHen, coop, inventory: processing.inventory, gold, wheatSeed: seedStock.wheat ?? 0,
    growing: liveUnits.filter(unit => unit.stock === "wheat").length, fish: farmHeardOf.fishKinds > 0,
    hunted: skills.hunting > 0, baked: made.has("bread"), hens: liveUnits.filter(unit => unit.stock === "hen").length,
    extra: capacity.hen ?? 0, hasBarn,
  };
  const story = rayStory(checklist, storyFarm);
  // A player can turn off the walkthrough and still speak to Ray about a finished coop.
  const conversation = story ?? (coop.state === "placed" && !coop.missing
    ? rayStory({ done: [], hidden: false }, storyFarm) : null);
  const teaching = checklist && !checklist.hidden && !checklist.rayRest && !rayRetired;
  const guiding = teaching && (!checklist.done.includes("water") || story?.lesson || (coop.state === "placed" && !coop.missing));
  const news = teaching ? null : lead;
  const current = story ? { ...story, automatic: true } : rayNote(checklist, rayRetired ? null : goal, news, clockDay, controls);
  const note = current && { ...current, automatic: current.automatic && !checklist?.raySeen?.includes(current.id) };
  const destination = story?.place ?? goal?.place;
  const livestockBuyOptions: BuyOption[] = useMemo(
    () =>
      Array.from(new Set(STACKACRES_LIVESTOCK.map(stockZone)))
        .filter((zone) => isSectorUnlocked(zone, sectors) || stocksInZone(zone).some(isHerdStock))
        .flatMap((zone) =>
          buyOptionsForZone(zone, { units: liveUnits, gold, capacity, inventory: processing.inventory, henHome: henHomeMissing(empire.buildings, fences), hasBarn }),
        ),
    [sectors, liveUnits, gold, capacity, hasBarn, processing.inventory, empire.buildings, fences],
  );

  const seedWheelItems = useMemo<SeedWheelItem[]>(() => {
    const crops = STACKACRES_CROPS.filter((crop) => (seedStock[crop] ?? 0) > 0 || crop === seed);
    return crops.map((crop) => ({
      stock: crop,
      label: STACKACRES_CATALOGUE[crop].label,
      icon: STOCK_ICON[crop],
      qty: seedStock[crop] ?? 0,
      outlook: plantingOutlook(profile?.id ?? "", crop, growDay),
    }));
  }, [seed, seedStock, profile?.id, growDay]);

  const onWorldMaySwing = useCallback(
    (at: TapPoint) => {
      if (hasEnergyFor(energy, AXE_SWING_ENERGY, skills.fitness, serverNow())) return true;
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
      world.current?.farmerAction("harvest");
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

  const orderFor = (item: MachineItemId) => orderProgress(processing.contract, item, processing.inventory);
  const huntGame = useHuntGame({
    world, act, save: anglerSave, assist: huntAssist, weapon, level: levelForXp(skills.hunting),
    toast: (text) => setLastCollect({ text, nonce: Date.now() }),
    orderFor,
  });
  useEffect(() => {
    beginHunt.current = huntGame.begin;
    settleHunt.current = huntGame.settle;
  });

  const { takeRayHint } = firstDays;
  const rayJob = farmBoard?.lines.some((line) => line.code === "easy_visit_ray" && !line.complete) ?? false;
  const onWorldRayTap = () => {
    if (rayJob && !inFlight.current.has("reach-quest-place")) void act({ action: "reach-quest-place", placeId: "ray_porch" });
    if (conversation) {
      setRayLine(null);
      setTalkingCoop(true);
      return;
    }
    const hint = rayRetired ? null : takeRayHint();
    if (hint) {
      const text = hint.id === "letter"
        ? "I left you a letter on the front step. You can find my guide in the Farm menu."
        : `${hint.label}. ${hint.hint}`;
      setRayLine({ text, mood: "happy", nonce: Date.now() });
      return;
    }
    setRayLine(null);
    if (world.current?.startTalk("ray")) return;
    setRayLine({ ...rayGreeting(gameHourNow()), nonce: Date.now() });
  };

  const nextLesson = story?.lesson;
  const advanceLesson = nextLesson ? () => {
    setTalkingCoop(false);
    firstDays.learn(nextLesson);
  } : undefined;
  const practice = nextLesson === "hunt" && !savingFarm && !huntGame.settling && !pendingByPrefix("start-hunt") ? () => {
    advanceLesson?.();
    huntGame.practice();
  } : undefined;

  const visitRay = async (action: "ray-supper" | "welcome-ray-hen") => {
    setTalkingCoop(false);
    const result = await act({ action });
    if (!result.ok) return;
    const text = action === "ray-supper"
      ? "Bring me one Wheat, whole. Remember that hen at my kitchen step? I want to see if she’ll eat from your hand."
      : "She ate right out of your hand. She’s yours, bud. Reckon I can retire now. Come sit with me on the bench in Town Square.";
    setRayLine({ text, mood: "happy", nonce: Date.now() });
  };
  const coopCards: DockCard[] = [];
  if (talkingCoop && conversation) {
    const favour = conversation.id === "ray-favour";
    const offer = conversation.id === "ray-offer";
    coopCards.push({
      key: conversation.id, who: "ray", name: "Ray",
      line: favour ? "I laid brick for years, bud. I still sight down every wall I pass. Yours is straight. Mind doing me one last favour?" :
        offer ? "Here’s the little hen from my kitchen step. See how she’s watching your hand? If you’ll give her that Wheat, I’d like you to keep her. No charge." :
        conversation.text,
      choices: [
        ...(favour ? [{ label: "What do you need?", pick: () => void visitRay("ray-supper") }] : []),
        ...(offer ? [{ label: "Feed her 1 Wheat and keep her", pick: () => void visitRay("welcome-ray-hen") }] : []),
        ...(practice ? [{ label: "Practice free", pick: practice }] : []),
        ...(advanceLesson && conversation.reply ? [{ label: conversation.reply, pick: advanceLesson }] : []),
        { label: "Just chat", pick: () => { setTalkingCoop(false); world.current?.startTalk("ray"); } },
      ],
      onClose: () => setTalkingCoop(false),
    });
  }

  // Between resends nothing is on its way, but the shot is still owed an answer.
  const savingShot = pendingByPrefix("take-shot") || huntGame.settling;
  const onWorldThicketTap = useCallback(
    (at: TapPoint) => {
      tapAnchor.current = at;
      // Starting another trail replaces the attempt the server needs to settle this shot.
      if (savingShot) {
        world.current?.floatAt(at, "Still saving the last shot.", "deny");
        return;
      }
      if (!hasEnergyFor(energy, HUNTING_STALK_ENERGY, skills.fitness, serverNow())) {
        refusedSound();
        world.current?.floatAt(at, TOO_TIRED_TO_HUNT, "deny");
        return;
      }
      ask({ action: "start-hunt", assist: huntAssistRef.current, weapon: weaponRef.current });
    },
    [ask, energy, savingShot, skills.fitness],
  );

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
  useEffect(() => {
    if (!handWorking) return;
    const ask = () => {
      if (document.visibilityState === "visible") void actRef.current?.({ action: "hand-chores" });
    };
    ask();
    const timer = window.setInterval(ask, HIRED_HAND_CHORES_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [handWorking]);

  // The answer often lands behind the loading screen, so it waits to be seen, and for Earl's payday to be read first.
  useEffect(() => {
    if (!siloLine || bootPhase !== "hidden") return;
    const timer = window.setTimeout(() => {
      setLastCollect({ text: siloLine, hint: true, nonce: Date.now() });
      setSiloLine(null);
    }, SILO_SAYS_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [siloLine, bootPhase]);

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
        musicEnabled={!farmSound.muted}
        toggleMenuMusic={farmSound.toggle}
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
  const lunch = {
    meals: equipment.includes("lunch_bag") ? meals : null,
    busy: isPending("lunch"),
    inventory: processing.inventory,
    energy: energyAt(energy, new Date(nowMs)),
    ask,
  };
  const showFeedPill = feed > 0 || hasAnimals;
  const desktopRow = desktopField && !arranging && !huntGame.active && !fighting;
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
    <main className={clsx("duel-shell ante-shell sa-shell", step === "movie" && worldReady && "is-homecoming", fighting && "is-fishing", huntGame.active && "is-hunting")}>
      {placeTag && (
        <div key={placeTag.n} className="sa-place-tag" role="status">
          {placeTag.name}
        </div>
      )}
      {catchCard && (
        <StackAcresCatchCard
          fish={catchCard.fish}
          tip={catchCard.tip}
          order={orderFor(catchCard.fish.species)}
          run={fishingRun}
          derby={book.derby}
          dailyResult={book.daily?.day === catchCard.settlementDay && <DailyFishingResult book={book} fish={catchCard.fish} />}
          onDone={() => world.current?.dismissCatch()}
          onRecast={() => world.current?.castAgain()}
        />
      )}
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
              <div className="sa-hunt-guide-title">
                <strong>On the trail</strong>
                <button className="sa-field-hunt" type="button" onClick={() => { setHuntGuide(false); huntGame.openJournal(); }}>Field journal</button>
              </div>
              <span>Follow the tracks against the wind. Freeze when a head comes up. Aim first, then tap Call<span className="sa-key-hint"> or press C</span><span className="sa-pad-hint" data-pad-button="map" /> to whistle once. It stops for a moment, then bolts. In practice, the gold ring shows where your shot will land.</span>
              <span>Big game needs a tag{(processing.inventory.hunting_tag ?? 0) === 0 ? " from the General Store" : ""}. You have {processing.inventory.hunting_tag ?? 0}, so {(processing.inventory.hunting_tag ?? 0) === 0 ? "you'll be after small game" : weapon === "rifle" ? "you could find anything" : "you could find deer"}.</span>
              {!ownedWeapons.bow && !ownedWeapons.rifle ? (
                <span>You need a bow or a rifle. The General Store sells both, under Hunting.</span>
              ) : weapon === "bow" ? (
                <span>Bow: hold to draw, drag to aim, let go to loose. It needs you much closer than a rifle does.</span>
              ) : (
                <span>Rifle: tap to raise the scope and drag to aim. Hold your breath to steady it, then fire. Far shots drop, so use the lower marks.</span>
              )}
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
      {houseArrange.controls}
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
          saveRef={anglerSave}
          orderFor={orderFor}
        />
      )}
      <header className="floor-bar">
        <div className="floor-bar-left">
          <button type="button" className="htp-trigger" title={withKey("Map", mapKey)} onClick={openMap}>
            <StackAcresPixelIcon name="map" /> Map
          </button>
          {note && farmFree && !arranging && !huntGame.active && !fighting && (
            <StackAcresGoalTag
              key={note.id}
              note={note}
              onRead={news && !story ? readLead : undefined}
              onSeen={firstDays.sawNote}
              onNext={advanceLesson}
              reply={story?.reply}
              onPractice={practice}
              onGuide={() => { journalSound(); setShowFarmMenu(news && !story ? "people" : "today"); }}
            />
          )}
        </div>
        <div className="sa-hud">
          <button
            type="button"
            className="sa-clock"
            popoverTarget="sa-forecast"
            aria-label={`${clockLabel(clockHour)}, ${SKY_WORDS[todaySky]}. Open forecast`}
            title={`${SKY_WORDS[todaySky]} today. Farm time and regional forecast`}
          >
            <SkyIcon size={18} sky={todaySky} night={isNightHour(sunHour(clockHour, calendar(growDay).season))} />
            <strong>{clockLabel(clockHour)}</strong>
          </button>
          <section popover="auto" id="sa-forecast" className="sa-forecast" aria-label="Regional forecast">
            <button type="button" className="sa-store-close" aria-label="Close forecast" popoverTarget="sa-forecast" popoverTargetAction="hide">
              <X size={16} aria-hidden="true" />
            </button>
            <h2>{calendar(growDay).name} · Day {calendar(growDay).date} of 14</h2>
            <p className="sa-forecast-gathering">{gatheringNotice(clockDay, clockHour, { today: rainyDays.includes(clockDay), tomorrow: rainyDays.includes(clockDay + 1) }, clockLabel)}</p>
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
          <FarmHudResources
            energy={lunch.energy}
            profile={profile}
            onOpenLunch={lunch.meals?.length && farmFree && !bagOpen && !arranging && !fighting && !huntGame.active
              ? () => {
                  panelSound();
                  setSeedWheelOpen(false);
                  setKitOpen(true);
                  setBagOpen(true);
                }
              : undefined}
          />
          <StackAcresFullscreenKey />
          <button type="button" className="sa-music-toggle" aria-label="More" title={withKey("Farm menu", menuKey)}
            aria-haspopup="dialog" aria-expanded={showFarmMenu !== false} onClick={() => { journalSound(); setShowFarmMenu("today"); }}>
            <StackAcresPixelIcon name="more" />
          </button>
        </div>
      </header>

      {offline && (
        <div key={offlineNudge} className={clsx("sa-offline-banner", offlineNudge > 0 && "is-nudged")} role="status">
          You&apos;re offline. You can look around, but farm work and purchases wait until you reconnect.
        </div>
      )}

      {rainy && <RainNotice inside={building !== null} />}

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
              workPreview={coopFenceGuide ?? workPreview}
              sprinklerPreview={belt === "sprinkler" ? sprinklerKind : null}
              placement={placement}
              guardDogs={guardDogs}
              ownsCat={ownsCat}
              empireBuildings={build.shown}
              buildMode={arranging}
              buildGhost={build.ghost}
              onBuildTap={
                atHome
                  ? houseArrange.onBuildTap
                  : onGroceryMap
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
              restaurant={restaurant.scene ?? kitchenRoom}
              restaurantGhost={restaurant.ghost}
              house={houseArrange.layout}
              houseGhost={houseArrange.ghost}
              onRestaurantTap={(what) => {
                if (what === "bakery") {
                  setVenue("bakery");
                  setEnteringKitchen(true);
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
              onToolStep={onToolStep}
              onCancel={onCancelControls}
              useKeyLabel={smart.word || "Use"}
              useKeyWord={smart.word}
              useKeyIcon={smart.kind === "none" ? null : smart.icon}
              useKeyIdle={smart.kind === "none"}
              onFront={squareAhead.set}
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
              onBarnTap={() => { panelSound(); setShowBarn(true); }}
              onSeedSellerTap={onWorldSeedSellerTap}
              onTownBuyerTap={onWorldTownBuyerTap}
              onMarketOwnerTap={onWorldMarketOwnerTap}
              onTownTalk={onWorldTownTalk}
              onTalkRemembered={onTalkRemembered}
              giving={giving}
              onTownChoices={onWorldTownChoices}
              onGiftTo={onWorldGiftTo}
              talkSituation={talkSituation}
              storyChapters={storyChapters}
              visitorOn={visitorToday}
              onStoryHeard={onStoryHeard}
              onHomeTap={setHomeOpen}
              cityHomes={cityHomes}
              onRevivalTap={onWorldRevivalTap}
              onGymTap={onWorldGymTap}
              onSupplyBusTap={onWorldSupplyBusTap}
              marketForSale={grocery !== null && !grocery.owned}
              boothBuilt={marketProgress === "built"}
              shelvesBare={supplyBus?.bareShelves ?? false}
              millRunning={millMachine?.status === "working" && millMachine.readyAt !== null}
              rainy={rainy}
              rainyDays={rainyDays}
              sky={skyKey(todaySky, calendar(growDay).season, skyOf(rainyDays.includes(growDay - 1), forecast(profile?.id ?? "", growDay - 1)))}
              revival={revival}
              onSignpostTap={onWorldSignpostTap}
              rayLetter={firstDays.letterOnStep}
              rayRole={rayRetired ? "retired" : guiding ? "guide" : "farmer"}
              townGoal={destination?.tag ?? null}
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
              onFireTap={id => { panelSound(); setFireId(id); }}
              onHouseTap={onWorldHouseTap}
              onBedTap={onWorldBedTap}
              clockHour={gameHourNow}
              clockDay={gameDayNow}
              onMirrorTap={onWorldMirrorTap}
              onViewMoved={onViewMoved}
              onPlaceEntered={onPlaceEntered}
              soilTiles={soilTiles}
              api={world}
            />
          )}
          {loungeOpen && (
            <CityLounge
              saveRef={anglerSave}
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

          {!desktopRow && <StackAcresKitButton
            seedLabel={seed ? STACKACRES_CATALOGUE[seed].label : null}
            seedsHeld={!hasSquareAhead ? null : seed ? seedStock[seed] ?? 0 : starterClaimed ? 0 : null}
            seedIcon={seed ? STOCK_ICON[seed] : null}
            canCycle={hasSquareAhead && nextSeed(STACKACRES_CROPS, seedStock, seed) !== null}
            open={kitOpen && (hasSquareAhead || bagOpen) && !arranging}
            away={(!hasSquareAhead && !building) || arranging}
            onCycle={() => {
              const next = nextSeed(STACKACRES_CROPS, seedStock, seed);
              if (!next) return;
              toolSound();
              setSeed(next);
            }}
            onToggle={() => {
              panelSound();
              setSeedWheelOpen(false);
              if (!hasSquareAhead) setBagOpen(!kitOpen);
              else if (kitOpen) setBagOpen(false);
              setKitOpen((open) => !open);
            }}
          />}

          {placement && !arranging && !bagOpen && !seedWheelOpen && (
            <StackAcresPlacingStrip
              held={pathKind}
              stone={processing.inventory.stone ?? 0}
              onPick={(kind) => {
                toolSound();
                setPathKind(kind);
              }}
              onDone={() => pickBeltTool("hand")}
            />
          )}

          <div className="sa-kit-stack">
            {(desktopRow || (kitOpen && hasSquareAhead)) && (
            <StackAcresToolbelt
              desktop={desktopRow}
              homestead={onHomesteadMap}
              automatic={desktopRow && automatic}
              onSmart={() => { pickBeltTool("hand"); setAutomatic(true); }}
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
                if (desktopRow) setKitOpen(!bagOpen);
                setBagOpen((open) => !open);
              }}
            />
            )}

            {bagOpen && kitOpen && (
              <StackAcresBag
                lunch={lunch}
                onSetUpFire={() => {
                  panelSound();
                  setBagOpen(false);
                  setKitOpen(false);
                  build.setUpFire();
                }}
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
                onClose={() => { setBagOpen(false); if (!hasSquareAhead || desktopRow) setKitOpen(false); }}
              />
            )}

            {seedWheelOpen && (
              <StackAcresSeedWheel
                items={seedWheelItems}
                picked={seed}
                onPick={(stock) => {
                  toolSound();
                  setSeed(stock);
                  setAutomatic(false);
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
                dayEnding.current = null;
                const { state } = firstDays;
                if (!state || state.hidden) return;
                if (!state.loafPraised && made.has("bread") && !made.has("stew")) {
                  firstDays.praise("loafPraised");
                  setRayLine({ text: RAY_ON_BREAD, mood: "happy", nonce: Date.now() });
                } else if (!state.stewPraised && made.has("stew")) {
                  firstDays.praise("stewPraised");
                  if (coop.state === "unbuilt" && !liveUnits.some((unit) => isLivestock(unit.stock))) setRayLine({ text: RAY_ON_STEW, mood: "happy", nonce: Date.now() });
                }
              }}
            />
          )}

          <StackAcresDialogDock
            cards={coopCards.length ? coopCards : dockCards}
            rayChoice={handAvailable && !handBusy ? {
              label: hand ? `Let ${HIRED_HAND_NAME} go` : `Hire ${HIRED_HAND_NAME} · ${HIRED_HAND_WAGE_LABEL}`,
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
                  wage: HIRED_HAND_WAGE_LABEL,
                  terms: hiredHandTerms(units),
                  busy: handBusy,
                  onHire: hireHand,
                  onDismiss: dismissHand,
                } : undefined}
                onGift={(item) => onGiveGift(giftDialogue.npc, item)}
                onClose={() => setGiftDialogue(null)}
              />
            )}
          </StackAcresDialogDock>

        </div>
      </div>

      {showSeedSeller && (
        <SeedSellerSheet
          setShowSeedSeller={setShowSeedSeller}
          openSeeds={openSeeds}
          growDay={growDay}
          firstDaysState={firstDays.state}
          farmId={profile?.id ?? ""}
          seedStock={seedStock}
          isPending={isPending}
          gold={gold}
          ask={ask}
          ownsMarket={grocery?.owned ?? false}
          lockedSeedGroups={lockedSeedGroups}
        />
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
          key={townBuyer}
          boothSetup={townBuyer === "market-booth" && marketProgress !== "built" &&
            <MarketSetup progress={marketProgress} wood={processing.inventory.wood ?? 0} act={act} />}
          orderFor={orderFor}
          renderStock={storeTab => (
            <TownStock
              storeTab={storeTab}
              influence={influence}
              livestockBuyOptions={livestockBuyOptions}
              isPending={isPending}
              onSeed={onSeed}
              onBuyOutright={onBuyOutright}
              onExpand={onExpand}
              feed={feed}
              shopProgress={shopProgress}
              gold={gold}
              ask={ask}
              ownedWeapons={ownedWeapons}
              skills={skills}
              hunt={hunt}
              huntingTags={processing.inventory.hunting_tag ?? 0}
              huntAssist={huntAssist}
              chooseHuntAssist={chooseHuntAssist}
              onPractice={() => { setTownBuyer(null); huntGame.practice(); }}
              equipment={equipment}
              needGold={needGold}
              visibleCutters={visibleCutters}
              cutters={cutters}
              cutter={cutter}
              pickCutter={pickCutter}
            />
          )}
          flour={flour}
          market={{ profile: profile?.id ?? "", day: growDay }}
          cropSales={cropSales}
          nowMs={nowMs}
          buyer={townBuyer}
          soldVegetable={firstDays.state?.soldVegetable}
          firstSale={firstDays.state !== null && !firstDays.state.hidden && !firstDays.state.done.includes("sell")}
          inventory={processing.inventory}
          isPending={isPending}
          onSell={onSell}
          onClose={() => { panelSound(); setTownBuyer(null); }}
          saleBarn={
            townBuyer === "sale-barn"
              ? { units: liveUnits, capacity, hasBarn, straw: inventoryQuantity(processing.inventory, "straw"), gold, feed, inventory: processing.inventory, onBuyFeeder, onShip: onShipLivestock }
              : undefined
          }
        />
      )}

      {busOpen && supplyBus && (
        <SupplyBusSheet
          bus={supplyBus}
          orderFor={orderFor}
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

      {moviePending && loaded && step === "loading" && <div className="sa-opening-wait" />}
      {mirrorOpen && !wardrobe && (
        <div className="sa-store-scrim" role="dialog" aria-modal="true" aria-label="Wardrobe">
          <div className="sa-store-card">
            <p role="alert">{wardrobeSettled ? "Couldn’t load your wardrobe. Your look is unchanged." : "Loading your wardrobe…"}</p>
            <footer className="sa-wardrobe-foot">
              <button type="button" className="sa-wardrobe-link" onClick={() => setMirrorOpen(false)}>Cancel</button>
              <button type="button" className="sa-cta" disabled={!wardrobeSettled} onClick={() => {
                setFirstLookClosed(true);
                setWardrobeSettled(false);
                setWardrobeAttempt(n => n + 1);
              }}>Retry</button>
            </footer>
          </div>
        </div>
      )}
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
      {fireId && <Campfire {...lunch} fireId={fireId} onClose={() => setFireId(null)} />}
      {showHouse && (
        <StackAcresHouse
          lunch={lunch}
          orderFor={orderFor}
          flour={flour}
          angler={angler}
          onClose={() => { panelSound(); setShowHouse(false); }}
          energy={energyAt(energy, new Date(nowMs))}
          inventory={processing.inventory}
          machines={processing.machines}
          goldBalance={profile ? (profile.unlimitedGold ? Infinity : profile.goldBalance) : null}
          busy={isPending}
          onBuild={onPlaceMachine}
          onMake={onProcessRecipe}
          onCollect={onWork}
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
          goal={goal}
          story={story}
          canWalk={!rayRetired}
          onRest={firstDays.rest}
          onNextLesson={advanceLesson}
          onPractice={practice}
          opensAt={showFarmMenu}
          lead={lead}
          onReadLead={readLead}
          tools={menuTools}
          inventory={processing.inventory}
          settings={<StackAcresMenuSettings soundEnabled={soundEnabled} onToggleSound={toggleAppSound}
            musicOn={!farmSound.muted} onToggleMusic={farmSound.toggle} />}
          view={journal}
          angler={angler}
          people={peopleRows}
          readNeighbours={readNeighbours}
          onClaimBoard={onClaimBoard}
          firstDays={{
            state: checklist ?? { done: [], hidden: true },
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
          marketOpen={marketOpen(clockHour)}
          gymOpen={revival.gym >= GYM_STATIONS.bag.stage}
          owned={cityHomes}
          readPin={readMapPin}
          goalPlace={destination?.name}
          onClose={() => { mapSound(); setShowMap(false); }}
        />
      )}

      {step === "movie" && worldReady && <StackAcresIntro world={world} look={wornLook} muted={farmSound.muted} onDone={() => setMoviePending(false)} />}
      {firstDays.letterOpen && <StackAcresRayLetter onClose={() => {
        panelSound();
        firstDays.closeLetter();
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
          elsewhere={homesElsewhere}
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
          license={postOffice && <MarketSetup counter progress={marketProgress} wood={processing.inventory.wood ?? 0} act={act} />}
          inventory={processing.inventory}
          revival={revival}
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
          onMill={onProcessRecipe}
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
      {showWorkshop && (
        <WorkshopModal
          spadeUpgrade={
            <SpadeUpgrade skills={skills} toolTier={toolTier} units={units} influence={influence} shopProgress={shopProgress}
              gold={gold} isPending={isPending} ask={ask} needGold={needGold} />
          }
          inventory={processing.inventory}
          feed={feed}
          units={liveUnits}
          machines={processing.machines}
          goldBalance={profile?.goldBalance ?? 0}
          unlimitedGold={profile?.unlimitedGold ?? false}
          isPending={isPending}
          onPlaceMachine={onPlaceMachine}
          onProcess={onProcessRecipe}
          onWork={onWork}
          axe={axe}
          forestry={levelForXp(skills.forestry)}
          fitness={levelForXp(skills.fitness)}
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

      {showBarn && (
        <StackAcresBarnPanel
          units={liveUnits}
          book={herdBook}
          growDay={growDay}
          gold={gold}
          onName={(unitId, name) => { panelSound(); ask({ action: "name-animal", unitId, name }); }}
          onPair={(unitId, withId) => { ask({ action: "pair-animals", unitId, withId }); }}
          onVisitStud={(unitId) => { ask({ action: "visit-stud", unitId }); }}
          onEnterFair={(unitId) => { ask({ action: "enter-fair", unitId }); }}
          onWelcome={(unitId) => { ask({ action: "welcome-young", unitId }); }}
          onGoodbye={(unitId) => { panelSound(); ask({ action: "retire", unitId }); }}
          onMakeRoom={onExpand}
          now={new Date(nowMs)}
          today={barnToday}
          busy={["care", "pair-animals", "visit-stud", "enter-fair", "welcome-young", "retire", "expand-capacity"].some(pendingByPrefix)}
          hasBarn={hasBarn}
          capacity={capacity}
          feed={feed}
          inventory={processing.inventory}
          fences={fencedSquares}
          dogs={guardDogs}
          onTend={onTendAnimal}
          onBuyCat={onHomesteadMap && !ownsCat ? () => { petSound("cat"); ask({ action: "buy-cat" }); } : null}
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
    const timer = window.setTimeout(() => setExpired(true), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, []);
  if (expired || inside) return null;
  return <div className="sa-rain" aria-label="Rainy day" role="status"><span>Rainy day · outdoor crops are watered</span></div>;
}
