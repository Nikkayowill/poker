import { Conversation } from "@/lib/stackacres/talk/conversation";
import { afterTalk, recall, remember } from "@/lib/stackacres/talk/memory";
import { PEOPLE } from "@/lib/stackacres/talk/people";
import type { TalkSituation, Topic } from "@/lib/stackacres/talk/types";
import Phaser from "phaser";
import { type NpcId } from "@/lib/stackacres/friendship";
import { isCityHome } from "@/lib/stackacres/housing";
import { GYM_STATIONS, isGymStationId, type GymStationId } from "@/lib/stackacres/fitness";
import { INSTITUTION_IDS, type InstitutionId } from "@/lib/stackacres/institutions";
import { FRESH_REVIVAL, INSTITUTION_OF_TAG, revivalGateShows, type RevivalGate, type RevivalStages } from "@/lib/stackacres/revival";
import { CHARACTER_ORIGIN_Y } from "@/lib/stackacres-td/character-frame";
import { FOOTPRINT_REACH, advance, approachFootprint, approachSpot, distanceToFootprint, findPath, footClear, footprintOf, lineClear, steer, tileKey, type Footprint, type Grid, type Point } from "@/lib/stackacres-td/movement";
import {
  clampCentre,
  clampZoom,
  ease,
  nearestWholeZoom,
  roomZoom,
  settled,
  zoomRange,
  type ZoomRange,
} from "@/lib/stackacres-td/camera";
import {
  HOMESTEAD_DOCK,
  HOMESTEAD_DOCK_END,
  isBedSquare,
  mapToSoilWorld,
  soilTileOnArea,
  soilTileToMap,
  soilWorldToMap,
  worldToMap,
  type TopdownArea,
} from "@/lib/stackacres-td/field";
import {
  BITE_SHAKE_MS,
  BITE_SHAKE_PX,
  BOBBER_BOB_MS,
  BOBBER_BOB_PX,
  CAST_HUD_CSS,
  SNAP_MS,
  CAST_FRAME_MS,
  CAST_GRAVITY,
  CAST_RELEASE_FRAME,
  REEL_IN_MS,
  ROD_TIP,
  aimFrame,
  bobberSpot,
  castAnimKey,
  castAnims,
  castApex,
  castHeadroom,
  castPowerAt,
  castReach,
  castSideFor,
  isCancellable,
  rodOutFrame,
  rollNibbleMs,
  type CastPhase,
  type CastSide,
} from "@/lib/stackacres-td/fishing-cast";
import { CITY_BANKS, bankReach, type FishingBank } from "@/lib/stackacres-td/city-fishing";
import { nearestShoreSpot, shoreAt, shoreReach, type Shore } from "@/lib/stackacres-td/shore-casting";
import {
  DRIP_EVERY_MS,
  DRIP_FALL_PX,
  DRIP_MS,
  FISH_AT_CHEST,
  FISH_CELL,
  FISH_TURN_MS,
  LIFT_END_MS,
  SHOW_MS,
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
  type Rope,
} from "@/lib/stackacres-td/fishing-line";
import { PERFECT_CAST } from "@/lib/stackacres/fishing";
import { SOIL_TILE, createSoilMap, hasSoilTile, soilNeighborMask, soilTileAt, soilTileKey, type SoilTile } from "@/lib/stackacres/soil";
import { surfaceOfColour, type StepSurface } from "@/lib/stackacres-td/step-surface";
import { isSoilTileEnriched } from "@/lib/stackacres/soil-enrich";
import {
  axeSound,
  doorSound,
  footstepSound,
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
  treeFallSound,
  waterSound,
} from "@/lib/audio/stackacres-sfx";
import { bedIsWet, showsSeeds, soilTint } from "@/lib/stackacres/soil-moisture";
import { cropFrame, witheredFrame } from "@/lib/stackacres-td/crop-frames";
import type { ReflectSource, WaterSpec } from "@/lib/stackacres-td/water";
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
  PULL_HANDS_ABOVE_FEET,
  PULL_HELD_SCALE,
  PULL_POP_MS,
  PULL_RISE_MS,
  PULL_RISE_PX,
  PULL_SETTLE_MS,
  pullHopPoint,
} from "@/lib/stackacres-td/pull";
import { besideSquare, facedTile, strokeWorks, tileCentre, workSpot, type MapTile } from "@/lib/stackacres-td/work-square";
import { fenceFrame, fenceKey, type FencePiece } from "@/lib/stackacres/fences";
import { pathFrame, pathKey, type PathPiece } from "@/lib/stackacres/cobblestone";
import { SPRINKLER_DEFS, isSprinklerSoilTile, sprinklerKey, type Sprinkler, type SprinklerKind } from "@/lib/stackacres/sprinklers";
import { FAR_FIELD_MAP_X } from "@/lib/stackacres/far-field-ground";
import { isWildMapTile, mapToSoilTile, soilToMapTile } from "@/lib/stackacres/hoeable";
import { cropFieldObstaclePlacements, kitchenGardenWeedPlacements } from "@/lib/stackacres/crop-field-obstacles";
import { farFieldObstaclePlacements } from "@/lib/stackacres/far-field-obstacles";
import { FAR_FIELD_TIMBER } from "@/lib/stackacres/far-field-timber";
import { huntingPace } from "@/lib/stackacres/hunt-band";
import { HuntGround, type HuntGroundOptions } from "./hunt-ground";
import { farFieldBedKeys } from "@/lib/stackacres/hoeable";
import { farFieldPathKeys } from "@/lib/stackacres/cobblestone";
import type { SoilTier } from "@/lib/stackacres/soil-tiers";
import { STACKACRES_HOUR_MS } from "@/lib/stackacres/clock";
import type { HiddenZoneId } from "@/lib/stackacres/secrets";
import type { QuestPlaceId } from "@/lib/stackacres/story/places";
import { isTravelerId, type TravelerId } from "@/lib/stackacres/story/travelers";
import { cropSpot, penFeedSpot, stockZone, type WorldPoint } from "@/lib/stackacres/world";
import { isLivestock } from "@/lib/stackacres/catalogue";
import { herdKey, isHerdMapTile, isHerdStock } from "@/lib/stackacres/herd";
import { SETTLE_MAX, settleSquares, type HerdMove } from "@/lib/stackacres/herd-settle";
import type { GuardDog } from "@/lib/stackacres/guard-dog";
import type { MapPlaceId } from "@/lib/stackacres/map-places";
import { MAP_AREA_NAMES, type MapAreaId, type MapPin } from "@/lib/stackacres/map-layout";
import type { ZoneId } from "@/lib/stackacres/zones";
import type { FrontProbe, StackAcresSceneUnit, TapPoint, TravelerUnlocks, UseSquare } from "../stackacres/world-contract";
import { interactWordForTag, type SmartWorldTarget } from "@/lib/stackacres/smart-action";
import type { EmoteKind, EmoteTarget, FarmerAction, RevealedFish } from "../stackacres/world-contract";
import { AmbientLife, type AmbientSpec } from "./ambient-life";
import { AmbientAnims } from "./ambient-anim";
import { ChimneySmoke, type Emitter } from "./chimney-smoke";
import { AnglerRig } from "./angler-rig";
import { DaylightLayer, type LightPoint } from "./daylight-layer";
import { SunlightLayer } from "./sunlight-layer";
import { WaterFilm } from "./water-film";
import { PeopleLife, greeting } from "./people-life";
import { RainLayer } from "./rain-layer";
import { LIVESTOCK_TEXTURE, Livestock, breedForStock, type AreaAnimal, type ResidentFacts, type Roam } from "./livestock";
import { NpcWalkers, keepsRoutine } from "./npc-walkers";
import { GatePointers, type GateTarget } from "./gate-pointers";
import { SpeechBubbles } from "./npc-speech";
import { TownChoices } from "./town-choices";
import { SupplyBusRig } from "./supply-bus-rig";
import { busPhaseAt } from "@/lib/stackacres/supply-bus";
import { HOMESTEAD_PORCH, RAY_LETTER_AT } from "@/lib/stackacres/first-days";
import { WorksiteCrew } from "./worksite-crew";
import { setAmbienceRoom } from "@/lib/audio/stackacres-ambience";
import { SPEAKER_DUCK, roomMusicGain, roomOf } from "@/lib/stackacres/ambience-plan";
import { duckStackAcresMusic, setStackAcresMusicRoomGain } from "@/lib/audio/stackacres-music";
import { StoreAnnouncer } from "@/lib/stackacres-td/store-announcements";
import { greenhouseDoor, greenhouseFront, greenhouseSquares, type GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import { EMPIRE_BUILDINGS, buildingTiles, doorTile, isPlaced, type PlacedEmpireBuilding, type Tile } from "@/lib/stackacres/empire-buildings";
import type { BuildGhost, GreenhouseGhost, GroceryGhost, GroceryScene, RestaurantGhost, RestaurantTap, TownTalk, TownTalkChoices } from "../stackacres/world-contract";
import { WORKSITE_TUNING, bareShelves, quietShop, Worksite, marketLayout, type MarketArea, type WorksiteEvent } from "@/lib/stackacres-td/worksite";
import { STAFF_SPRITES, STORE_SHOPPERS, STORE_STAFF, staffAtPosts } from "@/lib/stackacres-td/store-cast";
import { SEED_SELLER } from "@/lib/stackacres/seed-seller";
import type { TownBuyerId } from "@/lib/stackacres/town-buyers";
import { MARKET_OWNER, ownerIsInTown } from "@/lib/stackacres/market-deal";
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
import { gridRouter } from "@/lib/stackacres-td/work-board";
import type { AreaExit, AreaSpecForRoutines } from "@/lib/stackacres-td/npc-routine";
import { CityFrameBudget, cullScenery } from "./city-view";
import { WindSway } from "./wind-sway";
import { LandmarkLabel } from "./landmark-label";
import { nameOfPerson, nameOfTag } from "@/lib/stackacres-td/landmark-names";
import { HandRig, type HandJobKind } from "./hand-rig";
import { depthStrips, type DepthStrip } from "@/lib/stackacres-td/building-depth";
import { SeeThrough } from "./see-through";
import { drawNodeTextures } from "./node-textures";
import { PICKED_ART, gatherKindOfTag, regrowLook, regrowMs, spentForage, spentStones, spentTrees, type SpentNode } from "@/lib/stackacres-td/gather-nodes";
import { LAND_ART_SCALE, landArt, type LandObstaclePlacement } from "@/lib/stackacres-td/land-obstacles";
import type { LandObstacleSnapshot } from "@/lib/stackacres/land-clearing";
import type { ForageNodeSnapshot } from "@/lib/stackacres/forage";
import type { StoneNodeSnapshot } from "@/lib/stackacres/stone-nodes";
import type { WoodNodeSnapshot } from "@/lib/stackacres/wood";
import { treeNodeIdForProp } from "@/lib/stackacres/tree-nodes";

/**
 * The top-down farm: the Homestead, the areas past its gates, and the barn and workshop inside their doors, walked
 * with tap-to-move or the thumb stick (joystick.tsx).
 *
 * It answers the shell's callbacks (../stackacres/world-contract.ts). Tapping a
 * thing walks the farmer over to it first, and the shell's menu opens when he
 * arrives.
 *
 * Everything static was drawn by the current area exporters in art/stackacres-td/limezu/
 * and art/stackacres-td/areas/rig/:
 *   areas/<area>/ground-<f>.png   terrain, ground items, cast shadows, reflections; one per water frame (`frames`)
 *   areas/<area>/props.*          standing props, with what tapping each one does (`tag`) and a swaying part (`sway`)
 *   areas/<area>/area.json        props, NPCs, spawn, zones, exits, water that blocks walking, lights, emitters
 *   areas/<area>/water.png        where the lake's film of light and foam lie (water-film.ts), for an area with water
 *   common/sprites.*              soil, crops, hens, emote bubbles, lamp glows, smoke puffs
 *   common/water-film.png         the film of light's ten frames
 *   characters/<name>.*           the rig's sheets, reshaded
 * The player's real beds, crops and hens are drawn on top from the shell's props.
 *
 * Life runs here rather than in baked frames (docs/stackacres-premium-life.md): the time of day
 * (daylight-layer.ts), the wind (wind-sway.ts), the light moving on the lake (water-film.ts), chimney smoke
 * (chimney-smoke.ts), critters (ambient-life.ts), and
 * people and hens breathing, blinking, pecking and greeting the farmer with emotes (people-life.ts).
 */

const ASSETS = "/stackacres-td";
const AREAS: TopdownArea[] = [
  "homestead", "barn", "workshop", "farmhouse",
  "empire",
  // The City, reached along the Country Road from the Homestead's west gate, and the shops and rooms on its streets.
  "city", "grocery", "lounge", "gym", "postoffice", "elevator", "generalstore", "salebarn", "restaurant",
  // The Country Road between the Homestead's west gate and the City.
  "roadside",
  // The Deep Woods, through the cave in the Homestead's northeast hill.
  "thicket",
];
/**
 * Which place's pictures each area loads with. The Homestead's load with the game and stay. Every other place's
 * load on the way in and are let go once he leaves, so the City's (about 38 MB decoded, with the grocery and its
 * people) are only held while he's there. A room goes with the place its door is in, so the grocery doesn't
 * reload the City on the way back out. Every area.json still loads up front: they're small, and people's routes
 * are planned across all of them.
 */
const LOADS_WITH: Record<TopdownArea, TopdownArea> = {
  homestead: "homestead", barn: "homestead", workshop: "homestead", farmhouse: "homestead",
  empire: "empire",
  city: "city", grocery: "city", lounge: "city", gym: "city", postoffice: "city", elevator: "city", generalstore: "city", salebarn: "city", restaurant: "city",
  roadside: "roadside",
  thicket: "thicket",
};
/** Atlases an area draws from beyond its own props sheet. */
const AREA_ATLASES: Partial<Record<TopdownArea, readonly string[]>> = { grocery: ["decor"], restaurant: ["pieces", "bakery-props"] };
/** A second look's ground: the bakery is the restaurant's room in its own walls and floors (bakery.json). */
const AREA_GROUNDS: Partial<Record<TopdownArea, readonly string[]>> = { restaurant: ["bakery"] };

/** An area's own pictures: a ground per water frame, the water's mask, and its atlases. `file` is without ".png". */
function areaArt(area: TopdownArea, spec: AreaSpec): { key: string; file: string; atlas: boolean }[] {
  const dir = `${ASSETS}/areas/${area}`;
  const art = Array.from({ length: spec.frames }, (_, f) => ({ key: `ground:${area}:${f}`, file: `${dir}/ground-${f}`, atlas: false }));
  for (const look of AREA_GROUNDS[area] ?? []) art.push({ key: `ground:${area}:${look}`, file: `${dir}/ground-${look}`, atlas: false });
  if (spec.water) art.push({ key: `water:${area}`, file: `${dir}/water`, atlas: false });
  for (const sheet of ["props", "anims", ...(AREA_ATLASES[area] ?? [])]) art.push({ key: `${sheet}:${area}`, file: `${dir}/${sheet}`, atlas: true });
  return art;
}
/** `image` drawn smoothed into a new canvas of `width` x `height`. */
function shrunk(image: HTMLImageElement | HTMLCanvasElement, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D canvas to shrink a picture on.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, width, height);
  return canvas;
}

/** What the place tag says on arriving somewhere: the map's own names, plus the two rooms.
 *  Exported so the shell (stackacres-farm.tsx) can key its own per-place UI (the empire
 *  district's resource HUD) off the same name this scene hands `onPlaceEntered`, rather than
 *  a second copy of the string. */
export const AREA_NAMES: Record<TopdownArea, string> = {
  homestead: "The Homestead",
  barn: "Barn",
  workshop: "Workshop",
  farmhouse: "Your House",
  // Provisional name -- docs/stackacres-second-map-direction.md section 6
  // item 4 leaves the empire layer's own name an open question.
  empire: "The Far Field",
  grocery: "The Grocery",
  lounge: "The Lantern Lounge",
  gym: "The Gym",
  postoffice: "The Post Office",
  elevator: "Grain Elevator",
  generalstore: "General Store",
  salebarn: "Sale Barn",
  restaurant: "The Restaurant",
  city: "Town Square",
  roadside: "Country Road",
  thicket: "The Deep Woods",
};
/** What a stall says when nobody is minding it. */
const STALL_CLOSED = "Closed for now. Opens in the morning";
const STALL_AWAY = "Stepped away. Back soon";
/** A keeper this close (map px) to a stall they were tapped at is minding it. */
const STALL_REACH = 90;
/** Walking through a door or a gate: the old view pushes in (or pulls back on the way out) and dissolves. */
const TRAVEL_MS = 320;
/** How near a gate to a far place he comes, in map px, before that place's pictures start loading, and how far
 *  he has to be from every gate to it before they are let go again if he never went through. */
const WARM_GATE_REACH = 360;
const WARM_RELEASE_REACH = 720;
/** A failed warm-up is not tried again for this long; going through the gate retries it at once. */
const WARM_RETRY_MS = 15_000;
/** A thin gate on a map's edge catches him this far in from it, so a stick held at it does not have to reach
 *  the last pixel of the map. Under the distance from the gate to where its other end puts him (the spawns). */
const EDGE_GATE_REACH = 14;
/** The shop's speaker: how often the scene looks for something to say, and the gap between general announcements (ms). */
const PA_CHECK_MS = 1000;
const PA_GAP_MS = [45_000, 100_000] as const;
/** The first general announcement of a visit comes this long after walking in (ms). */
const PA_FIRST_MS = [20_000, 45_000] as const;
/** How long the grocery is run unseen before the farmer walks in (ms of shop time, a little under three game hours). */
const GROCERY_SETTLE_MS = 90_000;
/** How often the restaurant's people are told what the shift has come to. */
const RESTAURANT_SYNC_MS = 200;
/** No more shoppers in at once than there are faces for, so nobody shops beside their own twin. */
const MARKET_TUNING = { ...WORKSITE_TUNING, maxCustomers: Math.min(WORKSITE_TUNING.maxCustomers, STORE_SHOPPERS.length) };
/** The chat choices close when the farmer is this far (map px) from the person, or after this long unused. */
const CHOICES_REACH = 90;
const CHOICES_IDLE_MS = 12_000;
/** The words come this long after the chime starts. */
const PA_WORDS_AFTER_MS = 1100;
/** Scanner beeps are at least this far apart (ms). */
const BEEP_GAP_MS = 350;
/** How far off, in world pixels, someone else's footsteps can still be heard, and how loud the nearest are next to the farmer's own. */
const NPC_STEP_HEARD_PX = 140;
const NPC_STEP_LOUDNESS = 0.4;
/** One fence frame (common/fence.png): a map square wide, two tall, with the post's foot this far down its own square. */
const FENCE_FRAME = { width: 16, height: 32, foot: 12 } as const;
/** How far past each edge of an outdoor map the forest backdrop runs, in map units. */
const BEYOND = 1600;
/** The forest picture is the pack's 32px-per-tile art, drawn at the map's 16. */
const FOREST_SCALE = 0.5;
/** How much smaller the forest's tile sprite is built than it's drawn, under WebGL (see `enterArea`). */
const FOREST_SHRINK = 16;
/** How fast a waterfall's water drops, in map units a second. */
const FALL_SPEED = 40;
/**
 * The built Greenhouse, put up on the yard square the player chose (lib/stackacres/greenhouse-site.ts). Its
 * picture is the glasshouse in public/stackacres-td/common, the only one there is, fetched once a farm
 * builds it or starts placing it, and shrunk to the props sheet's two texels per map unit (`bakeGreenhouse`).
 * `front` is where its two front walls meet the ground, as a share of the picture: that corner stands on the
 * middle of its plan's bottom edge.
 */
const GREENHOUSE = {
  tag: "greenhouse",
  art: "/stackacres-td/common/building-greenhouse.png",
  source: "greenhouse-source",
  texture: "greenhouse",
  /** Map units across: its plan's 80 and a little glass beyond. */
  width: 100,
  scale: 0.5,
  front: { x: 0.49, y: 0.87 },
} as const;

/** Above the daylight tint and the cue bubbles: the dissolving view is the screen's own. */
const TRAVEL_DEPTH = 20_000;
/** Going to sleep: the sleepy bubble shows for a beat, the view fades out, stays dark a moment, fades back. */
const SLEEP_BEAT_MS = 450;
const SLEEP_FADE_MS = 900;
const SLEEP_FADE_REDUCED_MS = 150;
const SLEEP_DARK_MS = 700;
const CHARACTERS = ["farmer", "ray", "pierre", "ivy", "earl"];
/** The post office's postman: a person on the map by his job, who stands behind the counter. */
const POSTMAN = "postman";
/** People seen only in one place's areas, whose sheets load and go with its pictures (LOADS_WITH). The grocery's
 *  staff and shoppers; the shoppers also walk the City as its townsfolk. */
const PLACE_CHARACTERS: Partial<Record<TopdownArea, readonly string[]>> = {
  city: [...STAFF_SPRITES, ...STORE_SHOPPERS, MARKET_OWNER.id, ...MARKET_OWNER.guards, POSTMAN],
};
/** The Market's owner and his men stand just inside its door, the owner in front, until the store is bought. */
const MARKET_OWNER_SPOTS: Record<string, Point> = { marlowe: { x: 232, y: 216 }, rocco: { x: 204, y: 224 }, dutch: { x: 260, y: 224 } };
const MARKET_OWNER_NAMES: readonly string[] = [MARKET_OWNER.id, ...MARKET_OWNER.guards];
const TRAVELERS_ON_MAP: readonly TravelerId[] = ["ivy"];

/** A pinned clock (setClock) keeps ticking for the people on their rounds, an hour an hour. */
const PINNED_CLOCK_MS_PER_HOUR = 3_600_000;

/**
 * Whether the empire district (the Far Field) can be walked into (Kayo,
 * 2026-09-24; docs/stackacres-second-map-direction.md section 6a). Its gate
 * is the gap in the Homestead's east treeline, across the yard from the
 * City's bridge. The six sector-gated districts this flag used to sit
 * beside (Kayo, 2026-09-22, PR #609) are gone outright (2026-09-28), not
 * merely gated, so there is nothing left for a second flag to gate.
 */
const EMPIRE_ENABLED: boolean = true;

/**
 * Where a cast is thrown from: the far end of the lake dock, just east of the mooring post,
 * with open water to the west.
 *
 * Its own spot rather than the anchor below every other prop because a cast has to
 * be sideways: the farmer throws a rod left or right and has no pose for throwing
 * one at the camera (see lib/stackacres-td/fishing-cast.ts).
 */
const DOCK_CAST_SPOT: Point = HOMESTEAD_DOCK_END;
/**
 * The dock's planks, from the mooring post back to the shore. A tap anywhere on them fishes, not just
 * on the post: the post is at the top of the map, under the HUD bar on a landscape phone.
 */
const DOCK_PLANKS = new Phaser.Geom.Rectangle(HOMESTEAD_DOCK.x, HOMESTEAD_DOCK.y, HOMESTEAD_DOCK.width, HOMESTEAD_DOCK.height);
/** How close to the dock he has to be for the belt to show the rod and the bait. */
const NEAR_WATER = 64;
/** A tap this close to a bank, or on the water out from it, fishes from it. */
const BANK_TAP_REACH = 24;
/** On the Homestead the rod comes out within this many px of any water, not only the dock. */
const NEAR_SHORE = 36;
const WALK_SPEED = 72; // px/s
/** The farmer's 6-frame walk from the character export is timed for full walking speed, so it plays at 1x there. */
const WALK_TIMED_FOR = 72;
const WATER_FRAME_MS = 170;
/** How long the Use key is held still before a better hoe shows the row it will work. */
const CHARGE_MS = 350;
/** Gap between one bed of a row and the next going off, so the dust runs down it like a wave. */
const ROW_RIPPLE_MS = 55;
/** How long the Gym's bags and treadmills move after a session. */
/** How long a tree or boulder keeps its health bar up after the last swing, and the depth it draws at (over everything). */
const HEALTH_BAR_MS = 2600;
const HEALTH_BAR_DEPTH = 1_000_000;
const GYM_SESSION_MS = 2400;
const REACH = 26; // how close the farmer stands before the shell's menu opens
const TAP_SLOP = 14; // css px a finger may drift and still count as a tap
/** Share of the remaining gap the camera closes per frame easing back onto the farmer. */
const CAMERA_RETURN_RATE = 0.18;
/** Same, for a pinch settling onto its whole-number zoom once the fingers lift. */
/** How often a resting mouse is looked at for a name, and how long a tap's label stays. */
const HOVER_LOOK_MS = 70;
const TAP_LABEL_MS = 2200;
const ZOOM_SETTLE_RATE = 0.3;
/** Map px the camera may still be off the farmer and count as back on him. */
const CAMERA_HOME_EPSILON = 0.5;
/** Zoom the settle may still be short of a whole number and count as landed. */
const ZOOM_SETTLE_EPSILON = 0.01;

/** What an animal gives up, as it hops into his hands (./livestock.ts draws the animal itself). */
const PRODUCE_ART = { "produce-hen": "food-egg-16", "produce-pig": "product-wool-16", "produce-cattle": "tool-milk-16" } as const;
/** How near a spot in front of him an animal has to stand to be the one he means. */
const ANIMAL_REACH = 20;
/** How long he waits for an animal he walked over to, while it comes to the near side of its pen. */
const ANIMAL_WAIT_MS = 1600;
/** An animal over a fence is close enough at this distance, in map px. */
const ANIMAL_ARMS_LENGTH = 34;
/** How long the bell rings in their ears, and how long before it can be rung again. */
const BELL_MS = 4200;

type Dir = "down" | "up" | "left" | "right";

/**
 * Every character sheet starts with walk_down/up/left/right, four frames each; frame 1 of each is the standing
 * pose. The farmer's walk tags point at his 6-frame walk further down the sheet, but these four slots stay, so
 * every frame index here and in fishing-cast.ts means the same thing on every sheet.
 */
const STANDING: Record<Dir, string> = { down: "1", up: "5", left: "9", right: "13" };

/**
 * Which rig animation acts out each drop, and how many extra times it plays.
 * Hoeing is the overhead swing (lib/stackacres-td/swing.ts); planting keeps
 * the short forward jab.
 */
const ACTIONS: Record<FarmerAction, { anim: string; repeat: number }> = {
  water: { anim: "water", repeat: 1 },
  harvest: { anim: "harvest", repeat: 0 },
  hoe: { anim: "hoe", repeat: 0 },
  plant: { anim: "chop", repeat: 0 },
  fence: { anim: "chop", repeat: 0 },
};
/** Seed going into the bed: the packet's browns, darker than the hoe's turned earth. */
const SEED_COLOURS = [0x5a3a1e, 0x8a5a2a, 0x3d2a14] as const;

/** How many chips one swing knocks off. Stardew's is one or two; they are only splinters. */
const CHIP_PIECES = 2;
/** Chips off a trunk and off a rock, from the stump's and the rubble's own colours. */
const CHIP_COLOURS: Readonly<Record<SwingTool, readonly number[]>> = {
  axe: [0xae6b33, 0x7f3c26, 0xc9b58a],
  pick: [0x9b96a7, 0x514e5c, 0x3f3d47],
  hoe: [0xc58a55, 0x9b653d],
};
/** Leaf greens off the Homestead's own trees. */
const LEAF_COLOURS = [0x1f6c1f, 0x449328, 0x74b437] as const;
/** How long after his swing the server's answer can come back and still break it apart on screen. */
const RECENT_SWING_MS = 5000;
/** Where on him the pieces go: about his chest, up from his feet. */
const PIECES_LAND_ABOVE_FEET = 14;

/** How far a walk may lean off his current facing before he turns, so a 45° diagonal doesn't flip him every frame. */
const TURN_LEAN = 0.6;

/** How far outside a gate or bridge a tap still counts as a tap on it, when a tree is drawn over the spot. */
const EXIT_TAP_GRACE = 8;

interface PropSpec {
  frame: string;
  frames: string[];
  x: number;
  y: number;
  ax: number;
  ay: number;
  w: number;
  h: number;
  /** What its picture is drawn at: 1 for the map's own one-pixel-per-unit art, 0.5 for the large tree sheets,
   *  which are drawn at twice the map's resolution. `x`, `y`, `ax`, `ay`, `w` and `h` are map units either way. */
  scale: number;
  tag?: string;
  blocks: [number, number][];
  /** The part the wind moves, drawn over the rest at the same position. */
  sway?: { frame: string; amp: number; rustle: boolean };
  /** Walked through, not around: no blocks, and it rustles when the farmer brushes it. */
  passable?: boolean;
  /** A waterfall: the band of falling water, in map units down from the top of the picture, that the engine
   *  covers with a moving copy of common/waterfall.png. */
  falls?: { top: number; height: number };
  /** The texture it's drawn from, when not the area's own props sheet (the grocery's decor). */
  atlas?: string;
  /** Lies on the floor under everything (a rug). */
  flat?: boolean;
  /** A Town Revival prop, shown only while its institution's stage is in this band (lib/stackacres/revival.ts). */
  revival?: RevivalGate;
}

interface AreaSpec {
  name: TopdownArea;
  width: number;
  height: number;
  tile: number;
  frames: number;
  /** A named ground drawn in place of the water frames. */
  ground?: string;
  spawn: Point;
  props: PropSpec[];
  npcs: { name: string; x: number; y: number }[];
  blocked: [number, number][];
  zones: { tag: string; x: number; y: number; w: number; h: number }[];
  exits: { to: TopdownArea; x: number; y: number; w: number; h: number; spawn: Point }[];
  /** An interior (the barn, the workshop, the house): its own day and night light, no critters or weather. */
  indoor: boolean;
  lights: LightPoint[];
  emitters: Emitter[];
  ambient: AmbientSpec;
  /** The lake's film-of-light mask (water-film.ts): null where the area has no water. Missing from an area
   *  not exported since the film was added, which is every area but the Homestead; those get no film. */
  water?: WaterSpec | null;
  /** Animals the area keeps itself, walked by livestock.ts. */
  animals?: AreaAnimal[];
}

export interface TopdownCallbacks {
  /** Resize the backing canvas and return its follow zoom. Null restores normal sizing. */
  onCityScale: (maxZoom: number | null) => number;
  onReady: () => void;
  onUseSquare: (square: UseSquare) => void;
  onCancel: () => void;
  /** What stands in front of him, said only when his tile, his facing or an action changes. Null where nothing can be worked: indoors, mid-cast, mid-crossing. */
  onFront: (probe: FrontProbe | null) => void;
  /** The Use key has been held long enough to show what a better hoe will work; null once it is let go or he walks. */
  onUseCharge: (square: UseSquare | null) => void;
  onGroundTap: (zone: ZoneId, at: TapPoint, world: WorldPoint) => void;
  onBarnTap: () => void;
  onSeedSellerTap: () => void;
  onTownBuyerTap: (buyer: TownBuyerId) => void;
  onMarketOwnerTap: () => void;
  onTownTalk: (talk: TownTalk) => void;
  onTownChoices: (open: TownTalkChoices | null) => void;
  onGiftTo: (npc: NpcId) => void;
  talkSituation: (npc: string) => TalkSituation;
  onHomeTap?: (home: import("@/lib/stackacres/housing").CityHome) => void;
  onRevivalTap: (institution: InstitutionId) => void;
  /** A tap on one of the Community Gym's stations (lib/stackacres/fitness.ts), where the tap landed. */
  onGymTap: (station: GymStationId, at: TapPoint) => void;
  /** A finger landed on the supply bus at either the Homestead loading road or Town Square. */
  onSupplyBusTap: (area: "homestead" | "city") => void;
  onSignpostTap: () => void;
  /** Ray's letter on the doorstep (lib/stackacres/first-days.ts). */
  onRayLetterTap: () => void;
  onWorkshopTap: () => void;
  onWellTap: (at: TapPoint) => void;
  /** Something bit. `castPower` is the power bar the cast was thrown on, 0 to 1. */
  onDockTap: (at: TapPoint, castPower: number) => void;
  onThicketTap: (at: TapPoint) => void;
  /** He walked off the map with a hunt still going. */
  onHuntLeft: () => void;
  /** A finger landed on one of the Homestead's own choppable trees (see
   *  lib/stackacres/tree-nodes.ts's `WOOD_NODE_IDS` and area.json's own
   *  `tag: "tree:<id>"` props). `nodeId` is that id, unvalidated here --
   *  the shell is what knows the real catalogue. */
  onTreeTap: (nodeId: string, at: TapPoint) => void;
  /** Whether he has the energy for a swing that costs it: the axe, and any
   *  swing on land being cleared. False once the shell has said why. Asked
   *  before the swing, so a tired farmer never swings at nothing. */
  maySwing: (at: TapPoint) => boolean;
  /** A finger landed on one of the Mine's three tagged boulders (see
   *  lib/stackacres/stone-nodes.ts's `STONE_NODE_IDS` and area.json's own
   *  `tag: "stone:<id>"` props). `nodeId` is the whole tag, which is the
   *  server's node id (`stone:mine-1`), unvalidated here --
   *  the shell is what knows the real catalogue. Same split `onTreeTap`
   *  already takes. */
  onStoneTap: (nodeId: string, at: TapPoint) => void;
  /** A finger landed on one of the Homestead's four forageable bushes (see
   *  lib/stackacres/forage.ts's `FORAGE_NODE_IDS` and area.json's own
   *  `tag: "forage:<id>"` props). `nodeId` is that id, unvalidated here --
   *  the shell is what knows the real catalogue, same split `onTreeTap`
   *  already takes. */
  onForageTap: (nodeId: string, at: TapPoint) => void;
  /** A finger landed on something standing on land still being cleared
   *  (lib/stackacres/land-clearing.ts). `obstacleId` is that obstacle's
   *  id; he swings at it and the shell sends the swing, same split
   *  `onTreeTap` takes. */
  onLandTap: (obstacleId: string, at: TapPoint) => void;
  onGreenhouseTap: () => void;
  onRayTap: (at: TapPoint) => void;
  onHouseTap: (at: TapPoint) => void;
  /** The bed in the farmhouse (a prop tagged `bed`): the farmer has walked up to it. */
  onBedTap: (at: TapPoint) => void;
  /** The looking-glass in the farmhouse: the shell opens the wardrobe. */
  onMirrorTap: () => void;
  onTravelerTap: (traveler: TravelerId, at: TapPoint) => void;
  onSecretZoneTap: (zoneId: HiddenZoneId, at: TapPoint) => void;
  onQuestPlaceTap: (placeId: QuestPlaceId, at: TapPoint) => void;
  onViewMoved: () => void;
  /** The farmer has just gone through a door or a gate: the shell shows where he has arrived. */
  onPlaceEntered: (name: string) => void;
  /** The world has taken the farmer for a cast, or given him back. The shell
   *  stands the thumb stick and the Use key down for the duration: they are
   *  refused anyway, and leaving them lit reads as the game having frozen. */
  onInputLocked: (locked: boolean) => void;
  /** He has walked up to the dock, or away from it. The belt shows the rod and the bait while he is there. */
  onNearWater: (near: boolean) => void;
  /** A tap while placing a building: the map square it landed on, in the Far Field or the grocery. */
  onBuildTap: (tile: Tile) => void;
  /** The farmer walked up to the grocery's Help Wanted board. */
  onJobBoardTap: () => void;
  /** The farmer walked up to the grocery manager's desk. */
  onStoreDeskTap: () => void;
  /** A finger landed on someone working at the grocery: their name, and the point over their head. */
  onStaffTap: (name: string, at: TapPoint) => void;
  /** The farmer walked up to the restaurant's door while it is for sale, or to its desk, fridge or a station. */
  onRestaurantTap: (what: RestaurantTap) => void;
  onLoungeDoorTap: () => void;
  onLoungeCardTableTap: () => void;
}

/**
 * What a tap landed on. `anchor` is the map point the farmer walks to and the menu opens over;
 * `face` is what he turns to on arrival, or null for open ground he walks onto.
 */
type Target =
  | { kind: "unit"; id: string; anchor: Point; face: Point }
  | { kind: "npc"; name: string; anchor: Point; face: Point }
  /** `reach` is a tree or rock's blocked footprint: he swings only from within a tile of it. */
  | { kind: "tag"; tag: string; anchor: Point; face: Point | null; reach?: Footprint }
  | { kind: "field"; anchor: Point; face: Point; world: WorldPoint }
  | { kind: "nothing" };

interface UnitNode {
  sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
  signature: string;
}

/**
 * One cast, from the power bar to whatever the gauge answered. `at` is where
 * the float sits in host CSS pixels, which is where the shell floats the
 * cast's own lines and where it anchored the gauge.
 */
interface CastRun {
  phase: CastPhase;
  side: CastSide;
  /** The Homestead water this cast lands in, null on the City's banks and anywhere else (shore-casting.ts). */
  shore: Shore | null;
  at: TapPoint;
  /** The power bar's reading when the cast was let go, 0 to 1 (fishing-cast.ts `castPowerAt`). */
  power: number;
  /** When the power bar started filling, while a press is held on it. */
  chargeFrom: number | null;
  /** The power bar over his head while he aims (see `showMeter`). */
  meter: { root: HTMLDivElement; fill: HTMLDivElement; hint: HTMLDivElement } | null;
  /** The float: thrown off the rod tip, then sitting on the water. */
  bobber: Phaser.GameObjects.Ellipse;
  /** The line from the rod tip to the float, once the cast is thrown (./fishing-line.ts). */
  line: Rope | null;
  /** How much line is out against the gap between its ends: droop above 1, taut below. */
  slack: number;
  lineGfx: Phaser.GameObjects.Graphics;
  /** The nibble's countdown, cancelled if the player backs out first. */
  timer: Phaser.Time.TimerEvent | null;
  /** The landed fish, from the moment it leaves the water (see `revealCatch`). */
  fish: Phaser.GameObjects.Image | null;
  /** Water dripping off it while he holds it up. */
  drips: Phaser.Time.TimerEvent | null;
}/** What the farm knows of an animal that changes how it looks or behaves on the map. */
function factsOf(unit: StackAcresSceneUnit): ResidentFacts {
  return { hungry: unit.state === "hungry", ready: unit.state === "ready", tended: unit.tended ?? true, trust: unit.trust ?? 0, grown: unit.grown ?? 1, coat: unit.coat ?? "plain" };
}



export class TopdownScene extends Phaser.Scene {
  private readonly callbacks: TopdownCallbacks;
  private readonly host: HTMLElement;
  private specs = new Map<TopdownArea, AreaSpec>();
  /** Places (LOADS_WITH) whose pictures are in, and the ones still loading with whoever is waiting on them. */
  private placesLoaded = new Set<TopdownArea>(["homestead"]);
  private placesLoading = new Map<TopdownArea, ((ok: boolean) => void)[]>();
  /** Counts every `enterArea`, so a trip still loading can tell he was put somewhere else meanwhile. */
  private moves = 0;
  private areaName: TopdownArea = "homestead";
  private area!: AreaSpec;
  private grid!: Grid;
  /** Everything drawn for the current area, torn down when he leaves it.
   *  Each object leaves this set when it is destroyed (see `keep`). */
  private layer = new Set<Phaser.GameObjects.GameObject>();
  private ground!: Phaser.GameObjects.Image;
  private player!: Phaser.GameObjects.Sprite;
  /** Where the farmer really is. His sprite and the camera are both snapped from this to device pixels. */
  private pos: Point = { x: 0, y: 0 };
  /** Device pixels per art pixel, from topdown-world.tsx's `pickZoom`. */
  private zoom = 1;
  private playerShadow!: Phaser.GameObjects.Ellipse;
  private animated: { sprite: Phaser.GameObjects.Image; frames: string[] }[] = [];
  private millRunning = false;
  private falls: Phaser.GameObjects.TileSprite[] = [];
  /** `canopy` is a tree's swaying top; `stump` marks the picked-over stub drawn in place of a bush with no seed. */
  private propImages: {
    spec: PropSpec;
    image: Phaser.GameObjects.Image;
    canopy?: Phaser.GameObjects.Image;
    treeShade?: Phaser.GameObjects.Ellipse;
    stump?: boolean;
    /** The rest of a building drawn in strips (`image` is the first), and where each sorts. */
    extras?: Phaser.GameObjects.Image[];
    strips?: readonly DepthStrip[];
  }[] = [];
  /** Fades whatever tall thing he is standing behind. */
  private readonly seeThrough = new SeeThrough(this);
  private npcSprites = new Map<string, { sprite: Phaser.GameObjects.Sprite; shadow: Phaser.GameObjects.Ellipse }>();
  /** The drawn beds, each with what its tint is made of: which tile it is (so
   *  the crop standing on it can be found again) and whether it is enriched. */
  private soilImages = new Map<string, { image: Phaser.GameObjects.Image; frame: string; enriched: boolean }>();
  /** The beds drawn last time, and on which map. A bed missing from here is
   *  one that has just been broken, and drops in; every other bed is only
   *  being redrawn (a neighbour joined it, or the soil list refreshed). */
  private drawnBeds = new Set<string>();
  private drawnBedsArea: string | null = null;
  /** Beds with water in them, by tile key -- see lib/stackacres/soil-moisture.ts. */
  private wetTiles = new Set<string>();
  private unitNodes = new Map<string, UnitNode>();
  /** Soil tile key -> the crop standing on it, so a tap on the bed square picks the crop. */
  private unitTiles = new Map<string, string>();
  /** The same the other way round, so a crop that was walked to can name its own bed. */
  private tileOfUnit = new Map<string, { tx: number; ty: number }>();
  /** Beds that held a crop on the last draw, so an optimistic id being swapped for a real one does not re-pop. */
  private occupiedTiles = new Set<string>();
  /** The Use key is held (use-key.tsx), so stepping onto a new bed works it too. */
  private useDown = false;
  /** The belt is holding the rod, so the Use key casts instead of working a square. */
  private rodHeld = false;
  /** What `onNearWater` last said, so it only fires on a change. */
  private nearWater = false;
  /** The last bed a held stroke worked, so one step never fires twice. */
  /** Squares already worked since Use went down, so turning back to a bed he just planted does not water it in the same hold. */
  private stroked = new Set<string>();
  /** An action animation is playing and must not be trampled by the walk cycle. */
  private acting = false;
  /** Squares he has been asked to water that the can has not poured on yet. */
  private pourQueue: Point[] = [];
  /** The square the can last poured on, which it pours on again when it tips a second time. */
  private lastPour: Point | null = null;
  /** The texture the farmer is drawn from: "farmer" (the shipped sheet) or one baked from the player's look. */
  private farmerKey = "farmer";
  private lookSerial = 0;
  /** A sheet handed over before the scene finished booting, applied once it has. */
  private pendingSheet: HTMLImageElement | null | undefined;
  /** The cast in progress, or null. Its presence is the input lock. */
  private cast: CastRun | null = null;
  /** The townsfolk fishing on this map: their casts, bites and catches. */
  private anglers!: AnglerRig;
  /** The bite's kick, decaying to nothing. Applied in `placeCamera`, because
   *  that sets the scroll outright every frame and would overwrite Phaser's
   *  own `shake` before it drew. */
  private shake = { left: 0, ms: 0 };
  private preview: Phaser.GameObjects.Graphics | null = null;
  /** The squares a held Use key will work, drawn green until it is let go. */
  private workPreview: Phaser.GameObjects.Container | null = null;
  /** The sprinkler on the belt, while one is: the beds it would water are shaded round the square he faces. */
  private sprinklerKind: SprinklerKind | null = null;
  private sprinklerPreview: Phaser.GameObjects.Container | null = null;
  /** Which square and kind the shading was drawn for, so it is only redrawn when one changes. */
  private sprinklerPreviewKey = "";
  /** The belt holds something a better hoe works in a row, so a held Use key charges instead of firing at once. */
  private chargeable = false;
  /** When the Use key went down, while it is being held still. */
  private charging: number | null = null;
  private chargeShown = false;
  private waterFrame = 0;
  private path: Point[] = [];
  private pending: Target | null = null;
  private facing: Dir = "down";
  /** Where he stood and which way he faced when the front was last probed, so the probe runs on a change and never per frame. */
  private frontTx = NaN;
  private frontTy = NaN;
  private frontFacing: Dir | null = null;
  private frontIndoor = false;
  private frontDirty = true;
  /** The tap target in front of him (a person, a counter, a tree, a rock, a bush), kept for the Smart Action press. */
  private frontTarget: Target | null = null;
  /** The shell has an action for the front square: mark it. */
  private smartLit = false;
  private frontMark: Phaser.GameObjects.Graphics | null = null;
  private booted = false;
  private down: { x: number; y: number; t: number } | null = null;
  /**
   * The free camera (lib/stackacres-td/camera.ts). `following` is the normal
   * state: pinned to the farmer, snapped to device pixels, crisp. A drag or a
   * pinch drops it onto `centre` instead, and `returning` eases it home the
   * moment he moves again.
   */
  private following = true;
  /** How far above the map's top the camera may show, eased toward what a cast needs (fishing-cast.ts `castHeadroom`). */
  private headroom = 0;
  /** The ground mirrored upward, filling that room with more lake. Made the first time a cast needs it. */
  private mirror: Phaser.GameObjects.Image | null = null;
  private returning = false;
  private centre: Point = { x: 0, y: 0 };
  /** The follow zoom topdown-world.tsx picked for this canvas, and the whole steps a pinch may rest at. */
  private fitZoom = 1;
  private zooms: ZoomRange = { min: 1, max: 1 };
  /** Where a pinch is easing to once the fingers lift; equal to `zoom` whenever nothing is settling. */
  private zoomTarget = 1;
  /** Every finger currently down on the map, in host CSS pixels, so one can pan and two can pinch. */
  private touches = new Map<number, Point>();
  private gesture: "none" | "pan" | "pinch" = "none";
  /** What the pinch started from: the finger gap, the zoom, and the map point under the midpoint. */
  private pinch: { gap: number; zoom: number; anchor: Point } | null = null;
  /** The player has pinched, so a resize must re-clamp their zoom rather than yank it back to the follow zoom. */
  private zoomedByPlayer = false;
  /** The thumb stick's push: a direction whose length is the share of full speed, or null when let go. */
  private stick: Point | null = null;
  /** The stick moved him on the last frame; false while it pushes him into a wall. */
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
  /** A stalk going on across this map, or null. */
  private hunt: HuntGround | null = null;
  /** Today is a rainy one: rain falls outdoors. */
  private rainy = false;
  /** The area's water squares, for the ducks. */
  private waterTiles = new Set<string>();
  /** Where an animal may stand: on the map, and on water for a swimmer or open dry ground for everyone else. */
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
  private landmarks!: LandmarkLabel;
  /** When a resting mouse was last looked at for a name, so a long sweep does not hit-test every event. */
  private hoverAt = 0;
  private busRig!: SupplyBusRig;
  /** The town is short of stock because the last bus left short: bare shelves in the grocery. */
  private shelvesBare = false;
  /** When the farmer last picked a choice, or the choices opened: they go if he doesn't say more. */
  private choicesAt = 0;
  /** Arrows on the view's edge toward the gates he has not been through yet. */
  private gates!: GatePointers;
  /** A dev preview of hired hands working a farm and store (startWorksiteDemo), or null. */
  private worksite: WorksiteCrew | null = null;
  /** A pinned clock (setClock) and when it was pinned: the people on their rounds keep walking from it. */
  private pinnedClock: { hour: number; at: number } | null = null;
  /** prefers-reduced-motion: the wind, smoke and lamp flicker stop; the time of day and walking stay. */
  private reducedMotion = false;
  /** The give in his body when a picked crop lands in his hands (`squashFarmer`). */
  private farmerSquash: Phaser.Tweens.Tween | null = null;
  /** Set from the step through a door until its dissolve ends; taps and the stick wait meanwhile. */
  private travelling = false;
  /** When each far place's pictures were last started loading ahead of him (`warmPlaces`). */
  private warmTriedAt = new Map<TopdownArea, number>();

  // What the shell last said, kept so an area rebuild can redraw it.
  private units: StackAcresSceneUnit[] = [];
  private soil: SoilTile[] = [];
  /** `soil` keyed by tile, built once per soil change rather than once per crop per draw. */
  private soilMap = createSoilMap([]);
  private travelerUnlocks: Partial<Record<TravelerId, boolean>> = {};
  /** Tag of a tree or boulder that is spent (`tree:homestead-1`) -> when it grows back. */
  private spent = new Map<string, number>();
  /** Tag -> the comeback tween of a tree or boulder that has just regrown. */
  private growing = new Map<string, Phaser.Tweens.Tween>();
  /** Ids of the obstacles already cleared off unclaimed land. Unlike a
   *  chopped tree, nothing here comes back, so this only ever grows. */
  private landDown = new Set<string>();
  /** What each obstacle on land being cleared is, so a tap knows to swing the axe or the pick. */
  private landKinds = new Map<string, LandObstaclePlacement["kind"]>();
  /** What broke, lying on the ground in chunks until he walks near (./chunk-drops.ts). */
  private drops!: ChunkDrops;
  /** The swing in the air: what it is at, and when the blade lands. */
  private swing: { tag: string; strikeAt: number } | null = null;
  /** Things that have come down while the blade was still in the air. They stay drawn until it lands. */
  private holding = new Set<string>();
  /** Tag -> when he last swung at it. Only what he just swung at breaks apart; a stump
   *  that was already down when the map loaded, or felled on another device, just is. */
  private swungAt = new Map<string, number>();
  /** The fence pieces the farm has put up, and what draws them. */
  private fences: FencePiece[] = [];
  private fenceImages: Phaser.GameObjects.Image[] = [];
  /** The sprinklers the farm has put up, and what draws them. */
  private sprinklers: Sprinkler[] = [];
  private sprinklerImages: Phaser.GameObjects.Image[] = [];
  private paths: PathPiece[] = [];
  private pathImages: Phaser.GameObjects.Image[] = [];
  /** The squares of this map with a cobble piece on them. */
  private pathSquares = new Set<string>();
  /** The guard dogs on the Homestead, and what draws them. */
  private guardDogs: readonly GuardDog[] = [];
  private ownsCat = false;
  private guardDogImages: Phaser.GameObjects.Image[] = [];
  /** The buildings standing on the Far Field, and what draws them there. */
  private empireBuildings: PlacedEmpireBuilding[] = [];
  private buildingImages: Phaser.GameObjects.Image[] = [];
  /** Placing a building: taps pick a square rather than walk. */
  private buildMode = false;
  private buildGhost: BuildGhost | null = null;
  private ghostObjects: Phaser.GameObjects.GameObject[] = [];
  /** The grocery as its owner has it (or null for the store as it was built, crew and all), and the piece of
   *  it being placed. */
  private grocery: GroceryScene | null = null;
  private groceryGhost: GroceryGhost | null = null;
  private groceryObjects: Phaser.GameObjects.GameObject[] = [];
  /** The restaurant as the server last sent it, or null until the player owns it, and the piece being placed. */
  private restaurant: RestaurantState | null = null;
  private restaurantGhost: RestaurantGhost | null = null;
  private restaurantObjects: Phaser.GameObjects.GameObject[] = [];
  /** The shift being worked while the farmer is in the room: its people, and the plates and lit stoves by key. */
  private restaurantFloor: RestaurantFloor | null = null;
  private restaurantCrew: WorksiteCrew<RestaurantFloor> | null = null;
  private heldDish: Phaser.GameObjects.Container | null = null;
  private restaurantDeliveryMarker: Phaser.GameObjects.Ellipse | null = null;
  private readonly restaurantLaid = new Map<string, Phaser.GameObjects.Image[]>();
  private restaurantSyncAt = 0;
  /** He is standing at the restaurant's door before it is his, so the sign isn't read out again every frame. */
  private atSaleDoor = false;
  private farmNow: () => number = () => Date.now();
  private nextRegrowCheck = 0;
  private hand!: HandRig;
  private handHired = false;
  /** Where the Greenhouse stands, kept for an area rebuild and for a push that lands before boot. */
  private greenhouse: GreenhouseSite | null = null;
  /** The Greenhouse being placed, and what is drawn for it. */
  private greenhouseGhost: GreenhouseGhost | null = null;
  private greenhouseGhostObjects: Phaser.GameObjects.GameObject[] = [];
  /** The Greenhouse's picture has been asked for and has not landed yet. */
  private greenhouseLoading = false;
  /** When a refused gate last said so, so a stick held into it does not say it every frame. */
  private gateRefusedAt = 0;

  private readonly saveKey: string;
  private readonly touch: boolean;
  private readonly cityBudget = new CityFrameBudget();
  private readonly cityView = new Phaser.Geom.Rectangle();

  constructor(callbacks: TopdownCallbacks, host: HTMLElement, options: { saveKey: string; touch?: boolean }) {
    super("stackacres-td");
    this.callbacks = callbacks;
    this.host = host;
    this.saveKey = options.saveKey;
    this.touch = options.touch === true;
  }

  preload(): void {
    for (const area of AREAS) {
      // An area ships only as many ground frames as its water needs, so its pictures wait for its JSON.
      if (LOADS_WITH[area] === "homestead") {
        this.load.once(`filecomplete-json-area:${area}`, (_key: string, _type: string, data: AreaSpec) => this.queueAreaArt(area, data));
      }
      this.load.json(`area:${area}`, `${ASSETS}/areas/${area}/area.json`);
    }
    this.load.json("look:bakery", `${ASSETS}/areas/restaurant/bakery.json`);
    this.load.atlas("common", `${ASSETS}/common/sprites.png`, `${ASSETS}/common/sprites.json`);
    this.load.atlas("critters", `${ASSETS}/common/critters.png`, `${ASSETS}/common/critters.json`);
    this.load.atlas(LIVESTOCK_TEXTURE, `${ASSETS}/common/livestock.png`, `${ASSETS}/common/livestock.json`);
    this.load.atlas("buildings", `${ASSETS}/common/buildings.png`, `${ASSETS}/common/buildings.json`);
    this.load.image("forest", `${ASSETS}/common/forest.png`);
    this.load.image("ray-letter", `${ASSETS}/common/ray-letter.png`);
    this.load.spritesheet("delivery-truck", `${ASSETS}/common/delivery-truck.png`, { frameWidth: 144, frameHeight: 144 });
    this.load.spritesheet("shopping-cart", `${ASSETS}/common/shopping-cart.png`, { frameWidth: 32, frameHeight: 32 });
    this.load.spritesheet("cobble", `${ASSETS}/common/cobble.png`, { frameWidth: 32, frameHeight: 32 });
    this.load.image("sprinkler-wooden", `${ASSETS}/common/sprinkler-wooden.png`);
    this.load.image("sprinkler-stone", `${ASSETS}/common/sprinkler-stone.png`);
    this.load.spritesheet("fence", `${ASSETS}/common/fence.png`, { frameWidth: FENCE_FRAME.width, frameHeight: FENCE_FRAME.height });
    for (const [key, file] of Object.entries(PRODUCE_ART)) this.load.image(key, `${ASSETS}/icons/${file}.png`);
    this.load.image("waterfall", `${ASSETS}/common/waterfall.png`);
    this.load.image("water-film", `${ASSETS}/common/water-film.png`);
    this.load.spritesheet("fish", `${ASSETS}/common/fish.png`, { frameWidth: FISH_CELL, frameHeight: FISH_CELL });
    // A farm that has its Greenhouse already gets the picture with everything else, so it is standing
    // when the map first shows. Everyone else fetches it the day they build one (`greenhouseArtReady`).
    if (this.greenhouse) this.load.image(GREENHOUSE.source, GREENHOUSE.art);
    for (const name of CHARACTERS) {
      this.load.aseprite(name, `${ASSETS}/characters/${name}.png`, `${ASSETS}/characters/${name}.json`);
    }
  }

  create(): void {
    for (const area of AREAS) this.specs.set(area, this.cache.json.get(`area:${area}`) as AreaSpec);
    this.composeGrocery();
    this.composeRestaurant();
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
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.reducedMotion = motion.matches;
    const onMotion = (event: MediaQueryListEvent) => {
      this.reducedMotion = event.matches;
    };
    motion.addEventListener("change", onMotion);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.host.removeEventListener("pointerdown", this.onPointerDown);
      this.host.removeEventListener("pointermove", this.onPointerMove);
      this.host.removeEventListener("pointerup", this.onPointerUp);
      this.host.removeEventListener("pointercancel", this.onPointerCancel);
      this.host.removeEventListener("pointerleave", this.onPointerLeave);
      this.host.removeEventListener("contextmenu", this.onContextMenu);
      motion.removeEventListener("change", onMotion);
    });
    this.daylight = new DaylightLayer(this, (object) => this.keep(object));
    if (this.clockSource) this.daylight.setSource(this.clockSource);
    this.sunlight = new SunlightLayer(this, (object) => this.keep(object), this.wind);
    this.smoke = new ChimneySmoke(this, (object) => this.keep(object));
    this.loops = new AmbientAnims(this, (object) => this.keep(object));
    this.life = new AmbientLife(this, (object) => this.keep(object));
    this.water = new WaterFilm(this, (object) => this.keep(object));
    this.anglers = new AnglerRig(this, (object) => this.keep(object));
    this.people = new PeopleLife(this, (object) => this.keep(object), STANDING);
    this.livestock = new Livestock(this, (object) => this.keep(object));
    this.rain = new RainLayer(this, (object) => this.keep(object));
    this.walkers = new NpcWalkers(new Map<string, AreaSpecForRoutines>(this.specs), STANDING);
    this.walkers.setHourLength(STACKACRES_HOUR_MS);
    this.walkers.shelvesBare = this.shelvesBare;
    this.walkers.setGreenhouse(this.greenhouse);
    this.walkers.setRainyDays(this.rainyDays);
    this.walkers.setRevival(this.revival);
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
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.speech.clear();
      this.choices.close();
      this.gates.clear();
      this.landmarks.hide();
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
    // The cast's beats are cut out of the rig's own fishing tag, so they are
    // animations the sheet does not carry and this scene registers itself.
    // Once, here: an animation is a shared keyed thing in Phaser, and building
    // one mid-play blanks the sprite for a frame.
    this.buildCastAnims();
    // Every visit starts in front of the farmhouse, by the well (lib/stackacres/first-days.ts).
    this.enterArea("homestead", HOMESTEAD_PORCH);
    this.booted = true;
    if (this.pendingSheet !== undefined) this.setFarmerSheet(this.pendingSheet);
    this.callbacks.onReady();
  }

  update(time: number, delta: number): void {
    this.marketOwnerClock += delta;
    if (this.marketOwnerClock > 1000) {
      this.marketOwnerClock = 0;
      this.syncMarketOwner();
    }
    if (this.travelling) {
      // Nothing to walk: the farmer is between two places.
    } else if (this.stick) this.walkByStick(delta);
    else if (this.path.length > 0) this.walk(delta);
    if (this.areaName === "homestead") this.hand.update(time, delta, this.grid, this.reducedMotion);
    if (this.charging !== null) this.updateCharge(time);
    if (this.sprinklerKind !== null) this.updateSprinklerPreview();
    // With the mouse over a square, holding Use works whatever it is moved across.
    if (this.useDown && this.charging === null) {
      if (this.hover) this.strokeAimed();
      else if (this.isWalking()) this.useSquare(true);
    }
    this.checkNearWater();
    this.checkFront();
    this.updateHover(time);
    if (this.shake.ms > 0) this.shake.ms = Math.max(0, this.shake.ms - delta);
    if (this.areaName === "city" && this.touch && this.fitZoom > 1 && !this.travelling && !this.cast
      && !this.zoomedByPlayer && this.touches.size === 0 && this.cityBudget.shouldReduce(this.game.loop.rawDelta)) {
      this.setZoom(this.callbacks.onCityScale(this.fitZoom - 1));
    }
    this.easeCamera(delta);
    this.easeHeadroom(delta);
    this.placeCamera();
    this.stepCast(delta);
    // Trees and grass stand still: the baked shadows can't lean with a crown, so a swaying crown read as the
    // shadows swinging. The golden light on the crowns stays. `this.wind.update` brings the sway back.
    this.warmPlaces(time);
    this.regrowNodes(time);
    if (!this.reducedMotion) for (const fall of this.falls) fall.tilePositionY -= (delta / 1000) * FALL_SPEED / fall.tileScaleY;
    const cityView = this.areaName === "city" ? this.cityView : undefined;
    this.smoke.update(time, this.reducedMotion, cityView);
    this.loops.update(time, this.daylight.hour(), this.reducedMotion, cityView);
    this.drops.update(time, delta);
    this.daylight.update(time, this.reducedMotion, cityView);
    this.sunlight.update(time, this.daylight.hour(), this.reducedMotion, this.cameras.main.worldView);
    if (!this.area.indoor) this.life.update(time, this.daylight.hour(), this.reducedMotion, this.cameras.main.worldView, this.areaName === "empire" ? this.grid : undefined);
    this.water.update(time, this.reducedMotion, cityView);
    // What he really covered since the last frame, in px a second: the animals go by this. A jump is not a dash.
    const covered = Math.hypot(this.pos.x - this.farmerWas.x, this.pos.y - this.farmerWas.y);
    this.farmerWas = { x: this.pos.x, y: this.pos.y };
    const speed = delta > 0 && covered < 40 ? (covered * 1000) / delta : 0;
    this.updateLivestock(time, delta, speed);
    this.hunt?.update(time, delta, this.pos, speed, this.daylight.hour(), this.reducedMotion);
    this.rain.update(time, delta, this.cameras.main.worldView, this.reducedMotion);
    this.walkers.update(
      time,
      delta,
      this.routineDay(),
      this.routineHour(),
      this.areaName,
      { x: this.pos.x, y: this.pos.y, walking: this.isWalking() },
      this.npcSprites,
      (name) => this.npcVisible(name),
      this.reducedMotion,
      this.pending?.kind === "npc" ? this.pending.name : null,
      (name) => {
        // A greeting is only the cue over their head. Talking starts when the farmer picks Chat.
        this.people.emote(name, greeting(name, this.daylight.hour()), time, this.player);
      },
      (name, partner, text, ms) => {
        const node = this.npcSprites.get(name);
        if (node) this.speech.say(name, partner, text, ms, time, () => (node.sprite.visible ? { x: node.sprite.x, y: node.sprite.y } : null));
      },
      cityView,
    );
    this.anglers.update(time, this.walkers.anglers(), this.reducedMotion);
    this.speech.update(time);
    this.landmarks.update(time);
    this.updateTownChoices(time);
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
    this.worksite?.update(delta, this.reducedMotion);
    this.updateRestaurant(time, delta);
    this.storeSpeaker(time);
    if (!cityView && !this.reducedMotion && this.millRunning) {
      for (const { spec, image } of this.propImages) {
        if (spec.frame === "windmillBlades") image.rotation += delta * 0.004;
      }
    }
  }

  /** How far the town's institutions have been restored: the City's revival props and the townsfolk's days follow it. */
  setRevival(stages: RevivalStages): void {
    if (INSTITUTION_IDS.every((id) => stages[id] === this.revival[id])) return;
    this.revival = stages;
    this.walkers?.setRevival(stages);
    if (this.booted && this.areaName === "city") this.applyGates();
  }

  private revival: RevivalStages = FRESH_REVIVAL;

  /** The farm days the server says are rainy: Ray, Pierre, Ivy and the market crowd keep their rain days. */
  setRainyDays(days: readonly number[]): void {
    this.rainyDays = days;
    this.walkers?.setRainyDays(days);
  }

  private rainyDays: readonly number[] = [];

  setRainy(rainy: boolean): void {
    if (rainy === this.rainy) return;
    this.rainy = rainy;
    if (this.booted) this.rain.build(rainy, this.area.indoor, this.area.width * this.area.tile, this.area.height * this.area.tile);
  }

  setMillRunning(running: boolean): void {
    this.millRunning = running;
  }

  /** Everything standing on this map that might stand at the water's edge, for its reflection (water-film.ts). */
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

  private walk(delta: number): void {
    const from = this.pos;
    // Face along the segment he is on, not the last frame's step, so the walk only turns at a waypoint.
    const next = this.path[0];
    if (Math.hypot(next.x - from.x, next.y - from.y) > 0.01) this.facing = this.headingFor(next.x - from.x, next.y - from.y);
    const pace = WALK_SPEED * this.huntPace();
    this.playWalk(pace);
    const { at, path } = advance(from, this.path, (pace * delta) / 1000);
    this.path = path;
    this.setPlayerAt(at);
    if (this.takeExit(at)) return;
    if (this.path.length === 0) this.arrive();
  }

  /** The stick walks him directly, sliding along whatever he pushes into; a tap walk in progress gives way to it. */
  private walkByStick(delta: number): void {
    const stick = this.stick!;
    if (this.path.length > 0 || this.pending) {
      this.path = [];
      this.pending = null;
      this.clearMarker();
    }
    const speed = WALK_SPEED * this.huntPace() * Math.hypot(stick.x, stick.y);
    // A slow phone still walks at full speed, but a long stall (a tab coming back) isn't one big lurch.
    const at = steer(this.grid, this.pos, stick, (speed * Math.min(delta, 100)) / 1000);
    this.facing = this.headingFor(stick.x, stick.y);
    if (Math.hypot(at.x - this.pos.x, at.y - this.pos.y) > 0.001) {
      this.playWalk(speed);
      this.setPlayerAt(at);
      this.stickWalking = true;
      this.takeExit(at);
      return;
    }
    // Pushed into a wall: stand facing it, so he reads as blocked rather than walking on the spot.
    // Not mid-swing or mid-job, which would cut it short; it stands him itself when it ends.
    if (!this.acting && (this.stickWalking || this.player.frame.name !== STANDING[this.facing])) this.stand();
    this.stickWalking = false;
  }

  private playWalk(speed: number): void {
    // A stroke acts each bed out while he keeps moving (Kayo's call), so the
    // action animation owns the sprite until it finishes; the walk resumes after.
    if (this.acting) return;
    const key = `walk_${this.facing}`;
    const timeScale = speed / WALK_TIMED_FOR;
    const current = this.player.anims.currentAnim;
    if (current?.key !== key || !this.player.anims.isPlaying) {
      // A turn mid-stride carries on from the same point in the cycle. Restarting
      // at the first frame snapped his feet back together on every change of
      // heading, a hitch you saw on each corner of a tap-walk.
      const turning = current?.key.startsWith("walk_") && this.player.anims.isPlaying;
      const localFrame = turning && current && this.player.anims.currentFrame
        ? current.frames.indexOf(this.player.anims.currentFrame)
        : -1;
      const startFrame = turning && localFrame >= 0 ? Math.max(0, localFrame - 1) : 0;
      this.player.off(Phaser.Animations.Events.ANIMATION_COMPLETE, this.onActionDone);
      this.player.play({ key, repeat: -1, timeScale, startFrame });
    } else {
      this.player.anims.timeScale = timeScale;
    }
  }

  /** Stepping into an exit to an area he may enter takes him there. */
  private takeExit(at: Point): boolean {
    if (this.travelling) return false;
    const mapW = this.area.width * this.area.tile;
    this.checkSaleDoor(at);
    const exit = this.area.exits.find((e) => {
      // A gate along a side edge (the bridge, the Far Field's road) reaches in from the edge.
      const thin = e.w <= 12 && e.h > e.w;
      const left = thin && e.x + e.w / 2 > mapW / 2 ? e.x - EDGE_GATE_REACH : e.x;
      const right = thin && e.x + e.w / 2 <= mapW / 2 ? e.x + e.w + EDGE_GATE_REACH : e.x + e.w;
      return at.x >= left && at.x < right && at.y >= e.y && at.y < e.y + e.h && this.canEnter(e.to);
    });
    if (!exit) return false;
    this.path = [];
    this.pending = null;
    const leavingBakery = this.areaName === "restaurant" && this.restaurant?.shift.venue === "bakery";
    this.travelTo(exit.to, leavingBakery ? { x: 682, y: 440 } : exit.spawn);
    return true;
  }

  /**
   * Walking toward a gate to a far place (the City, the Far Field) starts loading that place's pictures, so
   * they are in by the time he is through it; walking off without going through lets them go again. Without
   * this the pictures only began loading once he stepped on the gate, and he stood there waiting.
   */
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

  /** Goes through a door or a gate, once the place past it has its pictures in (LOADS_WITH). */
  private travelTo(to: TopdownArea, spawn: Point): void {
    this.travelling = true;
    const moves = this.moves;
    // A place whose pictures aren't in yet loads first, with him standing at its gate.
    if (!this.placesLoaded.has(LOADS_WITH[to])) this.stand();
    this.withArea(to, (ok) => {
      // Put somewhere else meanwhile (the map sheet, a spec): that move wins.
      if (this.moves !== moves) {
        this.travelling = false;
        return;
      }
      if (ok) {
        this.crossTo(to, spawn);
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

  /**
   * The crossing itself: the outgoing view is grabbed, the next place is built underneath, and the grab pushes in
   * (pulls back, leaving a room) while it dissolves, and the shell is told the place's name to show. If the grab
   * never arrives (a hidden tab), the place still changes.
   */
  private crossTo(to: TopdownArea, spawn: Point): void {
    const leaving = this.area.indoor;
    if (leaving || this.specs.get(to)?.indoor) doorSound();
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
    // A JPEG: the view is opaque and only fades out, and it encodes far faster than a PNG of the whole canvas.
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

  /** Both venues use the same walkable floor and furniture atlas. */
  enterKitchen(state: RestaurantState): void {
    if (this.areaName !== "city" || this.travelling) return;
    this.setRestaurant(state);
    this.travelTo("restaurant", this.specs.get("restaurant")!.spawn);
  }

  private canEnter(area: TopdownArea): boolean {
    if (area === "gym") return this.revival.gym >= GYM_STATIONS.bag.stage;
    // The restaurant opens once it is bought.
    if (area === "restaurant") return this.restaurant !== null;
    return area !== "empire" || EMPIRE_ENABLED;
  }

  /** Walking up to the restaurant's door before it is his reads him the sign, once each time he comes to it. */
  private checkSaleDoor(at: Point): void {
    if (this.areaName !== "city" || this.restaurant !== null) return;
    const door = this.area.exits.find((e) => e.to === "restaurant");
    const here = door !== undefined && at.x >= door.x && at.x < door.x + door.w && at.y >= door.y && at.y < door.y + door.h;
    if (here && !this.atSaleDoor) {
      this.path = [];
      this.pending = null;
      this.callbacks.onRestaurantTap("sign");
    }
    this.atSaleDoor = here;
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
    if (this.player.depth !== y) this.player.setDepth(y);
    this.playerShadow.setPosition(x + 1, y + 1);
  }

  /**
   * Centres the camera on the farmer, snapped to device pixels, every frame.
   *
   * This replaces Phaser's `startFollow` with rounding, which floored the
   * camera and the sprite separately in whole art pixels: whenever the
   * farmer's position and the view's half-width fell on opposite sides of a
   * pixel, he jumped a pixel against the screen and back. Snapping both from
   * the same point keeps him still on screen while the ground slides.
   *
   * A pan or a pinch centres it on `centre` instead of on him (camera.ts).
   * The snapping is the same either way, so a settled free camera is exactly
   * as crisp as a following one.
   */
  private placeCamera(): void {
    const cam = this.cameras.main;
    const viewW = cam.width / this.zoom;
    const viewH = cam.height / this.zoom;
    const mapW = this.area.width * this.area.tile;
    const mapH = this.area.height * this.area.tile;
    const wanted = this.following ? this.pos : this.centre;
    // Above the top edge counts as map while a cast needs the room.
    const room = this.snap(this.headroom);
    const clamped = clampCentre({ x: this.snap(wanted.x), y: this.snap(wanted.y) + room }, viewW, viewH, mapW, mapH + room);
    const at = { x: clamped.x, y: clamped.y - room };
    // Kept in step while following, so a pan starts from what is on screen rather than from a stale point.
    if (this.following) this.centre = at;
    // The bite's kick: a whole device pixel either way, alternating, so it
    // reads as a jolt rather than as the camera drifting.
    const kick = this.shake.ms > 0 ? (Math.round(this.shake.ms / 40) % 2 === 0 ? this.shake.left : -this.shake.left) : 0;
    const left = this.snap(at.x - viewW / 2 + kick);
    const top = this.snap(at.y - viewH / 2);
    // Phaser zooms about the camera's centre, so scroll is the view's left edge shifted by the zoomed-away margin.
    // worldView is still the previous frame here. Cover a pan, pinch or area jump immediately.
    if (this.areaName === "city") this.cityView.setTo(left, top, viewW, viewH);
    cam.setScroll(left + viewW / 2 - cam.width / 2, top + viewH / 2 - cam.height / 2);
  }

  // ------------------------------------------------------------------ areas

  private groundKey(): string {
    return `ground:${this.areaName}:${this.area.ground ?? this.waterFrame % this.area.frames}`;
  }

  private queueAreaArt(area: TopdownArea, spec: AreaSpec): void {
    for (const { key, file, atlas } of areaArt(area, spec)) {
      if (atlas) this.load.atlas(key, `${file}.png`, `${file}.json`);
      else this.load.image(key, `${file}.png`);
    }
  }

  /** The texture keys a place's pictures are held under: its areas' own, and its people's sheets. */
  private placeTextures(place: TopdownArea): string[] {
    const keys = [...(PLACE_CHARACTERS[place] ?? [])];
    for (const area of AREAS) {
      if (LOADS_WITH[area] === place) keys.push(...areaArt(area, this.cache.json.get(`area:${area}`) as AreaSpec).map((art) => art.key));
    }
    return keys;
  }

  /**
   * Calls `then` once `area`'s pictures are in (LOADS_WITH): straight away if they already are, else once they've
   * loaded. `ok` is false if any of them didn't, and then none are kept.
   */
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
    this.placesLoaded.delete(place);
    for (const key of this.placeTextures(place)) if (this.textures.exists(key)) this.textures.remove(key);
    // An aseprite sheet leaves its frame data in the JSON cache, and the loader won't load a key that's still there.
    for (const name of PLACE_CHARACTERS[place] ?? []) this.cache.json.remove(name);
  }

  private enterArea(name: TopdownArea, spawn: Point): void {
    this.moves += 1;
    this.frontDirty = true;
    this.frontMark = null;
    this.frontTarget = null;
    // A cast's bobber and line are kept objects on the old area's layer, so a
    // rebuild would leave the run pointing at destroyed sprites and the input
    // lock on forever. Dropping it here is the one place that cannot happen.
    if (this.cast) {
      this.cast.timer?.remove();
      this.cast.drips?.remove();
      this.cast.meter?.root.remove();
      this.cast = null;
      this.stopCastSounds();
      this.callbacks.onInputLocked(false);
    }
    this.acting = false;
    this.mirror = null;
    this.headroom = 0;
    for (const object of [...this.layer]) object.destroy();
    this.layer.clear();
    this.animated = [];
    this.falls = [];
    this.propImages = [];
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
    // Walking out of the woods is the end of the hunt. Its drawings went with the area's.
    if (this.hunt) {
      this.hunt = null;
      this.life.setWildlifeShown(true);
      this.callbacks.onHuntLeft();
    }
    this.waterTiles = new Set();
    this.npcSprites.clear();
    this.walkers.clear();
    this.speech.clear();
    this.choices.close();
    this.gates.clear();
    this.landmarks.hide();
    this.anglers.reset();
    // Having been through a gate is all the pointer to it was for.
    if (name === "city" || name === "empire") this.gates.markSeen(name);
    this.stopWorksiteDemo();
    this.closeRestaurant();
    this.soilImages.clear();
    for (const image of this.fenceImages) image.destroy();
    this.fenceImages = [];
    for (const image of this.sprinklerImages) image.destroy();
    this.sprinklerImages = [];
    for (const image of this.pathImages) image.destroy();
    this.pathImages = [];
    for (const image of this.guardDogImages) image.destroy();
    this.guardDogImages = [];
    for (const image of this.buildingImages) image.destroy();
    this.buildingImages = [];
    for (const object of this.ghostObjects) object.destroy();
    this.ghostObjects = [];
    for (const object of this.greenhouseGhostObjects) object.destroy();
    this.greenhouseGhostObjects = [];
    for (const object of this.groceryObjects) object.destroy();
    this.groceryObjects = [];
    for (const object of this.restaurantObjects) object.destroy();
    this.restaurantObjects = [];
    this.wetTiles.clear();
    this.unitNodes.clear();
    this.preview = null;
    this.marker = null;

    if (this.touch && (this.areaName === "city") !== (name === "city")) {
      this.cityBudget.reset();
      this.fitZoom = this.callbacks.onCityScale(name === "city" ? Infinity : null);
    }
    this.areaName = name;
    // Shut inside a building the outdoor sounds stop (and the grocery gets its own).
    setAmbienceRoom(roomOf(name));
    setStackAcresMusicRoomGain(roomMusicGain(roomOf(name)));
    this.area = this.specs.get(name)!;
    // Before any tree is built: each canopy hands the sun its top as it is made.
    this.sunlight.build(this.area.width * this.area.tile, this.area.height * this.area.tile, this.area.indoor);

    // Beyond the map's edges is forest, not the dark behind the world: the camera
    // is not fenced to the map, so a pan or a walk to an edge would otherwise look
    // past it. One repeated picture, far enough out to cover the widest view at
    // the lowest zoom, drawn under everything. Rooms go without: a room is meant to
    // float in the dark.
    // Phaser gives a tile sprite a canvas texture its own size, which WebGL never draws
    // into: 68 MB on the Homestead. Built smaller and scaled back up, it draws the same.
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
    // The ground picture is drawn at the large atlas's own 32px per tile while the
    // map is authored at 16 units per tile, so it is sized to the map rather
    // than to its own pixels. That is the whole of the resolution change: twice
    // the texels per world unit, same size on screen, and no coordinate moved.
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
          // A rug lies on the floor: over the ground, under everyone's shadow.
          .setDepth(spec.flat ? -5 : spec.y),
      );
      let canopy: Phaser.GameObjects.Image | undefined;
      const cut = this.cutBuilding(spec, image);
      if (spec.frames.length > 1) this.animated.push({ sprite: image, frames: spec.frames });
      if (spec.sway) {
        canopy = this.keep(
          this.add.image(image.x, image.y, `props:${name}`, spec.sway.frame).setOrigin(0, 0).setScale(spec.scale).setDepth(spec.y + 0.5),
        );
        this.wind.add(canopy, spec.x, spec.y, spec.sway.amp, spec.sway.rustle);
        // Interleaving hundreds of ADD copies with normal props flushes WebGL at every switch.
        if (name !== "city" || !this.touch) {
          this.sunlight.lightCanopy(canopy, spec.x, spec.y, spec.sway.amp, spec.sway.rustle, name === "city");
        }
      } else if (spec.passable && !spec.flat) {
        // A bush has no separate top, so the whole sprite shivers.
        this.wind.add(image, spec.x, spec.y, 0, true);
      }
      if (name === "city") {
        cullScenery(image);
        if (canopy) cullScenery(canopy);
        for (const strip of cut?.extras ?? []) cullScenery(strip);
      }
      if (spec.falls) {
        // The drawn waterfall stays put under its lip and splash; the sheet between them is scrolled downward.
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
        // The picked-over stub, hidden until the bush is spent. It keeps the tag so a tap on it still answers.
        // A felled tree or mined boulder leaves nothing: its own picture just goes, and its tiles stop blocking.
        const stump = this.keep(this.add.image(spec.x, spec.y, PICKED_ART.texture).setOrigin(0.5, 1).setDepth(spec.y).setVisible(false));
        this.propImages.push({
          spec: { ...spec, w: stump.width, h: stump.height, ax: stump.width / 2, ay: stump.height, blocks: [], sway: undefined },
          image: stump,
          stump: true,
        });
      }
    }
    this.buildLandObstacles();
    this.placeGreenhouse();
    this.drawGreenhouseGhost();
    this.trackSeeThrough();
    // Plan town walks against the live grid once. Building it after spawning
    // invalidates the entire crowd's freshly computed paths on the first frame.
    if (name === "city") this.applyGates();
    // Someone who keeps a routine is placed by the clock wherever their day has taken them, so they are
    // made in every area and shown only in the one they are in (npc-walkers.ts). Everyone else stands
    // where area.json puts them.
    this.groundUnderfoot.clear();
    const spawnNpc = (name: string, x: number, y: number, driven: boolean) => {
      const sprite = this.keep(this.add.sprite(x, y, name, STANDING.down).setOrigin(0.5, CHARACTER_ORIGIN_Y).setDepth(y));
      this.anims.createFromAseprite(name, undefined, sprite);
      this.bindFootsteps(sprite, false);
      this.people.addNpc(name, sprite, driven);
      const shadow = this.keep(this.add.ellipse(x + 1, y + 1, 13, 4, 0x140c1c, 0.28).setDepth(-1).setSmoothness(SHADOW_SMOOTHNESS));
      this.npcSprites.set(name, { sprite, shadow });
    };
    for (const npc of this.area.npcs) if (!keepsRoutine(npc.name)) spawnNpc(npc.name, npc.x, npc.y, false);
    for (const name of this.walkers.names()) {
      // The Town Square's people have no picture until the player has been there.
      if (!this.textures.exists(name)) continue;
      const pose = this.walkers.pose(name, this.routineDay(), this.routineHour(), this.reducedMotion);
      if (pose) spawnNpc(name, pose.x, pose.y, true);
    }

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
    });
    this.bindFootsteps(this.player, true);
    this.playerShadow = this.keep(this.add.ellipse(spawn.x + 1, spawn.y + 1, 13, 4, 0x140c1c, 0.28).setDepth(-1).setSmoothness(SHADOW_SMOOTHNESS));
    this.setPlayerAt(spawn);
    this.resetCamera();
    this.daylight.build(this.area.width * this.area.tile, this.area.height * this.area.tile, this.area.lights, this.area.indoor, `props:${name}`);
    this.smoke.build(this.area.emitters);
    this.rain.build(this.rainy, this.area.indoor, this.area.width * this.area.tile, this.area.height * this.area.tile);
    this.loops.build(name, this.propImages);
    this.life.build(this.area.ambient, this.area.width * this.area.tile, this.area.height * this.area.tile);
    this.water.build(this.area.water, `water:${name}`, `ground:${name}:0`, this.reflectable());

    if (name !== "city") this.applyGates();
    this.applyNpcs();
    this.drawSoil();
    this.drawFences();
    this.drawSprinklers();
    this.drawPaths();
    this.drawBuildings();
    this.drawGhost();
    this.drawGroceryGhost();
    this.drawRestaurantGhost();
    this.drawRayLetter();
    if (name === "grocery" && !this.buildMode) this.openGrocery();
    if (name === "restaurant" && !this.buildMode) this.openRestaurant();
    this.drawUnits();
    this.waterTiles = new Set((this.area.ambient?.pond ?? []).map(([tx, ty]) => tileKey(tx, ty)));
    if (name === "homestead") this.drawPets();
    else if (!this.area.indoor) this.livestock.spawnArea(this.area.animals ?? [], this.animalOpenAt);
    this.hand.build(name);
    // Nothing of the place he left is drawn any more, so its pictures go (LOADS_WITH). Not when he has come out
    // of its gate and stands at it: dropping them only for `warmPlaces` to load them again the next frame
    // is a decode and an upload for nothing, right as the new map is drawn. They go once he walks off.
    for (const place of [...this.placesLoaded]) {
      if (place === "homestead" || place === LOADS_WITH[name]) continue;
      let near = Infinity;
      for (const exit of this.area.exits) {
        if (LOADS_WITH[exit.to] === place) near = Math.min(near, Math.hypot(exit.x + exit.w / 2 - spawn.x, exit.y + exit.h / 2 - spawn.y));
      }
      if (near > WARM_RELEASE_REACH) this.dropPlace(place);
    }
  }

  /** Hands the see-through everything standing on this map that can hide him. */
  private trackSeeThrough(): void {
    this.seeThrough.track(
      this.area.indoor
        ? []
        : this.propImages
            // Flat things (the dock) are under his feet, so they never fade.
            .filter(({ stump, spec }) => !stump && !spec.flat)
            .map(({ spec, image, canopy, extras, strips }) => ({
              images: [image, ...(extras ?? []), ...(canopy ? [canopy] : [])],
              baseY: spec.y,
              strips,
            })),
    );
  }

  /**
   * Cuts a building's picture into strips that sort against people at their own depth
   * (lib/stackacres-td/building-depth.ts), so the porch never covers someone in the doorway and a wall never
   * covers someone beside it. The first strip stays on `image`, which taps and everything else still use.
   * Anything that is not a plain walled building is left as the one picture it was.
   */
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
      // A crop is in the picture's own pixels, from its top left; the image does not move.
      part.setCrop((strip.x0 - image.x) / spec.scale, 0, (strip.x1 - strip.x0) / spec.scale, image.height).setDepth(strip.depth);
      if (index > 0) extras.push(part);
    });
    return { extras, strips };
  }

  private keep<T extends Phaser.GameObjects.GameObject>(object: T): T {
    this.layer.add(object);
    // Beds, crop sprites, clods and pieces are destroyed all the time on one
    // area; without this the set only ever grew until he walked out.
    object.once(Phaser.GameObjects.Events.DESTROY, () => this.layer.delete(object));
    return object;
  }

  /**
   * The farmer's steps always sound. Anyone else's are heard only when they are
   * close, and softer the further off: every walker on the map at full volume
   * was too much to listen to.
   */
  private bindFootsteps(sprite: Phaser.GameObjects.Sprite, own: boolean): void {
    let step = 0;
    sprite.on(Phaser.Animations.Events.ANIMATION_UPDATE, (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (!anim.key.startsWith("walk_")) return;
      const localFrame = anim.frames.indexOf(frame);
      const contactFrame = anim.frames.length >= 8
        ? localFrame === 1 || localFrame === 5
        : localFrame === 1 || localFrame === 3;
      if (!contactFrame) return;
      if (own) {
        footstepSound(this.surfaceAt(sprite.x, sprite.y), step++);
        return;
      }
      if (!sprite.visible) return;
      const near = 1 - Phaser.Math.Distance.Between(sprite.x, sprite.y, this.player.x, this.player.y) / NPC_STEP_HEARD_PX;
      if (near > 0) footstepSound(this.surfaceAt(sprite.x, sprite.y), step++, near * NPC_STEP_LOUDNESS);
    });
  }

  /** What each square of this map's ground picture sounds like, worked out the first time someone steps on it. */
  private groundUnderfoot = new Map<string, StepSurface>();
  private groundSampler: CanvasRenderingContext2D | null = null;

  /** What someone standing here has under their feet: whatever is laid on the ground, or the ground picture itself. */
  private surfaceAt(x: number, y: number): StepSurface {
    const { tile, indoor } = this.area;
    const tx = Math.floor(x / tile);
    const ty = Math.floor(y / tile);
    if (this.areaName === "homestead") {
      if (DOCK_PLANKS.contains(x, y)) return "wood";
      if (hasSoilTile(this.soilMap, tx, ty)) return "dirt";
    }
    if (this.pathSquares.has(pathKey(tx, ty))) return "stone";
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

  /**
   * What is standing on land still being cleared (lib/stackacres/land-clearing.ts).
   *
   * The obstacle LIST is the server's. Where each one stands is worked out
   * here, because the map is the only thing that knows which tiles are free
   * (lib/stackacres-td/land-obstacles.ts). It is dealt off the area's STATIC
   * footprint -- every prop's blocked tiles whether that prop is visible
   * right now or not -- so the layout cannot shift under the player as
   * obstacles come down or a gate opens.
   */
  private buildLandObstacles(): void {
    // The Crop Fields' overgrowth is dealt where the server can see it too, since
    // it decides where the hoe may go (lib/stackacres/crop-field-obstacles.ts).
    // The Homestead is the only area this ever deals onto now: the six districts
    // that used to have their own dealt-on-arrival wild growth (LAND_OBSTACLES'
    // per-sector tables) are gone (2026-09-28).
    if (this.areaName === "homestead") {
      for (const placement of cropFieldObstaclePlacements()) this.buildLandObstacle(placement);
      for (const placement of kitchenGardenWeedPlacements) this.buildLandObstacle(placement);
    }
    if (this.areaName === "empire") {
      for (const placement of farFieldObstaclePlacements()) this.buildLandObstacle(placement);
    }
  }

  /**
   * One obstacle, built as an ordinary tagged prop so the tap test, the
   * blocked tiles and the gate pass all treat it like anything else standing
   * on the map.
   *
   * Trees are the area's own art, copied off its atlas, so an overgrown field
   * is drawn in exactly the trees that grow around it. Boulders and scrub are
   * built from the terrain pack's rocks, bushes and stumps (`landArt`); scrub
   * is walked up to and rustles like any bush.
   */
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
      if (placement.kind === "scrub") this.wind.add(image, placement.x, placement.y, 0, true);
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
      this.sunlight.lightCanopy(canopy, placement.x, placement.y, template.sway.amp, template.sway.rustle);
    } else {
      this.wind.add(image, placement.x, placement.y, 0, true);
    }
    this.propImages.push({ spec: { ...template, x: placement.x, y: placement.y, tag, blocks }, image, canopy });
  }

  /** A tree off this area's own atlas to stand in for one obstacle. Picked
   *  by the obstacle's own id, so it is the same tree on every device, and
   *  from untagged props only -- a gate or a choppable tree is not scenery to
   *  copy. */
  private landTemplate(placement: LandObstaclePlacement): PropSpec | null {
    const candidates = this.area.props.filter((spec) => spec.tag === undefined && spec.sway !== undefined && spec.h >= 30);
    if (candidates.length === 0) return null;
    let hash = 0;
    for (const character of placement.id) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
    return candidates[hash % candidates.length];
  }

  /** Which props are standing, and so which tiles they block. The log that
   *  used to lie across the north lane is gone for good: the Crop Fields are
   *  not bought any more, they are overgrown ground the player walks onto and
   *  breaks himself, so nothing bars the way north. */
  private applyGates(): void {
    const blocked = new Set(this.area.blocked.map(([tx, ty]) => tileKey(tx, ty)));
    // Saves from the original meadow take priority over new trees.
    const cultivated = new Set<string>();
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
      const down = kind === "land" && detail !== undefined && (this.landDown.has(detail) || this.bedOverObstacle(detail));
      // Something that came down mid-swing stands until the blade lands on it.
      const held = spec.tag !== undefined && this.holding.has(spec.tag);
      const covered = spec.tag?.startsWith("tree:far-") && spec.blocks.some(([x,y]) => cultivated.has(tileKey(x,y)));
      const staged = spec.revival ? revivalGateShows(spec.revival, this.revival) : true;
      const visible = staged && !covered && (held ? !stump : stump ? isSpent : !(isSpent || down));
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
    // The Supply Truck blocks the squares under it while it is parked.
    for (const t of this.busRig?.tiles(this.area.tile) ?? []) blocked.add(tileKey(t.tx, t.ty));
    // Dogs stand on their assigned squares while the player is placing animals.
    if (this.areaName === "homestead") {
      for (const piece of this.fences) blocked.add(tileKey(piece.tx, piece.ty));
      if (this.buildMode) for (const dog of this.guardDogs) blocked.add(tileKey(dog.tx, dog.ty));
    }
    // A sprinkler stands on its square on whichever map its bed is on.
    for (const sprinkler of this.sprinklers) {
      const at = this.sprinklerSquare(sprinkler);
      if (at) blocked.add(tileKey(at.tx, at.ty));
    }
    // So does a placed building on the active buildable map, over its whole plan.
    if (this.areaName === "empire" || this.areaName === "homestead") {
      for (const building of this.empireBuildings) {
        if ((building.area ?? "empire") !== this.areaName) continue;
        for (const t of buildingTiles(building.kind, building.tx, building.ty)) blocked.add(tileKey(t.tx, t.ty));
      }
    }
    this.grid = { width: this.area.width, height: this.area.height, tile: this.area.tile, blocked };
    this.walkers.setLiveGrid(this.areaName, this.grid);
    this.drawWalls();
  }

  private wallsImage: Phaser.GameObjects.Graphics | null = null;

  /** Open the game with `?walls` on the address and every tile he cannot walk onto is painted red. For finding invisible walls. */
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

  private npcVisible(name: string): boolean {
    if ((TRAVELERS_ON_MAP as readonly string[]).includes(name)) return this.travelerUnlocks[name as TravelerId] === true;
    return true;
  }

  private applyNpcs(): void {
    for (const [name, node] of this.npcSprites) {
      // Their routine decides, every frame, whether they are on this map at all.
      if (keepsRoutine(name)) continue;
      const visible = this.npcVisible(name);
      node.sprite.setVisible(visible);
      node.shadow.setVisible(visible);
    }
  }

  // ------------------------------------------------------------------ soil and units

  /** The map beds can be drawn on here: the Homestead or the Far Field, each its own stretch of the one soil
   *  grid (lib/stackacres/far-field-ground.ts). Null on every other map. */
  private bedArea(): "homestead" | "empire" | null {
    return this.areaName === "homestead" || this.areaName === "empire" ? this.areaName : null;
  }

  /** Where a bed is drawn on this map, or null when it belongs to the other one (or this map has no beds). It
   *  draws whatever the server says exists: the grass map decides where a NEW bed may go, never whether an
   *  existing one is shown. */
  private soilTilePoint(tx: number, ty: number): { x: number; y: number } | null {
    const area = this.bedArea();
    return area && soilTileOnArea(tx, ty, area) ? soilTileToMap(tx, ty, area) : null;
  }

  /** The soil world point a map pixel here names, or null on a map with no beds. */
  private soilWorldAt(map: { x: number; y: number }): WorldPoint | null {
    const area = this.bedArea();
    return area ? mapToSoilWorld(map, area) : null;
  }

  /** Whether a bed already stands on this soil tile. */
  /** A bed dug in the Crop Fields before they were overgrown keeps its square: nothing stands on it. */
  private bedOverObstacle(id: string): boolean {
    const byId = (candidate: LandObstaclePlacement) => candidate.id === id;
    const placement = kitchenGardenWeedPlacements.find(byId) ?? cropFieldObstaclePlacements().find(byId);
    if (!placement) return false;
    const { tx, ty } = mapToSoilTile(placement.tx, placement.ty);
    return this.hasBed(tx, ty);
  }

  private hasBed(tx: number, ty: number): boolean {
    return hasSoilTile(this.soilMap, tx, ty);
  }

  /**
   * The soil square under a Homestead map pixel, when it is one the belt can
   * work: an existing bed, or grass the hoe may break. Null for the road, the
   * pond, a roof, the hen pen -- anything that is not ground for a bed.
   */
  private soilSquareAt(map: { x: number; y: number }): { tx: number; ty: number } | null {
    const world = this.soilWorldAt(map);
    if (!world) return null;
    const { tx, ty } = soilTileAt(world.x, world.y);
    if (this.hasBed(tx, ty)) return { tx, ty };
    // Under a building is not ground for a bed, whatever the map under it says.
    if (this.builtOver(map)) return null;
    return isBedSquare(tx, ty) ? { tx, ty } : null;
  }

  /** Whether one of this map's buildings stands on this map pixel. */
  private builtOver(map: { x: number; y: number }): boolean {
    const { tile } = this.area;
    const tx = Math.floor(map.x / tile);
    const ty = Math.floor(map.y / tile);
    return this.empireBuildings.some((building) =>
      (building.area ?? "empire") === this.areaName &&
      buildingTiles(building.kind, building.tx, building.ty).some((t) => t.tx === tx && t.ty === ty),
    );
  }

  /**
   * Beds are diffed against what is already drawn: a bed that stays keeps its
   * image (its frame changes when a neighbour joins it), a new one is drawn
   * and dropped in, a gone one is destroyed. Redrawing every bed on every
   * change cut the last bed's drop-in short each time the next one was hoed.
   */
  private drawSoil(): void {
    if (!this.bedArea()) {
      for (const bed of this.soilImages.values()) bed.image.destroy();
      this.soilImages.clear();
      return;
    }
    // On the first draw of a map every bed is "new", and none of them were
    // just broken -- they were already there when he walked in.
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
          // Same 32px frame size, so the scale (and any drop-in still running
          // on it) is left alone.
          standing.image.setFrame(frame);
          standing.frame = frame;
        }
        standing.enriched = enriched;
        continue;
      }
      // The pack's 32px dirt drawn into a 16-unit square, like the ground under
      // it, so a hoed square and the road beside it are the same texels.
      // Centred rather than cornered so a new one grows out of its own middle.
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
    // New beds come out of this loop untinted; `wetTiles` is whatever the last
    // unit draw worked out, and `drawUnits` (the caller's next line, every
    // time soil changes) puts it right the moment a crop moves on or off one.
    this.applySoilMoisture();
  }

  /** Paint what is true of each bed onto it: a bean-fed one greener, a
   *  watered one darker. Cheap enough to run on every unit draw -- it is a
   *  `setTint` per bed and touches nothing else. */
  private applySoilMoisture(): void {
    for (const [key, bed] of this.soilImages) {
      bed.image.setTint(soilTint({ enriched: bed.enriched, wet: this.wetTiles.has(key) }));
    }
  }

  private unitPlacement(unit: StackAcresSceneUnit): { x: number; y: number } | null {
    if (unit.housedIn) return null;
    // Sheep, cattle, hogs and steers stand on the square the player set them on. One not set down yet is not drawn.
    if (isHerdStock(unit.stock)) {
      if (unit.mapTx == null || unit.mapTy == null || unit.away) return null;
      const { tile } = this.area;
      if (this.areaName === "homestead") return { x: unit.mapTx * tile + tile / 2, y: (unit.mapTy + 1) * tile - 2 };
      if (this.areaName === "empire" && unit.mapTx >= FAR_FIELD_MAP_X) {
        const tx = unit.mapTx - FAR_FIELD_MAP_X;
        return { x: tx * tile + tile / 2, y: (unit.mapTy + 1) * tile - 2 };
      }
      return null;
    }
    const zone = stockZone(unit.stock);
    if (zone === "farmstead") {
      const world = cropSpot("farmstead", unit.id, { soil: this.soilMap, slot: unit.soilSlot ?? null });
      // A slotted crop stands on whichever bed its slot names. Every bed is on the one soil grid, and a crop
      // is drawn only on the map its bed is on.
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
      // Scattered over the yard in front of the coop (a golden-ratio spread), not stood in rows. They wander from here.
      return {
        x: Math.round(yard.x + 8 + ((i * 0.618) % 1) * (yard.w - 16)),
        y: Math.round(yard.y + 8 + ((i * 0.382 + 0.25) % 1) * (yard.h - 16)),
      };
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
      { farmer: this.pos, farmerSpeed: speed, hour: this.daylight.hour(), raining: this.rainy, heldId: held },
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
          const at = pullHopPoint(tween.getValue() ?? 1, from, { x: this.player.x, y: this.player.y - PULL_HANDS_ABOVE_FEET });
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

  /** How far one of the player's animals may wander: hens over the coop yard, the herd a few squares round its own.
   *  A pen's fences are walls to them (`animalOpenAt`), so a penned animal keeps to its pen. */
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
    // Market animals share the herd's districts, so they are checked first.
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
    // Which beds held a crop on the last draw. A crop sown optimistically is
    // drawn under an id this browser invented, and the server's answer replaces
    // it with a real one -- a different id on the SAME bed, which without this
    // reads as a brand-new crop and pops a second time a beat after the first.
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
      // A plant stands up out of the lower half of its square; seed lies in the
      // middle of it, so it sits on the dug earth rather than on the grass edge.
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
      // A crop this small, on a bed the farmer is standing right next to, is otherwise easy to
      // miss under his own swing and the toast that lands on the same spot -- see stackacres-farm.tsx's
      // "Seeded" toast. Skipped for a livestock purchase: those show up in Hen Haven, screens away
      // from wherever the shop sheet was, so there is nothing on screen for a spawn to compete with.
      // A bed that already had a crop on the last draw is the same crop under its
      // real id, not a new one, so it does not pop again.
      if (isNew && !animal && !(tileKey !== null && held.has(tileKey))) this.popUnit(unit.id);
    }
    for (const [id, node] of this.unitNodes) {
      if (seen.has(id)) continue;
      node.sprite.destroy();
      this.unitNodes.delete(id);
    }
    this.livestock.keepOwned(seen);
    // The ground under the crops, now that this draw knows which of them have
    // water in them. It has to be here rather than in `drawSoil`: a crop going
    // dry or being watered changes no soil row at all, so the bed only hears
    // about it through the unit pass.
    this.applySoilMoisture();
  }

  // ------------------------------------------------------------------ input

  private onPointerDown = (event: PointerEvent): void => {
    if (event.pointerType === "mouse") {
      // Only the left button taps, holds or drags. The right one cancels.
      if (event.button !== 0) {
        if (event.button === 2) this.callbacks.onCancel();
        return;
      }
    } else this.clearHover();
    // Captured so a drag that leaves the canvas keeps panning instead of sticking mid-gesture.
    try {
      this.host.setPointerCapture(event.pointerId);
    } catch {
      // Some pointer ids cannot be captured (a mouse leaving the window mid-drag). The drag still works.
    }
    this.touches.set(event.pointerId, this.hostPoint(event));
    // Aiming a cast: the press is the power bar, held anywhere on the map.
    if (this.cast?.phase === "aim") {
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
    // One finger only pans once it has travelled past the slop a tap is allowed to drift.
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
    // Touch takes the corners back to the square in front of him.
    this.frontDirty = true;
  }

  /**
   * Puts the white corners on the square under the mouse. Re-read on a short timer as well as on a move,
   * because the camera and the farm both change under a still pointer.
   */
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

  /** Right click or Escape: drop the walk, the held row and a line not yet taken. A swing already going lands. */
  cancel(): void {
    if (!this.booted || this.travelling) return;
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

  /** A mouse resting on a building or a person names it. Touch has no hover: its label comes with the tap. */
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

  /** The name of the person or landmark at a map point, if it has one. */
  private landmarkAt(map: Point): string | null {
    if (this.hand.drawn) {
      const earl = this.hand.position;
      if (Math.abs(map.x - earl.x) <= 9 && map.y >= earl.y - 30 && map.y <= earl.y + 2) return nameOfPerson("earl");
    }
    return this.nameOfTarget(this.targetAt(map));
  }

  private nameOfTarget(target: Target): string | null {
    if (target.kind === "npc") return nameOfPerson(target.name);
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
    this.tapAt(event.clientX, event.clientY, event.pointerType === "mouse");
  };

  private onPointerCancel = (event: PointerEvent): void => {
    this.releaseTouch(event.pointerId);
    if (this.cast?.chargeFrom != null && this.touches.size === 0) this.releaseCharge();
  };

  /** A finger left the map: drop it, and settle whatever gesture it was part of once it was the last one. */
  private releaseTouch(pointerId: number): void {
    this.touches.delete(pointerId);
    try {
      this.host.releasePointerCapture(pointerId);
    } catch {
      // Never captured, or already released. Nothing to undo.
    }
    if (this.gesture === "pinch" && this.touches.size < 2) {
      // The fingers are off: ease to the nearest zoom the art is crisp at (camera.ts's own header).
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

  // ------------------------------------------------------------- free camera

  /**
   * Takes the camera off the farmer and leaves it exactly where it already is,
   * so a pan or a pinch starts from what is on screen rather than jumping.
   * Closes whatever menu was open, the same as walking off does.
   */
  private takeCamera(): void {
    if (this.following) {
      this.centre = this.cameraCentre();
      this.following = false;
      this.callbacks.onViewMoved();
    }
    this.returning = false;
  }

  /**
   * The farmer is moving, so the camera comes back to him (Kayo's call: the
   * stick or a tap-to-move is what ends a look around). Eased rather than cut,
   * because a cut after a pan reads as the map teleporting.
   */
  private homeCamera(): void {
    if (!this.following) this.returning = true;
  }

  /**
   * Straight back onto him at the follow zoom, no ease: a new area has its own
   * size and its own bounds, so both how far a pinch may pull back and what
   * easing across the gap would even mean are different here.
   */
  private resetCamera(): void {
    this.following = true;
    this.returning = false;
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

  /**
   * The zoom that rides the farmer here. Outside it is the screen's own; in a room it is the crispest whole zoom
   * that still shows all of it, so a small room floats in the middle of the screen instead of filling it.
   */
  private followZoom(): number {
    if (!this.area.indoor) return this.fitZoom;
    const cam = this.cameras.main;
    return roomZoom(cam.width, cam.height, this.area.width * this.area.tile, this.area.height * this.area.tile, this.fitZoom);
  }

  /** Where the camera is centred right now, in map pixels. */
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

  /**
   * A live pinch. The zoom follows the fingers exactly, whole number or not --
   * a gesture that snaps under the thumb feels broken, and `releaseTouch`
   * settles it the instant they lift. The map point the pinch started on stays
   * under the midpoint, so it zooms into what is being pinched.
   */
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
    this.centre = clampCentre(
      this.centre,
      cam.width / this.zoom,
      cam.height / this.zoom,
      this.area.width * this.area.tile,
      this.area.height * this.area.tile,
    );
  }

  private applyZoom(zoom: number): void {
    this.zoom = zoom;
    if (!this.booted) return;
    this.cameras.main.setZoom(zoom);
    this.setPlayerAt(this.pos);
    this.placeCamera();
  }

  /** Eases the camera up past the map's top while a cast needs it, and back down after. */
  private easeHeadroom(delta: number): void {
    const target = this.cast ? castHeadroom(this.pos.y, CAST_HUD_CSS * this.scaleY()) : 0;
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

  /** One frame of the camera easing home and of a pinch settling onto its whole step. */
  private easeCamera(delta: number): void {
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
    if (this.gesture === "pinch" || this.zoom === this.zoomTarget) return;
    const next = ease(this.zoom, this.zoomTarget, ZOOM_SETTLE_RATE, delta);
    this.applyZoom(settled(next, this.zoomTarget, ZOOM_SETTLE_EPSILON) ? this.zoomTarget : next);
  }

  /** A tap at a viewport point: find what it landed on, walk there, and hand it to the shell on arrival. */
  tapAt(clientX: number, clientY: number, byMouse = false): void {
    if (!this.booted || this.travelling) return;
    this.mouseTap = byMouse;
    // A swing plays out; a second tap would cut it off before the blade lands.
    if (this.swing) return;
    // A cast owns the farmer until it resolves. Before the fish is on, a tap
    // anywhere reels the line back in; after it, the tap is swallowed and the
    // gauge has the screen. Once he is holding a catch up, it puts it away.
    if (this.cast) {
      this.castTapped();
      return;
    }
    // Placing a building or setting an animal down: the tap picks the square, and the farmer and the camera stay put.
    if (this.buildMode) {
      if (this.areaName !== "empire" && this.areaName !== "grocery" && this.areaName !== "restaurant" && this.areaName !== "homestead") return;
      const rect = this.host.getBoundingClientRect();
      const map = this.cssToMap(clientX - rect.left, clientY - rect.top);
      const { tile } = this.area;
      this.callbacks.onBuildTap({ tx: Math.floor(map.x / tile), ty: Math.floor(map.y / tile) });
      return;
    }
    // Whatever this tap turns out to be, it is the farmer's business, so the camera comes back off a pan.
    this.homeCamera();
    const rect = this.host.getBoundingClientRect();
    const map = this.cssToMap(clientX - rect.left, clientY - rect.top);
    // Someone at work in the grocery or the restaurant: who they are, without walking him over and interrupting them.
    const worker = this.areaName === "grocery" ? this.worksite?.workerAt(map) : this.areaName === "restaurant" ? this.restaurantCrew?.workerAt(map) : null;
    if (worker) {
      this.callbacks.onStaffTap(worker.name, this.mapToCss({ x: worker.x, y: worker.y - 26 }));
      return;
    }
    const target = this.targetAt(map);
    // Use the door directly for the two small facades whose footprints block outdoor routing.
    if (target.kind === "tag" && target.tag === "bakery" && this.areaName === "city") {
      this.callbacks.onRestaurantTap("bakery");
      return;
    }
    if (target.kind === "tag" && target.tag === "inn" && this.areaName === "city") {
      this.travelTo("lounge", this.specs.get("lounge")!.spawn);
      return;
    }
    const named = this.nameOfTarget(target);
    if (named) this.landmarks.show(named, map, this.time.now, TAP_LABEL_MS);
    else this.landmarks.hide();
    if (this.stick) {
      this.useWhileSteering(target, map);
      return;
    }
    // A building with a door (the barn, the workshop) is walked into: its exit is named for the building's tag,
    // and what opens its menu stands inside.
    // The restaurant's only once it is his; until then its front and its board are walked up to and read.
    const forSale = target.kind === "tag" && target.tag === "restaurant" && this.restaurant === null;
    const door =
      target.kind === "tag" && !forSale ? this.area.exits.find((e) => e.to === target.tag) ?? this.exitUnderTap(map, target.tag) : undefined;
    // Closed gyms always offer repairs. Once open, keep the upper facade for upgrades.
    if (door?.to === "gym" && (!this.canEnter("gym") || map.y < door.y - 40)) {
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
    // A bed, or a crop on one, is worked from the square beside it with him
    // facing it -- Stardew's way (lib/stackacres-td/work-square.ts), so he never
    // ends up standing on what he is working. Already beside it, he just turns
    // and works it. An animal in a pen is still walked up to from below.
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
      this.callbacks.onViewMoved();
      return;
    }
    // Ground that can't take a bed is still somewhere to walk. With a bed tool held the
    // tap was meant to dig or sow there, so the shell is told and says why it can't.
    if (target.kind === "nothing" && this.bedArea()) {
      this.callbacks.onUseSquare({ tile: null, unitId: null, at: this.mapToCss(map), stroke: false, bare: true });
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

  /** Out along the dock to cast. The face point is due west along the planks, which turns him toward the water. */
  private dockTarget(spec: PropSpec): Extract<Target, { kind: "tag" }> {
    return { kind: "tag", tag: "dock", anchor: DOCK_CAST_SPOT, face: { x: spec.x - spec.w, y: DOCK_CAST_SPOT.y } };
  }

  /** Out onto a bank of the City's river to cast: the face point is out over the water. */
  private bankTarget(bank: FishingBank): Extract<Target, { kind: "tag" }> {
    return { kind: "tag", tag: "dock", anchor: bank.anchor, face: { x: bank.anchor.x + (bank.side === "left" ? -40 : 40), y: bank.anchor.y } };
  }

  /** The City bank a tap meant: on the bank itself, or on the water out from it. */
  private bankAt(map: Point): FishingBank | null {
    if (this.areaName !== "city") return null;
    for (const bank of CITY_BANKS) {
      if (Math.hypot(map.x - bank.anchor.x, map.y - bank.anchor.y) <= BANK_TAP_REACH) return bank;
      const out = bank.side === "left" ? bank.anchor.x - map.x : map.x - bank.anchor.x;
      if (out > 0 && out <= bank.maxReach + 12 && Math.abs(map.y - bank.anchor.y) <= 30) return bank;
    }
    return null;
  }

  /** The bank he is standing on, if he is on one. */
  private bankUnderFoot(): FishingBank | null {
    if (this.areaName !== "city") return null;
    let best: FishingBank | null = null;
    let nearest = Infinity;
    for (const bank of CITY_BANKS) {
      const d = Math.hypot(bank.anchor.x - this.pos.x, bank.anchor.y - this.pos.y);
      if (d < nearest) {
        nearest = d;
        best = bank;
      }
    }
    return best && nearest <= REACH ? best : null;
  }

  /** Whether this map point is Homestead pond water, the dock's own planks included. */
  private isPondAt = (x: number, y: number): boolean => {
    const { tile } = this.area;
    return this.waterTiles.has(tileKey(Math.floor(x / tile), Math.floor(y / tile)));
  };

  /** The water he can cast into from where he stands on the Homestead, dock or bank. */
  private shoreHere(): Shore | null {
    if (this.areaName !== "homestead") return null;
    return shoreAt(this.isPondAt, this.pos, this.facing);
  }

  /** Cast from this spot on the water's edge: the face point is out over the water. */
  private shoreTarget(spot: Point, side: Shore["side"]): Extract<Target, { kind: "tag" }> {
    const dx = side === "left" ? -40 : side === "right" ? 40 : 0;
    const dy = side === "up" ? -40 : side === "down" ? 40 : 0;
    return { kind: "tag", tag: "dock", anchor: spot, face: { x: spot.x + dx, y: spot.y + dy } };
  }

  /** The closest dry square with water beside it, to walk to and cast from. */
  private shoreSpotNear(from: Point): Point | null {
    if (this.areaName !== "homestead") return null;
    return nearestShoreSpot(from, this.area.tile, (tx, ty) => this.isOpenTile(tx, ty) && !this.waterTiles.has(tileKey(tx, ty)), this.isPondAt);
  }

  /** Any pond water within a short step of his feet. */
  private waterBeside(): boolean {
    const { tile } = this.area;
    const reach = Math.ceil(NEAR_SHORE / tile);
    const tx = Math.floor(this.pos.x / tile);
    const ty = Math.floor(this.pos.y / tile);
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        if (!this.waterTiles.has(tileKey(tx + dx, ty + dy))) continue;
        const cx = (tx + dx + 0.5) * tile;
        const cy = (ty + dy + 0.5) * tile;
        if (Math.hypot(cx - this.pos.x, cy - this.pos.y) <= NEAR_SHORE) return true;
      }
    }
    return false;
  }

  /** The ways out of the Homestead a new farmer is told about, by name. */
  private static readonly GATE_LABELS: Readonly<Record<string, string>> = { city: "Town Square", empire: "The Far Field", thicket: "Deep Woods" };

  /** Labels the Town Square bridge, the Far Field gate and the Deep Woods trail as the farmer comes near them. */
  private updateGatePointers(): void {
    const free = this.booted && this.areaName === "homestead" && !this.travelling && !this.buildMode;
    const targets: GateTarget[] = [];
    if (free) {
      for (const exit of this.area.exits) {
        const label = TopdownScene.GATE_LABELS[exit.to];
        if (label && this.canEnter(exit.to as TopdownArea)) {
          const at = { x: exit.x + exit.w / 2, y: exit.y + exit.h / 2 };
          targets.push({ to: exit.to, label, at, out: this.outwardOf(at) });
        }
      }
    }
    this.gates.update(targets, free);
  }

  /** A tap on a market stall with nobody at it: closed for the night, or the keeper is away. Cora's seed stalls
   *  open anyway by day, since the seed is the same wherever she is standing. */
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

  /** The way through a gate on the edge of the map: out, away from the middle. */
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

  /** A gate pointer was tapped: walk to that gate the way a tap on a door does, and through it. */
  private walkToGate(to: string): void {
    if (!this.booted || this.travelling || this.buildMode) return;
    const gate = this.area.exits.find((e) => e.to === to);
    if (!gate) return;
    const inside = { x: gate.x + gate.w / 2, y: gate.y + gate.h / 2 };
    this.homeCamera();
    this.pending = null;
    this.path = findPath(this.grid, this.pos, inside);
    if (this.path.length === 0) return;
    this.callbacks.onViewMoved();
    this.drawMarker(inside);
  }

  /** The way out the finger is on when a tree or bush drawn over it would otherwise take the tap. The forest
   *  along the Homestead's west edge hangs its canopy across the gate to the Country Road. */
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

  /**
   * Where to stand to work a prop. A tree, rock or land obstacle is walked up to by its blocked
   * footprint, so he stands at its foot and not a canopy's width away; anything else keeps the
   * picture-sized spot.
   */
  private propApproach(spec: PropSpec): { anchor: Point; face: Point; reach?: Footprint } {
    const at = { x: spec.x, y: spec.y };
    // The register behind the manager’s counter is outside walking reach.
    // Use the customer-side squares the layout already reserves for the desk.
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

  /** Close enough to work `target`: within a tile of a tree or rock's foot, else within `REACH` of its spot. */
  private inReach(target: Exclude<Target, { kind: "nothing" }>, from: Point): boolean {
    if (target.kind === "tag" && target.reach) return distanceToFootprint(from, target.reach) <= FOOTPRINT_REACH;
    return Math.hypot(target.anchor.x - from.x, target.anchor.y - from.y) <= REACH;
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
    // Crops are small, so a finger gets a few pixels of grace around each one.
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
      if (box.contains(map.x, map.y)) consider({ kind: "npc", name, anchor: { x: node.sprite.x, y: node.sprite.y + 10 }, face: { x: node.sprite.x, y: node.sprite.y } }, node.sprite.depth);
    }
    if (this.rayLetter?.active && hitImage(this.rayLetter, 4)) return { kind: "tag", tag: "ray-letter", anchor: RAY_LETTER_AT, face: RAY_LETTER_AT };
    if (this.busRig.hit(map)) return { kind: "tag", tag: "supply-bus", anchor: this.busRig.front, face: this.busRig.face };
    // The inn's facade is a single large City prop. Keep its door hitbox
    // stable even when the tall facade is occluded by the camera's depth
    // ordering or a town walker.
    const inn = this.areaName === "city" ? this.area.props.find((spec) => spec.tag === "inn") : undefined;
    if (inn && map.x >= inn.x - inn.ax && map.x <= inn.x - inn.ax + inn.w && map.y >= inn.y - inn.ay && map.y <= inn.y - inn.ay + inn.h) {
      const door = { x: inn.x, y: inn.y + 22 };
      return { kind: "tag", tag: "inn", anchor: door, face: door };
    }
    // Land art can overlap because the sprite is taller than the tile it
    // blocks. A tap on an obstacle's base should work that obstacle instead
    // of whichever overlapping prop happens to have the greater draw depth.
    const landTarget = this.propImages
      .filter(({ spec, image }) => spec.tag?.startsWith("land:") && image.visible)
      .map(({ spec }) => ({ spec, distance: Math.hypot(map.x - spec.x, map.y - (spec.y - 6)) }))
      .filter(({ distance }) => distance <= 18)
      .sort((a, b) => a.distance - b.distance)[0];
    if (landTarget) {
      const { spec } = landTarget;
      const { anchor, face, reach } = this.propApproach(spec);
      return { kind: "tag", tag: spec.tag!, anchor, face, reach };
    }
    // A felled tree or mined boulder leaves nothing to see, but a tap at its foot still gets the "still growing back" answer.
    const emptySpot = this.propImages
      .filter(({ spec, image, stump }) => !stump && !image.visible && spec.tag !== undefined && this.spent.has(spec.tag) && gatherKindOfTag(spec.tag) !== "forage")
      .map(({ spec }) => ({ spec, distance: Math.hypot(map.x - spec.x, map.y - (spec.y - 4)) }))
      .filter(({ distance }) => distance <= 12)
      .sort((a, b) => a.distance - b.distance)[0];
    if (emptySpot) {
      const { spec } = emptySpot;
      const { anchor, face, reach } = this.propApproach(spec);
      return { kind: "tag", tag: spec.tag!, anchor, face, reach };
    }
    for (const { spec, image } of this.propImages) {
      if (!spec.tag || !image.visible) continue;
      if (!image.getBounds().contains(map.x, map.y)) continue;
      // Faded because he's behind it, so the tap is for what's behind.
      if (this.seeThrough.passesTap(image, map)) continue;
      // The dock is walked to from its dry end and cast from side-on, so it
      // wants its own spot rather than the step-up-from-below every other prop
      // is approached with.
      if (spec.tag === "dock") {
        consider(this.dockTarget(spec), spec.y);
        continue;
      }
      // Passable forage is ground the farmer can stand on, not an obstacle he
      // needs to stop beside. Walking to its centre keeps a tap on a small
      // bush from stopping a full reach away from the thing being picked.
      if (spec.passable) {
        consider({ kind: "tag", tag: spec.tag, anchor: { x: spec.x, y: spec.y }, face: { x: spec.x, y: spec.y } }, spec.y);
        continue;
      }
      // Whichever side of it he is already nearest -- not always the south side -- so he isn't
      // walked round to the same spot and turned to face away from the camera every time.
      const { anchor, face, reach } = this.propApproach(spec);
      consider({ kind: "tag", tag: spec.tag, anchor, face, reach }, spec.y);
    }
    if (best) return (best as { target: Target }).target;
    const dock = this.propImages.find(({ spec }) => spec.tag === "dock");
    if (dock?.image.visible && DOCK_PLANKS.contains(map.x, map.y)) return this.dockTarget(dock.spec);
    const bank = this.bankAt(map);
    if (bank) return this.bankTarget(bank);
    // With the rod out, a tap on the pond walks to the nearest bit of shore and casts from it.
    if (this.rodHeld && this.areaName === "homestead" && this.isPondAt(map.x, map.y)) {
      const spot = this.shoreSpotNear(map);
      if (spot) return this.shoreTarget(spot, shoreAt(this.isPondAt, spot)?.side ?? "left");
    }

    // Any grass on the Homestead is ground the hoe can break, and any bed is
    // ground a crop can stand on -- so a tap on either resolves to its square,
    // whichever zone it falls in. A tap on a bed means its crop when it has one:
    // a sprout is a few pixels, and the square is what a finger actually hits.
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
      // The Crop Fields' own zone is handled above like any other grass.
      if (zone.tag === "field") continue;
      if (zone.tag === "hen-spots") continue;
      return { kind: "tag", tag: zone.tag, anchor: { x: Math.round(map.x), y: Math.round(map.y) }, face: null };
    }
    return { kind: "nothing" };
  }

  /** The walk is over: if it was toward something, stop facing it and let the shell open its menu. */
  private arrive(): void {
    this.clearMarker();
    const target = this.pending;
    this.pending = null;
    if (target && target.kind !== "nothing" && target.face) {
      // Turn to what he walked to: the crop or bed above him, the person or prop in front.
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
    // Stopping an animation never fires its "complete", so a swing cut short
    // here has to be let go of here too. Left set, `tapAt` ignored every tap.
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

  /** A session at one of the Gym's stations: the bags swing or the treadmills run for a few seconds. The weights have no loop. */
  gymSession(station: GymStationId): void {
    this.loops.trigger(`gym-${station}`, this.time.now, GYM_SESSION_MS);
  }

  /**
   * A swing at a tree, boulder or clearing target has landed (the shell worked out what it left). A health bar shows over
   * it for a couple of seconds and a piece of Wood or Stone drops off it, so every swing shows. Nothing here is
   * authority: what it paid is the server's, and the felling itself is `breakApart`.
   */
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

  /** An emote bubble over the farmer or someone on the map (see people-life.ts). */
  emote(who: EmoteTarget, kind: EmoteKind): void {
    if (!this.booted) return;
    this.people.emote(who, kind, this.time.now, this.player);
  }

  /**
   * The cast's beats are cut out of the rig's own fishing tag, so they are
   * animations the sheet does not carry and this scene registers itself: at
   * boot, and again whenever the farmer's sheet is swapped for a new look.
   */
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

  /**
   * Draws the farmer from a sheet baked from the player's look
   * (lib/stackacres/wardrobe/bake.ts), or from the shipped sheet again with
   * null. The baked sheet has the shipped sheet's exact frame layout, so its
   * atlas and tags are reused. Swapped in place: he keeps where he stands and
   * which way he faces.
   */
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

  /**
   * The shell's belt action landed: act it out, facing whatever he is standing on.
   *
   * It plays while he is walking too, which is what makes a held stroke read as
   * one continuous job rather than a row of beds changing on their own; `playWalk`
   * stands back for the duration (see `acting`).
   */
  farmerAction(action: FarmerAction, impact?: TapPoint): void {
    if (!this.booted || this.cast) return;
    buzz(TOOL_BUZZ);
    const { anim, repeat } = ACTIONS[action];
    const key = `${anim}_${this.facing}`;
    const at = impact ? this.cssToMap(impact.x, impact.y) : null;
    // The puff goes up when the blade hits the ground, not when the swing starts.
    if (action === "hoe" && at) this.time.delayedCall(HOE_STRIKE_MS, () => this.hoeImpactAt(at));
    // Seed scatters on the same beat: the jab is the swing, so it lands on its strike frame.
    if (action === "plant" && at) this.time.delayedCall(SWING_STRIKE_MS, () => this.dustAt(at, SEED_COLOURS));
    if (action === "water") {
      // A held stroke asks again at every bed. Starting over each time, the can
      // would never get as far as tipping, so it carries on and pours on them all.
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

  /** The can has finished. Squares asked for after its last tip get one more round. */
  private onPourDone = (): void => {
    if (this.pourQueue.length > 0) {
      this.player.once(Phaser.Animations.Events.ANIMATION_COMPLETE, this.onPourDone);
      this.player.play({ key: `water_${this.facing}`, repeat: 0 });
      return;
    }
    this.lastPour = null;
    this.onActionDone();
  };

  /**
   * The can is tipped (lib/stackacres-td/water-pour.ts). Water leaves the spout
   * for the newest square; any square he walked past before the can tipped gets
   * its splash too, so no bed in a stroke goes wet without water on it.
   */
  private pour(): void {
    const fresh = this.pourQueue.length > 0;
    const squares = fresh ? this.pourQueue : this.lastPour ? [this.lastPour] : [];
    this.pourQueue = [];
    if (squares.length === 0) return;
    // One splash a tip on new ground; the second tip over the same bed is quiet.
    if (fresh) waterSound();
    this.lastPour = squares[squares.length - 1];
    if (this.reducedMotion) return;
    for (const square of squares.slice(0, -1)) this.splashOn(square, square);
    this.pourOnto(this.lastPour);
  }

  private pourOnto(square: Point): void {
    const facing = this.facing;
    const { at, lift } = SPOUT[facing];
    // In front of him, over the crop being watered; behind him when his back is to us.
    const depth = facing === "up" ? this.player.depth - 0.5 : Math.max(this.player.depth + 0.5, square.y + 1);
    for (const [index, drop] of pourDrops().entries()) {
      this.time.delayedCall(drop.delay, () => {
        // The spout is read as each drop leaves, so a stroke pours from where he is now.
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

  /** Where the water hits: a ring on the soil and the soil darkening as it soaks in. */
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

  /** One drop bouncing off the soil. */
  private fleck(at: Point): void {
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

  /**
   * A square that has just been broken drops into place: a clod of turned earth
   * that spreads to the full square, landing as the hoe strikes (lib/stackacres-td/
   * hoe.ts). The bed is already real -- this is only how it arrives. A player who
   * has asked for less motion gets it at once.
   */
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

  /**
   * A tap on a tree, a rock, or something standing on land being cleared: he
   * swings at it, and the request goes out as the swing starts. False when
   * there is nothing to swing at yet (it is still growing back), and the shell
   * then hears nothing. What the swing pays is the server's; this is only the
   * swing, the chips off the strike, and the burst if it comes down.
   */
  private swingAt(tag: string, at: TapPoint): boolean {
    const [kind, detail = ""] = tag.split(":");
    const tool = swingToolFor(tag, kind === "land" ? this.landKinds.get(detail) : undefined);
    if (!tool) return false;
    const part = this.propImages.find(({ spec }) => spec.tag === tag);
    if (this.spent.has(tag)) {
      if (part) this.floatAt(this.mapToCss({ x: part.spec.x, y: part.spec.y - 16 }), kind === "stone" ? "Still re-forming" : "Still growing back", "deny");
      return false;
    }
    // Mining the Mine is free; the axe and clearing land cost energy.
    if (kind !== "stone" && !this.callbacks.maySwing(at)) {
      this.emote("farmer", "sweat");
      return false;
    }
    this.stand();
    this.acting = true;
    this.swing = { tag, strikeAt: this.time.now + SWING_STRIKE_MS };
    this.swungAt.set(tag, this.time.now);
    this.player.once(Phaser.Animations.Events.ANIMATION_COMPLETE, this.onSwingDone);
    this.player.play({ key: `${tool}_${this.facing}`, repeat: 0 });
    this.time.delayedCall(SWING_STRIKE_MS, () => this.strike(tag, tool));
    return true;
  }

  /** The blade lands: the thud, a shiver through what was hit, and a few chips off it into his hands. */
  private strike(tag: string, tool: SwingTool): void {
    if (tool === "pick") pickSound();
    else axeSound();
    const parts = this.propImages.filter(({ spec, stump }) => spec.tag === tag && !stump);
    // Came down while the blade was in the air: it goes now, as the blade lands.
    if (this.holding.delete(tag)) {
      this.applyGates();
      this.breakApart(tag);
      return;
    }
    if (this.reducedMotion || parts.length === 0) return;
    // A tree with the pack's shake frames runs them; anything else gets a small shiver.
    const shivering = parts.filter(({ spec, image, canopy }) => !this.loops.shake(image, spec.frame, canopy));
    const images = shivering.flatMap(({ image, canopy }) => (canopy ? [image, canopy] : [image]));
    for (const image of images) {
      const x = image.x;
      this.tweens.add({ targets: image, x: { from: x + 1.5, to: x }, duration: 150, ease: "Sine.easeOut" });
    }
    const base = { x: parts[0].spec.x, y: parts[0].spec.y };
    this.chipsOff(base, tool);
    // A hit shakes a few leaves loose from anything with a canopy.
    const canopy = parts.find((part) => part.canopy)?.canopy;
    if (canopy) this.leavesFall(canopy, 1 + Math.floor(Math.random() * 3));
  }

  /** Splinters off the strike, thrown away from him. They fall and fade: the
   *  real pieces come when it breaks. */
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

  /** A few leaves drifting down off a canopy, swaying as they go. */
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

  /**
   * What was just felled, cleared or broken. Its picture is already hidden and
   * nothing is left standing in its place. A tree tips over away from him and breaks into
   * three chunks where it lands; a rock or a bush breaks where it stood. The
   * chunks wait on the ground until he walks near (./chunk-drops.ts).
   */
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
    this.dustAt(base, wood ? CHIP_COLOURS.axe : CHIP_COLOURS.pick);
    const rests = chunkRests(wood ? CHUNKS_PER_BREAK.scrub : CHUNKS_PER_BREAK.rock, null);
    this.drops.drop(
      wood ? "wood" : "stone",
      { x: base.x, y: base.y - 2 },
      rests.map((rest) => ({ x: base.x + rest.x, y: base.y + rest.y })),
      this.time.now,
    );
  }

  /**
   * A tree going over: a copy of it pivots on its base, away from him, slowly
   * and then fast. When it hits the ground the ground shakes, leaves fly, and
   * it breaks into three chunks along where it lay.
   */
  private fell(images: Phaser.GameObjects.Image[], base: Point, canopy: Phaser.GameObjects.Image | undefined): void {
    const side: FallSide = fallSide(this.player.x, base.x);
    // Where each picture's top-left corner is, whatever its origin: the wind
    // has already moved a canopy's origin to the base (./wind-sway.ts).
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

  /** A puff where something broke or landed: a ring of specks thrown out low. */
  private dustAt(at: Point, colours: readonly number[]): void {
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

  /**
   * Something has just come down. If his blade is still on its way to it, it
   * stands until the blade lands (`strike`); otherwise it breaks apart now.
   */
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

  /**
   * A row landing (the shell's better-hoe press): the swing's own puff already went up on the first bed,
   * so each bed after it gets one a beat later, and the hoe's blow gives the ground one small shake.
   */
  rowImpact(tiles: readonly { tx: number; ty: number }[], kind: "hoe" | "plant" | "water"): void {
    if (!this.booted || !this.bedArea() || tiles.length === 0) return;
    if (kind === "water") {
      // One pour over the whole row: the can takes every square it is asked for before it tips, then splashes
      // them all. The nearest bed goes in last, so it is the one the stream lands on.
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

  /** A small, cheap ground response for the hoe stroke. It is local-only juice:
   * the server still decides whether the bed was actually created or lifted. */
  private hoeImpactAt(at: Point): void {
    const ring = this.keep(this.add.ellipse(at.x, at.y, 7, 3, 0xc58a55, 0.45).setDepth(at.y + 0.2));
    const clods = [-4, 0, 4].map((dx, index) =>
      this.keep(
        this.add
          .rectangle(at.x + dx, at.y - 1, 2, 2, index === 1 ? 0xe0ad6c : 0x9b653d, 0.9)
          .setDepth(at.y + 0.3),
      ),
    );
    this.tweens.add({
      targets: [ring, ...clods],
      alpha: 0,
      scaleX: 1.8,
      scaleY: 1.8,
      duration: 220,
      ease: "Quad.easeOut",
      onComplete: () => {
        ring.destroy();
        for (const clod of clods) clod.destroy();
      },
    });
  }

  private fire(target: Target): void {
    const cb = this.callbacks;
    // A crop, an animal or a bed is the belt's business now: the shell asks the
    // held tool what to do here (lib/stackacres/toolbelt.ts). Props, people and
    // doors below still open what they always opened.
    if (target.kind === "unit") {
      const node = this.unitNodes.get(target.id);
      const at = node ? this.mapToCss({ x: node.sprite.x, y: node.sprite.y - node.sprite.height / 2 }) : this.mapToCss(target.anchor);
      cb.onUseSquare({ tile: this.tileOfUnit.get(target.id) ?? null, unitId: target.id, at, stroke: false, facing: this.facing, picked: this.mouseTap });
      return;
    }
    if (target.kind === "field") {
      const { tx, ty } = soilTileAt(target.world.x, target.world.y);
      cb.onUseSquare({ tile: { tx, ty }, unitId: null, at: this.mapToCss(target.anchor), stroke: false, facing: this.facing, picked: this.mouseTap });
      return;
    }
    if (target.kind === "npc") {
      this.walkers.talkTo(target.name, this.pos, this.time.now);
      const node = this.npcSprites.get(target.name);
      const at = this.mapToCss(node ? { x: node.sprite.x, y: node.sprite.y - 20 } : target.anchor);
      if (target.name === POSTMAN) return;                 // he has a name on the map and nothing to say yet
      if (target.name === "ray") cb.onRayTap(at);
      else if (MARKET_OWNER_NAMES.includes(target.name)) cb.onMarketOwnerTap();
      else if (isTravelerId(target.name)) cb.onTravelerTap(target.name, at);
      // The rest of the City's townsfolk turn to look and offer Chat.
      else this.openTownChoices(target.name);
      return;
    }
    if (target.kind !== "tag") return;
    const at = this.mapToCss({ x: target.anchor.x, y: target.anchor.y - 16 });
    const [kind, detail] = target.tag.split(":") as [string, string | undefined];
    if (this.areaName === "city" && (kind === "home" || kind === "door") && isCityHome(detail)) {
      return cb.onHomeTap?.(detail);
    }
    // The chapel (the shelter), the grocery, the gym and the stations: their Town Revival repairs.
    if (this.areaName === "city" && INSTITUTION_OF_TAG[kind]) return cb.onRevivalTap(INSTITUTION_OF_TAG[kind]);
    // The Gym's own stations: the bag, the treadmills and the weights.
    if (this.areaName === "gym" && kind.startsWith("gym-") && isGymStationId(kind.slice(4))) return cb.onGymTap(kind.slice(4) as GymStationId, at);
    switch (kind) {
      case "supply-bus":
        return cb.onSupplyBusTap(this.areaName === "homestead" ? "homestead" : "city");
      case "barn":
        return cb.onBarnTap();
      case "inn":
        return cb.onLoungeDoorTap();
      case "lounge-barkeep":
        return cb.onLoungeDoorTap();
      case "lounge-card-table":
        return cb.onLoungeCardTableTap();
      case "signpost":
      // The Post Office counter takes orders and deliveries, which are what the Town Board lists.
      case "postoffice-counter":
        return cb.onSignpostTap();
      // The three places the farm sells at. The counter is the buyer: nobody has to be standing at it.
      case "elevator-counter":
        return cb.onTownBuyerTap("grain-elevator");
      case "generalstore-counter":
        return cb.onTownBuyerTap("general-store");
      case "salebarn-counter":
        return cb.onTownBuyerTap("sale-barn");
      case "ray-letter":
        return cb.onRayLetterTap();
      case "workshop":
        return cb.onWorkshopTap();
      case "well":
        return cb.onWellTap(at);
      case "dock":
        // The world plays the whole cast out before the shell hears anything:
        // `onDockTap` fires on the bite, not on the tap (see `beginCast`).
        return this.beginCast();
      case "thicket":
        return cb.onThicketTap(at);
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
        return cb.onSeedSellerTap();
      case "greenhouse":
        return cb.onGreenhouseTap();
      case "farmhouse":
        return cb.onHouseTap(at);
      case "bed":
        return cb.onBedTap(at);
      case "jobboard":
        return cb.onJobBoardTap();
      case "bakery":
        return cb.onRestaurantTap("bakery");
      case "restaurant":
        return this.restaurant === null ? cb.onRestaurantTap("sign") : undefined;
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
      case "desk":
        return cb.onStoreDeskTap();
      case "mirror":
        return cb.onMirrorTap();
      case "secret":
        return cb.onSecretZoneTap(detail as HiddenZoneId, at);
      case "place":
        return cb.onQuestPlaceTap(detail as QuestPlaceId, at);
      case "pen":
        return cb.onGroundTap(detail as ZoneId, at, penFeedSpot(detail as ZoneId));
    }
  }

  /**
   * The thumb stick (joystick.tsx): a direction whose length is the share of full speed, or null when let go.
   * Taking hold of it closes whatever menu was open, the same as walking off does.
   */
  /**
   * The Use key (use-key.tsx): work the square under his feet with whatever the
   * belt is holding. Held down, every new bed he steps onto is worked as he
   * reaches it, which is how a row gets watered or hoed in one walk.
   */
  setUseHeld(down: boolean): void {
    if (!this.booted || this.travelling) return;
    // Same as a tap during a cast: it backs out of a line that has not been
    // taken yet, does nothing once the fight has started, and puts a catch
    // he is holding up away.
    if (this.cast) {
      if (this.cast.phase === "aim") {
        if (down) this.startCharge();
        else if (this.cast.chargeFrom != null) this.releaseCharge();
      } else if (down) this.castTapped();
      return;
    }
    if (this.rodHeld && this.nearWater) {
      if (down) this.walkToCast();
      return;
    }
    if (this.useDown === down) return;
    this.useDown = down;
    if (down) this.stroked.clear();
    const aimed = down ? this.aim() : null;
    if (aimed) {
      // A held row runs the way he faces, so a square right beside him is one he can charge.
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
      // Let go while the row was showing: work it. Let go sooner: it was a plain press.
      if (this.charging !== null) {
        const row = this.chargeShown;
        this.cancelCharge();
        this.useSquare(false, row);
      }
      return;
    }
    // Held still with a better hoe or seeds, the press waits to see whether it becomes a row.
    if (this.chargeable && !this.isWalking()) {
      this.charging = this.time.now;
      this.chargeShown = false;
      return;
    }
    this.useSquare(false);
  }

  /** The belt holds the hoe or seeds and the farm owns a better hoe: a held Use key can show a row. */
  setChargeable(on: boolean): void {
    this.chargeable = on;
    if (!on) this.cancelCharge();
  }

  /** The belt picked a sprinkler up (its kind) or put it down (null). */
  setSprinklerPreview(kind: SprinklerKind | null): void {
    this.sprinklerKind = kind;
    if (kind === null) this.clearSprinklerPreview();
  }

  private clearSprinklerPreview(): void {
    this.sprinklerPreview?.destroy();
    this.sprinklerPreview = null;
    this.sprinklerPreviewKey = "";
  }

  /**
   * Shades the beds a sprinkler would water, round the square he is facing, so the 3x3 or 5x5 is seen before
   * it is put down. Still, and faint: it is a hint, not a prompt. Nothing shows over a sprinkler already
   * standing there (a press picks that one up) or on ground that can't take one.
   */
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

  /** The squares the shell says a held press will work, as soil tiles; empty clears them. */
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
      // Each square pops in a beat after the one before it, so the row draws itself out from his feet,
      // then breathes while it waits to be let go.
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
    // Its squares breathe forever, so their tweens go with it.
    group.once(Phaser.GameObjects.Events.DESTROY, () => this.tweens.killTweensOf([...group.list]));
    this.workPreview = group;
  }

  /** Held still long enough, show the row; moving off first makes it the plain press it always was. */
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

  /** The belt picked the rod up or put it down. */
  setRodHeld(on: boolean): void {
    this.rodHeld = on;
  }

  private checkNearWater(): void {
    const dock = this.propImages.find(({ spec }) => spec.tag === "dock");
    let near = false;
    if (dock?.image.visible && !this.travelling) {
      const dx = Math.max(DOCK_PLANKS.left - this.pos.x, 0, this.pos.x - DOCK_PLANKS.right);
      const dy = Math.max(DOCK_PLANKS.top - this.pos.y, 0, this.pos.y - DOCK_PLANKS.bottom);
      near = Math.hypot(dx, dy) <= NEAR_WATER;
    }
    if (this.areaName === "homestead" && !this.travelling && this.waterBeside()) near = true;
    if (this.areaName === "city" && !this.travelling) {
      near = CITY_BANKS.some((bank) => Math.hypot(bank.anchor.x - this.pos.x, bank.anchor.y - this.pos.y) <= NEAR_WATER);
    }
    if (this.cast) near = true;
    if (near === this.nearWater) return;
    this.nearWater = near;
    this.callbacks.onNearWater(near);
  }

  /** The rod's Use press: out along the dock and cast, the same as a tap on the planks. */
  private walkToCast(): void {
    const dock = this.propImages.find(({ spec }) => spec.tag === "dock");
    let target: Extract<Target, { kind: "tag" }>;
    if (this.areaName === "city") {
      // The nearest bank to where he stands.
      let bank: FishingBank | null = null;
      let nearest = Infinity;
      for (const each of CITY_BANKS) {
        const d = Math.hypot(each.anchor.x - this.pos.x, each.anchor.y - this.pos.y);
        if (d < nearest) {
          nearest = d;
          bank = each;
        }
      }
      if (!bank || this.swing) return;
      target = this.bankTarget(bank);
    } else {
      if (this.swing) return;
      const here = this.shoreHere();
      if (here) {
        target = this.shoreTarget(this.pos, here.side);
      } else {
        // The dry edge of the pond or the end of the dock, whichever is the shorter walk.
        const spot = this.shoreSpotNear(this.pos);
        const dockTarget = dock?.image.visible ? this.dockTarget(dock.spec) : null;
        const spotDistance = spot ? Math.hypot(spot.x - this.pos.x, spot.y - this.pos.y) : Infinity;
        const dockDistance = dockTarget ? Math.hypot(dockTarget.anchor.x - this.pos.x, dockTarget.anchor.y - this.pos.y) : Infinity;
        if (spot && spotDistance <= dockDistance) {
          const side = shoreAt(this.isPondAt, spot)?.side ?? "left";
          target = this.shoreTarget(spot, side);
        } else if (dockTarget) {
          target = dockTarget;
        } else {
          this.floatAt(this.mapToCss({ x: this.pos.x, y: this.pos.y - 24 }), "No water close enough", "deny");
          return;
        }
      }
    }
    this.pending = target;
    if (Math.hypot(target.anchor.x - this.pos.x, target.anchor.y - this.pos.y) <= REACH) {
      this.path = [];
      this.arrive();
      return;
    }
    this.path = findPath(this.grid, this.pos, target.anchor);
    if (this.path.length === 0) {
      this.arrive();
      return;
    }
    this.callbacks.onViewMoved();
    this.drawMarker(this.path[this.path.length - 1]);
  }

  /**
   * Hands the shell the square in FRONT of him: one on, the way he is facing
   * (lib/stackacres-td/work-square.ts). A stroke skips a square it has already
   * worked and anything that is not ground for a bed, so walking a row with Use
   * held breaks the ground just ahead of him once per square, and a walk across
   * the yard fires nothing.
   */
  private useSquare(stroke: boolean, row = false): void {
    const square = this.frontSquare(stroke);
    const key = square.tile ? soilTileKey(square.tile.tx, square.tile.ty) : null;
    if (!strokeWorks(stroke, key, this.stroked)) return;
    if (key !== null) this.stroked.add(key);
    this.callbacks.onUseSquare({ ...square, row, picked: this.hover !== null });
  }

  /** The square the mouse is on, which the white corners sit on and Use works. Null for touch and off the map. */
  private aim(): { client: Point; map: Point; square: MapTile } | null {
    const client = this.hover;
    if (!client) return null;
    const rect = this.host.getBoundingClientRect();
    const map = this.cssToMap(client.x - rect.left, client.y - rect.top);
    return { client, map, square: this.squareOf(this.targetAt(map), map) };
  }

  /** A crop's sprite stands taller than its bed, so the bed wins over the square the pointer is in. */
  private squareOf(target: Target, map: Point): MapTile {
    return this.bedSquareOf(target) ?? { mx: Math.floor(map.x / SOIL_TILE), my: Math.floor(map.y / SOIL_TILE) };
  }

  /** Whether a square is one of the eight around him. */
  private isNextTo(square: MapTile): boolean {
    const dx = Math.abs(square.mx - Math.floor(this.pos.x / SOIL_TILE));
    const dy = Math.abs(square.my - Math.floor(this.pos.y / SOIL_TILE));
    return Math.max(dx, dy) === 1;
  }

  /** Which way a square directly beside him lies, or null when it is not one of those four. */
  private sideOf(square: MapTile): Dir | null {
    const here = { mx: Math.floor(this.pos.x / SOIL_TILE), my: Math.floor(this.pos.y / SOIL_TILE) };
    if (!besideSquare(here, square)) return null;
    return square.mx > here.mx ? "right" : square.mx < here.mx ? "left" : square.my > here.my ? "down" : "up";
  }

  /** Use held with the mouse: works each bed beside him once as the pointer or he moves onto it. */
  private strokeAimed(): void {
    const aimed = this.aim();
    // Still walking to the square the press asked for.
    if (!aimed || this.pending || !this.isNextTo(aimed.square)) return;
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

  /**
   * A click while the movement keys are held. He is being steered, so nothing sends him walking: what is
   * next to him is worked as he goes and anything farther off is out of reach.
   */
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
    else if (this.bedArea()) this.callbacks.onUseSquare({ tile: null, unitId: null, at: this.mapToCss(map), stroke: false, bare: true });
  }

  /** The square in front of him, with the crop on it or the nearest animal. */
  private frontSquare(stroke: boolean): UseSquare {
    const front = tileCentre(facedTile(this.pos, this.facing, SOIL_TILE), SOIL_TILE);
    const tile = this.soilSquareAt(front);
    const key = tile ? soilTileKey(tile.tx, tile.ty) : null;
    const animal = this.livestock.roundingUp ? null : this.livestock.nearest(front, ANIMAL_REACH);
    const unitId = animal ?? (key !== null ? this.unitTiles.get(key) ?? null : this.nearestUnit());
    return { tile, unitId, at: this.mapToCss(front), stroke, facing: this.facing, world: this.frontWorld() };
  }

  /** What the last probe found in front of him, for the shell's priority rules. */
  private frontWorld(): SmartWorldTarget | null {
    const target = this.frontTarget;
    if (!target || this.hunt) return null;
    if (target.kind === "npc") return { kind: "interact", word: "Talk" };
    if (target.kind !== "tag") return null;
    const kind = target.tag.split(":")[0];
    if (kind === "tree") return { kind: "axe" };
    if (kind === "stone") return { kind: "pickaxe" };
    if (kind === "land") {
      const landKind = this.landKinds.get(target.tag.split(":")[1] ?? "");
      return swingToolFor(target.tag, landKind) === "pick" ? { kind: "pickaxe" } : { kind: "axe" };
    }
    if (kind === "forage") return { kind: "forage" };
    const word = interactWordForTag(target.tag);
    return word ? { kind: "interact", word } : null;
  }

  /**
   * Looks at what is in front of him, but only when his tile, his facing or the ground
   * changes: an integer compare per frame, and the hit-test only on a change.
   */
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
    // A mouse owns the corners (`updateHover`); only touch has them follow the way he faces.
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
    // Nothing worth a button in front of him means the shell hides it, so there is no mark either.
    if (!mouse) this.placeFrontMark(this.smartLit ? ahead : null);
    this.callbacks.onFront({ square, world: square.world ?? null });
  }

  /** A tree that is down, a rock that is mined out, a bush with nothing on it. */
  private spentTag(target: Target): boolean {
    return target.kind === "tag" && this.spent.has(target.tag);
  }

  /** Show the white corners only while the front square has an available action. */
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
      // Dark edging keeps the bold white corners legible on pale paths too.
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
    this.frontMark.setPosition(at.x, at.y).setVisible(true);
  }

  /** The Smart Action press for a person, counter, tree, rock or bush in front of him: the same path a tap on it takes. */
  useFront(): void {
    if (!this.booted || this.travelling || this.cast) return;
    this.probeFront();
    this.mouseTap = false;
    if (this.frontTarget) this.fire(this.frontTarget);
  }

  /** The map square a bed target stands on: a bare bed or grass, or the bed a crop
   *  grows in. Null for anything that is not worked on a bed -- an animal, a prop. */
  private bedSquareOf(target: Target): MapTile | null {
    const tile = target.kind === "field" ? soilTileAt(target.world.x, target.world.y)
      : target.kind === "unit" ? this.tileOfUnit.get(target.id) : undefined;
    if (!tile) return null;
    // The pathfinder uses local tiles. The shared soil plane places the Far
    // Field 128 columns to the east, outside the pathfinder's grid.
    const { mx, my } = soilToMapTile(tile.tx, tile.ty);
    return { mx: this.areaName === "empire" ? mx - FAR_FIELD_MAP_X : mx, my };
  }

  /** Whether he can stand on this map square: on the map, and nothing blocking it. */
  private isOpenTile(mx: number, my: number): boolean {
    if (mx < 0 || my < 0 || mx >= this.grid.width || my >= this.grid.height) return false;
    return !this.grid.blocked.has(tileKey(mx, my));
  }

  /** Off the field there are no beds, so Use reaches for whatever he is standing beside. */
  private nearestUnit(): string | null {
    let best: { id: string; distance: number } | null = null;
    for (const [id, node] of this.unitNodes) {
      if (!node.sprite.visible) continue;
      const distance = Math.hypot(node.sprite.x - this.pos.x, node.sprite.y - this.pos.y);
      if (distance <= REACH && (!best || distance < best.distance)) best = { id, distance };
    }
    return best?.id ?? null;
  }

  // ------------------------------------------------------------------ hired hand

  /** Whether Earl works here, so he is on the Homestead. */
  setHandHired(hired: boolean): void {
    this.handHired = hired;
    if (!this.booted) return;
    this.hand.setHired(hired, this.areaName);
  }

  /** The beds his last chores pass worked: he walks to each and acts it out. */
  handChores(jobs: { unitId: string; kind: HandJobKind }[]): void {
    if (!this.booted || this.areaName !== "homestead") return;
    const spots = jobs.flatMap(({ unitId, kind }) => {
      const node = this.unitNodes.get(unitId);
      return node ? [{ at: { x: node.sprite.x, y: node.sprite.y }, kind }] : [];
    });
    this.hand.queue(spots);
  }

  setStick(push: Point | null): void {
    if (!this.booted) return;
    // The stick is refused outright for the whole cast, the fight included --
    // it is its own DOM element beside the canvas, so the gauge's capture-phase
    // grip on the canvas does nothing about it. It does not back a cast out
    // either: a thumb resting on the stick is not a decision to stop fishing.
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

  // ------------------------------------------------------------------ fishing

  /**
   * A cast, from the power bar to whatever the gauge answers.
   *
   * He has already walked to `DOCK_CAST_SPOT` and turned to the water by the
   * time this runs (see `targetAt`'s dock case and `arrive`). From here the
   * world owns him: input is locked and the power bar comes up over his head.
   * Holding a press anywhere fills it (Stardew's charge, a second each way);
   * letting go throws the float, farther the fuller the bar. Then the beats
   * run on their own timers and the shell hears nothing until the bite, when
   * `onDockTap` puts the gauge up. Its answer comes back through
   * `endFishingCast`.
   */
  private beginCast(): void {
    if (this.cast) return;
    const dock = this.propImages.find(({ spec }) => spec.tag === "dock");
    const bank = this.bankUnderFoot();
    if (!dock && !bank && !this.shoreHere()) return;

    this.path = [];
    this.pending = null;
    this.stick = null;
    this.useDown = false;
    this.cancelCharge();
    this.stroked.clear();
    this.clearMarker();

    // Turned to the water before he is stood up, so the one frame between the
    // two is already the right way round.
    const shore = this.shoreHere();
    const side = bank ? bank.side : shore ? shore.side : castSideFor(this.pos.x, dock?.spec.x ?? this.pos.x - 1);
    const castShore = bank ? null : shore;
    this.facing = side;
    this.stand();

    // Hidden until it leaves the rod on the throw.
    const bobber = this.keep(this.add.ellipse(0, 0, 3, 3, 0xd8564a).setStrokeStyle(1, 0x140c1c).setVisible(false));
    const lineGfx = this.keep(this.add.graphics());
    const run: CastRun = {
      phase: "aim",
      side,
      shore: castShore,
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
    };
    this.cast = run;
    this.callbacks.onInputLocked(true);
    this.acting = true;
    this.player.anims.stop();
    this.player.setFrame(aimFrame(side));
  }

  /** The power bar: an empty gauge over his head and the one line of help a first cast needs. */
  private showMeter(): CastRun["meter"] {
    const root = document.createElement("div");
    root.className = "sa-cast-meter";
    const bar = document.createElement("div");
    bar.className = "sa-cast-meter-bar";
    const fill = document.createElement("div");
    fill.className = "sa-cast-meter-fill";
    bar.appendChild(fill);
    const hint = document.createElement("div");
    hint.className = "sa-cast-meter-hint";
    hint.textContent = "Hold, then let go";
    root.append(bar, hint);
    this.host.appendChild(root);
    return { root, fill, hint };
  }

  /** A press on the map (or the Use key) while he aims: the bar starts filling. */
  private startCharge(): void {
    const run = this.cast;
    if (!run || run.phase !== "aim" || run.chargeFrom != null) return;
    run.chargeFrom = this.time.now;
    run.meter?.hint.classList.add("is-away");
    chargeStart();
  }

  /** The press lets go: the cast is thrown on whatever the bar reads now. */
  private releaseCharge(): void {
    const run = this.cast;
    if (!run || run.phase !== "aim" || run.chargeFrom == null) return;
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
    if (run.power >= PERFECT_CAST) {
      perfectCastSound();
      this.floatAt(this.mapToCss({ x: this.player.x, y: this.player.y - 40 }), "Perfect cast!", "gain", 1300);
    }
    run.phase = "cast";
    castSwishSound();
    // The float leaves the rod as it comes forward, a few frames into the swing.
    this.time.delayedCall(CAST_FRAME_MS * CAST_RELEASE_FRAME, () => this.throwFloat(run));
    this.playCastAnim("cast", () => {
      if (run.phase === "cast") this.player.setFrame(rodOutFrame(run.side));
    });
  }

  /** The float flies off the rod tip on an arc and the line pays out behind it. */
  private throwFloat(run: CastRun): void {
    // Backed out of mid-swing: nothing leaves the rod.
    if (this.cast !== run || run.phase !== "cast") return;
    const tip = this.rodTip() ?? { x: this.player.x, y: this.player.y - 20 };
    // On the City's river the far bank is close: a full cast would land on the grass beyond it.
    const bank = this.bankUnderFoot();
    const usual = castReach(run.power);
    const reach = bank ? bankReach(bank, usual) : run.shore ? shoreReach(run.shore, usual) : usual;
    const spot = bobberSpot(this.pos, run.side, reach);
    const flight = fishFlight(tip, spot, castApex(reach), CAST_GRAVITY);
    run.bobber.setPosition(tip.x, tip.y).setDepth(this.player.depth + 0.4).setVisible(true);
    run.line = createRope(tip, tip, 0.5);
    run.slack = 1.04;
    lineOutStart();
    this.tweens.addCounter({
      from: 0,
      to: flight.ms,
      duration: flight.ms,
      onUpdate: (tween) => {
        if (this.cast !== run || run.phase !== "cast") return;
        const at = flight.at(tween.getValue() ?? flight.ms);
        run.bobber.setPosition(at.x, at.y);
      },
      onComplete: () => {
        if (this.cast !== run || run.phase !== "cast") return;
        lineOutStop();
        run.bobber.setPosition(spot.x, spot.y).setDepth(spot.y);
        floatPlopSound();
        this.splashAt(spot.x, spot.y);
        this.nibbleStance(run);
      },
    });
  }

  /** Rod out, line in the water, nothing on it yet. */
  private nibbleStance(run: CastRun): void {
    if (this.cast !== run) return;
    run.phase = "nibble";
    run.slack = SLACK_WAITING;
    this.player.anims.stop();
    if (this.reducedMotion) this.player.setFrame(rodOutFrame(run.side));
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
    run.timer = this.time.delayedCall(rollNibbleMs(), () => this.bite(run));
  }

  /** Something took it: the float goes under, the line snaps tight, and the shell puts the gauge up. */
  private bite(run: CastRun): void {
    if (this.cast !== run) return;
    run.phase = "tension";
    run.timer = null;
    run.slack = SLACK_TAUT;
    this.tweens.killTweensOf(run.bobber);
    this.splashAt(run.bobber.x, run.bobber.y);
    if (run.line) twitchRope(run.line, 5);
    if (!this.reducedMotion) {
      this.shake = { left: BITE_SHAKE_PX, ms: BITE_SHAKE_MS };
      this.tweens.add({ targets: run.bobber, y: run.bobber.y + 1.5, duration: 90, yoyo: true, ease: "Quad.easeOut" });
    }
    this.emote("farmer", "exclaim");
    this.player.play({ key: castAnimKey("tension", run.side) });
    reelStart(0.3);
    run.at = this.mapToCss({ x: run.bobber.x, y: run.bobber.y });
    this.callbacks.onDockTap(run.at, run.power);
  }

  /** Where the rod ends on the frame he is showing, or null on a frame with no rod out (fishing-cast.ts `ROD_TIP`). */
  private rodTip(): Point | null {
    const tip = ROD_TIP[String(this.player.frame.name)];
    return tip ? { x: this.player.x + tip.x, y: this.player.y + tip.y } : null;
  }

  /**
   * Every frame of a cast: the power bar while he charges, and the line. The
   * line is stepped against wherever the rod tip is on this frame and wherever
   * its far end is (the float, or the fish being pulled out), with as much
   * line out as `slack` says.
   */
  private stepCast(delta: number): void {
    const run = this.cast;
    if (!run) return;
    if (run.meter) {
      const at = this.mapToCss({ x: this.player.x, y: this.player.y - 36 });
      run.meter.root.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -100%)`;
      if (run.chargeFrom != null) {
        const power = castPowerAt(this.time.now - run.chargeFrom);
        run.meter.fill.style.width = `${power * 100}%`;
        run.meter.fill.style.background = `hsl(${Math.round(power * 120)} 75% 48%)`;
        run.meter.root.classList.toggle("is-full", power >= PERFECT_CAST);
        chargePower(power);
        // Stardew's farmer shakes as the bar nears the top.
        const jitter = !this.reducedMotion && power > 0.6 ? (Math.random() - 0.5) * 2 * (power - 0.6) * 2.5 : 0;
        this.player.setX(this.snap(this.pos.x + jitter));
      }
    }
    const gfx = run.lineGfx;
    gfx.clear();
    const line = run.line;
    const tip = this.rodTip();
    if (!line || !tip) return;
    const end = run.fish ?? run.bobber;
    const far = { x: end.x, y: end.y };
    line.length = Math.max(0.5, distance(tip, far) * run.slack);
    if ((run.phase === "tension" || run.phase === "landing") && !this.reducedMotion && Math.random() < 0.35) {
      twitchRope(line, 1.2);
    }
    stepRope(line, tip, far, delta);
    gfx.setDepth(this.player.depth + 0.3);
    gfx.lineStyle(1.3 / this.zoom, 0xeef4ea, run.phase === "snap" ? 0.5 : 0.85);
    gfx.strokePoints(line.points, false);
  }

  /** Every cast sound stopped, whatever beat the cast ended on. */
  private stopCastSounds(): void {
    chargeStop();
    lineOutStop();
    reelStop();
  }

  /**
   * The gauge is done. Landed keeps him fighting it on a bent rod until
   * `revealCatch` says which fish it was; escaped snaps the rod back with
   * nothing on it and gives him back.
   */
  endFishingCast(outcome: "landed" | "escaped"): void {
    const run = this.cast;
    if (!run || run.phase !== "tension") return;
    this.tweens.killTweensOf(run.bobber);
    if (outcome === "landed") {
      run.phase = "landing";
      // Winding it in while the server says what it was.
      reelSpeed(1);
      return;
    }
    run.phase = "snap";
    run.slack = SLACK_SNAPPED;
    reelStop();
    this.tweens.add({ targets: run.bobber, alpha: 0, duration: SNAP_MS * 2 });
    this.player.anims.stop();
    this.player.setFrame(rodOutFrame(run.side));
    // The recoil of a line going slack: he rocks away from the water and back.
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

  /**
   * The fish a landed cast gave, once the server has rolled it and the gauge
   * is off the screen: it jumps out of the water at the float, and half a
   * second in he turns to face us with his hands out for it
   * (lib/stackacres-td/fish-catch.ts has Stardew's numbers). Null when there
   * is no fish after all, because `catch-fish` failed: the line comes in empty.
   */
  revealCatch(caught: RevealedFish | null): void {
    const run = this.cast;
    if (!run || run.phase !== "landing" || run.fish) return;
    if (!caught) {
      this.reelIn(run);
      return;
    }
    run.bobber.setVisible(false);
    reelStop();
    // Taut on the fish as it comes up, until he turns from the rod to take it.
    run.slack = 1;
    const from = { x: run.bobber.x, y: run.bobber.y };
    this.splashAt(from.x, from.y);
    waterSound();
    const hands = { x: this.player.x + FISH_AT_CHEST.x, y: this.player.y + FISH_AT_CHEST.y };
    const flight = fishFlight(from, hands);
    const fish = this.keep(
      this.add
        .image(from.x, from.y, "fish", fishFrame(caught.species))
        .setFlipX(flight.heading < 0)
        .setDepth(this.player.depth + 0.5),
    );
    run.fish = fish;
    if (this.reducedMotion) {
      this.holdUp(run, caught.noun);
      return;
    }
    // The rod yanks back as it comes out.
    this.player.off(Phaser.Animations.Events.ANIMATION_COMPLETE);
    this.player.play({ key: castAnimKey("reel", run.side) });
    this.time.delayedCall(Math.min(FISH_TURN_MS, flight.ms), () => {
      if (this.cast !== run) return;
      // Facing us, hands together at his chest, ready for it: the first frame of the hold, paused.
      this.facing = "down";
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
      },
      onComplete: () => this.holdUp(run, caught.noun),
    });
  }

  /**
   * It lands in his hands at his chest and he lifts it over his head, the
   * sheet's `hold_down`, with the fish riding up on his hands. Then it drips
   * while "+1 Trout" shows over it, until a tap or `SHOW_MS` puts it away.
   */
  private holdUp(run: CastRun, noun: string): void {
    const fish = run.fish;
    if (this.cast !== run || !fish) return;
    this.facing = "down";
    this.player.off(Phaser.Animations.Events.ANIMATION_COMPLETE);
    this.player.play({ key: "hold_down" });
    const place = (t: number): void => {
      const off = heldOffset(t);
      fish.setPosition(this.player.x + off.x, this.player.y + off.y).setDepth(this.player.depth + 0.5);
    };
    const shown = (): void => {
      if (this.cast !== run) return;
      place(LIFT_END_MS);
      run.phase = "show";
      this.floatAt(
        this.mapToCss({ x: fish.x, y: fish.y - FISH_CELL / 2 }),
        `+1 ${noun}`,
        "gain",
        SHOW_MS,
      );
      run.drips = this.time.addEvent({ delay: DRIP_EVERY_MS, loop: true, callback: () => this.drip(fish) });
      run.timer = this.time.delayedCall(SHOW_MS, () => this.putAway(run));
    };
    if (this.reducedMotion) {
      shown();
      return;
    }
    piecesSound();
    this.squashFarmer(1.04, 0.94, 70);
    place(0);
    this.tweens.addCounter({
      from: 0,
      to: LIFT_END_MS,
      duration: LIFT_END_MS,
      onUpdate: (tween) => {
        if (this.cast === run) place(tween.getValue() ?? LIFT_END_MS);
      },
      onComplete: shown,
    });
  }

  /** One drop of water falling off the fish he is holding. */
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

  /** Into his bag: the fish drops to his chest and is gone, and he has himself back. */
  private putAway(run: CastRun): void {
    const fish = run.fish;
    if (this.cast !== run || run.phase !== "show" || !fish) return;
    run.phase = "reel";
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

  /** A tap or a Use press while the world has him for a cast. */
  private castTapped(): void {
    const run = this.cast;
    if (!run) return;
    if (run.phase === "show") this.putAway(run);
    else this.cancelCast();
  }

  /** A tap or the Use key before the fish was on: reel in, say nothing. */
  private cancelCast(): void {
    const run = this.cast;
    if (!run || !isCancellable(run.phase)) return;
    run.timer?.remove();
    run.timer = null;
    lineOutStop();
    this.reelIn(run);
  }

  /** The float wound back up to the rod on an empty line, the reel clicking, and he has himself back. */
  private reelIn(run: CastRun): void {
    run.phase = "reel";
    this.tweens.killTweensOf(run.bobber);
    run.slack = 1.05;
    reelStart(1);
    const tip = this.rodTip() ?? { x: this.player.x, y: this.player.y - 18 };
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
    this.stopCastSounds();
    this.callbacks.onInputLocked(false);
    run.timer?.remove();
    run.drips?.remove();
    run.meter?.root.remove();
    run.lineGfx.destroy();
    this.tweens.killTweensOf(run.bobber);
    this.tweens.killTweensOf(this.player);
    run.bobber.destroy();
    run.fish?.destroy();
    this.player.setScale(1);
    this.setPlayerAt(this.pos);
    this.stand();
  }

  /** One beat of the cast, with its own completion handler and nobody else's. */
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
  private splashAt(x: number, y: number): void {
    const ring = this.keep(this.add.ellipse(x, y, 6, 3).setStrokeStyle(1, 0x6fc6f2).setDepth(y + 0.2));
    this.tweens.add({
      targets: ring,
      scaleX: 4,
      scaleY: 4,
      alpha: 0,
      duration: 460,
      ease: "Quad.easeOut",
      onComplete: () => ring.destroy(),
    });
  }

  // ------------------------------------------------------------------ coordinates

  /** The host's size in CSS px, handed in when it resizes. Every speech bubble and label asks for the scale
   *  each frame, and reading `clientWidth` after another bubble moved forces the page to lay out again. */
  private hostSize: { width: number; height: number } | null = null;

  setHostSize(width: number, height: number): void {
    this.hostSize = { width, height };
  }

  /** Art pixels per host CSS pixel. */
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

  // ------------------------------------------------------------------ the shell's api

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

  soilTiles(): SoilTile[] {
    return [...this.soil];
  }

  placeSoilAt(x: number, y: number): boolean {
    const { tx, ty } = soilTileAt(x, y);
    if (this.soil.some((t) => t.tx === tx && t.ty === ty)) return false;
    const order = this.soil.reduce((max, t) => Math.max(max, t.order), 0) + 1;
    this.setSoil([...this.soil, { tx, ty, order, origin: "purchased" }]);
    return true;
  }

  removeSoilAt(x: number, y: number): boolean {
    const { tx, ty } = soilTileAt(x, y);
    const next = this.soil.filter((t) => t.tx !== tx || t.ty !== ty);
    if (next.length === this.soil.length) return false;
    this.setSoil(next);
    return true;
  }

  /** The choppable trees' latest snapshots: the ones not ready yet are stumps (lib/stackacres-td/gather-nodes.ts). */
  setWoodNodes(nodes: readonly WoodNodeSnapshot[]): void {
    this.frontDirty = true;
    this.setSpent("tree:", spentTrees(nodes, Date.now()));
  }

  /** The Mine's boulders' latest snapshots: the ones not ready yet are rubble. */
  setStoneNodes(nodes: readonly StoneNodeSnapshot[]): void {
    this.frontDirty = true;
    this.setSpent("stone:", spentStones(nodes, Date.now()));
  }

  /** The forage bushes' latest snapshots: the ones not ready yet are picked
   *  over (lib/stackacres-td/gather-nodes.ts's `PICKED_ART`). */
  setForageNodes(nodes: readonly ForageNodeSnapshot[]): void {
    this.frontDirty = true;
    this.setSpent("forage:", spentForage(nodes, Date.now()));
  }

  /** Replaces the spent nodes whose tags start with `prefix`, and redraws when that changes anything. */
  private setSpent(prefix: string, nodes: readonly SpentNode[]): void {
    const before = new Set(this.spent.keys());
    for (const tag of before) if (tag.startsWith(prefix)) this.spent.delete(tag);
    for (const { tag, regrowAt } of nodes) this.spent.set(tag, regrowAt);
    if (!this.booted) return;
    this.applyGates();
    for (const tag of this.spent.keys()) if (tag.startsWith(prefix) && !before.has(tag)) this.settleGrowth(tag);
    for (const tag of this.spent.keys()) if (tag.startsWith(prefix) && !before.has(tag) && prefix !== "forage:") this.cameDown(tag);
    // A tree or boulder that was spent and now stands again grows back in.
    for (const tag of before) if (tag.startsWith(prefix) && !this.spent.has(tag)) this.growBack(tag);
    if (this.reducedMotion) return;
    // Settle the picked-over stub that just appeared.
    for (const { spec, image, stump } of this.propImages) {
      if (!stump || !spec.tag?.startsWith(prefix) || before.has(spec.tag) || !this.spent.has(spec.tag)) continue;
      this.tweens.add({ targets: image, scaleY: { from: 1.35, to: 1 }, duration: 160, ease: "Quad.easeOut" });
    }
  }

  /** Puts a tree or boulder that was mid-comeback back to full size, so a fresh felling starts from the real picture. */
  private settleGrowth(tag: string): void {
    const tween = this.growing.get(tag);
    if (!tween) return;
    tween.stop();
    this.growing.delete(tag);
    for (const part of this.growParts(tag)) {
      part.image.setScale(part.scale).setPosition(part.x, part.y).setAlpha(1);
    }
  }

  /** The pictures that make up one tree or boulder, with the size and spot each is at when fully grown. */
  private growParts(tag: string): { image: Phaser.GameObjects.Image; scale: number; x: number; y: number }[] {
    return this.propImages
      .filter(({ spec, stump }) => spec.tag === tag && !stump)
      .flatMap(({ spec, image, canopy }) => [
        { image, scale: spec.scale, x: spec.x - spec.ax, y: spec.y - spec.ay },
        ...(canopy ? [{ image: canopy, scale: spec.scale, x: spec.x, y: spec.y }] : []),
      ]);
  }

  /**
   * A tree that has just regrown comes back as a small sapling and grows to its full size; a boulder fades in.
   * Each picture shrinks toward the tree's foot, so it stays planted. With reduced motion it just appears.
   */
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

  /** Spent nodes stand again once their clock runs out, without waiting on a fresh read. */
  private regrowNodes(time: number): void {
    if (this.spent.size === 0 || time < this.nextRegrowCheck) return;
    this.nextRegrowCheck = time + 1000;
    const now = Date.now();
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

  /** What is still standing on land being cleared, straight off the
   *  snapshot. Nothing here regrows, so an obstacle only ever goes from
   *  standing to down -- and the one that just went down falls on screen
   *  rather than blinking out. */
  setFences(pieces: readonly FencePiece[]): void {
    this.fences = [...pieces];
    if (!this.booted) return;
    this.applyGates();
    this.drawFences();
  }

  /**
   * Every piece as a post with its rails (lib/stackacres/fences.ts's
   * `fenceFrame`), sorted in with everything else by the foot of its post.
   * The frame is a map square wide and two tall: the square itself, and the
   * one above it for the post's top and the rail up to the next piece.
   */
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

  /** Each sprinkler on its square, a map square wide, sorted in by the foot of its post. */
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

  /** The square of this map a sprinkler stands on, or null when it is on the other one. */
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

  /**
   * Each cobblestone piece on its square, joined to the pieces beside it, flat on the ground under the beds. A
   * piece is drawn on the map its square is on: the Far Field's squares sit at FAR_FIELD_MAP_X and over.
   */
  private drawPaths(): void {
    for (const image of this.pathImages) image.destroy();
    this.pathImages = [];
    this.pathSquares.clear();
    const { tile } = this.area;
    const far = this.areaName === "empire";
    if (!far && this.areaName !== "homestead") return;
    const here = this.paths.filter((piece) => (piece.tx >= FAR_FIELD_MAP_X) === far);
    const keys = new Set(here.map((piece) => pathKey(piece.tx, piece.ty)));
    for (const piece of here) {
      const x = piece.tx - (far ? FAR_FIELD_MAP_X : 0);
      this.pathSquares.add(pathKey(x, piece.ty));
      const image = this.add
        .image(x * tile, piece.ty * tile, "cobble", pathFrame(keys, piece.tx, piece.ty))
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
      // Dogs at the farmhouse roam the shared yard. Dogs stationed farther out stay near their post.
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
    if (this.booted && this.areaName === "homestead" && was !== on && this.guardDogs.length > 0) {
      this.applyGates();
      this.drawPets();
    }
    if (this.booted && this.areaName === "restaurant" && was !== on) {
      if (on) this.closeRestaurant();
      else this.openRestaurant();
    }
    // The grocery shuts while it's being arranged, so nobody is left standing where a shelf is about to go, and
    // opens again with the new floor when it's done.
    if (!this.booted || this.areaName !== "grocery" || was === on) return;
    if (on) this.stopWorksiteDemo();
    else this.openGrocery();
  }

  setBuildGhost(ghost: BuildGhost | null): void {
    this.buildGhost = ghost;
    if (this.booted) this.drawGhost();
  }

  /** The map square under the farmer's feet. */
  farmerTile(): Tile | null {
    if (!this.booted) return null;
    const { tile } = this.area;
    return { tx: Math.floor(this.pos.x / tile), ty: Math.floor(this.pos.y / tile) };
  }

  /** Where a building's picture stands: the middle of its plan's bottom edge, in map px. */
  private buildingBase(kind: PlacedEmpireBuilding["kind"], tx: number, ty: number): { x: number; y: number } {
    const { tile } = this.area;
    const def = EMPIRE_BUILDINGS[kind];
    return { x: (tx + def.w / 2) * tile, y: (ty + def.h) * tile };
  }

  /**
   * Each building as its full-size drawing shown at half, like the Homestead's, standing on the bottom
   * edge of its plan, with its shadow on the ground under it. Sorted in with everything else by that edge.
   */
  private drawBuildings(): void {
    for (const image of this.buildingImages) image.destroy();
    this.buildingImages = [];
    if (this.areaName !== "empire" && this.areaName !== "homestead") return;
    for (const building of this.empireBuildings) {
      if ((building.area ?? "empire") !== this.areaName) continue;
      if (building.kind === "fence") {
        const image = this.add.image(building.tx * this.area.tile, (building.ty + 1) * this.area.tile - FENCE_FRAME.height, "fence", 0).setOrigin(0).setDepth((building.ty + 1) * this.area.tile);
        this.buildingImages.push(image);
        continue;
      }
      const base = this.buildingBase(building.kind, building.tx, building.ty);
      const shadow = this.add.image(base.x, base.y - 2, "buildings", `${building.kind}-shadow`).setScale(0.5).setDepth(-1);
      const image = this.add.image(base.x, base.y, "buildings", building.kind).setOrigin(0.5, 1).setScale(0.5).setDepth(base.y);
      this.buildingImages.push(shadow, image);
    }
  }

  setGreenhouse(site: GreenhouseSite | null): void {
    if (site?.tx === this.greenhouse?.tx && site?.ty === this.greenhouse?.ty) return;
    this.greenhouse = site;
    // Ray and Ivy tend it wherever it stands, and skip it while there is none.
    this.walkers?.setGreenhouse(site);
    if (this.booted) this.redrawGreenhouse();
  }

  /** The Greenhouse being placed: its plan green where it may stand and red where it may not, and the glasshouse
   *  see-through over it. */
  setGreenhouseGhost(ghost: GreenhouseGhost | null): void {
    this.greenhouseGhost = ghost;
    if (this.booted) this.drawGreenhouseGhost();
  }

  /** Puts the Greenhouse up, or takes it down, on the map he is already standing on. */
  private redrawGreenhouse(): void {
    if (!this.placeGreenhouse()) return;
    // The see-through starts every prop over from solid, so nothing it was fading is left half see-through.
    for (const { image, canopy, extras } of this.propImages) {
      image.setAlpha(1);
      canopy?.setAlpha(1);
      for (const extra of extras ?? []) extra.setAlpha(1);
    }
    this.trackSeeThrough();
  }

  /**
   * The built Greenhouse on its square, as an ordinary tagged prop: a tap anywhere on it opens it, and it fades
   * when he walks in behind the glass. It blocks nothing, since a greenhouse is walked into, and Ray and Ivy
   * still tend its beds. True when what stands on this map changed.
   */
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

  /** Whether the Greenhouse's picture is ready to draw. The first time it is not, it is fetched, and put up
   *  once it lands. */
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

  /**
   * The supplied picture is drawn for a far bigger screen. This camera samples nearest, which would break the
   * thin glazing bars up as he walks, so it is shrunk once, in halves, to the props sheet's two texels per map
   * unit, and the full-size picture is let go.
   */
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
    // The picture is fetched the first time anyone starts placing one; it is drawn once it lands.
    if (!this.greenhouseArtReady()) return;
    const front = greenhouseFront(ghost, tile);
    const image = this.add.image(0, 0, GREENHOUSE.texture).setOrigin(0, 0).setScale(GREENHOUSE.scale).setAlpha(0.72).setDepth(top + 1);
    image.setPosition(front.x - image.displayWidth * GREENHOUSE.front.x, front.y - image.displayHeight * GREENHOUSE.front.y);
    this.greenhouseGhostObjects.push(image);
  }

  /** The building being placed: its squares green where it may stand and red where it may not, the square
   *  in front of its door marked, and the building itself see-through over them. */
  private drawGhost(): void {
    for (const object of this.ghostObjects) object.destroy();
    this.ghostObjects = [];
    const ghost = this.buildGhost;
    if (!ghost || (this.areaName !== "empire" && this.areaName !== "homestead")) return;
    const { tile } = this.area;
    const colour = ghost.ok ? 0x71ad66 : 0xc84e38;
    const top = 1_000_000;
    for (const t of buildingTiles(ghost.kind, ghost.tx, ghost.ty)) {
      this.ghostObjects.push(
        this.add
          .rectangle(t.tx * tile + 0.5, t.ty * tile + 0.5, tile - 1, tile - 1, colour, 0.32)
          .setOrigin(0)
          .setStrokeStyle(1, colour, 0.85)
          .setDepth(top),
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
    const base = this.buildingBase(ghost.kind, ghost.tx, ghost.ty);
    if (ghost.kind === "fence") {
      this.ghostObjects.push(
        this.add.image(ghost.tx * tile, (ghost.ty + 1) * tile - FENCE_FRAME.height, "fence", 0).setOrigin(0).setAlpha(0.72).setDepth(top + 1),
      );
      return;
    }
    this.ghostObjects.push(
      this.add.image(base.x, base.y, "buildings", ghost.kind).setOrigin(0.5, 1).setScale(0.5).setAlpha(0.72).setDepth(top + 1),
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

  setTravelerUnlocks(unlocked: TravelerUnlocks): void {
    this.travelerUnlocks = unlocked;
    if (!this.booted) return;
    this.applyNpcs();
    this.applyGates();
  }

  /**
   * A ripe crop is being picked: it comes out of the ground and into his hands
   * in time with the harvest animation (lib/stackacres-td/pull.ts). Called
   * before the request goes out. The sprite leaves `unitNodes` here, so the
   * optimistic removal that follows finds nothing to destroy, and a refusal
   * that puts the crop back simply draws it again.
   */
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
    // Carried by its middle from here on, so it lands centred on his hands
    // instead of standing up from them over his face.
    const soil = { x: crop.x, y: crop.y };
    crop.setScale(1).setOrigin(0.5, 0.5).setY(soil.y - crop.height / 2);
    const ground = { x: crop.x, y: crop.y };
    // His hands are in front of him: over his body, unless he has his back to us.
    const inFront = (): number => this.player.depth + (this.facing === "up" ? -0.5 : 0.5);
    const hands = (): Point => {
      const reach = this.facing === "left" ? -5 : this.facing === "right" ? 5 : 0;
      return { x: this.player.x + reach, y: this.player.y - PULL_HANDS_ABOVE_FEET };
    };
    // It holds on while he grips it at the bottom of his bend.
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
      // Loose: up out of the soil, stretched by the pull.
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
              // Settling from the pull's stretch to the size he holds it at.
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

  /**
   * A give in his body that springs back. One at a time, always from his true
   * size, so picks landing on top of each other in a stroke never leave him
   * stuck squashed.
   */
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

  /** It lands in his hands with a squash, he gives with it, and it is tucked away. */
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

  /**
   * A lucky harvest's extra beat on top of `celebrate`: a one-pixel kick, a
   * "CRIT! x2" springing off the crop and a second, longer tick in the hand.
   * The multiplier arrives with the settlement (world-contract.ts), so this
   * runs a round trip after the pull, never with it.
   */
  celebrateCrit(unitId: string, multiplier: number): void {
    this.celebrate([unitId]);
    buzz(CRIT_BUZZ);
    const node = this.unitNodes.get(unitId);
    if (!node) return;
    if (!this.reducedMotion) this.shake = { left: 1, ms: CRIT_SHAKE_DURATION_MS };
    this.floatAt(this.mapToCss({ x: node.sprite.x, y: node.sprite.y - node.sprite.height / 2 - 4 }), critFlashLabel(multiplier), "gain", 1300);
  }

  private lastHint: { area: TopdownArea; text: string; at: number; attempts: number } | null = null;

  /** Routine hints appear once on the third attempt. A pause or a different refusal starts a new series. */
  floatAt(at: TapPoint, text: string, tone: "gain" | "deny" | "hint", ms = tone === "gain" ? 1100 : 1600): void {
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
      whiteSpace: "nowrap",
      font: "700 15px var(--font-sa-display, system-ui), system-ui, sans-serif",
      color: tone === "gain" ? "#dad45e" : "#deeed6",
      background: tone === "gain" ? "transparent" : "rgba(20, 12, 28, 0.78)",
      padding: tone === "gain" ? "0" : "3px 8px",
      borderRadius: "6px",
      textShadow: "0 1px 0 #140c1c, 0 0 3px #140c1c",
      zIndex: "5",
    } satisfies Partial<CSSStyleDeclaration>);
    this.host.appendChild(el);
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

  /** A world point the shell cares about, in host CSS pixels, when it is on the map the player is looking at. */
  fieldPointFor(worldX: number, worldY: number): TapPoint | null {
    if (!this.booted) return null;
    const map = worldToMap({ x: worldX, y: worldY });
    if (!map || map.area !== this.areaName) return null;
    return this.mapToCss(map);
  }

  previewSoilAt(world: WorldPoint | null): void {
    this.preview?.destroy();
    this.preview = null;
    if (!world || this.areaName !== "homestead") return;
    const { tx, ty } = soilTileAt(world.x, world.y);
    const at = this.soilTilePoint(tx, ty);
    if (!at) return;
    this.preview = this.keep(this.add.graphics().setDepth(-4));
    this.preview.lineStyle(1, 0xdeeed6, 1).strokeRect(at.x + 0.5, at.y + 0.5, SOIL_TILE - 1, SOIL_TILE - 1);
  }

  /**
   * topdown-world.tsx picks the follow zoom from the host's size and the device
   * pixel ratio. That also fixes how far a pinch may pull back (the whole area
   * on screen) and push in, so the range is rebuilt here on every resize.
   *
   * A player who has pinched keeps their own zoom across a resize, only
   * re-clamped to the new range; one who has not rides the follow zoom.
   */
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
    const next = this.zoomedByPlayer ? nearestWholeZoom(this.zoom, this.zooms) : this.followZoom();
    this.zoomTarget = next;
    this.applyZoom(next);
  }

  /**
   * The shell's camera controls, for anything that wants them without a
   * gesture. A step is a whole zoom, never a fraction, so the art is crisp the
   * moment it lands (camera.ts).
   */
  zoomBy(factor: number): void {
    if (!this.booted) return;
    this.zoomedByPlayer = true;
    this.zoomTarget = nearestWholeZoom(this.zoomTarget + (factor > 1 ? 1 : -1), this.zooms);
  }

  /** Puts the camera back on the farmer, the same ease a walk does. */
  recenter(): void {
    if (this.booted) this.homeCamera();
  }

  /** Where the farmer is for the map's pin: the outdoor area and the spot in it, in tiles. A room reports the
   *  door he came in by, so a farmer in the grocery shows at its door in Town Square. */
  mapPin(): MapPin | null {
    let area: TopdownArea = this.areaName;
    let at: Point = this.pos;
    for (let hops = 0; this.specs.get(area)?.indoor && hops < 3; hops++) {
      const door = this.specs.get(area)?.exits[0];
      if (!door) break;
      area = door.to;
      at = door.spawn;
    }
    // A room with no way out to an outdoor area has no place on the map.
    if (!(area in MAP_AREA_NAMES)) return null;
    const tile = this.specs.get(area)?.tile ?? 16;
    return { area: area as MapAreaId, x: at.x / tile, y: at.y / tile };
  }

  // ------------------------------------------------------------------ dev handle (e2e specs, never production)

  /** Whether a swing is still in the air. A tap during one is ignored, so specs wait for this to be false. */
  isSwinging(): boolean {
    return this.swing !== null;
  }

  /** A map point in viewport CSS pixels, for a real pointer event. */
  clientPointFor(x: number, y: number): TapPoint {
    const rect = this.host.getBoundingClientRect();
    const at = this.mapToCss({ x, y });
    return { x: rect.left + at.x, y: rect.top + at.y };
  }

  /** The middle of a visible NPC's body, or null when they aren't on this map. */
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
    this.hunt = HuntGround.begin(this, this.grid, (object) => this.keep(object), this.pos, options);
    if (!this.hunt) return false;
    this.path = [];
    this.pending = null;
    this.life.setWildlifeShown(false);
    this.frontDirty = true;
    return true;
  }

  endHunt(): void {
    if (!this.hunt) return;
    this.hunt.end();
    this.hunt = null;
    this.life.setWildlifeShown(true);
    this.frontDirty = true;
  }

  /** The animal he would draw on now and how the stalk scores, if a tap at `client` (or no tap, for the Use key) picks it. */
  huntPick(client: { x: number; y: number } | null): { antlers: boolean; stalk: number } | null {
    const { hunt } = this;
    if (!hunt) return null;
    const animal = client ? hunt.hit(this.clientToMap(client)) : hunt.near;
    return animal ? { antlers: animal.antlers, stalk: hunt.score(animal, this.pos) } : null;
  }

  /** His share of a full walk: a creep near game, 1 with no hunt on. */
  private huntPace(): number {
    return this.hunt ? huntingPace(this.hunt.nearest(this.pos)) : 1;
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

  /** Puts the farmer straight down somewhere, so a spec needn't walk across the map first. Settles once he's there. */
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
        // The shell keys what it shows (the Far Field's HUD, the grocery's buttons) off where he is.
        this.callbacks.onPlaceEntered(area === "restaurant" && this.restaurant?.shift.venue === "bakery" ? "The Bakery" : AREA_NAMES[area]);
        resolve();
      }),
    );
  }

  /** Puts the farmer just inside the Lantern Lounge's door. */
  enterLounge(): Promise<void> {
    return this.placeFarmer("lounge", this.specs.get("lounge")!.spawn);
  }

  /** Which map place the farmer is standing in, for the map sheet's "you are here". The grocery counts
   *  as the City and the Homestead's rooms as the Homestead; the Crop Fields are its own wild ground. */
  currentPlace(): MapPlaceId {
    if (this.areaName === "city" || this.areaName === "grocery" || this.areaName === "lounge" || this.areaName === "gym" || this.areaName === "postoffice" || this.areaName === "elevator" || this.areaName === "generalstore" || this.areaName === "salebarn" || this.areaName === "restaurant") return "city";
    if (this.areaName === "roadside") return "roadside";
    if (this.areaName === "thicket") return "thicket";
    if (this.areaName === "empire") return "farfield";
    return this.onCropField(this.pos) ? "cropfields" : "farmstead";
  }

  /** Whether a Homestead map point is out in the wild land round the yard, which is what the
   *  Crop Fields are. */
  private onCropField(at: { x: number; y: number }): boolean {
    return this.areaName === "homestead" && isWildMapTile(Math.floor(at.x / SOIL_TILE), Math.floor(at.y / SOIL_TILE));
  }

  /**
   * e2e only (through the dev-only `__stackacres` handle): what the camera is
   * doing, so a spec can tell a pan from a walk and check that a pinch really
   * did settle on a whole-number zoom.
   */
  cameraState(): { zoom: number; following: boolean; centre: Point } {
    return { zoom: this.zoom, following: this.following, centre: { ...this.centre } };
  }

  /**
   * Walks him to someone who keeps a daily round: straight up to them when they are on this map,
   * or to the door of the building they are in (Ray behind his counter in the barn). Arriving
   * opens them the way a tap on them does. Null when they can't be reached from here.
   */
  walkToPerson(name: string): "here" | "inside" | null {
    if (!this.booted || this.travelling) return null;
    const node = this.npcSprites.get(name);
    let goal: Point;
    if (node?.sprite.visible) {
      goal = { x: node.sprite.x, y: node.sprite.y + 10 };
      this.pending = { kind: "npc", name, anchor: goal, face: { x: node.sprite.x, y: node.sprite.y } };
    } else {
      const pose = this.walkers.pose(name, this.routineDay(), this.routineHour(), this.reducedMotion);
      const door = pose ? this.area.exits.find((exit) => exit.to === pose.area) : undefined;
      if (!door) return null;
      goal = { x: door.x + door.w / 2, y: door.y + door.h / 2 };
      this.pending = null;
    }
    this.homeCamera();
    this.path = findPath(this.grid, this.pos, goal);
    if (this.path.length === 0) {
      if (this.pending) this.arrive();
      return node?.sprite.visible ? "here" : "inside";
    }
    this.callbacks.onViewMoved();
    this.drawMarker(goal);
    return node?.sprite.visible ? "here" : "inside";
  }

  /** e2e only: whether Earl is drawn here, where he stands, and whether he has beds to work. */
  handState(): { drawn: boolean; busy: boolean; at: Point } {
    return { drawn: this.hand.drawn, busy: this.hand.busy, at: this.hand.position };
  }

  isWalking(): boolean {
    return this.path.length > 0 || this.stickWalking;
  }

  /** e2e only: how many chunks are on the ground or flying at him. */
  chunksOut(): number {
    return this.drops.count();
  }

  /** e2e only: how a tree or boulder (by its tag, like `tree:homestead-1`) is drawn right now, or null when this map has none. */
  nodeDrawn(tag: string): "standing" | "spent" | null {
    const parts = this.propImages.filter(({ spec }) => spec.tag === tag);
    if (parts.length === 0) return null;
    return parts.some(({ stump, image }) => !stump && image.visible) ? "standing" : "spent";
  }

  /** e2e only: where one obstacle on land being cleared is standing, or null
   *  once it is down (or is not on this map). */
  landObstaclePoint(id: string): Point | null {
    const part = this.propImages.find(({ spec }) => spec.tag === `land:${id}`);
    if (!part || !part.image.visible) return null;
    return { x: part.spec.x, y: part.spec.y - 6 };
  }

  /** e2e only: where a tagged prop meets the ground and how opaque it is drawn right now, or null when this map has none. */
  propSight(tag: string): { base: Point; alpha: number } | null {
    const part = this.propImages.find(({ spec, stump }) => spec.tag === tag && !stump);
    if (!part) return null;
    return { base: { x: part.spec.x, y: part.spec.y }, alpha: part.image.alpha };
  }

  /** e2e only: whether the farmer is stopped from walking onto this map point. */
  isBlockedAt(at: Point): boolean {
    const { tile, blocked } = this.grid;
    return blocked.has(tileKey(Math.floor(at.x / tile), Math.floor(at.y / tile)));
  }

  /**
   * The grocery's staff at work and its customers shopping, drawn in the grocery room: its owner's crew at
   * the posts the floor has for them, or the crew it was built with while it isn't anyone's. The money is the
   * server's (lib/stackacres/grocery-economy.ts); this is the picture of it. Nothing is saved or paid. A new
   * game day brings a different day's shoppers. False anywhere but the grocery.
   */
  startWorksiteDemo(seed = 1): boolean {
    if (this.areaName !== "grocery") return false;
    this.stopWorksiteDemo();
    const layout = marketLayout(this.area as unknown as MarketArea);
    const startHour = this.daylight.hour();
    // The shop has been running before the farmer walks in: it is settled unseen for this long first, so the
    // shoppers who would be in at this hour already are. The site's clock is shifted so it ends on `startHour`.
    const head = GROCERY_SETTLE_MS;
    const site = new Worksite(layout, (from, to, avoid) => gridRouter(this.grid)(from, to, avoid), {
      seed,
      customerSprites: STORE_SHOPPERS,
      // Marlowe's store runs quiet and with its shelves as they are; bare shelves are the new owner's to worry about.
      tuning: this.marketForSale ? quietShop(MARKET_TUNING) : this.shelvesBare ? bareShelves(MARKET_TUNING) : MARKET_TUNING,
      // The store keeps the farm clock's hours, rushes and all: the hour it opened on, carried forward by
      // site time, so the site itself never reads the wall clock.
      hourAt: (now) => (startHour + (now - head) / STACKACRES_HOUR_MS + 24) % 24,
      // Not the whole crew all day: a few open, more come in for the rushes, one closes up (shifts.ts).
      shifts: true,
    });
    const names = this.grocery?.staff ?? STORE_STAFF.map((member) => member.name);
    for (const { name, job, post, profile } of staffAtPosts(names, layout.tills.length, layout.counters.length)) {
      site.hire(name, job, name, post, profile);
    }
    site.settle(head);
    this.worksite = new WorksiteCrew(this, site, this.area.tile, STANDING, (events) => this.onStoreEvents(events));
    // A fresh visit: nothing left over from the last, and the first announcement a little after walking in.
    this.paDelivered = false;
    this.paNextAt = this.time.now + PA_FIRST_MS[0] + Math.random() * (PA_FIRST_MS[1] - PA_FIRST_MS[0]);
    return true;
  }

  /**
   * Tapping someone starts a conversation (lib/stackacres/talk/). They open with a hello that fits, and the farmer
   * picks what to bring up on their card: how they are, what they need, the news, their story, a gift. They
   * answer from what is true in his game, and remember earlier visits. Anyone without lines written yet falls back
   * to the town-talk answers with a Next button.
   */
  private openTownChoices(name: string): boolean {
    const node = this.npcSprites.get(name);
    if (!node) return false;
    const anchor = () => (node.sprite.visible ? { x: node.sprite.x, y: node.sprite.y } : null);
    this.choicesAt = this.time.now;
    const persona = PEOPLE[name];
    if (!persona) {
      this.openTownTalkChoices(name, anchor);
      return true;
    }
    const day = this.routineDay();
    const memory = recall(this.saveKey, name, day);
    const talk = new Conversation(
      persona,
      { ...this.callbacks.talkSituation(name), hour: this.routineHour(), day, talks: memory.talks, lastDay: memory.lastDay },
      memory.seen,
      Math.random,
    );
    const show = (turn: { line: string; replies: readonly Topic[]; done: boolean }) => {
      // The idle clock starts once the line has been read, so a long line doesn't eat the time to answer.
      this.choicesAt = this.time.now + turn.line.length * 55;
      remember(this.saveKey, name, afterTalk(memory, talk.said, day));
      this.callbacks.onTownTalk({ name, text: turn.line, ms: 2200 + turn.line.length * 55 });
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
            show(talk.ask("gift"));
            this.callbacks.onGiftTo(name as NpcId);
          },
        })),
      );
    };
    show(talk.open());
    return true;
  }

  /** Opens a conversation with someone on the map, for taps the page decides how to answer (lib/stackacres/talk/). */
  startTalk(name: string): boolean {
    return this.openTownChoices(name);
  }

  /** Someone with no written lines yet: what town-talk.ts says, one answer after another. */
  private openTownTalkChoices(name: string, anchor: () => { x: number; y: number } | null): void {
    const next = (): void => {
      const answer = this.walkers.answerFarmer(name, "chat");
      this.choicesAt = this.time.now;
      if (!answer) {
        this.choices.close();
        return;
      }
      this.callbacks.onTownTalk({ name, text: answer.text, ms: 2200 + answer.text.length * 55 });
      if (answer.done) this.choices.close();
    };
    this.choices.open(name, anchor, [{ label: "Next", onPick: next }]);
    next();
  }

  /** The Supply Truck driving to, parked at, or leaving the Homestead or the Town, drawn from the farm clock. */
  private updateSupplyBus(): void {
    const phase = busPhaseAt(this.routineDay(), this.routineHour());
    const area = this.areaName === "homestead" || this.areaName === "city" ? this.areaName : "other";
    if (this.busRig.update(area, phase.kind === "here", this.routineHour(), this.time.now)) this.applyGates();
  }

  /** Tells the world whether the town's shelves are bare (the last bus left short). Takes effect the next time the grocery opens. */
  setShelvesBare(bare: boolean): void {
    this.shelvesBare = bare;
    if (this.walkers) this.walkers.shelvesBare = bare;
    if (this.areaName === "grocery") this.applyGates();
  }

  /** The choices follow their person, and go when the farmer walks off or leaves them hanging. */
  private updateTownChoices(time: number): void {
    const who = this.choices.name;
    if (!who) return;
    const node = this.npcSprites.get(who);
    const gone = !node || Math.hypot(node.sprite.x - this.pos.x, node.sprite.y - this.pos.y) > CHOICES_REACH;
    if (gone || time - this.choicesAt > CHOICES_IDLE_MS) this.choices.close();
    else this.choices.update();
  }

  /** The shop's speaker: announcements for what is happening in the shop, and the real hours. */
  private readonly storePa = new StoreAnnouncer(() => Math.random(), { opens: WORKSITE_TUNING.opens, closes: WORKSITE_TUNING.closes });
  private paNextAt = 0;
  private paCheckedAt = 0;
  private paDelivered = false;
  /** A chime has gone and its words have not yet. */
  private paPending = false;
  private lastBeepAt = 0;

  /** What the shop's sounds follow: a sale is a scanner beep, a delivery is noted for the next announcement. */
  private onStoreEvents(events: WorksiteEvent[]): void {
    const now = this.time.now;
    for (const event of events) {
      if (event.kind === "delivered") this.paDelivered = true;
      // One beep at a time: at the rush a sale lands every second or two, but never two in the same moment.
      if (event.kind === "sold" && now - this.lastBeepAt > BEEP_GAP_MS) {
        this.lastBeepAt = now;
        scannerBeepSound();
      }
    }
  }

  /** Every second or so, whether the speaker has something to say: a chime, then the words over the shop. */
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
    const timed = this.storePa.due(state);
    const line = timed?.text ?? (time >= this.paNextAt ? this.storePa.next(state) : null);
    if (!line) return;
    this.paDelivered = false;
    this.paPending = true;
    this.paNextAt = time + PA_GAP_MS[0] + Math.random() * (PA_GAP_MS[1] - PA_GAP_MS[0]);
    storeChimeSound();
    // The score drops under the chime and the words, and comes back after.
    duckStackAcresMusic(PA_WORDS_AFTER_MS + 1500 + line.length * 55, SPEAKER_DUCK.depth, SPEAKER_DUCK.backMs);
    // The words follow the chime.
    this.time.delayedCall(PA_WORDS_AFTER_MS, () => {
      this.paPending = false;
      if (this.areaName !== "grocery") return;
      timed?.confirm();
      const x = (this.area.width * this.area.tile) / 2;
      const y = this.area.tile * 3;
      this.speech.say("store-speaker", "store-speaker", line, 1500 + line.length * 55, this.time.now, () => ({ x, y }));
    });
  }

  /** Opens the grocery for the day: its staff come on and the shoppers start coming in. */
  private openGrocery(): void {
    // Every visit is its own crowd, whatever the day and however many times the page has loaded. Nothing
    // here is saved or paid, so the dice need not agree between devices or visits.
    this.startWorksiteDemo(Math.floor(Math.random() * 0x7fffffff));
  }

  /**
   * The grocery as its owner has it: its layout, drawn into the room, and its staff. A new layout rebuilds the
   * room around the farmer; new staff reopen the shop with them.
   */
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

  /** Whether Ray's letter still lies on the step by the front door. It goes once it has been read. */
  setRayLetter(shown: boolean): void {
    this.rayLetterShown = shown;
    if (this.booted) this.drawRayLetter();
  }

  private drawRayLetter(): void {
    if (this.rayLetter?.active) this.rayLetter.destroy();
    this.rayLetter = null;
    if (!this.rayLetterShown || this.areaName !== "homestead") return;
    this.rayLetter = this.keep(this.add.image(RAY_LETTER_AT.x, RAY_LETTER_AT.y, "ray-letter").setOrigin(0.5, 1).setDepth(RAY_LETTER_AT.y));
  }

  /** Whether the Market is still Marlowe's to sell. Not the same as `grocery === null`, which is also true while the player's own store is loading. */
  setMarketForSale(forSale: boolean): void {
    const changed = this.marketForSale !== forSale;
    this.marketForSale = forSale;
    this.syncMarketOwner();
    // Buying it opens the doors to the full crowd without waiting for the next visit.
    if (changed && this.booted && this.areaName === "grocery" && !this.buildMode) this.openGrocery();
  }

  /**
   * The Market's owner and his two men are in the store only while it is still his to sell and it is one of
   * his days and hours (lib/stackacres/market-deal.ts). Once the player owns it they are gone for good.
   */
  private syncMarketOwner(): void {
    if (this.areaName !== "grocery") return;
    const here = this.marketForSale && ownerIsInTown(this.routineDay(), this.routineHour());
    for (const who of MARKET_OWNER_NAMES) {
      const node = this.npcSprites.get(who);
      if (!node) continue;
      const home = MARKET_OWNER_SPOTS[who];
      // Stand on the nearest open ground to the spot, so a shopper or a shelf never pins them in a wall.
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

  /** The grocery's room with its layout in it (lib/stackacres/grocery-layout.ts). */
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

  /**
   * A fixture or piece of decor being placed in the grocery: the squares it would stand on, green where it may
   * go and red where it may not, the squares people use it from paler, the floor it needs kept open marked,
   * and the thing itself see-through over them.
   */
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

  /** The restaurant's room with its owner's furniture in it (lib/stackacres/restaurant-layout.ts). */
  private composeRestaurant(): void {
    const venue = this.restaurant?.shift.venue;
    const loaded = this.cache?.json.get(venue === "bakery" ? "look:bakery" : "area:restaurant") as AreaSpec | undefined;
    if (loaded) this.specs.set("restaurant", composeRestaurantRoom(loaded, this.restaurant?.layout ?? STARTING_RESTAURANT_LAYOUT, venue));
  }

  /**
   * The restaurant as the server last sent it. New furniture rebuilds the room around the farmer, new staff
   * bring the crew on again, and anything else is caught up with on the next sync.
   */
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

  /** Where the farm's own time in ms is read from (lib/stackacres/clock.ts), which the restaurant's shifts keep. */
  setFarmClock(source: () => number): void {
    this.farmNow = source;
  }

  /** Brings the crew on and seats whoever is eating. The walking squares are worked out here, once, not as they walk. */
  private openRestaurant(): void {
    this.closeRestaurant();
    if (!this.restaurant || this.areaName !== "restaurant") return;
    const grid = this.grid;
    const open = (t: Tile) => t.tx >= 0 && t.ty >= 0 && t.tx < grid.width && t.ty < grid.height && !grid.blocked.has(tileKey(t.tx, t.ty));
    this.restaurantFloor = new RestaurantFloor(restaurantPlan(this.restaurant.layout), this.restaurant.staff, open, gridRouter(grid));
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

  /** The plates on the tables and the pass, and the stoves that are lit. */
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

  /** A piece being placed in the restaurant: its squares green or red, the squares it is used from paler, and the piece see-through over them. */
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

  stopWorksiteDemo(): void {
    this.worksite?.destroy();
    this.worksite = null;
  }

  /** Pins the time of day to an hour (0-24) to preview dusk and night, or null for the farm clock. */
  setClock(hour: number | null): void {
    this.daylight.setOverride(hour);
    this.pinnedClock = hour === null ? null : { hour, at: Date.now() };
    this.walkers.setPinnedClock(hour === null ? null : PINNED_CLOCK_MS_PER_HOUR);
  }

  /** The hour the people on their rounds keep. A pinned clock keeps ticking for them, so a preview of
   *  dusk doesn't freeze everyone mid-stride. */
  private routineHour(): number {
    if (!this.pinnedClock) return this.daylight.hour();
    return (this.pinnedClock.hour + (Date.now() - this.pinnedClock.at) / PINNED_CLOCK_MS_PER_HOUR) % 24;
  }

  /** The farm's day number, which picks that day's variation on everyone's routine. */
  private routineDay(): number {
    return this.daySource?.() ?? 0;
  }

  /** Where the farm clock's day number is read from: the shell's `gameDayNow`. */
  setDaySource(source: () => number): void {
    this.daySource = source;
  }

  /** Where the farm clock's hour is read from: the shell's `gameHourNow`, which knows this farm's offset. */
  setClockSource(source: () => number): void {
    // The shell hands this over as soon as the game exists, before `create` has built the daylight layer.
    this.clockSource = source;
    this.daylight?.setSource(source);
  }

  /**
   * Sleep in the bed: a sleepy bubble, the view fades to black, `whileDark` runs (the shell moves the clock
   * and asks the server), and at least a short beat of dark later the room comes back up in morning light
   * with the farmer facing down. Taps, the stick and the Use key wait for the whole of it, the same way they
   * wait out a trip through a door.
   */
  async sleep(whileDark: () => Promise<void> | void): Promise<void> {
    // No fade to play (not booted, mid-door or mid-cast): the clock still moves.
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
    // Sized in the zoomed-away units like the travel veil, and oversized so a resize mid-fade stays covered.
    // Not kept: nothing that rebuilds the area should take the dark away early.
    const veil = this.add
      .rectangle(cam.width / 2, cam.height / 2, (cam.width / cam.zoom) * 3, (cam.height / cam.zoom) * 3, 0x000000)
      .setScrollFactor(0)
      .setDepth(TRAVEL_DEPTH)
      .setAlpha(0);
    try {
      await this.wait(SLEEP_BEAT_MS);
      await this.fadeVeil(veil, 1, fadeMs);
      const darkAt = performance.now();
      try {
        await whileDark();
      } finally {
        await this.wait(Math.max(0, SLEEP_DARK_MS - (performance.now() - darkAt)));
        this.daylight.resample();
        this.facing = "down";
        this.stand();
        await this.fadeVeil(veil, 0, fadeMs);
      }
    } finally {
      veil.destroy();
      this.travelling = false;
      this.callbacks.onInputLocked(false);
    }
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      if (ms <= 0) resolve();
      else this.time.delayedCall(ms, resolve);
    });
  }

  private fadeVeil(veil: Phaser.GameObjects.Rectangle, to: number, ms: number): Promise<void> {
    return new Promise((resolve) => {
      this.tweens.add({ targets: veil, alpha: to, duration: ms, ease: "Sine.easeInOut", onComplete: () => resolve() });
    });
  }

  /** Cloud shadows drifting over the map. Off by default until Kayo has seen them. */
  setCloudShadows(on: boolean): void {
    this.life.setClouds(on);
  }

  private marker: Phaser.GameObjects.Graphics | null = null;
  /** Where the mouse rests over the map, in client pixels. Null for touch and off the map. */
  private hover: Point | null = null;
  private hoverMarkAt = 0;
  /** The tap being acted on came from a mouse, so a tool picked by hand is the one it uses. */
  private mouseTap = false;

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
