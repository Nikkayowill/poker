/**
 * The client half of "assume the server said yes".
 *
 * StackAcres' action route answers every SUCCESSFUL request with the whole
 * farm view, so a wrong optimistic guess costs nothing on success -- the
 * real answer overwrites it through the same setters. What that safety net
 * does NOT cover is a refusal (which carries only the unit list) or a dropped
 * request (which carries nothing), so the component captures a snapshot
 * before applying a guess and restores it when the guess turns out wrong.
 *
 * This module is the pure part of that: given one `Action` and a read-only
 * view of the farm, `predictStackAcresAction` returns the patch to apply
 * before the fetch (or `null` when the outcome cannot be honestly guessed),
 * and `resolveOptimisticOutcome` decides what to do with the response.
 *
 * WHAT IS NOT PREDICTED, and why:
 *   - `collect` payout, `tap-secret-zone`, `request-contract`, `work`: the
 *     server rolls dice or reads clocks the client cannot reproduce (muck,
 *     crit, discovery, the drawn contract, a machine's run). `collect` still gets an
 *     optimistic unit removal (that part is deterministic); the Gold it pays
 *     waits for the real number rather than flashing one that then corrects
 *     downward. stackacres-farm.tsx's `act` does show a numberless "on its
 *     way" toast the instant this predictor applies, so the tap still gets
 *     an immediate answer -- it just never promises a figure it might have
 *     to walk back.
 *   - anything the client keeps no state for: there is nothing on screen to
 *     move.
 *
 * `place-path`/`remove-path` and
 * `place-sprinkler`/`remove-sprinkler` are NOT predicted: the server's answer carries the
 * whole layout and a sprinkler is one deliberate press, not a stroke.
 *
 * `place-soil-tile`/`remove-soil-tile` are predicted the same way now that a
 * bed is one tile (./soil.ts's `SOIL_TILE`, one art unit): the outcome is
 * deterministic (bare ground or already-occupied is all there is to check,
 * plus whichever crop `soilSlotOnTile` says stands on a removed bed), so a
 * soil-brush drag across N tiles gets the same one-request-per-tile
 * responsiveness, instead of waiting on a round trip before the next tile
 * in the stroke can even be evaluated.
 *
 * The processing track (`place-machine`, `process`) is predicted
 * too: each is plain arithmetic on the shelf, a plot list or a machine row,
 * and the Workshop sheet is a scrim over the map, so a press that waited on a
 * round trip would have nothing else on screen to hide behind. `sell`'s
 * inventory debit is predicted the same way, but its Gold is not, for the
 * identical reason `collect`'s Gold is not: the server applies the daily
 * ceiling, and a guess that then corrected downward
 * would be worse than showing nothing until the real number lands. `work`
 * stays unpredicted (the server settles every machine on its own clock), and so does
 * `collect-vat` -- the vat's own sheet awaits the answer and says
 * so in its own note, the same way the town board does.
 *
 * The patch is shaped as a subset of the component's own response type, so
 * the component applies it through the identical `applyResponse` path a real
 * response takes -- see stackacres-farm.tsx.
 */

import { animalNameFrom } from "./bloodlines";
import type { ChapterGoal } from "./chapters";
import { AXE_SWING_ENERGY, STARTING_AXE_LEVEL, type AxeLevel } from "./axe";
import { drainedEnergy } from "./fitness";
import type { MachineRawItem } from "./machine-items";
import { landTreeThickness } from "./land-tree-thickness";
import { levelForXp, type SkillXp } from "./skills";
import { previewStoneSwing, previewTreeSwing, type SwingPreview } from "./swing-preview";
import type { WoodNodeSnapshot } from "./wood";
import type { StoneNodeSnapshot } from "./stone-nodes";
import type { PlayerProfile } from "@/lib/profile/types";
import {
  STACKACRES_CATALOGUE,
  STACKACRES_FEED,
  isLivestock,
  isMarketLivestock,
  stackacresCapacityPrice,
  type SeedStock,
  type StackAcresStock,
} from "./catalogue";
import { stackacresStockOwnableOutright, stackacresStockPrice } from "./market";
import type { StackAcresContractRow } from "./contracts";
import type { SectorId } from "./sectors";
import { decrementHeldSecret, nextUpkeepPaidAfterDiceTrade, type SecretItemId } from "./secrets";
import { nextToolTier, toolUpgradePrice, type StackAcresToolTier } from "./equipment";
import { ownedStackAcresCutters, stackacresCutterDef, type StackAcresCutter } from "./cutters";
import { applyInfluenceDiscount } from "./influence-tiers";
import type { StackAcresUpkeepState } from "./upkeep";
import { forageEnergyGain, type ForageNodeSnapshot } from "./forage";
import {
  createSoilMap,
  moveSoilTileGroup,
  nextFreeSoilSlot,
  planSoilGroupRelocation,
  plantSoilTile,
  soilSlotForTile,
  soilSlotOnTile,
  soilSlotTile,
  soilTileKey,
  type SoilTile,
} from "./soil";
import { enrichesSoil, isSoilTileEnriched } from "./soil-enrich";
import { SOIL_DEFAULT_TIER } from "./soil-tiers";
import { stackacresExchangeDay } from "./exchange";
import {
  optimisticallyCaredUnit,
  optimisticallyFedUnit,
  optimisticallyRestartedUnit,
  optimisticallyStockedUnit,
  optimisticallyWateredUnit,
  withLocalClockUnit,
  withoutStackAcresUnit,
  type StackAcresUnitSnapshot,
} from "./units";
import type { Action } from "./farm-actions";
import { WATER_CAPACITY } from "./water-can";
import { stockZone } from "./world";
import { addToInventory, removeFromInventory, type StackAcresInventory } from "./inventory";
import { buyerTakes } from "./town-buyers";
import { acreGate } from "./acres";
import { isHoeableSoilTile, isWildSoilTile, mapToSoilTile, soilToMapTile } from "./hoeable";
import { herdKey, herdPlacementProblem, herdSquares, isHerdStock } from "./herd";
import { FAR_FIELD_MAP_X } from "./far-field-ground";
import { greenhouseCovers, type GreenhouseSite } from "./greenhouse-site";
import type { PathPiece } from "./cobblestone";
import type { Sprinkler } from "./sprinklers";
import { FENCE_CAP, FENCE_WOOD_COST, isFenceableMapTile, type FencePiece } from "./fences";
import type { GuardDog } from "./guard-dog";
import { overgrownSoilTile } from "./crop-field-obstacles";
import {
  LAND_SWING_ENERGY,
  landSwingDamage,
  landClearingProgress,
  landObstacle,
  landObstacleStateOf,
  swingAtLandObstacle,
  LAND_OBSTACLE_DEFS,
  withLandObstacleState,
  isClearableSector,
  type ClearingGround,
  type LandObstacleSnapshot,
} from "./land-clearing";
import {
  ENERGY_MAX,
  FISHING_CAST_ENERGY,
  FOOD_ENERGY,
  applyEnergyDelta,
  energyAt,
  type StackAcresEnergyAnchor,
} from "./energy";
import { SHELF_FEED_ITEMS, planServings, servingBonus, type ServingPlan, type ServingSource } from "./feeding";
import { FEED_SILO_DAILY_FEEDS } from "./feed-silo";
import { FISHING_BAIT_ITEM } from "./fishing";
import {
  MACHINE_CAP,
  MACHINE_CATALOGUE,
  canStartMachine,
  type StackAcresMachineSnapshot,
} from "./machines";
import { applyRecipeOptimistically } from "./optimistic-recipe";
import { RECIPE_CATALOGUE, isInstantRecipe } from "./recipes";
import type { StackAcresWheatPlotSnapshot } from "./wheat-plot";

/** A machine as the view carries it: the snapshot plus the server's own
 *  "could start now" read of the shelf. */
export type MachineView = StackAcresMachineSnapshot & { canStart: boolean };

/** A read-only view of the farm the pure predictors compute against. Mirrors
 *  the component's live state; `goldBalance`/`unlimitedGold` come straight
 *  off `profile` and are split out so a predictor never has to reach through
 *  a possibly-null profile for the common case. */
export interface FarmPredictContext {
  profile: PlayerProfile | null;
  goldBalance: number;
  unlimitedGold: boolean;
  units: StackAcresUnitSnapshot[];
  feed: number;
  /** Water left in the watering can. */
  water: number;
  /** What the can holds when full. Missing reads as the base can. */
  waterCapacity?: number;
  /** The energy anchor, straight off the component's state. */
  energy: StackAcresEnergyAnchor;
  capacity: Partial<Record<StackAcresStock, number>>;
  seedStock: SeedStock;
  toolTier: StackAcresToolTier;
  /** The axe held. Missing reads as the starting axe. */
  axe?: AxeLevel;
  cutters: readonly StackAcresCutter[];
  sectors: SectorId[];
  upkeep: StackAcresUpkeepState;
  influence: number;
  contract: StackAcresContractRow | null;
  secrets: { held: Partial<Record<SecretItemId, number>>; boostArmed: boolean };
  secretDonations: Record<SecretItemId, boolean>;
  /** Where the Greenhouse stands, or null while the farm has none. */
  greenhouse: GreenhouseSite | null;
  /** Every map square a placed building covers (./building-ground.ts). Missing reads as none. */
  built?: ReadonlySet<string>;
  /** Whether the Crop Fields (./crop-fields.ts) have been unlocked. Same
   *  posture as the Greenhouse: a permanent flag, not a `SectorId`, since
   *  the 2026-09-08 district merge folded that district into the Farmstead. */
  cropFieldsUnlocked: boolean;
  /** This profile's placed soil beds, straight off the component's own state.
   *  What `place-soil-tile`/`remove-soil-tile` add to or remove from. */
  soilTiles: readonly SoilTile[];
  /** The forage bushes, straight off the component's own state. What
   *  `gather-forage` reads to know whether a bush can be picked --
   *  is in the snapshot precisely so this guess is the real answer rather
   *  than a placeholder (./forage.ts's header). */
  forageNodes: readonly ForageNodeSnapshot[];
  /** What is still standing on land being cleared. A swing reads the
   *  obstacle's own swings-left off here so the popup counts down under the
   *  finger rather than waiting on the round trip. */
  landObstacles: readonly LandObstacleSnapshot[];
  /** The trees an axe can swing at, and the Mine's boulders. A swing takes its
   *  health off here, so the bar drops on the tap rather than on the answer. */
  woodNodes: readonly WoodNodeSnapshot[];
  stoneNodes: readonly StoneNodeSnapshot[];
  /** The fence pieces this farm has put up, by Homestead map square. */
  fences: readonly FencePiece[];
  /** The wild acres this farm owns (./acres.ts). Missing means unknown, so nothing is refused on it. */
  ownedAcres?: readonly string[];
  /** The processing track, straight off the component's own `processing`
   *  state. Always patched together with `contract` (see `processingPatch`)
   *  because the component applies the four as one unit. */
  inventory: StackAcresInventory;
  wheatPlots: readonly StackAcresWheatPlotSnapshot[];
  machines: readonly MachineView[];
  nowMs: number;
  /** XP in each skill. Only Fitness is read here, to take its share off the energy hard work costs. Missing reads as level 0. */
  skills?: SkillXp;
  /** The farm's growing day (`growDayAt`): what crops are aged against. */
  day: number;
}

/**
 * The fields a predictor may set, as a structural subset of the component's
 * response type. Every field here is also a field `applyResponse` reads, so
 * the component can hand a patch straight to it.
 */
export interface FarmStatePatch {
  units?: StackAcresUnitSnapshot[];
  profile?: PlayerProfile | null;
  feed?: number;
  water?: number;
  energy?: StackAcresEnergyAnchor;
  capacity?: Partial<Record<StackAcresStock, number>>;
  seedStock?: SeedStock;
  sectors?: SectorId[];
  upkeep?: StackAcresUpkeepState;
  tool?: StackAcresToolTier;
  cutters?: StackAcresCutter[];
  influence?: number;
  greenhouse?: GreenhouseSite | null;
  cropFieldsUnlocked?: boolean;
  soilTiles?: SoilTile[];
  forageNodes?: ForageNodeSnapshot[];
  landObstacles?: LandObstacleSnapshot[];
  woodNodes?: WoodNodeSnapshot[];
  stoneNodes?: StoneNodeSnapshot[];
  fences?: FencePiece[];
  sprinklers?: Sprinkler[];
  paths?: PathPiece[];
  guardDogs?: GuardDog[];
  ownsCat?: boolean;
  made?: ChapterGoal[];
  contract?: StackAcresContractRow | null;
  inventory?: StackAcresInventory;
  wheatPlots?: StackAcresWheatPlotSnapshot[];
  machines?: MachineView[];
  secrets?: { held: Partial<Record<SecretItemId, number>>; boostArmed: boolean };
  secretDonations?: Record<SecretItemId, boolean>;
}

/** The bed a press of the hoe on (tx, ty) would dig, or null where the server would refuse it. */
function predictedBed(ctx: FarmPredictContext, tx: number, ty: number): SoilTile | null {
  // The same ground the server allows (lib/stackacres/hoeable.ts), so a tap
  // on the road never flashes a bed the answer then takes away.
  if (!isHoeableSoilTile(tx, ty)) return null;
  if (overgrownSoilTile(tx, ty, clearedLandIds(ctx.landObstacles))) return null;
  if (!ownsMapTile(ctx, soilToMapTile(tx, ty))) return null;
  const under = soilToMapTile(tx, ty);
  if (greenhouseCovers(ctx.greenhouse, under.mx, under.my)) return null;
  if (ctx.built?.has(`${under.mx},${under.my}`)) return null;
  // Every slot a crop currently holds, so the new bed's order clears them
  // all -- see `nextSoilOrder` on why max-plus-one over the beds alone would
  // let a fresh bed adopt an orphaned crop.
  const claimed = ctx.units.map((unit) => unit.soilSlot).filter((slot): slot is number => slot !== null);
  const result = plantSoilTile(createSoilMap(ctx.soilTiles), { tx, ty }, SOIL_DEFAULT_TIER, claimed);
  return result.kind === "created" ? result.tile : null;
}

/** Whether the acre under a map square is one the farm owns, as far as this guess can tell. */
function ownsMapTile(ctx: FarmPredictContext, tile: { mx: number; my: number }): boolean {
  if (!ctx.ownedAcres) return true;
  return acreGate(tile.mx, tile.my, new Set(ctx.ownedAcres)).ok;
}

/** A Gold debit, or `null` when the balance won't cover it -- the same
 *  answer `spendGoldByProfile` would give, checked here only so an obviously
 *  doomed tap never optimistically shows money it cannot actually spend.
 *  `unlimitedGold` always affords everything, matching the server. */
function debited(ctx: FarmPredictContext, amount: number): PlayerProfile | null {
  if (!ctx.profile) return null;
  if (!ctx.unlimitedGold && ctx.goldBalance < amount) return null;
  return {
    ...ctx.profile,
    goldBalance: ctx.unlimitedGold ? ctx.profile.goldBalance : ctx.profile.goldBalance - amount,
  };
}

/**
 * Whether a unit is in `state` right now, by the list's own word or by this
 * device's clock (the reading the map draws). The list only moves when a
 * response lands, so a crop that ripened since then still says "working" in
 * it, and a harvest guessed off that alone removed nothing. Either reading
 * counts, so a phone clock running a little behind never un-ripens a crop the
 * server already called ready.
 */
function fitnessLevelOf(ctx: { skills?: SkillXp }): number {
  return levelForXp(ctx.skills?.fitness ?? 0);
}

function isNow(unit: StackAcresUnitSnapshot, state: StackAcresUnitSnapshot["state"], nowMs: number, day: number): boolean {
  return unit.state === state || withLocalClockUnit(unit, nowMs, day).state === state;
}

/** Marks an id this browser invented rather than one the server issued.
 *  Every real unit id is a database uuid, so nothing can collide with it. */
export const OPTIMISTIC_UNIT_PREFIX = "sa-optimistic-";

/** Whether `id` names a unit that only exists in this browser's guess. Such
 *  an id must never reach the server: the units table keys on uuid, and the
 *  insert/select would fail on the cast rather than on anything meaningful.
 *  stackacres-farm.tsx's `act` resolves these to real ids before sending. */
export function isOptimisticUnitId(id: string): boolean {
  return id.startsWith(OPTIMISTIC_UNIT_PREFIX);
}

let optimisticUnitSeq = 0;
/** A throwaway id for a unit this browser is about to create. Replaced by
 *  the server's own id the moment the real response lands. */
function newOptimisticUnitId(): string {
  optimisticUnitSeq += 1;
  return `${OPTIMISTIC_UNIT_PREFIX}${optimisticUnitSeq}`;
}

/** Whether `body` is one of the two actions that makes a new unit row, and
 *  so leaves a provisional id on screen until its response lands. */
export function createsStackAcresUnit(body: Action): boolean {
  return body.action === "stock" || body.action === "buy-stock" || body.action === "replant";
}

/** Every unit id `body` names, across the two shapes actions carry them in
 *  (`unitId` for the one tapped, `unitIds` for a group drop). */
export function unitIdsIn(body: Action): string[] {
  const ids: string[] = [];
  if ("unitId" in body) ids.push(body.unitId);
  if ("unitIds" in body && body.unitIds) ids.push(...body.unitIds);
  if (body.action === "pair-animals") ids.push(body.withId);
  if (body.action === "settle-herd") ids.push(...body.moves.map((move) => move.unitId));
  return ids;
}

/**
 * `body` with every unit id it names run through `resolve`, or null when the
 * action has nothing left to act on.
 *
 * A group drop (`water`/`collect`'s own `unitIds`) keeps whatever resolved
 * and drops the rest -- the same "waters what it can" posture the server
 * takes when the can runs dry partway. A single-target action whose one unit
 * does not resolve is refused outright rather than quietly retargeted at a
 * neighbour.
 */
export function withResolvedUnitIds(
  body: Action,
  resolve: (id: string) => string | null,
): Action | null {
  const resolveAll = (ids: readonly string[]): string[] =>
    ids.map(resolve).filter((id): id is string => id !== null);
  if (body.action === "collect") {
    if (!body.unitIds) return body;
    const ids = resolveAll(body.unitIds);
    return ids.length > 0 ? { ...body, unitIds: ids } : null;
  }
  if (body.action === "water") {
    const group = body.unitIds ? resolveAll(body.unitIds) : null;
    // A group drop whose own anchor fell away can stand on the first crop
    // that survived; the anchor is only the key both duplicate guards read.
    const anchor = resolve(body.unitId) ?? group?.[0] ?? null;
    if (anchor === null) return null;
    // The route takes a block of two or more, or no group at all -- a group
    // worn down to one crop is simply that one crop's own water.
    return group && group.length > 1
      ? { ...body, unitId: anchor, unitIds: group }
      : { action: "water", unitId: anchor };
  }
  if (body.action === "settle-herd") {
    const moves = body.moves.flatMap((move) => {
      const unitId = resolve(move.unitId);
      return unitId === null ? [] : [{ ...move, unitId }];
    });
    return moves.length > 0 ? { ...body, moves } : null;
  }
  if (body.action === "pair-animals") {
    const [unitId, withId] = [resolve(body.unitId), resolve(body.withId)];
    return unitId === null || withId === null ? null : { ...body, unitId, withId };
  }
  if ("unitId" in body) {
    const anchor = resolve(body.unitId);
    return anchor === null ? null : { ...body, unitId: anchor };
  }
  return body;
}


/**
 * The processing track as one patch. The component only ever sets the four
 * together (stackacres-farm.tsx's `applyResponse`: "all four move together
 * or not at all", and a missing `contract` there reads as null), so a
 * predictor that changed the shelf alone would silently drop the open
 * contract. Every processing predictor goes through this.
 */
function processingPatch(
  ctx: FarmPredictContext,
  next: { inventory?: StackAcresInventory; wheatPlots?: StackAcresWheatPlotSnapshot[]; machines?: MachineView[] },
): Pick<FarmStatePatch, "contract" | "inventory" | "wheatPlots" | "machines"> {
  const inventory = next.inventory ?? ctx.inventory;
  const machines = next.machines ?? [...ctx.machines];
  return {
    contract: ctx.contract,
    inventory,
    wheatPlots: next.wheatPlots ?? [...ctx.wheatPlots],
    // `canStart` is the server's read of the shelf; re-derive it here so a
    // Dairy key lights up the instant the milk it needs lands.
    machines: machines.map((machine) => ({ ...machine, canStart: canStartMachine(inventory, machine.kind) })),
  };
}

/** Every obstacle already down, off the snapshots the client holds. */
function clearedLandIds(landObstacles: readonly LandObstacleSnapshot[]): Set<string> {
  return new Set(landObstacles.filter((snapshot) => snapshot.cleared).map((snapshot) => snapshot.id));
}

/** The sector itself, when the swing that just landed was the last one it
 *  was waiting on. No Gold moves: the land was taken by the work. The Crop
 *  Fields are not a sector, so clearing them opens nothing. */
function openedSectorPatch(
  ctx: FarmPredictContext,
  ground: ClearingGround,
  landObstacles: readonly LandObstacleSnapshot[],
): Pick<FarmStatePatch, "sectors"> {
  if (!isClearableSector(ground)) return {};
  const sector = ground;
  if (ctx.sectors.includes(sector)) return {};
  if (!landClearingProgress(sector, landObstacles).done) return {};
  return { sectors: [...ctx.sectors, sector] };
}

/** A hog or steer fed something that fattens it shows the weight at once,
 *  never past its cap. Everything else is returned as it was. */
function fattened(unit: StackAcresUnitSnapshot, source: ServingSource | undefined): StackAcresUnitSnapshot {
  if (!source || !isMarketLivestock(unit.stock)) return unit;
  const added = servingBonus(unit.stock, source, unit.feedBonus ?? 0);
  return added > 0 ? { ...unit, feedBonus: (unit.feedBonus ?? 0) + added } : unit;
}

/** Takes what hens and cattle ate off the shelf for a feeding, through `processingPatch`
 *  for the same reason every other shelf change does. */
function shelfSpentPatch(ctx: FarmPredictContext, plan: ServingPlan): ReturnType<typeof processingPatch> | null {
  let inventory = ctx.inventory;
  let used = false;
  for (const item of SHELF_FEED_ITEMS) {
    const quantity = plan.shelfUsed[item] ?? 0;
    if (quantity === 0) continue;
    inventory = removeFromInventory(inventory, item, quantity) ?? inventory;
    used = true;
  }
  if (plan.beddingUsed > 0) {
    inventory = removeFromInventory(inventory, "straw", plan.beddingUsed) ?? inventory;
    used = true;
  }
  return used ? processingPatch(ctx, { inventory }) : null;
}

/**
 * The patch to apply the instant `body` is sent, or `null` to send it with
 * no optimistic change (the response is the only thing that will move the
 * farm). A guess, never authority: the server checks everything again under
 * a lock, and its answer -- success or refusal -- always wins.
 */
export function predictStackAcresAction(
  body: Action,
  ctx: FarmPredictContext,
): FarmStatePatch | null {
  switch (body.action) {
    case "feed": {
      // Hens and cattle eat off the shelf first, then the Feed Sack -- see ./feeding.ts.
      const unit = ctx.units.find((u) => u.id === body.unitId);
      if (!unit) return null;
      const plan = planServings([unit.stock], ctx.inventory, ctx.feed);
      if (plan.fed === 0) return null;
      return {
        units: ctx.units.map((u) => (u.id === unit.id ? fattened(optimisticallyFedUnit(u, ctx.nowMs), plan.sources[0]) : u)),
        feed: ctx.feed - plan.feedUsed,
        ...shelfSpentPatch(ctx, plan),
      };
    }
    case "care": {
      // A tend spends nothing and moves no clock, so the whole patch is the
      // animal's own care row -- the most honestly predictable action on the
      // farm. A second tend on the same day is refused client-side here for
      // the same reason the server refuses it: there is nothing to guess.
      const unit = ctx.units.find((u) => u.id === body.unitId);
      if (!unit || !isLivestock(unit.stock) || unit.state === "mucked") return null;
      const today = stackacresExchangeDay(new Date(ctx.nowMs));
      if (unit.caredOn === today) return null;
      return {
        units: ctx.units.map((u) => (u.id === unit.id ? optimisticallyCaredUnit(u, today) : u)),
      };
    }
    case "name-animal": {
      // A name is only words, so it can go up at once. One the server would refuse is left to the server.
      const name = animalNameFrom(body.name);
      const unit = ctx.units.find((u) => u.id === body.unitId);
      if (name === null || !unit?.life) return null;
      const life = { ...unit.life, name: name === "" ? null : name };
      return { units: ctx.units.map((u) => (u.id === unit.id ? { ...u, life } : u)) };
    }
    case "feed-pen": {
      // Same order the server feeds in: soonest-hungry first, as far as the
      // feed goes. Hens and cattle eat off the shelf first -- see ./feeding.ts.
      const hungry = ctx.units
        .filter((u) => isNow(u, "hungry", ctx.nowMs, ctx.day) && stockZone(u.stock) === body.zone)
        .sort((a, b) => (a.hungryAt ?? "").localeCompare(b.hungryAt ?? ""));
      const plan = planServings(
        hungry.map((u) => u.stock),
        ctx.inventory,
        ctx.feed,
      );
      if (plan.fed === 0) return null;
      const fedIds = hungry.slice(0, plan.fed).map((u) => u.id);
      return {
        units: ctx.units.map((u) => {
          const at = fedIds.indexOf(u.id);
          return at === -1 ? u : fattened(optimisticallyFedUnit(u, ctx.nowMs), plan.sources[at]);
        }),
        feed: ctx.feed - plan.feedUsed,
        ...shelfSpentPatch(ctx, plan),
      };
    }
    case "water": {
      // A group-water names every unit in the block; a lone tap falls back
      // to just `unitId`, same shape `collect`'s `unitIds` takes. Clamped to
      // however much water is actually left, same "as far as it goes" rule
      // `feed-pen` above already follows -- a can that runs out partway still
      // waters what it can, it just does not promise the whole block.
      const ids = body.unitIds && body.unitIds.length > 1 ? body.unitIds : [body.unitId];
      const targets = ctx.units.filter((u) => ids.includes(u.id));
      if (targets.length === 0 || ctx.water < 1) return null;
      const wateredCount = Math.min(targets.length, ctx.water);
      const watered = new Set(targets.slice(0, wateredCount).map((u) => u.id));
      return {
        units: ctx.units.map((u) => (watered.has(u.id) ? optimisticallyWateredUnit(u, ctx.nowMs, ctx.day) : u)),
        water: ctx.water - wateredCount,
      };
    }
    case "draw-water": {
      const full = ctx.waterCapacity ?? WATER_CAPACITY;
      return ctx.water >= full ? null : { water: full };
    }
    case "clear": {
      const unit = ctx.units.find((u) => u.id === body.unitId);
      if (!unit || unit.muckFee === null) return null;
      const profile = debited(ctx, unit.muckFee);
      if (!profile) return null;
      return { units: withoutStackAcresUnit(ctx.units, unit.id), profile };
    }
    case "retire": {
      const unit = ctx.units.find((u) => u.id === body.unitId);
      if (!unit || !unit.permanent) return null;
      return { units: withoutStackAcresUnit(ctx.units, unit.id) };
    }
    case "collect": {
      // A hog or steer is never collected; the server skips it, so the guess does too.
      const targets = ctx.units.filter(
        (u) =>
          !isMarketLivestock(u.stock) &&
          isNow(u, "ready", ctx.nowMs, ctx.day) &&
          (!body.unitIds || body.unitIds.includes(u.id)),
      );
      if (targets.length === 0) return null;
      const targetIds = new Set(targets.map((u) => u.id));
      const kept = ctx.units.filter((u) => !targetIds.has(u.id));
      // A permanent unit's row survives its own harvest and restarts; a
      // one-cycle sowing is simply gone. Neither branch touches Gold here --
      // the payout (and any muck) is a dice roll this layer never guesses,
      // see this module's own header.
      const resown = targets
        .filter((u) => u.permanent)
        .map((u) => optimisticallyRestartedUnit(u, ctx.nowMs, ctx.day));
      const enrichedSlots = new Set(
        targets
          .filter((u) => u.soilSlot !== null && enrichesSoil(u.stock))
          .map((u) => u.soilSlot),
      );
      if (enrichedSlots.size === 0) return { units: [...kept, ...resown] };
      return {
        units: [...kept, ...resown],
        soilTiles: withEnriched(ctx.soilTiles, enrichedSlots, true),
      };
    }
    case "replant": {
      const old = ctx.units.find((unit) => unit.id === body.unitId);
      if (
        !old ||
        isLivestock(old.stock) ||
        old.soilSlot === null ||
        !isNow(old, "ready", ctx.nowMs, ctx.day) ||
        (ctx.seedStock[old.stock] ?? 0) < 1
      ) {
        return null;
      }
      const bed = ctx.soilTiles.find((tile) => tile.order === old.soilSlot);
      if (!bed) return null;
      const unit = optimisticallyStockedUnit({
        id: newOptimisticUnitId(),
        stock: old.stock,
        permanent: false,
        inGreenhouse: false,
        nowMs: ctx.nowMs,
        day: ctx.day,
        soilSlot: old.soilSlot,
        enriched: isSoilTileEnriched(bed),
      });
      return {
        units: [...ctx.units.filter((candidate) => candidate.id !== old.id), unit],
        seedStock: { ...ctx.seedStock, [old.stock]: (ctx.seedStock[old.stock] ?? 0) - 1 },
        ...(isSoilTileEnriched(bed)
          ? { soilTiles: withEnriched(ctx.soilTiles, new Set([old.soilSlot]), false) }
          : {}),
      };
    }
    case "stock": {
      // Livestock still pays Gold straight out of the purse, unchanged --
      // there is no seed shelf for a Hen Coop/Sheep Pen/Cattle Pen. A crop
      // spends one seed off the shelf instead; the Gold already left at
      // Ray's shop when the seed was bought, so guessing a Gold debit here
      // too would flash a spend that never happens.
      if (isLivestock(body.stock)) {
        const profile = debited(ctx, STACKACRES_CATALOGUE[body.stock].seedCost);
        if (!profile) return null;
        const unit = optimisticallyStockedUnit({
          id: newOptimisticUnitId(),
          stock: body.stock,
          permanent: false,
          inGreenhouse: false,
          nowMs: ctx.nowMs,
        day: ctx.day,
        });
        return { units: [...ctx.units, unit], profile };
      }
      const held = ctx.seedStock[body.stock] ?? 0;
      if (held < 1) return null;
      // A group-plant drop (`plantableTileGroup`, soil.ts): one provisional
      // unit per requested tile, up to however much seed is actually held --
      // the same "stops early, does not refuse outright" posture
      // `stockStackAcresGroup` takes server-side. A tile that resolves to no
      // slot, or one already claimed earlier in this same guess, is skipped
      // rather than guessed onto a random other bed (see that function's own
      // header on why scattering one crop off the block it was dropped on
      // would read as a bug).
      if (body.tiles && body.tiles.length > 1) {
        const soil = createSoilMap(ctx.soilTiles);
        const takenSlots = new Set(
          ctx.units.map((u) => u.soilSlot).filter((slot): slot is number => slot !== null),
        );
        const seenTiles = new Set<string>();
        const planted: StackAcresUnitSnapshot[] = [];
        for (const tile of body.tiles) {
          if (planted.length >= held) break;
          const tileKey = `${tile.tx},${tile.ty}`;
          if (seenTiles.has(tileKey)) continue;
          seenTiles.add(tileKey);
          const slot = soilSlotForTile(soil, tile.tx, tile.ty);
          if (slot === null || takenSlots.has(slot)) continue;
          takenSlots.add(slot);
          const bed = soilSlotTile(soil, slot);
          planted.push(
            optimisticallyStockedUnit({
              id: newOptimisticUnitId(),
              stock: body.stock,
              permanent: false,
              inGreenhouse: false,
              nowMs: ctx.nowMs,
              day: ctx.day,
              soilSlot: slot,
              enriched: bed !== null && isSoilTileEnriched(bed),
            }),
          );
        }
        if (planted.length === 0) return null;
        const sownSlots = new Set(planted.map((u) => u.soilSlot));
        const spends = ctx.soilTiles.some((t) => sownSlots.has(t.order) && isSoilTileEnriched(t));
        return {
          units: [...ctx.units, ...planted],
          seedStock: { ...ctx.seedStock, [body.stock]: held - planted.length },
          ...(spends ? { soilTiles: withEnriched(ctx.soilTiles, sownSlots, false) } : {}),
        };
      }
      // An open-air crop needs a free bed somewhere on the farm (2026-09-09,
      // `stockStackAcres`'s own gate) -- the same "is there ANY free slot"
      // question `assignSoilSlot` asks, since a tap that names no bed still
      // plants on the lowest free one. A farm with nothing tilled would
      // flash a sprout the server is about to refuse, so it guesses nothing.
      // Greenhouse crops stand on the glasshouse's own sub-grid instead.
      const taken = ctx.units
        .map((u) => u.soilSlot)
        .filter((slot): slot is number => slot !== null);
      if (body.inGreenhouse !== true && nextFreeSoilSlot(createSoilMap(ctx.soilTiles), taken) === null) {
        return null;
      }
      // The bed `onRadialSeed` tapped, if the tap named a real one this
      // client can see. Mirrors `assignSoilSlot`'s own "honor the tapped
      // tile, else fall through" -- a stale/bogus/already-taken tap leaves
      // `soilSlot` null exactly like a plain sidebar `onSeed` would, and
      // `cropSpot` (world.ts) scatters it in the Crop Fields until the real
      // response lands with the server's own answer. A good tap gets its
      // real slot immediately: without this the crop always rendered at a
      // scattered point and visibly jumped to its tile once the response
      // caught up, since 2026-09-10's `cropSpot` change made `soilSlot` the
      // only way a crop stands on a tile at all (see `CropPlacement`'s own
      // header).
      const tappedSlot =
        body.inGreenhouse !== true && body.tx !== undefined && body.ty !== undefined
          ? soilSlotForTile(createSoilMap(ctx.soilTiles), body.tx, body.ty)
          : null;
      const soilSlot = tappedSlot !== null && !taken.includes(tappedSlot) ? tappedSlot : null;
      const bed = soilSlot === null ? null : soilSlotTile(createSoilMap(ctx.soilTiles), soilSlot);
      const enriched = bed !== null && isSoilTileEnriched(bed);
      const unit = optimisticallyStockedUnit({
        id: newOptimisticUnitId(),
        stock: body.stock,
        permanent: false,
        inGreenhouse: body.inGreenhouse === true,
        nowMs: ctx.nowMs,
        day: ctx.day,
        soilSlot,
        enriched,
      });
      return {
        units: [...ctx.units, unit],
        seedStock: { ...ctx.seedStock, [body.stock]: held - 1 },
        ...(enriched && soilSlot !== null
          ? { soilTiles: withEnriched(ctx.soilTiles, new Set([soilSlot]), false) }
          : {}),
      };
    }
    case "buy-stock": {
      // Tier 1 is not sold outright at all (`stackacresStockOwnableOutright`),
      // so the server refuses this outright -- guess nothing.
      if (!stackacresStockOwnableOutright(body.stock)) return null;
      // Buying a crop outright plants it, so it needs a free bed the same way
      // sowing does (`buyStackAcresStock`'s own gate). Nothing tilled means
      // the server is about to refuse, so guess nothing.
      if (!isLivestock(body.stock)) {
        const taken = ctx.units
          .map((u) => u.soilSlot)
          .filter((slot): slot is number => slot !== null);
        if (nextFreeSoilSlot(createSoilMap(ctx.soilTiles), taken) === null) return null;
      }
      const profile = debited(ctx, stackacresStockPrice(body.stock));
      if (!profile) return null;
      const unit = optimisticallyStockedUnit({
        id: newOptimisticUnitId(),
        stock: body.stock,
        permanent: true,
        inGreenhouse: false,
        nowMs: ctx.nowMs,
        day: ctx.day,
      });
      return { units: [...ctx.units, unit], profile };
    }
    case "expand-capacity": {
      // Crops have no capacity to expand -- the server refuses it outright,
      // so guess nothing rather than flash a spend that never happens.
      if (!isLivestock(body.stock)) return null;
      const profile = debited(ctx, stackacresCapacityPrice(body.stock));
      if (!profile) return null;
      return { capacity: { ...ctx.capacity, [body.stock]: (ctx.capacity[body.stock] ?? 0) + 1 }, profile };
    }
    case "buy-feed": {
      const item = STACKACRES_FEED[body.itemId];
      if (!item) return null;
      // Discount the unit and THEN multiply, in that order -- buyStackAcresFeed
      // does the same, and the other order rounds differently because
      // applyInfluenceDiscount floors. Predicting the wrong one shows a debit
      // the server then corrects, which is the flicker this module exists to
      // avoid.
      const profile = debited(ctx, applyInfluenceDiscount(item.cost, ctx.influence) * body.quantity);
      if (!profile) return null;
      return { feed: ctx.feed + item.servings * body.quantity, profile };
    }
    case "upgrade-tool": {
      const next = nextToolTier(ctx.toolTier);
      const price = toolUpgradePrice(ctx.toolTier);
      if (!next || price === null) return null;
      const profile = debited(ctx, applyInfluenceDiscount(price, ctx.influence));
      if (!profile) return null;
      return { tool: next, profile };
    }
    case "buy-cutter": {
      const price = stackacresCutterDef(body.cutter).price;
      if (price === null || ctx.cutters.includes(body.cutter)) return null;
      const profile = debited(ctx, applyInfluenceDiscount(price, ctx.influence));
      if (!profile) return null;
      return { cutters: ownedStackAcresCutters([...ctx.cutters, body.cutter]), profile };
    }
    case "donate-secret-item": {
      if ((ctx.secrets.held[body.itemId] ?? 0) < 1) return null;
      return {
        secrets: { held: decrementHeldSecret(ctx.secrets.held, body.itemId), boostArmed: ctx.secrets.boostArmed },
        secretDonations: { ...ctx.secretDonations, [body.itemId]: true },
      };
    }
    case "consume-secret-item": {
      if (ctx.secrets.boostArmed || (ctx.secrets.held[body.itemId] ?? 0) < 1) return null;
      return {
        secrets: { held: decrementHeldSecret(ctx.secrets.held, body.itemId), boostArmed: true },
      };
    }
    case "trade-secret-item": {
      if ((ctx.secrets.held[body.itemId] ?? 0) < 1) return null;
      const target = nextUpkeepPaidAfterDiceTrade(ctx.upkeep.paidToday, ctx.upkeep.fee);
      if (target <= ctx.upkeep.paidToday) return null;
      return {
        secrets: { held: decrementHeldSecret(ctx.secrets.held, body.itemId), boostArmed: ctx.secrets.boostArmed },
        upkeep: { ...ctx.upkeep, paidToday: target, due: ctx.upkeep.fee - target },
      };
    }
    case "build-greenhouse": {
      // No material check here (this layer keeps no inventory state) --
      // an insufficient shelf refuses server-side and the snapshot restores.
      if (ctx.greenhouse) return null;
      return { greenhouse: { tx: body.tx, ty: body.ty } };
    }
    case "place-soil-tile": {
      // A hoe row guesses each bed the way a single press does, skipping
      // the ones that press would not dig, as the server does.
      let soilTiles = ctx.soilTiles;
      let cropFieldsUnlocked = ctx.cropFieldsUnlocked;
      for (const tile of body.tiles ?? [{ tx: body.tx, ty: body.ty }]) {
        const dug = predictedBed({ ...ctx, soilTiles }, tile.tx, tile.ty);
        if (!dug) continue;
        soilTiles = [...soilTiles, dug];
        // Breaking ground out in the wild land IS clearing the Crop Fields, and
        // the server records the flag off this same placement, so the browser
        // predicts it rather than waiting a round trip. `isWildSoilTile` is the
        // same check the server makes, so a bed in the yard never claims it.
        cropFieldsUnlocked ||= isWildSoilTile(tile.tx, tile.ty);
      }
      if (soilTiles === ctx.soilTiles) return null;
      return { soilTiles: [...soilTiles], cropFieldsUnlocked };
    }
    case "remove-soil-tile": {
      const existing = ctx.soilTiles.find((t) => t.tx === body.tx && t.ty === body.ty);
      if (!existing) return null;
      // Nothing is refunded; breaking ground was free to begin with.
      const soilTiles = ctx.soilTiles.filter((t) => t.tx !== body.tx || t.ty !== body.ty);
      // A crop standing on the lifted bed goes with it -- the same
      // `soilSlotOnTile` question stackacres-service.ts asks server-side
      // before it deletes the occupant for real. Reads `ctx.soilTiles`
      // (before the removal) so the bed is still there to be matched. No
      // refund of its seed cost either. Every OTHER crop stays exactly where
      // it is: a slot is a bed's own `order`, so a removal that misses a
      // crop leaves it alone.
      const soil = createSoilMap(ctx.soilTiles);
      const occupant = ctx.units.find(
        (unit) => unit.soilSlot !== null && soilSlotOnTile(soil, unit.soilSlot, body.tx, body.ty),
      );
      if (!occupant) return { soilTiles };
      return { soilTiles, units: withoutStackAcresUnit(ctx.units, occupant.id) };
    }
    case "move-soil-tile-group": {
      // Same pure planner the server runs (stackacres-service.ts's
      // `moveStackAcresSoilTileGroup`) against this same layout, so the
      // guess and the real answer only disagree when this read is stale.
      const soil = createSoilMap(ctx.soilTiles);
      const plan = planSoilGroupRelocation(
        soil,
        body.tx,
        body.ty,
        body.toTx,
        body.toTy,
        isHoeableSoilTile,
      );
      if (plan.kind !== "ok") return null;
      const cleared = clearedLandIds(ctx.landObstacles);
      const holding = new Set(plan.moves.map((move) => soilTileKey(move.from.tx, move.from.ty)));
      if (plan.moves.some(({ to }) => !holding.has(soilTileKey(to.tx, to.ty)) && overgrownSoilTile(to.tx, to.ty, cleared))) {
        return null;
      }
      if (!moveSoilTileGroup(soil, plan.moves)) return null;
      // Crop-free on purpose, same as place/remove-soil-tile above: no unit
      // moves here, only the beds -- a crop's `soilSlot` is its bed's own
      // `order`, not a coordinate, so it keeps resolving to the same bed
      // once that bed's tx/ty change (see soil.ts's `soilSlotSpot`).
      return { soilTiles: [...soil.values()] };
    }
    case "place-machine": {
      // One of each kind, and a flat cap -- the same two refusals the server
      // makes (`homestead_machines_one_per_kind`, `MACHINE_CAP`).
      if (ctx.machines.some((machine) => machine.kind === body.kind)) return null;
      if (ctx.machines.length >= MACHINE_CAP) return null;
      const profile = debited(ctx, MACHINE_CATALOGUE[body.kind].placeCost);
      if (!profile) return null;
      const machine: MachineView = {
        id: newOptimisticUnitId(),
        kind: body.kind,
        status: "idle",
        startedAt: null,
        readyAt: null,
        recipeId: null,
        unitsProcessing: 0,
        done: false,
        progress: null,
        autoFeedsLeft: body.kind === "feed_silo" ? FEED_SILO_DAILY_FEEDS : null,
        standingRecipe: null,
        kitchenSince: null,
        canStart: false,
      };
      return { profile, ...processingPatch(ctx, { machines: [...ctx.machines, machine] }) };
    }
    case "process": {
      const def = RECIPE_CATALOGUE[body.recipe];
      const machine = ctx.machines.find((candidate) => candidate.kind === def.machine);
      if (!machine || machine.status !== "idle") return null;
      if (isInstantRecipe(body.recipe)) {
        // One transaction on the server, one arithmetic step here.
        const applied = applyRecipeOptimistically(ctx.inventory, body.recipe, body.batches ?? 1);
        if (!applied.ok) return null;
        return processingPatch(ctx, { inventory: applied.next });
      }
      // A queued run: the input leaves now, the output arrives when `work`
      // collects it. The row itself becomes the queue entry, snapshotting
      // the recipe and yield exactly as `startStackAcresMachine` does.
      const batches = body.batches ?? 1;
      let inventory: StackAcresInventory | null = ctx.inventory;
      for (const input of def.inputs) {
        inventory = removeFromInventory(inventory, input.item, input.quantity * batches);
        if (!inventory) return null;
      }
      const working: MachineView = {
        ...machine,
        status: "working",
        startedAt: new Date(ctx.nowMs).toISOString(),
        readyAt: new Date(ctx.nowMs + def.processingMs * batches).toISOString(),
        recipeId: body.recipe,
        unitsProcessing: def.output.quantity * batches,
        done: false,
        progress: 0,
      };
      return processingPatch(ctx, {
        inventory,
        machines: ctx.machines.map((candidate) => (candidate.id === machine.id ? working : candidate)),
      });
    }
    case "eat": {
      const now = new Date(ctx.nowMs);
      if (energyAt(ctx.energy, now) >= ENERGY_MAX) return null;
      const inventory = removeFromInventory(ctx.inventory, body.item, 1);
      const energy = applyEnergyDelta(ctx.energy, FOOD_ENERGY[body.item], now);
      if (!inventory || !energy) return null;
      return { energy, ...processingPatch(ctx, { inventory }) };
    }
    case "catch-fish": {
      // Only the energy and the bait are predicted; which fish is the
      // server's own roll.
      const energy = applyEnergyDelta(ctx.energy, -drainedEnergy(FISHING_CAST_ENERGY, fitnessLevelOf(ctx)), new Date(ctx.nowMs));
      if (!energy) return null;
      if (!body.bait) return { energy };
      const inventory = removeFromInventory(ctx.inventory, FISHING_BAIT_ITEM, 1);
      return inventory ? { energy, ...processingPatch(ctx, { inventory }) } : null;
    }
    case "place-fence": {
      // The same refusals the server makes, so a piece never flashes up and
      // back down: open grass, no bed, no piece already, the cap, and the Wood.
      if (!isFenceableMapTile(body.tx, body.ty)) return null;
      if (!ownsMapTile(ctx, { mx: body.tx, my: body.ty })) return null;
      if (greenhouseCovers(ctx.greenhouse, body.tx, body.ty)) return null;
      if (ctx.built?.has(`${body.tx},${body.ty}`)) return null;
      if (ctx.fences.some((piece) => piece.tx === body.tx && piece.ty === body.ty)) return null;
      if (ctx.fences.length >= FENCE_CAP) return null;
      const bed = mapToSoilTile(body.tx, body.ty);
      if (ctx.soilTiles.some((tile) => tile.tx === bed.tx && tile.ty === bed.ty)) return null;
      const inventory = removeFromInventory(ctx.inventory, "wood", FENCE_WOOD_COST);
      if (!inventory) return null;
      return { fences: [...ctx.fences, { tx: body.tx, ty: body.ty }], ...processingPatch(ctx, { inventory }) };
    }
    case "remove-fence": {
      if (!ctx.fences.some((piece) => piece.tx === body.tx && piece.ty === body.ty)) return null;
      return {
        fences: ctx.fences.filter((piece) => piece.tx !== body.tx || piece.ty !== body.ty),
        ...processingPatch(ctx, { inventory: addToInventory(ctx.inventory, "wood", FENCE_WOOD_COST) }),
      };
    }
    case "place-animal": {
      // The server's own refusals, so an animal never lands and lifts back off.
      const unit = ctx.units.find((u) => u.id === body.unitId);
      if (!unit || !isHerdStock(unit.stock)) return null;
      const area = body.area ?? "homestead";
      const mapTx = area === "empire" ? FAR_FIELD_MAP_X + body.tx : body.tx;
      if (greenhouseCovers(ctx.greenhouse, mapTx, body.ty)) return null;
      if (ctx.built?.has(`${mapTx},${body.ty}`)) return null;
      const problem = herdPlacementProblem(mapTx, body.ty, {
        beds: new Set(ctx.soilTiles.map((tile) => {
          const { mx, my } = soilToMapTile(tile.tx, tile.ty);
          return herdKey(mx, my);
        })),
        fences: new Set(ctx.fences.map((piece) => herdKey(piece.tx, piece.ty))),
        animals: herdSquares(ctx.units, unit.id),
      }, area);
      if (problem) return null;
      return { units: ctx.units.map((u) => (u.id === unit.id ? { ...u, mapTx, mapTy: body.ty } : u)) };
    }
    case "settle-herd": {
      // Whoever fits is shown settled and looked after at once. The server checks each square again and skips
      // one that will not do, so its answer is what stands.
      const area = body.area ?? "homestead";
      const offset = area === "empire" ? FAR_FIELD_MAP_X : 0;
      const today = stackacresExchangeDay(new Date(ctx.nowMs));
      const moves = new Map(body.moves.map((move) => [move.unitId, move]));
      const taken = {
        beds: new Set(ctx.soilTiles.map((tile) => {
          const { mx, my } = soilToMapTile(tile.tx, tile.ty);
          return herdKey(mx, my);
        })),
        fences: new Set(ctx.fences.map((piece) => herdKey(piece.tx, piece.ty))),
        animals: herdSquares(ctx.units.filter((u) => !moves.has(u.id))),
      };
      const units = ctx.units.map((unit) => {
        const move = moves.get(unit.id);
        if (!move || !isHerdStock(unit.stock)) return unit;
        const mapTx = offset + move.tx;
        if (greenhouseCovers(ctx.greenhouse, mapTx, move.ty) || ctx.built?.has(`${mapTx},${move.ty}`)) return unit;
        if (herdPlacementProblem(mapTx, move.ty, taken, area)) return unit;
        taken.animals.add(herdKey(mapTx, move.ty));
        const here = { ...unit, mapTx, mapTy: move.ty };
        return unit.state === "mucked" || unit.caredOn === today ? here : optimisticallyCaredUnit(here, today);
      });
      return units.some((unit, i) => unit !== ctx.units[i]) ? { units } : null;
    }
    case "pick-up-animal": {
      const unit = ctx.units.find((u) => u.id === body.unitId);
      if (!unit || !isHerdStock(unit.stock)) return null;
      return { units: ctx.units.map((u) => (u.id === unit.id ? { ...u, mapTx: null, mapTy: null } : u)) };
    }
    case "work-land": {
      // One swing at something standing on land being cleared. Fully
      // predicted, and it has to be: this is the action a player repeats
      // dozens of times in a row, so a swing that waited on the server would
      // make clearing a field feel like filling in a form.
      const obstacle = landObstacle(body.obstacleId);
      if (!obstacle) return null;
      const now = new Date(ctx.nowMs);
      const damage = landSwingDamage(obstacle.kind, ctx.axe ?? STARTING_AXE_LEVEL);
      const swing = swingAtLandObstacle(obstacle.kind, landObstacleStateOf(ctx.landObstacles, obstacle), now, damage, landTreeThickness(obstacle));
      if (!swing) return null;
      // Energy first, same order the server keeps -- a swing nobody has the
      // energy for never happened, so nothing else here is guessed either.
      const energy = applyEnergyDelta(ctx.energy, -drainedEnergy(LAND_SWING_ENERGY, fitnessLevelOf(ctx)), now);
      if (!energy) return null;
      const landObstacles = withLandObstacleState(ctx.landObstacles, obstacle, swing.nextState);
      const inventory =
        swing.item && swing.quantity > 0 ? addToInventory(ctx.inventory, swing.item, swing.quantity) : ctx.inventory;
      return {
        energy,
        landObstacles,
        ...processingPatch(ctx, { inventory }),
        ...openedSectorPatch(ctx, obstacle.ground, landObstacles),
      };
    }
    case "chop-tree": {
      // Fully predicted, like a swing on land being cleared: the energy, the
      // tree's health, the Wood it pays and whether it comes down are all the
      // same arithmetic the server runs (./swing-preview.ts). The scene holds
      // a felled tree up until the blade lands.
      const now = new Date(ctx.nowMs);
      const swing = predictedTreeSwing(body.nodeId, ctx);
      if (!swing) return null;
      const energy = applyEnergyDelta(ctx.energy, -drainedEnergy(AXE_SWING_ENERGY, fitnessLevelOf(ctx)), now);
      if (!energy) return null;
      return {
        energy,
        woodNodes: ctx.woodNodes.map((node) => (node.nodeId === body.nodeId ? swungNode(node, swing) : node)),
        ...processingPatch(ctx, { inventory: addToInventory(ctx.inventory, "wood", swing.quantity) }),
      };
    }
    case "mine-stone": {
      // Fully predicted too. A boulder is shared by every farm, so another
      // player's swing can land first; the answer then says so and wins.
      const swing = predictedStoneSwing(body.nodeId, ctx);
      if (!swing) return null;
      return {
        stoneNodes: ctx.stoneNodes.map((node) => (node.nodeId === body.nodeId ? swungNode(node, swing) : node)),
        ...processingPatch(ctx, { inventory: addToInventory(ctx.inventory, "stone", swing.quantity) }),
      };
    }
    case "gather-forage": {
      // Fully predicted: nothing is rolled, so the energy this adds is the
      // energy the server will write. Someone already at the berry cap isn't
      // hungry and the bush stays full.
      const bush = ctx.forageNodes.find((node) => node.nodeId === body.nodeId);
      if (!bush || !bush.ready) return null;
      const now = new Date(ctx.nowMs);
      const gain = forageEnergyGain(energyAt(ctx.energy, now));
      const energy = gain > 0 ? applyEnergyDelta(ctx.energy, gain, now) : null;
      if (!energy) return null;
      return {
        energy,
        // Picked over right away, so the bush changes under the finger.
        forageNodes: ctx.forageNodes.map((node) =>
          node.nodeId === body.nodeId ? { ...node, ready: false, respawnProgress: 0 } : node,
        ),
      };
    }
    case "ship-livestock": {
      // Every ready hog and steer that is home leaves for the sale barn. The
      // Gold is the server's to say, same as a sale.
      const going = new Set(
        ctx.units.filter((u) => isMarketLivestock(u.stock) && !u.away && isNow(u, "ready", ctx.nowMs, ctx.day)).map((u) => u.id),
      );
      if (going.size === 0) return null;
      return { units: ctx.units.filter((u) => !going.has(u.id)) };
    }
    case "sell": {
      // Known-insufficient is a real refusal, not a guess -- refuse locally
      // rather than optimistically show a sale that cannot happen. So is the
      // wrong buyer.
      if (!buyerTakes(body.buyer, body.item)) return null;
      const inventory = removeFromInventory(ctx.inventory, body.item, body.quantity);
      if (!inventory) return null;
      // Gold is not predicted -- see this module's own header on why `sell`
      // takes the same posture `collect` always has.
      return processingPatch(ctx, { inventory });
    }
    case "fulfill-contract": {
      if (!ctx.contract || ctx.contract.status !== "open") return null;
      if (!ctx.profile) return null;
      const profile = ctx.profile.unlimitedGold
        ? ctx.profile
        : { ...ctx.profile, goldBalance: ctx.profile.goldBalance + ctx.contract.goldReward };
      return {
        profile,
        influence: ctx.influence + ctx.contract.influenceReward,
        contract: null,
      };
    }
    // The rest are dice rolls this browser cannot honestly guess (`collect`'s
    // own Gold, `tap-secret-zone`, `request-contract`, `work`), await their
    // own sheet's answer (`collect-vat`), or move nothing the
    // client keeps state for (`build-greenhouse`'s Gold and materials aside
    // from where it stands). See this module's own header.
    default:
      return null;
  }
}

/** What the response says to do with an optimistic patch that was applied. */
export type OptimisticOutcome = "reconcile" | "restore-refusal" | "restore-and-refetch";

/**
 * `reconcile`      -- the request succeeded; apply the full view, which
 *                     overwrites any wrong guess.
 * `restore-refusal`-- a clean refusal (a JSON body with a status): nothing
 *                     was written, so put the snapshot back, then overlay
 *                     whatever authoritative `round` the refusal carried.
 * `restore-and-refetch` -- the outcome is unknown (a dropped connection, a
 *                     5xx HTML page, an unparseable body): the write MAY have
 *                     committed, so put the snapshot back to stop showing a
 *                     guess and re-read the farm from the server.
 */
/**
 * What a swing at land being cleared will do, for the text that floats off it the moment the finger lands: what it
 * pays and how many swings the thing has left. The same math `predictStackAcresAction` uses, so the number shown is the
 * number the server is expected to pay. Null when the swing wouldn't land.
 */
/** What one swing at this tree will do, from the farm as it stands with every swing still in the air counted. */
export function predictedTreeSwing(nodeId: string, ctx: FarmPredictContext): SwingPreview | null {
  const node = ctx.woodNodes.find((candidate) => candidate.nodeId === nodeId);
  return previewTreeSwing(node, nodeId, ctx.axe ?? STARTING_AXE_LEVEL, levelForXp(ctx.skills?.forestry ?? 0), new Date(ctx.nowMs));
}

/** The same for a boulder at the Mine. */
export function predictedStoneSwing(nodeId: string, ctx: FarmPredictContext): SwingPreview | null {
  return previewStoneSwing(ctx.stoneNodes.find((candidate) => candidate.nodeId === nodeId));
}

/** A tree or boulder after one swing: its health down, or down and regrowing from the start. */
function swungNode<T extends WoodNodeSnapshot | StoneNodeSnapshot>(node: T, swing: SwingPreview): T {
  return swing.done
    ? { ...node, ready: false, hitsRemaining: 0, respawnProgress: 0 }
    : { ...node, ready: true, hitsRemaining: swing.left };
}

export function predictLandSwing(
  body: Action,
  ctx: FarmPredictContext,
): { item: MachineRawItem | null; quantity: number; swingsLeft: number; left: number; total: number; cleared: boolean } | null {
  if (body.action !== "work-land") return null;
  const obstacle = landObstacle(body.obstacleId);
  if (!obstacle) return null;
  const damage = landSwingDamage(obstacle.kind, ctx.axe ?? STARTING_AXE_LEVEL);
  const swing = swingAtLandObstacle(obstacle.kind, landObstacleStateOf(ctx.landObstacles, obstacle), new Date(ctx.nowMs), damage, landTreeThickness(obstacle));
  if (!swing) return null;
  const left = swing.nextState.hitsRemaining;
  return { item: swing.item, quantity: swing.quantity, swingsLeft: Math.ceil(left / damage), left, total: LAND_OBSTACLE_DEFS[obstacle.kind].hits, cleared: swing.cleared };
}

export function resolveOptimisticOutcome(input: {
  ok: boolean;
  hasJsonBody: boolean;
}): OptimisticOutcome {
  if (input.ok) return "reconcile";
  return input.hasJsonBody ? "restore-refusal" : "restore-and-refetch";
}

/** Beds on `slots` with their enriched flag set to `enriched`, the way a bean harvest or a sow leaves them. */
function withEnriched(
  tiles: readonly SoilTile[],
  slots: ReadonlySet<number | null>,
  enriched: boolean,
): SoilTile[] {
  return tiles.map((tile) =>
    slots.has(tile.order) && isSoilTileEnriched(tile) !== enriched ? { ...tile, enriched } : tile,
  );
}
