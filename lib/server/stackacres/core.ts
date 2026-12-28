import "server-only";

/**
 * What every farm action shares: the farm view the browser gets, refusals, the revision a save is counted by, and
 * the small readers (land, energy, days, skill XP, story events) the other modules build on. It imports no sibling.
 */

import { ArcadeRequestError, toArcadeErrorResponse } from "../arcade-request";
import { isStackAcresUnitDry, type StackAcresUnitSnapshot, toStackAcresUnitSnapshots } from "@/lib/stackacres/units";
import type { HerdBook } from "@/lib/stackacres/bloodlines";
import type { PlayerProfile } from "@/lib/profile/types";
import { applyEnergyDelta, restedEnergy, settleEnergy, type StackAcresEnergyAnchor } from "@/lib/stackacres/energy";
import {
  isLivestock,
  isStackAcresCrop,
  type SeedStock,
  STACKACRES_CATALOGUE,
  STACKACRES_CROPS,
  type StackAcresStock,
} from "@/lib/stackacres/catalogue";
import { isSectorUnlocked, type SectorId, sectorLabel, unlockedPlotCount, unlockedSectors } from "@/lib/stackacres/sectors";
import { stackacresUpkeepFee, type StackAcresUpkeepState, upkeepState } from "@/lib/stackacres/upkeep";
import type { StackAcresToolTier } from "@/lib/stackacres/equipment";
import type { AxeLevel } from "@/lib/stackacres/axe";
import type { StackAcresCutter } from "@/lib/stackacres/cutters";
import { type StackAcresWheatPlotSnapshot, toWheatPlotSnapshot } from "@/lib/stackacres/wheat-plot";
import { canStartMachine, type MachineKind, type StackAcresMachineSnapshot, toMachineSnapshot } from "@/lib/stackacres/machines";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";
import type { StackAcresContractRow } from "@/lib/stackacres/contracts";
import { type CommunitySupply, communitySupplyFrom } from "@/lib/stackacres/institutions";
import type { RevivalStages } from "@/lib/stackacres/revival";
import type { CityHome } from "@/lib/stackacres/housing";
import { SECRET_ITEM_IDS, type SecretItemId, STACKACRES_DICE_BOOST_ARMED_KEY } from "@/lib/stackacres/secrets";
import type { GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import { sprinkledUnitIds, type Sprinkler } from "@/lib/stackacres/sprinklers";
import type { PathPiece } from "@/lib/stackacres/cobblestone";
import {
  createSoilMap,
  nextFreeSoilSlot,
  type SoilMap,
  soilSlotForTile,
  soilSlotTile,
  type SoilTile,
  type SoilTileCoord,
} from "@/lib/stackacres/soil";
import { FRIENDSHIP_NPCS, friendshipView, type NpcId, type StackAcresFriendshipView } from "@/lib/stackacres/friendship";
import { AGING_TIERS, type AgingTier, CELLAR_AGING_TIERS, toVatContainer, type VatContainer } from "@/lib/stackacres/aging";
import type { FarmBoardView } from "@/lib/stackacres/farm-board";
import type { StackAcresSupplyBusView } from "@/lib/stackacres/supply-bus";
import { applyStoryEvent, type StackAcresStoryView, storyView } from "@/lib/stackacres/story/state";
import { freshWoodNodeState, woodNodeSnapshot, type WoodNodeSnapshot, type WoodNodeState } from "@/lib/stackacres/wood";
import { freshStoneNodeState, STONE_NODE_IDS, stoneNodeSnapshot, type StoneNodeSnapshot } from "@/lib/stackacres/stone-nodes";
import {
  FORAGE_NODE_IDS,
  type ForageNodeId,
  forageNodeSnapshot,
  type ForageNodeSnapshot,
  type ForageNodeState,
  freshForageNodeState,
} from "@/lib/stackacres/forage";
import {
  CLEARING_GROUNDS,
  freshLandObstacleState,
  LAND_OBSTACLES,
  landObstacleSnapshot,
  type LandObstacleSnapshot,
  type LandObstacleState,
} from "@/lib/stackacres/land-clearing";
import type { FencePiece } from "@/lib/stackacres/fences";
import { acresView, boughtAcreCount, type OwnedAcre, type StackAcresAcresView } from "@/lib/stackacres/acres";
import type { GuardDog } from "@/lib/stackacres/guard-dog";
import { CHAPTER_GOALS, type ChapterGoal, chapterMadeKey } from "@/lib/stackacres/chapters";
import type { StackAcresEquipment } from "@/lib/stackacres/hoes";
import { HIRED_HAND_DAILY_WAGE, type HiredHandView } from "@/lib/stackacres/hired-hand";
import { levelForXp, SKILL_XP, type SkillId, type SkillXp } from "@/lib/stackacres/skills";
import { EMPTY_FISH_LOG, type FishLog } from "@/lib/stackacres/fish-log";
import type { HuntView } from "@/lib/stackacres/hunt-types";
import type { EmpireBuilding, EmpireSnapshot } from "@/lib/stackacres/empire-buildings";
import { type GroceryState, groceryView, type GroceryView } from "@/lib/stackacres/grocery";
import { loungeView, type LoungeView } from "@/lib/stackacres/lounge";
import { type RestaurantState, restaurantView, type RestaurantView } from "@/lib/stackacres/restaurant";
import {
  listStackAcresAgingManifests,
  listStackAcresFilledSupply,
  listStackAcresForageNodeStates,
  listStackAcresLandObstacleStates,
  listStackAcresMachines,
  listStackAcresUnits,
  listStackAcresWheatPlots,
  listStackAcresWoodNodeStates,
  machineFromRow,
  readStackAcresAxeLevel,
  readStackAcresCapacity,
  readStackAcresCropFieldsUnlocked,
  readStackAcresCutters,
  readStackAcresEnergy,
  readStackAcresFeed,
  readStackAcresFriendship,
  readStackAcresGreenhouse,
  readStackAcresInfluence,
  readStackAcresInventory,
  readStackAcresMemorySecretFlags,
  readStackAcresMuseum,
  readStackAcresOpenContract,
  readStackAcresSecretLedgerQty,
  readStackAcresSectors,
  readStackAcresStory,
  readStackAcresToolTier,
  readStackAcresUpkeep,
  readStackAcresWater,
  stackAcresAxeLevelFromBatchRow,
  stackAcresCapacityFromBatchRows,
  stackAcresCropFieldsUnlockedFromBatchRow,
  stackAcresCuttersFromBatchRows,
  stackAcresEnergyFromBatchRow,
  stackAcresFeedFromBatchRow,
  stackAcresForageNodeStatesFromBatchRows,
  stackAcresFriendshipFromBatchRows,
  stackAcresGreenhouseFromBatchRow,
  stackAcresInfluenceFromBatchRow,
  stackAcresInventoryFromBatchRows,
  stackAcresLandObstacleStatesFromBatchRows,
  stackAcresMuseumFromBatchRows,
  stackAcresOpenContractFromBatchRow,
  stackAcresSecretLedgerQtyFromBatchRows,
  stackAcresSectorsFromBatchRows,
  stackAcresStoryFromBatchRow,
  stackAcresToolTierFromBatchRow,
  stackAcresUnitFromBatchRow,
  stackAcresUpkeepFromBatchRow,
  stackAcresWaterFromBatchRow,
  stackAcresWoodNodeStatesFromBatchRows,
  type StoredContract,
  type StoredFriendshipRow,
  type StoredMachine,
  type StoredStackAcresEnergy,
  type StoredStackAcresUnit,
  type StoredStoryRow,
  type StoredVatManifest,
  type StoredWheatPlot,
  vatManifestFromRow,
  waterStackAcresUnit,
  wheatPlotFromRow,
  writeStackAcresEnergy,
  writeStackAcresStory,
} from "../stackacres-store";
import { listStackAcresSprinklers } from "../stackacres-sprinkler-store";
import {
  listStackAcresSoilTiles,
  setStackAcresSoilTileEnriched,
  stackAcresSoilTileFromBatchRow,
  type StoredSoilTile,
} from "../stackacres-soil-store";
import { type CropDays, cropDaysOf, growsByDays, plantingDays, sownCrop, waterCrop } from "@/lib/stackacres/crop-days";
import { cropStress, isRainyDay, rainyDaysAround } from "@/lib/stackacres/weather";
import { animalRoom, barnComfort, unitName } from "@/lib/stackacres/barn";
import { herdAway, type HerdAway } from "@/lib/stackacres/herd-risk";
import { herdKey, isPlaced as isHerdPlaced, isHerdStock } from "@/lib/stackacres/herd";
import { listStackAcresFences, stackAcresFenceFromBatchRow } from "../stackacres-fence-store";
import { listStackAcresGuardDogs, stackAcresGuardDogFromBatchRow } from "../stackacres-guard-dog-store";
import { bumpStackAcresRevision, readStackAcresRevision } from "../stackacres-revision-store";
import { herdBookView, keepHerd, readHerd, withLives } from "../stackacres-herd-book-service";
import { AsyncLocalStorage } from "node:async_hooks";
import { ensureProfile } from "../profile-store";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";
import { adminClient } from "../supabase-admin";
import { readStackAcresBatch } from "../stackacres-read-batch";
import { readStackAcresSeedStock, stackAcresSeedStockFromBatchRows } from "../stackacres-seed-store";
import { readStackAcresClockOffset, stackAcresClockFromBatchRow } from "../stackacres-clock-store";
import { listEmpireBuildings, stackAcresEmpireBuildingFromBatchRow } from "../stackacres-empire-building-store";
import { readGrocery, stackAcresGroceryFromBatchRow } from "../stackacres-grocery-store";
import { listStackAcresAcres, stackAcresAcresFromBatchRows } from "../stackacres-acre-store";
import { readStackAcresEquipment } from "../stackacres-equipment-store";
import { readStackAcresHiredHand, type StoredHiredHand } from "../stackacres-hired-hand-store";
import { addStackAcresSkillXp, readStackAcresSkillXp } from "../stackacres-skill-store";
import { listStackAcresPaths } from "../stackacres-path-store";
import { readStackAcresHunt, type StoredHunt } from "../stackacres-hunt-store";
import { readLounge } from "../stackacres-lounge-store";
import { readRestaurant } from "../stackacres-restaurant-store";
import { readStackAcresRevival } from "../stackacres-revival-store";
import { readCityHomes } from "../stackacres-housing-store";
import { readRecentBuses } from "../stackacres-supply-bus-store";
import { WOOD_NODE_IDS, type WoodNodeId } from "@/lib/stackacres/tree-nodes";
import { waterCapacity } from "@/lib/stackacres/water-can";
import { HOMESTEAD_CAT_FLAG } from "@/lib/stackacres/pets";
import { gameDayAt, growDayAt, STACKACRES_DAY_MS } from "@/lib/stackacres/clock";
import { farmBoardFacts, farmBoardsFromBatch, farmBoardView, recordFarmBoardEvents } from "../stackacres-farm-board-service";
import { type BusFarm, supplyBusView } from "../stackacres-supply-bus-service";
import { enrichedGrowthMultiplier, isSoilTileEnriched } from "@/lib/stackacres/soil-enrich";
import {
  evaluateStackAcresShopLock,
  type StackAcresShopLock,
  stackacresShopLockRefusal,
  type StackAcresShopProgress,
} from "@/lib/stackacres/shop-locks";
import type { ZoneId } from "@/lib/stackacres/zones";
import { stockZone } from "@/lib/stackacres/world";
import { GREENHOUSE_GROWTH_MULTIPLIER } from "@/lib/stackacres/greenhouse";
import { baseYieldQuantity } from "@/lib/stackacres/items";
import { readStackAcresFishLog } from "../stackacres-fish-log-store";
import { daysLeftInWeek, gameWeekOf, HUNTING_TAG_PRICE, HUNTING_TAGS_PER_WEEK, tagsLeftIn } from "@/lib/stackacres/hunting-tags";
import { drainedEnergy } from "@/lib/stackacres/fitness";
import type { StoryEvent } from "@/lib/stackacres/story/events";
import type { NextResponse } from "next/server";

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

export function irrigatedUnitIdsOf(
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
export async function irrigatedUnitIdsFor(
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
export async function stampIrrigatedCrops(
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
export async function waterIrrigatedCrops(profileId: string, now: Date): Promise<void> {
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
export async function waterRainyCrops(profileId: string, now: Date, day: number): Promise<void> {
  if (!isRainyDay(profileId, day)) return;
  const rows = await listStackAcresUnits(profileId);
  const covered = await irrigatedUnitIdsFor(profileId, rows);
  await Promise.all(
    rows
      .filter((row) => row.housedIn !== "greenhouse" && isStackAcresUnitDry(row, day, covered.has(row.id)))
      .map((row) => waterStackAcresUnit(row, now, waterClockFor(row, day))),
  );
}

export function soilMapFor(purchased: readonly SoilTile[]): SoilMap {
  return createSoilMap([...purchased]);
}

export function parseUnitId(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new StackAcresRequestError("Not a real unit.", 400);
  }
  return value;
}

export interface StackAcresRoundSnapshot {
  units: StackAcresUnitSnapshot[];
  revision: number;
}

export function farmComfort(machineKinds: readonly MachineKind[]): number {
  return barnComfort(machineKinds.includes("barn"));
}

export async function barnComfortFor(profileId: string): Promise<number> {
  const machines = await listStackAcresMachines(profileId);
  return farmComfort(machines.map((machine) => machine.kind));
}

export async function herdAwayFor(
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

export async function snapshots(profileId: string, now: Date): Promise<StackAcresRoundSnapshot> {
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
export async function rowsWithLives(profileId: string): Promise<StoredStackAcresUnit[]> {
  const [rows, herd] = await Promise.all([listStackAcresUnits(profileId), readHerd(profileId)]);
  return withLives(rows, herd);
}

export async function animalNameOf(profileId: string, unit: StoredStackAcresUnit): Promise<string> {
  const herd = await readHerd(profileId);
  return unitName({ ...unit, life: withLives([unit], herd)[0].life });
}

/** A refusal carrying the farm as it stands, so the client can repaint. */
export async function refusal(profileId: string, now: Date, message: string, status = 409): Promise<StackAcresRequestError> {
  return new StackAcresRequestError(message, status, { round: await snapshots(profileId, now) });
}

/** Adds the farm to a refusal thrown without one. Any other error passes through. */
export async function withRound(profileId: string, now: Date, error: unknown): Promise<unknown> {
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
export interface RevisionScope {
  profileId: string;
  /** null once a bump has failed. */
  revision: Promise<number | null> | null;
  /** The action did its work and only has the farm left to read back, so it must not be run again. */
  finished: boolean;
}

export const revisionScope = new AsyncLocalStorage<RevisionScope>();

export function markActionFinished(): void {
  const scope = revisionScope.getStore();
  if (scope) scope.finished = true;
}

/** Never throws: the action's write has already landed by now, and a throw
 *  would release its intent key and let a retry run it a second time. */
export function bumpRevisionOnce(scope: RevisionScope): Promise<number | null> {
  scope.revision ??= bumpStackAcresRevision(scope.profileId).catch((error: unknown) => {
    console.error("stackacres.revision_bump_failed", { profileId: scope.profileId, error });
    return null;
  });
  return scope.revision;
}

/** An atomic commit already bumped the revision in its own transaction; use that number instead of bumping again. */
export function adoptCommittedRevision(revision: number | null): void {
  const scope = revisionScope.getStore();
  if (scope && revision !== null) scope.revision = Promise.resolve(revision);
}

/** The farm for an action that moved Gold: the profile is read again for the new balance. */
export async function viewAfresh(token: string, now: Date): Promise<StackAcresView> {
  markActionFinished();
  return view(await ensureProfile(token), now);
}

/**
 * The whole farm. With Supabase the per-profile reads come from one batch RPC; memory mode reads each store. Both
 * fill the same locals. Keep new reads few: stackacres-read-budget.test.ts counts them.
 */
export async function view(profile: PlayerProfile, now: Date): Promise<StackAcresView> {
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
  // why. The `fallback` slot below is the per-table reads used when there is
  // no batch (memory mode, or the RPC failed); with a batch it does nothing.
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
          readGrocery(profile.id),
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
    groceryState = stackAcresGroceryFromBatchRow(batch.grocery ?? null);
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
    grocery: groceryView(groceryState, profile.id, now, [...workersAt(storedRestaurant), ...workersAt(storedBakery)], growDayAt(now.getTime(), clockOffset), clockOffset),
    lounge: loungeView(storedLounge, now),
    restaurant: restaurantView(storedRestaurant, [...(groceryState?.staff ?? []), ...workersAt(storedBakery)], profile.id, now, clockOffset),
    bakery: restaurantView(storedBakery, [...(groceryState?.staff ?? []), ...workersAt(storedRestaurant)], profile.id, now, clockOffset, "bakery"),
  };
}

/**
 * Picks the bed a crop will stand in. Read-only. `tile` is the bed the player tapped; if it is taken, falls back
 * to the lowest free slot unless `exact`. The slot is the bed's own `order`, so it survives other beds moving.
 */
export async function assignSoilSlot(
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

export async function builtMachineKinds(profileId: string): Promise<Set<MachineKind>> {
  return new Set((await listStackAcresMachines(profileId)).map((machine) => machine.kind));
}

/** Never throws: the crop is already planted, and a failed flag write must not undo that. */
export async function spendSoilEnrichment(profileId: string, slot: number | null, enriched: boolean): Promise<void> {
  if (!enriched || slot === null) return;
  await setStackAcresSoilTileEnriched(profileId, slot, false).catch((error: unknown) => {
    console.error("stackacres.soil_enrich_spend_failed", { profileId, slot, error });
  });
}

/** Never throws: the harvest has settled and must still be credited. */
export async function markSoilEnriched(profileId: string, slot: number): Promise<void> {
  await setStackAcresSoilTileEnriched(profileId, slot, true).catch((error: unknown) => {
    console.error("stackacres.soil_enrich_mark_failed", { profileId, slot, error });
  });
}

export async function capacityFor(profileId: string, stock: StackAcresStock): Promise<number> {
  if (!isLivestock(stock)) return Number.POSITIVE_INFINITY;
  const [capacity, machines] = await Promise.all([
    readStackAcresCapacity(profileId),
    listStackAcresMachines(profileId),
  ]);
  // Must agree with `homestead_units_enforce_stock_shape`, the real guard: Barn slots sit outside
  // STACKACRES_MAX_EXTRA_CAP.
  return animalRoom(capacity[stock] ?? 0, machines.some((machine) => machine.kind === "barn"));
}

export async function readLand(
  profileId: string,
): Promise<{ sectors: SectorId[]; units: StoredStackAcresUnit[] }> {
  const [cleared, units] = await Promise.all([
    readStackAcresSectors(profileId),
    listStackAcresUnits(profileId),
  ]);
  return { sectors: unlockedSectors(cleared, units), units };
}

/** Today's full land fee for this farm, before anything already paid toward it. */
export async function landFee(profileId: string): Promise<number> {
  const [{ sectors }, capacity, cropFieldsUnlocked, acres] = await Promise.all([
    readLand(profileId),
    readStackAcresCapacity(profileId),
    readStackAcresCropFieldsUnlocked(profileId),
    listStackAcresAcres(profileId),
  ]);
  return stackacresUpkeepFee(unlockedPlotCount(sectors, capacity, cropFieldsUnlocked), boughtAcreCount(acres));
}

export async function readShopProgress(profileId: string): Promise<StackAcresShopProgress> {
  const [{ sectors }, influence, greenhouse, cropFieldsUnlocked] = await Promise.all([
    readLand(profileId),
    readStackAcresInfluence(profileId),
    readStackAcresGreenhouse(profileId),
    readStackAcresCropFieldsUnlocked(profileId),
  ]);
  return { sectors, influence, greenhouseBuilt: greenhouse !== null, cropFieldsUnlocked };
}

/** The security boundary: the shelf's greyed-out card is only presentation. Call it before any Gold moves. */
export async function requireUnlockedShopEntry(
  entry: StackAcresShopLock & { label: string },
  profileId: string,
  now: Date,
): Promise<void> {
  if (!entry.requiredQuestFlag && !entry.minimumMilestone) return;
  const state = evaluateStackAcresShopLock(entry, await readShopProgress(profileId));
  if (state.isUnlocked) return;
  throw await refusal(profileId, now, stackacresShopLockRefusal(entry.label, state));
}

export function requireOpenSector(sectors: readonly SectorId[], zone: ZoneId, what: string): void {
  if (isSectorUnlocked(zone, sectors)) return;
  throw new StackAcresRequestError(
    `${sectorLabel(zone)} is still under wild growth. Clear the land before you keep ${what} there.`,
    409,
  );
}

/** `requireOpenSector` for a kind of stock. Sheep and cattle stand on the Homestead, so no sector gates them. */
export function requireOpenStockSector(sectors: readonly SectorId[], stock: StackAcresStock, what: string): void {
  if (isHerdStock(stock)) return;
  requireOpenSector(sectors, stockZone(stock), what);
}

function handView(hand: StoredHiredHand): HiredHandView {
  return { name: hand.name, wage: HIRED_HAND_DAILY_WAGE, paidThroughDay: hand.paidThroughDay };
}

/**
 * The start of a new unit's clock. A crop counts growing days, snapshotted here for good, and its `readyAt` is
 * only an estimate; an animal keeps its real-time `readyAt`.
 */
export function cropStart(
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
export async function farmGrowDay(profileId: string, now: Date): Promise<number> {
  return growDayAt(now.getTime(), await readStackAcresClockOffset(profileId));
}

export async function farmGameDay(profileId: string, now: Date): Promise<number> {
  return gameDayAt(now.getTime(), await readStackAcresClockOffset(profileId));
}

/** The crop clock a hand-watering writes: settled up to `day`, then marked watered today. Shared by
 *  `waterStackAcres`, `waterStackAcresGroup` and the hired hand, including each one's own
 *  version-guard retry, which needs the identical math against a freshly re-read row. */
export function waterClockFor(row: StoredStackAcresUnit, day: number): CropDays {
  const crop = cropDaysOf(row, day);
  if (!crop) throw new StackAcresRequestError("That does not grow in soil.", 400);
  return waterCrop(crop, day, false);
}

export const ENERGY_WRITE_ATTEMPTS = 5;

export const ENERGY_BUSY = "Catch your breath and try that again.";

/** Random, so swings that arrived together do not retry together. */
export function energyRetryPause(attempt: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, Math.random() * 10 * 2 ** attempt));
}

/** Null when a spend would go below zero. */
export async function moveStackAcresEnergy(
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
export async function restStackAcresEnergy(profileId: string, now: Date): Promise<StackAcresEnergyAnchor> {
  for (let attempt = 0; attempt < ENERGY_WRITE_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await energyRetryPause(attempt);
    const stored = await readStackAcresEnergy(profileId);
    const next = restedEnergy(now);
    if (await writeStackAcresEnergy(profileId, stored?.version ?? 0, next)) return next;
  }
  throw await refusal(profileId, now, ENERGY_BUSY);
}

/** The Fish Log, or an empty one if it can't be read: it is a record, and never a reason the farm won't open. */
export async function fishLogOrEmpty(profileId: string): Promise<FishLog> {
  try {
    return await readStackAcresFishLog(profileId);
  } catch (error) {
    console.error("stackacres.fish_log_unread", { profileId, error });
    return EMPTY_FISH_LOG;
  }
}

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

export function workersAt(state: RestaurantState | null): string[] {
  return state?.staff.map((hire) => hire.name) ?? [];
}

function busFarmOf(stocks: readonly StackAcresStock[], machines: readonly MachineKind[], hunts: boolean): BusFarm {
  return { facts: { stocks, machines, hunts }, plots: stocks.length };
}

export async function busFarmFor(profileId: string): Promise<BusFarm> {
  const [rows, machines, skills] = await Promise.all([
    listStackAcresUnits(profileId),
    listStackAcresMachines(profileId),
    readStackAcresSkillXp(profileId),
  ]);
  return busFarmOf(rows.map((row) => row.stock), machines.map((machine) => machine.kind), skills.hunting > 0);
}

export const STORY_WRITE_ATTEMPTS = 3;

export function swingXp(finishing: boolean): number {
  return SKILL_XP.swing + (finishing ? SKILL_XP.finishingSwing : 0);
}

export async function fitnessDrain(profileId: string, base: number): Promise<number> {
  return drainedEnergy(base, levelForXp((await readStackAcresSkillXp(profileId)).fitness));
}

/**
 * Adds XP for work that has already landed. Never moves Gold, and never fails
 * the action: the work is done, so a hiccup here only costs a little XP.
 */
export async function grantSkillXp(profileId: string, skill: SkillId, amount: number): Promise<void> {
  if (!(amount >= 1)) return;
  try {
    await addStackAcresSkillXp(profileId, skill, amount);
  } catch (error) {
    console.error("stackacres.skill_xp_failed", { profileId, skill, amount, error });
  }
}

export async function recordStoryEvents(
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

export function toStackAcresErrorResponse(error: unknown): NextResponse {
  return toArcadeErrorResponse(error, "That could not be worked.");
}
