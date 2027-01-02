import { homecomingLane } from "./homecoming-lane";
import type { HomesteadShot } from "@/lib/stackacres/arrival-timing";
import { FLED_WORDS } from "@/lib/stackacres/hunt-words";
import { serverNow } from "@/lib/stackacres/server-clock";
import { BANKS, LEGENDS, feedingSpot, legendSpot, onFeedingSpot } from "@/lib/stackacres/fishing-trips";
import { WAKE_HOUR } from "@/lib/stackacres/clock";
import { puddlesStanding } from "@/lib/stackacres-td/ambient";
import { breathShows, fallOf, frostLying, groundIsDusty, lyingAfter, RAIN_FALL, readSkyKey, smokeRate, sunStrength, type Fall, type Sky } from "@/lib/stackacres-td/sky";
import { ColdBreath, type Breather } from "./cold-breath";
import { drawFeedingWater } from "./feeding-water";
import { Conversation } from "@/lib/stackacres/talk/conversation";
import { matterDue } from "@/lib/stackacres/talk/matter";
import { afterTalk, readTalkRecord, recall, remember } from "@/lib/stackacres/talk/memory";
import { PEOPLE } from "@/lib/stackacres/talk/people";
import { SCENES } from "@/lib/stackacres/talk/scenes";
import { visitCall } from "@/lib/stackacres/talk/gifts";
import { gatheringNow, type GatheringId } from "@/lib/stackacres/gatherings";
import { DRESSING, dressedFor, dressingTiles, gatheringHeart } from "@/lib/stackacres-td/gathering-dressing";
import { FARM_GATE, LAST_CHAPTER } from "@/lib/stackacres-td/npc-townsfolk";
import { RAY_CALLS_FROM } from "@/lib/stackacres-td/npc-schedules";
import type { Reply } from "@/lib/stackacres/talk/types";
import Phaser from "phaser4";
import { FRIEND_FROM } from "@/lib/stackacres/closeness";
import { type NpcId } from "@/lib/stackacres/friendship";
import { isCityHome } from "@/lib/stackacres/housing";
import { GYM_STATIONS, isGymStationId, type GymStationId } from "@/lib/stackacres/fitness";
import { INSTITUTION_IDS } from "@/lib/stackacres/institutions";
import { FRESH_REVIVAL, INSTITUTION_OF_TAG, revivalGateShows, type RevivalStages } from "@/lib/stackacres/revival";
import { CHARACTER_ORIGIN_Y } from "@/lib/stackacres-td/character-frame";
import { PERSON, type Body } from "@/lib/stackacres-td/elbow-room";
import { WalkRound } from "@/lib/stackacres-td/walk-round";
import { FOOTPRINT_REACH, advance, approachFootprint, approachSpot, distanceToFootprint, doorBehindMat, findPath, footClear, footprintOf, inDoorway, lineClear, steer, steppedClear, tileKey, type Footprint, type Grid, type Point } from "@/lib/stackacres-td/movement";
import {
  ARRANGE_BAR_CSS,
  nudgeIntoView,
  HUD_TOP_CSS,
  cameraEdge,
  clampCentre,
  clampZoom,
  ease,
  nearestWholeZoom,
  roomCentreY,
  outdoorZoom,
  roomZoom,
  settled,
  zoomRange,
  type ZoomRange,
} from "@/lib/stackacres-td/camera";
import {
  isBedSquare,
  mapToSoilWorld,
  soilTileOnArea,
  soilTileToMap,
  soilWorldToMap,
  type TopdownArea,
} from "@/lib/stackacres-td/field";
import {
  BITE_SHAKE_MS,
  BITE_DIP_PX,
  BITE_SHAKE_PX,
  BOBBER_BOB_MS,
  BOBBER_BOB_PX,
  CAST_HUD_CSS,
  SNAP_MS,
  CAST_GRAVITY,
  CAST_MAX_REACH,
  CAST_RELEASE_FRAME,
  REEL_IN_MS,
  ROD_TIP,
  aimFrame,
  NET_RELEASE_FRAME,
  netPose,
  netSpread,
  tackleDepth,
  castAnimKey,
  castAnims,
  castApex,
  castHeadroom,
  castPowerAt,
  isCancellable,
  rodOutFrame,
  rollNibbleMs,
  type CastSide,
} from "@/lib/stackacres-td/fishing-cast";
import type { FishingDepth } from "@/lib/stackacres/fishing";
import { castNetTexture } from "./cast-net";
import type { FishingGear } from "@/lib/stackacres/toolbelt";
import { castFrame, castLane, castOptions, castToward, directions, fishingWater, landingAt, type CastOptions, type Landing } from "@/lib/stackacres-td/cast-water";
import { CITY_BANKS, type FishingBank } from "@/lib/stackacres-td/city-fishing";
import { nearestShoreSpot, shoreAt, type Shore } from "@/lib/stackacres-td/shore-casting";
import {
  DRIP_EVERY_MS,
  DRIP_FALL_PX,
  DRIP_MS,
  FISH_AT_CHEST,
  FISH_CELL,
  FISH_TURN_MS,
  fishFlight,
  fishFrame,
  heldOffset,
} from "@/lib/stackacres-td/fish-catch";
import {
  SLACK_SNAPPED,
  SLACK_TAUT,
  SLACK_WAITING,
  createRope,
  distance,
  stepRope,
  twitchRope,
} from "@/lib/stackacres-td/fishing-line";
import { PERFECT_CAST } from "@/lib/stackacres/fishing";
import { SOIL_TILE, createSoilMap, hasSoilTile, soilNeighborMask, soilTileAt, soilTileKey, type SoilTile } from "@/lib/stackacres/soil";
import { surfaceOfColour, type StepSurface } from "@/lib/stackacres-td/step-surface";
import { isSoilTileEnriched } from "@/lib/stackacres/soil-enrich";
import {
  axeSound,
  doorSound,
  footstepSound,
  puddleStepSound,
  castSwishSound,
  chargePower,
  chargeStart,
  chargeStop,
  floatPlopSound,
  lineOutStart,
  lineOutStop,
  perfectCastSound,
  pickSound,
  piecesSound,
  reelSpeed,
  reelStart,
  reelStop,
  scannerBeepSound,
  storeChimeSound,
  timberSound,
  treeFallSound,
  breakSound,
  pourSound,
  rockBreakSound,
  swingSound,
  waterSound,
} from "@/lib/audio/stackacres-sfx";
import { bedIsWet, showsSeeds, soilTint } from "@/lib/stackacres/soil-moisture";
import { cropFrame, witheredFrame } from "@/lib/stackacres-td/crop-frames";
import type { ReflectSource } from "@/lib/stackacres-td/water";
import { BED_DROP_FROM, BED_DROP_MS, HOE_STRIKE_MS } from "@/lib/stackacres-td/hoe";
import { CRIT_BUZZ, TOOL_BUZZ, buzz } from "@/lib/stackacres/haptics";
import { CRIT_SHAKE_DURATION_MS, critFlashLabel } from "@/lib/stackacres/juice";
import { SWING_STRIKE_MS, swingToolFor, type SwingTool } from "@/lib/stackacres-td/swing";
import {
  DROP_COLOURS,
  DROP_FALL_MS,
  POUR_FRAME_INDEX,
  SPOUT,
  dropPoint,
  pourDrops,
} from "@/lib/stackacres-td/water-pour";
import { ChunkDrops } from "./chunk-drops";
import { SHADOW_SMOOTHNESS } from "./depth";
import { CHUNKS_PER_BREAK, FELL_MS, chunkRests, fallAngle, fallSide, type FallSide } from "@/lib/stackacres-td/chunks";
import {
  PULL_CATCH_MS,
  PULL_GRIP_MS,
  pullHands,
  PULL_HELD_SCALE,
  PULL_POP_MS,
  PULL_RISE_MS,
  PULL_RISE_PX,
  PULL_SETTLE_MS,
  pullHopPoint,
} from "@/lib/stackacres-td/pull";
import { besideSquare, isFarTap, facedTile, strokeWorks, tileCentre, workSpot, type MapTile } from "@/lib/stackacres-td/work-square";
import { fenceFrame, fenceKey, type FencePiece } from "@/lib/stackacres/fences";
import { PATH_KIND_DEFS, floorFrame, pathKey, type PathPiece } from "@/lib/stackacres/cobblestone";
import { SPRINKLER_DEFS, isSprinklerSoilTile, sprinklerKey, type Sprinkler, type SprinklerKind } from "@/lib/stackacres/sprinklers";
import { FAR_FIELD_MAP_X } from "@/lib/stackacres/far-field-ground";
import { isWildMapTile, mapToSoilTile, soilToMapTile } from "@/lib/stackacres/hoeable";
import { cropFieldObstaclePlacements, yardObstaclePlacements } from "@/lib/stackacres/crop-field-obstacles";
import { farFieldObstaclePlacements } from "@/lib/stackacres/far-field-obstacles";
import { FAR_FIELD_TIMBER } from "@/lib/stackacres/far-field-timber";
import type { HuntPick } from "@/lib/stackacres/hunt-shot";
import { approachOf, huntingPace } from "@/lib/stackacres/hunt-band";
import type { HuntingWeapon } from "@/lib/stackacres/hunting";
import { DeepWoods, type WoodsMarkStatus, type WoodsPick } from "./deep-woods";
import { HuntGround, type HuntGroundOptions } from "./hunt-ground";
import { preloadQuarry } from "./quarry-frames";
import { farFieldBedKeys } from "@/lib/stackacres/hoeable";
import { farFieldPathKeys } from "@/lib/stackacres/cobblestone";
import type { SoilTier } from "@/lib/stackacres/soil-tiers";
import { STACKACRES_HOUR_MS } from "@/lib/stackacres/clock";
import { cropSpot, penFeedSpot, stockZone, type WorldPoint } from "@/lib/stackacres/world";
import { isLivestock } from "@/lib/stackacres/catalogue";
import { WHEEL_REST, type WheelState, pinchScaleStep, steppedZoom, wheelZoomSteps } from "@/lib/stackacres-td/camera";
import { GESTURE_OWNS_PINCH_MS } from "./scene-settings";
import { herdKey, isHerdMapTile, isHerdStock } from "@/lib/stackacres/herd";
import { SETTLE_MAX, settleSquares, type HerdMove } from "@/lib/stackacres/herd-settle";
import type { GuardDog } from "@/lib/stackacres/guard-dog";
import type { MapPlaceId } from "@/lib/stackacres/map-places";
import { MAP_AREA_NAMES, type MapAreaId, type MapPin } from "@/lib/stackacres/map-layout";
import type { ZoneId } from "@/lib/stackacres/zones";
import type { StackAcresSceneUnit, TapPoint, UseSquare } from "../stackacres/world-contract";
import { interactWordForTag, type SmartWorldTarget } from "@/lib/stackacres/smart-action";
import type { CastOut, EmoteKind, EmoteTarget, FarmerAction, RevealedFish } from "../stackacres/world-contract";
import { AmbientLife } from "./ambient-life";
import { AmbientAnims } from "./ambient-anim";
import { ChimneySmoke } from "./chimney-smoke";
import { AnglerRig } from "./angler-rig";
import { DaylightLayer, type LightPoint } from "./daylight-layer";
import { SunlightLayer } from "./sunlight-layer";
import { guardWorldTaps } from "@/lib/stackacres-td/world-tap-guard";
import { WaterFilm } from "./water-film";
import { PeopleLife, greeting } from "./people-life";
import { RainLayer } from "./rain-layer";
import { LIVESTOCK_TEXTURE, Livestock, breedForStock, type AreaAnimal, type Roam } from "./livestock";
import { NpcWalkers, keepsRoutine } from "./npc-walkers";
import { GatePointers, type GateTarget } from "./gate-pointers";
import { HUD_STRIP, SpeechBubbles } from "./npc-speech";
import { TownChoices } from "./town-choices";
import { SupplyBusRig } from "./supply-bus-rig";
import { busPhaseAt } from "@/lib/stackacres/supply-bus";
import { HOMESTEAD_PORCH, RAY_LETTER_AT } from "@/lib/stackacres/first-days";
import { WorksiteCrew } from "./worksite-crew";
import { setAmbienceRain, setAmbienceRoom } from "@/lib/audio/stackacres-ambience";
import { answerTap } from "@/lib/audio/stackacres-taps";
import { SPEAKER_DUCK, roomMusicGain, roomOf } from "@/lib/stackacres/ambience-plan";
import { duckStackAcresMusic, setStackAcresMusicRoomGain } from "@/lib/audio/stackacres-music";
import { StoreAnnouncer } from "@/lib/stackacres-td/store-announcements";
import { GREENHOUSE_TILES_DEEP, GREENHOUSE_TILES_WIDE, greenhouseDoor, greenhouseFront, greenhouseSquares, type GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import { EMPIRE_BUILDINGS, buildingTiles, doorTile, fireAt, yardCounterAt, isPlaced, isWalkedOver, type EmpireBuildingKind, type PlacedEmpireBuilding, type Tile } from "@/lib/stackacres/empire-buildings";
import { isYardDecor, YARD_DECOR, yardDecorFrames } from "@/lib/stackacres/yard-decor";
import type { Acre } from "@/lib/stackacres/acres";
import { composeHouse, houseFingerprint, houseFootprint, houseFrameName, HOUSE_ITEMS, housePieces, houseSpot, houseStandingSquare, isPlacedInHouse, STARTING_HOUSE_LAYOUT, withHousePiece, type HousePlacement } from "@/lib/stackacres/house-layout";
import type { BuildGhost, GreenhouseGhost, GroceryGhost, GroceryScene, HouseGhost, PlacementPreview, PlacementVerdict, RestaurantGhost } from "../stackacres/world-contract";
import { WORKSITE_TUNING, bareShelves, quietShop, Worksite, marketLayout, type MarketArea, type WorksiteEvent } from "@/lib/stackacres-td/worksite";
import { STORE_SHOPPERS, STORE_STAFF, staffAtPosts } from "@/lib/stackacres-td/store-cast";
import { SEED_SELLER, SEED_SELLER_NAME } from "@/lib/stackacres/seed-seller";
import { DOCK_GOAL, HOUSE_GOAL, RAY_GOAL, WEED_GOAL, WORKSHOP_GOAL } from "@/lib/stackacres/goal";
import { ownerIsInTown } from "@/lib/stackacres/market-deal";
import {
  DEFAULT_GROCERY_LAYOUT,
  GROCERY_ITEMS,
  GROCERY_SHELL,
  OWNER_SQUARES,
  composeGroceryRoom,
  itemFootprint,
  itemSolid,
  itemVariants,
  layoutFingerprint as groceryFingerprint,
} from "@/lib/stackacres/grocery-layout";
import { marketOpen } from "@/lib/stackacres-td/shifts";
import { RESTAURANT_MANAGER } from "@/lib/stackacres/restaurant-manager";
import { carriedPlate } from "@/lib/stackacres/restaurant-shift";
import { platePicture } from "@/lib/stackacres/restaurant-menu";
import { settleRestaurant, type RestaurantState } from "@/lib/stackacres/restaurant";
import {
  STARTING_RESTAURANT_LAYOUT,
  chairFaces,
  composeRestaurantRoom,
  pieceFootprint,
  piecesNamed,
  restaurantFingerprint,
  restaurantPieces,
  restaurantPlan,
  withPiece,
} from "@/lib/stackacres/restaurant-layout";
import { RestaurantFloor } from "@/lib/stackacres-td/restaurant-floor";
import { gridRouter, sameTile } from "@/lib/stackacres-td/work-board";
import type { AreaExit, AreaSpecForRoutines } from "@/lib/stackacres-td/npc-routine";
import { CityFrameBudget } from "./city-view";
import { SceneryGrid } from "./scenery-grid";
import { versionedArt } from "@/lib/stackacres-td/art-version";
import { WindSway } from "./wind-sway";
import { CitySigns } from "./city-signs";
import { LandmarkLabel } from "./landmark-label";
import { nameOfPerson, nameOfTag } from "@/lib/stackacres-td/landmark-names";
import { HandRig, type HandJobKind } from "./hand-rig";
import { depthStrips, hitsCityFacade, type DepthStrip } from "@/lib/stackacres-td/building-depth";
import { SeeThrough } from "./see-through";
import type { Cover } from "@/lib/stackacres-td/window-glass";
import { drawNodeTextures } from "./node-textures";
import { PICKED_ART, gatherKindOfTag, regrowLook, regrowMs, spentForage, spentStones, spentTrees, type SpentNode } from "@/lib/stackacres-td/gather-nodes";
import { LAND_ART_SCALE, landArt, treeForSite, type LandObstaclePlacement } from "@/lib/stackacres-td/land-obstacles";
import { KITCHEN_GARDEN_WEEDS, isGardenWeed, type LandObstacleSnapshot } from "@/lib/stackacres/land-clearing";
import type { ForageNodeSnapshot } from "@/lib/stackacres/forage";
import type { StoneNodeSnapshot } from "@/lib/stackacres/stone-nodes";
import type { WoodNodeSnapshot } from "@/lib/stackacres/wood";
import { treeNodeIdForProp } from "@/lib/stackacres/tree-nodes";
import { ACTIONS, AREA_RAYS, ANIMAL_ARMS_LENGTH, ANIMAL_REACH, ANIMAL_WAIT_MS, AREAS, AREA_NAMES, ASSETS, type AreaSpec, BANK_TAP_REACH, BEEP_GAP_MS, BELL_MS, BEYOND, CAMERA_HOME_EPSILON, CAMERA_RETURN_RATE, CHARACTERS, CHARGE_MS, CHIP_COLOURS, CHIP_PIECES, CHOICES_IDLE_MS, CHOICES_REACH, CORE_ART, type CastRun, DECOR_FRAME_MS, DOCK_CAST_SPOT, DOCK_PLANKS, type Dir, EMPIRE_ENABLED, EXIT_TAP_GRACE, FALL_SPEED, FENCE_FRAME, FOREST_SCALE, FOREST_SHRINK, GHOST_BLOCKED_TINT, GREENHOUSE, GROCERY_SETTLE_MS, GYM_SESSION_MS, HEALTH_BAR_DEPTH, HEALTH_BAR_MS, HOVER_LOOK_MS, LEAF_COLOURS, LOADS_WITH, MARKET_OWNER_NAMES, MARKET_OWNER_SPOTS, MARKET_TUNING, NEAR_SHORE, NEAR_WATER, NPC_STEP_HEARD_PX, NPC_STEP_LOUDNESS, PA_CHECK_MS, PA_FIRST_MS, PA_GAP_MS, PA_WORDS_AFTER_MS, PIECES_LAND_ABOVE_FEET, PINNED_CLOCK_MS_PER_HOUR, PLACE_CHARACTERS, POSTMAN, PRODUCE_ART, type PropSpec, REACH, RECENT_SWING_MS, RESTAURANT_SYNC_MS, ROW_RIPPLE_MS, SEED_COLOURS, SLEEP_BEAT_MS, SLEEP_DARK_MS, SLEEP_FADE_MS, SLEEP_FADE_REDUCED_MS, SPOT_EDGE_CSS, STALL_AWAY, STALL_CLOSED, STALL_REACH, STANDING, TAP_LABEL_MS, TAP_SLOP, TRAVEL_DEPTH, TRAVEL_MS, TURN_LEAN, type Target, type TopdownCallbacks, type UnitNode, WALK_SPEED, WALK_TIMED_FOR, WARM_GATE_REACH, WARM_RELEASE_REACH, WARM_RETRY_MS, WATER_FRAME_MS, ZOOM_SETTLE_EPSILON, ZOOM_SETTLE_RATE, areaArt, factsOf, floatTexture, shrunk, waterOf } from "./scene-settings";


/** Dry earth, lifted: the path's own colours, a shade paler. */
const STEP_DUST = [0xf7e8c8, 0xecd6ac, 0xfff2d6] as const;
/** Snow kicked out of a drift. */
const STEP_SNOW = [0xffffff, 0xe6eefa, 0xf4f8ff] as const;

/** Something to walk up to and use. */
type Standing = Extract<Target, { kind: "tag" | "npc" }>;

const RAY_SIGN = { rise: 34, beside: 56 } as const;

function personTarget(name: string, at: Point): Standing {
  return { kind: "npc", name, anchor: { x: at.x, y: at.y + 10 }, face: { x: at.x, y: at.y } };
}

/** How near the gate a visitor must be before they call, and how long before a sheet that failed to load is asked for again. */
const GATE_REACH = 44;
const GENERAL_STORE_CLERK = "nell";

/** Ray's father's call: the yard he gives it from, how near he and the farmer must be, and how many animals answer. */
const RAY_CALL = "Hooo-up... hooo-UP?";
const RAY_CALL_SPOT = { x: 400, y: 470 };
const RAY_CALL_REACH = 130;
const RAY_HEARD_WITHIN = 420;
const RAY_CALL_ANSWERS = 12;
/** How near the middle of a gathering the farmer comes before they are welcomed, and how far the welcome spreads. */
const GATHERING_JOIN_REACH = 72;
const GATHERING_GREET_REACH = 150;
const VISITOR_SHEET_RETRY_MS = 60_000;

export class TopdownScene extends Phaser.Scene {
  private readonly callbacks: TopdownCallbacks;
  private readonly host: HTMLElement;
  private specs = new Map<TopdownArea, AreaSpec>();
  private placesLoaded = new Set<TopdownArea>(["homestead"]);
  private placesLoading = new Map<TopdownArea, ((ok: boolean) => void)[]>();
  private moves = 0;
  private areaName: TopdownArea = "homestead";
  private area!: AreaSpec;
  private grid!: Grid;
  private layer = new Set<Phaser.GameObjects.GameObject>();
  private ground!: Phaser.GameObjects.Image;
  private player!: Phaser.GameObjects.Sprite;
  private pos: Point = { x: 0, y: 0 };
  private zoom = 1;
  private playerShadow!: Phaser.GameObjects.Ellipse;
  private animated: { sprite: Phaser.GameObjects.Image; frames: string[] }[] = [];
  private millRunning = false;
  private falls: Phaser.GameObjects.TileSprite[] = [];
  private propImages: {
    spec: PropSpec;
    image: Phaser.GameObjects.Image;
    canopy?: Phaser.GameObjects.Image;
    treeShade?: Phaser.GameObjects.Ellipse;
    stump?: boolean;
    extras?: Phaser.GameObjects.Image[];
    strips?: readonly DepthStrip[];
  }[] = [];
  private readonly seeThrough = new SeeThrough(this);
  private npcSprites = new Map<string, { sprite: Phaser.GameObjects.Sprite; shadow: Phaser.GameObjects.Ellipse }>();
  private soilImages = new Map<string, { image: Phaser.GameObjects.Image; frame: string; enriched: boolean }>();
  private drawnBeds = new Set<string>();
  private drawnBedsArea: string | null = null;
  private wetTiles = new Set<string>();
  private unitNodes = new Map<string, UnitNode>();
  private awaySpots = new Map<string, { mark: Phaser.GameObjects.Image; at: Point }>();
  private unitTiles = new Map<string, string>();
  private tileOfUnit = new Map<string, { tx: number; ty: number }>();
  private occupiedTiles = new Set<string>();
  private useDown = false;
  private fishingDepth: FishingDepth = "midwater";
  private fishingGear: FishingGear | null = null;
  private nearWater = false;
  private feedingWater: Phaser.GameObjects.Graphics | null = null;
  private nextWaterFrame = 0;
  private stroked = new Set<string>();
  private acting = false;
  private pourQueue: Point[] = [];
  private lastPour: Point | null = null;
  private farmerKey = "farmer";
  private lookSerial = 0;
  private pendingSheet: HTMLImageElement | null | undefined;
  private cast: CastRun | null = null;
  private anglers!: AnglerRig;
  /** The bite's kick. Applied in `placeCamera`, which sets the scroll outright every frame and would overwrite
   *  Phaser's `shake`. */
  private shake = { left: 0, ms: 0 };
  private workPreview: Phaser.GameObjects.Container | null = null;
  private sprinklerKind: SprinklerKind | null = null;
  private sprinklerPreview: Phaser.GameObjects.Container | null = null;
  private sprinklerPreviewKey = "";
  private placement: PlacementPreview | null = null;
  private placementMark: Phaser.GameObjects.Container | null = null;
  private placementKey = "";
  private chargeable = false;
  private charging: number | null = null;
  private chargeShown = false;
  private waterFrame = 0;
  private path: Point[] = [];
  private pending: Target | null = null;
  private facing: Dir = "down";
  /** Where he stood and faced at the last probe of the front, so it runs on a change and never per frame. */
  private frontTx = NaN;
  private frontTy = NaN;
  private frontFacing: Dir | null = null;
  private frontIndoor = false;
  private frontDirty = true;
  private frontTarget: Target | null = null;
  private smartLit = false;
  private frontMark: Phaser.GameObjects.Graphics | null = null;
  private booted = false;
  private down: { x: number; y: number; t: number } | null = null;
  private following = true;
  private headroom = 0;
  private castPanelHeight = 0;
  private castCentreY: number | null = null;

  setCastPanelHeight(height: number): void {
    this.castPanelHeight = height;
  }
  private mirror: Phaser.GameObjects.Image | null = null;
  private returning = false;
  /** Where the view is easing to so a building being placed stays in sight, or null. */
  private panTarget: Point | null = null;
  private pannedToGhost = false;
  private centre: Point = { x: 0, y: 0 };
  private fitZoom = 1;
  private zooms: ZoomRange = { min: 1, max: 1 };
  private zoomTarget = 1;
  private touches = new Map<number, Point>();
  private gesture: "none" | "pan" | "pinch" = "none";
  private pinch: { gap: number; zoom: number; anchor: Point } | null = null;
  /** The player has pinched, so a resize must re-clamp their zoom rather than yank it back to the follow zoom. */
  private zoomedByPlayer = false;
  private wheel: WheelState = WHEEL_REST;
  private gestureScale = 1;
  private gestureAt = Number.NEGATIVE_INFINITY;
  private followedAtDown = true;
  private lastDownId = -1;
  private stick: Point | null = null;
  private stickWalking = false;
  private daylight!: DaylightLayer;
  private clockSource: (() => number) | null = null;
  private daySource: (() => number) | null = null;
  private sunlight!: SunlightLayer;
  private readonly wind = new WindSway();
  private smoke!: ChimneySmoke;
  private loops!: AmbientAnims;
  private life!: AmbientLife;
  private water!: WaterFilm;
  private people!: PeopleLife;
  private livestock!: Livestock;
  /** The animal in front of him on the last look, so the Smart Action hears when one wanders up or off. */
  private animalAhead: string | null = null;
  /** He has walked over to an animal and it is still coming to meet him. */
  private awaiting: { target: Extract<Target, { kind: "unit" }>; until: number } | null = null;
  private farmerWas: Point = { x: 0, y: 0 };
  private rain!: RainLayer;
  private breath!: ColdBreath;
  /** A stalk going on across this map, or null. */
  private hunt: HuntGround | null = null;
  private readonly woods: DeepWoods;
  private binocularCentre: Point | null = null;
  private binocularLook: Point | null = null;
  /** Today is a rainy one: rain falls outdoors. */
  private rainy = false;
  private castWater = fishingWater("", 16, []);
  private signLanes = new Map<Point, Landing[]>();
  private waterTiles = new Set<string>();
  private animalOpenAt = (x: number, y: number, water: boolean): boolean => {
    const { tile, width, height } = this.area;
    const tx = Math.floor(x / tile);
    const ty = Math.floor(y / tile);
    if (tx < 0 || ty < 0 || tx >= width || ty >= height) return false;
    const key = tileKey(tx, ty);
    if (water) return this.waterTiles.has(key);
    return !this.waterTiles.has(key) && !this.grid.blocked.has(key);
  };
  private walkers!: NpcWalkers;
  private speech!: SpeechBubbles;
  private choices!: TownChoices;
  private citySigns = new CitySigns<PropSpec>();
  private landmarks!: LandmarkLabel;
  private hoverAt = 0;
  private busRig!: SupplyBusRig;
  private shelvesBare = false;
  private choicesAt = 0;
  private gates!: GatePointers;
  private worksite: WorksiteCrew | null = null;
  private checkoutChairs: { tile: NonNullable<PropSpec["checkout"]>; chair: Phaser.GameObjects.Image }[] = [];
  private pinnedClock: { hour: number; at: number } | null = null;
  private reducedMotion = false;
  private farmerSquash: Phaser.Tweens.Tween | null = null;
  private travelling = false;
  private warmTriedAt = new Map<TopdownArea, number>();

  private units: StackAcresSceneUnit[] = [];
  private soil: SoilTile[] = [];
  private soilMap = createSoilMap([]);
  private spent = new Map<string, number>();
  private growing = new Map<string, Phaser.Tweens.Tween>();
  private landDown = new Set<string>();
  private landKinds = new Map<string, LandObstaclePlacement["kind"]>();
  private drops!: ChunkDrops;
  private swing: { tag: string; strikeAt: number } | null = null;
  private holding = new Set<string>();
  private swungAt = new Map<string, number>();
  private fences: FencePiece[] = [];
  private fenceImages: Phaser.GameObjects.Image[] = [];
  private sprinklers: Sprinkler[] = [];
  private sprinklerImages: Phaser.GameObjects.Image[] = [];
  private paths: PathPiece[] = [];
  private pathImages: Phaser.GameObjects.Image[] = [];
  private pathSquares = new Map<string, StepSurface>();
  private guardDogs: readonly GuardDog[] = [];
  private ownsCat = false;
  private guardDogImages: Phaser.GameObjects.Image[] = [];
  private empireBuildings: PlacedEmpireBuilding[] = [];
  private workshopId: string | null = null;
  private buildingImages: (Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse)[] = [];
  /** The upright picture of everything the player has set out, for fading it and for tapping on it. */
  private standing: { id: string; image: Phaser.GameObjects.Image; baseY: number }[] = [];
  /** Fires, fountains and washing. */
  private movingDecor: { image: Phaser.GameObjects.Image; frames: readonly string[]; phase: number }[] = [];
  private buildMode = false;
  private carriedPiece: Phaser.GameObjects.Image | null = null;
  private buildGhost: BuildGhost | null = null;
  private ghostObjects: Phaser.GameObjects.GameObject[] = [];
  private grocery: GroceryScene | null = null;
  private groceryGhost: GroceryGhost | null = null;
  private groceryObjects: Phaser.GameObjects.GameObject[] = [];
  private restaurant: RestaurantState | null = null;
  private restaurantGhost: RestaurantGhost | null = null;
  private restaurantObjects: Phaser.GameObjects.GameObject[] = [];
  private restaurantFloor: RestaurantFloor | null = null;
  private house: readonly HousePlacement[] = STARTING_HOUSE_LAYOUT;
  private houseGhost: HouseGhost | null = null;
  private houseObjects: Phaser.GameObjects.GameObject[] = [];
  private restaurantCrew: WorksiteCrew<RestaurantFloor> | null = null;
  private heldDish: Phaser.GameObjects.Container | null = null;
  private restaurantDeliveryMarker: Phaser.GameObjects.Ellipse | null = null;
  private readonly restaurantLaid = new Map<string, Phaser.GameObjects.Image[]>();
  private restaurantSyncAt = 0;
  private farmNow: () => number = () => Date.now();
  private nextRegrowCheck = 0;
  private hand!: HandRig;
  private handHired = false;
  private greenhouse: GreenhouseSite | null = null;
  private greenhouseGhost: GreenhouseGhost | null = null;
  private greenhouseGhostObjects: Phaser.GameObjects.GameObject[] = [];
  private offeredAcre: Acre | null = null;
  private acreOutline: Phaser.GameObjects.Rectangle | null = null;
  private greenhouseLoading = false;

  private readonly saveKey: string;
  private readonly touch: boolean;
  private readonly cityBudget = new CityFrameBudget();
  /** What the camera will show this frame, in map units, in every place and not only the city. Set in `placeCamera`. */
  private readonly cityView = new Phaser.Geom.Rectangle();
  private scenery!: SceneryGrid;

  constructor(callbacks: TopdownCallbacks, host: HTMLElement, options: { saveKey: string; touch?: boolean }) {
    super("stackacres-td");
    this.callbacks = callbacks;
    this.host = host;
    this.saveKey = options.saveKey;
    this.touch = options.touch === true;
    this.woods = new DeepWoods(this, (object) => this.keep(object), callbacks.onWoodsLost, callbacks.onWoodsReach,
      (by) => this.floatAt(this.mapToCss({ x: this.pos.x, y: this.pos.y - 40 }), FLED_WORDS[by], "deny"));
  }

  preload(): void {
    // Every file this loader is given, now or later, is asked for by its hash where there is one, so a browser can
    // keep it between visits (art-version.ts).
    this.load.on(Phaser.Loader.Events.ADD, (_key: string, _type: string, _loader: unknown, file: { url?: unknown }) => {
      if (typeof file.url === "string") file.url = versionedArt(file.url);
    });
    for (const area of AREAS) {
      if (LOADS_WITH[area] === "homestead") {
        this.load.once(`filecomplete-json-area:${area}`, (_key: string, _type: string, data: AreaSpec) => this.queueAreaArt(area, data));
      }
      this.load.json(`area:${area}`, `${ASSETS}/areas/${area}/area.json`);
    }
    this.load.json("look:bakery", `${ASSETS}/areas/restaurant/bakery.json`);
    this.load.atlas("common", `${ASSETS}/common/sprites.png`, `${ASSETS}/common/sprites.json`);
    this.load.atlas("critters", `${ASSETS}/common/critters.png`, `${ASSETS}/common/critters.json`);
    preloadQuarry(this.load);
    this.load.atlas(LIVESTOCK_TEXTURE, `${ASSETS}/common/livestock.png`, `${ASSETS}/common/livestock.json`);
    this.load.atlas("buildings", `${ASSETS}/common/buildings.png`, `${ASSETS}/common/buildings.json`);
    this.load.atlas("yard-decor", `${ASSETS}/common/yard-decor.png`, `${ASSETS}/common/yard-decor.json`);
    this.load.image("forest", `${ASSETS}/common/forest.png`);
    this.load.image("ray-letter", `${ASSETS}/common/ray-letter.png`);
    this.load.spritesheet("delivery-truck", `${ASSETS}/common/delivery-truck.png`, { frameWidth: 144, frameHeight: 144 });
    this.load.spritesheet("shopping-cart", `${ASSETS}/common/shopping-cart.png`, { frameWidth: 32, frameHeight: 32 });
    this.load.spritesheet("floors", `${ASSETS}/common/floors.png`, { frameWidth: 32, frameHeight: 32 });
    this.load.image("sprinkler-wooden", `${ASSETS}/common/sprinkler-wooden.png`);
    this.load.image("sprinkler-stone", `${ASSETS}/common/sprinkler-stone.png`);
    this.load.spritesheet("fence", `${ASSETS}/common/fence.png`, { frameWidth: FENCE_FRAME.width, frameHeight: FENCE_FRAME.height });
    for (const [key, file] of Object.entries(PRODUCE_ART)) this.load.image(key, `${ASSETS}/icons/${file}.png`);
    this.load.image("waterfall", `${ASSETS}/common/waterfall.png`);
    this.load.spritesheet("fish", `${ASSETS}/common/fish.png`, { frameWidth: FISH_CELL, frameHeight: FISH_CELL });
    if (this.greenhouse) this.load.image(GREENHOUSE.source, GREENHOUSE.art);
    for (const name of CHARACTERS) {
      this.load.aseprite(name, `${ASSETS}/characters/${name}.png`, `${ASSETS}/characters/${name}.json`);
    }
  }

  create(): void {
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.gone = true;
    });
    if (AREAS.some((area) => !this.cache.json.has(`area:${area}`)) || CORE_ART.concat(this.placeTextures("homestead")).some((key) => !this.textures.exists(key))) {
      this.callbacks.onLoadFailed();
      return;
    }
    for (const area of AREAS) this.specs.set(area, this.cache.json.get(`area:${area}`) as AreaSpec);
    // Reserve the pitch beside Cora in both states so building never traps a walker.
    const city = this.specs.get("city")!;
    const pitch: PropSpec = {
      ...city.props.find(p => p.tag === "stall:5")!, x: 824, y: 704,
      tag: "market-booth", blocks: [[50, 43], [51, 43], [52, 43]],
    };
    this.specs.set("city", { ...city, props: [...city.props, pitch], blocked: [...city.blocked, ...pitch.blocks] });
    this.composeGrocery();
    this.composeRestaurant();
    this.composeHouse();
    drawNodeTextures(this.textures);
    this.cameras.main.setRoundPixels(false).setZoom(this.zoom);
    this.time.addEvent({
      delay: WATER_FRAME_MS,
      loop: true,
      callback: () => {
        this.waterFrame = (this.waterFrame + 1) % this.area.frames;
        this.ground.setTexture(this.groundKey());
        this.mirror?.setTexture(this.groundKey());
        for (const { sprite, frames } of this.animated) sprite.setFrame(frames[this.waterFrame % frames.length]);
      },
    });
    this.host.addEventListener("pointerdown", this.onPointerDown);
    this.host.addEventListener("pointermove", this.onPointerMove);
    this.host.addEventListener("pointerup", this.onPointerUp);
    this.host.addEventListener("pointercancel", this.onPointerCancel);
    this.host.addEventListener("pointerleave", this.onPointerLeave);
    this.host.addEventListener("contextmenu", this.onContextMenu);
    this.host.addEventListener("wheel", this.onWheel, { passive: false });
    this.host.addEventListener("touchstart", this.onTouchStart, { passive: true });
    for (const type of ["gesturestart", "gesturechange"]) this.host.addEventListener(type, this.onGesture);
    const stopTapGuard = guardWorldTaps(window, this.host);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.reducedMotion = motion.matches;
    const onMotion = (event: MediaQueryListEvent) => {
      this.reducedMotion = event.matches;
    };
    motion.addEventListener("change", onMotion);
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.host.removeEventListener("pointerdown", this.onPointerDown);
      this.host.removeEventListener("pointermove", this.onPointerMove);
      this.host.removeEventListener("pointerup", this.onPointerUp);
      this.host.removeEventListener("pointercancel", this.onPointerCancel);
      this.host.removeEventListener("pointerleave", this.onPointerLeave);
      this.host.removeEventListener("contextmenu", this.onContextMenu);
      this.host.removeEventListener("wheel", this.onWheel);
      this.host.removeEventListener("touchstart", this.onTouchStart);
      for (const type of ["gesturestart", "gesturechange"]) this.host.removeEventListener(type, this.onGesture);
      stopTapGuard();
      motion.removeEventListener("change", onMotion);
    });
    this.scenery = new SceneryGrid(this.cameras.main.id);
    this.daylight = new DaylightLayer(this, (object) => this.keep(object));
    if (this.clockSource) this.daylight.setSource(this.clockSource);
    this.sunlight = new SunlightLayer(this, (object) => this.keep(object), this.wind);
    this.smoke = new ChimneySmoke(this, (object) => this.keep(object));
    this.loops = new AmbientAnims(this, (object) => this.keep(object));
    this.water = new WaterFilm(this, (object) => this.keep(object));
    this.life = new AmbientLife(this, (object) => this.keep(object), (x, y) => this.water.fishOpacity(x, y));
    this.anglers = new AnglerRig(this, (object) => this.keep(object));
    this.people = new PeopleLife(this, (object) => this.keep(object), STANDING);
    this.people.closeTo = (name) => this.isCloseTo(name);
    this.livestock = new Livestock(this, (object) => this.keep(object));
    this.rain = new RainLayer(this, (object) => this.keep(object));
    this.breath = new ColdBreath(this, (object) => this.keep(object));
    // Frost lies on open grass: where somebody could stand, and not a bed, a path or a roof.
    this.life.setGrass((x, y) => x >= 0 && y >= 0 && x < this.area.width * this.area.tile && y < this.area.height * this.area.tile && footClear(this.grid, { x, y }) && this.surfaceAt(x, y) === "grass");
    this.walkers = new NpcWalkers(new Map<string, AreaSpecForRoutines>(this.specs), STANDING);
    this.walkers.setHourLength(STACKACRES_HOUR_MS);
    this.walkers.shelvesBare = this.shelvesBare;
    this.walkers.setGreenhouse(this.greenhouse);
    this.walkers.setRainyDays(this.rainyDays);
    this.walkers.setRevival(this.revival);
    this.walkers.supplied = () => this.callbacks.talkSituation("").community;
    this.walkers.chaptersOf = (name) => this.callbacks.storyChapters(name);
    this.walkers.visitorOn = (day) => this.callbacks.visitorOn(day);
    this.speech = new SpeechBubbles(this.host, (p) => this.mapToCss(p));
    this.choices = new TownChoices((open) => this.callbacks.onTownChoices(open));
    this.landmarks = new LandmarkLabel(this.host, (p) => this.mapToCss(p), () => this.reducedMotion);
    this.busRig = new SupplyBusRig(this, (object) => this.keep(object));
    this.hand = new HandRig(this, (object) => this.keep(object));
    this.hand.setHired(this.handHired, "");
    this.gates = new GatePointers(
      this.host,
      (p) => this.mapToCss(p),
      (to) => this.walkToGate(to),
      () => this.reducedMotion,
    );
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.speech.clear();
      this.choices.close();
      this.gates.clear();
      this.citySigns.clear();
      this.landmarks.hide();
      // The cast meter is a DOM node on the React-owned host, which outlives the canvas.
      this.cast?.meter?.root.remove();
    });
    this.drops = new ChunkDrops(
      this,
      (object) => this.keep(object),
      () => ({
        feet: { x: this.player.x, y: this.player.y },
        middle: { x: this.player.x, y: this.player.y - PIECES_LAND_ABOVE_FEET },
        depth: this.player.depth,
      }),
      (_kind, last) => {
        piecesSound();
        if (last) this.squashFarmer(1.07, 0.91, 90);
        else this.squashFarmer(1.03, 0.97, 50);
      },
    );
    // Registered once, here: building an animation mid-play blanks the sprite for a frame.
    this.buildCastAnims();
    this.enterArea("homestead", HOMESTEAD_PORCH);
    this.booted = true;
    if (this.pendingSheet !== undefined) this.setFarmerSheet(this.pendingSheet);
    this.callbacks.onReady();
  }

  update(time: number, delta: number): void {
    // Still false when the map's files never came: the page is offering to try again.
    if (!this.booted) return;
    this.marketOwnerClock += delta;
    if (this.marketOwnerClock > 1000) {
      this.marketOwnerClock = 0;
      this.syncMarketOwner();
    }
    if (this.travelling) {
      // Nothing to walk: the farmer is between two places.
    } else if (this.stick) this.walkByStick(delta);
    else if (this.path.length > 0) this.walk(delta);
    if (this.areaName === "homestead") this.hand.update(time, delta, this.grid, this.pos, this.reducedMotion, this.soil);
    if (this.charging !== null) this.updateCharge(time);
    if (this.sprinklerKind !== null) this.updateSprinklerPreview();
    if (this.placement) this.updatePlacement();
    if (this.useDown && this.charging === null) {
      if (this.hover) this.strokeAimed();
      else if (this.isWalking()) this.useSquare(true);
    }
    this.checkNearWater();
    this.showFeedingWater(time);
    this.checkFront();
    this.updateHover(time);
    if (this.shake.ms > 0) this.shake.ms = Math.max(0, this.shake.ms - delta);
    if (this.areaName === "city" && this.touch && this.fitZoom > 1 && !this.travelling && !this.cast
      && !this.zoomedByPlayer && this.touches.size === 0 && this.cityBudget.shouldReduce(this.game.loop.rawDelta)) {
      this.setZoom(this.callbacks.onCityScale(this.fitZoom - 1));
    }
    if (this.binocularCentre && this.binocularLook) {
      const step = Math.min(delta, 50) * 0.19;
      this.panBinoculars(this.binocularLook.x * step, this.binocularLook.y * step);
    }
    this.easeCamera(delta);
    this.easeHeadroom(delta);
    this.placeCamera();
    this.stepCast(delta);
    // Trees stand still: the baked shadows can't lean with a crown. `this.wind.update` brings the sway back.
    this.warmPlaces(time);
    this.regrowNodes(time);
    if (!this.reducedMotion) for (const fall of this.falls) fall.tilePositionY -= (delta / 1000) * FALL_SPEED / fall.tileScaleY;
    const cityView = this.areaName === "city" ? this.cityView : undefined;
    this.smoke.update(time, this.reducedMotion, cityView, smokeRate(this.sky, this.season));
    this.loops.update(time, delta, this.daylight.hour(), this.reducedMotion, () => [this.pos, ...this.peopleOnFoot()], cityView,
      this.pos, tag => tag === "mall" || tag === "bakery" || this.canEnter(tag), this.daylight.sunHour());
    this.drops.update(time, delta);
    this.daylight.update(time, this.reducedMotion, () => [this.pos, ...this.peopleOnFoot(), ...this.piecesStanding()], cityView);
    if (!this.reducedMotion) {
      this.turnDecor(this.movingDecor, time);
      this.turnDecor(this.dressingMoving, time);
    }
    this.sunlight.update(time, this.daylight.sunHour(), this.reducedMotion, this.cameras.main.worldView, this.daylight.rainLevel());
    if (!this.area.indoor) this.life.update(time, this.daylight.sunHour(), this.reducedMotion, this.cameras.main.worldView, this.areaName === "empire" ? this.grid : undefined, { rainy: this.rainy, sky: this.sky, season: this.season });
    this.water.update(time, this.reducedMotion, this.cityView);
    // What he really covered since the last frame, in px a second: the animals go by this. A jump is not a dash.
    const covered = Math.hypot(this.pos.x - this.farmerWas.x, this.pos.y - this.farmerWas.y);
    this.farmerWas = { x: this.pos.x, y: this.pos.y };
    const speed = delta > 0 && covered < 40 ? (covered * 1000) / delta : 0;
    this.updateLivestock(time, delta, speed);
    this.hunt?.update(time, delta, this.pos, speed, this.daylight.hour(), this.reducedMotion);
    if (this.areaName === "thicket" && !this.hunt && !this.travelling) {
      this.woods.update(this.grid, this.pos, time, delta, speed, this.farmNow(), this.daylight.hour(), this.rainy, this.reducedMotion, this.callbacks.woodsWeapon(), this.binocularCentre !== null);
    }
    // Only one thing lies at a time. Yesterday's snow outlasts everything; otherwise a frosty morning shows its frost,
    // and failing that whatever yesterday's rain left.
    const left = this.puddlesLeft();
    const leftAs = lyingAfter(this.skyBefore) ?? "puddle";
    const rime = left > 0 && leftAs === "drift" ? 0 : frostLying(this.sky, this.daylight.sunHour());
    this.rain.update(time, delta, this.cameras.main.worldView, this.reducedMotion, rime > 0 ? rime : left, rime > 0 ? "rime" : leftAs);
    const cold = !this.area.indoor && !this.reducedMotion && breathShows(this.sky);
    this.breath.update(time, cold, cold ? this.breathers() : []);
    this.walkers.update(
      time,
      delta,
      this.routineDay(),
      this.routineHour(),
      this.areaName,
      { x: this.pos.x, y: this.pos.y, walking: this.isWalking() },
      this.npcSprites,
      this.reducedMotion,
      this.pending?.kind === "npc" ? this.pending.name : null,
      (name) => {
        this.people.emote(name, greeting(this.isCloseTo(name), this.daylight.hour(), this.hasNews(name)), time, this.player);
      },
      (name, partner, text, ms) => {
        const node = this.npcSprites.get(name);
        if (node) this.speech.say(name, partner, text, ms, time, () => (node.sprite.visible ? { x: node.sprite.x, y: node.sprite.y } : null));
      },
      cityView,
      this.livestock.petBodies(),
    );
    this.anglers.update(time, this.walkers.anglers(), this.reducedMotion);
    this.speech.update(time);
    this.landmarks.update(time);
    if (cityView) this.citySigns.update(
      p => this.mapToCss(p), this.hostSize?.width ?? this.host.clientWidth,
      this.hostSize?.height ?? this.host.clientHeight, this.canEnter("gym"), this.canEnter("grocery"),
      this.ownedHomes, this.revival.shelter >= 1, this.boothBuilt,
    );
    this.updateTownChoices(time);
    this.drawArrivals(time);
    this.announceVisitor(time);
    this.callAnimalsIn(time);
    if (this.areaName === "city" && time - this.dressCheckedAt > 1000) {
      this.dressCheckedAt = time;
      if (this.dressSquare()) this.applyGates();
      this.welcomeToGathering();
    }
    this.updateSupplyBus();
    this.updateGatePointers();
    // A cast holds its poses as still frames (the rod out, a fish held up), so
    // it counts as busy: the idle fidget would otherwise take him over mid-cast.
    this.people.update(
      time,
      { sprite: this.player, x: this.pos.x, y: this.pos.y, facing: this.facing, walking: this.isWalking() || this.cast !== null },
      this.daylight.hour(),
      this.reducedMotion,
    );
    this.seeThrough.update(this.pos, delta, this.reducedMotion);
    if (this.worksite) {
      const workers = this.worksite.update(delta, this.reducedMotion);
      for (const { tile, chair } of this.checkoutChairs) {
        chair.setVisible(!workers.some(w => w.atTill && sameTile(w.tile, tile)));
      }
    }
    this.updateRestaurant(time, delta);
    this.storeSpeaker(time);
    if (!cityView && !this.reducedMotion && this.millRunning) {
      for (const { spec, image } of this.propImages) {
        if (spec.frame === "windmillBlades") image.rotation += delta * 0.004;
      }
    }
  }

  setRevival(stages: RevivalStages): void {
    if (INSTITUTION_IDS.every((id) => stages[id] === this.revival[id])) return;
    this.revival = stages;
    this.walkers?.setRevival(stages);
    if (this.booted && this.areaName === "city") this.applyGates();
  }

  private ownedHomes = new Set<string>();

  setCityHomes(homes: readonly string[] | undefined): void {
    this.ownedHomes = new Set(homes);
  }

  private revival: RevivalStages = FRESH_REVIVAL;

  setRainyDays(days: readonly number[]): void {
    this.rainyDays = days;
    this.walkers?.setRainyDays(days);
  }

  private rainyDays: readonly number[] = [];

  setRainy(rainy: boolean): void {
    if (rainy === this.rainy) return;
    this.rainy = rainy;
    // Asleep, the night passes behind a dark screen: the farmer wakes to the day's weather, already there.
    this.daylight?.setRainy(rainy, this.asleep);
    setAmbienceRain(this.fallingNow(), this.season);
    if (!this.booted) return;
    if (this.asleep) this.buildRain();
    else this.rain.setFall(this.fallNow());
  }

  setMillRunning(running: boolean): void {
    this.millRunning = running;
  }

  private reflectable(): ReflectSource[] {
    const out: ReflectSource[] = [];
    for (const entry of this.propImages) {
      if (entry.stump || entry.spec.flat || !entry.image.visible) continue;
      for (const image of [entry.image, entry.canopy]) {
        if (!image) continue;
        out.push({
          texture: image.texture.key,
          frame: image.frame.name,
          x: image.x,
          y: image.y,
          scale: image.scaleX,
          foot: entry.spec.y,
        });
      }
    }
    return out;
  }

  private walkRound = new WalkRound();

  /** Everybody and everything on the move he could bump into from where he is. */
  private bodiesNear(at: Point): Body[] {
    const people = [...this.peopleOnFoot(), ...(this.worksite?.people() ?? []), ...(this.restaurantCrew?.people() ?? [])];
    if (this.hand.drawn) people.push(this.hand.position);
    return [
      ...people.map((p) => ({ ...p, ...PERSON })),
      ...this.loops.cars(),
      ...this.busRig.bodies(),
      ...this.livestock.petBodies(),
    ].filter((body) => Math.abs(body.x - at.x) < body.rx + 24 && Math.abs(body.y - at.y) < body.ry + 24);
  }

  private canStandAt(from: Point): (p: Point) => boolean {
    const tight = !footClear(this.grid, from);
    return (p) => footClear(this.grid, p) || (tight && lineClear(this.grid, p, p));
  }

  /** How much of yesterday's rain is still lying about. A day runs from one waking to the next. */
  private puddlesLeft(): number {
    const hour = this.daylight.hour();
    const today = this.routineDay() - (hour < WAKE_HOUR ? 1 : 0);
    // Today's own rain or snow is the rain layer's to lay. This is only what yesterday left.
    return puddlesStanding(false, this.rainyDays.includes(today - 1), hour, WAKE_HOUR);
  }

  /** The day's sky and season as one word, such as `storm:2`: what the forecast calls today, for the map to show. */
  setSky(key: string): void {
    const { sky, season, before } = readSkyKey(key);
    this.skyBefore = before;
    if (sky === this.sky && season === this.season) return;
    this.sky = sky;
    this.season = season;
    this.daylight?.setSky(sky, season, this.asleep || !this.booted);
    this.sunlight?.setSkyStrength(sunStrength(sky, season));
    setAmbienceRain(this.fallingNow(), this.season);
    if (!this.booted) return;
    if (this.asleep) this.buildRain();
    else this.rain.setFall(this.fallNow());
  }

  private sky: Sky = "fair";
  private season = 0;
  /** Yesterday's sky, for whether it is puddles or drifts still lying this morning. */
  private skyBefore: Sky = "fair";

  /** What is falling just now. The server says whether it is a wet day; the forecast says what kind. */
  private fallNow(): Fall | null {
    return this.rainy ? (fallOf(this.sky) ?? RAIN_FALL) : null;
  }

  /** The same for the ear. */
  private fallingNow(): false | "rain" | "storm" | "snow" {
    if (!this.rainy) return false;
    return this.sky === "storm" || this.sky === "snow" ? this.sky : "rain";
  }

  private buildRain(): void {
    const { width, height, tile, indoor, ambient } = this.area;
    this.rain.build(this.fallNow(), indoor, width * tile, height * tile, new Set(ambient.pond.map(([tx, ty]) => `${tx},${ty}`)), tile, (tx, ty, lying) => {
      // Rain stands on bare earth and paving that somebody could walk on, never in a bed or under a wall. Snow gathers
      // on grass as well, and frost whitens only the grass.
      const at = { x: (tx + 0.5) * tile, y: (ty + 0.5) * tile };
      if (tx < 0 || ty < 0 || tx >= width || ty >= height || !footClear(this.grid, at) || hasSoilTile(this.soilMap, tx, ty)) return false;
      const surface = this.surfaceAt(at.x, at.y);
      if (lying === "rime") return surface === "grass";
      return surface === "dirt" || surface === "stone" || (lying === "drift" && surface === "grass");
    });
  }

  /** What the player built or set down that stands tall enough to hide a wall behind it. */
  private piecesStanding(): Cover[] {
    const pieces: Cover[] = [];
    for (const { image, baseY } of this.standing) {
      if (baseY > 0) pieces.push({ x: image.x, y: baseY, halfWidth: image.displayWidth / 2, height: image.displayHeight });
    }
    const greenhouse = this.propImages.find(({ spec }) => spec.tag === GREENHOUSE.tag);
    if (greenhouse) {
      const { spec } = greenhouse;
      pieces.push({ x: spec.x - spec.ax + spec.w / 2, y: spec.y, halfWidth: spec.w / 2, height: spec.h });
    }
    return pieces;
  }

  /** Whoever is in view and so might be seen breathing on a cold day. */
  private breathers(): Breather[] {
    const view = this.cameras.main.worldView;
    const side = (facingLeft: boolean, facingRight: boolean) => (facingLeft ? -1 : facingRight ? 1 : 0);
    const out: Breather[] = [];
    if (this.player.visible) out.push({ key: "farmer", x: this.pos.x, y: this.pos.y, side: side(this.facing === "left", this.facing === "right") });
    for (const [name, { sprite }] of this.npcSprites) {
      if (!sprite.visible || !view.contains(sprite.x, sprite.y)) continue;
      // Which way a townsperson faces is not kept here, so theirs rises straight up.
      out.push({ key: name, x: sprite.x, y: sprite.depth, side: 0 });
    }
    return out;
  }

  private peopleOnFoot(): Point[] {
    const on: Point[] = [];
    // They stand at their depth: someone sitting is drawn lifted onto the bench.
    for (const { sprite } of this.npcSprites.values()) if (sprite.visible) on.push({ x: sprite.x, y: sprite.depth });
    return on;
  }

  private walk(delta: number): void {
    const from = this.pos;
    const next = this.path[0];
    const goal = this.path[this.path.length - 1];
    if (Math.hypot(next.x - from.x, next.y - from.y) > 0.01) this.facing = this.headingFor(next.x - from.x, next.y - from.y);
    const pace = WALK_SPEED * this.huntPace();
    const { at: ahead, path } = advance(from, this.path, (pace * delta) / 1000);
    const bodies = this.bodiesNear(from);
    const at = this.walkRound.step(from, ahead, bodies, this.canStandAt(from), delta);
    const turned = at !== ahead;
    if (turned && at !== from) this.facing = this.headingFor(at.x - from.x, at.y - from.y);
    this.playWalk(pace);
    this.path = path;
    this.setPlayerAt(at);
    if (this.takeExit(at, goal)) return;
    if (turned) {
      const mapW = this.area.width * this.area.tile;
      const intoDoor = this.area.exits.some((door) => inDoorway(door, goal, mapW));
      this.path = this.walkRound.onward(at, path.length > 0 ? path : [goal], bodies, intoDoor);
      if (this.path.length > 0 && !lineClear(this.grid, at, this.path[0])) this.path = findPath(this.grid, at, goal);
    }
    if (this.path.length === 0) this.arrive();
  }

  private walkByStick(delta: number): void {
    const stick = this.stick!;
    if (this.path.length > 0 || this.pending) {
      this.path = [];
      this.pending = null;
      this.clearMarker();
    }
    const speed = WALK_SPEED * this.huntPace() * Math.hypot(stick.x, stick.y);
    // A slow phone still walks at full speed, but a long stall (a tab coming back) isn't one big lurch.
    const ahead = steer(this.grid, this.pos, stick, (speed * Math.min(delta, 100)) / 1000);
    const at = this.walkRound.step(this.pos, ahead, this.bodiesNear(this.pos), this.canStandAt(this.pos), delta);
    this.facing = this.headingFor(stick.x, stick.y);
    if (Math.hypot(at.x - this.pos.x, at.y - this.pos.y) > 0.001) {
      this.playWalk(speed);
      const before = this.buildGhost ? this.farmerTile() : null;
      this.setPlayerAt(at);
      if (this.buildGhost && before) {
        const now = this.farmerTile()!;
        if (now.tx !== before.tx || now.ty !== before.ty) {
          const { h } = EMPIRE_BUILDINGS[this.buildGhost.kind];
          this.callbacks.onBuildTap({ tx: now.tx, ty: now.ty - Math.ceil(h / 2) - 1 });
        }
      }
      this.stickWalking = true;
      this.takeExit(at);
      return;
    }
    if (!this.acting && (this.stickWalking || this.player.frame.name !== STANDING[this.facing])) this.stand();
    this.stickWalking = false;
  }

  private playWalk(speed: number): void {
    if (this.acting) return;
    const key = `walk_${this.facing}`;
    const timeScale = speed / WALK_TIMED_FOR;
    const current = this.player.anims.currentAnim;
    if (current?.key !== key || !this.player.anims.isPlaying) {
      // Carries on from the same point in the stride: restarting at frame one hitches on every turn.
      const turning = current?.key.startsWith("walk_") && this.player.anims.isPlaying;
      const localFrame = turning && current && this.player.anims.currentFrame
        ? current.frames.indexOf(this.player.anims.currentFrame)
        : -1;
      const startFrame = Math.max(0, localFrame);
      this.player.off(Phaser.Animations.Events.ANIMATION_COMPLETE, this.onActionDone);
      this.player.play({ key, repeat: -1, timeScale, startFrame });
    } else {
      this.player.anims.timeScale = timeScale;
    }
  }

  /** `goal` is where he is headed. A walk that only brushes past a door doesn't go in. */
  private takeExit(at: Point, goal = at): boolean {
    if (this.travelling || this.buildGhost) return false;
    const mapW = this.area.width * this.area.tile;
    const through = (door: AreaExit) => inDoorway(door, at, mapW) && inDoorway(door, goal, mapW);
    // The bakery shares the restaurant map. Its city step is 24px below the animated door.
    const bakery = this.areaName === "city" && this.area.arrivals?.bakery;
    if (bakery) {
      const door = { x: bakery.x - 16, y: bakery.y - 24, w: 32, h: 12 };
      if (inDoorway(door, at, mapW) && inDoorway(door, goal, mapW)) {
        this.path = [];
        this.pending = null;
        this.callbacks.onRestaurantTap("bakery");
        return true;
      }
    }
    const exit = this.area.exits.find((e) => through(e) && this.canEnter(e.to));
    if (!exit) return false;
    this.path = [];
    this.pending = null;
    this.travelTo(exit.to, exit.spawn);
    return true;
  }

  // Resolve city coordinates after loading the destination. Indoor maps
  // only own the room side of a doorway.
  private arrivalPoint(to: TopdownArea, fallback: Point): Point {
    if (this.areaName === "workshop" && to === "homestead") {
      const building = this.empireBuildings.find(b => b.id === this.workshopId && b.kind === "woodshed");
      const door = building && doorTile(building.kind, building.tx, building.ty);
      if (!door) return this.specs.get("homestead")!.spawn;
      return tileCentre({ mx: door.tx, my: door.ty }, SOIL_TILE);
    }
    if (to !== "city") return fallback;
    const from = this.area.ground === "bakery" ? "bakery" : this.areaName;
    return this.specs.get(to)?.arrivals?.[from] ?? fallback;
  }

  private warmPlaces(now: number): void {
    if (this.travelling || !this.booted) return;
    const here = LOADS_WITH[this.areaName];
    const nearest = new Map<TopdownArea, number>();
    for (const exit of this.area.exits) {
      const place = LOADS_WITH[exit.to];
      if (place === here) continue;
      const d = Math.hypot(exit.x + exit.w / 2 - this.pos.x, exit.y + exit.h / 2 - this.pos.y);
      nearest.set(place, Math.min(nearest.get(place) ?? Infinity, d));
    }
    for (const [place, d] of nearest) {
      if (d > WARM_GATE_REACH || this.placesLoaded.has(place) || this.placesLoading.has(place)) continue;
      if (now - (this.warmTriedAt.get(place) ?? Number.NEGATIVE_INFINITY) < WARM_RETRY_MS) continue;
      if (!this.canEnter(place)) continue;
      this.warmTriedAt.set(place, now);
      this.withArea(place, () => undefined);
    }
    for (const place of [...this.placesLoaded]) {
      if (place === "homestead" || place === here) continue;
      if ((nearest.get(place) ?? Infinity) > WARM_RELEASE_REACH) this.dropPlace(place);
    }
  }

  private travelTo(to: TopdownArea, spawn: Point): void {
    this.travelling = true;
    const moves = this.moves;
    if (!this.placesLoaded.has(LOADS_WITH[to])) this.stand();
    this.withArea(to, (ok) => {
      if (this.moves !== moves) {
        this.travelling = false;
        return;
      }
      if (ok) {
        this.crossTo(to, this.arrivalPoint(to, spawn));
        return;
      }
      this.path = [];
      this.pending = null;
      this.clearMarker();
      this.floatAt(this.mapToCss({ x: this.pos.x, y: this.pos.y - 40 }), `${AREA_NAMES[to]} didn't load. Try again`, "deny");
      // A beat before the gate answers again, so a stick held into it doesn't retry every frame.
      this.time.delayedCall(1500, () => (this.travelling = false));
    });
  }

  /** Grabs the outgoing view, builds the next place underneath and dissolves. If the grab never arrives (a hidden
   *  tab), the place still changes. */
  private crossTo(to: TopdownArea, spawn: Point): void {
    const leaving = this.area.indoor;
    if (leaving || this.specs.get(to)?.indoor) doorSound(leaving);
    let done = false;
    const go = (grab: HTMLImageElement | null): void => {
      if (done) return;
      done = true;
      this.enterArea(to, spawn);
      this.callbacks.onViewMoved();
      const bakery = to === "restaurant" && this.restaurant?.shift.venue === "bakery";
      this.callbacks.onPlaceEntered(bakery ? "The Bakery" : AREA_NAMES[to]);
      if (grab && !this.reducedMotion) this.dissolve(grab, leaving);
      else this.travelling = false;
    };
    if (this.reducedMotion) {
      go(null);
      return;
    }
    this.game.renderer.snapshot((grab) => go(grab instanceof HTMLImageElement ? grab : null), "image/jpeg", 0.85);
    this.time.delayedCall(250, () => go(null));
  }

  private dissolve(grab: HTMLImageElement, pullBack: boolean): void {
    const key = "travel-grab";
    if (this.textures.exists(key)) this.textures.remove(key);
    this.textures.addImage(key, grab);
    const cam = this.cameras.main;
    const veil = this.add.image(cam.width / 2, cam.height / 2, key).setScrollFactor(0).setDepth(TRAVEL_DEPTH);
    const end = pullBack ? 0.9 : 1.22;
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: TRAVEL_MS,
      ease: "Quad.easeOut",
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 0;
        // Phaser zooms about the camera's centre, so the veil is sized in the zoomed-away units to cover the view.
        const scale = 1 + (end - 1) * t;
        veil.setDisplaySize((cam.width / cam.zoom) * scale, (cam.height / cam.zoom) * scale).setAlpha(1 - t);
      },
      onComplete: () => {
        veil.destroy();
        this.travelling = false;
      },
    });
  }

  enterKitchen(state: RestaurantState): void {
    if (this.areaName !== "city" || this.travelling) return;
    this.setRestaurant(state);
    this.travelTo("restaurant", this.specs.get("restaurant")!.spawn);
  }

  private canEnter(area: TopdownArea): boolean {
    if (area === "grocery") return marketOpen(this.routineHour());
    if (area === "gym") return this.revival.gym >= GYM_STATIONS.bag.stage;
    return area !== "empire" || EMPIRE_ENABLED;
  }

  private headingFor(dx: number, dy: number): Dir {
    const horizontal: Dir = dx > 0 ? "right" : "left";
    const vertical: Dir = dy > 0 ? "down" : "up";
    if (this.facing === horizontal && Math.abs(dx) >= Math.abs(dy) * TURN_LEAN) return horizontal;
    if (this.facing === vertical && Math.abs(dy) >= Math.abs(dx) * TURN_LEAN) return vertical;
    return Math.abs(dx) > Math.abs(dy) ? horizontal : vertical;
  }

  private snap(v: number): number {
    return Math.round(v * this.zoom) / this.zoom;
  }

  private setPlayerAt(at: Point): void {
    this.pos = at;
    const x = this.snap(at.x);
    const y = this.snap(at.y);
    this.player.setPosition(x, y);
    this.carriedPiece?.setPosition(x, y - 33);
    if (this.player.depth !== y) this.player.setDepth(y);
    this.playerShadow.setPosition(x + 1, y + 1);
  }

  private arrivalLane: Phaser.GameObjects.Container | null = null;
  private homecoming: HomesteadShot | null = null;

  /** Borrow only the view. Leave the save, NPC routines, follow target and player zoom alone. */
  setHomecoming(shot: HomesteadShot | null): void {
    if (!this.booted) return;
    if ((this.homecoming === null) !== (shot === null)) {
      const cam = this.cameras.main;
      const mask = (object: Phaser.GameObjects.GameObject | null) => {
        if (!object) return;
        if (shot) object.cameraFilter |= cam.id;
        else object.cameraFilter &= ~cam.id;
      };
      mask(this.player);
      mask(this.playerShadow);
      mask(this.rayLetterArrow);
      for (const { sprite, shadow } of this.npcSprites.values()) {
        mask(sprite);
        mask(shadow);
      }
      if (shot) this.arrivalLane = homecomingLane(this);
      else {
        this.arrivalLane?.destroy();
        this.arrivalLane = null;
        cam.setZoom(this.zoom);
      }
    }
    this.homecoming = shot;
    this.placeCamera();
  }

  /** Centres the camera on the farmer, snapped to device pixels. Phaser's `startFollow` rounds camera and sprite apart
   *  in art pixels, so he jittered. */
  private placeCamera(): void {
    const cam = this.cameras.main;
    if (this.homecoming) {
      const { x, y, zoom } = this.homecoming;
      const scale = zoom * Math.min(cam.width / 640, cam.height / 360);
      cam.setZoom(scale).setScroll(x - cam.width / 2, y - cam.height / 2);
      this.cityView.setTo(x - 320 / zoom, y - 180 / zoom, 640 / zoom, 360 / zoom);
      this.scenery.update(this.cityView);
      return;
    }
    if (this.binocularCentre) {
      const zoom = this.zoom * 1.4;
      const width = cam.width / zoom;
      const height = cam.height / zoom;
      const at = clampCentre(this.binocularCentre, width, height, this.area.width * this.area.tile, this.area.height * this.area.tile);
      this.binocularCentre = at;
      this.cityView.setTo(at.x - width / 2, at.y - height / 2, width, height);
      this.scenery.update(this.cityView);
      if (cam.zoom !== zoom) cam.setZoom(zoom);
      cam.setScroll(at.x - cam.width / 2, at.y - cam.height / 2);
      return;
    }
    if (cam.zoom !== this.zoom) cam.setZoom(this.zoom);
    const viewW = cam.width / this.zoom;
    const viewH = cam.height / this.zoom;
    const mapW = this.area.width * this.area.tile;
    const mapH = this.area.height * this.area.tile;
    const wanted = this.cast && this.castCentreY !== null
      ? { x: this.pos.x, y: this.castCentreY } : this.following ? this.pos : this.centre;
    const room = this.snap(this.headroom);
    const clamped = clampCentre({ x: this.snap(wanted.x), y: this.snap(wanted.y) + room }, viewW, viewH, mapW, mapH + room);
    const at = { x: clamped.x, y: this.area.indoor ? this.roomCentre(wanted.y) : clamped.y - room };
    if (this.following) this.centre = at;
    const kick = this.shake.ms > 0 ? (Math.round(this.shake.ms / 40) % 2 === 0 ? this.shake.left : -this.shake.left) : 0;
    const left = cameraEdge(at.x + kick, cam.width, this.zoom);
    const top = cameraEdge(at.y, cam.height, this.zoom);
    // Phaser zooms about the camera's centre, so scroll is the left edge shifted by the zoomed-away margin. worldView
    // is still last frame's here.
    this.cityView.setTo(left, top, viewW, viewH);
    this.scenery.update(this.cityView);
    cam.setScroll(left + viewW / 2 - cam.width / 2, top + viewH / 2 - cam.height / 2);
  }

  private groundKey(): string {
    return `ground:${this.areaName}:${this.area.ground ?? this.waterFrame % this.area.frames}`;
  }

  private queueAreaArt(area: TopdownArea, spec: AreaSpec): void {
    for (const { key, file, atlas } of areaArt(area, spec)) {
      if (atlas) this.load.atlas(key, `${file}.png`, `${file}.json`);
      else this.load.image(key, `${file}.png`);
    }
  }

  private placeTextures(place: TopdownArea): string[] {
    const keys = [...(PLACE_CHARACTERS[place] ?? [])];
    for (const area of AREAS) {
      if (LOADS_WITH[area] === place) keys.push(...areaArt(area, this.cache.json.get(`area:${area}`) as AreaSpec).map((art) => art.key));
    }
    return keys;
  }

  private withArea(area: TopdownArea, then: (ok: boolean) => void): void {
    const place = LOADS_WITH[area];
    if (this.placesLoaded.has(place)) {
      then(true);
      return;
    }
    const waiting = this.placesLoading.get(place);
    if (waiting) {
      waiting.push(then);
      return;
    }
    this.placesLoading.set(place, [then]);
    for (const each of AREAS) if (LOADS_WITH[each] === place) this.queueAreaArt(each, this.cache.json.get(`area:${each}`) as AreaSpec);
    for (const name of PLACE_CHARACTERS[place] ?? []) {
      this.load.aseprite(name, `${ASSETS}/characters/${name}.png`, `${ASSETS}/characters/${name}.json`);
    }
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      const ok = this.placeTextures(place).every((key) => this.textures.exists(key));
      if (ok) this.placesLoaded.add(place);
      else this.dropPlace(place);
      const waiters = this.placesLoading.get(place) ?? [];
      this.placesLoading.delete(place);
      for (const waiter of waiters) waiter(ok);
    });
    this.load.start();
  }

  private dropPlace(place: TopdownArea): void {
    // The reflections drawn for a place's water are made here, not loaded, so the list below does not hold them.
    for (const area of AREAS) if (LOADS_WITH[area] === place) this.water.release(`water:${area}`);
    this.placesLoaded.delete(place);
    // Not a sheet somebody on screen is drawn from: a friend visiting the farm has theirs loaded here.
    const drawn = (key: string) => this.npcSprites.has(key);
    for (const key of this.placeTextures(place)) if (this.textures.exists(key) && !drawn(key)) this.textures.remove(key);
    for (const name of PLACE_CHARACTERS[place] ?? []) if (!drawn(name)) this.cache.json.remove(name);
  }

  private enterArea(name: TopdownArea, spawn: Point): void {
    this.moves += 1;
    this.frontDirty = true;
    this.frontMark = null;
    this.frontTarget = null;
    // Drop the cast here: a rebuild destroys its bobber and line, and would leave the input lock on forever.
    if (this.cast) {
      this.cast.timer?.remove();
      this.cast.drips?.remove();
      this.cast.meter?.root.remove();
      // The float bobs on a tween that repeats for ever; the layer's destroy does not stop it.
      this.tweens.killTweensOf(this.cast.bobber);
      this.callbacks.onChoosingGear(null);
      this.cast = null;
      this.host.classList.remove("is-casting");
      this.stopCastSounds();
      this.callbacks.onInputLocked(false);
    }
    this.acting = false;
    this.mirror = null;
    this.headroom = 0;
    for (const object of [...this.layer]) object.destroy();
    this.layer.clear();
    this.feedingWater = null;
    this.animated = [];
    this.falls = [];
    this.propImages = [];
    this.checkoutChairs = [];
    this.scenery.clear();
    for (const tween of this.growing.values()) tween.stop();
    this.growing.clear();
    this.landKinds.clear();
    this.swing = null;
    this.holding.clear();
    this.swungAt.clear();
    this.drops.clear();
    this.wind.clear();
    this.people.clear();
    this.livestock.clear();
    this.awaySpots.clear();
    // Walking out of the woods is the end of the hunt. Its drawings went with the area's.
    if (this.hunt || this.woods.active) {
      this.hunt = null;
      this.life.setWildlifeShown(true);
      this.callbacks.onHuntLeft();
    }
    this.woods.leave();
    this.binocularCentre = null;
    this.binocularLook = null;
    this.waterTiles = new Set();
    this.npcSprites.clear();
    this.arrivalsPending.length = 0;
    this.walkers.clear();
    this.walkRound.reset();
    this.speech.clear();
    this.choices.close();
    this.gates.clear();
    this.citySigns.clear();
    this.landmarks.hide();
    this.anglers.reset();
    if (Object.hasOwn(TopdownScene.GATE_LABELS, name)) this.gates.markSeen(name);
    this.stopWorksiteDemo();
    this.closeRestaurant();
    this.soilImages.clear();
    for (const image of this.fenceImages) image.destroy();
    this.fenceImages = [];
    for (const image of this.sprinklerImages) image.destroy();
    this.sprinklerImages = [];
    for (const image of this.pathImages) image.destroy();
    this.pathImages = [];
    this.clearPlacement();
    for (const image of this.guardDogImages) image.destroy();
    this.guardDogImages = [];
    this.clearBuildings();
    for (const object of this.ghostObjects) object.destroy();
    this.ghostObjects = [];
    this.carriedPiece = null;
    for (const object of this.greenhouseGhostObjects) object.destroy();
    this.greenhouseGhostObjects = [];
    this.acreOutline?.destroy();
    this.acreOutline = null;
    for (const object of this.groceryObjects) object.destroy();
    this.groceryObjects = [];
    for (const object of this.restaurantObjects) object.destroy();
    this.restaurantObjects = [];
    for (const object of this.houseObjects) object.destroy();
    this.houseObjects = [];
    this.wetTiles.clear();
    this.unitNodes.clear();
    this.marker = null;

    if (this.touch && (this.areaName === "city") !== (name === "city")) {
      this.cityBudget.reset();
      this.fitZoom = this.callbacks.onCityScale(name === "city" ? Infinity : null);
    }
    this.areaName = name;
    setAmbienceRoom(roomOf(name));
    setStackAcresMusicRoomGain(roomMusicGain(roomOf(name)));
    this.area = this.specs.get(name)!;
    // Before any tree is built: each canopy hands the sun its top as it is made.
    this.sunlight.build(this.area.width * this.area.tile, this.area.height * this.area.tile, this.area.indoor, AREA_RAYS[name] ?? 1);

    if (!this.area.indoor) {
      const w = this.area.width * this.area.tile;
      const h = this.area.height * this.area.tile;
      const shrink = this.game.renderer.type === Phaser.WEBGL ? FOREST_SHRINK : 1;
      this.keep(
        this.add
          .tileSprite(-BEYOND, -BEYOND, (w + BEYOND * 2) / shrink, (h + BEYOND * 2) / shrink, "forest")
          .setOrigin(0, 0)
          .setScale(shrink)
          .setTileScale(FOREST_SCALE / shrink)
          .setDepth(-20),
      );
    }
    // The ground picture is 32px per tile and the map 16 units per tile, so size it to the map.
    this.ground = this.keep(
      this.add
        .image(0, 0, this.groundKey())
        .setOrigin(0, 0)
        .setDepth(-10)
        .setDisplaySize(this.area.width * this.area.tile, this.area.height * this.area.tile),
    );
    const timber = name === "empire" ? FAR_FIELD_TIMBER.flatMap((tree): PropSpec[] => {
      const template = this.landTemplate(tree);
      return template ? [{ ...template, x: tree.x, y: tree.y, tag: `tree:${tree.id}`, blocks: [[tree.tx, tree.ty]] }] : [];
    }) : [];
    for (const rawSpec of [...this.area.props, ...timber]) {
      const naturalTreeId = name === "homestead" ? treeNodeIdForProp(rawSpec) : null;
      const spec = naturalTreeId && !rawSpec.tag ? { ...rawSpec, tag: `tree:${naturalTreeId}` } : rawSpec;
      const image = this.keep(
        this.add
          .image(spec.x - spec.ax, spec.y - spec.ay, spec.atlas ?? `props:${name}`, spec.frame)
          .setOrigin(0, 0)
          .setScale(spec.scale)
          .setDepth(spec.flat ? -5 : spec.y),
      );
      let canopy: Phaser.GameObjects.Image | undefined;
      if (spec.checkout) {
        // A vacant lane shows the chair behind the counter. Occupied lanes
        // keep the entire register and bag in front of the clerk.
        image.setFrame(`${spec.frame}-counter`);
        const chair = this.keep(this.add.image(image.x, image.y, image.texture.key, `${spec.frame}-chair`)
          .setOrigin(0, 0).setScale(spec.scale).setDepth(spec.y - this.area.tile));
        this.checkoutChairs.push({ tile: spec.checkout, chair });
      }
      const cut = this.cutBuilding(spec, image);
      if (spec.frames.length > 1) this.animated.push({ sprite: image, frames: spec.frames });
      if (spec.sway) {
        canopy = this.keep(
          this.add.image(image.x, image.y, `props:${name}`, spec.sway.frame).setOrigin(0, 0).setScale(spec.scale).setDepth(spec.y + 0.5),
        );
        this.wind.add(canopy, spec.x, spec.y, spec.sway.amp, spec.sway.rustle);
        // Interleaving hundreds of ADD copies with normal props flushes WebGL at every switch.
        if (name !== "city" || !this.touch) {
          const lit = this.sunlight.lightCanopy(canopy, spec.x, spec.y, spec.sway.amp, spec.sway.rustle);
          if (lit && !this.area.indoor) this.scenery.add(lit);
        }
      } else if (spec.passable && !spec.flat) {
        this.wind.add(image, spec.x, spec.y, 0, true);
      }
      if (name === "city") this.citySigns.add(this.host, spec, this.area.exits, () => image.visible && image.alpha > 0.9);
      if (spec.falls) {
        this.falls.push(
          this.keep(
            this.add
              .tileSprite(image.x, image.y + spec.falls.top, spec.w, spec.falls.height, "waterfall")
              .setOrigin(0, 0)
              .setTileScale(spec.scale)
              .setDepth(spec.y + 0.25),
          ),
        );
      }
      const treeShade = spec.tag?.startsWith("tree:far-")
        ? this.keep(this.add.ellipse(spec.x + 2, spec.y, spec.w * 0.76, 8, 0x183722, 0.28).setDepth(-1))
        : undefined;
      this.propImages.push({ spec, image, canopy, treeShade, extras: cut?.extras, strips: cut?.strips });
      if (gatherKindOfTag(spec.tag) === "forage") {
        const stump = this.keep(this.add.image(spec.x, spec.y, PICKED_ART.texture).setOrigin(0.5, 1).setDepth(spec.y).setVisible(false));
        this.propImages.push({
          spec: { ...spec, w: stump.width, h: stump.height, ax: stump.width / 2, ay: stump.height, blocks: [], sway: undefined },
          image: stump,
          stump: true,
        });
      }
    }
    if (name === "city") this.drawBooth();
    this.buildLandObstacles();
    this.placeGreenhouse();
    this.drawGreenhouseGhost();
    this.drawOfferedAcre();
    this.trackSeeThrough();
    if (name === "city") this.applyGates();
    this.groundUnderfoot.clear();
    const spawnNpc = (name: string, x: number, y: number, driven: boolean) => this.spawnNpc(name, x, y, driven);
    for (const npc of this.area.npcs) if (!keepsRoutine(npc.name)) spawnNpc(npc.name, npc.x, npc.y, false);
    for (const name of this.walkers.names()) {
      if (!this.textures.exists(name)) continue;
      const pose = this.walkers.pose(name, this.routineDay(), this.routineHour(), this.reducedMotion);
      if (pose) spawnNpc(name, pose.x, pose.y, true);
    }

    if (name === "restaurant") {
      const desk = this.area.props.find(p => p.tag === "restaurant-desk");
      if (desk) spawnNpc(RESTAURANT_MANAGER, desk.x, desk.y - 24, false);
    }
    if (name === "generalstore") spawnNpc(GENERAL_STORE_CLERK, 216, 88, false);
    if (name === "grocery") {
      for (const who of MARKET_OWNER_NAMES) {
        if (this.textures.exists(who)) spawnNpc(who, MARKET_OWNER_SPOTS[who].x, MARKET_OWNER_SPOTS[who].y, false);
      }
      this.syncMarketOwner();
    }

    this.player = this.keep(this.add.sprite(spawn.x, spawn.y, this.farmerKey, STANDING[this.facing]).setOrigin(0.5, CHARACTER_ORIGIN_Y).setDepth(spawn.y));
    this.anims.createFromAseprite(this.farmerKey, undefined, this.player);
    this.player.on(Phaser.Animations.Events.ANIMATION_UPDATE, (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (anim.key.startsWith("water_") && frame.index === POUR_FRAME_INDEX) this.pour();
      // Phaser numbers frames from one. Launch each tool on its release pose.
      const run = this.cast;
      if (run?.phase !== "cast" || run.line) return;
      const net = run.gear === "net";
      const key = net ? `net_${run.side}` : castAnimKey("cast", run.side);
      const release = net ? NET_RELEASE_FRAME : CAST_RELEASE_FRAME;
      if (anim.key === key && frame.index === release + 1) this.throwGear(run);
    });
    this.bindFootsteps(this.player, true);
    this.playerShadow = this.keep(this.add.ellipse(spawn.x + 1, spawn.y + 1, 13, 4, 0x140c1c, 0.28).setDepth(-1).setSmoothness(SHADOW_SMOOTHNESS));
    this.setPlayerAt(spawn);
    this.resetCamera();
    this.breath.reset();
    this.daylight.setRainy(this.rainy, true);
    this.daylight.setSky(this.sky, this.season, true);
    this.sunlight.setSkyStrength(sunStrength(this.sky, this.season));
    const drawn = new Map(this.propImages.map(({ spec, image }) => [spec, image]));
    this.daylight.build(
      this.area.width * this.area.tile,
      this.area.height * this.area.tile,
      this.area.lights,
      this.area.indoor,
      `props:${name}`,
      this.area.props,
      (spec) => drawn.get(spec)?.alpha ?? 1,
      // A town's houses go to bed. Shops, the inn and the stations keep their lights, so nowhere with a door to go
      // in by looks shut, and the farmer's own house is lit for as long as the farmer is up.
      (building) => name === "city" && (building.tag?.startsWith("home:") ?? false),
    );
    this.smoke.build(this.area.emitters);
    this.buildRain();
    setAmbienceRain(this.fallingNow(), this.season);
    const furniture = name === "farmhouse" ? this.house.filter(isPlacedInHouse).map(({ kind, tx, ty }) => ({ kind, x: tx * this.area.tile, y: ty * this.area.tile })) : [];
    this.loops.build(this.area.ground === "bakery" ? "bakery" : name, this.propImages, furniture);
    this.life.build(this.area.ambient);
    // Once every prop has its final picture and anchor: the looping ones were just given theirs.
    if (!this.area.indoor) this.cullStillScenery();
    this.water.build(this.area, `water:${name}`, this.reflectable(), this.ground);

    if (name !== "city") this.applyGates();
    this.drawSoil();
    this.drawFences();
    this.drawSprinklers();
    this.drawPaths();
    // What stood in the last area went with it.
    this.dressed = null;
    this.dressingImages = [];
    this.dressingMoving = [];
    this.dressingLights = [];
    this.drawBuildings();
    if (this.dressSquare()) this.applyGates();
    this.drawGhost();
    this.drawGroceryGhost();
    this.drawRestaurantGhost();
    this.drawHouseGhost();
    this.drawRayLetter();
    if (name === "grocery" && !this.buildMode) this.openGrocery();
    if (name === "restaurant" && !this.buildMode) this.openRestaurant();
    this.drawUnits();
    const pond = this.area.ambient?.pond ?? [];
    this.waterTiles = new Set(pond.map(([tx, ty]) => tileKey(tx, ty)));
    this.castWater = fishingWater(name, this.area.tile, name === "thicket" ? [] : pond);
    this.signLanes.clear();
    if (name === "homestead") this.drawPets();
    else if (!this.area.indoor) this.livestock.spawnArea(this.area.animals ?? [], this.animalOpenAt);
    this.hand.build(name);
    for (const place of [...this.placesLoaded]) {
      if (place === "homestead" || place === LOADS_WITH[name]) continue;
      let near = Infinity;
      for (const exit of this.area.exits) {
        if (LOADS_WITH[exit.to] === place) near = Math.min(near, Math.hypot(exit.x + exit.w / 2 - spawn.x, exit.y + exit.h / 2 - spawn.y));
      }
      if (near > WARM_RELEASE_REACH) this.dropPlace(place);
    }
  }

  /** Outdoors a map holds one to two thousand pictures and the screen shows a hundred or so of them. */
  private cullStillScenery(): void {
    for (const { spec, image, canopy, treeShade, extras } of this.propImages) {
      const turns = image.originX !== 0 || image.originY !== 0 || spec.frame === "windmillBlades" || spec.frames.length > 1;
      this.scenery.add(image, turns);
      if (canopy) this.scenery.add(canopy);
      if (treeShade) this.scenery.add(treeShade);
      for (const strip of extras ?? []) this.scenery.add(strip, false);
    }
  }

  private trackSeeThrough(): void {
    this.seeThrough.track(
      this.area.indoor
        ? []
        : this.propImages
            .filter(({ stump, spec }) => !stump && !spec.flat)
            .map(({ spec, image, canopy, extras, strips }) => ({
              images: [image, ...(extras ?? []), ...(canopy ? [canopy] : [])],
              baseY: spec.y,
              strips: strips as readonly DepthStrip[] | undefined,
            }))
            .concat(this.standing.map(({ image, baseY }) => ({ images: [image], baseY, strips: undefined }))),
    );
  }

  private cutBuilding(spec: PropSpec, image: Phaser.GameObjects.Image): { extras: Phaser.GameObjects.Image[]; strips: DepthStrip[] } | undefined {
    if (this.area.indoor || spec.flat || spec.sway || spec.passable || spec.falls || spec.frames.length !== 1) return undefined;
    if (spec.blocks.length < 6 || spec.h < 32 || gatherKindOfTag(spec.tag) !== null) return undefined;
    const strips = depthStrips({
      left: image.x,
      right: image.x + image.displayWidth,
      baseY: spec.y,
      blocks: spec.blocks,
      tile: this.area.tile,
      backY: image.y,
    });
    if (strips.length < 2) return undefined;
    const extras: Phaser.GameObjects.Image[] = [];
    strips.forEach((strip, index) => {
      const part = index === 0 ? image : this.keep(this.add.image(image.x, image.y, image.texture.key, image.frame.name).setOrigin(0, 0).setScale(spec.scale));
      part.setCrop((strip.x0 - image.x) / spec.scale, 0, (strip.x1 - strip.x0) / spec.scale, image.height).setDepth(strip.depth);
      if (index > 0) extras.push(part);
    });
    return { extras, strips };
  }

  private keep<T extends Phaser.GameObjects.GameObject>(object: T): T {
    this.layer.add(object);
    object.once(Phaser.GameObjects.Events.DESTROY, () => this.layer.delete(object));
    return object;
  }

  private bindFootsteps(sprite: Phaser.GameObjects.Sprite, own: boolean): void {
    sprite.on(Phaser.Animations.Events.ANIMATION_UPDATE, (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (!anim.key.startsWith("walk_")) return;
      const localFrame = anim.frames.indexOf(frame);
      // LPC plants on frames zero and four. Townsfolk keep their own cadence.
      const first = own ? 0 : 1;
      const second = own ? 4 : anim.frames.length >= 8 ? 5 : 3;
      if (localFrame !== first && localFrame !== second) return;
      if (own) {
        const surface = this.surfaceAt(sprite.x, sprite.y);
        footstepSound(surface);
        if (this.rain.inPuddle(sprite.x, sprite.y)) puddleStepSound();
        if (!this.reducedMotion) this.rain.step(sprite.x, sprite.y, this.time.now);
        if (surface === "dirt" && !this.area.indoor && groundIsDusty(this.sky)) this.stepDust({ x: sprite.x, y: sprite.y }, STEP_DUST);
        else if (this.rain.inDrift(sprite.x, sprite.y)) this.stepDust({ x: sprite.x, y: sprite.y }, STEP_SNOW);
        return;
      }
      if (!sprite.visible) return;
      const near = 1 - Phaser.Math.Distance.Between(sprite.x, sprite.y, this.player.x, this.player.y) / NPC_STEP_HEARD_PX;
      if (near > 0) footstepSound(this.surfaceAt(sprite.x, sprite.y), near * NPC_STEP_LOUDNESS);
    });
  }

  private groundUnderfoot = new Map<string, StepSurface>();
  private groundSampler: CanvasRenderingContext2D | null = null;

  private surfaceAt(x: number, y: number): StepSurface {
    const { tile, indoor } = this.area;
    const tx = Math.floor(x / tile);
    const ty = Math.floor(y / tile);
    if (this.areaName === "homestead") {
      if (DOCK_PLANKS.contains(x, y)) return "wood";
      if (hasSoilTile(this.soilMap, tx, ty)) return "dirt";
    }
    const laid = this.pathSquares.get(pathKey(tx, ty));
    if (laid) return laid;
    const key = tileKey(tx, ty);
    let surface = this.groundUnderfoot.get(key);
    if (!surface) {
      this.groundSampler ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
      const sampler = this.groundSampler;
      if (!sampler) return indoor ? "wood" : "grass";
      const picture = this.ground.texture.getSourceImage() as HTMLImageElement;
      const px = picture.width / this.area.width;
      sampler.drawImage(picture, tx * px, ty * px, px, px, 0, 0, 1, 1);
      const [r, g, b] = sampler.getImageData(0, 0, 1, 1).data;
      surface = surfaceOfColour(r, g, b, indoor);
      this.groundUnderfoot.set(key, surface);
    }
    return surface;
  }

  /** The obstacle list is the server's; only the map knows which tiles are free, so where each stands is worked out
   *  here. */
  private buildLandObstacles(): void {
    if (this.areaName === "homestead") {
      for (const placement of cropFieldObstaclePlacements()) this.buildLandObstacle(placement);
      for (const placement of yardObstaclePlacements) this.buildLandObstacle(placement);
    }
    if (this.areaName === "empire") {
      for (const placement of farFieldObstaclePlacements()) this.buildLandObstacle(placement);
    }
  }

  private buildLandObstacle(placement: LandObstaclePlacement): void {
    const tag = `land:${placement.id}`;
    this.landKinds.set(placement.id, placement.kind);
    const blocks: [number, number][] = [[placement.tx, placement.ty]];
    const sheet = `props:${this.areaName}`;
    if (placement.kind !== "tree") {
      const { texture, flip } = landArt(placement.kind, placement.id);
      const image = this.keep(
        this.add
          .image(placement.x, placement.y, sheet, texture)
          .setOrigin(0.5, 1)
          .setScale(LAND_ART_SCALE)
          .setFlipX(flip)
          .setDepth(placement.y),
      );
      if (placement.kind === "scrub" && !texture.startsWith("yard-") && texture !== "land-branch") this.wind.add(image, placement.x, placement.y, 0, true);
      const spec: PropSpec = {
        frame: texture,
        frames: [],
        x: placement.x,
        y: placement.y,
        ax: image.displayWidth / 2,
        ay: image.displayHeight,
        w: image.displayWidth,
        h: image.displayHeight,
        scale: LAND_ART_SCALE,
        tag,
        blocks,
      };
      this.propImages.push({ spec, image });
      return;
    }
    const template = this.landTemplate(placement);
    if (!template) return;
    const image = this.keep(
      this.add
        .image(placement.x - template.ax, placement.y - template.ay, sheet, template.frame)
        .setOrigin(0, 0)
        .setScale(template.scale)
        .setDepth(placement.y),
    );
    let canopy: Phaser.GameObjects.Image | undefined;
    if (template.sway) {
      canopy = this.keep(
        this.add.image(image.x, image.y, sheet, template.sway.frame).setOrigin(0, 0).setScale(template.scale).setDepth(placement.y + 0.5),
      );
      this.wind.add(canopy, placement.x, placement.y, template.sway.amp, template.sway.rustle);
      const lit = this.sunlight.lightCanopy(canopy, placement.x, placement.y, template.sway.amp, template.sway.rustle);
      if (lit) this.scenery.add(lit);
    } else {
      this.wind.add(image, placement.x, placement.y, 0, true);
    }
    this.propImages.push({ spec: { ...template, x: placement.x, y: placement.y, tag, blocks }, image, canopy });
  }

  private landTemplate(placement: LandObstaclePlacement): PropSpec | null {
    if (this.area.timber) return treeForSite(this.area.timber, placement);
    const candidates = this.area.props.filter((spec) => spec.tag === undefined && spec.sway !== undefined && spec.h >= 30);
    if (candidates.length === 0) return null;
    let hash = 0;
    for (const character of placement.id) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
    return candidates[hash % candidates.length];
  }

  private applyGates(): void {
    const blocked = new Set(this.area.blocked.map(([tx, ty]) => tileKey(tx, ty)));
    const cultivated = new Set<string>();
    const stoodOn = new Set<string>();
    if (this.areaName === "homestead") {
      for (const { area, kind, tx, ty } of this.empireBuildings) {
        if (area === "homestead") for (const t of buildingTiles(kind, tx, ty)) stoodOn.add(tileKey(t.tx, t.ty));
      }
    }
    if (this.areaName === "empire") {
      for (const key of farFieldBedKeys(this.soil)) cultivated.add(key);
      for (const key of farFieldPathKeys(this.paths)) cultivated.add(key);
      for (const b of this.empireBuildings) {
        if ((b.area ?? "empire") !== "empire") continue;
        for (const t of buildingTiles(b.kind, b.tx, b.ty)) cultivated.add(tileKey(t.tx, t.ty));
        const door = doorTile(b.kind, b.tx, b.ty);
        if (door) cultivated.add(tileKey(door.tx, door.ty));
      }
    }
    for (const { spec, image, canopy, treeShade, extras, stump } of this.propImages) {
      const [kind, detail] = (spec.tag ?? "").split(":") as [string, ZoneId | undefined];
      const isSpent = spec.tag !== undefined && gatherKindOfTag(spec.tag) !== null && this.spent.has(spec.tag);
      const down = kind === "land" && detail !== undefined && (this.landDown.has(detail) ||
        (this.areaName === "homestead" && spec.blocks.some(([x, y]) => {
          const { tx, ty } = mapToSoilTile(x, y);
          return this.hasBed(tx, ty);
        })));
      const held = spec.tag !== undefined && this.holding.has(spec.tag);
      const covered = spec.tag?.startsWith("tree:far-") && spec.blocks.some(([x,y]) => cultivated.has(tileKey(x,y)));
      // Loose grass lies flat under whatever is set down on it, or it pokes through a picnic blanket.
      const flattened = stoodOn.size > 0 && !spec.tag && !spec.sway && spec.blocks.length === 0 && spec.h <= SOIL_TILE * 2 &&
        stoodOn.has(tileKey(Math.floor(spec.x / SOIL_TILE), Math.floor((spec.y - 1) / SOIL_TILE)));
      const staged = spec.revival ? revivalGateShows(spec.revival, this.revival) : true;
      const visible = staged && !covered && !flattened && (held ? !stump : stump ? isSpent : !(isSpent || down));
      image.setVisible(visible);
      const shelfDisplay = this.areaName === "grocery" && /shelf|produce|table/i.test(spec.tag ?? "");
      if (shelfDisplay) {
        image.setTint(this.shelvesBare ? 0x8a8f95 : 0xffffff);
        for (const extra of extras ?? []) extra.setTint(this.shelvesBare ? 0x8a8f95 : 0xffffff);
      }
      canopy?.setVisible(visible);
      treeShade?.setVisible(visible);
      for (const extra of extras ?? []) extra.setVisible(visible);
      if (visible) for (const [tx, ty] of spec.blocks) blocked.add(tileKey(tx, ty));
    }
    for (const t of this.busRig?.tiles(this.area.tile) ?? []) blocked.add(tileKey(t.tx, t.ty));
    if (this.areaName === "city" && this.dressed) for (const t of dressingTiles(this.dressed)) blocked.add(tileKey(t.tx, t.ty));
    if (this.areaName === "homestead") {
      for (const piece of this.fences) blocked.add(tileKey(piece.tx, piece.ty));
      if (this.buildMode) for (const dog of this.guardDogs) blocked.add(tileKey(dog.tx, dog.ty));
    }
    for (const sprinkler of this.sprinklers) {
      const at = this.sprinklerSquare(sprinkler);
      if (at) blocked.add(tileKey(at.tx, at.ty));
    }
    if (this.areaName === "empire" || this.areaName === "homestead") {
      for (const building of this.empireBuildings) {
        if ((building.area ?? "empire") !== this.areaName || isWalkedOver(building.kind)) continue;
        for (const t of buildingTiles(building.kind, building.tx, building.ty)) blocked.add(tileKey(t.tx, t.ty));
      }
    }
    const under = tileKey(Math.floor(this.pos.x / this.area.tile), Math.floor(this.pos.y / this.area.tile));
    const landedOn = this.gridArea === this.areaName && blocked.has(under) && !this.grid.blocked.has(under);
    this.gridArea = this.areaName;
    this.grid = { width: this.area.width, height: this.area.height, tile: this.area.tile, blocked };
    // The supply truck can park right where he's standing, and nothing lets him walk out from under it.
    if (landedOn && !this.cast) {
      this.path = [];
      this.pending = null;
      this.clearMarker();
      this.setPlayerAt(steppedClear(this.grid, this.pos, this.area.spawn));
    }
    this.walkers.setLiveGrid(this.areaName, this.grid);
    this.drawWalls();
  }

  private gridArea: TopdownArea | null = null;
  private wallsImage: Phaser.GameObjects.Graphics | null = null;

  private drawWalls(): void {
    if (typeof window === "undefined" || !new URLSearchParams(window.location.search).has("walls")) return;
    this.wallsImage?.destroy();
    const { tile, blocked } = this.grid;
    const paint = this.keep(this.add.graphics().setDepth(100000));
    paint.fillStyle(0xff2020, 0.35);
    for (const key of blocked) {
      const [tx, ty] = key.split(",").map(Number);
      paint.fillRect(tx * tile, ty * tile, tile, tile);
    }
    this.wallsImage = paint;
  }

  private bedArea(): "homestead" | "empire" | null {
    return this.areaName === "homestead" || this.areaName === "empire" ? this.areaName : null;
  }

  /** Where a bed is drawn on this map, or null. It draws whatever the server says exists; the grass map only decides
   *  where a new bed may go. */
  private soilTilePoint(tx: number, ty: number): { x: number; y: number } | null {
    const area = this.bedArea();
    return area && soilTileOnArea(tx, ty, area) ? soilTileToMap(tx, ty, area) : null;
  }

  private soilWorldAt(map: { x: number; y: number }): WorldPoint | null {
    const area = this.bedArea();
    return area ? mapToSoilWorld(map, area) : null;
  }

  private hasBed(tx: number, ty: number): boolean {
    return hasSoilTile(this.soilMap, tx, ty);
  }

  private soilSquareAt(map: { x: number; y: number }): { tx: number; ty: number } | null {
    const world = this.soilWorldAt(map);
    if (!world) return null;
    const { tx, ty } = soilTileAt(world.x, world.y);
    if (this.hasBed(tx, ty)) return { tx, ty };
    if (this.builtOver(map)) return null;
    return isBedSquare(tx, ty) ? { tx, ty } : null;
  }

  private builtOver(map: { x: number; y: number }): boolean {
    const { tile } = this.area;
    const tx = Math.floor(map.x / tile);
    const ty = Math.floor(map.y / tile);
    return this.empireBuildings.some((building) =>
      (building.area ?? "empire") === this.areaName &&
      buildingTiles(building.kind, building.tx, building.ty).some((t) => t.tx === tx && t.ty === ty),
    );
  }

  private drawSoil(): void {
    if (!this.bedArea()) {
      for (const bed of this.soilImages.values()) bed.image.destroy();
      this.soilImages.clear();
      return;
    }
    const sameMap = this.drawnBedsArea === this.areaName;
    const drawn = new Set<string>();
    const map = this.soilMap;
    for (const tile of this.soil) {
      const at = this.soilTilePoint(tile.tx, tile.ty);
      if (!at) continue;
      const key = soilTileKey(tile.tx, tile.ty);
      drawn.add(key);
      const mask = soilNeighborMask(map, tile.tx, tile.ty);
      const tier: SoilTier = tile.tier ?? "dirt";
      const frame = `soil_${tier}_${mask}`;
      const enriched = isSoilTileEnriched(tile);
      const standing = this.soilImages.get(key);
      if (standing) {
        if (standing.frame !== frame) {
          standing.image.setFrame(frame);
          standing.frame = frame;
        }
        standing.enriched = enriched;
        continue;
      }
      const image = this.add
        .image(at.x + SOIL_TILE / 2, at.y + SOIL_TILE / 2, "common", frame)
        .setDisplaySize(SOIL_TILE, SOIL_TILE)
        .setDepth(-5);
      if (sameMap && !this.drawnBeds.has(key)) this.dropBedIn(image);
      this.soilImages.set(key, { image: this.keep(image), frame, enriched });
    }
    for (const [key, bed] of this.soilImages) {
      if (drawn.has(key)) continue;
      bed.image.destroy();
      this.soilImages.delete(key);
    }
    this.drawnBeds = drawn;
    this.drawnBedsArea = this.areaName;
    this.applySoilMoisture();
  }

  private applySoilMoisture(): void {
    for (const [key, bed] of this.soilImages) {
      bed.image.setTint(soilTint({ enriched: bed.enriched, wet: this.wetTiles.has(key) }));
    }
  }

  private herdSpot(unit: StackAcresSceneUnit): Point | null {
    if (unit.mapTx == null || unit.mapTy == null) return null;
    const { tile } = this.area;
    if (this.areaName === "homestead" && unit.mapTx < FAR_FIELD_MAP_X) return { x: unit.mapTx * tile + tile / 2, y: (unit.mapTy + 1) * tile - 2 };
    if (this.areaName !== "empire" || unit.mapTx < FAR_FIELD_MAP_X) return null;
    return { x: (unit.mapTx - FAR_FIELD_MAP_X) * tile + tile / 2, y: (unit.mapTy + 1) * tile - 2 };
  }

  private unitPlacement(unit: StackAcresSceneUnit): { x: number; y: number } | null {
    if (unit.housedIn) return null;
    if (isHerdStock(unit.stock)) {
      return unit.away ? null : this.herdSpot(unit);
    }
    const zone = stockZone(unit.stock);
    if (zone === "farmstead") {
      const world = cropSpot("farmstead", unit.id, { soil: this.soilMap, slot: unit.soilSlot ?? null });
      const area = this.bedArea();
      if (!area) return null;
      const { tx, ty } = soilTileAt(world.x, world.y);
      return soilTileOnArea(tx, ty, area) ? soilWorldToMap(world, area) : null;
    }
    if (zone === "henhaven" && this.areaName === "homestead") {
      const coop = this.empireBuildings.find((building) => (building.area ?? "empire") === "homestead" && building.kind === "coop" && isPlaced(building));
      if (!coop) return null;
      const herd = this.units.filter((u) => stockZone(u.stock) === zone).map((u) => u.id).sort();
      const i = herd.indexOf(unit.id);
      const yard = this.henYard(coop);
      const spot = (n: number) => ({
        x: Math.round(yard.x + 8 + ((n * 0.618) % 1) * (yard.w - 16)),
        y: Math.round(yard.y + 8 + ((n * 0.382 + 0.25) % 1) * (yard.h - 16)),
      });
      // The coop's own fence can run through the yard, and a hen stood in it could never step out.
      for (let n = i; n < i + 24 * herd.length; n += herd.length) {
        const at = spot(n);
        if (this.animalOpenAt(at.x, at.y, false)) return at;
      }
      return spot(i);
    }
    return null;
  }

  private isAnimal(id: string): boolean {
    const unit = this.units.find((candidate) => candidate.id === id);
    return unit !== undefined && isLivestock(unit.stock);
  }

  /** Where to stand for an animal at `at`: a step off it on his own side, so he never walks round to it. */
  private besideAnimal(at: Point): Point {
    const dx = this.pos.x - at.x;
    const dy = this.pos.y - at.y;
    const d = Math.hypot(dx, dy) || 1;
    const spot = { x: at.x + (dx / d) * 18, y: at.y + (dy / d) * 18 };
    return this.isOpenTile(Math.floor(spot.x / SOIL_TILE), Math.floor(spot.y / SOIL_TILE)) ? spot : at;
  }

  /** The herd's frame: where he is, how fast he is going, and which one he is on his way to. */
  private updateLivestock(time: number, delta: number, speed: number): void {
    const held = this.awaiting?.target.id ?? (this.pending?.kind === "unit" ? this.pending.id : null);
    this.livestock.setStanding(this.buildMode);
    this.livestock.update(
      time,
      delta,
      { farmer: this.pos, farmerSpeed: speed, hour: this.daylight.hour(), raining: this.rainy, heldId: held, people: this.peopleOnFoot() },
      this.animalOpenAt,
      this.reducedMotion,
    );
    if (this.awaiting) this.meetAnimal(time);
    if (this.unitNodes.size > 0 && !this.livestock.roundingUp) {
      const ahead = this.livestock.nearest(tileCentre(facedTile(this.pos, this.facing, SOIL_TILE), SOIL_TILE), ANIMAL_REACH);
      if (ahead !== this.animalAhead) {
        this.animalAhead = ahead;
        this.frontDirty = true;
      }
    }
  }

  /** Works the animal he is waiting on once it is in reach. Walking off, or its not coming, ends the wait. */
  private meetAnimal(time: number): void {
    const wait = this.awaiting;
    if (!wait) return;
    if (this.isWalking() || this.pending) {
      this.awaiting = null;
      return;
    }
    const node = this.unitNodes.get(wait.target.id);
    const at = node ? { x: node.sprite.x, y: node.sprite.y - 2 } : null;
    if (at && Math.hypot(at.x - this.pos.x, at.y - this.pos.y) <= ANIMAL_ARMS_LENGTH) {
      this.awaiting = null;
      this.facing = this.headingFor(at.x - this.pos.x, at.y - this.pos.y);
      this.stand();
      this.fire({ ...wait.target, anchor: at, face: at });
      return;
    }
    if (time < wait.until) return;
    this.awaiting = null;
    this.floatAt(this.mapToCss(at ?? wait.target.anchor), "Can't reach that from here", "deny");
    this.emote("farmer", "sweat");
  }

  // ---------------------------------------------------------------- rounding up

  /** Starts a round-up of every animal the player has set down on this map. Returns how many. */
  startRoundUp(): number {
    if (!this.booted || this.travelling || this.cast || (this.areaName !== "homestead" && this.areaName !== "empire")) return 0;
    const ids = this.units.filter((unit) => isHerdStock(unit.stock) && this.unitNodes.has(unit.id)).map((unit) => unit.id);
    const count = this.livestock.startRoundUp(ids.slice(0, SETTLE_MAX));
    if (count > 0) {
      this.pending = null;
      this.awaiting = null;
      this.frontDirty = true;
    }
    return count;
  }

  /** Rings the bell where he stands: the ones that trust him come. */
  ringBell(): void {
    if (!this.livestock.roundingUp) return;
    this.livestock.ringBell(this.pos, BELL_MS);
    this.emote("farmer", "note");
    if (this.reducedMotion) return;
    const ring = this.keep(this.add.ellipse(this.pos.x, this.pos.y, 16, 9).setStrokeStyle(2, 0xf6e7b0, 0.9).setDepth(-1));
    this.tweens.add({ targets: ring, scaleX: 9, scaleY: 9, alpha: 0, duration: 900, ease: "Quad.easeOut", onComplete: () => ring.destroy() });
  }

  /** The nearest free square to each animal, as it stands. The server checks every one. */
  settleMoves(): HerdMove[] {
    const { tile } = this.area;
    const far = this.areaName === "empire";
    const taken = new Set<string>();
    for (const { tx, ty } of this.soil) {
      const at = soilTileOnArea(tx, ty, far ? "empire" : "homestead") ? soilTileToMap(tx, ty, far ? "empire" : "homestead") : null;
      if (at) taken.add(herdKey(Math.floor(at.x / tile), Math.floor(at.y / tile)));
    }
    if (!far) for (const dog of this.guardDogs) taken.add(herdKey(dog.tx, dog.ty));
    const herd = this.livestock.roundedUp();
    const moving = new Set(herd.map((animal) => animal.id));
    for (const unit of this.units) {
      if (moving.has(unit.id) || unit.mapTx == null || unit.mapTy == null) continue;
      taken.add(herdKey(unit.mapTx - (far ? FAR_FIELD_MAP_X : 0), unit.mapTy));
    }
    return settleSquares(
      herd,
      tile,
      (tx, ty) => isHerdMapTile(far ? tx + FAR_FIELD_MAP_X : tx, ty, far ? "empire" : "homestead") && this.isOpenTile(tx, ty) && !taken.has(herdKey(tx, ty)),
      (animal, tx, ty) => lineClear(this.grid, { x: animal.x, y: animal.y - 1 }, { x: (tx + 0.5) * tile, y: (ty + 1) * tile - 2 }),
    );
  }

  roundUpCount(): { together: number; total: number } {
    return this.livestock.bunched();
  }

  endRoundUp(settled: readonly string[]): void {
    this.livestock.endRoundUp(new Set(settled));
    this.frontDirty = true;
  }

  /** Something nice happened to an animal: it hops, and says so. */
  animalReact(unitId: string, cue: "love" | "settled" | null): void {
    if (this.livestock.hop(unitId) && cue) this.livestock.say(unitId, cue);
  }

  /** What an animal gives up hops out of it and into his hands. The animal stays where it is. */
  private gatherFromAnimal(unitId: string): void {
    const node = this.unitNodes.get(unitId);
    const unit = this.units.find((candidate) => candidate.id === unitId);
    if (!node || !unit) return;
    this.livestock.hop(unitId);
    const key = `produce-${unit.stock}`;
    if (this.reducedMotion || !this.textures.exists(key)) return;
    const pieces = unit.stock === "cattle" ? 1 : 3;
    for (let i = 0; i < pieces; i++) {
      const from = { x: node.sprite.x + (i - (pieces - 1) / 2) * 7, y: node.sprite.y - 10 };
      const image = this.keep(this.add.image(from.x, from.y, key).setScale(0.2).setDepth(10_000));
      this.tweens.add({ targets: image, scale: 0.8, duration: 140, delay: i * 60, ease: "Back.easeOut" });
      this.tweens.addCounter({
        from: 0,
        to: 1,
        delay: 170 + i * 60,
        duration: 330,
        ease: "Sine.easeIn",
        onUpdate: (tween) => {
          if (!image.active) return;
          const at = pullHopPoint(tween.getValue() ?? 1, from, pullHands(this.player, this.facing));
          image.setPosition(at.x, at.y);
        },
        onComplete: () => {
          image.destroy();
          piecesSound();
          this.squashFarmer(1.04, 0.95, 60);
        },
      });
    }
  }

  /** The ground in front of a coop where its hens scratch about. */
  private henYard(coop: PlacedEmpireBuilding): Roam {
    const { tile } = this.area;
    const size = EMPIRE_BUILDINGS[coop.kind];
    return { x: (coop.tx - 1) * tile, y: (coop.ty + size.h) * tile, w: (size.w + 2) * tile, h: 3 * tile };
  }

  private unitRoam(unit: StackAcresSceneUnit, at: { x: number; y: number }): Roam {
    if (stockZone(unit.stock) === "henhaven") {
      const coop = this.empireBuildings.find((building) => (building.area ?? "empire") === "homestead" && building.kind === "coop" && isPlaced(building));
      if (coop) return this.henYard(coop);
    }
    return { x: at.x - 60, y: at.y - 46, w: 120, h: 88 };
  }

  private unitFrame(unit: StackAcresSceneUnit): string {
    const zone = stockZone(unit.stock);
    const side = unit.id.charCodeAt(unit.id.length - 1) % 2 ? "left" : "right";
    if (zone === "henhaven") return `hen_${side}`;
    if (unit.stock === "hog") return `hog_${side}`;
    if (unit.stock === "steer") return `cattle_${side}_hereford`;
    if (zone === "wallow") return `sheep_${side}`;
    if (zone === "oxfields") return unit.id.charCodeAt(0) % 2 ? `cattle_${side}` : `cattle_${side}_plain`;
    if (unit.state === "mucked") return witheredFrame(unit.stock);
    if (showsSeeds(unit)) return "crop_seeds";
    const stage = unit.state === "ready" ? 2 : (unit.progress ?? 0) < 0.5 ? 0 : 1;
    return cropFrame(unit.stock, stage);
  }

  private drawUnits(): void {
    const seen = new Set<string>();
    // Beds that held a crop on the last draw: the server's answer swaps an optimistic id for a real one, and must not
    // pop the crop twice.
    const held = this.occupiedTiles;
    this.occupiedTiles = new Set();
    this.unitTiles.clear();
    this.tileOfUnit.clear();
    this.wetTiles = new Set();
    for (const unit of this.units) {
      const at = this.unitPlacement(unit);
      if (!at) continue;
      seen.add(unit.id);
      let tileKey: string | null = null;
      const world = this.soilWorldAt(at);
      if (world) {
        const { tx, ty } = soilTileAt(world.x, world.y);
        const key = soilTileKey(tx, ty);
        tileKey = key;
        // An animal is wherever it has wandered to, so a square never answers for one.
        if (!isLivestock(unit.stock)) this.unitTiles.set(key, unit.id);
        this.tileOfUnit.set(unit.id, { tx, ty });
        this.occupiedTiles.add(key);
        if (bedIsWet(unit)) this.wetTiles.add(key);
      }
      const animal = stockZone(unit.stock) === "henhaven" || isHerdStock(unit.stock);
      const breed = animal ? breedForStock(unit.stock, unit.id, unit.coat) : null;
      const frame = breed ? `livestock:${breed}` : this.unitFrame(unit);
      const signature = `${frame}|${at.x},${at.y}`;
      const existing = this.unitNodes.get(unit.id);
      if (breed) this.livestock.tell(unit.id, factsOf(unit));
      if (existing?.signature === signature) continue;
      // The same animal on a new square walks there.
      if (breed && existing?.signature.startsWith(`${frame}|`) && this.livestock.rehome(unit.id, at, this.unitRoam(unit, at))) {
        existing.signature = signature;
        continue;
      }
      const isNew = !existing;
      existing?.sprite.destroy();
      const seed = frame === "crop_seeds";
      const baseY = animal ? at.y : seed ? at.y + 3 : at.y + 6;
      const walker = breed ? this.livestock.makeSprite(breed, { x: at.x, y: baseY }) : null;
      const sprite = walker
        ? this.keep(walker)
        : this.keep(this.add.image(at.x, baseY, "common", this.unitFrame(unit)).setOrigin(0.5, 1).setDepth(baseY));
      if (walker && breed && isLivestock(unit.stock)) {
        this.livestock.own(unit.id, unit.stock, breed, walker, this.unitRoam(unit, at));
        this.livestock.tell(unit.id, factsOf(unit));
      }
      this.unitNodes.set(unit.id, { sprite, signature });
      if (isNew && !animal && !(tileKey !== null && held.has(tileKey))) this.popUnit(unit.id);
    }
    for (const [id, node] of this.unitNodes) {
      if (seen.has(id)) continue;
      node.sprite.destroy();
      this.unitNodes.delete(id);
    }
    this.livestock.keepOwned(seen);
    this.applySoilMoisture();
    this.drawAwaySpots();
  }

  /** A bubble over the square an animal ran off from, so the player knows where to put the fence. */
  private drawAwaySpots(): void {
    const gone = new Map<string, Point>();
    for (const unit of this.units) {
      const at = unit.away ? this.herdSpot(unit) : null;
      if (at) gone.set(unit.id, at);
    }
    for (const [id, spot] of this.awaySpots) {
      const at = gone.get(id);
      if (at && at.x === spot.at.x && at.y === spot.at.y && spot.mark.active) {
        gone.delete(id);
        continue;
      }
      spot.mark.destroy();
      this.awaySpots.delete(id);
    }
    for (const [id, at] of gone) {
      const mark = this.keep(this.add.image(at.x, at.y - 2, "common", "emote_question").setOrigin(0.5, 1).setDepth(at.y));
      this.awaySpots.set(id, { mark, at });
    }
    this.frontDirty = true;
  }

  private awaySpotAt(map: Point): Target | null {
    for (const [id, { at }] of this.awaySpots) {
      if (Math.abs(map.x - at.x) > SOIL_TILE / 2 || map.y > at.y + 2 || map.y < at.y - 24) continue;
      return { kind: "tag", tag: `away:${id}`, anchor: at, face: at };
    }
    return null;
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (event.pointerType === "mouse") {
      if (event.button !== 0) {
        if (event.button === 2) this.callbacks.onCancel();
        return;
      }
      // A button let go outside the window never said so. The mouse is alone on the map now.
      for (const id of [...this.touches.keys()]) this.releaseTouch(id);
    } else this.clearHover();
    this.lastDownId = event.pointerId;
    this.followedAtDown = this.following;
    // Captured so a drag that leaves the canvas keeps panning instead of sticking mid-gesture.
    try {
      this.host.setPointerCapture(event.pointerId);
    } catch {
      // Some pointer ids cannot be captured (a mouse leaving the window mid-drag). The drag still works.
    }
    const point = this.hostPoint(event);
    this.touches.set(event.pointerId, point);
    if (this.cast?.phase === "aim") {
      const run = this.cast;
      const side = castToward(this.castWater, this.pos, this.cssToMap(point.x, point.y), directions(run.options, run.gear));
      if (side && side !== run.side) this.setCastSide(side);
      this.startCharge();
      return;
    }
    if (this.touches.size === 1) {
      this.down = { x: event.clientX, y: event.clientY, t: event.timeStamp };
      return;
    }
    // A second finger is never a tap, whatever the first one was doing.
    this.down = null;
    if (this.touches.size === 2) this.startPinch();
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType === "mouse") {
      this.hover = { x: event.clientX, y: event.clientY };
      this.hoverMarkAt = 0;
    }
    if (!this.touches.has(event.pointerId)) {
      this.hoverLabel(event);
      return;
    }
    this.landmarks.hide();
    const was = this.touches.get(event.pointerId)!;
    const now = this.hostPoint(event);
    this.touches.set(event.pointerId, now);
    if (this.touches.size >= 2) {
      this.movePinch();
      return;
    }
    const down = this.down;
    if (this.gesture === "none") {
      if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) <= TAP_SLOP) return;
      this.gesture = "pan";
      this.down = null;
      this.takeCamera();
    }
    if (this.gesture !== "pan") return;
    this.panBy(was.x - now.x, was.y - now.y);
  };

  private onPointerLeave = (): void => {
    this.landmarks.hide();
    this.clearHover();
  };

  /** A right click must not open the browser's menu over the farm. */
  private onContextMenu = (event: Event): void => {
    event.preventDefault();
  };

  private clearHover(): void {
    if (!this.hover) return;
    this.hover = null;
    this.frontMark?.setVisible(false);
    this.frontDirty = true;
  }

  private updateHover(time: number): void {
    if (!this.hover) return;
    if (this.travelling || this.cast || this.buildMode || this.area.indoor || this.gesture !== "none") {
      this.placeFrontMark(null);
      return;
    }
    if (time - this.hoverMarkAt < HOVER_LOOK_MS) return;
    this.hoverMarkAt = time;
    this.placeFrontMark(tileCentre(this.aim()!.square, SOIL_TILE));
  }

  cancel(): void {
    if (!this.booted || this.travelling) return;
    if (this.cast?.phase === "aim") {
      if (this.cast.chargeFrom != null) this.abortCharge();
      else this.cancelAim();
      return;
    }
    if (this.cast) {
      this.cancelCast();
      return;
    }
    this.cancelCharge();
    this.useDown = false;
    this.stroked.clear();
    const walking = this.path.length > 0;
    this.path = [];
    this.pending = null;
    this.clearMarker();
    if (walking && !this.stick && !this.acting) this.stand();
  }

  private hoverLabel(event: PointerEvent): void {
    if (event.pointerType !== "mouse") return;
    if (!this.booted || this.travelling || this.cast || this.swing || this.buildMode) {
      this.landmarks.hide();
      return;
    }
    if (event.timeStamp - this.hoverAt < HOVER_LOOK_MS) return;
    this.hoverAt = event.timeStamp;
    const at = this.hostPoint(event);
    const map = this.cssToMap(at.x, at.y);
    const name = this.landmarkAt(map);
    if (name) this.landmarks.show(name, map, this.time.now, null);
    else this.landmarks.hide();
  }

  private landmarkAt(map: Point): string | null {
    if (this.hand.drawn) {
      const earl = this.hand.position;
      if (Math.abs(map.x - earl.x) <= 9 && map.y >= earl.y - 30 && map.y <= earl.y + 2) return this.hand.label;
    }
    if (this.areaName === "city" && this.citySigns.hit(this.mapToCss(map))) return null;
    return this.nameOfTarget(this.targetAt(map));
  }

  private nameOfTarget(target: Target): string | null {
    if (target.kind === "npc") return nameOfPerson(target.name);
    if (target.kind === "tag" && target.tag === "shore") return BANKS.shore;
    if (target.kind === "tag") return nameOfTag(target.tag);
    return null;
  }

  private onPointerUp = (event: PointerEvent): void => {
    const down = this.down;
    const gesture = this.gesture;
    this.releaseTouch(event.pointerId);
    if (this.cast?.chargeFrom != null) {
      if (this.touches.size === 0) this.releaseCharge();
      return;
    }
    if (this.touches.size > 0) return;
    if (gesture !== "none") return;
    if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > TAP_SLOP) return;
    answerTap("world");
    this.tapAt(event.clientX, event.clientY, event.pointerType === "mouse");
  };

  /** A mouse wheel or a trackpad pinch zooms as two fingers do, a whole step at a time. */
  private onWheel = (event: WheelEvent): void => {
    // Also keeps Ctrl and the wheel, which is how a trackpad pinch arrives, from zooming the whole page.
    event.preventDefault();
    // Firefox counts in lines only if this is read before the distance.
    const lines = event.deltaMode !== 0;
    // A sideways swipe wobbles up and down a little. Safari may also send a pinch both as a wheel and as a gesture.
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    if (event.ctrlKey && event.timeStamp - this.gestureAt < GESTURE_OWNS_PINCH_MS) return;
    const { state, steps } = wheelZoomSteps(this.wheel, { deltaY: event.deltaY, lines, pinch: event.ctrlKey, at: event.timeStamp });
    this.wheel = state;
    this.zoomBy(steps);
  };

  /** Safari on a Mac sends a trackpad pinch as these, not as a wheel. Fingers on a touch screen pinch through `touches`. */
  private onGesture = (event: Event): void => {
    const scale = (event as Event & { scale?: number }).scale;
    this.gestureAt = event.timeStamp;
    if (event.type === "gesturestart" || typeof scale !== "number") {
      this.gestureScale = 1;
      return;
    }
    if (this.touches.size > 0) return;
    const steps = pinchScaleStep(this.gestureScale, scale);
    if (steps === 0) return;
    this.gestureScale = scale;
    this.zoomBy(steps);
  };

  /** Slides the view as a dragging finger does, for a controller's right stick. Walking brings it home. */
  lookBy(dxCss: number, dyCss: number): void {
    if (!this.booted || this.travelling || this.cast || this.touches.size > 0) return;
    this.takeCamera();
    this.panBy(dxCss, dyCss);
  }

  /**
   * Whether the player has taken the view off him or changed its zoom, and it is not already on its way back.
   * While placing or casting the view is moved for the player, and that is not theirs to put back.
   */
  get viewIsOff(): boolean {
    if (!this.booted || this.travelling || this.cast || this.buildMode || this.returning) return false;
    return !this.following || (this.zoomedByPlayer && this.zoomTarget !== this.followZoom());
  }

  /** Puts the view back as the area opened: on him, at its own zoom. Eased, so the map does not jump. */
  resetView(): void {
    if (!this.booted || this.travelling || this.cast) return;
    this.zoomedByPlayer = false;
    this.zoomTarget = this.followZoom();
    this.homeCamera();
  }

  /** Zooms a whole step in or out, as the wheel, a pinch on a trackpad and the zoom keys all ask. */
  zoomBy(steps: number): void {
    if (steps === 0 || !this.booted || this.travelling || this.cast) return;
    const next = steppedZoom(this.zoomTarget, steps, this.zooms);
    if (next === this.zoomTarget) return;
    this.zoomedByPlayer = true;
    this.zoomTarget = next;
  }

  /**
   * One finger on the whole screen, yet more than one counted here: the others lost their lift (a call, an app
   * switch) and would make every press half a pinch. Asked of the touch list, which every phone keeps the same way.
   */
  private onTouchStart = (event: TouchEvent): void => {
    if (event.touches.length !== 1 || this.touches.size < 2) return;
    for (const id of [...this.touches.keys()]) if (id !== this.lastDownId) this.releaseTouch(id);
    if (this.touches.size !== 1) return;
    this.gesture = "none";
    this.pinch = null;
    // Counting two fingers took the view off him as a pinch does.
    this.following = this.followedAtDown;
    const finger = event.touches[0]!;
    this.down = { x: finger.clientX, y: finger.clientY, t: event.timeStamp };
  };

  private onPointerCancel = (event: PointerEvent): void => {
    this.releaseTouch(event.pointerId);
    if (this.cast?.chargeFrom != null && this.touches.size === 0) this.abortCharge();
  };

  private releaseTouch(pointerId: number): void {
    this.touches.delete(pointerId);
    try {
      this.host.releasePointerCapture(pointerId);
    } catch {
      // Never captured, or already released. Nothing to undo.
    }
    if (this.gesture === "pinch" && this.touches.size < 2) {
      this.pinch = null;
      this.zoomTarget = nearestWholeZoom(this.zoom, this.zooms);
    }
    if (this.touches.size === 0) {
      this.gesture = "none";
      this.down = null;
    }
  }

  private hostPoint(event: PointerEvent): Point {
    const rect = this.host.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  private takeCamera(): void {
    this.panTarget = null;
    if (this.following) {
      this.centre = this.cameraCentre();
      this.following = false;
      this.callbacks.onViewMoved();
    }
    this.returning = false;
  }

  /** Eased back to him: a cut after a pan reads as the map teleporting. */
  private homeCamera(): void {
    this.panTarget = null;
    this.pannedToGhost = false;
    if (!this.following) this.returning = true;
  }

  private resetCamera(): void {
    this.following = true;
    this.returning = false;
    this.panTarget = null;
    this.pannedToGhost = false;
    this.gesture = "none";
    this.pinch = null;
    this.touches.clear();
    this.zoomedByPlayer = false;
    const cam = this.cameras.main;
    this.zooms = zoomRange(
      cam.width,
      cam.height,
      this.area.width * this.area.tile,
      this.area.height * this.area.tile,
      this.fitZoom,
    );
    this.zoomTarget = this.followZoom();
    this.applyZoom(this.zoomTarget);
  }

  private followZoom(): number {
    if (!this.area.indoor) return outdoorZoom(this.fitZoom, this.areaName === "city", this.touch, this.zooms);
    const cam = this.cameras.main;
    // On a phone a big room would fit only by drawing him a few millimetres tall, so there the view follows him instead.
    // Pinching out still shows the whole room.
    const readable = this.touch ? Math.round(cam.width / Math.max(1, this.hostSize?.width ?? this.host.clientWidth)) : 0;
    return roomZoom(cam.width, cam.height, this.area.width * this.area.tile, this.area.height * this.area.tile, this.fitZoom, this.area.ground === "bakery" ? 0.5 : 1, readable);
  }

  private cameraCentre(): Point {
    const view = this.cameras.main.worldView;
    return { x: view.x + view.width / 2, y: view.y + view.height / 2 };
  }

  private panBy(dxCss: number, dyCss: number): void {
    this.centre = {
      x: this.centre.x + dxCss * this.scaleX(),
      y: this.centre.y + dyCss * this.scaleY(),
    };
    this.clampFreeCentre();
  }

  private startPinch(): void {
    const [a, b] = [...this.touches.values()];
    const gap = Math.hypot(a.x - b.x, a.y - b.y);
    if (gap < 1) return;
    this.takeCamera();
    this.gesture = "pinch";
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    this.pinch = { gap, zoom: this.zoom, anchor: this.cssToMap(mid.x, mid.y) };
  }

  private movePinch(): void {
    const pinch = this.pinch;
    if (!pinch) return;
    const [a, b] = [...this.touches.values()];
    const gap = Math.hypot(a.x - b.x, a.y - b.y);
    if (gap < 1) return;
    this.zoomedByPlayer = true;
    const next = clampZoom((pinch.zoom * gap) / pinch.gap, this.zooms);
    this.applyZoom(next);
    this.zoomTarget = next;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    this.centre = {
      x: pinch.anchor.x - (mid.x - this.host.clientWidth / 2) * this.scaleX(),
      y: pinch.anchor.y - (mid.y - this.host.clientHeight / 2) * this.scaleY(),
    };
    this.clampFreeCentre();
  }

  private clampFreeCentre(): void {
    const cam = this.cameras.main;
    const free = this.centre;
    const clamped = clampCentre(
      free,
      cam.width / this.zoom,
      cam.height / this.zoom,
      this.area.width * this.area.tile,
      this.area.height * this.area.tile,
    );
    this.centre = this.area.indoor ? { x: clamped.x, y: this.roomCentre(free.y) } : clamped;
  }

  private roomCentre(y: number): number {
    const viewH = this.cameras.main.height / this.zoom;
    const perCss = viewH / Math.max(1, this.hostSize?.height ?? this.host.clientHeight);
    const foot = this.buildMode ? ARRANGE_BAR_CSS * perCss : 0;
    return this.snap(roomCentreY(this.snap(y), viewH, this.area.height * this.area.tile, this.snap(HUD_TOP_CSS * perCss), this.snap(foot)));
  }

  private applyZoom(zoom: number): void {
    // The first resetCamera runs after the player is created but before booted.
    // The actual camera and the view used for culling must start at the same zoom.
    this.zoom = zoom;
    this.cameras.main.setZoom(zoom);
    this.setPlayerAt(this.pos);
    this.placeCamera();
  }

  private easeHeadroom(delta: number): void {
    const target = this.cast ? Math.max(
      castHeadroom(this.pos.y, CAST_HUD_CSS * this.scaleY()),
      this.cameras.main.height / (2 * this.zoom) - (this.castCentreY ?? this.pos.y),
    ) : 0;
    if (target > 0 && !this.mirror) {
      this.mirror = this.keep(
        this.add
          .image(0, 0, this.ground.texture.key)
          .setOrigin(0, 1)
          .setFlipY(true)
          .setDepth(-11)
          .setDisplaySize(this.area.width * this.area.tile, this.area.height * this.area.tile),
      );
      this.water.mirror();
    }
    if (this.headroom === target) return;
    const next = ease(this.headroom, target, CAMERA_RETURN_RATE, delta);
    this.headroom = settled(next, target, CAMERA_HOME_EPSILON) ? target : next;
  }

  /** Moves the view only as far as it must for a building being placed to clear the buttons round the edge. */
  private showSpot(tx: number, ty: number, w: number, h: number): void {
    const { tile } = this.area;
    const corner = this.mapToCss({ x: tx * tile, y: (ty - 1) * tile });
    const to = this.mapToCss({ x: (tx + w) * tile, y: (ty + h + 1) * tile });
    const wide = this.host.clientWidth;
    const off = nudgeIntoView(
      { left: corner.x, top: corner.y, right: to.x, bottom: to.y },
      { left: SPOT_EDGE_CSS, top: HUD_TOP_CSS, right: wide - SPOT_EDGE_CSS, bottom: this.host.clientHeight - ARRANGE_BAR_CSS },
    );
    if (off.x === 0 && off.y === 0) return;
    this.takeCamera();
    this.pannedToGhost = true;
    const from = this.centre;
    this.panBy(off.x, off.y);
    if (this.reducedMotion) return;
    this.panTarget = this.centre;
    this.centre = from;
  }

  private easeCamera(delta: number): void {
    const pan = this.panTarget;
    if (pan) {
      this.centre = { x: ease(this.centre.x, pan.x, CAMERA_RETURN_RATE, delta), y: ease(this.centre.y, pan.y, CAMERA_RETURN_RATE, delta) };
      if (settled(this.centre.x, pan.x, CAMERA_HOME_EPSILON) && settled(this.centre.y, pan.y, CAMERA_HOME_EPSILON)) this.panTarget = null;
    }
    if (this.returning) {
      this.centre = {
        x: ease(this.centre.x, this.pos.x, CAMERA_RETURN_RATE, delta),
        y: ease(this.centre.y, this.pos.y, CAMERA_RETURN_RATE, delta),
      };
      if (
        settled(this.centre.x, this.pos.x, CAMERA_HOME_EPSILON) &&
        settled(this.centre.y, this.pos.y, CAMERA_HOME_EPSILON)
      ) {
        this.returning = false;
        this.following = true;
      }
    }
    let goal = this.zoomTarget;
    const run = this.cast;
    if (run) {
      const lane = run.options[run.side]?.[run.gear] ?? [];
      const frame = castFrame(this.pos.y, lane, this.cameras.main.height,
        Math.max(1, this.hostSize?.height ?? this.host.clientHeight), this.castPanelHeight, goal);
      goal = frame.zoom;
      const before = this.castCentreY ?? this.pos.y;
      this.castCentreY = this.reducedMotion ? frame.y : ease(before, frame.y, CAMERA_RETURN_RATE, delta);
    } else this.castCentreY = null;
    if (this.gesture === "pinch" || this.zoom === goal || goal <= 0) return;
    const next = run && this.reducedMotion ? goal : ease(this.zoom, goal, ZOOM_SETTLE_RATE, delta);
    this.applyZoom(settled(next, goal, ZOOM_SETTLE_EPSILON) ? goal : next);
  }

  tapAt(clientX: number, clientY: number, byMouse = false): void {
    if (!this.booted || this.travelling) return;
    this.mouseTap = byMouse;
    this.walkedToTap = false;
    // A swing plays out; a second tap would cut it off before the blade lands.
    if (this.swing) return;
    // A cast owns the farmer. Before the bite a tap reels in; after it the gauge has the screen.
    if (this.cast) {
      this.castTapped();
      return;
    }
    if (this.buildMode) {
      if (this.areaName !== "empire" && this.areaName !== "grocery" && this.areaName !== "restaurant" && this.areaName !== "farmhouse" && this.areaName !== "homestead") return;
      const rect = this.host.getBoundingClientRect();
      const map = this.cssToMap(clientX - rect.left, clientY - rect.top);
      const { tile } = this.area;
      this.callbacks.onBuildTap({ tx: Math.floor(map.x / tile), ty: Math.floor(map.y / tile) }, this.standingAt(map));
      return;
    }
    this.homeCamera();
    const rect = this.host.getBoundingClientRect();
    const map = this.cssToMap(clientX - rect.left, clientY - rect.top);
    const worker = this.areaName === "grocery" ? this.worksite?.workerAt(map) : this.areaName === "restaurant" ? this.restaurantCrew?.workerAt(map) : null;
    if (worker) {
      this.callbacks.onStaffTap(worker.name, this.mapToCss({ x: worker.x, y: worker.y - 26 }));
      return;
    }
    const sign = this.areaName === "city" ? this.citySigns.hit(this.mapToCss(map)) : undefined;
    const target: Target = sign
      ? { kind: "tag", tag: sign.tag, ...this.propApproach(sign.front) }
      : this.targetAt(map);
    if (target.kind === "tag" && target.tag === "grocery" && !this.canEnter("grocery")) {
      this.floatAt(this.mapToCss(map), "Market closed · Open 6 AM to 10 PM", "deny");
      return;
    }
    if (target.kind === "tag" && target.tag === "mall" && this.areaName === "city") {
      this.callbacks.onTownBuyerTap("general-store");
      return;
    }
    if (target.kind === "tag" && target.tag === "bakery" && this.areaName === "city") {
      this.callbacks.onRestaurantTap("bakery");
      return;
    }
    if (target.kind === "tag" && target.tag === "inn" && this.areaName === "city") {
      this.travelTo("lounge", this.specs.get("lounge")!.spawn);
      return;
    }
    if (target.kind === "tag" && this.areaName === "city" && this.citySigns.closed(target.tag)) {
      this.floatAt(this.mapToCss(map), "Closed · Look for a green Enter sign", "deny");
      return;
    }
    const named = sign ? null : this.nameOfTarget(target);
    if (named) this.landmarks.show(named, map, this.time.now, TAP_LABEL_MS);
    else this.landmarks.hide();
    if (target.kind === "tag" && target.tag === "shore") {
      this.walkToCast(map);
      return;
    }
    if (this.stick) {
      this.useWhileSteering(target, map);
      return;
    }
    const door =
      target.kind === "tag" ? this.area.exits.find((e) => e.to === target.tag) ?? this.exitUnderTap(map, target.tag)
      : target.kind === "nothing" && !(this.areaName in MAP_AREA_NAMES) ? doorBehindMat(this.area.exits, map) : undefined;
    if (door?.to === "gym" && (!this.canEnter("gym") || (map.y < door.y - 40 && !sign))) {
      this.path = [];
      this.pending = null;
      this.clearMarker();
      this.callbacks.onRevivalTap("gym");
      return;
    }
    if (door) {
      const inside = { x: door.x + door.w / 2, y: door.y + door.h / 2 };
      this.pending = null;
      this.path = findPath(this.grid, this.pos, inside);
      if (this.path.length === 0) return;
      this.callbacks.onViewMoved();
      this.drawMarker(inside);
      return;
    }
    const from = this.pos;
    const animal = target.kind === "unit" && this.isAnimal(target.id);
    const square = animal ? null : this.bedSquareOf(target);
    if (square) {
      const here = { mx: Math.floor(from.x / SOIL_TILE), my: Math.floor(from.y / SOIL_TILE) };
      const facing = tileCentre(square, SOIL_TILE);
      const worked = { ...target, face: facing } as Target;
      this.pending = worked;
      if (besideSquare(here, square)) {
        this.path = [];
        this.arrive();
        return;
      }
      const spot = workSpot(square, from, SOIL_TILE, (mx, my) => this.isOpenTile(mx, my));
      if (!spot) {
        this.pending = null;
        this.floatAt(this.mapToCss(facing), "Can't reach that from here", "deny");
        return;
      }
      this.path = findPath(this.grid, from, tileCentre(spot, SOIL_TILE));
      if (this.path.length === 0) {
        this.arrive();
        return;
      }
      this.walkedToTap = isFarTap(here, square);
      this.callbacks.onViewMoved();
      return;
    }
    if (target.kind === "nothing" && this.bedArea()) {
      this.callbacks.onUseSquare({ tile: null, unitId: null, at: this.mapToCss(map), stroke: false });
    }
    const goal =
      target.kind === "nothing"
        ? map
        : target.kind === "unit"
          ? this.besideAnimal(target.anchor)
          : target.anchor;
    this.pending = target.kind === "nothing" ? null : target;
    if (this.pending && target.kind !== "nothing" && this.inReach(target, from)) {
      this.path = [];
      this.arrive();
      return;
    }
    this.path = findPath(this.grid, from, goal);
    if (this.path.length === 0) {
      this.arrive();
      return;
    }
    this.callbacks.onViewMoved();
    this.drawMarker(this.path[this.path.length - 1]);
  }

  private dockTarget(spec: PropSpec): Extract<Target, { kind: "tag" }> {
    return { kind: "tag", tag: "dock", anchor: DOCK_CAST_SPOT, face: { x: spec.x - spec.w, y: DOCK_CAST_SPOT.y } };
  }

  private bankTarget(bank: FishingBank): Extract<Target, { kind: "tag" }> {
    return { kind: "tag", tag: "dock", anchor: bank.anchor, face: { x: bank.anchor.x + (bank.side === "left" ? -40 : 40), y: bank.anchor.y } };
  }

  private bankAt(map: Point, reach = BANK_TAP_REACH): FishingBank | null {
    if (this.areaName !== "city") return null;
    const wet = this.isPondAt(map.x, map.y);
    let best: FishingBank | null = null;
    let nearest = Infinity;
    for (const bank of CITY_BANKS) {
      const distance = Math.hypot(map.x - bank.anchor.x, map.y - bank.anchor.y);
      const out = bank.side === "left" ? bank.anchor.x - map.x : map.x - bank.anchor.x;
      const inLane = wet && out > 0 && out <= bank.maxReach + 12 && Math.abs(map.y - bank.anchor.y) <= 30;
      if (distance < nearest && (distance <= reach || inLane)) {
        best = bank;
        nearest = distance;
      }
    }
    return best;
  }

  private isPondAt = (x: number, y: number): boolean => {
    const { tile, tiles } = this.castWater;
    return tiles.has(tileKey(Math.floor(x / tile), Math.floor(y / tile)));
  };

  private shoreHere(at = this.pos): Shore | null {
    if (!this.castWater.tiles.size || this.isPondAt(at.x, at.y)) return null;
    return shoreAt(this.isPondAt, at, this.facing);
  }

  private shoreTarget(spot: Point, side: Shore["side"]): Extract<Target, { kind: "tag" }> {
    const dx = side === "left" ? -40 : side === "right" ? 40 : 0;
    const dy = side === "up" ? -40 : side === "down" ? 40 : 0;
    return { kind: "tag", tag: "shore", anchor: spot, face: { x: spot.x + dx, y: spot.y + dy } };
  }

  private shoreSpotNear(from: Point): Point | null {
    const { tile, tiles } = this.castWater;
    const skipped = new Set<string>();
    const open = (tx: number, ty: number) => this.isOpenTile(tx, ty) && !tiles.has(tileKey(tx, ty)) && !skipped.has(tileKey(tx, ty));
    // An open tile can still be cut off by a fence, or face a moored boat.
    // Only do path and lane checks on an actual press, never on hover.
    for (;;) {
      const spot = nearestShoreSpot(from, tile, open, this.isPondAt);
      if (!spot) return null;
      const end = findPath(this.grid, this.pos, spot).at(-1);
      if (end?.x === spot.x && end.y === spot.y && directions(this.castOptionsAt(spot), "rod").length) return spot;
      skipped.add(tileKey(Math.floor(spot.x / tile), Math.floor(spot.y / tile)));
    }
  }

  private waterBeside(): boolean {
    const { tile, tiles } = this.castWater;
    if (!tiles.size) return false;
    const reach = Math.ceil(NEAR_SHORE / tile);
    const tx = Math.floor(this.pos.x / tile);
    const ty = Math.floor(this.pos.y / tile);
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        if (!tiles.has(tileKey(tx + dx, ty + dy))) continue;
        const cx = (tx + dx + 0.5) * tile;
        const cy = (ty + dy + 0.5) * tile;
        if (Math.hypot(cx - this.pos.x, cy - this.pos.y) <= NEAR_SHORE) return true;
      }
    }
    return false;
  }

  private static readonly GATE_LABELS: Readonly<Record<string, string>> = { roadside: "Country Road", city: "Town Square", empire: "The Far Field", thicket: "Deep Woods" };

  /** The steps on the farm itself that get a sign of their own. */
  private static readonly OWN_SIGNS: Readonly<Record<string, Pick<GateTarget, "label" | "out">>> = {
    [WORKSHOP_GOAL]: { label: EMPIRE_BUILDINGS.woodshed.label, out: { x: 0, y: 1 } },
    [HOUSE_GOAL]: { label: "Home", out: { x: 0, y: -1 } },
    [WEED_GOAL]: { label: "Weeds", out: { x: 0, y: -1 } },
    [RAY_GOAL]: { label: "Ray", out: { x: 0, y: 1 } },
    [DOCK_GOAL]: { label: "Dock", out: { x: 0, y: 1 } },
  };

  private updateGatePointers(): void {
    const free = this.booted && !this.travelling && !this.buildMode && !this.cast;
    const targets: GateTarget[] = [];
    // Home, or a spot of the player's own on the farm there.
    const ownSign = this.townGoal ? TopdownScene.OWN_SIGNS[this.townGoal] : undefined;
    // Ray keeps his own hours, and some of them are in town.
    const rays = this.townGoal === RAY_GOAL;
    const atHome = this.townGoal === "home" || (ownSign !== undefined && !(rays && this.walkers.areaOf("ray") === "city"));
    const ownSpot = free && ownSign && (rays || this.areaName === "homestead") ? this.gateSpot(this.townGoal!) : null;
    if (ownSpot && ownSign && rays) {
      // Over his head, and gone once the farmer is beside him: a sign there only covers him.
      const beside = Math.hypot(ownSpot.x - this.pos.x, ownSpot.y - this.pos.y) <= RAY_SIGN.beside;
      if (!beside) targets.push({ to: RAY_GOAL, at: { x: ownSpot.x, y: ownSpot.y - RAY_SIGN.rise }, ...ownSign });
    } else if (ownSpot && ownSign) targets.push({ to: this.townGoal!, at: ownSpot, ...ownSign });
    const goal = ownSpot ? this.townGoal : atHome
      ? { roadside: "homestead", city: "roadside" }[this.areaName as string]
      : this.townGoal && { homestead: "roadside", roadside: "city", city: this.townGoal }[this.areaName as string];
    if (free && goal && !ownSpot && this.areaName !== "homestead") {
      const at = this.gateSpot(goal);
      const label = atHome ? "Home" : this.areaName === "city" ? nameOfTag(goal) ?? `${SEED_SELLER_NAME}’s Seeds` : AREA_NAMES.city;
      if (at && label) targets.push({ to: goal, label, at, out: goal in MAP_AREA_NAMES ? this.outwardOf(at) : { x: 0, y: 1 } });
    }
    // Two signs pointing the same way land on top of each other.
    if (free && this.areaName === "homestead" && !ownSpot) {
      for (const exit of this.area.exits) {
        const label = TopdownScene.GATE_LABELS[exit.to];
        if (label && this.canEnter(exit.to as TopdownArea)) {
          const at = { x: exit.x + exit.w / 2, y: exit.y + exit.h / 2 };
          targets.push({ to: exit.to, label: exit.to === goal ? AREA_NAMES.city : label, at, out: this.outwardOf(at) });
        }
      }
    }
    this.gates.update(targets, free, goal || null);
  }

  /** The way through to another area, or the front of a stall that has no door. */
  private gateSpot(to: string): Point | null {
    const gate = this.area.exits.find((e) => e.to === to);
    if (gate) return { x: gate.x + gate.w / 2, y: gate.y + gate.h / 2 };
    return this.standingFront(to)?.anchor ?? null;
  }

  /** What there is to walk up to at a sign that is not a gate. */
  private standingFront(to: string): Standing | null {
    switch (to) {
      case WORKSHOP_GOAL:
        return this.workshopFront();
      case WEED_GOAL:
        return this.weedFront();
      case RAY_GOAL:
        return this.personFront("ray");
      case DOCK_GOAL:
        return this.dockFront();
      default:
        return this.stallFront(to);
    }
  }

  /** Someone out and about in this area. They stop for a farmer on the way to them. */
  private personFront(name: string): Standing | null {
    const sprite = this.npcSprites.get(name)?.sprite;
    return sprite?.visible ? personTarget(name, sprite) : null;
  }

  private dockFront(): Standing | null {
    const dock = this.propImages.find(({ spec }) => spec.tag === "dock");
    return dock?.image.visible ? this.dockTarget(dock.spec) : null;
  }

  /** The garden weed by the house, or the next one over once that is pulled. */
  private weedFront(): Extract<Target, { kind: "tag" }> | null {
    const weed = KITCHEN_GARDEN_WEEDS.findLast(({ id }) => !this.landDown.has(id));
    const drawn = weed && this.propImages.find(({ spec }) => spec.tag === `land:${weed.id}`);
    return drawn?.spec.tag ? { kind: "tag", tag: drawn.spec.tag, ...this.propApproach(drawn.spec) } : null;
  }

  private workshopFront(): Extract<Target, { kind: "tag" }> | null {
    const built = this.empireBuildings.find((b) => b.kind === "woodshed" && b.area === "homestead");
    const door = built && doorTile(built.kind, built.tx, built.ty);
    if (!door) return null;
    const { tile } = this.area;
    const anchor = { x: (door.tx + 0.5) * tile, y: (door.ty + 0.5) * tile };
    return { kind: "tag", tag: "workshop:yard", buildingId: built.id, anchor, face: { x: anchor.x, y: anchor.y - tile } };
  }

  /** A stall's keeper when they are out at it, so walking up to it is also asking to buy. */
  private stallFront(tag: string): Extract<Target, { kind: "tag" }> | null {
    const front = this.propImages.find(({ spec }) => spec.tag === tag);
    if (!front) return null;
    if (tag === "market-booth") return { kind: "tag", tag, ...this.propApproach(front.spec) };
    const keeper = this.npcSprites.get(SEED_SELLER)?.sprite;
    if (!keeper?.visible) return { kind: "tag", tag, ...this.propApproach(front.spec) };
    const at = { x: keeper.x, y: keeper.y };
    return { kind: "tag", tag: "seeds", ...approachSpot(this.grid, this.pos, at, 16, 16) };
  }

  private stallTap(stall: string | undefined, at: Point): void {
    const seeds = Number(stall) < 5;
    const keeper = this.npcSprites.get(seeds ? SEED_SELLER : "hank")?.sprite;
    const out = keeper?.visible ?? false;
    if (out && Math.hypot(keeper!.x - at.x, keeper!.y - at.y) < STALL_REACH) return;
    if (out && seeds) {
      this.callbacks.onSeedSellerTap();
      return;
    }
    this.floatAt(this.mapToCss({ x: this.pos.x, y: this.pos.y - 40 }), out ? STALL_AWAY : STALL_CLOSED, "deny");
  }

  private outwardOf(at: Point): Point {
    const width = this.area.width * this.area.tile;
    const height = this.area.height * this.area.tile;
    const fromEdge = [
      { gap: at.x, out: { x: -1, y: 0 } },
      { gap: width - at.x, out: { x: 1, y: 0 } },
      { gap: at.y, out: { x: 0, y: -1 } },
      { gap: height - at.y, out: { x: 0, y: 1 } },
    ];
    return fromEdge.reduce((a, b) => (b.gap < a.gap ? b : a)).out;
  }

  private walkToGate(to: string): void {
    if (!this.booted || this.travelling || this.buildMode) return;
    const inside = this.gateSpot(to);
    if (!inside) return;
    this.homeCamera();
    this.pending = this.area.exits.some((e) => e.to === to) ? null : this.standingFront(to);
    this.path = findPath(this.grid, this.pos, inside);
    if (this.path.length === 0) {
      if (this.pending) this.arrive();
      return;
    }
    this.callbacks.onViewMoved();
    this.drawMarker(inside);
  }

  /** The way out under the finger when a tree's canopy drawn over it would otherwise take the tap. */
  private exitUnderTap(map: Point, tag: string): AreaExit | undefined {
    if (gatherKindOfTag(tag) === null) return undefined;
    return this.area.exits.find(
      (e) =>
        this.canEnter(e.to as TopdownArea) &&
        map.x >= e.x - EXIT_TAP_GRACE &&
        map.x < e.x + e.w + EXIT_TAP_GRACE &&
        map.y >= e.y - EXIT_TAP_GRACE &&
        map.y < e.y + e.h + EXIT_TAP_GRACE,
    );
  }

  private propApproach(spec: PropSpec): { anchor: Point; face: Point; reach?: Footprint } {
    const at = { x: spec.x, y: spec.y };
    if (this.areaName === "grocery" && spec.tag === "desk") {
      const spots = OWNER_SQUARES.desk.map(({ tx, ty }) => ({
        x: (tx + 0.5) * this.grid.tile, y: (ty + 0.5) * this.grid.tile,
      }));
      const distance = (spot: Point) => Math.hypot(spot.x - this.pos.x, spot.y - this.pos.y);
      return { anchor: spots.sort((a, b) => distance(a) - distance(b))[0], face: at };
    }
    const swung = spec.tag !== undefined && /^(tree|stone|land):/.test(spec.tag);
    const footprint = swung ? footprintOf(this.grid.tile, spec.blocks) : null;
    if (footprint) return { ...approachFootprint(this.grid, this.pos, at, footprint), reach: footprint };
    return approachSpot(this.grid, this.pos, at, spec.w, spec.h);
  }

  private inReach(target: Exclude<Target, { kind: "nothing" }>, from: Point): boolean {
    if (target.kind === "tag" && target.reach) return distanceToFootprint(from, target.reach) <= FOOTPRINT_REACH;
    const distance = Math.hypot(target.anchor.x - from.x, target.anchor.y - from.y);
    // A bank is a standing position. Stopping a tile short can leave no throw.
    if (target.kind === "tag" && target.tag === "shore") return distance < 1;
    if (target.kind === "tag" && target.tag === "dock") {
      if (this.areaName === "homestead" && !DOCK_PLANKS.contains(from.x, from.y)) return false;
      if (this.areaName === "city" && this.bankAt(from, REACH)?.side !== this.bankAt(target.anchor)?.side) return false;
    }
    return distance <= REACH;
  }

  private targetAt(map: Point): Target {
    // On a hunt a tap is somewhere to creep to. The trees and the gate can wait.
    if (this.hunt) return { kind: "nothing" };
    const seat = this.restaurantFloor?.deliverySeat;
    const marker = this.restaurantDeliveryMarker;
    if (seat && marker?.visible && Phaser.Geom.Rectangle.Inflate(marker.getBounds(), 8, 8).contains(map.x, map.y)) {
      const anchor = { x: marker.x, y: marker.y };
      const tile = this.area.tile;
      return { kind: "tag", tag: `restaurant-seat:${seat.id}`, anchor, face: { x: (seat.at.tx + 0.5) * tile, y: (seat.at.ty + 0.5) * tile } };
    }
    const hitImage = (image: Phaser.GameObjects.Image, pad: number) =>
      image.visible && Phaser.Geom.Rectangle.Inflate(image.getBounds(), pad, pad).contains(map.x, map.y);

    let best: { target: Target; depth: number } | null = null;
    const consider = (target: Target, depth: number) => {
      if (!best || depth > best.depth) best = { target, depth };
    };

    // Rounding them up, a tap on the herd is somewhere to walk, not an animal to work.
    if (!this.livestock.roundingUp) for (const [id, node] of this.unitNodes) {
      if (hitImage(node.sprite, 3)) consider({ kind: "unit", id, anchor: { x: node.sprite.x, y: node.sprite.y - 2 }, face: { x: node.sprite.x, y: node.sprite.y - 2 } }, node.sprite.depth + 1000);
    }
    if (best) return (best as { target: Target }).target;

    for (const [name, node] of this.npcSprites) {
      if (!node.sprite.visible) continue;
      const box = new Phaser.Geom.Rectangle(node.sprite.x - 9, node.sprite.y - 30, 18, 32);
      if (box.contains(map.x, map.y)) consider(personTarget(name, node.sprite), node.sprite.depth);
    }
    if (this.rayLetter?.active && hitImage(this.rayLetter, 10)) return { kind: "tag", tag: "ray-letter", anchor: RAY_LETTER_AT, face: RAY_LETTER_AT };
    const awaySpot = this.awaySpotAt(map);
    if (awaySpot) return awaySpot;
    if (this.busRig.hit(map)) return { kind: "tag", tag: "supply-bus", anchor: this.busRig.front, face: this.busRig.face };
    // With a tile in hand, the open square wins over a picture that only hangs across it.
    const laying = this.placesAt(map);
    const standsHere = (spec: PropSpec) =>
      Math.floor(spec.x / SOIL_TILE) === Math.floor(map.x / SOIL_TILE) && Math.floor((spec.y - 1) / SOIL_TILE) === Math.floor(map.y / SOIL_TILE);
    if (this.areaName === "homestead") {
      const { tile } = this.area;
      const fire = fireAt(this.empireBuildings, Math.floor(map.x / tile), Math.floor(map.y / tile));
      if (fire) {
        const blocks = buildingTiles(fire.kind, fire.tx, fire.ty).map(({ tx, ty }) => [tx, ty] as const);
        const reach = footprintOf(tile, blocks)!;
        const at = { x: (reach.x0 + reach.x1) / 2, y: (reach.y0 + reach.y1) / 2 };
        return { kind: "tag", tag: "campfire", buildingId: fire.id, reach, ...approachFootprint(this.grid, this.pos, at, reach) };
      }
      const counter = yardCounterAt(this.empireBuildings, Math.floor(map.x / tile), Math.floor(map.y / tile));
      if (counter) {
        const anchor = { x: (counter.door.tx + 0.5) * tile, y: (counter.door.ty + 0.5) * tile };
        consider({ kind: "tag", tag: counter.tag, buildingId: counter.id, anchor, face: { x: anchor.x, y: anchor.y - tile } }, anchor.y - tile / 2);
      }
    }
    // Land art can overlap because the sprite is taller than the tile it
    // blocks. A tap on an obstacle's base should work that obstacle instead
    // of whichever overlapping prop happens to have the greater draw depth.
    const landTarget = this.propImages
      .filter(({ spec, image }) => spec.tag?.startsWith("land:") && image.visible)
      .map(({ spec }) => ({ spec, distance: Math.hypot(map.x - spec.x, map.y - (spec.y - 6)) }))
      .filter(({ distance }) => distance <= 18)
      .sort((a, b) => a.distance - b.distance)[0];
    if (landTarget && !laying) {
      const { spec } = landTarget;
      const { anchor, face, reach } = this.propApproach(spec);
      return { kind: "tag", tag: spec.tag!, anchor, face, reach };
    }
    const emptySpot = this.propImages
      .filter(({ spec, image, stump }) => !stump && !image.visible && spec.tag !== undefined && this.spent.has(spec.tag) && gatherKindOfTag(spec.tag) !== "forage")
      .map(({ spec }) => ({ spec, distance: Math.hypot(map.x - spec.x, map.y - (spec.y - 4)) }))
      .filter(({ distance }) => distance <= 12)
      .sort((a, b) => a.distance - b.distance)[0];
    if (emptySpot && !laying) {
      const { spec } = emptySpot;
      const { anchor, face, reach } = this.propApproach(spec);
      return { kind: "tag", tag: spec.tag!, anchor, face, reach };
    }
    // A picture is a rectangle, and a house's has a lot of empty air in it: a bush standing in that air is what was
    // tapped. Only when nothing is drawn under the finger does a near miss count, for the smallest thing there.
    const under = this.propImages.filter(({ spec, image }) =>
      spec.tag !== undefined && image.visible && image.getBounds().contains(map.x, map.y) &&
      (!laying || standsHere(spec)) &&
      (this.areaName !== "city" || hitsCityFacade(spec, map, this.area.tile)) &&
      // Faded because he's behind it, so the tap is for what's behind.
      !this.seeThrough.passesTap(image, map));
    const drawn = under.filter(({ image, canopy }) => this.seeThrough.solidAt(image, map.x, map.y) || (canopy !== undefined && this.seeThrough.solidAt(canopy, map.x, map.y)));
    const missed = under.length > 0 && !best ? [under.reduce((a, b) => (b.spec.w * b.spec.h < a.spec.w * a.spec.h ? b : a))] : [];
    for (const { spec } of drawn.length > 0 ? drawn : missed) {
      if (!spec.tag) continue;
      if (this.areaName === "city" && spec.tag === "inn") {
        const door = { x: spec.x, y: spec.y + 22 };
        return { kind: "tag", tag: "inn", anchor: door, face: door };
      }
      // Walk onto the planks instead of stopping below the prop.
      if (spec.tag === "dock") {
        consider(this.dockTarget(spec), spec.y);
        continue;
      }
      if (spec.passable) {
        consider({ kind: "tag", tag: spec.tag, anchor: { x: spec.x, y: spec.y }, face: { x: spec.x, y: spec.y } }, spec.y);
        continue;
      }
      const { anchor, face, reach } = this.propApproach(spec);
      consider({ kind: "tag", tag: spec.tag, anchor, face, reach }, spec.y);
    }
    if (best) return (best as { target: Target }).target;
    const dock = DOCK_PLANKS.contains(map.x, map.y) ? this.dockFront() : null;
    if (dock) return dock;
    if (this.isPondAt(map.x, map.y)) return { kind: "tag", tag: "shore", anchor: map, face: map };
    const bank = this.bankAt(map);
    if (bank) return this.bankTarget(bank);

    const square = this.soilSquareAt(map);
    if (square) {
      const { tx, ty } = square;
      const middle = { x: tx * SOIL_TILE + SOIL_TILE / 2, y: ty * SOIL_TILE + SOIL_TILE / 2 };
      const centre = soilWorldToMap(middle, this.bedArea() ?? "homestead");
      const planted = this.unitTiles.get(soilTileKey(tx, ty));
      const node = planted ? this.unitNodes.get(planted) : undefined;
      if (planted && node) return { kind: "unit", id: planted, anchor: { x: node.sprite.x, y: node.sprite.y - 2 }, face: { x: node.sprite.x, y: node.sprite.y - 2 } };
      return { kind: "field", anchor: centre, face: centre, world: middle };
    }

    for (const zone of this.area.zones) {
      if (map.x < zone.x || map.y < zone.y || map.x >= zone.x + zone.w || map.y >= zone.y + zone.h) continue;
      if (zone.tag === "field") continue;
      if (zone.tag === "hen-spots") continue;
      return { kind: "tag", tag: zone.tag, anchor: { x: Math.round(map.x), y: Math.round(map.y) }, face: null };
    }
    return { kind: "nothing" };
  }

  private arrive(): void {
    this.clearMarker();
    const target = this.pending;
    this.pending = null;
    if (target && target.kind !== "nothing" && target.face) {
      const dx = target.face.x - this.pos.x;
      const dy = target.face.y - this.pos.y;
      if (Math.hypot(dx, dy) > 2) this.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
    }
    this.stand();
    if (!target || target.kind === "nothing") return;
    // Do not let a failed or incomplete path turn into a remote interaction.
    // `propApproach` already chooses a reachable standing point for props, so
    // the action should only fire inside the same reach window used by the
    // early-arrival fast path and by nearby-unit targeting.
    if (target.kind === "unit" && this.isAnimal(target.id)) {
      // It has been walking to meet him, so what counts is where it is now.
      const node = this.unitNodes.get(target.id);
      const at = node ? { x: node.sprite.x, y: node.sprite.y - 2 } : target.anchor;
      const met = { ...target, anchor: at, face: at };
      if (Math.hypot(at.x - this.pos.x, at.y - this.pos.y) <= ANIMAL_ARMS_LENGTH) this.fire(met);
      else this.awaiting = { target: met, until: this.time.now + ANIMAL_WAIT_MS };
      return;
    }
    if (!this.inReach(target, this.pos)) {
      this.floatAt(this.mapToCss(target.anchor), "Can't reach that from here", "deny");
      this.emote("farmer", "sweat");
      return;
    }
    this.fire(target);
  }

  private stand(): void {
    this.player.off(Phaser.Animations.Events.ANIMATION_COMPLETE, this.onActionDone);
    this.player.off(Phaser.Animations.Events.ANIMATION_COMPLETE, this.onPourDone);
    this.pourQueue = [];
    this.lastPour = null;
    // Stopping an animation never fires its "complete". Left set, this made `tapAt` ignore every tap.
    this.player.off(Phaser.Animations.Events.ANIMATION_COMPLETE, this.onSwingDone);
    this.swing = null;
    this.player.anims.stop();
    this.acting = false;
    this.player.setFrame(STANDING[this.facing]);
    this.people.stood(this.time.now);
  }

  private onSwingDone = (): void => {
    this.swing = null;
    this.onActionDone();
  };

  private onActionDone = (): void => {
    this.acting = false;
    this.frontDirty = true;
    if (this.path.length === 0) this.player.setFrame(STANDING[this.facing]);
    this.people.stood(this.time.now);
  };

  gymSession(station: GymStationId): void {
    this.loops.trigger(`gym-${station}`, this.time.now, GYM_SESSION_MS);
  }

  swingHit(tag: string, left: number, total: number, item: "wood" | "stone"): void {
    if (!this.booted) return;
    this.time.delayedCall(SWING_STRIKE_MS, () => {
      const parts = this.propImages.filter(({ spec, stump }) => spec.tag === tag && !stump);
      if (parts.length === 0) return;
      const images = parts.flatMap(({ image, canopy }) => (canopy ? [image, canopy] : [image]));
      const base = { x: parts[0].spec.x, y: parts[0].spec.y };
      if (left <= 0) {
        this.clearHealthBar(tag);
        return;
      }
      const top = Math.min(...images.map((image) => image.y - image.originY * image.displayHeight));
      this.showHealthBar(tag, base.x, Math.max(top - 4, base.y - 60), left / total);
      if (this.reducedMotion) return;
      const away = this.player.x > base.x ? -1 : 1;
      const rest = { x: base.x + away * (6 + Math.random() * 6), y: base.y + 2 + Math.random() * 3 };
      this.drops.drop(item, { x: base.x, y: base.y - 14 - Math.random() * 8 }, [rest], this.time.now);
    });
  }

  private healthBars = new Map<string, { back: Phaser.GameObjects.Rectangle; fill: Phaser.GameObjects.Rectangle; timer: Phaser.Time.TimerEvent }>();

  private clearHealthBar(tag: string): void {
    const bar = this.healthBars.get(tag);
    if (!bar) return;
    bar.timer.remove(false);
    bar.back.destroy();
    bar.fill.destroy();
    this.healthBars.delete(tag);
  }

  private showHealthBar(tag: string, x: number, y: number, fraction: number): void {
    this.clearHealthBar(tag);
    const width = 20;
    const back = this.keep(this.add.rectangle(x, y, width + 2, 4, 0x1a1210, 0.9).setDepth(HEALTH_BAR_DEPTH));
    const colour = fraction > 0.6 ? 0x6fcf5a : fraction > 0.3 ? 0xe6c04a : 0xd8523f;
    const fill = this.keep(
      this.add.rectangle(x - width / 2, y, Math.max(1, Math.round(width * fraction)), 2, colour).setOrigin(0, 0.5).setDepth(HEALTH_BAR_DEPTH + 1),
    );
    const timer = this.time.delayedCall(HEALTH_BAR_MS, () => this.clearHealthBar(tag));
    this.healthBars.set(tag, { back, fill, timer });
  }

  emote(who: EmoteTarget, kind: EmoteKind): void {
    if (!this.booted) return;
    this.people.emote(who, kind, this.time.now, this.player);
  }

  private buildCastAnims(): void {
    for (const anim of castAnims()) {
      if (this.anims.exists(anim.key)) this.anims.remove(anim.key);
      this.anims.create({
        key: anim.key,
        frames: anim.frames.map((frame) => ({ key: this.farmerKey, frame: String(frame) })),
        frameRate: 1000 / anim.frameMs,
        repeat: anim.repeat,
        yoyo: anim.yoyo,
      });
    }
  }

  setFarmerSheet(image: HTMLImageElement | null): void {
    if (!this.booted) {
      this.pendingSheet = image;
      return;
    }
    const atlas = this.cache.json.get("farmer") as { meta: { frameTags: { name: string }[] } };
    const previous = this.farmerKey;
    const key = image ? `farmer-look-${++this.lookSerial}` : "farmer";
    if (image) {
      this.textures.addAtlas(key, image, atlas);
      this.cache.json.add(key, atlas);
    }
    this.farmerKey = key;
    this.buildCastAnims();
    if (this.player) {
      this.stand();
      for (const tag of atlas.meta.frameTags) this.player.anims.remove(tag.name);
      this.player.setTexture(key, STANDING[this.facing]);
      this.anims.createFromAseprite(key, undefined, this.player);
    }
    if (previous !== "farmer" && previous !== key) {
      this.textures.remove(previous);
      this.cache.json.remove(previous);
    }
  }

  farmerAction(action: FarmerAction, impact?: TapPoint): void {
    if (!this.booted || this.cast) return;
    buzz(TOOL_BUZZ);
    const { anim, repeat } = ACTIONS[action];
    const key = `${anim}_${this.facing}`;
    const at = impact ? this.cssToMap(impact.x, impact.y) : null;
    if (action === "hoe" && at) this.time.delayedCall(HOE_STRIKE_MS, () => this.hoeImpactAt(at));
    if (action === "plant" && at && !this.reducedMotion) this.sowAt(at);
    if (action === "water") {
      // A held stroke asks again at every bed; restarting each time, the can would never tip.
      if (this.acting && this.player.anims.isPlaying && this.player.anims.currentAnim?.key === key) {
        if (at) this.pourQueue.push(at);
        return;
      }
      this.stand();
      if (at) this.pourQueue.push(at);
      this.acting = true;
      this.player.once(Phaser.Animations.Events.ANIMATION_COMPLETE, this.onPourDone);
      this.player.play({ key, repeat });
      return;
    }
    this.stand();
    this.acting = true;
    this.player.once(Phaser.Animations.Events.ANIMATION_COMPLETE, this.onActionDone);
    this.player.play({ key, repeat });
  }

  private onPourDone = (): void => {
    if (this.pourQueue.length > 0) {
      this.player.once(Phaser.Animations.Events.ANIMATION_COMPLETE, this.onPourDone);
      this.player.play({ key: `water_${this.facing}`, repeat: 0 });
      return;
    }
    this.lastPour = null;
    this.onActionDone();
  };

  private pour(): void {
    const fresh = this.pourQueue.length > 0;
    const squares = fresh ? this.pourQueue : this.lastPour ? [this.lastPour] : [];
    this.pourQueue = [];
    if (squares.length === 0) return;
    if (fresh) pourSound();
    this.lastPour = squares[squares.length - 1];
    if (this.reducedMotion) return;
    for (const square of squares.slice(0, -1)) this.splashOn(square, square);
    this.pourOnto(this.lastPour);
  }

  private pourOnto(square: Point): void {
    const facing = this.facing;
    const { at, lift } = SPOUT[facing];
    const depth = facing === "up" ? this.player.depth - 0.5 : Math.max(this.player.depth + 0.5, square.y + 1);
    for (const [index, drop] of pourDrops().entries()) {
      this.time.delayedCall(drop.delay, () => {
        const spout = { x: this.player.x + at.x, y: this.player.y + at.y };
        const land = { x: square.x + drop.land.x, y: square.y + drop.land.y };
        const bead = this.keep(this.add.rectangle(spout.x, spout.y, 1, 1, DROP_COLOURS[index % 2]).setDepth(depth));
        this.tweens.addCounter({
          from: 0,
          to: 1,
          duration: DROP_FALL_MS,
          onUpdate: (tween) => {
            const point = dropPoint(spout, lift, land, tween.getValue() ?? 1);
            bead.setPosition(point.x, point.y);
          },
          onComplete: () => {
            bead.destroy();
            if (index === 0) this.splashOn(square, land);
            else this.fleck(land);
          },
        });
      });
    }
  }

  private splashOn(square: Point, at: Point): void {
    const soak = this.keep(this.add.ellipse(square.x, square.y, 12, 6, 0x2a1a10, 0.3).setDepth(-4.6));
    const ring = this.keep(this.add.ellipse(at.x, at.y, 5, 2).setStrokeStyle(1, DROP_COLOURS[1], 0.9).setDepth(-4.5));
    this.tweens.add({
      targets: ring,
      scaleX: 2.6,
      scaleY: 2.6,
      alpha: 0,
      duration: 340,
      ease: "Quad.easeOut",
      onComplete: () => ring.destroy(),
    });
    this.tweens.add({
      targets: soak,
      alpha: 0,
      delay: 180,
      duration: 520,
      ease: "Sine.easeIn",
      onComplete: () => soak.destroy(),
    });
    this.fleck(at);
  }

  private fleck(at: Point): void {
    if (this.reducedMotion) return;
    const side = Math.random() < 0.5 ? -1 : 1;
    const bit = this.keep(this.add.rectangle(at.x, at.y, 1, 1, DROP_COLOURS[0]).setDepth(-4.4));
    this.tweens.add({
      targets: bit,
      x: at.x + side * 2,
      y: at.y - 2,
      alpha: 0,
      duration: 160,
      ease: "Quad.easeOut",
      onComplete: () => bit.destroy(),
    });
  }

  private dropBedIn(image: Phaser.GameObjects.Image): void {
    if (this.reducedMotion) return;
    const full = image.scaleX;
    image.setScale(full * BED_DROP_FROM).setAlpha(0);
    this.tweens.add({
      targets: image,
      scaleX: full,
      scaleY: full,
      alpha: 1,
      delay: HOE_STRIKE_MS,
      duration: BED_DROP_MS,
      ease: "Back.easeOut",
    });
  }

  private swingAt(tag: string, at: TapPoint): boolean {
    const [kind, detail = ""] = tag.split(":");
    const tool = swingToolFor(tag, kind === "land" ? this.landKinds.get(detail) : undefined);
    if (!tool) return false;
    const part = this.propImages.find(({ spec }) => spec.tag === tag);
    if (this.spent.has(tag)) {
      if (part) this.floatAt(this.mapToCss({ x: part.spec.x, y: part.spec.y - 16 }), kind === "stone" ? "Still re-forming" : "Still growing back", "deny");
      return false;
    }
    if (!this.callbacks.maySwing(at)) {
      this.emote("farmer", "sweat");
      return false;
    }
    this.stand();
    this.acting = true;
    this.swing = { tag, strikeAt: this.time.now + SWING_STRIKE_MS };
    this.swungAt.set(tag, this.time.now);
    this.player.once(Phaser.Animations.Events.ANIMATION_COMPLETE, this.onSwingDone);
    this.player.play({ key: `${tool}_${this.facing}`, repeat: 0 });
    swingSound();
    this.time.delayedCall(SWING_STRIKE_MS, () => this.strike(tag, tool));
    return true;
  }

  private strike(tag: string, tool: SwingTool): void {
    if (!this.reducedMotion) this.squashFarmer(1.03, 0.96, 60);
    if (tool === "pick") pickSound();
    else axeSound();
    const parts = this.propImages.filter(({ spec, stump }) => spec.tag === tag && !stump);
    if (this.holding.delete(tag)) {
      this.applyGates();
      this.breakApart(tag);
      return;
    }
    if (this.reducedMotion || parts.length === 0) return;
    const shivering = parts.filter(({ spec, image, canopy }) => !this.loops.shake(image, spec.frame, canopy));
    const images = shivering.flatMap(({ image, canopy }) => (canopy ? [image, canopy] : [image]));
    for (const image of images) {
      const x = image.x;
      this.tweens.add({ targets: image, x: { from: x + 1.5, to: x }, duration: 150, ease: "Sine.easeOut" });
    }
    const base = { x: parts[0].spec.x, y: parts[0].spec.y };
    this.chipsOff(base, tool);
    const canopy = parts.find((part) => part.canopy)?.canopy;
    if (canopy) this.leavesFall(canopy, 1 + Math.floor(Math.random() * 3));
  }

  private chipsOff(base: Point, tool: SwingTool): void {
    const away = this.player.x > base.x ? -1 : 1;
    const colours = CHIP_COLOURS[tool];
    for (let i = 0; i < CHIP_PIECES; i++) {
      const from = { x: base.x - away * 2, y: base.y - 5 - i * 2 };
      const to = { x: from.x + away * (4 + Math.random() * 6), y: base.y + 1 + Math.random() * 3 };
      const chip = this.keep(this.add.rectangle(from.x, from.y, 1, 1, colours[i % colours.length]).setDepth(base.y + 0.3));
      this.tweens.addCounter({
        from: 0,
        to: 1,
        duration: 360,
        onUpdate: (tween) => {
          const t = tween.getValue() ?? 1;
          chip.setPosition(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t - 7 * t * (1 - t) * 2);
        },
        onComplete: () => {
          this.tweens.add({ targets: chip, alpha: 0, delay: 120, duration: 120, onComplete: () => chip.destroy() });
        },
      });
    }
  }

  private leavesFall(canopy: Phaser.GameObjects.Image, count: number, from?: Point): void {
    for (let i = 0; i < count; i++) {
      const x = from ? from.x + (Math.random() - 0.5) * 20 : canopy.x + canopy.displayWidth * (0.2 + Math.random() * 0.6);
      const y = from ? from.y - Math.random() * 10 : canopy.y + canopy.displayHeight * (0.15 + Math.random() * 0.35);
      const drop = from ? 6 + Math.random() * 6 : 14 + Math.random() * 10;
      const leaf = this.keep(
        this.add.rectangle(x, y, 2, 1, LEAF_COLOURS[i % LEAF_COLOURS.length]).setDepth(canopy.depth + 0.1),
      );
      const sway = (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 3);
      this.tweens.addCounter({
        from: 0,
        to: 1,
        duration: 900 + Math.random() * 400,
        onUpdate: (tween) => {
          const t = tween.getValue() ?? 1;
          leaf.setPosition(x + Math.sin(t * Math.PI * 2) * sway, y + drop * t).setAlpha(t > 0.7 ? (1 - t) / 0.3 : 1);
        },
        onComplete: () => leaf.destroy(),
      });
    }
  }

  private breakApart(tag: string): void {
    if (this.reducedMotion) return;
    const parts = this.propImages.filter(({ spec, stump }) => spec.tag === tag && !stump);
    const images = parts.flatMap(({ image, canopy }) => (canopy ? [image, canopy] : [image]));
    if (images.length === 0) return;
    const [kind, detail = ""] = tag.split(":");
    const landKind = kind === "land" ? this.landKinds.get(detail) : undefined;
    const base = { x: parts[0].spec.x, y: parts[0].spec.y };
    if (kind === "tree" || landKind === "tree") {
      this.fell(images, base, parts.find((part) => part.canopy)?.canopy);
      return;
    }
    const wood = landKind === "scrub";
    if (wood) breakSound();
    else rockBreakSound();
    this.dustAt(base, wood ? CHIP_COLOURS.axe : CHIP_COLOURS.pick);
    const rests = chunkRests(wood ? CHUNKS_PER_BREAK.scrub : CHUNKS_PER_BREAK.rock, null);
    this.drops.drop(
      wood ? "wood" : "stone",
      { x: base.x, y: base.y - 2 },
      rests.map((rest) => ({ x: base.x + rest.x, y: base.y + rest.y })),
      this.time.now,
    );
  }

  private fell(images: Phaser.GameObjects.Image[], base: Point, canopy: Phaser.GameObjects.Image | undefined): void {
    timberSound();
    const side: FallSide = fallSide(this.player.x, base.x);
    const corner = (image: Phaser.GameObjects.Image): Point => ({
      x: image.x - image.originX * image.displayWidth,
      y: image.y - image.originY * image.displayHeight,
    });
    const top = Math.min(...images.map((image) => corner(image).y));
    const height = Math.max(16, base.y - top);
    const copies = images.map((image) => {
      const { x, y } = corner(image);
      return this.keep(
        this.add
          .image(base.x, base.y, image.texture.key, image.frame.name)
          .setScale(image.scaleX, image.scaleY)
          .setOrigin((base.x - x) / image.displayWidth, (base.y - y) / image.displayHeight)
          .setDepth(image.depth),
      );
    });
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: FELL_MS,
      onUpdate: (tween) => {
        const angle = fallAngle(tween.getValue() ?? 1, side);
        for (const copy of copies) copy.setRotation(angle);
      },
      onComplete: () => {
        treeFallSound();
        this.shake = { left: 1, ms: 160 };
        const crown = { x: base.x + side * height * 0.7, y: base.y - 2 };
        if (canopy) this.leavesFall(canopy, 10, crown);
        this.dustAt({ x: base.x + side * height * 0.4, y: base.y }, CHIP_COLOURS.axe);
        this.tweens.add({
          targets: copies,
          alpha: 0,
          duration: 180,
          onComplete: () => {
            for (const copy of copies) copy.destroy();
          },
        });
        const rests = chunkRests(CHUNKS_PER_BREAK.tree, side);
        this.drops.drop(
          "wood",
          { x: base.x + side * height * 0.35, y: base.y - 3 },
          rests.map((rest) => ({ x: base.x + rest.x, y: base.y + rest.y })),
          this.time.now,
        );
      },
    });
  }

  /** The puff a boot raises from baked earth, or kicks out of a snow drift: three specks that lift a little and are
   *  gone. */
  private stepDust(at: Point, colours: readonly number[]): void {
    if (this.reducedMotion) return;
    for (let i = 0; i < 3; i++) {
      const speck = this.keep(this.add.rectangle(at.x + (i - 1) * 3, at.y, 2, 2, colours[i % colours.length]).setDepth(at.y - 0.5).setAlpha(0.85));
      this.tweens.add({
        targets: speck,
        x: speck.x + (i - 1) * 3,
        y: at.y - 4 - Math.random() * 3,
        alpha: 0,
        duration: 380 + Math.random() * 140,
        ease: "Quad.easeOut",
        onComplete: () => speck.destroy(),
      });
    }
  }

  private dustAt(at: Point, colours: readonly number[]): void {
    if (this.reducedMotion) return;
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const speck = this.keep(this.add.rectangle(at.x, at.y - 1, 1, 1, colours[i % colours.length]).setDepth(at.y + 0.3));
      this.tweens.add({
        targets: speck,
        x: at.x + Math.cos(angle) * (6 + Math.random() * 4),
        y: at.y - 1 + Math.sin(angle) * 3 - 2,
        alpha: 0,
        duration: 320 + Math.random() * 120,
        ease: "Quad.easeOut",
        onComplete: () => speck.destroy(),
      });
    }
  }

  private cameDown(tag: string): void {
    const swung = this.swungAt.get(tag);
    if (swung === undefined || this.time.now - swung > RECENT_SWING_MS) return;
    this.swungAt.delete(tag);
    if (this.swing?.tag === tag && this.time.now < this.swing.strikeAt) {
      this.holding.add(tag);
      this.applyGates();
      return;
    }
    this.breakApart(tag);
  }

  rowImpact(tiles: readonly { tx: number; ty: number }[], kind: "hoe" | "plant" | "water"): void {
    if (!this.booted || !this.bedArea() || tiles.length === 0) return;
    if (kind === "water") {
      for (const tile of [...tiles].reverse()) {
        const corner = this.soilTilePoint(tile.tx, tile.ty);
        if (corner) this.farmerAction("water", this.mapToCss({ x: corner.x + SOIL_TILE / 2, y: corner.y + SOIL_TILE / 2 }));
      }
      return;
    }
    const strike = kind === "hoe" ? HOE_STRIKE_MS : SWING_STRIKE_MS;
    if (kind === "hoe" && !this.reducedMotion) {
      this.time.delayedCall(strike, () => {
        this.shake = { left: 1, ms: Math.min(200, 100 + tiles.length * 20) };
      });
    }
    tiles.forEach((tile, index) => {
      if (index === 0) return;
      const corner = this.soilTilePoint(tile.tx, tile.ty);
      if (!corner) return;
      const at = { x: corner.x + SOIL_TILE / 2, y: corner.y + SOIL_TILE / 2 };
      this.time.delayedCall(strike + index * ROW_RIPPLE_MS, () => {
        if (kind === "hoe") this.hoeImpactAt(at);
        else this.dustAt(at, SEED_COLOURS);
      });
    });
  }

  private sowAt(at: Point): void {
    const release = 100;
    const from = pullHands(this.player, this.facing);
    const depth = tackleDepth(this.player.depth, this.facing, 0.5);
    const seeds = [-2, 0, 2].map(dx => this.keep(
      this.add.rectangle(from.x + dx, from.y, 2, 1, 0xffdc86).setVisible(false).setDepth(depth),
    ));
    this.tweens.addCounter({
      delay: release,
      duration: SWING_STRIKE_MS - release,
      from: 0, to: 1,
      onUpdate: tween => {
        const p = pullHopPoint(tween.getValue() ?? 1, from, at, 3);
        seeds.forEach((seed, i) => seed.setVisible(true).setPosition(p.x + (i - 1) * 2, p.y + (i % 2)));
      },
      onComplete: () => {
        for (const seed of seeds) seed.destroy();
        this.dustAt(at, SEED_COLOURS);
      },
    });
  }

  private hoeImpactAt(at: Point): void {
    if (this.reducedMotion) return;
    const ring = this.keep(this.add.ellipse(at.x, at.y, 7, 3, 0xc58a55, 0.45).setDepth(at.y + 0.2));
    const clods = [-2, 0, 2].map((dx, index) =>
      this.keep(
        this.add
          .rectangle(at.x + dx, at.y - 1, 2, 2, index === 1 ? 0xe0ad6c : 0x9b653d, 0.9)
          .setDepth(at.y + 0.3),
      ),
    );
    this.tweens.add({
      targets: ring,
      alpha: 0,
      scaleX: 1.8,
      scaleY: 1.8,
      duration: 220,
      ease: "Quad.easeOut",
      onComplete: () => ring.destroy(),
    });
    this.tweens.addCounter({
      from: 0, to: 1,
      duration: 220,
      onUpdate: tween => {
        const t = tween.getValue() ?? 1;
        clods.forEach((clod, i) => {
          const end = { x: at.x + (i - 1) * 7, y: at.y + 1 };
          const p = pullHopPoint(t, at, end, i === 1 ? 7 : 4);
          clod.setPosition(p.x, p.y).setAlpha(1 - t * t);
        });
      },
      onComplete: () => clods.forEach(clod => clod.destroy()),
    });
  }

  private fire(target: Target): void {
    const cb = this.callbacks;
    if (target.kind === "unit") {
      const node = this.unitNodes.get(target.id);
      const at = node ? this.mapToCss({ x: node.sprite.x, y: node.sprite.y - node.sprite.height / 2 }) : this.mapToCss(target.anchor);
      cb.onUseSquare({ tile: this.tileOfUnit.get(target.id) ?? null, unitId: target.id, at, stroke: false, facing: this.facing, picked: this.mouseTap });
      return;
    }
    if (target.kind === "field") {
      const { tx, ty } = soilTileAt(target.world.x, target.world.y);
      cb.onUseSquare({ tile: { tx, ty }, unitId: null, at: this.mapToCss(target.anchor), stroke: false, facing: this.facing, picked: this.mouseTap, walked: this.walkedToTap });
      return;
    }
    if (target.kind === "npc") {
      this.walkers.talkTo(target.name, this.pos, this.time.now);
      const node = this.npcSprites.get(target.name);
      const at = this.mapToCss(node ? { x: node.sprite.x, y: node.sprite.y - 20 } : target.anchor);
      if (target.name === POSTMAN) return;
      if (this.areaName === "restaurant" && target.name === RESTAURANT_MANAGER) return cb.onStaffTap(target.name, at);
      if (this.areaName === "generalstore" && target.name === GENERAL_STORE_CLERK) return cb.onTownBuyerTap("general-store");
      if (target.name === "ray") cb.onRayTap(at);
      else if (MARKET_OWNER_NAMES.includes(target.name)) cb.onMarketOwnerTap();
      else this.openTownChoices(target.name);
      return;
    }
    if (target.kind !== "tag") return;
    const at = this.mapToCss({ x: target.anchor.x, y: target.anchor.y - 16 });
    const [kind, detail] = target.tag.split(":") as [string, string | undefined];
    if (this.areaName === "city" && (kind === "home" || kind === "door") && isCityHome(detail)) {
      return cb.onHomeTap?.(detail);
    }
    if (this.areaName === "city" && INSTITUTION_OF_TAG[kind]) return cb.onRevivalTap(INSTITUTION_OF_TAG[kind]);
    if (this.areaName === "gym" && kind.startsWith("gym-") && isGymStationId(kind.slice(4))) return cb.onGymTap(kind.slice(4) as GymStationId, at);
    switch (kind) {
      case "supply-bus":
        return cb.onSupplyBusTap(this.areaName === "homestead" ? "homestead" : "city", at);
      case "barn":
        return cb.onBarnTap();
      case "inn":
        return cb.onLoungeDoorTap();
      case "lounge-barkeep":
        return cb.onLoungeDoorTap();
      case "lounge-card-table":
        return cb.onLoungeCardTableTap();
      case "signpost":
        return cb.onSignpostTap();
      case "postoffice-counter":
        return cb.onSignpostTap(true);
      case "market-booth":
        return cb.onTownBuyerTap("market-booth");
      case "elevator-counter":
        return cb.onTownBuyerTap("grain-elevator");
      case "generalstore-counter":
        return cb.onTownBuyerTap("general-store");
      case "salebarn-counter":
        return cb.onTownBuyerTap("sale-barn");
      case "ray-letter":
        return cb.onRayLetterTap();
      case "workshop": {
        if (detail !== "yard") return cb.onWorkshopTap();
        if (!target.buildingId || !this.empireBuildings.some(b => b.id === target.buildingId)) return;
        this.workshopId = target.buildingId;
        return this.travelTo("workshop", this.specs.get("workshop")!.spawn);
      }
      case "well":
        return cb.onWellTap(at);
      case "away":
        return cb.onAwaySpotTap(detail ?? "");
      case "old-coop":
        return cb.onOldCoopTap(at);
      case "shore":
      case "dock":
        // The world plays the whole cast out before the shell hears anything:
        // `onDockTap` fires on the bite, not on the tap (see `beginCast`).
        return this.beginCast();
      case "tree":
        if (!this.swingAt(target.tag, at)) return;
        return cb.onTreeTap(detail ?? "", at);
      case "stone":
        if (!this.swingAt(target.tag, at)) return;
        return cb.onStoneTap(target.tag, at);
      case "forage":
        return cb.onForageTap(detail ?? "", at);
      case "land":
        if (!this.swingAt(target.tag, at)) return;
        return cb.onLandTap(detail ?? "", at);
      case "stall":
        return this.stallTap(detail, at);
      case "seeds":
        if (this.areaName === "grocery" && !this.canEnter("grocery")) {
          this.floatAt(at, "Market closed · Open 6 AM to 10 PM", "deny");
          return;
        }
        return cb.onSeedSellerTap();
      case "greenhouse":
        return cb.onGreenhouseTap();
      case "campfire":
        if (target.buildingId && !target.buildingId.startsWith("pending-")) cb.onFireTap(target.buildingId);
        return;
      case "farmhouse":
        return cb.onHouseTap(at);
      case "bed":
        return cb.onBedTap(at);
      case "jobboard":
        return cb.onJobBoardTap();
      case "bakery":
        return cb.onRestaurantTap("bakery");
      case "restaurant":
        return this.travelTo("restaurant", this.specs.get("restaurant")!.spawn);
      case "restaurant-desk":
        return cb.onRestaurantTap("desk");
      case "restaurant-fridge":
        return cb.onRestaurantTap("fridge");
      case "restaurant-prep":
        return cb.onRestaurantTap("prep");
      case "restaurant-cook":
        return cb.onRestaurantTap("cook");
      case "restaurant-plate":
        return cb.onRestaurantTap("plate");
      case "restaurant-seat":
        if (detail) return cb.onRestaurantTap({ seat: detail });
        return;
      case "customer-service":
        return cb.onStoreDeskTap("stock");
      case "desk":
        return cb.onStoreDeskTap("till");
      case "mirror":
        return cb.onMirrorTap();
      case "pen":
        return cb.onGroundTap(detail as ZoneId, at, penFeedSpot(detail as ZoneId));
    }
  }

  setUseHeld(down: boolean): void {
    if (down && this.buildMode) return;
    if (!this.booted) return;
    if (this.travelling) {
      // A press waits for the next place, but letting go always counts.
      if (!down) this.useDown = false;
      return;
    }
    if (this.cast) {
      if (this.cast.phase === "aim") {
        if (down) this.startCharge();
        else if (this.cast.chargeFrom != null) this.releaseCharge();
      } else if (down) this.castTapped();
      return;
    }
    if (this.fishingGear && this.nearWater) {
      if (down) this.walkToCast();
      return;
    }
    if (this.useDown === down) return;
    this.useDown = down;
    if (down) this.stroked.clear();
    const aimed = down ? this.aim() : null;
    if (aimed) {
      const side = this.sideOf(aimed.square);
      if (side && this.chargeable && !this.isWalking()) {
        this.facing = side;
        this.stand();
      } else {
        const tile = this.soilSquareAt(tileCentre(aimed.square, SOIL_TILE));
        if (tile) this.stroked.add(soilTileKey(tile.tx, tile.ty));
        this.tapAt(aimed.client.x, aimed.client.y, true);
        return;
      }
    }
    if (!down) {
      this.stroked.clear();
      if (this.charging !== null) {
        const row = this.chargeShown;
        this.cancelCharge();
        this.useSquare(false, row);
      }
      return;
    }
    if (this.chargeable && !this.isWalking()) {
      this.charging = this.time.now;
      this.chargeShown = false;
      return;
    }
    this.useSquare(false);
  }

  setChargeable(on: boolean): void {
    this.chargeable = on;
    if (!on) this.cancelCharge();
  }

  setSprinklerPreview(kind: SprinklerKind | null): void {
    this.sprinklerKind = kind;
    if (kind === null) this.clearSprinklerPreview();
  }

  private clearSprinklerPreview(): void {
    this.sprinklerPreview?.destroy();
    this.sprinklerPreview = null;
    this.sprinklerPreviewKey = "";
  }

  private updateSprinklerPreview(): void {
    const kind = this.sprinklerKind;
    const aimed = this.aim();
    const tile = !kind || !this.bedArea() || this.travelling ? null
      : aimed ? this.soilSquareAt(tileCentre(aimed.square, SOIL_TILE)) : this.frontSquare(false).tile;
    const standing = tile ? this.sprinklers.some((sprinkler) => sprinkler.tx === tile.tx && sprinkler.ty === tile.ty) : false;
    const shown = kind && tile && !standing && isSprinklerSoilTile(tile.tx, tile.ty);
    const key = shown ? `${kind}:${sprinklerKey(tile.tx, tile.ty)}` : "";
    if (key === this.sprinklerPreviewKey) return;
    this.clearSprinklerPreview();
    if (!shown) return;
    this.sprinklerPreviewKey = key;
    const group = this.keep(this.add.container(0, 0).setDepth(-4));
    const centre = this.soilTilePoint(tile.tx, tile.ty);
    if (centre) {
      group.add(
        this.add
          .rectangle(centre.x + SOIL_TILE / 2, centre.y + SOIL_TILE / 2, SOIL_TILE, SOIL_TILE, 0x8fd0ff, 0.3)
          .setStrokeStyle(1, 0xdff2ff, 0.9),
      );
    }
    for (const [dx, dy] of SPRINKLER_DEFS[kind].pattern) {
      const covered = { tx: tile.tx + dx, ty: tile.ty + dy };
      const at = isSprinklerSoilTile(covered.tx, covered.ty) ? this.soilTilePoint(covered.tx, covered.ty) : null;
      if (!at) continue;
      group.add(
        this.add
          .rectangle(at.x + SOIL_TILE / 2, at.y + SOIL_TILE / 2, SOIL_TILE, SOIL_TILE, 0x8fd0ff, 0.16)
          .setStrokeStyle(1, 0xdff2ff, 0.45),
      );
    }
    this.sprinklerPreview = group;
  }

  setPlacement(placement: PlacementPreview | null): void {
    if ((this.placement === null) !== (placement === null)) this.frontDirty = true;
    this.placement = placement;
    if (!placement) this.clearPlacement();
  }

  private clearPlacement(): void {
    this.placementMark?.destroy();
    this.placementMark = null;
    this.placementKey = "";
  }

  /** Nothing goes on a square he can't stand on, such as the foot of a tree. */
  private placementVerdict(square: MapTile): PlacementVerdict {
    if (!this.placement || !this.isOpenTile(square.mx, square.my)) return "no";
    return this.placement.judge(this.soilSquareAt(tileCentre(square, SOIL_TILE)));
  }

  /** Whether a tile in hand has something to do at this point. */
  private placesAt(map: Point): boolean {
    return this.placementVerdict({ mx: Math.floor(map.x / SOIL_TILE), my: Math.floor(map.y / SOIL_TILE) }) !== "no";
  }

  /** The square under the mouse, or the one the farmer faces on a touch screen. */
  private updatePlacement(): void {
    const preview = this.placement;
    if (!preview) return;
    if (!this.bedArea() || this.travelling || this.buildMode) {
      this.clearPlacement();
      return;
    }
    const aimed = this.aim();
    const square = aimed?.square ?? facedTile(this.pos, this.facing, SOIL_TILE);
    // A neighbour, a wild plant or a door there answers first, so no tile would go down.
    const answered = aimed ? aimed.target.kind !== "field" && aimed.target.kind !== "nothing" : this.frontWorld() !== null;
    const centre = tileCentre(square, SOIL_TILE);
    const verdict = answered ? "no" : this.placementVerdict(square);
    const key = `${this.areaName}:${square.mx},${square.my}:${preview.kind}:${verdict}`;
    // Over the trees so it can always be seen, but never across the farmer.
    const behindHim = Math.abs(centre.x - this.pos.x) < SOIL_TILE && centre.y < this.pos.y + SOIL_TILE / 2 && centre.y > this.pos.y - 2 * SOIL_TILE;
    const depth = behindHim ? this.player.depth - 0.5 : 10_000;
    if (key === this.placementKey) {
      this.placementMark?.setDepth(depth);
      return;
    }
    this.clearPlacement();
    this.placementKey = key;
    const group = this.keep(this.add.container(0, 0).setDepth(depth));
    const x = centre.x - SOIL_TILE / 2;
    const y = centre.y - SOIL_TILE / 2;
    if (verdict === "place") {
      // Server squares carry the Far Field offset, so the ghost joins its neighbours the way the laid piece will.
      const tx = square.mx + (this.areaName === "empire" ? FAR_FIELD_MAP_X : 0);
      const keys = new Set(this.paths.filter((piece) => piece.kind === preview.kind).map((piece) => pathKey(piece.tx, piece.ty)));
      keys.add(pathKey(tx, square.my));
      group.add(
        this.add
          .image(x, y, "floors", floorFrame(preview.kind, keys, tx, square.my))
          .setOrigin(0, 0)
          .setDisplaySize(SOIL_TILE, SOIL_TILE)
          .setAlpha(0.75),
      );
    }
    const tint = verdict === "place" ? 0x6fd35a : verdict === "pickup" ? 0xf0c24a : 0xd3543f;
    group.add(
      this.add
        .rectangle(x, y, SOIL_TILE, SOIL_TILE, tint, verdict === "place" ? 0.32 : 0.55)
        .setOrigin(0, 0)
        .setStrokeStyle(1.5, verdict === "place" ? 0xdff7c8 : tint, 1),
    );
    this.placementMark = group;
  }

  setWorkPreview(tiles: readonly { tx: number; ty: number }[]): void {
    this.workPreview?.destroy();
    this.workPreview = null;
    if (tiles.length === 0 || !this.bedArea()) return;
    const group = this.keep(this.add.container(0, 0).setDepth(-4));
    tiles.forEach(({ tx, ty }, index) => {
      const at = this.soilTilePoint(tx, ty);
      if (!at) return;
      const square = this.add
        .rectangle(at.x + SOIL_TILE / 2, at.y + SOIL_TILE / 2, SOIL_TILE, SOIL_TILE, 0x6fd35a, 0.38)
        .setStrokeStyle(1, 0xdff7c8, 0.95);
      group.add(square);
      if (this.reducedMotion) return;
      square.setAlpha(0).setScale(0.6);
      this.tweens.add({
        targets: square,
        alpha: 1,
        scale: 1,
        duration: 140,
        delay: index * 45,
        ease: "Back.easeOut",
        onComplete: () => {
          if (!square.active) return;
          this.tweens.add({ targets: square, alpha: 0.7, duration: 520, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        },
      });
    });
    group.once(Phaser.GameObjects.Events.DESTROY, () => this.tweens.killTweensOf([...group.list]));
    this.workPreview = group;
  }

  private updateCharge(time: number): void {
    if (this.charging === null) return;
    if (this.isWalking()) {
      const shown = this.chargeShown;
      this.cancelCharge();
      if (!shown) this.useSquare(false);
      return;
    }
    if (this.chargeShown || time - this.charging < CHARGE_MS) return;
    this.chargeShown = true;
    const square = this.frontSquare(false);
    this.callbacks.onUseCharge(square);
  }

  private cancelCharge(): void {
    const shown = this.chargeShown;
    this.charging = null;
    this.chargeShown = false;
    if (shown) this.callbacks.onUseCharge(null);
  }

  setFishingDepth(depth: FishingDepth): void {
    this.fishingDepth = depth;
    if (this.cast?.phase === "aim" && this.cast.chargeFrom == null) this.cast.depth = depth;
  }

  setFishingGear(gear: FishingGear | null): void {
    this.fishingGear = gear;
    const run = this.cast;
    if (run?.phase === "aim" && run.chargeFrom == null) {
      this.equipCast(run);
      this.callbacks.onChoosingGear(this.castOut(run));
    }
  }

  private nearDock(dock = this.propImages.find(({ spec }) => spec.tag === "dock")): boolean {
    if (!dock?.image.visible) return false;
    const dx = Math.max(DOCK_PLANKS.left - this.pos.x, 0, this.pos.x - DOCK_PLANKS.right);
    const dy = Math.max(DOCK_PLANKS.top - this.pos.y, 0, this.pos.y - DOCK_PLANKS.bottom);
    return Math.hypot(dx, dy) <= NEAR_WATER;
  }

  private checkNearWater(): void {
    const near = !!this.cast || (!this.travelling && this.castWater.tiles.size > 0 && (
      this.waterBeside() || this.nearDock() || this.bankAt(this.pos, NEAR_WATER) !== null
    ));
    if (near === this.nearWater) return;
    this.nearWater = near;
    this.callbacks.onNearWater(near);
  }

  /** From shore you can see where to walk. During aim the cast draws its own
   * sign with the same reach and boat clearance as the selected tackle. */
  private showFeedingWater(time: number): void {
    if (this.cast || !this.nearWater || this.travelling) {
      if (this.feedingWater?.visible) this.feedingWater.setVisible(false);
      return;
    }
    if (time < this.nextWaterFrame) return;
    this.nextWaterFrame = time + (this.reducedMotion ? 500 : 80);
    const g = this.feedingWater ??= this.keep(this.add.graphics());
    g.clear().setVisible(true).setDepth(this.player.depth - 0.1);
    const hour = this.daylight.hour();
    const day = this.routineDay() - (hour < WAKE_HOUR ? 1 : 0);
    const sign = (bank: CastOut["bank"], origin: Point, side: CastSide, maxReach: number) => {
      const feeding = feedingSpot(bank, day, hour, this.rainy);
      let lane = this.signLanes.get(origin);
      if (!lane) {
        lane = castLane(this.castWater, origin, side, "rod", maxReach);
        this.signLanes.set(origin, lane);
      }
      const landing = landingAt(lane, feeding.power);
      if (!landing) return;
      const { spot } = landing;
      drawFeedingWater(g, spot.x, spot.y, feeding.depth, false, this.reducedMotion ? 780 : time);
    };
    if (this.areaName === "city") {
      for (const bank of CITY_BANKS) {
        if (Math.hypot(bank.anchor.x - this.pos.x, bank.anchor.y - this.pos.y) <= NEAR_WATER) {
          sign(bank.side === "left" ? "west" : "east", bank.anchor, bank.side, bank.maxReach);
        }
      }
    } else if (this.areaName === "homestead") {
      const dock = this.propImages.find(({ spec }) => spec.tag === "dock");
      if (dock?.image.visible) sign("dock", DOCK_CAST_SPOT, "up", Infinity);
    }
  }

  private walkToCast(tap?: Point): void {
    if (this.swing || this.hunt || this.travelling || this.buildMode || this.cast) return;
    const from = tap ?? this.pos;
    const distance = (p: Point) => Math.hypot(p.x - from.x, p.y - from.y);
    // Resolve the actual stance first, even inside a pier's tap zone. A rod-only
    // bank still opens the kit so the player can switch out of the net.
    // Even a tap beyond casting range is just a bearing when we're already
    // at the water. Power and the local lane still decide the landing.
    const options = this.castOptionsAt(this.pos);
    if (directions(options, "rod").length) return this.beginCast(options, tap);
    if (tap && this.stick) {
      this.floatAt(this.mapToCss(tap), "Can't reach that from here", "deny");
      return;
    }

    const spot = this.shoreSpotNear(from);
    const shore = spot && this.shoreHere(spot);
    let target = spot && shore ? this.shoreTarget(spot, shore.side) : null;
    const dock = this.propImages.find(({ spec }) => spec.tag === "dock");
    if (dock?.image.visible && (tap ? distance(DOCK_CAST_SPOT) <= CAST_MAX_REACH : this.nearDock(dock))
      && (!target || distance(DOCK_CAST_SPOT) < distance(target.anchor))) {
      target = this.dockTarget(dock.spec);
    }
    const pier = tap ? this.bankAt(tap) : this.bankAt(this.pos, NEAR_WATER);
    if (pier && (!target || distance(pier.anchor) < distance(target.anchor))) target = this.bankTarget(pier);
    if (!target) {
      this.floatAt(this.mapToCss(this.pos), "No clear cast here · Move along the bank", "hint");
      return;
    }

    this.pending = target;
    this.path = findPath(this.grid, this.pos, target.anchor);
    if (this.path.length === 0) {
      this.arrive();
      return;
    }
    this.callbacks.onViewMoved();
    this.drawMarker(this.path[this.path.length - 1]);
  }

  private useSquare(stroke: boolean, row = false): void {
    const square = this.frontSquare(stroke);
    const key = square.tile ? soilTileKey(square.tile.tx, square.tile.ty) : null;
    if (!strokeWorks(stroke, key, this.stroked)) return;
    if (key !== null) this.stroked.add(key);
    this.callbacks.onUseSquare({ ...square, row, picked: this.hover !== null });
  }

  private aim(): { client: Point; map: Point; square: MapTile; target: Target } | null {
    const client = this.hover;
    if (!client) return null;
    const rect = this.host.getBoundingClientRect();
    const map = this.cssToMap(client.x - rect.left, client.y - rect.top);
    const target = this.targetAt(map);
    return { client, map, square: this.squareOf(target, map), target };
  }

  private squareOf(target: Target, map: Point): MapTile {
    return this.bedSquareOf(target) ?? { mx: Math.floor(map.x / SOIL_TILE), my: Math.floor(map.y / SOIL_TILE) };
  }

  private isNextTo(square: MapTile): boolean {
    const dx = Math.abs(square.mx - Math.floor(this.pos.x / SOIL_TILE));
    const dy = Math.abs(square.my - Math.floor(this.pos.y / SOIL_TILE));
    return Math.max(dx, dy) === 1;
  }

  private sideOf(square: MapTile): Dir | null {
    const here = { mx: Math.floor(this.pos.x / SOIL_TILE), my: Math.floor(this.pos.y / SOIL_TILE) };
    if (!besideSquare(here, square)) return null;
    return square.mx > here.mx ? "right" : square.mx < here.mx ? "left" : square.my > here.my ? "down" : "up";
  }

  private strokeAimed(): void {
    const aimed = this.aim();
    if (!aimed || this.pending || !this.isNextTo(aimed.square)) return;
    if (this.placement && !this.isOpenTile(aimed.square.mx, aimed.square.my)) return;
    const centre = tileCentre(aimed.square, SOIL_TILE);
    const tile = this.soilSquareAt(centre);
    const key = tile ? soilTileKey(tile.tx, tile.ty) : null;
    if (!strokeWorks(true, key, this.stroked) || key === null) return;
    this.stroked.add(key);
    this.facing = this.headingFor(centre.x - this.pos.x, centre.y - this.pos.y);
    this.callbacks.onUseSquare({
      tile, unitId: this.unitTiles.get(key) ?? null, at: this.mapToCss(centre), stroke: true, facing: this.facing, picked: true,
    });
  }

  private useWhileSteering(target: Target, map: Point): void {
    const square = this.squareOf(target, map);
    const near = this.bedSquareOf(target) || target.kind === "nothing"
      ? this.isNextTo(square)
      : this.inReach(target, this.pos);
    if (!near) {
      this.floatAt(this.mapToCss(map), "Can't reach that from here", "deny");
      return;
    }
    const centre = tileCentre(square, SOIL_TILE);
    this.facing = this.headingFor(centre.x - this.pos.x, centre.y - this.pos.y);
    if (target.kind !== "nothing") this.fire(target);
    else if (this.bedArea()) this.callbacks.onUseSquare({ tile: null, unitId: null, at: this.mapToCss(map), stroke: false });
  }

  private frontSquare(stroke: boolean): UseSquare {
    const faced = facedTile(this.pos, this.facing, SOIL_TILE);
    const front = tileCentre(faced, SOIL_TILE);
    const found = this.soilSquareAt(front);
    const solid = this.placement !== null && !this.isOpenTile(faced.mx, faced.my);
    const tile = found && solid && !this.hasBed(found.tx, found.ty) ? null : found;
    const key = tile ? soilTileKey(tile.tx, tile.ty) : null;
    const animal = this.livestock.roundingUp ? null : this.livestock.nearest(front, ANIMAL_REACH);
    const unitId = animal ?? (key !== null ? this.unitTiles.get(key) ?? null : this.nearestUnit());
    return { tile, unitId, at: this.mapToCss(front), stroke, facing: this.facing, world: this.frontWorld() };
  }

  private frontWorld(): SmartWorldTarget | null {
    const target = this.frontTarget;
    if (!target || this.hunt) return null;
    if (target.kind === "npc") return { kind: "interact", word: "Talk" };
    if (target.kind !== "tag") return null;
    const kind = target.tag.split(":")[0];
    if (kind === "tree") return { kind: "axe" };
    if (kind === "stone") return { kind: "pickaxe" };
    if (kind === "land") {
      const id = target.tag.split(":")[1] ?? "";
      return swingToolFor(target.tag, this.landKinds.get(id)) === "pick" ? { kind: "pickaxe" } : { kind: "axe", weed: isGardenWeed(id) };
    }
    if (kind === "forage") return { kind: "forage" };
    const word = interactWordForTag(target.tag);
    return word ? { kind: "interact", word } : null;
  }

  private checkFront(): void {
    const tx = Math.floor(this.pos.x / SOIL_TILE);
    const ty = Math.floor(this.pos.y / SOIL_TILE);
    const indoor = this.area.indoor;
    if (!this.frontDirty && tx === this.frontTx && ty === this.frontTy && this.facing === this.frontFacing && indoor === this.frontIndoor) return;
    this.frontTx = tx;
    this.frontTy = ty;
    this.frontFacing = this.facing;
    this.frontIndoor = indoor;
    this.frontDirty = false;
    this.probeFront();
  }

  private probeFront(): void {
    this.frontTarget = null;
    const mouse = document.documentElement.dataset.saInput === "mouse";
    if (!this.booted || this.travelling || this.cast || (this.area.indoor && this.areaName !== "restaurant")) {
      if (!mouse) this.placeFrontMark(null);
      this.callbacks.onFront(null);
      return;
    }
    const ahead = tileCentre(facedTile(this.pos, this.facing, SOIL_TILE), SOIL_TILE);
    const target = this.targetAt(ahead);
    if ((target.kind === "npc" || target.kind === "tag") && this.inReach(target, this.pos) && !this.spentTag(target)) {
      this.frontTarget = target;
    }
    const square = this.frontSquare(false);
    if (!mouse) this.placeFrontMark(this.smartLit ? ahead : null);
    this.callbacks.onFront({ square, world: square.world ?? null });
  }

  private spentTag(target: Target): boolean {
    return target.kind === "tag" && this.spent.has(target.tag);
  }

  setSmartHighlight(on: boolean): void {
    if (this.smartLit === on) return;
    this.smartLit = on;
    this.frontDirty = true;
  }

  private placeFrontMark(at: Point | null): void {
    if (!at) {
      this.frontMark?.setVisible(false);
      return;
    }
    if (!this.frontMark || !this.frontMark.active) {
      const mark = this.keep(this.add.graphics().setDepth(10_001));
      const edge = SOIL_TILE / 2 - 1;
      const arm = SOIL_TILE / 3;
      for (const [width, colour] of [[4, 0x202020], [2, 0xffffff]]) {
        mark.lineStyle(width, colour, 1);
        for (const x of [-1, 1]) for (const y of [-1, 1]) {
          mark.beginPath();
          mark.moveTo(x * (edge - arm), y * edge);
          mark.lineTo(x * edge, y * edge);
          mark.lineTo(x * edge, y * (edge - arm));
          mark.strokePath();
        }
      }
      this.frontMark = mark;
    }
    // Facing away, the square ahead is behind him, so its mark goes behind him too instead of across his hat.
    const depth = this.facing === "up" && Math.abs(at.y - this.pos.y) < 2 * SOIL_TILE ? this.player.depth - 0.5 : 10_001;
    this.frontMark.setPosition(at.x, at.y).setDepth(depth).setVisible(true);
  }

  useFront(): void {
    if (!this.booted || this.travelling || this.cast) return;
    this.probeFront();
    this.mouseTap = false;
    this.walkedToTap = false;
    if (this.frontTarget) this.fire(this.frontTarget);
  }

  private bedSquareOf(target: Target): MapTile | null {
    const tile = target.kind === "field" ? soilTileAt(target.world.x, target.world.y)
      : target.kind === "unit" ? this.tileOfUnit.get(target.id) : undefined;
    if (!tile) return null;
    const { mx, my } = soilToMapTile(tile.tx, tile.ty);
    return { mx: this.areaName === "empire" ? mx - FAR_FIELD_MAP_X : mx, my };
  }

  private isOpenTile(mx: number, my: number): boolean {
    if (mx < 0 || my < 0 || mx >= this.grid.width || my >= this.grid.height) return false;
    return !this.grid.blocked.has(tileKey(mx, my));
  }

  private nearestUnit(): string | null {
    let best: { id: string; distance: number } | null = null;
    for (const [id, node] of this.unitNodes) {
      if (!node.sprite.visible) continue;
      const distance = Math.hypot(node.sprite.x - this.pos.x, node.sprite.y - this.pos.y);
      if (distance <= REACH && (!best || distance < best.distance)) best = { id, distance };
    }
    return best?.id ?? null;
  }

  setHandHired(hired: boolean): void {
    this.handHired = hired;
    if (!this.booted) return;
    this.hand.setHired(hired, this.areaName);
  }

  handChores(jobs: { unitId: string; slot?: number; kind: HandJobKind }[]): void {
    if (!this.booted || this.areaName !== "homestead") return;
    this.hand.queue(jobs.flatMap(({ unitId, slot, kind }) => {
      const order = slot ?? this.units.find(unit => unit.id === unitId)?.soilSlot;
      return order == null ? [] : [{ slot: order, kind }];
    }));
  }

  setStick(push: Point | null): void {
    if (!this.booted) return;
    // The stick is DOM beside the canvas, so the gauge's grip on the canvas doesn't stop it: refuse it for the whole
    // cast.
    if (this.cast) return;
    const was = this.stick;
    this.stick = push;
    if (push) this.homeCamera();
    if (push && !was) this.callbacks.onViewMoved();
    if (!push && was) {
      if (this.stickWalking && this.path.length === 0 && !this.acting) this.stand();
      this.stickWalking = false;
    }
  }

  /** A cast, from the power bar to whatever the gauge answers. The world owns him from here: input is locked. */
  /** Straight back to the water on the side he was facing, still after the legend if that is what he lost. */
  castAgain(legend = false): void {
    if (!this.booted || this.travelling || this.isWalking() || !this.nearWater) return;
    const previous = this.cast?.side;
    if (this.cast?.phase === "show") this.finishCast();
    if (!this.cast && !this.acting) {
      this.beginCast();
      if (previous) this.setCastSide(previous);
      if (legend) this.trackLegend(true);
    }
  }

  private castOptionsAt(at: Point): CastOptions {
    const { tile } = this.castWater;
    if (!this.isOpenTile(Math.floor(at.x / tile), Math.floor(at.y / tile)) || this.isPondAt(at.x, at.y)) return {};
    const bank = this.bankAt(at, REACH);
    const shore = castOptions(this.castWater, at, this.facing, null);
    if (!bank) return shore;
    // Keep the pier's default and reach limit, but allow other clear bearings.
    const pier = castOptions(this.castWater, at, this.facing, bank);
    delete shore[bank.side];
    return { ...pier, ...shore };
  }

  private castBank(side: CastSide): CastOut["bank"] {
    if (this.areaName === "homestead" && DOCK_PLANKS.contains(this.pos.x, this.pos.y)) return "dock";
    if (this.bankAt(this.pos, REACH)?.side === side) return side === "left" ? "west" : "east";
    return "shore";
  }

  private beginCast(options = this.castOptionsAt(this.pos), tap?: Point): void {
    if (this.cast || this.travelling || this.hunt || this.buildMode) return;
    const available = directions(options, this.fishingGear ?? "rod");
    const aimed = tap && castToward(this.castWater, this.pos, tap, available);
    const side = aimed ?? available[0] ?? directions(options, "rod")[0];
    if (!side) {
      this.floatAt(this.mapToCss(this.pos), "No clear cast here · Move along the bank", "hint");
      return;
    }

    this.path = [];
    this.pending = null;
    this.stick = null;
    this.useDown = false;
    this.cancelCharge();
    this.stroked.clear();
    this.clearMarker();

    // Turned to the water before he is stood up, so the one frame between the
    // two is already the right way round.
    this.facing = side;
    this.stand();

    const bobber = this.keep(this.add.image(0, 0, floatTexture(this)).setOrigin(0.5, 0.7).setVisible(false));
    const lineGfx = this.keep(this.add.graphics());
    const hour = this.daylight.hour();
    const day = this.routineDay() - (hour < WAKE_HOUR ? 1 : 0);
    const place = this.castBank(side);
    const run: CastRun = {
      bank: place, day, rain: this.rainy, legend: false,
      spot: feedingSpot(place, day, hour, this.rainy),
      gear: this.fishingGear ?? "rod",
      hour,
      depth: this.fishingDepth,
      phase: "aim",
      side,
      options,
      at: { x: 0, y: 0 },
      power: 0,
      chargeFrom: null,
      meter: this.showMeter(),
      bobber,
      line: null,
      slack: SLACK_WAITING,
      lineGfx,
      timer: null,
      fish: null,
      drips: null,
      shadow: null,
      onDone: null,
    };
    this.cast = run;
    this.castPanelHeight = 0;
    this.host.classList.add("is-casting");
    this.callbacks.onInputLocked(true);
    this.acting = true;
    this.player.anims.stop();
    this.equipCast(run);
    this.markTarget(run);
    this.callbacks.onChoosingGear(this.castOut(run));
  }

  canChangeTackle(): boolean {
    return this.cast?.phase === "aim" && this.cast.chargeFrom == null;
  }

  setCastSide(side: CastSide): void {
    const run = this.cast;
    if (!run || run.phase !== "aim" || run.chargeFrom != null || !run.options[side]?.[run.gear].length) return;
    run.side = side;
    this.equipCast(run);
    this.callbacks.onChoosingGear(this.castOut(run));
  }

  private netStart(side: CastSide): string {
    return String(this.player.anims.get(`net_${side}`).frames[0].textureFrame);
  }

  private heldNet(side: CastSide) {
    return netPose(this.player, side, Number(this.player.frame.name) - Number(this.netStart(side)));
  }

  private equipCast(run: CastRun): void {
    run.gear = this.fishingGear ?? "rod";
    const available = directions(run.options, run.gear);
    if (!available.includes(run.side)) run.side = available[0] ?? run.side;
    const bank = this.castBank(run.side);
    if (bank !== run.bank) {
      run.bank = bank;
      if (!run.legend) run.spot = feedingSpot(bank, run.day, run.hour, run.rain);
      this.markTarget(run);
    }
    this.facing = run.side;
    if (run.gear === "net") {
      this.player.setFrame(this.netStart(run.side));
      const { centre, scale } = netPose(this.player, run.side);
      run.bobber.setTexture(castNetTexture(this)).setOrigin(0.5).setPosition(centre.x, centre.y)
        .setScale(scale.x, scale.y).setDepth(tackleDepth(this.player.depth, run.side, 0.4)).setVisible(true);
    } else {
      this.player.setFrame(aimFrame(run.side));
      run.bobber.setTexture(floatTexture(this)).setOrigin(0.5, 0.7).setScale(1).setVisible(false);
    }
  }

  private showMeter(): CastRun["meter"] {
    const root = document.createElement("div");
    root.className = "sa-cast-meter";
    const bar = document.createElement("div");
    bar.className = "sa-cast-meter-bar";
    const fill = document.createElement("div");
    fill.className = "sa-cast-meter-fill";
    const mark = document.createElement("div");
    mark.className = "sa-cast-mark";
    bar.append(fill, mark);
    const hint = document.createElement("div");
    hint.className = "sa-cast-meter-hint";
    hint.textContent = "Cast power";
    root.append(bar, hint);
    this.host.appendChild(root);
    return { root, fill, hint, mark };
  }

  cancelAim(): void {
    if (this.cast?.phase !== "aim" || this.cast.chargeFrom != null) return;
    this.callbacks.onChoosingGear(null);
    this.finishCast();
  }

  trackLegend(track: boolean): void {
    const run = this.cast;
    if (run?.phase !== "aim" || run.chargeFrom != null) return;
    run.legend = track;
    run.spot = track ? legendSpot(waterOf(this.areaName)) : feedingSpot(run.bank, run.day, run.hour, run.rain);
    if (track) run.depth = run.spot.depth;
    this.markTarget(run);
    this.callbacks.onChoosingGear(this.castOut(run));
  }

  private markTarget(run: CastRun): void {
    if (!run.meter) return;
    const { mark, hint } = run.meter;
    const { power, radius } = run.spot;
    mark.style.left = `calc(2px + (100% - 4px) * ${power - radius})`;
    mark.style.width = `calc((100% - 4px) * ${2 * radius})`;
    mark.classList.toggle("is-legend", run.legend);
    hint.textContent = run.legend ? "Release in gold" : "Release in blue";
  }

  abortCharge(): void {
    const run = this.cast;
    if (run?.phase !== "aim" || run.chargeFrom == null) return;
    run.chargeFrom = null;
    run.meter?.root.classList.remove("is-charging");
    chargeStop();
    this.setPlayerAt(this.pos);
  }

  private startCharge(): void {
    const run = this.cast;
    if (!run || run.phase !== "aim" || run.chargeFrom != null) return;
    if (!run.options[run.side]?.[run.gear].length) return;
    run.chargeFrom = this.time.now;
    run.meter?.root.classList.add("is-charging");
    chargeStart();
  }

  private releaseCharge(): void {
    const run = this.cast;
    if (!run || run.phase !== "aim" || run.chargeFrom == null) return;
    this.callbacks.onChoosingGear(null);
    run.power = castPowerAt(this.time.now - run.chargeFrom);
    run.chargeFrom = null;
    chargeStop();
    const meter = run.meter;
    run.meter = null;
    if (meter) {
      meter.fill.style.width = `${run.power * 100}%`;
      meter.root.classList.add("is-thrown");
      this.time.delayedCall(260, () => meter.root.remove());
    }
    this.setPlayerAt(this.pos);
    if (!run.legend && run.power >= PERFECT_CAST) {
      perfectCastSound();
      this.floatAt(this.mapToCss({ x: this.player.x, y: this.player.y - 40 }), "Perfect cast!", "gain", 1300);
    }
    run.phase = "cast";
    castSwishSound();
    if (run.gear === "net") {
      if (this.reducedMotion) return this.throwGear(run);
      this.player.play({ key: `net_${run.side}`, yoyo: run.side === "up" || run.side === "down" });
      return;
    }
    if (this.reducedMotion) {
      this.player.setFrame(rodOutFrame(run.side));
      return this.throwGear(run);
    }
    this.playCastAnim("cast", () => {
      if (run.phase === "cast") this.player.setFrame(rodOutFrame(run.side));
    });
  }

  private throwGear(run: CastRun): void {
    if (this.cast !== run || run.phase !== "cast") return;
    const net = run.gear === "net";
    const tip = this.castTip(run) ?? { x: this.player.x, y: this.player.y - 20 };
    const landing = landingAt(run.options[run.side]?.[run.gear] ?? [], run.power);
    if (!landing) return this.finishCast();
    const { reach, spot } = landing;
    const mesh = net ? this.heldNet(run.side) : null;
    const release = mesh?.centre ?? tip;
    if (mesh) run.bobber.setScale(mesh.scale.x, mesh.scale.y);
    const flight = fishFlight(release, spot, castApex(reach), CAST_GRAVITY);
    run.bobber.setPosition(release.x, release.y).setDepth(tackleDepth(this.player.depth, run.side, 0.4)).setVisible(true);
    run.line = createRope(tip, release);
    run.slack = 1.04;
    if (!net) lineOutStart();
    this.tweens.addCounter({
      from: 0,
      to: flight.ms,
      duration: flight.ms,
      onUpdate: (tween) => {
        if (this.cast !== run || run.phase !== "cast") return;
        const elapsed = tween.getValue() ?? flight.ms;
        const at = flight.at(elapsed);
        run.bobber.setPosition(at.x, at.y);
        if (mesh) {
          const spread = netSpread(elapsed / flight.ms, mesh.scale);
          run.bobber.setScale(spread.x, spread.y);
        }
      },
      onComplete: () => {
        if (this.cast !== run || run.phase !== "cast") return;
        lineOutStop();
        run.bobber.setPosition(spot.x, spot.y).setDepth(spot.y);
        if (net) {
          run.bobber.setScale(1).setAlpha(0.86);
          this.dropsAt(spot.x, spot.y, 12);
          waterSound();
        } else floatPlopSound();
        this.splashAt(spot.x, spot.y, net ? 2 : 1);
        this.nibbleStance(run);
      },
    });
  }

  private nibbleStance(run: CastRun): void {
    if (this.cast !== run) return;
    run.phase = "nibble";
    run.slack = SLACK_WAITING;
    this.player.anims.stop();
    if (run.gear === "net") this.player.setFrame(this.netStart(run.side));
    else if (this.reducedMotion) this.player.setFrame(rodOutFrame(run.side));
    else this.player.play({ key: castAnimKey("nibble", run.side) });
    run.bobber.setVisible(true);
    if (!this.reducedMotion) {
      this.tweens.add({
        targets: run.bobber,
        y: run.bobber.y - BOBBER_BOB_PX,
        duration: BOBBER_BOB_MS / 2,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });
    }
    // The bite and settlement must agree even if dusk falls during the wait.
    run.hour = this.daylight.hour();
    this.callbacks.onCastOut(this.castOut(run));
    const hit = onFeedingSpot(run.spot, run.depth, run.power);
    const wait = rollNibbleMs() * (hit ? 0.6 : 1);
    if (hit) this.floatAt(this.mapToCss(run.bobber), run.legend ? "On the trail!" : "Right on the shoal!", "gain");
    run.timer = this.time.delayedCall(wait, () => this.bite(run));
    this.stalkFloat(run, wait);
  }

  /**
   * The wait, made worth watching: rings off the float, and a dark shape that comes in from the
   * deep, circles, bumps the float, and is right under it when the bite comes.
   */
  private stalkFloat(run: CastRun, wait: number): void {
    const { x, y } = run.bobber;
    const ripple = (): void => {
      if (this.cast !== run || run.phase !== "nibble") return;
      this.splashAt(x, y + 1, 0.55);
      this.time.delayedCall(780, ripple);
    };
    this.time.delayedCall(420, ripple);
    if (this.reducedMotion) return;
    const silhouette = run.legend ? LEGENDS[waterOf(this.areaName)].species : "trout";
    const shadow = this.keep(this.add.image(x, y, "fish", fishFrame(silhouette)).setTint(0x0b2c46).setTintMode(Phaser.TintModes.FILL).setAlpha(0).setDepth(y - 6));
    run.shadow = shadow;
    const turns = 1.25;
    const start = Math.random() * Math.PI * 2;
    let bumped = false;
    let last = x;
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: wait,
      onUpdate: (tween) => {
        if (this.cast !== run || run.phase !== "nibble") return;
        const k = tween.getValue() ?? 1;
        const reach = 34 * (1 - k) ** 1.2 + 5;
        const angle = start + k * turns * Math.PI * 2;
        const at = { x: x + Math.cos(angle) * reach, y: y + 4 + Math.sin(angle) * reach * 0.5 };
        if (Math.abs(at.x - last) > 0.02) shadow.setFlipX(at.x < last);
        last = at.x;
        shadow.setPosition(this.snap(at.x), this.snap(at.y)).setAlpha(this.isPondAt(at.x, at.y) ? Math.min(0.42, k * 1.4) : 0).setScale(0.7 + 0.3 * k);
        if (!bumped && k > 0.62) {
          bumped = true;
          this.splashAt(x, y + 1, 0.8);
          if (run.line) twitchRope(run.line, 2);
          floatPlopSound();
        }
      },
    });
  }

  private castOut(run: CastRun): CastOut {
    return { side: run.side, directions: directions(run.options, run.gear),
      bank: run.bank, spot: run.spot, day: run.day, rain: run.rain, legend: run.legend,
      gear: run.gear, depth: run.depth, water: waterOf(this.areaName), hour: run.hour, power: run.power };
  }

  private bite(run: CastRun): void {
    if (this.cast !== run) return;
    run.phase = "tension";
    run.timer = null;
    run.slack = SLACK_TAUT;
    this.tweens.killTweensOf(run.bobber);
    run.shadow?.destroy();
    run.shadow = null;
    this.splashAt(run.bobber.x, run.bobber.y);
    this.dropsAt(run.bobber.x, run.bobber.y, 9);
    if (run.line) twitchRope(run.line, 5);
    if (!this.reducedMotion) {
      this.shake = { left: BITE_SHAKE_PX, ms: BITE_SHAKE_MS };
      this.tweens.add({ targets: run.bobber, y: run.bobber.y + BITE_DIP_PX, duration: 90, yoyo: true, ease: "Quad.easeOut" });
    }
    this.emote("farmer", "exclaim");
    if (run.gear === "rod") {
      if (!this.reducedMotion) this.player.play({ key: castAnimKey("tension", run.side) });
      reelStart(0.3);
    }
    run.at = this.mapToCss({ x: run.bobber.x, y: run.bobber.y });
    this.callbacks.onDockTap(run.at, this.castOut(run));
  }

  private castTip(run: CastRun): Point | null {
    if (run.gear === "net") return this.heldNet(run.side).hand;
    const frame = this.player.frame.name;
    const tip = ROD_TIP[String(frame)];
    return tip ? { x: this.player.x + tip.x, y: this.player.y + tip.y } : null;
  }

  private stepCast(delta: number): void {
    const run = this.cast;
    if (!run) return;
    if (run.meter && run.chargeFrom == null) {
      // An outing in the skiff can span a whole feeding spell. Keep the
      // preview live but freeze the target the instant charging starts.
      const hour = this.daylight.hour();
      const day = this.routineDay() - (hour < WAKE_HOUR ? 1 : 0);
      if (Math.floor(hour / 3) !== Math.floor(run.hour / 3) || run.rain !== this.rainy || run.day !== day) {
        run.hour = hour;
        run.day = day;
        run.rain = this.rainy;
        if (!run.legend) run.spot = feedingSpot(run.bank, day, hour, run.rain);
        this.markTarget(run);
        this.callbacks.onChoosingGear(this.castOut(run));
      }
    }
    if (run.meter) {
      if (run.chargeFrom != null) {
        const power = castPowerAt(this.time.now - run.chargeFrom);
        run.meter.fill.style.width = `${power * 100}%`;
        const hit = onFeedingSpot(run.spot, run.depth, power);
        const prompt = hit ? "Release now!" : run.legend ? "Release in gold"
          : power >= PERFECT_CAST ? "Full power!" : run.spot.depth === run.depth ? "Release in blue" : "Release to cast";
        if (run.meter.hint.textContent !== prompt) run.meter.hint.textContent = prompt;
        run.meter.root.classList.toggle("is-full", hit || (!run.legend && power >= PERFECT_CAST));
        chargePower(power);
        const jitter = !this.reducedMotion && power > 0.6 ? (Math.random() - 0.5) * 2 * (power - 0.6) * 2.5 : 0;
        this.player.setX(this.snap(this.pos.x + jitter));
      }
    }
    const gfx = run.lineGfx;
    gfx.clear();
    gfx.setDepth(tackleDepth(this.player.depth, run.side, 0.3));
    if (run.gear === "net" && !run.line && (run.phase === "aim" || run.phase === "cast")) {
      const { centre, scale } = this.heldNet(run.side);
      run.bobber.setPosition(centre.x, centre.y).setScale(scale.x, scale.y);
    }
    if (run.phase === "aim") {
      const lane = run.options[run.side]?.[run.gear] ?? [];
      const target = landingAt(lane, run.spot.power);
      if (!target) return;
      const { spot } = target;
      drawFeedingWater(gfx, spot.x, spot.y, run.spot.depth, run.legend, this.reducedMotion ? 780 : this.time.now);
      if (run.chargeFrom != null) {
        const power = castPowerAt(this.time.now - run.chargeFrom);
        const aim = landingAt(lane, power)?.spot;
        if (aim) {
          const hit = onFeedingSpot(run.spot, run.depth, power);
          gfx.lineStyle(1, hit ? 0xffda61 : 0xffffff, 0.96)
            .strokeEllipse(aim.x, aim.y, run.gear === "net" ? 36 : 12, run.gear === "net" ? 22 : 6);
          gfx.fillStyle(hit ? 0xffda61 : 0xffffff).fillCircle(aim.x, aim.y, 1.5);
        }
      }
      return;
    }
    const line = run.line;
    const tip = this.castTip(run);
    if (!line || !tip) return;
    const end = run.fish ?? run.bobber;
    const net = run.gear === "net";
    const far = { x: end.x, y: run.fish || net ? end.y : end.y - 4 };
    line.length = Math.max(0.5, distance(tip, far) * run.slack);
    if ((run.phase === "tension" || run.phase === "landing") && !this.reducedMotion && Math.random() < 0.35) {
      twitchRope(line, 1.2);
    }
    stepRope(line, tip, far, delta);
    if (net) gfx.lineStyle(1, 0xeeb96c, 0.95);
    else gfx.lineStyle(1.3 / this.zoom, 0xeef4ea, run.phase === "snap" ? 0.5 : 0.85);
    gfx.beginPath().moveTo(line.points[0].x, line.points[0].y);
    for (const point of line.points) gfx.lineTo(point.x, point.y);
    gfx.strokePath();
  }

  private stopCastSounds(): void {
    chargeStop();
    lineOutStop();
    reelStop();
  }

  endFishingCast(outcome: "landed" | "escaped"): void {
    const run = this.cast;
    if (!run || run.phase !== "tension") return;
    this.tweens.killTweensOf(run.bobber);
    if (outcome === "landed") {
      run.phase = "landing";
      if (run.gear === "rod") reelSpeed(1);
      return;
    }
    if (run.gear === "net") {
      this.reelIn(run);
      return;
    }
    run.phase = "snap";
    run.slack = SLACK_SNAPPED;
    reelStop();
    this.tweens.add({ targets: run.bobber, alpha: 0, duration: SNAP_MS * 2 });
    this.player.anims.stop();
    this.player.setFrame(rodOutFrame(run.side));
    const kick = run.side === "left" || run.side === "up" ? 3 : -3;
    const along = run.side === "up" || run.side === "down" ? "y" : "x";
    this.tweens.add({
      targets: this.player,
      [along]: this.player[along] + kick,
      duration: SNAP_MS / 2,
      yoyo: true,
      ease: "Quad.easeOut",
      onComplete: () => this.finishCast(),
    });
  }

  /** The fish a landed cast gave, or null when `catch-fish` failed. Either way this is what gives him back. */
  revealCatch(caught: RevealedFish | null): void {
    const run = this.cast;
    if (!run || run.phase !== "landing" || run.fish) return;
    if (!caught) {
      this.reelIn(run);
      return;
    }
    if (run.gear === "rod") run.bobber.setVisible(false);
    else run.bobber.setDepth(tackleDepth(this.player.depth, run.side, 0.6)).setAlpha(0.74);
    reelStop();
    run.slack = 1;
    const from = { x: run.bobber.x, y: run.bobber.y };
    this.splashAt(from.x, from.y);
    this.dropsAt(from.x, from.y, 14);
    waterSound();
    const hands = { x: this.player.x + FISH_AT_CHEST.x, y: this.player.y + FISH_AT_CHEST.y };
    const flight = fishFlight(from, hands);
    const fish = this.keep(
      this.add
        .image(from.x, from.y, "fish", fishFrame(caught.species))
        .setScale(0.75)
        .setFlipX(flight.heading < 0)
        .setDepth(tackleDepth(this.player.depth, run.side, 0.5)),
    );
    run.fish = fish;
    if (this.reducedMotion) {
      this.holdUp(run, caught);
      return;
    }
    this.player.off(Phaser.Animations.Events.ANIMATION_COMPLETE);
    if (run.gear === "rod") this.player.play({ key: castAnimKey("reel", run.side) });
    else {
      this.tweens.add({ targets: run.bobber, scaleX: 0.58, scaleY: 0.85, duration: 220 });
    }
    this.time.delayedCall(Math.min(FISH_TURN_MS, flight.ms), () => {
      if (this.cast !== run) return;
      this.facing = "down";
      fish.setDepth(this.player.depth + 0.5);
      this.player.play({ key: "hold_down" });
      this.player.anims.pause();
    });
    this.tweens.addCounter({
      from: 0,
      to: flight.ms,
      duration: flight.ms,
      onUpdate: (tween) => {
        if (this.cast !== run) return;
        const at = flight.at(tween.getValue() ?? flight.ms);
        fish.setPosition(at.x, at.y);
        if (run.gear === "net") run.bobber.setPosition(at.x, at.y);
      },
      onComplete: () => this.holdUp(run, caught),
    });
  }

  /** Straighten with the fish resting across both palms until the catch card closes. */
  private holdUp(run: CastRun, caught: RevealedFish): void {
    const fish = run.fish;
    if (this.cast !== run || !fish) return;
    if (run.gear === "net") run.bobber.setVisible(false);
    run.line = null;
    this.facing = "down";
    this.player.off(Phaser.Animations.Events.ANIMATION_COMPLETE);
    const player = this.player;
    const hold = player.anims.get("hold_down");
    const last = hold.frames.length - 1;
    const start = this.reducedMotion ? last : 0;
    player.play({ key: "hold_down", startFrame: start });
    // Keep the fingers of the equipped outfit in front of the catch. Use
    // the displayed frame so the fish never moves ahead of the arms.
    const hands = [36, 41].map(x => ({
      x,
      image: this.keep(this.add.image(player.x, player.y, player.texture.key, player.frame.name)
        .setOrigin(0.5, CHARACTER_ORIGIN_Y).setDepth(player.depth + 0.6)),
    }));
    const place = (index: number): void => {
      const off = heldOffset(index);
      for (const { image, x } of hands) image.setFrame(hold.frames[index].textureFrame).setCrop(x, 48 - index, 3, 3);
      fish.setPosition(player.x + off.x, player.y + off.y).setDepth(player.depth + 0.5);
    };
    const follow = (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame): void => {
      if (anim === hold) place(frame.index - 1);
    };
    const stopFollowing = () => player.off(Phaser.Animations.Events.ANIMATION_UPDATE, follow);
    fish.once(Phaser.GameObjects.Events.DESTROY, () => {
      stopFollowing();
      for (const { image } of hands) image.destroy();
    });
    const shown = (): void => {
      if (this.cast !== run) return;
      stopFollowing();
      place(last);
      run.phase = "show";
      run.onDone = caught.onDone ?? null;
      caught.onShown?.();
      if (!this.reducedMotion) run.drips = this.time.addEvent({ delay: DRIP_EVERY_MS, repeat: 12, callback: () => this.drip(fish) });
    };
    if (this.reducedMotion) {
      shown();
      return;
    }
    piecesSound();
    place(0);
    player.on(Phaser.Animations.Events.ANIMATION_UPDATE, follow);
    // Keep the reveal independent of a sprite being replaced during a wardrobe load.
    const liftMs = hold.frames.slice(0, last).reduce((ms, frame) => ms + frame.duration, 0);
    this.time.delayedCall(liftMs, shown);
  }

  private drip(fish: Phaser.GameObjects.Image): void {
    if (!fish.active || this.reducedMotion) return;
    const x = fish.x + Phaser.Math.Between(-4, 4);
    const y = fish.y + 2;
    const drop = this.keep(this.add.rectangle(x, y, 1, 1, 0x9fd8f2).setDepth(fish.depth - 0.1));
    this.tweens.add({
      targets: drop,
      y: y + DRIP_FALL_PX,
      alpha: 0,
      duration: DRIP_MS,
      ease: "Quad.easeIn",
      onComplete: () => drop.destroy(),
    });
  }

  dismissCatch(): void {
    if (this.cast?.phase === "show") this.putAway(this.cast);
  }

  private putAway(run: CastRun): void {
    const fish = run.fish;
    if (this.cast !== run || run.phase !== "show" || !fish) return;
    run.phase = "reel";
    run.onDone?.();
    run.onDone = null;
    run.timer?.remove();
    run.timer = null;
    run.drips?.remove();
    run.drips = null;
    this.tweens.add({
      targets: fish,
      y: this.player.y + FISH_AT_CHEST.y,
      scale: 0.4,
      alpha: 0,
      duration: this.reducedMotion ? 0 : 180,
      ease: "Quad.easeIn",
      onComplete: () => this.finishCast(),
    });
  }

  private castTapped(): void {
    const run = this.cast;
    if (!run) return;
    if (run.phase === "show") this.putAway(run);
    else this.cancelCast();
  }

  private cancelCast(): void {
    const run = this.cast;
    if (!run || !isCancellable(run.phase)) return;
    run.timer?.remove();
    run.timer = null;
    lineOutStop();
    this.reelIn(run);
  }

  private reelIn(run: CastRun): void {
    run.phase = "reel";
    run.shadow?.destroy();
    run.shadow = null;
    this.tweens.killTweensOf(run.bobber);
    run.slack = 1.05;
    if (run.gear === "net") {
      run.bobber.setAngle(0);
      this.player.anims.stop();
      this.player.setFrame(this.netStart(run.side));
      const { centre, scale } = netPose(this.player, run.side);
      this.tweens.add({
        targets: run.bobber, x: centre.x, y: centre.y, scaleX: scale.x, scaleY: scale.y,
        duration: this.reducedMotion ? 0 : REEL_IN_MS, ease: "Quad.easeIn",
        onComplete: () => { if (this.cast === run) this.finishCast(); },
      });
      return;
    }
    reelStart(1);
    const tip = this.castTip(run) ?? { x: this.player.x, y: this.player.y - 18 };
    if (run.bobber.visible) {
      this.tweens.add({ targets: run.bobber, x: tip.x, y: tip.y, duration: REEL_IN_MS, ease: "Quad.easeIn" });
    }
    this.time.delayedCall(REEL_IN_MS, () => {
      if (this.cast === run) run.bobber.setVisible(false);
    });
    this.playCastAnim("reel", () => this.finishCast());
  }

  private finishCast(): void {
    const run = this.cast;
    if (!run) return;
    this.cast = null;
    this.host.classList.remove("is-casting");
    if (this.following && !this.reducedMotion) {
      this.following = false;
      this.returning = true;
    }
    this.frontDirty = true;
    run.onDone?.();
    this.stopCastSounds();
    this.callbacks.onInputLocked(false);
    run.timer?.remove();
    run.drips?.remove();
    run.meter?.root.remove();
    run.lineGfx.destroy();
    this.tweens.killTweensOf(run.bobber);
    this.tweens.killTweensOf(this.player);
    run.bobber.destroy();
    run.shadow?.destroy();
    run.fish?.destroy();
    this.player.setScale(1);
    this.setPlayerAt(this.pos);
    this.stand();
  }

  private playCastAnim(beat: "cast" | "tension" | "reel", then: () => void): void {
    const run = this.cast;
    if (!run) return;
    this.player.off(Phaser.Animations.Events.ANIMATION_COMPLETE);
    this.player.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (this.cast === run) then();
    });
    this.player.play({ key: castAnimKey(beat, run.side) });
  }

  /** A ring spreading off the water, for a bite and again for a catch. */
  private splashAt(x: number, y: number, size = 1): void {
    const ring = this.keep(this.add.ellipse(x, y, 6, 3).setStrokeStyle(1, size < 1 ? 0xb9e6f6 : 0x6fc6f2, size < 1 ? 0.7 : 1).setDepth(y - 0.2));
    this.tweens.add({
      targets: ring,
      scaleX: 4 * size,
      scaleY: 4 * size,
      alpha: 0,
      duration: 460,
      ease: "Quad.easeOut",
      onComplete: () => ring.destroy(),
    });
  }

  /** Drops thrown up where something breaks the surface. */
  private dropsAt(x: number, y: number, count: number): void {
    if (this.reducedMotion) return;
    for (let i = 0; i < count; i += 1) {
      const drop = this.keep(this.add.rectangle(x, y, 1, 1, i % 3 === 0 ? 0xffffff : 0x9fd8f2).setDepth(y + 0.5));
      const away = (Math.random() - 0.5) * 30;
      const up = 6 + Math.random() * 14;
      this.tweens.addCounter({
        from: 0,
        to: 1,
        duration: 320 + Math.random() * 220,
        onUpdate: (tween) => {
          const k = tween.getValue() ?? 1;
          drop.setPosition(x + away * k, y - up * 4 * k * (1 - k));
        },
        onComplete: () => drop.destroy(),
      });
    }
  }

  private hostSize: { width: number; height: number } | null = null;

  setHostSize(width: number, height: number): void {
    this.hostSize = { width, height };
  }

  private scaleX(): number {
    return this.cameras.main.worldView.width / Math.max(1, this.hostSize?.width ?? this.host.clientWidth);
  }

  private scaleY(): number {
    return this.cameras.main.worldView.height / Math.max(1, this.hostSize?.height ?? this.host.clientHeight);
  }

  private cssToMap(x: number, y: number): Point {
    const view = this.cameras.main.worldView;
    return { x: view.x + x * this.scaleX(), y: view.y + y * this.scaleY() };
  }

  private mapToCss(p: Point): TapPoint {
    const view = this.cameras.main.worldView;
    return { x: (p.x - view.x) / this.scaleX(), y: (p.y - view.y) / this.scaleY() };
  }

  setUnits(units: StackAcresSceneUnit[]): void {
    this.units = units;
    this.frontDirty = true;
    if (this.booted) this.drawUnits();
  }

  setSoil(tiles: readonly SoilTile[]): void {
    this.soil = [...tiles];
    this.frontDirty = true;
    this.soilMap = createSoilMap(this.soil);
    if (!this.booted) return;
    this.applyGates();
    this.drawSoil();
    this.drawUnits();
  }

  setWoodNodes(nodes: readonly WoodNodeSnapshot[]): void {
    this.frontDirty = true;
    this.setSpent("tree:", spentTrees(nodes, serverNow()));
  }

  setStoneNodes(nodes: readonly StoneNodeSnapshot[]): void {
    this.frontDirty = true;
    this.setSpent("stone:", spentStones(nodes, serverNow()));
  }

  setForageNodes(nodes: readonly ForageNodeSnapshot[]): void {
    this.frontDirty = true;
    this.setSpent("forage:", spentForage(nodes, serverNow()));
  }

  private setSpent(prefix: string, nodes: readonly SpentNode[]): void {
    const before = new Set(this.spent.keys());
    for (const tag of before) if (tag.startsWith(prefix)) this.spent.delete(tag);
    for (const { tag, regrowAt } of nodes) this.spent.set(tag, regrowAt);
    if (!this.booted) return;
    this.applyGates();
    for (const tag of this.spent.keys()) if (tag.startsWith(prefix) && !before.has(tag)) this.settleGrowth(tag);
    for (const tag of this.spent.keys()) if (tag.startsWith(prefix) && !before.has(tag) && prefix !== "forage:") this.cameDown(tag);
    for (const tag of before) if (tag.startsWith(prefix) && !this.spent.has(tag)) this.growBack(tag);
    if (this.reducedMotion) return;
    for (const { spec, image, stump } of this.propImages) {
      if (!stump || !spec.tag?.startsWith(prefix) || before.has(spec.tag) || !this.spent.has(spec.tag)) continue;
      this.tweens.add({ targets: image, scaleY: { from: 1.35, to: 1 }, duration: 160, ease: "Quad.easeOut" });
    }
  }

  private settleGrowth(tag: string): void {
    const tween = this.growing.get(tag);
    if (!tween) return;
    tween.stop();
    this.growing.delete(tag);
    for (const part of this.growParts(tag)) {
      part.image.setScale(part.scale).setPosition(part.x, part.y).setAlpha(1);
    }
  }

  private growParts(tag: string): { image: Phaser.GameObjects.Image; scale: number; x: number; y: number }[] {
    return this.propImages
      .filter(({ spec, stump }) => spec.tag === tag && !stump)
      .flatMap(({ spec, image, canopy }) => [
        { image, scale: spec.scale, x: spec.x - spec.ax, y: spec.y - spec.ay },
        ...(canopy ? [{ image: canopy, scale: spec.scale, x: spec.x, y: spec.y }] : []),
      ]);
  }

  private growBack(tag: string): void {
    const kind = gatherKindOfTag(tag);
    if (this.reducedMotion || (kind !== "tree" && kind !== "stone")) return;
    const parts = this.growParts(tag);
    const base = this.propImages.find(({ spec, stump }) => spec.tag === tag && !stump)?.spec;
    if (!base || parts.length === 0) return;
    this.settleGrowth(tag);
    const apply = (progress: number): void => {
      const look = regrowLook(kind, progress);
      for (const part of parts) {
        if (!part.image.active) continue;
        part.image
          .setScale(part.scale * look.scale)
          .setPosition(base.x + (part.x - base.x) * look.scale, base.y + (part.y - base.y) * look.scale)
          .setAlpha(look.alpha);
      }
    };
    apply(0);
    const tween = this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: regrowMs(kind),
      onUpdate: (counter) => apply(counter.getValue() ?? 1),
      onComplete: () => this.settleGrowth(tag),
    });
    this.growing.set(tag, tween);
  }

  private regrowNodes(time: number): void {
    if (this.spent.size === 0 || time < this.nextRegrowCheck) return;
    this.nextRegrowCheck = time + 1000;
    const now = serverNow();
    const grown: string[] = [];
    for (const [tag, regrowAt] of this.spent) {
      if (regrowAt > now) continue;
      this.spent.delete(tag);
      grown.push(tag);
    }
    if (grown.length === 0) return;
    this.applyGates();
    for (const tag of grown) this.growBack(tag);
  }

  setFences(pieces: readonly FencePiece[]): void {
    this.fences = [...pieces];
    if (!this.booted) return;
    this.applyGates();
    this.drawFences();
  }

  private drawFences(): void {
    for (const image of this.fenceImages) image.destroy();
    this.fenceImages = [];
    if (this.areaName !== "homestead") return;
    const { tile } = this.area;
    const standing = new Set(this.fences.map((piece) => fenceKey(piece.tx, piece.ty)));
    for (const piece of this.fences) {
      const image = this.add
        .image(piece.tx * tile, (piece.ty + 1) * tile - FENCE_FRAME.height, "fence", fenceFrame(standing, piece.tx, piece.ty))
        .setOrigin(0, 0)
        .setDepth(piece.ty * tile + FENCE_FRAME.foot);
      this.fenceImages.push(image);
    }
  }

  setSprinklers(placed: readonly Sprinkler[]): void {
    this.sprinklers = [...placed];
    if (!this.booted) return;
    this.applyGates();
    this.drawSprinklers();
  }

  private drawSprinklers(): void {
    for (const image of this.sprinklerImages) image.destroy();
    this.sprinklerImages = [];
    const { tile } = this.area;
    for (const sprinkler of this.sprinklers) {
      const at = this.sprinklerSquare(sprinkler);
      if (!at) continue;
      const image = this.add
        .image(at.tx * tile, (at.ty + 1) * tile, `sprinkler-${sprinkler.kind}`)
        .setOrigin(0, 1)
        .setDepth((at.ty + 1) * tile - 1);
      this.sprinklerImages.push(image);
    }
  }

  private sprinklerSquare(sprinkler: Sprinkler): { tx: number; ty: number } | null {
    const area = this.bedArea();
    if (!area || !soilTileOnArea(sprinkler.tx, sprinkler.ty, area)) return null;
    const { mx, my } = soilToMapTile(sprinkler.tx, sprinkler.ty);
    return { tx: area === "empire" ? mx - FAR_FIELD_MAP_X : mx, ty: my };
  }

  setPaths(placed: readonly PathPiece[]): void {
    this.paths = [...placed];
    if (!this.booted) return;
    if (this.areaName === "empire") this.applyGates();
    this.drawPaths();
  }

  private drawPaths(): void {
    for (const image of this.pathImages) image.destroy();
    this.pathImages = [];
    this.pathSquares.clear();
    const { tile } = this.area;
    const far = this.areaName === "empire";
    if (!far && this.areaName !== "homestead") return;
    const here = this.paths.filter((piece) => (piece.tx >= FAR_FIELD_MAP_X) === far);
    // A kind only joins its own kind.
    const keys = new Map<string, Set<string>>();
    for (const piece of here) {
      const same = keys.get(piece.kind) ?? new Set<string>();
      keys.set(piece.kind, same.add(pathKey(piece.tx, piece.ty)));
    }
    for (const piece of here) {
      const x = piece.tx - (far ? FAR_FIELD_MAP_X : 0);
      this.pathSquares.set(pathKey(x, piece.ty), PATH_KIND_DEFS[piece.kind].step);
      const image = this.add
        .image(x * tile, piece.ty * tile, "floors", floorFrame(piece.kind, keys.get(piece.kind)!, piece.tx, piece.ty))
        .setOrigin(0, 0)
        .setDisplaySize(tile, tile)
        .setDepth(-6);
      this.pathImages.push(image);
    }
  }

  setPets(dogs: readonly GuardDog[], ownsCat: boolean): void {
    const unchanged = this.ownsCat === ownsCat && this.guardDogs.length === dogs.length &&
      this.guardDogs.every((dog, i) => dog.id === dogs[i].id && dog.tx === dogs[i].tx && dog.ty === dogs[i].ty);
    this.guardDogs = dogs;
    this.ownsCat = ownsCat;
    if (unchanged || !this.booted || this.areaName !== "homestead") return;
    this.applyGates();
    this.drawPets();
  }

  private drawPets(): void {
    for (const image of this.guardDogImages) image.destroy();
    this.guardDogImages = [];
    const { tile } = this.area;
    const yard: Roam = { x: 176, y: 324, w: 624, h: 124 };
    const pets: AreaAnimal[] = this.ownsCat ? [{ breed: "cat", roam: yard, start: { x: 296, y: 366 } }] : [];
    for (const dog of this.guardDogs) {
      const x = dog.tx * tile + tile / 2;
      const y = (dog.ty + 1) * tile - 2;
      if (this.buildMode) {
        const side = dog.id.charCodeAt(dog.id.length - 1) % 2 ? "left" : "right";
        const image = this.add.image(x, y, "common", `dog_${side}`).setOrigin(0.5, 1).setDepth(y);
        this.guardDogImages.push(image);
        continue;
      }
      const inYard = x >= yard.x && x <= yard.x + yard.w && y >= yard.y && y <= yard.y + yard.h;
      const roam = inYard ? yard : { x: x - 24, y: y - 24, w: 48, h: 48 };
      pets.push({ breed: "dog", roam, start: { x, y } });
    }
    this.livestock.spawnArea(pets, this.animalOpenAt);
  }

  setEmpireBuildings(buildings: readonly PlacedEmpireBuilding[]): void {
    this.empireBuildings = [...buildings];
    if (!this.booted) return;
    this.applyGates();
    this.drawBuildings();
  }

  setBuildMode(on: boolean): void {
    const was = this.buildMode;
    this.buildMode = on;
    if (was && !on && this.pannedToGhost) this.homeCamera();
    if (this.booted && this.areaName === "homestead" && was !== on && this.guardDogs.length > 0) {
      this.applyGates();
      this.drawPets();
    }
    if (this.booted && this.areaName === "restaurant" && was !== on) {
      if (on) this.closeRestaurant();
      else this.openRestaurant();
    }
    if (!this.booted || this.areaName !== "grocery" || was === on) return;
    if (on) this.stopWorksiteDemo();
    else this.openGrocery();
  }

  setBuildGhost(ghost: BuildGhost | null): void {
    const changed = this.buildGhost?.movingId !== ghost?.movingId;
    this.buildGhost = ghost;
    if (!this.booted) return;
    if (changed) this.drawBuildings();
    this.drawGhost();
    if (ghost) this.showSpot(ghost.tx, ghost.ty, EMPIRE_BUILDINGS[ghost.kind].w, EMPIRE_BUILDINGS[ghost.kind].h);
  }

  farmerTile(): Tile | null {
    if (!this.booted) return null;
    const { tile } = this.area;
    return { tx: Math.floor(this.pos.x / tile), ty: Math.floor(this.pos.y / tile) };
  }

  /** Enter the Homestead to place a greenhouse planned indoors. */
  stepOutside(): Tile | null {
    if (!this.booted || this.travelling) return null;
    const door = this.area.exits.find((exit) => exit.to === "homestead");
    if (!door) return null;
    this.path = [];
    this.pending = null;
    const spawn = this.arrivalPoint(door.to, door.spawn);
    this.travelTo(door.to, spawn);
    const { tile } = this.specs.get("homestead")!;
    return { tx: Math.floor(spawn.x / tile), ty: Math.floor(spawn.y / tile) };
  }

  private buildingBase(kind: PlacedEmpireBuilding["kind"], tx: number, ty: number): { x: number; y: number } {
    const { tile } = this.area;
    const def = EMPIRE_BUILDINGS[kind];
    return { x: (tx + def.w / 2) * tile, y: (ty + def.h) * tile };
  }

  private pieceArt(kind: EmpireBuildingKind): { texture: string; scale: number } {
    // Buildings are drawn at twice the map's pixels, yard pieces at one to one.
    return isYardDecor(kind) ? { texture: "yard-decor", scale: 1 } : { texture: "buildings", scale: 0.5 };
  }

  /** The front piece drawn at this point: a tap on a tree's crown means the tree, though it only stands on its trunk. */
  private standingAt(map: Point): string | null {
    const under = this.standing.filter(({ image }) => this.seeThrough.solidAt(image, map.x, map.y));
    return under.sort((a, b) => b.baseY - a.baseY)[0]?.id ?? null;
  }

  private clearBuildings(): void {
    for (const image of this.buildingImages) image.destroy();
    this.buildingImages = [];
    this.standing = [];
    this.movingDecor = [];
  }

  private drawBuildings(): void {
    this.clearBuildings();
    this.placeBuildings();
    this.placeLights();
    if (!this.area.indoor) this.retrackSeeThrough();
  }

  /**
   * Every glow from something set down: the farmer's own pieces, and what the square is dressed with. They are one
   * list to the daylight, so whichever of the two changes, both are handed over.
   */
  private placeLights(): void {
    const built = this.empireBuildings.flatMap(({ id, kind, area, tx, ty }) => {
      if (!isYardDecor(kind)) return [];
      const { light } = YARD_DECOR[kind];
      if (!light || area !== this.areaName || id === this.buildGhost?.movingId) return [];
      const base = this.buildingBase(kind, tx, ty);
      // The pieces that burn are the ones whose flames are animated.
      return [{ kind: light.kind, x: base.x, y: base.y - light.up, foot: base.y, fire: yardDecorFrames(kind).length > 1 }];
    });
    this.daylight.setPlacedLights([...built, ...this.dressingLights]);
  }

  private turnDecor(pieces: readonly { image: Phaser.GameObjects.Image; frames: readonly string[]; phase: number }[], time: number): void {
    for (const { image, frames, phase } of pieces) {
      const frame = frames[Math.floor(time / DECOR_FRAME_MS + phase) % frames.length];
      if (image.frame.name !== frame) image.setFrame(frame);
    }
  }

  private placeBuildings(): void {
    if (this.areaName !== "empire" && this.areaName !== "homestead") return;
    for (const building of this.empireBuildings) {
      if ((building.area ?? "empire") !== this.areaName) continue;
      if (building.id === this.buildGhost?.movingId) continue;
      if (building.kind === "fence") {
        const image = this.add.image(building.tx * this.area.tile, (building.ty + 1) * this.area.tile - FENCE_FRAME.height, "fence", 0).setOrigin(0).setDepth((building.ty + 1) * this.area.tile);
        this.buildingImages.push(image);
        continue;
      }
      const base = this.buildingBase(building.kind, building.tx, building.ty);
      const { texture, scale } = this.pieceArt(building.kind);
      const flat = isWalkedOver(building.kind);
      const image = this.add.image(base.x, base.y, texture, building.kind).setOrigin(0.5, 1).setScale(scale).setDepth(flat ? -4 : base.y);
      this.buildingImages.push(image);
      this.standing.push({ id: building.id, image, baseY: flat ? -4 : base.y });
      if (!isYardDecor(building.kind)) {
        this.buildingImages.push(this.add.image(base.x, base.y - 2, "buildings", `${building.kind}-shadow`).setScale(0.5).setDepth(-1));
        continue;
      }
      const { shade } = YARD_DECOR[building.kind];
      if (shade) this.buildingImages.push(this.add.ellipse(base.x + 2, base.y - 1, shade, 9, 0x183722, 0.28).setDepth(-1));
      const frames = yardDecorFrames(building.kind);
      if (frames.length > 1) this.movingDecor.push({ image, frames, phase: (building.tx * 7 + building.ty * 3) % frames.length });
    }
  }

  setGreenhouse(site: GreenhouseSite | null): void {
    if (site?.tx === this.greenhouse?.tx && site?.ty === this.greenhouse?.ty) return;
    this.greenhouse = site;
    this.walkers?.setGreenhouse(site);
    if (this.booted) this.redrawGreenhouse();
  }

  setGreenhouseGhost(ghost: GreenhouseGhost | null): void {
    this.greenhouseGhost = ghost;
    if (!this.booted) return;
    this.drawGreenhouseGhost();
    if (ghost) this.showSpot(ghost.tx, ghost.ty, GREENHOUSE_TILES_WIDE, GREENHOUSE_TILES_DEEP);
  }

  private redrawGreenhouse(): void {
    if (!this.placeGreenhouse()) return;
    this.retrackSeeThrough();
  }

  /** After something tall went up or came down. Whatever was faded starts solid again. */
  private retrackSeeThrough(): void {
    for (const { image, canopy, extras } of this.propImages) {
      image.setAlpha(1);
      canopy?.setAlpha(1);
      for (const extra of extras ?? []) extra.setAlpha(1);
    }
    this.trackSeeThrough();
  }

  private placeGreenhouse(): boolean {
    const standing = this.propImages.findIndex(({ spec }) => spec.tag === GREENHOUSE.tag);
    if (standing !== -1) {
      const gone = this.propImages.splice(standing, 1)[0];
      gone.image.destroy();
      for (const extra of gone.extras ?? []) extra.destroy();
    }
    if (!this.greenhouse || this.areaName !== "homestead" || !this.greenhouseArtReady()) return standing !== -1;
    const image = this.keep(this.add.image(0, 0, GREENHOUSE.texture).setOrigin(0, 0).setScale(GREENHOUSE.scale));
    const { x, y } = greenhouseFront(this.greenhouse, this.area.tile);
    const w = image.displayWidth;
    const h = image.displayHeight;
    const ax = w * GREENHOUSE.front.x;
    const ay = h * GREENHOUSE.front.y;
    image.setPosition(x - ax, y - ay).setDepth(y);
    this.propImages.push({
      spec: { frame: GREENHOUSE.texture, frames: [], x, y, ax, ay, w, h, scale: GREENHOUSE.scale, tag: GREENHOUSE.tag, blocks: [] },
      image,
    });
    return true;
  }

  private greenhouseArtReady(): boolean {
    if (this.textures.exists(GREENHOUSE.texture)) return true;
    if (this.textures.exists(GREENHOUSE.source)) {
      this.bakeGreenhouse();
      return true;
    }
    if (!this.greenhouseLoading) {
      this.greenhouseLoading = true;
      this.load.once(`filecomplete-image-${GREENHOUSE.source}`, () => {
        this.greenhouseLoading = false;
        this.redrawGreenhouse();
        this.drawGreenhouseGhost();
      });
      this.load.image(GREENHOUSE.source, GREENHOUSE.art);
      this.load.start();
    }
    return false;
  }

  private bakeGreenhouse(): void {
    const source = this.textures.get(GREENHOUSE.source).getSourceImage();
    if (!(source instanceof HTMLImageElement)) throw new Error("The Greenhouse picture did not load as an image.");
    const width = Math.round(GREENHOUSE.width / GREENHOUSE.scale);
    const height = Math.round((source.height * width) / source.width);
    let step: HTMLImageElement | HTMLCanvasElement = source;
    while (step.width / 2 >= width) step = shrunk(step, Math.round(step.width / 2), Math.round(step.height / 2));
    this.textures.addCanvas(GREENHOUSE.texture, shrunk(step, width, height));
    this.textures.remove(GREENHOUSE.source);
  }

  setOfferedAcre(acre: Acre | null): void {
    if (this.offeredAcre === acre) return;
    this.offeredAcre = acre;
    if (!this.booted) return;
    this.drawOfferedAcre();
    if (acre && this.areaName === "homestead") this.showSpot(acre.tx, acre.ty, acre.width, acre.height);
    else if (this.pannedToGhost) this.homeCamera();
  }

  private drawOfferedAcre(): void {
    this.acreOutline?.destroy();
    this.acreOutline = null;
    const acre = this.offeredAcre;
    if (!acre || this.areaName !== "homestead") return;
    const { tile } = this.area;
    this.acreOutline = this.add
      .rectangle(acre.tx * tile, acre.ty * tile, acre.width * tile, acre.height * tile, 0xf2cd5a, 0.18)
      .setOrigin(0)
      .setStrokeStyle(2, 0xf2cd5a, 0.95)
      .setDepth(1_000_000);
  }

  private drawGreenhouseGhost(): void {
    for (const object of this.greenhouseGhostObjects) object.destroy();
    this.greenhouseGhostObjects = [];
    const ghost = this.greenhouseGhost;
    if (!ghost || this.areaName !== "homestead") return;
    const { tile } = this.area;
    const colour = ghost.ok ? 0x71ad66 : 0xc84e38;
    const top = 1_000_000;
    for (const t of greenhouseSquares(ghost)) {
      this.greenhouseGhostObjects.push(
        this.add
          .rectangle(t.tx * tile + 0.5, t.ty * tile + 0.5, tile - 1, tile - 1, colour, 0.32)
          .setOrigin(0)
          .setStrokeStyle(1, colour, 0.85)
          .setDepth(top),
      );
    }
    const door = greenhouseDoor(ghost);
    this.greenhouseGhostObjects.push(
      this.add
        .rectangle(door.tx * tile + 0.5, door.ty * tile + 0.5, tile - 1, tile - 1, 0xf2cd5a, 0.25)
        .setOrigin(0)
        .setStrokeStyle(1, 0xf2cd5a, 0.9)
        .setDepth(top),
    );
    if (!this.greenhouseArtReady()) return;
    const front = greenhouseFront(ghost, tile);
    const image = this.add.image(0, 0, GREENHOUSE.texture).setOrigin(0, 0).setScale(GREENHOUSE.scale).setAlpha(0.72).setTint(ghost.ok ? 0xffffff : GHOST_BLOCKED_TINT).setDepth(top + 1);
    image.setPosition(front.x - image.displayWidth * GREENHOUSE.front.x, front.y - image.displayHeight * GREENHOUSE.front.y);
    this.greenhouseGhostObjects.push(image);
  }

  private drawGhost(): void {
    for (const object of this.ghostObjects) object.destroy();
    this.ghostObjects = [];
    this.carriedPiece = null;
    const ghost = this.buildGhost;
    if (!ghost || (this.areaName !== "empire" && this.areaName !== "homestead")) return;
    const { tile } = this.area;
    const colour = ghost.ok ? 0x71ad66 : 0xc84e38;
    const top = 1_000_000;
    // A tree would hide the one square it stands on, so a yard piece's squares are drawn over it.
    const squares = isYardDecor(ghost.kind) ? top + 2 : top;
    for (const t of buildingTiles(ghost.kind, ghost.tx, ghost.ty)) {
      this.ghostObjects.push(
        this.add
          .rectangle(t.tx * tile + 0.5, t.ty * tile + 0.5, tile - 1, tile - 1, colour, 0.32)
          .setOrigin(0)
          .setStrokeStyle(1, colour, 0.85)
          .setDepth(squares),
      );
    }
    const door = doorTile(ghost.kind, ghost.tx, ghost.ty);
    if (door) this.ghostObjects.push(
      this.add
        .rectangle(door.tx * tile + 0.5, door.ty * tile + 0.5, tile - 1, tile - 1, 0xf2cd5a, 0.25)
        .setOrigin(0)
        .setStrokeStyle(1, 0xf2cd5a, 0.9)
        .setDepth(top),
    );
    // Carry a miniature while the full footprint previews the destination.
    const piece = ghost.kind === "fence"
      ? this.add.image(0, 0, "fence", 0)
      : this.add.image(0, 0, this.pieceArt(ghost.kind).texture, ghost.kind);
    this.carriedPiece = piece.setPosition(this.player.x, this.player.y - 33)
      .setOrigin(0.5, 1).setScale(24 / Math.max(piece.width, piece.height)).setDepth(top + 3);
    this.ghostObjects.push(piece);
    const base = this.buildingBase(ghost.kind, ghost.tx, ghost.ty);
    if (ghost.kind === "fence") {
      this.ghostObjects.push(
        this.add.image(ghost.tx * tile, (ghost.ty + 1) * tile - FENCE_FRAME.height, "fence", 0).setOrigin(0).setAlpha(0.72).setDepth(top + 1),
      );
      return;
    }
    this.ghostObjects.push(
      this.add.image(base.x, base.y, this.pieceArt(ghost.kind).texture, ghost.kind).setOrigin(0.5, 1).setScale(this.pieceArt(ghost.kind).scale).setAlpha(0.72).setTint(ghost.ok ? 0xffffff : GHOST_BLOCKED_TINT).setDepth(top + 1),
    );
  }

  setLandObstacles(snapshots: readonly LandObstacleSnapshot[]): void {
    this.frontDirty = true;
    const down = new Set(snapshots.filter((snapshot) => snapshot.cleared).map((snapshot) => snapshot.id));
    const fell = [...down].filter((id) => !this.landDown.has(id));
    this.landDown = down;
    if (!this.booted) return;
    this.applyGates();
    if (this.reducedMotion) return;
    for (const id of fell) this.cameDown(`land:${id}`);
  }

  /** Called before the request goes out. The sprite leaves `unitNodes`, so the optimistic removal finds nothing and a
   *  refusal just redraws the crop. */
  pullCrop(unitId: string): void {
    const node = this.unitNodes.get(unitId);
    if (!node || !this.booted) return;
    if (this.isAnimal(unitId)) {
      this.gatherFromAnimal(unitId);
      return;
    }
    this.unitNodes.delete(unitId);
    const crop = node.sprite;
    if (this.reducedMotion) {
      crop.destroy();
      return;
    }
    this.tweens.killTweensOf(crop);
    const soil = { x: crop.x, y: crop.y };
    crop.setScale(1).setOrigin(0.5, 0.5).setY(soil.y - crop.height / 2);
    const ground = { x: crop.x, y: crop.y };
    const inFront = (): number => this.player.depth + (this.facing === "up" ? -0.5 : 0.5);
    const hands = (): Point => pullHands(this.player, this.facing);
    this.tweens.add({
      targets: crop,
      angle: { from: -8, to: 8 },
      delay: PULL_GRIP_MS,
      duration: (PULL_POP_MS - PULL_GRIP_MS) / 4,
      yoyo: true,
      repeat: 1,
    });
    this.time.delayedCall(PULL_POP_MS, () => {
      if (!crop.active) return;
      crop.setAngle(0);
      this.hoeImpactAt({ x: soil.x, y: soil.y - 1 });
      this.tweens.add({
        targets: crop,
        y: ground.y - PULL_RISE_PX,
        scaleX: 0.85,
        scaleY: 1.2,
        duration: PULL_RISE_MS,
        ease: "Quad.easeOut",
        onComplete: () => {
          if (!crop.active) return;
          const from = { x: crop.x, y: crop.y };
          const stretched = { x: crop.scaleX, y: crop.scaleY };
          crop.setDepth(inFront());
          this.tweens.addCounter({
            from: 0,
            to: 1,
            duration: PULL_CATCH_MS - PULL_POP_MS - PULL_RISE_MS,
            ease: "Sine.easeIn",
            onUpdate: (tween) => {
              if (!crop.active) return;
              const t = tween.getValue() ?? 1;
              const at = pullHopPoint(t, from, hands());
              crop
                .setPosition(at.x, at.y)
                .setScale(
                  stretched.x + (PULL_HELD_SCALE - stretched.x) * t,
                  stretched.y + (PULL_HELD_SCALE - stretched.y) * t,
                )
                .setDepth(inFront());
            },
            onComplete: () => this.catchCrop(crop, hands, inFront),
          });
        },
      });
    });
  }

  /** One at a time, always from his true size, so overlapping picks never leave him squashed. */
  private squashFarmer(scaleX: number, scaleY: number, duration: number): void {
    this.farmerSquash?.stop();
    this.player.setScale(1);
    this.farmerSquash = this.tweens.add({
      targets: this.player,
      scaleX,
      scaleY,
      duration,
      yoyo: true,
      ease: "Quad.easeOut",
      onStop: () => this.player.setScale(1),
    });
  }

  private catchCrop(crop: Phaser.GameObjects.Image, hands: () => Point, inFront: () => number): void {
    if (!crop.active) return;
    this.squashFarmer(1.04, 0.94, 70);
    this.tweens.add({
      targets: crop,
      scaleX: PULL_HELD_SCALE * 1.25,
      scaleY: PULL_HELD_SCALE * 0.75,
      duration: 70,
      yoyo: true,
      ease: "Quad.easeOut",
    });
    this.tweens.addCounter({
      from: 0,
      to: 1,
      delay: 140,
      duration: PULL_SETTLE_MS - 140,
      ease: "Quad.easeIn",
      onUpdate: (tween) => {
        if (!crop.active) return;
        const k = tween.getValue() ?? 1;
        const at = hands();
        crop.setPosition(at.x, at.y + 4 * k).setScale(PULL_HELD_SCALE * (1 - 0.8 * k)).setAlpha(1 - k).setDepth(inFront());
      },
      onComplete: () => crop.destroy(),
    });
  }

  popUnit(unitId: string): void {
    const node = this.unitNodes.get(unitId);
    if (!node || this.livestock.hop(unitId)) return;
    this.tweens.add({ targets: node.sprite, scaleX: 1.2, scaleY: 0.85, duration: 70, yoyo: true, ease: "Quad.easeOut" });
  }

  celebrate(unitIds: readonly string[]): void {
    if (unitIds.length > 0) this.emote("farmer", "sparkle");
    unitIds.forEach((id, i) => {
      const node = this.unitNodes.get(id);
      if (!node) return;
      this.time.delayedCall(i * 60, () => {
        if (this.reducedMotion) return;
        this.popUnit(id);
        for (let k = 0; k < 6; k++) {
          const angle = (Math.PI * 2 * k) / 6;
          const spark = this.keep(this.add.rectangle(node.sprite.x, node.sprite.y - 8, 2, 2, 0xdad45e).setDepth(10_001));
          this.tweens.add({
            targets: spark,
            x: node.sprite.x + Math.cos(angle) * 12,
            y: node.sprite.y - 8 + Math.sin(angle) * 12,
            alpha: 0,
            duration: 420,
            onComplete: () => spark.destroy(),
          });
        }
      });
    });
  }

  celebrateCrit(unitId: string, multiplier: number): void {
    this.celebrate([unitId]);
    buzz(CRIT_BUZZ);
    const node = this.unitNodes.get(unitId);
    if (!node) return;
    if (!this.reducedMotion) this.shake = { left: 1, ms: CRIT_SHAKE_DURATION_MS };
    this.floatAt(this.mapToCss({ x: node.sprite.x, y: node.sprite.y - node.sprite.height / 2 - 4 }), critFlashLabel(multiplier), "gain", 1300);
  }

  private lastHint: { area: TopdownArea; text: string; at: number; attempts: number } | null = null;

  floatAt(at: TapPoint, text: string, tone: "gain" | "deny" | "hint", ms = tone === "gain" ? 1100 : 1200 + text.length * 30): void {
    if (tone === "hint") {
      const now = performance.now();
      const last = this.lastHint;
      const repeated = last?.area === this.areaName && last.text === text && now - last.at <= 3500;
      const attempts = repeated ? last.attempts + 1 : 1;
      this.lastHint = { area: this.areaName, text, at: now, attempts };
      if (attempts !== 3) return;
    }
    const el = document.createElement("div");
    el.textContent = text;
    Object.assign(el.style, {
      position: "absolute",
      left: `${at.x}px`,
      top: `${at.y}px`,
      transform: "translate(-50%, -100%)",
      pointerEvents: "none",
      width: "max-content",
      maxWidth: "min(300px, 80vw)",
      textAlign: "center",
      font: "700 15px var(--font-sa-display, system-ui), system-ui, sans-serif",
      color: tone === "gain" ? "#dad45e" : "#deeed6",
      background: tone === "gain" ? "transparent" : "rgba(20, 12, 28, 0.78)",
      padding: tone === "gain" ? "0" : "3px 8px",
      borderRadius: "6px",
      textShadow: "0 1px 0 #140c1c, 0 0 3px #140c1c",
      zIndex: "5",
    } satisfies Partial<CSSStyleDeclaration>);
    this.host.appendChild(el);
    // Kept whole on the screen and off the clock and Gold, even over something at the edge of the view.
    const half = el.offsetWidth / 2 + 6;
    el.style.left = `${Math.max(half, Math.min(this.host.clientWidth - half, at.x))}px`;
    el.style.top = `${Math.max(HUD_STRIP + el.offsetHeight * 1.5, at.y)}px`;
    const animation = el.animate(
      [
        { opacity: 0, transform: "translate(-50%, -80%)" },
        { opacity: 1, transform: "translate(-50%, -110%)", offset: 0.15 },
        { opacity: 1, transform: "translate(-50%, -150%)", offset: 0.75 },
        { opacity: 0, transform: "translate(-50%, -170%)" },
      ],
      { duration: ms, easing: "ease-out" },
    );
    animation.onfinish = () => el.remove();
  }

  setZoom(zoom: number): void {
    this.fitZoom = zoom;
    if (!this.booted) {
      this.zoom = zoom;
      this.zoomTarget = zoom;
      return;
    }
    const cam = this.cameras.main;
    this.zooms = zoomRange(
      cam.width,
      cam.height,
      this.area.width * this.area.tile,
      this.area.height * this.area.tile,
      zoom,
    );
    const next = this.zoomedByPlayer ? nearestWholeZoom(this.zoomTarget, this.zooms) : this.followZoom();
    this.zoomTarget = next;
    this.applyZoom(next);
  }

  mapPin(): MapPin | null {
    let area: TopdownArea = this.areaName;
    let at: Point = this.pos;
    for (let hops = 0; this.specs.get(area)?.indoor && hops < 3; hops++) {
      const door = this.specs.get(area)?.exits[0];
      if (!door) break;
      area = door.to;
      at = this.arrivalPoint(door.to, door.spawn);
    }
    if (!(area in MAP_AREA_NAMES)) return null;
    const tile = this.specs.get(area)?.tile ?? 16;
    return { area: area as MapAreaId, x: at.x / tile, y: at.y / tile };
  }

  // ------------------------------------------------------------------ dev handle (e2e specs, never production)

  isSwinging(): boolean {
    return this.swing !== null;
  }

  clientPointFor(x: number, y: number): TapPoint {
    const rect = this.host.getBoundingClientRect();
    const at = this.mapToCss({ x, y });
    return { x: rect.left + at.x, y: rect.top + at.y };
  }

  npcPoint(name: string): Point | null {
    const node = this.npcSprites.get(name);
    return node?.sprite.visible ? { x: node.sprite.x, y: node.sprite.y - 14 } : null;
  }

  // ---------------------------------------------------------------- hunting

  /** Starts a stalk on this map (./hunt-ground.ts). False when there is no room for one here. */
  startHunt(options: HuntGroundOptions): boolean {
    this.endHunt();
    if (!this.booted || this.travelling || this.area.indoor || this.livestock.roundingUp) return false;
    this.awaiting = null;
    this.hunt = HuntGround.begin(this, this.grid, (object) => this.keep(object), this.pos, {
      ...options,
      onFled: (by) => this.floatAt(this.mapToCss({ x: this.pos.x, y: this.pos.y - 40 }), FLED_WORDS[by], "deny"),
    });
    if (!this.hunt) return false;
    this.path = [];
    this.pending = null;
    this.life.setWildlifeShown(false);
    this.frontDirty = true;
    return true;
  }

  endHunt(): void {
    this.woods.endAttempt();
    if (!this.hunt) return;
    this.hunt.end();
    this.hunt = null;
    this.life.setWildlifeShown(true);
    this.frontDirty = true;
  }

  /** The animal a tap at `client` picks, or with no tap (the Use key) the one in front of him, and how the stalk scores. */
  huntPick(client: { x: number; y: number } | null): HuntPick | null {
    const { hunt } = this;
    if (!hunt) return null;
    const animal = client ? hunt.hit(this.clientToMap(client), this.pos) : hunt.inSight(this.pos);
    return animal ? { antlers: animal.antlers, young: animal.young, stalk: hunt.score(animal, this.pos), approach: approachOf(animal, this.pos) } : null;
  }

  woodsPick(client: Point | null, weapon: HuntingWeapon): WoodsPick | null {
    if (this.areaName !== "thicket" || this.travelling || this.hunt) return null;
    return this.woods.pick(this.pos, client && this.clientToMap(client), weapon, this.farmNow());
  }

  setBinoculars(up: boolean): boolean {
    if (!this.booted || this.areaName !== "thicket" || this.travelling || this.hunt || this.cast) return false;
    if (up) {
      if (!this.callbacks.ownsBinoculars()) return false;
      this.setStick(null);
      this.path = [];
      this.pending = null;
      this.awaiting = null;
      this.stand();
      this.binocularCentre = { x: this.cityView.centerX, y: this.cityView.centerY };
    } else {
      this.binocularCentre = null;
      this.binocularLook = null;
    }
    this.placeCamera();
    return true;
  }

  panBinoculars(dxCss: number, dyCss: number): void {
    if (!this.binocularCentre) return;
    this.binocularCentre = {
      x: this.binocularCentre.x + dxCss * this.scaleX(),
      y: this.binocularCentre.y + dyCss * this.scaleY(),
    };
  }

  setBinocularLook(push: Point | null): void {
    this.binocularLook = push;
  }

  markWoodsAnimal(client: Point | null): void {
    if (!this.binocularCentre) return;
    const at = client ? this.clientToMap(client) : { x: this.cityView.centerX, y: this.cityView.centerY };
    this.woods.mark(at, this.pos, this.time.now);
  }

  woodsMarkStatus(): WoodsMarkStatus | null {
    if (this.areaName !== "thicket" || this.travelling) return null;
    return this.woods.markStatus(this.pos, this.farmNow(), !!this.binocularCentre, this.callbacks.woodsWeapon());
  }

  clearWoodsMark(): void {
    this.woods.clearMark();
  }

  beginWoodsAim(target: WoodsPick, weapon: HuntingWeapon): WoodsPick | null {
    if (this.areaName !== "thicket" || this.travelling) return null;
    const current = this.woods.pickAnimal(target, this.pos, weapon, this.farmNow());
    if (!current) return null;
    this.woods.active = current.encounter;
    this.path = [];
    this.pending = null;
    this.awaiting = null;
    return current;
  }

  /** His share of a full walk: a creep near game, 1 with no hunt on. */
  private huntPace(): number {
    if (this.hunt) return huntingPace(this.hunt.nearest(this.pos));
    const nearest = this.woods.nearest(this.pos);
    return Phaser.Math.Linear(0.38, 1, Phaser.Math.Clamp((nearest - 85) / 55, 0, 1));
  }

  private clientToMap(client: { x: number; y: number }): Point {
    const rect = this.host.getBoundingClientRect();
    return this.cssToMap(client.x - rect.left, client.y - rect.top);
  }

  huntHour(): number {
    return this.daylight.hour();
  }

  get isRaining(): boolean {
    return this.rainy;
  }

  farmerPoint(): Point {
    return { ...this.pos };
  }

  placeFarmer(area: TopdownArea, at: Point): Promise<void> {
    this.path = [];
    this.pending = null;
    return new Promise((resolve, reject) =>
      this.withArea(area, (ok) => {
        if (!ok) {
          reject(new Error(`${area} didn't load`));
          return;
        }
        this.enterArea(area, at);
        this.callbacks.onViewMoved();
        this.callbacks.onPlaceEntered(area === "restaurant" && this.restaurant?.shift.venue === "bakery" ? "The Bakery" : AREA_NAMES[area]);
        resolve();
      }),
    );
  }

  enterLounge(): Promise<void> {
    return this.placeFarmer("lounge", this.specs.get("lounge")!.spawn);
  }

  currentPlace(): MapPlaceId {
    if (this.areaName === "city" || this.areaName === "grocery" || this.areaName === "lounge" || this.areaName === "gym" || this.areaName === "postoffice" || this.areaName === "elevator" || this.areaName === "generalstore" || this.areaName === "salebarn" || this.areaName === "restaurant") return "city";
    if (this.areaName === "roadside") return "roadside";
    if (this.areaName === "thicket") return "thicket";
    if (this.areaName === "empire") return "farfield";
    return this.onCropField(this.pos) ? "cropfields" : "farmstead";
  }

  private onCropField(at: { x: number; y: number }): boolean {
    return this.areaName === "homestead" && isWildMapTile(Math.floor(at.x / SOIL_TILE), Math.floor(at.y / SOIL_TILE));
  }

  cameraState(): { zoom: number; following: boolean; centre: Point } {
    return { zoom: this.zoom, following: this.following, centre: { ...this.centre } };
  }

  handState(): { drawn: boolean; busy: boolean; at: Point } {
    return { drawn: this.hand.drawn, busy: this.hand.busy, at: this.hand.position };
  }

  isWalking(): boolean {
    return this.path.length > 0 || this.stickWalking;
  }

  nodeDrawn(tag: string): "standing" | "spent" | null {
    const parts = this.propImages.filter(({ spec }) => spec.tag === tag);
    if (parts.length === 0) return null;
    return parts.some(({ stump, image }) => !stump && image.visible) ? "standing" : "spent";
  }

  landObstaclePoint(id: string): Point | null {
    const part = this.propImages.find(({ spec }) => spec.tag === `land:${id}`);
    if (!part || !part.image.visible) return null;
    return { x: part.spec.x, y: part.spec.y - 6 };
  }

  propSight(tag: string): { base: Point; alpha: number } | null {
    const part = this.propImages.find(({ spec, stump }) => spec.tag === tag && !stump);
    if (!part) return null;
    return { base: { x: part.spec.x, y: part.spec.y }, alpha: part.image.alpha };
  }

  isBlockedAt(at: Point): boolean {
    const { tile, blocked } = this.grid;
    return blocked.has(tileKey(Math.floor(at.x / tile), Math.floor(at.y / tile)));
  }

  startWorksiteDemo(seed = 1): boolean {
    if (this.areaName !== "grocery") return false;
    this.stopWorksiteDemo();
    const layout = marketLayout(this.area as unknown as MarketArea);
    const startHour = this.daylight.hour();
    const head = GROCERY_SETTLE_MS;
    const site = new Worksite(layout, (from, to, avoid) => gridRouter(this.grid)(from, to, avoid), {
      seed,
      customerSprites: STORE_SHOPPERS,
      tuning: this.marketForSale ? quietShop(MARKET_TUNING) : this.shelvesBare ? bareShelves(MARKET_TUNING) : MARKET_TUNING,
      // Carries the farm clock forward by site time, so the site never reads the wall clock.
      hourAt: (now) => (startHour + (now - head) / STACKACRES_HOUR_MS + 24) % 24,
      shifts: true,
    });
    const names = this.grocery?.staff ?? STORE_STAFF.map((member) => member.name);
    for (const { name, job, post, profile } of staffAtPosts(names, layout.tills.length, layout.counters.length)) {
      site.hire(name, job, name, post, profile);
    }
    site.settle(head);
    this.worksite = new WorksiteCrew(this, site, this.area.tile, STANDING, (events) => this.onStoreEvents(events));
    this.paDelivered = false;
    this.paNextAt = this.time.now + PA_FIRST_MS[0] + Math.random() * (PA_FIRST_MS[1] - PA_FIRST_MS[0]);
    return true;
  }

  /** They have a chapter of their story to tell, or the next of a matter of their own. */
  private hasNews(name: string): boolean {
    const matter = PEOPLE[name]?.matter;
    if (!matter) return this.callbacks.talkSituation(name).chapter !== null;
    const day = this.routineDay();
    return matterDue(matter, recall(this.saveKey, name, day), day) !== null;
  }

  private openTownChoices(name: string): boolean {
    const node = this.npcSprites.get(name);
    if (!node) return false;
    const anchor = () => (node.sprite.visible ? { x: node.sprite.x, y: node.sprite.y } : null);
    this.choicesAt = this.time.now;
    const persona = PEOPLE[name];
    if (!persona) return false;
    const day = this.routineDay();
    const memory = recall(this.saveKey, name, day);
    const situation = this.callbacks.talkSituation(name);
    const { chapter } = situation;
    const talk = new Conversation(
      persona,
      { ...situation, visiting: this.areaName === "homestead" && this.callbacks.visitorOn(day) === name, hour: this.routineHour(), day, talks: memory.talks, lastDay: memory.lastDay, matter: memory.matter, matters: readTalkRecord(this.saveKey) },
      memory.seen,
      Math.random,
      chapter === null ? null : (SCENES[name as NpcId]?.[chapter - 1] ?? null),
    );
    const keep = () => {
      remember(this.saveKey, name, afterTalk(memory, talk.said, day, talk.matter));
      this.callbacks.onTalkRemembered();
    };
    const show = (turn: { line: string; replies: readonly Reply[]; done: boolean; told?: boolean }) => {
      this.choicesAt = this.time.now + turn.line.length * 55;
      keep();
      this.callbacks.onTownTalk({ name, text: turn.line, ms: 2200 + turn.line.length * 55 });
      if (turn.told && chapter !== null) {
        this.callbacks.onStoryHeard(name as NpcId, chapter);
        this.people.emote(name, "heart", this.time.now, this.player);
      }
      if (turn.done || turn.replies.length === 0) {
        this.choices.close();
        return;
      }
      this.choices.open(
        name,
        anchor,
        turn.replies.map((topic) => ({
          label: talk.label(topic),
          onPick: () => {
            if (topic !== "gift") {
              show(talk.ask(topic));
              return;
            }
            const { line } = talk.ask("gift");
            keep();
            this.choices.close();
            this.callbacks.onGiftTo(name as NpcId, line);
          },
        })),
      );
    };
    show(talk.open());
    return true;
  }

  private spawnNpc(name: string, x: number, y: number, driven: boolean): void {
    const sprite = this.keep(this.add.sprite(x, y, name, STANDING.down).setOrigin(0.5, CHARACTER_ORIGIN_Y).setDepth(y));
    this.anims.createFromAseprite(name, undefined, sprite);
    this.bindFootsteps(sprite, false);
    this.people.addNpc(name, sprite, driven);
    const shadow = this.keep(this.add.ellipse(x + 1, y + 1, 13, 4, 0x140c1c, 0.28).setDepth(-1).setSmoothness(SHADOW_SMOOTHNESS));
    this.npcSprites.set(name, { sprite, shadow });
  }

  /**
   * The farm loads only the people who live on it. A visitor's sheet is fetched when they are due, and they are
   * drawn once it has come. False until then.
   */
  private visitorDrawn(name: string): boolean {
    if (this.npcSprites.has(name)) return true;
    if (!this.textures.exists(name)) {
      // Asked for again only after a while: offline, it would otherwise be fetched every second of the day.
      const tried = this.visitorSheetTriedAt.get(name);
      if (this.load.isLoading() || (tried !== undefined && this.time.now - tried < VISITOR_SHEET_RETRY_MS)) return false;
      this.visitorSheetTriedAt.set(name, this.time.now);
      this.load.aseprite(name, `${ASSETS}/characters/${name}.png`, `${ASSETS}/characters/${name}.json`);
      this.load.start();
      return false;
    }
    const pose = this.walkers.pose(name, this.routineDay(), this.routineHour(), this.reducedMotion);
    if (!pose) return false;
    this.spawnNpc(name, pose.x, pose.y, true);
    return true;
  }

  private dressed: GatheringId | null = null;
  private dressCheckedAt = 0;
  private dressingImages: Phaser.GameObjects.Image[] = [];
  private dressingMoving: { image: Phaser.GameObjects.Image; frames: readonly string[]; phase: number }[] = [];
  private dressingLights: { kind: "lamp" | "lantern"; x: number; y: number; foot: number }[] = [];

  /**
   * Sets out the square for a gathering, or clears it away. True when what stands there has changed, so the ground
   * people can walk on has too.
   */
  private dressSquare(): boolean {
    const day = Math.floor(this.routineDay());
    const now = this.areaName === "city" ? dressedFor(day, this.routineHour(), this.rainyDays.includes(day)) : null;
    if (now === this.dressed) return false;
    for (const image of this.dressingImages) if (image.active) image.destroy();
    this.dressingImages = [];
    this.dressingMoving = [];
    this.dressed = now;
    this.dressingLights = [];
    const lights = this.dressingLights;
    for (const { kind, tx, ty } of now ? DRESSING[now].pieces : []) {
      const def = YARD_DECOR[kind];
      const base = { x: (tx + def.w / 2) * this.area.tile, y: (ty + def.h) * this.area.tile };
      const image = this.keep(this.add.image(base.x, base.y, "yard-decor", kind).setOrigin(0.5, 1).setDepth(def.flat ? -4 : base.y));
      this.dressingImages.push(image);
      const frames = yardDecorFrames(kind);
      if (frames.length > 1) this.dressingMoving.push({ image, frames, phase: (tx * 7 + ty * 3) % frames.length });
      if (def.light) lights.push({ kind: def.light.kind, x: base.x, y: base.y - def.light.up, foot: base.y });
    }
    this.placeLights();
    return true;
  }

  private welcomedOn = -1;

  /**
   * The first time the farmer walks up to a gathering, the host calls them in and the people round about look up:
   * a heart from friends, a note from the rest, one after another.
   */
  private welcomeToGathering(): void {
    const day = Math.floor(this.routineDay());
    if (this.welcomedOn === day) return;
    const gathering = gatheringNow(day, this.routineHour(), this.rainyDays.includes(day));
    if (!gathering || this.dressed !== gathering.id) return;
    const heart = gatheringHeart(gathering.id);
    if (Math.hypot(this.pos.x - heart.x, this.pos.y - heart.y) > GATHERING_JOIN_REACH) return;
    const { host, line } = gathering.welcome;
    // The host calls the farmer in, so the host has to have got here.
    const there = this.npcSprites.get(host);
    if (!there?.sprite.visible || Math.hypot(there.sprite.x - heart.x, there.sprite.y - heart.y) > GATHERING_GREET_REACH) return;
    if (!this.callOut(host, line, 3500 + line.length * 55)) return;
    this.welcomedOn = day;
    const near = [...this.npcSprites.entries()]
      .filter(([, node]) => node.sprite.visible)
      .map(([name, node]) => ({ name, far: Math.hypot(node.sprite.x - this.pos.x, node.sprite.y - this.pos.y) }))
      .filter(({ far }) => far < GATHERING_GREET_REACH)
      .sort((a, b) => a.far - b.far);
    near.forEach(({ name }, i) => {
      this.time.delayedCall(i * 140, () => {
        if (this.areaName === "city") this.people.emote(name, this.isCloseTo(name) ? "heart" : "note", this.time.now, this.player);
      });
    });
  }

  private visitorSheetTriedAt = new Map<string, number>();
  private arrivalsCheckedAt = 0;
  private arrivalsPending: string[] = [];

  /**
   * Draws anyone whose day has brought them here and whose sheet this place never loaded: a friend at the gate,
   * Jonah up to help with the animals, somebody on the road between town and farm.
   */
  private drawArrivals(time: number): void {
    if (this.areaName === "city" || this.area.indoor) return;
    if (!this.arrivalsPending.length) {
      if (time - this.arrivalsCheckedAt < 1000) return;
      this.arrivalsCheckedAt = time;
      this.arrivalsPending = this.walkers.names().reverse();
    }
    // A first visit or a new day can require a route for every unseen resident.
    // Resume next frame with the next name instead of planning the whole town at once.
    while (this.arrivalsPending.length && !this.walkers.planningBudgetSpent) {
      const name = this.arrivalsPending.pop()!;
      if (this.npcSprites.has(name)) continue;
      if (this.walkers.pose(name, this.routineDay(), this.routineHour(), this.reducedMotion)?.area === this.areaName) this.visitorDrawn(name);
    }
  }

  private visitorCheckedAt = 0;
  private visitorAnnouncedOn = -1;

  /** A friend who has walked out to the farm calls from the gate, once, so the farmer knows to go and look. */
  private announceVisitor(time: number): void {
    if (this.areaName !== "homestead" || time - this.visitorCheckedAt < 1000) return;
    this.visitorCheckedAt = time;
    const day = Math.floor(this.routineDay());
    if (this.visitorAnnouncedOn === day) return;
    const name = this.callbacks.visitorOn(day);
    if (!name || !this.visitorDrawn(name)) return;
    const sprite = this.npcSprites.get(name)?.sprite;
    // By where they stand, not how they are drawn: with reduced motion nobody is ever drawn walking.
    if (!sprite?.visible || Math.hypot(sprite.x - FARM_GATE.x, sprite.y - FARM_GATE.y) > GATE_REACH) return;
    const text = visitCall(name);
    if (!text) return;
    if (this.callOut(name, text, 4000 + text.length * 55)) this.visitorAnnouncedOn = day;
  }

  /** Somebody calls out to the farmer unasked. It waits while the farmer is talking to anyone: false, to try again. */
  private callOut(name: string, text: string, ms: number): boolean {
    if (this.choices.name !== null || this.callbacks.giving()) return false;
    this.callbacks.onTownTalk({ name, text, ms });
    return true;
  }

  private callCheckedAt = 0;
  private calledInOn = -1;

  /** Of an evening, once he has taught the farmer how, Ray calls the animals in and they look up, nearest first. */
  private callAnimalsIn(time: number): void {
    if (this.areaName !== "homestead" || time - this.callCheckedAt < 1000) return;
    this.callCheckedAt = time;
    const day = Math.floor(this.routineDay());
    const hour = this.routineHour();
    if (this.calledInOn === day || hour < RAY_CALLS_FROM || hour > RAY_CALLS_FROM + 1.5) return;
    if (this.callbacks.storyChapters("ray") < LAST_CHAPTER) return;
    const sprite = this.npcSprites.get("ray")?.sprite;
    // He has to be out by the hens, and near enough to be heard.
    if (!sprite?.visible || Math.hypot(sprite.x - RAY_CALL_SPOT.x, sprite.y - RAY_CALL_SPOT.y) > RAY_CALL_REACH) return;
    if (Math.hypot(sprite.x - this.pos.x, sprite.y - this.pos.y) > RAY_HEARD_WITHIN) return;
    if (!this.callOut("ray", RAY_CALL, 4500)) return;
    this.calledInOn = day;
    this.livestock.within(sprite).slice(0, RAY_CALL_ANSWERS).forEach((id, i) => {
      this.time.delayedCall(700 + i * 220, () => {
        if (this.areaName !== "homestead" || !this.livestock.hop(id)) return;
        this.livestock.say(id, "love");
      });
    });
  }

  private isCloseTo(name: string): boolean {
    return name === "ray" || this.callbacks.talkSituation(name).points >= FRIEND_FROM;
  }

  startTalk(name: string): boolean {
    return this.openTownChoices(name);
  }

  private updateSupplyBus(): void {
    const phase = busPhaseAt(this.routineDay(), this.routineHour());
    const area = this.areaName === "homestead" || this.areaName === "city" ? this.areaName : "other";
    if (this.busRig.update(area, phase.kind === "here", this.routineHour(), this.time.now, [this.pos, ...this.peopleOnFoot()])) this.applyGates();
    if (area === "other") return;
    const animals = this.units.flatMap((unit) => (isHerdStock(unit.stock) ? (this.unitNodes.get(unit.id)?.sprite ?? []) : []));
    this.busRig.veil([this.pos, ...animals], this.game.loop.delta, this.reducedMotion);
  }

  private boothBuilt = false;

  setBoothBuilt(built: boolean): void {
    this.boothBuilt = built;
    if (this.booted && this.areaName === "city") this.drawBooth();
  }

  private drawBooth(): void {
    const pitch = this.propImages.find(p => p.spec.tag === "market-booth");
    const board = this.area.props.find(p => p.tag === "noticeboard");
    if (!pitch || !board) return;
    const { image, spec } = pitch;
    const art = this.boothBuilt ? spec : board;
    image.setFrame(art.frame).setPosition(spec.x - art.ax, spec.y - art.ay);
  }

  setShelvesBare(bare: boolean): void {
    this.shelvesBare = bare;
    if (this.walkers) this.walkers.shelvesBare = bare;
    if (this.areaName === "grocery") this.applyGates();
  }

  private updateTownChoices(time: number): void {
    const who = this.choices.name;
    if (!who) return;
    const node = this.npcSprites.get(who);
    const gone = !node || Math.hypot(node.sprite.x - this.pos.x, node.sprite.y - this.pos.y) > CHOICES_REACH;
    if (gone || time - this.choicesAt > CHOICES_IDLE_MS) this.choices.close();
    else this.choices.update();
  }

  private readonly storePa = new StoreAnnouncer(() => Math.random(), { opens: WORKSITE_TUNING.opens, closes: WORKSITE_TUNING.closes });
  private paNextAt = 0;
  private ownerWelcomedOn = -1;
  private paCheckedAt = 0;
  private paDelivered = false;
  private paPending = false;
  private lastBeepAt = 0;

  private onStoreEvents(events: WorksiteEvent[]): void {
    const now = this.time.now;
    for (const event of events) {
      if (event.kind === "delivered") this.paDelivered = true;
      if (event.kind === "sold" && now - this.lastBeepAt > BEEP_GAP_MS) {
        this.lastBeepAt = now;
        scannerBeepSound();
      }
    }
  }

  private storeSpeaker(time: number): void {
    if (!this.worksite || this.areaName !== "grocery" || this.paPending || time - this.paCheckedAt < PA_CHECK_MS) return;
    this.paCheckedAt = time;
    const view = this.worksite.view();
    const state = {
      hour: this.daylight.hour(),
      day: this.routineDay(),
      open: view.open,
      shoppers: view.customers.length,
      impatient: view.customers.filter((c) => c.mood !== "calm").length,
      delivered: this.paDelivered,
    };
    // `grocery` is only set for the farmer who owns the shop. Once a farm day, so walking in and out isn't a chorus.
    const today = Math.floor(this.routineDay());
    const owner = this.grocery && !this.marketForSale && view.open && this.ownerWelcomedOn !== today ? this.storePa.ownerIn(this.grocery.takings ?? 0) : null;
    if (owner) this.ownerWelcomedOn = today;
    const timed = owner ? null : this.storePa.due(state);
    const line = owner ?? timed?.text ?? (time >= this.paNextAt ? this.storePa.next(state) : null);
    if (!line) return;
    this.paDelivered = false;
    this.paPending = true;
    this.paNextAt = time + PA_GAP_MS[0] + Math.random() * (PA_GAP_MS[1] - PA_GAP_MS[0]);
    storeChimeSound();
    duckStackAcresMusic(PA_WORDS_AFTER_MS + 1500 + line.length * 55, SPEAKER_DUCK.depth, SPEAKER_DUCK.backMs);
    this.time.delayedCall(PA_WORDS_AFTER_MS, () => {
      this.paPending = false;
      if (this.areaName !== "grocery") return;
      timed?.confirm();
      const x = (this.area.width * this.area.tile) / 2;
      const y = this.area.tile * 5;
      this.speech.say("store-speaker", "store-speaker", line, 1500 + line.length * 55, this.time.now, () => ({ x, y }));
    });
  }

  private openGrocery(): void {
    this.startWorksiteDemo(Math.floor(Math.random() * 0x7fffffff));
  }

  setGrocery(grocery: GroceryScene | null): void {
    const was = this.grocery;
    this.grocery = grocery;
    const layoutOf = (g: GroceryScene | null) => groceryFingerprint(g?.layout ?? DEFAULT_GROCERY_LAYOUT);
    const staffOf = (g: GroceryScene | null) => (g?.staff ?? STORE_STAFF.map((member) => member.name)).join(",");
    const newLayout = layoutOf(was) !== layoutOf(grocery);
    if (newLayout) this.composeGrocery();
    this.syncMarketOwner();
    if (!this.booted || this.areaName !== "grocery") return;
    if (newLayout) this.enterArea("grocery", { ...this.pos });
    else if (staffOf(was) !== staffOf(grocery) && !this.buildMode) this.openGrocery();
  }

  private marketOwnerClock = 0;
  private marketForSale = false;
  private rayLetterShown = false;
  private rayLetter: Phaser.GameObjects.Image | null = null;
  private rayLetterArrow: Phaser.GameObjects.Graphics | null = null;

  setRayLetter(shown: boolean): void {
    this.rayLetterShown = shown;
    if (this.booted) this.drawRayLetter();
  }

  private drawRayLetter(): void {
    if (this.rayLetter) this.tweens.killTweensOf(this.rayLetter);
    if (this.rayLetter?.active) this.rayLetter.destroy();
    this.rayLetter = null;
    if (this.rayLetterArrow) this.tweens.killTweensOf(this.rayLetterArrow);
    if (this.rayLetterArrow?.active) this.rayLetterArrow.destroy();
    this.rayLetterArrow = null;
    if (!this.rayLetterShown || this.areaName !== "homestead") return;
    this.rayLetter = this.keep(this.add.image(RAY_LETTER_AT.x, RAY_LETTER_AT.y, "ray-letter").setOrigin(0.5, 1).setDepth(RAY_LETTER_AT.y));
    // A little hop now and then: it is the first thing a new player is asked to find, and it is small.
    if (!this.reducedMotion) {
      this.tweens.add({ targets: this.rayLetter, y: RAY_LETTER_AT.y - 4, duration: 180, yoyo: true, repeat: -1, repeatDelay: 1600, ease: "Quad.easeOut" });
    }
    const arrow = this.keep(this.add.graphics({ x: RAY_LETTER_AT.x, y: RAY_LETTER_AT.y - 20 }).setDepth(RAY_LETTER_AT.y + 400));
    arrow.fillStyle(0x382544).fillTriangle(-9, -5, 9, -5, 0, 7).fillStyle(0xffc657).fillTriangle(-6, -3, 6, -3, 0, 5);
    if (!this.reducedMotion) this.tweens.add({ targets: arrow, y: arrow.y - 3, duration: 420, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    this.rayLetterArrow = arrow;
  }

  private townGoal: string | null = null;

  setTownGoal(tag: string | null): void {
    this.townGoal = tag;
  }

  setMarketForSale(forSale: boolean): void {
    const changed = this.marketForSale !== forSale;
    this.marketForSale = forSale;
    this.syncMarketOwner();
    if (changed && this.booted && this.areaName === "grocery" && !this.buildMode) this.openGrocery();
  }

  private syncMarketOwner(): void {
    if (this.areaName !== "grocery") return;
    const here = this.marketForSale && ownerIsInTown(this.routineDay(), this.routineHour());
    for (const who of MARKET_OWNER_NAMES) {
      const node = this.npcSprites.get(who);
      if (!node) continue;
      const home = MARKET_OWNER_SPOTS[who];
      if (here && !node.sprite.visible) {
        let best = home;
        for (let r = 0; r <= 48 && !footClear(this.grid, best); r += 8) {
          for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]]) {
            const at = { x: home.x + dx, y: home.y + dy };
            if (footClear(this.grid, at)) {
              best = at;
              break;
            }
          }
        }
        node.sprite.setPosition(best.x, best.y).setDepth(best.y).setFrame(STANDING.down);
        node.shadow.setPosition(best.x + 1, best.y + 1);
      }
      node.sprite.setVisible(here);
      node.shadow.setVisible(here);
    }
  }

  private composeGrocery(): void {
    const loaded = this.cache?.json.get("area:grocery") as AreaSpec | undefined;
    if (!loaded) return;
    const shell: AreaSpec = {
      ...loaded,
      props: GROCERY_SHELL.props as PropSpec[],
      blocked: GROCERY_SHELL.blocked,
      zones: GROCERY_SHELL.zones,
      lights: GROCERY_SHELL.lights as LightPoint[],
    };
    this.specs.set("grocery", composeGroceryRoom(shell, this.grocery?.layout ?? DEFAULT_GROCERY_LAYOUT));
  }

  setGroceryGhost(ghost: GroceryGhost | null): void {
    this.groceryGhost = ghost;
    if (this.booted) this.drawGroceryGhost();
  }

  private drawGroceryGhost(): void {
    for (const object of this.groceryObjects) object.destroy();
    this.groceryObjects = [];
    const ghost = this.groceryGhost;
    if (!ghost || this.areaName !== "grocery") return;
    const { tile } = this.area;
    const top = 1_000_000;
    const colour = ghost.ok ? 0x71ad66 : 0xc84e38;
    const def = GROCERY_ITEMS[ghost.kind];
    const square = (tx: number, ty: number, fill: number, alpha: number, line: number) =>
      this.groceryObjects.push(
        this.add
          .rectangle(tx * tile + 0.5, ty * tile + 0.5, tile - 1, tile - 1, fill, alpha)
          .setOrigin(0)
          .setStrokeStyle(1, line, 0.85)
          .setDepth(top),
      );
    const solid = def.flat ? itemFootprint(ghost.kind, ghost.tx, ghost.ty) : itemSolid(ghost.kind, ghost.tx, ghost.ty);
    for (const c of solid) square(c.tx, c.ty, colour, 0.34, colour);
    for (const zone of def.zones) for (const [dx, dy] of zone.cells) square(ghost.tx + dx, ghost.ty + dy, colour, 0.14, colour);
    for (const [dx, dy] of def.keepOpen) square(ghost.tx + dx, ghost.ty + dy, 0xf2cd5a, 0.2, 0xf2cd5a);
    for (const piece of itemVariants(ghost.kind)[0]) {
      const x = ghost.tx * tile + piece.x;
      const y = ghost.ty * tile + piece.y;
      this.groceryObjects.push(
        this.add
          .image(x - piece.ax, y - piece.ay, piece.atlas === "decor" ? "decor:grocery" : "props:grocery", piece.frame)
          .setOrigin(0, 0)
          .setScale(piece.scale)
          .setAlpha(0.72)
          .setDepth(top + 1 + y / 1000),
      );
    }
  }

  private composeRestaurant(): void {
    const venue = this.restaurant?.shift.venue;
    const loaded = this.cache?.json.get(venue === "bakery" ? "look:bakery" : "area:restaurant") as AreaSpec | undefined;
    if (loaded) this.specs.set("restaurant", composeRestaurantRoom(loaded, this.restaurant?.layout ?? STARTING_RESTAURANT_LAYOUT, venue));
  }

  setRestaurant(restaurant: RestaurantState | null): void {
    const was = this.restaurant;
    this.restaurant = restaurant;
    const floorOf = (r: RestaurantState | null) => `${r?.shift.venue ?? "restaurant"}|${restaurantFingerprint(r?.layout ?? STARTING_RESTAURANT_LAYOUT)}`;
    const staffOf = (r: RestaurantState | null) => (r?.staff ?? []).map((hire) => `${hire.name}:${hire.role}`).join(",");
    const newFloor = floorOf(was) !== floorOf(restaurant);
    if (newFloor) this.composeRestaurant();
    if (!this.booted || this.areaName !== "restaurant") return;
    if (newFloor) this.enterArea("restaurant", { ...this.pos });
    else if (!was && restaurant) this.openRestaurant();
    else if (staffOf(was) !== staffOf(restaurant) && !this.buildMode) this.openRestaurant();
    else this.restaurantSyncAt = 0;
  }

  setFarmClock(source: () => number): void {
    this.farmNow = source;
  }

  private openRestaurant(): void {
    this.closeRestaurant();
    if (!this.restaurant || this.areaName !== "restaurant") return;
    const grid = this.grid;
    const open = (t: Tile) => t.tx >= 0 && t.ty >= 0 && t.tx < grid.width && t.ty < grid.height && !grid.blocked.has(tileKey(t.tx, t.ty));
    this.restaurantFloor = new RestaurantFloor(restaurantPlan(this.restaurant.layout, this.restaurant.shift.venue), this.restaurant.staff, open, gridRouter(grid));
    this.restaurantCrew = new WorksiteCrew(this, this.restaurantFloor, this.area.tile, STANDING);
    this.restaurantSyncAt = 0;
  }

  private closeRestaurant(): void {
    this.restaurantCrew?.destroy();
    this.restaurantCrew = null;
    this.restaurantFloor = null;
    this.heldDish?.destroy();
    this.heldDish = null;
    this.restaurantDeliveryMarker?.destroy();
    this.restaurantDeliveryMarker = null;
    for (const images of this.restaurantLaid.values()) for (const image of images) image.destroy();
    this.restaurantLaid.clear();
  }

  private updateRestaurant(time: number, delta: number): void {
    if (!this.restaurantFloor || !this.restaurant) return;
    if (time >= this.restaurantSyncAt) {
      this.restaurantSyncAt = time + RESTAURANT_SYNC_MS;
      const { shift } = settleRestaurant(this.restaurant, this.farmNow());
      const previousSeat = this.restaurantFloor.deliverySeat;
      this.restaurantFloor.sync(shift);
      if (previousSeat !== this.restaurantFloor.deliverySeat) this.frontDirty = true;
      const plate = carriedPlate(shift.tickets);
      if (this.heldDish && this.heldDish.name !== plate?.id) {
        this.heldDish.destroy();
        this.heldDish = null;
      }
      if (plate && !this.heldDish) {
        const parts = piecesNamed(platePicture(plate.dish)).map((part) =>
          this.add.image(part.x - part.ax, part.y - part.ay, "pieces:restaurant", part.frame).setOrigin(0, 0).setScale(part.scale));
        this.heldDish = this.add.container(0, 0, parts).setName(plate.id);
      }
      this.drawRestaurantLaid();
      const seat = this.restaurantFloor.deliverySeat;
      if (seat) {
        const { tile } = this.area;
        const marker = (this.restaurantDeliveryMarker ??= this.add.ellipse(0, 0, tile - 4, tile / 2, 0xffe1a4, 0.4).setStrokeStyle(2, 0xffe1a4));
        marker.setPosition((seat.serveFrom.tx + 0.5) * tile, (seat.serveFrom.ty + 0.5) * tile).setDepth(seat.serveFrom.ty * tile).setVisible(true);
      } else {
        this.restaurantDeliveryMarker?.setVisible(false);
      }
    }
    this.heldDish?.setPosition(this.pos.x - this.area.tile / 2, this.pos.y - 49).setDepth(this.pos.y + 2);
    this.restaurantCrew?.update(delta, this.reducedMotion);
  }

  private drawRestaurantLaid(): void {
    const { tile } = this.area;
    const out = new Set<string>();
    for (const { key, piece, at, lift = 0 } of this.restaurantFloor?.laid() ?? []) {
      const id = `${key}:${piece}:${at.tx},${at.ty}`;
      out.add(id);
      if (this.restaurantLaid.has(id)) continue;
      this.restaurantLaid.set(
        id,
        piecesNamed(piece).map((part) => {
          const x = at.tx * tile + part.x;
          const y = at.ty * tile + part.y;
          return this.add
            .image(x - part.ax, y - part.ay - lift, "pieces:restaurant", part.frame)
            .setOrigin(0, 0)
            .setScale(part.scale)
            .setDepth(y + 0.5);
        }),
      );
    }
    for (const [id, images] of this.restaurantLaid) {
      if (out.has(id)) continue;
      for (const image of images) image.destroy();
      this.restaurantLaid.delete(id);
    }
  }

  setRestaurantGhost(ghost: RestaurantGhost | null): void {
    this.restaurantGhost = ghost;
    if (this.booted) this.drawRestaurantGhost();
  }

  private drawRestaurantGhost(): void {
    for (const object of this.restaurantObjects) object.destroy();
    this.restaurantObjects = [];
    const ghost = this.restaurantGhost;
    if (!ghost || !this.restaurant || this.areaName !== "restaurant") return;
    const { tile } = this.area;
    const top = 1_000_000;
    const colour = ghost.ok ? 0x71ad66 : 0xc84e38;
    const placed = { id: ghost.id, kind: ghost.kind, tx: ghost.tx, ty: ghost.ty };
    const square = (at: Tile, alpha: number) =>
      this.restaurantObjects.push(
        this.add
          .rectangle(at.tx * tile + 0.5, at.ty * tile + 0.5, tile - 1, tile - 1, colour, alpha)
          .setOrigin(0)
          .setStrokeStyle(1, colour, 0.85)
          .setDepth(top),
      );
    for (const at of pieceFootprint(ghost.kind, ghost.tx, ghost.ty)) square(at, 0.34);
    const { host, stoves, prep, pass } = restaurantPlan([placed]);
    for (const station of [...(host ? [host] : []), ...stoves, ...prep, ...pass]) {
      square(station.use, 0.14);
      if (station.pickUp) square(station.pickUp, 0.14);
    }
    for (const piece of restaurantPieces(ghost.kind, chairFaces(withPiece(this.restaurant.layout, placed), placed), this.restaurant.shift.venue)) {
      const x = ghost.tx * tile + piece.x;
      const y = ghost.ty * tile + piece.y;
      this.restaurantObjects.push(
        this.add
          .image(x - piece.ax, y - piece.ay, "pieces:restaurant", piece.frame)
          .setOrigin(0, 0)
          .setScale(piece.scale)
          .setAlpha(0.72)
          .setDepth(top + 1 + y / 1000),
      );
    }
  }

  private composeHouse(): void {
    const loaded = this.cache?.json.get("area:farmhouse") as AreaSpec | undefined;
    if (loaded) this.specs.set("farmhouse", composeHouse(loaded, this.house));
  }

  setHouse(layout: readonly HousePlacement[]): void {
    const changed = houseFingerprint(this.house) !== houseFingerprint(layout);
    this.house = layout;
    if (!changed) return;
    this.composeHouse();
    if (!this.booted || this.areaName !== "farmhouse") return;
    // Re-entering puts the camera back on the farmer. Halfway through arranging, it stays where the player left it.
    const view = this.buildMode && !this.following ? { centre: this.centre, zoom: this.zoom, zoomedByPlayer: this.zoomedByPlayer, pannedToGhost: this.pannedToGhost } : null;
    const { tile } = this.area;
    const at = { tx: Math.floor(this.pos.x / tile), ty: Math.floor(this.pos.y / tile) };
    const to = houseStandingSquare(layout, at);
    this.enterArea("farmhouse", to === at ? { ...this.pos } : { x: (to.tx + 0.5) * tile, y: (to.ty + 0.5) * tile });
    if (!view) return;
    this.following = false;
    this.centre = view.centre;
    this.zoomedByPlayer = view.zoomedByPlayer;
    this.pannedToGhost = view.pannedToGhost;
    this.zoomTarget = view.zoom;
    this.applyZoom(view.zoom);
  }

  setHouseGhost(ghost: HouseGhost | null): void {
    this.houseGhost = ghost;
    if (!this.booted) return;
    this.drawHouseGhost();
    if (ghost && this.areaName === "farmhouse") this.showSpot(ghost.tx, ghost.ty, HOUSE_ITEMS[ghost.kind].w, HOUSE_ITEMS[ghost.kind].h);
  }

  private drawHouseGhost(): void {
    for (const object of this.houseObjects) object.destroy();
    this.houseObjects = [];
    if (this.areaName !== "farmhouse") return;
    const ghost = this.houseGhost;
    const from = this.house.filter(isPlacedInHouse).find(({ id }) => id === ghost?.id);
    const lifted = from ? houseSpot(from) : null;
    for (const { spec, image } of this.propImages) image.setAlpha(lifted !== null && spec.piece === lifted ? 0.25 : 1);
    if (!ghost) return;
    const { tile } = this.area;
    const top = 1_000_000;
    for (const piece of housePieces(houseFrameName(withHousePiece(this.house, ghost), ghost))) {
      this.houseObjects.push(
        this.add
          .image(ghost.tx * tile + piece.x - piece.ax, ghost.ty * tile + piece.y - piece.ay, "pieces:farmhouse", piece.frame)
          .setOrigin(0, 0)
          .setScale(piece.scale)
          .setAlpha(0.85)
          .setDepth(top),
      );
    }
    // Over the piece, not under it: a bed or a rug covers every square it stands on.
    const colour = ghost.ok ? 0x71ad66 : 0xc84e38;
    for (const at of houseFootprint(ghost.kind, ghost.tx, ghost.ty)) {
      this.houseObjects.push(
        this.add.rectangle(at.tx * tile + 0.5, at.ty * tile + 0.5, tile - 1, tile - 1, colour, 0.34).setOrigin(0).setStrokeStyle(1, colour, 0.85).setDepth(top + 1),
      );
    }
  }

  stopWorksiteDemo(): void {
    this.worksite?.destroy();
    this.worksite = null;
    for (const { chair } of this.checkoutChairs) chair.setVisible(true);
  }

  setClock(hour: number | null): void {
    this.daylight.setOverride(hour);
    this.pinnedClock = hour === null ? null : { hour, at: Date.now() };
    this.walkers.setPinnedClock(hour === null ? null : PINNED_CLOCK_MS_PER_HOUR);
  }

  private routineHour(): number {
    if (!this.pinnedClock) return this.daylight.hour();
    return (this.pinnedClock.hour + (Date.now() - this.pinnedClock.at) / PINNED_CLOCK_MS_PER_HOUR) % 24;
  }

  private routineDay(): number {
    return this.daySource?.() ?? 0;
  }

  setDaySource(source: () => number): void {
    this.daySource = source;
  }

  setClockSource(source: () => number): void {
    // The shell hands this over as soon as the game exists, before `create` has built the daylight layer.
    this.clockSource = source;
    this.daylight?.setSource(source);
  }

  async sleep(whileDark: () => Promise<void> | void): Promise<void> {
    if (!this.booted || this.travelling || this.cast) {
      await whileDark();
      return;
    }
    this.travelling = true;
    this.path = [];
    this.pending = null;
    this.stick = null;
    this.stickWalking = false;
    this.useDown = false;
    this.cancelCharge();
    this.clearMarker();
    this.stand();
    this.callbacks.onInputLocked(true);
    this.emote("farmer", "sleep");
    const fadeMs = this.reducedMotion ? SLEEP_FADE_REDUCED_MS : SLEEP_FADE_MS;
    const cam = this.cameras.main;
    const veil = this.add
      .rectangle(cam.width / 2, cam.height / 2, (cam.width / cam.zoom) * 3, (cam.height / cam.zoom) * 3, 0x000000)
      .setScrollFactor(0)
      .setDepth(TRAVEL_DEPTH)
      .setAlpha(0);
    try {
      await this.wait(SLEEP_BEAT_MS);
      await this.fadeVeil(veil, 1, fadeMs);
      this.asleep = true;
      const darkAt = performance.now();
      try {
        await whileDark();
      } finally {
        // Turning the phone takes this map away mid-sleep. The night still counts; there is nothing left to draw.
        await this.wait(Math.max(0, SLEEP_DARK_MS - (performance.now() - darkAt)));
        if (!this.gone) {
          this.daylight.resample();
          this.facing = "down";
          this.stand();
          await this.fadeVeil(veil, 0, fadeMs);
        }
      }
    } finally {
      this.asleep = false;
      if (!this.gone) veil.destroy();
      this.travelling = false;
      this.callbacks.onInputLocked(false);
    }
  }

  /** While the screen is dark over a night's sleep. */
  private asleep = false;

  /** Set once this map is thrown away: its timers and tweens never finish, so nothing may wait on them. */
  private gone = false;

  private orGone(start: (done: () => void) => void): Promise<void> {
    return new Promise((resolve) => {
      if (this.gone) return resolve();
      const { events } = this;
      const done = () => {
        events.off(Phaser.Scenes.Events.DESTROY, done);
        resolve();
      };
      events.once(Phaser.Scenes.Events.DESTROY, done);
      start(done);
    });
  }

  private wait(ms: number): Promise<void> {
    return ms <= 0 ? Promise.resolve() : this.orGone((done) => this.time.delayedCall(ms, done));
  }

  private fadeVeil(veil: Phaser.GameObjects.Rectangle, to: number, ms: number): Promise<void> {
    return this.orGone((done) => {
      this.tweens.add({ targets: veil, alpha: to, duration: ms, ease: "Sine.easeInOut", onComplete: done });
    });
  }

  private marker: Phaser.GameObjects.Graphics | null = null;
  private hover: Point | null = null;
  private hoverMarkAt = 0;
  private mouseTap = false;
  /** The last tap was well out of reach, so he walked over to it first. */
  private walkedToTap = false;

  private drawMarker(at: Point): void {
    this.clearMarker();
    this.marker = this.keep(this.add.graphics().setDepth(-3));
    this.marker.lineStyle(1, 0xdeeed6, 0.9).strokeCircle(at.x, at.y, 3);
  }

  private clearMarker(): void {
    this.marker?.destroy();
    this.marker = null;
  }
}
