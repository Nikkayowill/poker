import type { TalkSituation } from "@/lib/stackacres/talk/types";
import type { FencePiece } from "@/lib/stackacres/fences";
import type { NpcId } from "@/lib/stackacres/friendship";
import type { GymStationId } from "@/lib/stackacres/fitness";
import type { InstitutionId } from "@/lib/stackacres/institutions";
import type { RevivalStages } from "@/lib/stackacres/revival";
import type { PathPiece } from "@/lib/stackacres/cobblestone";
import type { Sprinkler, SprinklerKind } from "@/lib/stackacres/sprinklers";
import type { GuardDog } from "@/lib/stackacres/guard-dog";
import type { SmartIcon, SmartWorldTarget } from "@/lib/stackacres/smart-action";
import type { GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import type { EmpireBuildingKind, PlacedEmpireBuilding, Tile } from "@/lib/stackacres/empire-buildings";
import type { GroceryItemKind, GroceryPlacement } from "@/lib/stackacres/grocery-layout";
import type { RestaurantState } from "@/lib/stackacres/restaurant";
import type { CookStep } from "@/lib/stackacres/restaurant-cooking";
import type { RestaurantItemKind } from "@/lib/stackacres/restaurant-layout";
import type { Ref } from "react";
import type { StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import type { HiddenZoneId } from "@/lib/stackacres/secrets";
import type { MapPin } from "@/lib/stackacres/map-layout";
import type { TownBuyerId } from "@/lib/stackacres/town-buyers";
import type { QuestPlaceId } from "@/lib/stackacres/story/places";
import type { ZoneId } from "@/lib/stackacres/zones";
import type { StackAcresStock } from "@/lib/stackacres/catalogue";
import type { TravelerId } from "@/lib/stackacres/story/travelers";
import type { FishSpecies } from "@/lib/stackacres/fishing";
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
  seed: boolean;
  mapTx?: number | null;
  mapTy?: number | null;
  away?: "wandered" | "predator" | null;
}

export interface TapPoint {
  x: number;
  y: number;
}

export interface UseSquare {
  tile: { tx: number; ty: number } | null;
  unitId: string | null;
  at: TapPoint;
  stroke: boolean;
  picked?: boolean;
  facing?: Facing;
  bare?: boolean;
  row?: boolean;
  world?: SmartWorldTarget | null;
}

export interface FrontProbe {
  square: UseSquare;
  world: SmartWorldTarget | null;
}

export interface FishingGaugeRequest {
  readonly species: FishSpecies;
  readonly title?: string;
  readonly landedHint?: string;
  readonly fishingLevel?: number;
  readonly onLanded?: () => void;
  readonly onEscaped?: () => void;
  readonly onClosed?: () => void;
}

/** The server replays the timing and decides. */
export interface HuntShotReport {
  readonly releaseMs: number;
  readonly holdStartMs: number | null;
  readonly zone: "prime" | "clean" | "early" | "late";
}

export interface HuntScopeRequest {
  readonly species: QuarrySpecies;
  readonly weapon: HuntingWeapon;
  readonly level: number;
  readonly assist: boolean;
  readonly seed: number;
  readonly onShot?: (report: HuntShotReport) => void;
  readonly onLost?: () => void;
  readonly onClosed?: () => void;
}

export type FishingCastOutcome = "landed" | "escaped";

export interface RevealedFish {
  readonly species: FishSpecies;
  readonly noun: string;
}

export type TravelerUnlocks = Readonly<Record<TravelerId, boolean>>;

export type FarmerAction = "water" | "harvest" | "hoe" | "plant" | "fence";

export type EmoteTarget = "farmer" | "ray" | TravelerId | NpcId;
export type EmoteKind = "heart" | "exclaim" | "question" | "note" | "sleep" | "sweat" | "sparkle";

export interface StackAcresWorldApi {
  mapPin: () => MapPin | null;
  farmerTile: () => Tile | null;
  enterLounge: () => Promise<void>;
  enterKitchen: (state: RestaurantState) => void;
  popUnit: (unitId: string) => void;
  pullCrop: (unitId: string) => void;
  celebrateCascade: (unitIds: string[]) => void;
  /** `multiplier` is the total payout multiple (`1 + critBonus`), not the bonus alone. */
  celebrateCrit: (unitId: string, multiplier: number) => void;
  startTalk: (name: string) => boolean;
  handChores: (jobs: { unitId: string; kind: "water" | "harvest" }[]) => void;
  farmerAction: (action: FarmerAction, impact?: TapPoint) => void;
  useFront: () => void;
  rowImpact: (tiles: readonly { tx: number; ty: number }[], kind: "hoe" | "plant" | "water") => void;
  setFarmerSheet: (image: HTMLImageElement | null) => void;
  emote: (who: EmoteTarget, kind: EmoteKind) => void;
  gymSession: (station: GymStationId) => void;
  swingHit: (tag: string, left: number, total: number, item: "wood" | "stone") => void;
  /** Exactly one of `onLanded`/`onEscaped` fires, then `onClosed`. With no map, `onClosed` fires alone. */
  startFishingGauge: (request: FishingGaugeRequest) => void;
  /** Exactly one of `onShot`/`onLost` fires, then `onClosed`. With no map, `onClosed` fires alone. */
  startHuntScope: (request: HuntScopeRequest) => void;
  endHunt: () => void;
  /** Escaped takes the cast's input lock off; landed keeps it until `revealCatch`. */
  endFishingCast: (outcome: FishingCastOutcome) => void;
  revealCatch: (fish: RevealedFish | null) => void;
  floatAt: (at: TapPoint, text: string, tone: "gain" | "deny" | "hint") => void;
  setTravelerUnlocks: (unlocked: TravelerUnlocks) => void;
  sleep: (whileDark: () => Promise<void> | void) => Promise<void>;
}

export interface BuildGhost {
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
}

export interface RestaurantGhost {
  id: string;
  kind: RestaurantItemKind;
  tx: number;
  ty: number;
  ok: boolean;
}

export type RestaurantTap = "bakery" | "sign" | "desk" | "fridge" | CookStep | { seat: string };

export interface TownTalk {
  name: string;
  text: string;
  ms: number;
}

export interface TownTalkChoices {
  name: string;
  choices: readonly { label: string; pick: () => void }[];
}

export interface StackAcresWorldProps {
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
  onBuildTap: (tile: Tile) => void;
  grocery: GroceryScene | null;
  groceryGhost: GroceryGhost | null;
  onJobBoardTap: () => void;
  onStoreDeskTap: () => void;
  onStaffTap: (name: string, at: TapPoint) => void;
  restaurant: RestaurantState | null;
  restaurantGhost: RestaurantGhost | null;
  onRestaurantTap: (what: RestaurantTap) => void;
  onLoungeDoorTap: () => void;
  onLoungeCardTableTap: () => void;
  marketForSale: boolean;
  rayLetter: boolean;
  shelvesBare: boolean;
  millRunning: boolean;
  rainy: boolean;
  rainyDays: readonly number[];
  handHired: boolean;
  greenhouse: GreenhouseSite | null;
  greenhouseGhost: GreenhouseGhost | null;
  celebrate: { unitId: string; nonce: number } | null;
  onReady: () => void;
  useKeyLabel: string;
  useKeyWord: string;
  useKeyIcon: SmartIcon | null;
  useKeyIdle: boolean;
  onFront: (probe: FrontProbe | null) => void;
  smartLit: boolean;
  rodHeld: boolean;
  onNearWater: (near: boolean) => void;
  onUseSquare: (square: UseSquare) => void;
  onToolKey: (slot: number) => void;
  onCancel: () => void;
  onUseCharge: (square: UseSquare | null) => void;
  hoeChargeable: boolean;
  workPreview: readonly { tx: number; ty: number }[];
  sprinklerPreview: SprinklerKind | null;
  onGroundTap: (zone: ZoneId, at: TapPoint, world: WorldPoint) => void;
  onBarnTap: () => void;
  onSeedSellerTap: () => void;
  onTownBuyerTap: (buyer: TownBuyerId) => void;
  onMarketOwnerTap: () => void;
  onTownTalk: (talk: TownTalk) => void;
  onTownChoices: (open: TownTalkChoices | null) => void;
  revival: RevivalStages;
  onHomeTap?: (home: import("@/lib/stackacres/housing").CityHome) => void;
  onRevivalTap: (institution: InstitutionId) => void;
  onGymTap: (station: GymStationId, at: TapPoint) => void;
  onGiftTo: (npc: NpcId) => void;
  talkSituation: (npc: string) => TalkSituation;
  onSupplyBusTap: (area: "homestead" | "city") => void;
  onSignpostTap: () => void;
  onRayLetterTap: () => void;
  onWorkshopTap: () => void;
  onWellTap: (at: TapPoint) => void;
  /** Called on the bite, not on the tap on the dock. `castPower` is 0 to 1. */
  onDockTap: (at: TapPoint, castPower: number) => void;
  onThicketTap: (at: TapPoint) => void;
  onTreeTap: (nodeId: string, at: TapPoint) => void;
  /** Asked before the swing. False once the shell has said why. */
  maySwing: (at: TapPoint) => boolean;
  onStoneTap: (nodeId: string, at: TapPoint) => void;
  onForageTap: (nodeId: string, at: TapPoint) => void;
  onLandTap: (obstacleId: string, at: TapPoint) => void;
  onGreenhouseTap: () => void;
  onRayTap: (at: TapPoint) => void;
  onHouseTap: (at: TapPoint) => void;
  onBedTap: (at: TapPoint) => void;
  clockHour: () => number;
  clockDay: () => number;
  farmNow: () => number;
  onMirrorTap: () => void;
  onTravelerTap: (traveler: TravelerId, at: TapPoint) => void;
  onSecretZoneTap: (zoneId: HiddenZoneId, at: TapPoint) => void;
  onQuestPlaceTap: (placeId: QuestPlaceId, at: TapPoint) => void;
  onViewMoved: () => void;
  onPlaceEntered: (name: string) => void;
  soilTiles: readonly SoilTile[];
  api: Ref<StackAcresWorldApi | null>;
}
