import type { HomesteadShot } from "@/lib/stackacres/arrival-timing";
import type { HouseItemKind, HousePlacement } from "@/lib/stackacres/house-layout";
import type { CastSide } from "@/lib/stackacres-td/fishing-cast";
import type { Angler, FeedingSpot, FishingBank } from "@/lib/stackacres/fishing-trips";
import type { FishingRun } from "@/lib/stackacres/fishing-score";
import type { FishingGear } from "@/lib/stackacres/toolbelt";
import type { Arrow, HuntPick, ShotResult } from "@/lib/stackacres/hunt-shot";
import type { Miss } from "@/lib/stackacres/hunt-words";
import type { AimCue } from "../stackacres-td/hunt-aim-scene";
import type { StalkSound } from "../stackacres-td/hunt-ground";
import type { HerdMove } from "@/lib/stackacres/herd-settle";
import type { Coat } from "@/lib/stackacres/bloodlines";
import type { TalkSituation } from "@/lib/stackacres/talk/types";
import type { FencePiece } from "@/lib/stackacres/fences";
import type { NpcId } from "@/lib/stackacres/friendship";
import type { GymStationId } from "@/lib/stackacres/fitness";
import type { InstitutionId } from "@/lib/stackacres/institutions";
import type { RevivalStages } from "@/lib/stackacres/revival";
import type { PathKind, PathPiece } from "@/lib/stackacres/cobblestone";
import type { Sprinkler, SprinklerKind } from "@/lib/stackacres/sprinklers";
import type { GuardDog } from "@/lib/stackacres/guard-dog";
import type { SmartIcon, SmartWorldTarget } from "@/lib/stackacres/smart-action";
import type { Acre } from "@/lib/stackacres/acres";
import type { GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import type { EmpireBuildingKind, PlacedEmpireBuilding, Tile } from "@/lib/stackacres/empire-buildings";
import type { GroceryItemKind, GroceryPlacement } from "@/lib/stackacres/grocery-layout";
import type { RestaurantState } from "@/lib/stackacres/restaurant";
import type { CookStep } from "@/lib/stackacres/restaurant-cooking";
import type { RestaurantItemKind } from "@/lib/stackacres/restaurant-layout";
import type { Ref } from "react";
import type { StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import type { MapPin } from "@/lib/stackacres/map-layout";
import type { TownBuyerId } from "@/lib/stackacres/town-buyers";
import type { ZoneId } from "@/lib/stackacres/zones";
import type { StackAcresStock } from "@/lib/stackacres/catalogue";
import type { FishSpecies, FishingDepth, FishingWater } from "@/lib/stackacres/fishing";
import type { WoodsEncounter } from "@/lib/stackacres/deep-woods";
import type { HuntingWeapon, QuarrySpecies } from "@/lib/stackacres/hunting";
import type { WorldPoint } from "@/lib/stackacres/world";
import type { SoilTile } from "@/lib/stackacres/soil";
import type { WoodNodeSnapshot } from "@/lib/stackacres/wood";
import type { StoneNodeSnapshot } from "@/lib/stackacres/stone-nodes";
import type { ForageNodeSnapshot } from "@/lib/stackacres/forage";
import type { LandObstacleSnapshot } from "@/lib/stackacres/land-clearing";
import type { Facing } from "@/lib/stackacres/hoes";

export interface StackAcresSceneUnit {
  id: string;
  stock: StackAcresStock;
  state: "working" | "hungry" | "dry" | "ready" | "mucked";
  progress: number | null;
  /** The crop's planting slot. Null for livestock, a Greenhouse crop, or one sown before soil tiers, which scatters
   *  off the beds. */
  soilSlot?: number | null;
  housedIn?: "greenhouse" | null;
  mapTx?: number | null;
  mapTy?: number | null;
  away?: "wandered" | "predator" | null;
  /** Livestock: looked in on today, and how many days running (lib/stackacres/barn.ts). They only change how the
   *  animal behaves on the map. Absent reads as looked after, by nobody in particular. */
  tended?: boolean;
  trust?: number;
  /** Livestock: how much of its full size it has, 0 to 1, and its coat (lib/stackacres/bloodlines.ts). Absent is grown and plain. */
  grown?: number;
  coat?: Coat;
  /** Livestock: the mother of one still growing up. */
  mother?: string;
  /** Livestock: what it is called, shown over it when the farmer is beside it. */
  name?: string;
}

export interface TapPoint {
  x: number;
  y: number;
}

export type PlacementVerdict = "place" | "pickup" | "no";

/** A tile in hand. The world shows it on the square aimed at, green where it can go and red where it can't. */
export interface PlacementPreview {
  readonly kind: PathKind;
  judge(tile: { tx: number; ty: number } | null): PlacementVerdict;
}

export interface UseSquare {
  tile: { tx: number; ty: number } | null;
  unitId: string | null;
  at: TapPoint;
  stroke: boolean;
  picked?: boolean;
  /** Set when the tap was well out of reach and he walked to it. */
  walked?: boolean;
  facing?: Facing;
  row?: boolean;
  world?: SmartWorldTarget | null;
}

export interface FrontProbe {
  square: UseSquare;
  world: SmartWorldTarget | null;
}

/** What a cast went into, said by the map when the float lands. */
export interface CastOut {
  readonly side: CastSide;
  readonly directions: CastSide[];
  readonly bank: FishingBank;
  readonly day: number;
  readonly rain: boolean;
  readonly spot: FeedingSpot;
  readonly legend: boolean;
  readonly depth: FishingDepth;
  readonly gear: FishingGear;
  readonly water: FishingWater;
  /** The farm clock's hour, 0 to 24. */
  readonly hour: number;
  /** The power bar the cast was thrown on, 0 to 1: how far out it landed. */
  readonly power: number;
}

/**
 * One fishing fight, as the shell asks for it.
 *
 * `species` is the fish the server says is on the line (`/api/stackacres/bite`), so the one
 * the player fights is the one `catch-fish` hands over.
 */
interface FishingGaugeRequest {
  readonly legend?: boolean;
  readonly precision?: boolean;
  readonly heirloom?: boolean;
  readonly gear: FishingGear;
  readonly species: FishSpecies;
  readonly water: FishingWater;
  readonly hour: number;
  /** Whether the farmer has landed one of these before. If not, the fight doesn't name it. */
  readonly known: boolean;
  readonly firstFish?: boolean;
  readonly raining: boolean;
  /** The farmer's Fishing level, which lengthens the net a little. */
  readonly fishingLevel?: number;
  readonly onLanded?: (accuracy: number) => void;
  readonly onEscaped?: () => void;
  readonly onClosed?: () => void;
}

/** What has happened up close: a shot went by, or it is over. */
export type HuntCue = AimCue;

/**
 * One hunt, played on the open map and then up close, as the shell asks for it.
 *
 * Everything here is what the SERVER turned up (`start-hunt`): whose trail it
 * is, the seed the shot is played on, the Hunting level. The map draws and plays
 * it and reports only what the player did. It decides nothing: whether an arrow
 * landed, and what it brings home, is replayed server-side in `take-shot`.
 */
export interface HuntRequest {
  readonly species: QuarrySpecies;
  readonly encounter?: WoodsEncounter;
  readonly weapon: HuntingWeapon;
  readonly level: number;
  readonly assist: boolean;
  readonly seed: number;
  /** A free round at the shot alone, with no stalk and nothing hunted. */
  readonly practice?: boolean;
  readonly practiceSetup?: Omit<HuntPick, "young">;
  readonly onCue?: (cue: HuntCue, miss: Miss | null) => void;
  /** He settled to aim: the map has given way to the shot. */
  readonly onAim?: (pick: HuntPick) => void;
  readonly onSound?: (sound: "whistle" | "draw" | "loose" | "hit" | "miss" | StalkSound) => void;
  /** He lowered the rifle without firing and is back on the stalk. */
  readonly onBack?: () => void;
  /** The arrows are spent, or one landed. */
  readonly onShot?: (shot: HuntPick & { arrows: Arrow[]; result: ShotResult }) => void;
  /** They got away before an arrow was loosed, or he gave up. */
  readonly onLost?: (why: "gone" | "charged" | "left" | "nowhere") => void;
  /** It is all off the screen. */
  readonly onClosed?: () => void;
}

type FishingCastOutcome = "landed" | "escaped";

/** The fish a landed cast gave, as the server settled it. */
export interface RevealedFish {
  readonly species: FishSpecies;
  /** He is holding it up: the moment for the catch card. */
  readonly onShown?: () => void;
  /** He has put it away, or the catch was cut short. */
  readonly onDone?: () => void;
}


export type FarmerAction = "water" | "harvest" | "hoe" | "plant" | "fence";

export type EmoteTarget = "farmer" | "ray" | NpcId;
export type EmoteKind = "heart" | "exclaim" | "question" | "note" | "sleep" | "sweat" | "sparkle";

export interface StackAcresWorldApi {
  setHomecoming: (shot: HomesteadShot | null) => void;
  mapPin: () => MapPin | null;
  farmerTile: () => Tile | null;
  /** Walks him out of a building into the yard. Where he will stand, or null if he cannot go. */
  stepOutside: () => Tile | null;
  enterLounge: () => Promise<void>;
  enterKitchen: (state: RestaurantState) => void;
  popUnit: (unitId: string) => void;
  pullCrop: (unitId: string) => void;
  celebrateCascade: (unitIds: string[]) => void;
  /** `multiplier` is the total payout multiple (`1 + critBonus`), not the bonus alone. */
  celebrateCrit: (unitId: string, multiplier: number) => void;
  startTalk: (name: string) => boolean;
  handChores: (jobs: { unitId: string; slot?: number; kind: "water" | "harvest" }[]) => void;
  farmerAction: (action: FarmerAction, impact?: TapPoint) => void;
  useFront: () => void;
  rowImpact: (tiles: readonly { tx: number; ty: number }[], kind: "hoe" | "plant" | "water") => void;
  setFarmerSheet: (image: HTMLImageElement | null) => void;
  emote: (who: EmoteTarget, kind: EmoteKind) => void;
  gymSession: (station: GymStationId) => void;
  swingHit: (tag: string, left: number, total: number, item: "wood" | "stone") => void;
  /** Exactly one of `onLanded`/`onEscaped` fires, then `onClosed`. With no map, `onClosed` fires alone. */
  startFishingGauge: (request: FishingGaugeRequest) => void;
  /**
   * Starts a hunt: the stalk on this map (lib/stackacres/hunt-band.ts), then the
   * shot up close (lib/stackacres/hunt-shot.ts). Exactly one of `onShot` and
   * `onLost` fires, always followed by `onClosed`.
   */
  startHunt: (request: HuntRequest) => void;
  /**
   * Rounding up the herd on foot (lib/stackacres/herd-mind.ts). Starts moving every animal set down on the map
   * he is on and answers how many that is; the bell calls the ones that trust him; `settleMoves` reads the free
   * square nearest each one, for `settle-herd`; ending it lets go, and sends anyone not settled back.
   */
  startRoundUp: () => number;
  ringBell: () => void;
  /** How many of them are bunched together, of how many are being moved. */
  roundUpCount: () => { together: number; total: number };
  settleMoves: () => HerdMove[];
  endRoundUp: (settled: readonly string[]) => void;
  /** An animal hops, with a heart when it was looked after. */
  animalReact: (unitId: string, cue: "love" | null) => void;
  endHunt: () => void;
  /** Escaped takes the cast's input lock off; landed keeps it until `revealCatch`. */
  endFishingCast: (outcome: FishingCastOutcome) => void;
  castAgain: () => void;
  /** A cast at a legend that came down wide of it. Costs nothing, and the card offers the same water again. */
  missLegend: (gear: FishingGear) => void;
  dismissCatch: () => void;
  /** A landed fish jumping into his hands. Null brings the line in empty and gives him his controls back. */
  revealCatch: (fish: RevealedFish | null) => void;
  floatAt: (at: TapPoint, text: string, tone: "gain" | "deny" | "hint") => void;
  sleep: (whileDark: () => Promise<void> | void) => Promise<void>;
}

export interface BuildGhost {
  movingId: string | null;
  kind: EmpireBuildingKind;
  tx: number;
  ty: number;
  ok: boolean;
}

export interface GreenhouseGhost extends GreenhouseSite {
  ok: boolean;
}

export interface GroceryGhost {
  kind: GroceryItemKind;
  tx: number;
  ty: number;
  ok: boolean;
}

export interface GroceryScene {
  layout: readonly GroceryPlacement[];
  staff: readonly string[];
  /** What the tills have taken since they were emptied, for the owner's welcome. */
  takings?: number;
}

export interface RestaurantGhost {
  id: string;
  kind: RestaurantItemKind;
  tx: number;
  ty: number;
  ok: boolean;
}

export interface HouseGhost {
  id: string;
  kind: HouseItemKind;
  tx: number;
  ty: number;
  ok: boolean;
}

export type RestaurantTap = "bakery" | "desk" | "fridge" | CookStep | { seat: string };

export interface TownTalk {
  name: string;
  text: string;
  ms: number;
}

export interface TownTalkChoices {
  name: string;
  choices: readonly { label: string; pick: () => void }[];
}

/** What the map tells the farm screen. The Phaser scene takes the same callbacks, so they are declared once. */
export interface StackAcresWorldCallbacks {
  /** `pieceId` is the building or yard piece drawn under the tap, whose picture can hang over other squares. */
  onBuildTap: (tile: Tile, pieceId?: string | null) => void;
  onJobBoardTap: () => void;
  onStoreDeskTap: (tab: "till" | "stock") => void;
  onStaffTap: (name: string, at: TapPoint) => void;
  onRestaurantTap: (what: RestaurantTap) => void;
  onLoungeDoorTap: () => void;
  onLoungeCardTableTap: () => void;
  onReady: () => void;
  /** The map or its code never arrived, so there is nothing to show. */
  onLoadFailed: () => void;
  onFront: (probe: FrontProbe | null) => void;
  onNearWater: (near: boolean) => void;
  onUseSquare: (square: UseSquare) => void;
  onCancel: () => void;
  onUseCharge: (square: UseSquare | null) => void;
  onGroundTap: (zone: ZoneId, at: TapPoint, world: WorldPoint) => void;
  onBarnTap: () => void;
  onSeedSellerTap: () => void;
  onTownBuyerTap: (buyer: TownBuyerId) => void;
  onMarketOwnerTap: () => void;
  onTownTalk: (talk: TownTalk) => void;
  /** Someone in town has said something and this device has remembered it. */
  onTalkRemembered: () => void;
  /** The gift card is open, so nobody else should call out over it. */
  giving: () => boolean;
  onTownChoices: (open: TownTalkChoices | null) => void;
  onHomeTap?: (home: import("@/lib/stackacres/housing").CityHome) => void;
  onRevivalTap: (institution: InstitutionId) => void;
  onGymTap: (station: GymStationId, at: TapPoint) => void;
  onGiftTo: (npc: NpcId, line?: string) => void;
  talkSituation: (npc: string) => TalkSituation;
  storyChapters: (npc: string) => number;
  /** Which friend walks out to the farm on this farm day, if any. */
  visitorOn: (day: number) => string | null;
  onStoryHeard: (npc: NpcId, chapter: number) => void;
  onSupplyBusTap: (area: "homestead" | "city", at: TapPoint) => void;
  onSignpostTap: (postOffice?: boolean) => void;
  onRayLetterTap: () => void;
  onWorkshopTap: () => void;
  onWellTap: (at: TapPoint) => void;
  onOldCoopTap: (at: TapPoint) => void;
  /** The spot of an animal that ran off in the night. */
  onAwaySpotTap: (unitId: string) => void;
  /** Called on the bite, not on the tap on the dock. */
  onDockTap: (at: TapPoint, cast: CastOut) => void;
  /** The float has landed and nothing has bitten yet: the cue to ask the server what is down there. */
  onCastOut: (cast: CastOut) => void;
  /** A finger landed on one of the Homestead's own choppable trees (see
   *  lib/stackacres/tree-nodes.ts's `WOOD_NODE_IDS` and area.json's own
   *  `tag: "tree:<id>"` props). `nodeId` is that id, unvalidated here --
   *  the shell is what knows the real catalogue. */
  onTreeTap: (nodeId: string, at: TapPoint) => void;
  /** Asked before the swing. False once the shell has said why. */
  maySwing: (at: TapPoint) => boolean;
  onStoneTap: (nodeId: string, at: TapPoint) => void;
  onForageTap: (nodeId: string, at: TapPoint) => void;
  onLandTap: (obstacleId: string, at: TapPoint) => void;
  onGreenhouseTap: () => void;
  onRayTap: (at: TapPoint) => void;
  onFireTap: (id: string) => void;
  onHouseTap: (at: TapPoint) => void;
  onBedTap: (at: TapPoint) => void;
  onMirrorTap: () => void;
  onViewMoved: () => void;
  onPlaceEntered: (name: string) => void;
}

export interface StackAcresWorldProps extends StackAcresWorldCallbacks {
  getSaveKey: () => string | null;
  units: StackAcresUnitSnapshot[];
  woodNodes: readonly WoodNodeSnapshot[];
  stoneNodes: readonly StoneNodeSnapshot[];
  forageNodes: readonly ForageNodeSnapshot[];
  landObstacles: readonly LandObstacleSnapshot[];
  fences: readonly FencePiece[];
  sprinklers: readonly Sprinkler[];
  paths: readonly PathPiece[];
  guardDogs: readonly GuardDog[];
  ownsCat?: boolean;
  empireBuildings: readonly PlacedEmpireBuilding[];
  buildMode: boolean;
  buildGhost: BuildGhost | null;
  grocery: GroceryScene | null;
  groceryGhost: GroceryGhost | null;
  restaurant: RestaurantState | null;
  restaurantGhost: RestaurantGhost | null;
  house: readonly HousePlacement[];
  houseGhost: HouseGhost | null;
  marketForSale: boolean;
  rayLetter: boolean;
  /** The building in town where the player's next step is, "home", or the player's own Workshop. The way there is pointed out in every area between. */
  townGoal: string | null;
  boothBuilt: boolean;
  shelvesBare: boolean;
  millRunning: boolean;
  rainy: boolean;
  rainyDays: readonly number[];
  /** What the forecast calls today and the season, as one word such as `storm:2` (see `lib/stackacres-td/sky.ts`).
   *  Only for how the day looks and sounds. Left out, it is a fair spring day. */
  sky?: string;
  handHired: boolean;
  greenhouse: GreenhouseSite | null;
  greenhouseGhost: GreenhouseGhost | null;
  offeredAcre: Acre | null;
  celebrate: { unitId: string } | null;
  useKeyLabel: string;
  useKeyWord: string;
  useKeyIcon: SmartIcon | null;
  useKeyIdle: boolean;
  smartLit: boolean;
  fishingRun: FishingRun;
  angler: Angler;
  baitHeld: number;
  baitOn: boolean;
  onToggleBait: () => void;
  fishingGear: FishingGear | null;
  onPickGear: (gear: FishingGear) => void;
  onToolKey: (slot: number) => void;
  /** A controller's bumpers: the next or the last of the four everyday tools. */
  onToolStep: (way: -1 | 1) => void;
  hoeChargeable: boolean;
  workPreview: readonly { tx: number; ty: number }[];
  sprinklerPreview: SprinklerKind | null;
  placement: PlacementPreview | null;
  revival: RevivalStages;
  cityHomes?: readonly import("@/lib/stackacres/housing").CityHome[];
  clockHour: () => number;
  clockDay: () => number;
  farmNow: () => number;
  ownsBinoculars: boolean;
  woodsWeapon?: HuntingWeapon;
  onWoodsAim: (encounter: WoodsEncounter) => Promise<void>;
  soilTiles: readonly SoilTile[];
  api: Ref<StackAcresWorldApi | null>;
}
