/** What the farm API answers, how an answer becomes the screen's fields, and the copy kept for playing offline. */

import type { StackAcresContractRow } from "@/lib/stackacres/contracts";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";
import type { MachineView } from "@/lib/stackacres/optimistic-actions";
import type { StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import type { PlayerProfile } from "@/lib/profile/types";
import type { StackAcresEnergyAnchor } from "@/lib/stackacres/energy";
import type { EmpireSnapshot } from "@/lib/stackacres/empire-buildings";
import type { GroceryView } from "@/lib/stackacres/grocery";
import type { LoungeView } from "@/lib/stackacres/lounge";
import type { HousePlacement } from "@/lib/stackacres/house-layout";
import type { RestaurantView } from "@/lib/stackacres/restaurant";
import type { StackAcresShipment } from "@/lib/stackacres/sale-barn";
import type { SeedStock, StackAcresStock } from "@/lib/stackacres/catalogue";
import type { SectorId } from "@/lib/stackacres/sectors";
import type { StackAcresUpkeepState } from "@/lib/stackacres/upkeep";
import { type StackAcresToolTier, toStackAcresToolTier } from "@/lib/stackacres/equipment";
import type { AxeLevel } from "@/lib/stackacres/axe";
import { ownedStackAcresCutters, type StackAcresBuyableCutter, type StackAcresCutter } from "@/lib/stackacres/cutters";
import type { StackAcresBuyableEquipment, StackAcresEquipment } from "@/lib/stackacres/hoes";
import type { HiredHandChores, HiredHandView } from "@/lib/stackacres/hired-hand";
import type { SkillXp } from "@/lib/stackacres/skills";
import type { FishLog } from "@/lib/stackacres/fish-log";
import type { MachineItemId } from "@/lib/stackacres/machine-items";
import type { StackAcresMachineSnapshot } from "@/lib/stackacres/machines";
import type { CommunitySupply } from "@/lib/stackacres/institutions";
import type { RepairedDaysAgo, RevivalStages } from "@/lib/stackacres/revival";
import type { CityHome } from "@/lib/stackacres/housing";
import type { ProcessedBatch, WorkSummary } from "./WorkshopModal";
import type { ChapterGoal } from "@/lib/stackacres/chapters";
import type { LandedFish } from "./stackacres-catch-card";
import type { HerdBook } from "@/lib/stackacres/bloodlines";
import type { HuntStarted, HuntView, ShotOutcome } from "@/lib/stackacres/hunt-types";
import type { HuntingWeapon } from "@/lib/stackacres/hunting";
import type { WoodNodeSnapshot } from "@/lib/stackacres/wood";
import type { GymStationId } from "@/lib/stackacres/fitness";
import type { ClearingGround, LandObstacleSnapshot } from "@/lib/stackacres/land-clearing";
import type { StoneNodeSnapshot } from "@/lib/stackacres/stone-nodes";
import type { ForageNodeSnapshot } from "@/lib/stackacres/forage";
import type { FencePiece } from "@/lib/stackacres/fences";
import type { Sprinkler } from "@/lib/stackacres/sprinklers";
import { withPathKinds, type PathPiece } from "@/lib/stackacres/cobblestone";
import type { StackAcresAcresView } from "@/lib/stackacres/acres";
import type { GuardDog } from "@/lib/stackacres/guard-dog";
import type { GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import type { SoilTile } from "@/lib/stackacres/soil";
import type { GiftOutcome, KeepsakeId, NpcId, StackAcresFriendshipView } from "@/lib/stackacres/friendship";
import type { FarmBoardView } from "@/lib/stackacres/farm-board";
import type { StackAcresSupplyBusView } from "@/lib/stackacres/supply-bus";
import { STACKACRES_OFFLINE_CACHE_PREFIX } from "@/lib/stackacres/save-visit";
import type { FarmFields } from "@/lib/stackacres/pending-guesses";

export interface FarmProcessing {
  contract: StackAcresContractRow | null;
  inventory: StackAcresInventory;
  machines: MachineView[];
}

export interface StackAcresResponse {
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
  house?: HousePlacement[];
  restaurantPaid?: number;
  loungePaid?: number;
  shipped?: StackAcresShipment;
  capacity: Partial<Record<StackAcresStock, number>>;
  sectors: SectorId[];
  upkeep: StackAcresUpkeepState;
  tool?: StackAcresToolTier;
  axe?: AxeLevel;
  cutters?: StackAcresCutter[];
  boughtCutter?: StackAcresBuyableCutter;
  equipment?: StackAcresEquipment[];
  lunch?: import("@/lib/stackacres/lunch").LunchItem[];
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
  machines?: (StackAcresMachineSnapshot & { canStart: boolean })[];
  inventory?: StackAcresInventory;
  contract?: StackAcresContractRow | null;
  community?: CommunitySupply;
  revival?: RevivalStages;
  repairedDaysAgo?: RepairedDaysAgo;
  cityHomes?: CityHome[];
  homesElsewhere?: number;
  cropSales?: import("@/lib/stackacres/crop-pay").CropSales;
  rentDueMs?: number | null;
  rentPaid?: number;
  influence?: number;
  contractReward?: { gold: number; influence: number; upkeep?: number };
  work?: WorkSummary & { goal?: ChapterGoal };
  processed?: ProcessedBatch & { goal?: ChapterGoal };
  sold?: { item: MachineItemId; quantity: number; gold: number; net: number };
  fishCaught?: LandedFish;
  fed?: { toast: string };
  /** Only on `run-silo`: what it did while they were out, and what it was short of. */
  silo?: { line: string | null };
  cared?: { gift: { line: string } | null };
  /** Names, ages and bloodlines (lib/stackacres/bloodlines.ts). Null with no book to read; absent on a predicted patch. */
  herd?: HerdBook | null;
  /** Only on `pair-animals` and `welcome-young`: who was paired, and who arrived. */
  paired?: { names: [string, string]; days: number };
  born?: { unitId: string; parentId: string };
  /** Only on `enter-fair`: how the entry placed. */
  shown?: { name: string; place: number };
  /** Set by a `settle-herd` response: who was settled, and how many of them that was today's visit for. */
  herdSettled?: { unitIds: string[]; tended: number; gift: { servings: number; line: string } | null };
  hunt?: HuntView;
  huntStarted?: HuntStarted;
  shot?: ShotOutcome;
  boughtTag?: true;
  boughtWeapon?: HuntingWeapon;
  woodNodes?: WoodNodeSnapshot[];
  woodChopped?: { felled: boolean } | null;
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
  greenhouse?: GreenhouseSite | null;
  cropFieldsUnlocked?: boolean;
  openingSeen?: boolean;
  rayHen?: import("@/lib/stackacres/ray-hen").RayHenStage;
  soilTiles?: SoilTile[];
  seedStock?: SeedStock;
  error?: string;
  /** A resend's answer while the first request is still running: the farm here may not show the change yet. */
  stillSaving?: boolean;
  /** A refusal's own view of the units, and how fresh it is. */
  round?: { units: StackAcresUnitSnapshot[]; revision?: number };
  friendship?: Record<NpcId, StackAcresFriendshipView>;
  gift?: {
    npc: NpcId;
    outcome: GiftOutcome | "insufficient-item";
    grantedKeepsake: KeepsakeId | null;
  };
  farmBoard?: FarmBoardView;
  marketProgress?: import("@/lib/stackacres/town-trade").MarketProgress;
  supplyBus?: StackAcresSupplyBusView | null;
}

/** The offline copy is for show only: never authority for Gold, inventory, seeds, readiness or a write. Keyed by save
 *  generation. */
export function cacheStackAcresView(data: Partial<StackAcresResponse>, slot: string): void {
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

export function readCachedStackAcresView(slot: string): Partial<StackAcresResponse> | null {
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

export function farmFieldsOf(data: Partial<StackAcresResponse>): Partial<FarmFields> {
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
  if (data.paths) fields.paths = withPathKinds(data.paths);
  if (data.guardDogs) fields.guardDogs = data.guardDogs;
  if (typeof data.ownsCat === "boolean") fields.ownsCat = data.ownsCat;
  if (data.made) fields.made = data.made;
  // All three move together or not at all, so a contract never shows beside inventory from another moment.
  if (data.inventory && data.machines) {
    fields.contract = data.contract ?? null;
    fields.inventory = data.inventory;
    fields.machines = data.machines;
  }
  return fields;
}
