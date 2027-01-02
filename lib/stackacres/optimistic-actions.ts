/**
 * The client half of "assume the server said yes". Every predictor is a guess and the server's answer always wins.
 * Dice rolls are never guessed, so Gold from a collect waits for the real number.
 */

import { GREENHOUSE_SLOT_CAP } from "./greenhouse";
import { animalRoom, barnComfort } from "./barn";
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
  STACKACRES_MAX_EXTRA_CAP,
  stackacresCapacityMaterials,
  stackacresCapacityPrice,
  type SeedStock,
  type StackAcresStock,
} from "./catalogue";
import { stackacresStockOwnableOutright, stackacresStockPrice } from "./market";
import type { StackAcresContractRow } from "./contracts";
import type { SectorId } from "./sectors";
import { nextToolTier, toolUpgradePrice, type StackAcresToolTier } from "./equipment";
import { ownedStackAcresCutters, stackacresCutterDef, type StackAcresCutter } from "./cutters";
import { applyInfluenceDiscount } from "./influence-tiers";
import type { StackAcresUpkeepState } from "./upkeep";
import { forageEnergyGain, type ForageNodeSnapshot } from "./forage";
import {
  createSoilMap,
  nextFreeSoilSlot,
  plantSoilTile,
  soilSlotForTile,
  soilSlotOnTile,
  soilSlotTile,
  type SoilTile,
} from "./soil";
import { enrichesSoil, isSoilTileEnriched } from "./soil-enrich";
import { enrichmentHelps } from "./crop-days";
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
import { herdAway, herdMoved, type HerdMoved } from "./herd-risk";
import { isHoeableSoilTile, isWildSoilTile, mapToSoilTile, soilToMapTile } from "./hoeable";
import { herdKey, herdSquares, isHerdStock } from "./herd";
import { herdGroundCheck, herdLandings, type HerdGround } from "./herd-ground";
import { SETTLE_MAX } from "./herd-settle";
import { FAR_FIELD_MAP_X } from "./far-field-ground";
import { greenhouseCovers, type GreenhouseSite } from "./greenhouse-site";
import { PATH_CAP, PATH_KIND_DEFS, isPathableMapTile, type PathPiece } from "./cobblestone";
import { sprinklerKey, sprinklerWateredSquares, type Sprinkler } from "./sprinklers";
import { FENCE_CAP, FENCE_WOOD_COST, isFenceableMapTile, type FencePiece } from "./fences";
import { dogSquares, type GuardDog } from "./guard-dog";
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
  COOKING_ENERGY_PER_BATCH,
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
import { RECIPE_CATALOGUE, isInstantRecipe } from "./recipes";
import { isDish } from "./restaurant-menu";

export type MachineView = StackAcresMachineSnapshot & { canStart: boolean };

export interface FarmPredictContext {
  profile: PlayerProfile | null;
  goldBalance: number;
  unlimitedGold: boolean;
  units: StackAcresUnitSnapshot[];
  feed: number;
  water: number;
  waterCapacity?: number;
  energy: StackAcresEnergyAnchor;
  capacity: Partial<Record<StackAcresStock, number>>;
  seedStock: SeedStock;
  toolTier: StackAcresToolTier;
  axe?: AxeLevel;
  cutters: readonly StackAcresCutter[];
  sectors: SectorId[];
  upkeep: StackAcresUpkeepState;
  influence: number;
  contract: StackAcresContractRow | null;
  greenhouse: GreenhouseSite | null;
  built?: ReadonlySet<string>;
  cropFieldsUnlocked: boolean;
  soilTiles: readonly SoilTile[];
  forageNodes: readonly ForageNodeSnapshot[];
  landObstacles: readonly LandObstacleSnapshot[];
  woodNodes: readonly WoodNodeSnapshot[];
  stoneNodes: readonly StoneNodeSnapshot[];
  fences: readonly FencePiece[];
  paths: readonly PathPiece[];
  sprinklers: readonly Sprinkler[];
  guardDogs: readonly GuardDog[];
  ownedAcres?: readonly string[];
  inventory: StackAcresInventory;
  machines: readonly MachineView[];
  nowMs: number;
  skills?: SkillXp;
  day: number;
  /** Raining today, so a seed goes into wet ground. */
  rainy?: boolean;
}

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
  machines?: MachineView[];
}

function comfortOf(ctx: FarmPredictContext): number {
  return barnComfort(ctx.machines.some((machine) => machine.kind === "barn"));
}

function herdGroundOf(ctx: FarmPredictContext): HerdGround {
  return {
    beds: ctx.soilTiles, sprinklers: ctx.sprinklers, fences: ctx.fences, greenhouse: ctx.greenhouse,
    built: ctx.built ?? new Set(), cleared: clearedLandIds(ctx.landObstacles),
  };
}

/** `units` with who is missing worked out afresh, as moving an animal or a fence changes it at once (./herd-risk.ts). */
function withHerdAway(ctx: FarmPredictContext, units: readonly StackAcresUnitSnapshot[], fences = ctx.fences): StackAcresUnitSnapshot[] {
  const away = herdAway(units, new Set(fences.map((piece) => herdKey(piece.tx, piece.ty))), ctx.nowMs, ctx.guardDogs);
  return units.map((unit) => {
    const now = away.get(unit.id) ?? null;
    return now === (unit.away ?? null) ? unit : { ...unit, away: now };
  });
}

function movedOf(ctx: FarmPredictContext, unit: StackAcresUnitSnapshot): HerdMoved {
  return herdMoved(unit, unit.away != null, ctx.nowMs);
}

/** What a changed fence does to the herd, or nothing. */
function fencedPatch(ctx: FarmPredictContext, fences: FencePiece[]): FarmStatePatch {
  const units = withHerdAway(ctx, ctx.units, fences);
  return units.some((unit, i) => unit !== ctx.units[i]) ? { fences, units } : { fences };
}

/** Whether an animal or a dog lives on this map square. */
function animalLivesOn(ctx: FarmPredictContext, tx: number, ty: number): boolean {
  return herdSquares(ctx.units).has(herdKey(tx, ty)) || dogSquares(ctx.guardDogs).has(herdKey(tx, ty));
}

function predictedBed(ctx: FarmPredictContext, tx: number, ty: number): SoilTile | null {
  if (!isHoeableSoilTile(tx, ty)) return null;
  if (overgrownSoilTile(tx, ty, clearedLandIds(ctx.landObstacles))) return null;
  if (!ownsMapTile(ctx, soilToMapTile(tx, ty))) return null;
  const under = soilToMapTile(tx, ty);
  if (greenhouseCovers(ctx.greenhouse, under.mx, under.my)) return null;
  if (ctx.built?.has(`${under.mx},${under.my}`)) return null;
  const onMap = (piece: { tx: number; ty: number }) => piece.tx === under.mx && piece.ty === under.my;
  if (ctx.fences.some(onMap) || ctx.paths.some(onMap)) return null;
  if (ctx.sprinklers.some((piece) => piece.tx === tx && piece.ty === ty) || animalLivesOn(ctx, under.mx, under.my)) return null;
  const claimed = ctx.units.map((unit) => unit.soilSlot).filter((slot): slot is number => slot !== null);
  const result = plantSoilTile(createSoilMap(ctx.soilTiles), { tx, ty }, SOIL_DEFAULT_TIER, claimed);
  return result.kind === "created" ? result.tile : null;
}

function ownsMapTile(ctx: FarmPredictContext, tile: { mx: number; my: number }): boolean {
  if (!ctx.ownedAcres) return true;
  return acreGate(tile.mx, tile.my, new Set(ctx.ownedAcres)).ok;
}

function debited(ctx: FarmPredictContext, amount: number): PlayerProfile | null {
  if (!ctx.profile) return null;
  if (!ctx.unlimitedGold && ctx.goldBalance < amount) return null;
  return {
    ...ctx.profile,
    goldBalance: ctx.unlimitedGold ? ctx.profile.goldBalance : ctx.profile.goldBalance - amount,
  };
}

function fitnessLevelOf(ctx: { skills?: SkillXp }): number {
  return levelForXp(ctx.skills?.fitness ?? 0);
}

function isNow(unit: StackAcresUnitSnapshot, state: StackAcresUnitSnapshot["state"], ctx: FarmPredictContext): boolean {
  const now = withLocalClockUnit(unit, ctx.nowMs, ctx.day, comfortOf(ctx));
  // What the server last said still stands, unless it has gone hungry since, or lost that batch and begun another.
  return now.state === state || (unit.state === state && now.state !== "hungry" && now.startedAt === unit.startedAt);
}

/** Whether the pen has a place for one more, as the server counts it. */
function hasRoom(ctx: FarmPredictContext, stock: StackAcresStock): boolean {
  const hasBarn = ctx.machines.some((machine) => machine.kind === "barn");
  return ctx.units.filter((unit) => unit.stock === stock).length < animalRoom(ctx.capacity[stock] ?? 0, hasBarn);
}

/** What waters a seed as it goes into `bed`. */
function wateringOf(ctx: FarmPredictContext, bed: { tx: number; ty: number } | null): { irrigated: boolean; rainy: boolean } {
  return {
    irrigated: bed !== null && sprinklerWateredSquares(ctx.sprinklers).has(sprinklerKey(bed.tx, bed.ty)),
    rainy: ctx.rainy === true,
  };
}

const OPTIMISTIC_UNIT_PREFIX = "sa-optimistic-";

/** Must never reach the server: the units table keys on uuid. `act` resolves these to real ids before sending. */
export function isOptimisticUnitId(id: string): boolean {
  return id.startsWith(OPTIMISTIC_UNIT_PREFIX);
}

let optimisticUnitSeq = 0;
function newOptimisticUnitId(): string {
  optimisticUnitSeq += 1;
  return `${OPTIMISTIC_UNIT_PREFIX}${optimisticUnitSeq}`;
}

export function createsStackAcresUnit(body: Action): boolean {
  return body.action === "stock" || body.action === "buy-stock" || body.action === "replant";
}

export function unitIdsIn(body: Action): string[] {
  const ids: string[] = [];
  if ("unitId" in body) ids.push(body.unitId);
  if ("unitIds" in body && body.unitIds) ids.push(...body.unitIds);
  if (body.action === "pair-animals") ids.push(body.withId);
  if (body.action === "settle-herd") ids.push(...body.moves.map((move) => move.unitId));
  return ids;
}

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
    const anchor = resolve(body.unitId) ?? group?.[0] ?? null;
    if (anchor === null) return null;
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

function processingPatch(
  ctx: FarmPredictContext,
  next: { inventory?: StackAcresInventory; machines?: MachineView[] },
): Pick<FarmStatePatch, "contract" | "inventory" | "machines"> {
  const inventory = next.inventory ?? ctx.inventory;
  const machines = next.machines ?? [...ctx.machines];
  return {
    contract: ctx.contract,
    inventory,
    machines: machines.map((machine) => ({ ...machine, canStart: machine.status === "idle" && canStartMachine(inventory, machine.kind) })),
  };
}

function clearedLandIds(landObstacles: readonly LandObstacleSnapshot[]): Set<string> {
  return new Set(landObstacles.filter((snapshot) => snapshot.cleared).map((snapshot) => snapshot.id));
}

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

function fattened(unit: StackAcresUnitSnapshot, source: ServingSource | undefined): StackAcresUnitSnapshot {
  if (!source) return unit;
  const added = servingBonus(unit.stock, source, unit.feedBonus ?? 0);
  return added > 0 ? { ...unit, feedBonus: (unit.feedBonus ?? 0) + added } : unit;
}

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

export function predictStackAcresAction(
  body: Action,
  ctx: FarmPredictContext,
): FarmStatePatch | null {
  switch (body.action) {
    case "feed": {
      const unit = ctx.units.find((u) => u.id === body.unitId);
      if (!unit) return null;
      const plan = planServings([unit.stock], ctx.inventory, ctx.feed);
      if (plan.fed === 0) return null;
      return {
        units: ctx.units.map((u) => (u.id === unit.id ? fattened(optimisticallyFedUnit(u, ctx.nowMs, comfortOf(ctx)), plan.sources[0]) : u)),
        feed: ctx.feed - plan.feedUsed,
        ...shelfSpentPatch(ctx, plan),
      };
    }
    case "care": {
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
      const hungry = ctx.units
        .filter((u) => isNow(u, "hungry", ctx) && stockZone(u.stock) === body.zone)
        .map((u) => ({ u, since: withLocalClockUnit(u, ctx.nowMs, ctx.day, comfortOf(ctx)).hungryAt ?? "" }))
        .sort((a, b) => a.since.localeCompare(b.since))
        .map(({ u }) => u);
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
          return at === -1 ? u : fattened(optimisticallyFedUnit(u, ctx.nowMs, comfortOf(ctx)), plan.sources[at]);
        }),
        feed: ctx.feed - plan.feedUsed,
        ...shelfSpentPatch(ctx, plan),
      };
    }
    case "water": {
      const ids = body.unitIds && body.unitIds.length > 1 ? body.unitIds : [body.unitId];
      // On a wet day the server lets the rain land first: every thirsty bed outdoors, at no cost and with no bonus.
      const rained = new Set(ctx.rainy ? ctx.units.filter((u) => u.state === "dry" && u.housedIn !== "greenhouse").map((u) => u.id) : []);
      const targets = ctx.units.filter((u) => ids.includes(u.id) && !rained.has(u.id));
      const wateredCount = Math.min(targets.length, ctx.water);
      if (wateredCount < 1 && (targets.length > 0 || rained.size === 0)) return null;
      const watered = new Set(targets.slice(0, wateredCount).map((u) => u.id));
      return {
        units: ctx.units.map((u) => {
          if (rained.has(u.id)) return { ...optimisticallyWateredUnit(u, ctx.day), careBonus: u.careBonus };
          return watered.has(u.id) ? optimisticallyWateredUnit(u, ctx.day) : u;
        }),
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
      const targets = ctx.units.filter(
        (u) =>
          !isMarketLivestock(u.stock) &&
          isNow(u, "ready", ctx) &&
          (!body.unitIds || body.unitIds.includes(u.id)),
      );
      if (targets.length === 0) return null;
      const targetIds = new Set(targets.map((u) => u.id));
      const kept = ctx.units.filter((u) => !targetIds.has(u.id));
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
        !isNow(old, "ready", ctx) ||
        (ctx.seedStock[old.stock] ?? 0) < 1
      ) {
        return null;
      }
      const bed = ctx.soilTiles.find((tile) => tile.order === old.soilSlot);
      if (!bed) return null;
      // Beans feed the bed as they come out, in time for the seed that follows them.
      const enriched = (isSoilTileEnriched(bed) || enrichesSoil(old.stock)) && enrichmentHelps(old.stock);
      const unit = optimisticallyStockedUnit({
        id: newOptimisticUnitId(),
        stock: old.stock,
        permanent: false,
        inGreenhouse: false,
        nowMs: ctx.nowMs,
        day: ctx.day,
        soilSlot: old.soilSlot,
        enriched,
        ...wateringOf(ctx, bed),
      });
      return {
        units: [...ctx.units.filter((candidate) => candidate.id !== old.id), unit],
        seedStock: { ...ctx.seedStock, [old.stock]: (ctx.seedStock[old.stock] ?? 0) - 1 },
        ...(isSoilTileEnriched(bed) && enriched
          ? { soilTiles: withEnriched(ctx.soilTiles, new Set([old.soilSlot]), false) }
          : {}),
      };
    }
    case "stock": {
      if (isLivestock(body.stock)) {
        if (!hasRoom(ctx, body.stock)) return null;
        const profile = debited(ctx, STACKACRES_CATALOGUE[body.stock].seedCost);
        if (!profile) return null;
        const unit = optimisticallyStockedUnit({
          id: newOptimisticUnitId(),
          stock: body.stock,
          permanent: false,
          inGreenhouse: false,
          nowMs: ctx.nowMs,
          day: ctx.day,
          comfort: comfortOf(ctx),
        });
        return { units: [...ctx.units, unit], profile };
      }
      const held = ctx.seedStock[body.stock] ?? 0;
      if (held < 1) return null;
      // A tile that resolves to no slot, or one already claimed earlier in this same guess, is skipped rather than
      // guessed onto a random other bed (see that function's own header on why scattering one crop off the block
      // it was dropped on would read as a bug).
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
              enriched: bed !== null && isSoilTileEnriched(bed) && enrichmentHelps(body.stock),
              ...wateringOf(ctx, bed),
            }),
          );
        }
        if (planted.length === 0) return null;
        const sownSlots = new Set(planted.map((u) => u.soilSlot));
        const spends = enrichmentHelps(body.stock) && ctx.soilTiles.some((t) => sownSlots.has(t.order) && isSoilTileEnriched(t));
        return {
          units: [...ctx.units, ...planted],
          seedStock: { ...ctx.seedStock, [body.stock]: held - planted.length },
          ...(spends ? { soilTiles: withEnriched(ctx.soilTiles, sownSlots, false) } : {}),
        };
      }
      const free = GREENHOUSE_SLOT_CAP - ctx.units.filter((u) => u.housedIn === "greenhouse").length;
      if (body.inGreenhouse && free < 1) return null;
      if (body.inGreenhouse && body.beds && body.beds > 1) {
        const beds = Math.min(body.beds, held, free);
        if (beds < 1) return null;
        const planted = Array.from({ length: beds }, () =>
          optimisticallyStockedUnit({ id: newOptimisticUnitId(), stock: body.stock, permanent: false, inGreenhouse: true, nowMs: ctx.nowMs, day: ctx.day }),
        );
        return { units: [...ctx.units, ...planted], seedStock: { ...ctx.seedStock, [body.stock]: held - beds } };
      }
      const taken = ctx.units
        .map((u) => u.soilSlot)
        .filter((slot): slot is number => slot !== null);
      if (body.inGreenhouse !== true && nextFreeSoilSlot(createSoilMap(ctx.soilTiles), taken) === null) {
        return null;
      }
      const tappedSlot =
        body.inGreenhouse !== true && body.tx !== undefined && body.ty !== undefined
          ? soilSlotForTile(createSoilMap(ctx.soilTiles), body.tx, body.ty)
          : null;
      const soilSlot = tappedSlot !== null && !taken.includes(tappedSlot) ? tappedSlot : null;
      const bed = soilSlot === null ? null : soilSlotTile(createSoilMap(ctx.soilTiles), soilSlot);
      const enriched = bed !== null && isSoilTileEnriched(bed) && enrichmentHelps(body.stock);
      const unit = optimisticallyStockedUnit({
        id: newOptimisticUnitId(),
        stock: body.stock,
        permanent: false,
        inGreenhouse: body.inGreenhouse === true,
        nowMs: ctx.nowMs,
        day: ctx.day,
        soilSlot,
        enriched,
        ...wateringOf(ctx, bed),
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
      if (!stackacresStockOwnableOutright(body.stock)) return null;
      if (!isLivestock(body.stock)) {
        const taken = ctx.units
          .map((u) => u.soilSlot)
          .filter((slot): slot is number => slot !== null);
        if (nextFreeSoilSlot(createSoilMap(ctx.soilTiles), taken) === null) return null;
      }
      if (isLivestock(body.stock) && !hasRoom(ctx, body.stock)) return null;
      const profile = debited(ctx, stackacresStockPrice(body.stock));
      if (!profile) return null;
      const unit = optimisticallyStockedUnit({
        id: newOptimisticUnitId(),
        stock: body.stock,
        permanent: true,
        inGreenhouse: false,
        nowMs: ctx.nowMs,
        day: ctx.day,
        comfort: comfortOf(ctx),
      });
      return { units: [...ctx.units, unit], profile };
    }
    case "expand-capacity": {
      // Crops have no capacity to expand -- the server refuses it outright, so guess nothing rather than flash a
      // spend that never happens.
      if (!isLivestock(body.stock)) return null;
      const extra = ctx.capacity[body.stock] ?? 0;
      if (extra >= STACKACRES_MAX_EXTRA_CAP) return null;
      let inventory: StackAcresInventory | null = ctx.inventory;
      for (const { item, quantity } of stackacresCapacityMaterials(body.stock)) inventory = inventory && removeFromInventory(inventory, item, quantity);
      const profile = debited(ctx, stackacresCapacityPrice(body.stock));
      if (!profile || !inventory) return null;
      return { capacity: { ...ctx.capacity, [body.stock]: extra + 1 }, profile, ...processingPatch(ctx, { inventory }) };
    }
    case "buy-feed": {
      const item = STACKACRES_FEED[body.itemId];
      if (!item) return null;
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
    case "build-greenhouse": {
      if (ctx.greenhouse) return null;
      return { greenhouse: { tx: body.tx, ty: body.ty } };
    }
    case "place-soil-tile": {
      let soilTiles = ctx.soilTiles;
      let cropFieldsUnlocked = ctx.cropFieldsUnlocked;
      for (const tile of body.tiles ?? [{ tx: body.tx, ty: body.ty }]) {
        const dug = predictedBed({ ...ctx, soilTiles }, tile.tx, tile.ty);
        if (!dug) continue;
        soilTiles = [...soilTiles, dug];
        cropFieldsUnlocked ||= isWildSoilTile(tile.tx, tile.ty);
      }
      if (soilTiles === ctx.soilTiles) return null;
      return { soilTiles: [...soilTiles], cropFieldsUnlocked };
    }
    case "remove-soil-tile": {
      const existing = ctx.soilTiles.find((t) => t.tx === body.tx && t.ty === body.ty);
      if (!existing) return null;
      const soilTiles = ctx.soilTiles.filter((t) => t.tx !== body.tx || t.ty !== body.ty);
      const soil = createSoilMap(ctx.soilTiles);
      const occupant = ctx.units.find(
        (unit) => unit.soilSlot !== null && soilSlotOnTile(soil, unit.soilSlot, body.tx, body.ty),
      );
      if (!occupant) return { soilTiles };
      return { soilTiles, units: withoutStackAcresUnit(ctx.units, occupant.id) };
    }
    case "place-machine": {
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
        canStart: false,
      };
      return { profile, ...processingPatch(ctx, { machines: [...ctx.machines, machine] }) };
    }
    case "process": {
      const def = RECIPE_CATALOGUE[body.recipe];
      const machine = ctx.machines.find((candidate) => candidate.kind === def.machine);
      if (!machine || machine.status !== "idle") return null;
      const batches = body.batches ?? 1;
      let inventory: StackAcresInventory | null = ctx.inventory;
      for (const input of def.inputs) {
        inventory = removeFromInventory(inventory, input.item, input.quantity * batches);
        if (!inventory) return null;
      }
      const cost = isDish(body.recipe) ? batches * COOKING_ENERGY_PER_BATCH : 0;
      const remaining = cost ? applyEnergyDelta(ctx.energy, -cost, new Date(ctx.nowMs)) : null;
      if (cost && !remaining) return null;
      const energy = remaining ? { energy: remaining } : {};
      if (isInstantRecipe(body.recipe)) {
        return { ...energy, ...processingPatch(ctx, { inventory: addToInventory(inventory, def.output.item, def.output.quantity * batches) }) };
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
      return { ...energy, ...processingPatch(ctx, {
        inventory,
        machines: ctx.machines.map((candidate) => (candidate.id === machine.id ? working : candidate)),
      }) };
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
      const energy = applyEnergyDelta(ctx.energy, -drainedEnergy(FISHING_CAST_ENERGY, fitnessLevelOf(ctx)), new Date(ctx.nowMs));
      if (!energy) return null;
      if (!body.bait) return { energy };
      const inventory = removeFromInventory(ctx.inventory, FISHING_BAIT_ITEM, 1);
      return inventory ? { energy, ...processingPatch(ctx, { inventory }) } : null;
    }
    case "place-fence": {
      if (!isFenceableMapTile(body.tx, body.ty)) return null;
      if (!ownsMapTile(ctx, { mx: body.tx, my: body.ty })) return null;
      if (greenhouseCovers(ctx.greenhouse, body.tx, body.ty)) return null;
      if (ctx.built?.has(`${body.tx},${body.ty}`)) return null;
      if (ctx.fences.some((piece) => piece.tx === body.tx && piece.ty === body.ty)) return null;
      if (ctx.fences.length >= FENCE_CAP) return null;
      if (animalLivesOn(ctx, body.tx, body.ty)) return null;
      if (ctx.paths.some((piece) => piece.tx === body.tx && piece.ty === body.ty)) return null;
      const soil = mapToSoilTile(body.tx, body.ty);
      if (overgrownSoilTile(soil.tx, soil.ty, clearedLandIds(ctx.landObstacles))) return null;
      const onSoil = (piece: { tx: number; ty: number }) => piece.tx === soil.tx && piece.ty === soil.ty;
      if (ctx.soilTiles.some(onSoil) || ctx.sprinklers.some(onSoil)) return null;
      const inventory = removeFromInventory(ctx.inventory, "wood", FENCE_WOOD_COST);
      if (!inventory) return null;
      return { ...fencedPatch(ctx, [...ctx.fences, { tx: body.tx, ty: body.ty }]), ...processingPatch(ctx, { inventory }) };
    }
    case "remove-fence": {
      if (!ctx.fences.some((piece) => piece.tx === body.tx && piece.ty === body.ty)) return null;
      return {
        ...fencedPatch(ctx, ctx.fences.filter((piece) => piece.tx !== body.tx || piece.ty !== body.ty)),
        ...processingPatch(ctx, { inventory: addToInventory(ctx.inventory, "wood", FENCE_WOOD_COST) }),
      };
    }
    case "place-path": {
      if (!isPathableMapTile(body.tx, body.ty)) return null;
      if (!ownsMapTile(ctx, { mx: body.tx, my: body.ty })) return null;
      if (greenhouseCovers(ctx.greenhouse, body.tx, body.ty)) return null;
      if (ctx.built?.has(`${body.tx},${body.ty}`)) return null;
      if (ctx.paths.length >= PATH_CAP) return null;
      const square = (piece: { tx: number; ty: number }) => piece.tx === body.tx && piece.ty === body.ty;
      if (ctx.paths.some(square) || ctx.fences.some(square)) return null;
      const soil = mapToSoilTile(body.tx, body.ty);
      if (overgrownSoilTile(soil.tx, soil.ty, clearedLandIds(ctx.landObstacles))) return null;
      const onSoil = (piece: { tx: number; ty: number }) => piece.tx === soil.tx && piece.ty === soil.ty;
      if (ctx.soilTiles.some(onSoil) || ctx.sprinklers.some(onSoil)) return null;
      const kind = body.kind ?? "cobble";
      const paths = [...ctx.paths, { tx: body.tx, ty: body.ty, kind }];
      const { stone } = PATH_KIND_DEFS[kind];
      if (stone === 0) return { paths };
      const inventory = removeFromInventory(ctx.inventory, "stone", stone);
      return inventory ? { paths, ...processingPatch(ctx, { inventory }) } : null;
    }
    case "remove-path": {
      const laid = ctx.paths.find((piece) => piece.tx === body.tx && piece.ty === body.ty);
      if (!laid) return null;
      const paths = ctx.paths.filter((piece) => piece !== laid);
      const { stone } = PATH_KIND_DEFS[laid.kind];
      return stone === 0 ? { paths } : { paths, ...processingPatch(ctx, { inventory: addToInventory(ctx.inventory, "stone", stone) }) };
    }
    case "place-animal": {
      const unit = ctx.units.find((u) => u.id === body.unitId);
      if (!unit || !isHerdStock(unit.stock)) return null;
      const area = body.area ?? "homestead";
      const mapTx = area === "empire" ? FAR_FIELD_MAP_X + body.tx : body.tx;
      const problemAt = herdGroundCheck(herdGroundOf(ctx), area);
      if (problemAt(mapTx, body.ty, new Set([...herdSquares(ctx.units, unit.id), ...dogSquares(ctx.guardDogs)]))) return null;
      return { units: withHerdAway(ctx, ctx.units.map((u) => (u.id === unit.id ? { ...u, mapTx, mapTy: body.ty, ...movedOf(ctx, u) } : u))) };
    }
    case "settle-herd": {
      // Whoever fits is shown settled and looked after at once. The server checks each square again and skips
      // one that will not do, so its answer is what stands.
      const area = body.area ?? "homestead";
      const offset = area === "empire" ? FAR_FIELD_MAP_X : 0;
      const today = stackacresExchangeDay(new Date(ctx.nowMs));
      const moving = new Map<string, { unit: StackAcresUnitSnapshot; tx: number; ty: number }>();
      for (const move of body.moves.slice(0, SETTLE_MAX)) {
        const unit = ctx.units.find((u) => u.id === move.unitId);
        if (unit && isHerdStock(unit.stock) && !moving.has(unit.id)) moving.set(unit.id, { unit, tx: offset + move.tx, ty: move.ty });
      }
      const standing = new Set([...herdSquares(ctx.units.filter((u) => !moving.has(u.id))), ...dogSquares(ctx.guardDogs)]);
      const problemAt = herdGroundCheck(herdGroundOf(ctx), area);
      const landed = new Map(
        herdLandings([...moving.values()], standing, (tx, ty, held) => problemAt(tx, ty, held) === null).map((move) => [move.unit.id, move]),
      );
      const units = ctx.units.map((unit) => {
        const move = landed.get(unit.id);
        if (!move) return unit;
        const stayed = unit.mapTx === move.tx && unit.mapTy === move.ty;
        const here = stayed ? unit : { ...unit, mapTx: move.tx, mapTy: move.ty, ...movedOf(ctx, unit) };
        return unit.state === "mucked" || unit.caredOn === today ? here : optimisticallyCaredUnit(here, today);
      });
      return landed.size > 0 ? { units: withHerdAway(ctx, units) } : null;
    }
    case "pick-up-animal": {
      const unit = ctx.units.find((u) => u.id === body.unitId);
      if (!unit || !isHerdStock(unit.stock)) return null;
      return { units: withHerdAway(ctx, ctx.units.map((u) => (u.id === unit.id ? { ...u, mapTx: null, mapTy: null, ...movedOf(ctx, u) } : u))) };
    }
    case "work-land": {
      const obstacle = landObstacle(body.obstacleId);
      if (!obstacle) return null;
      const now = new Date(ctx.nowMs);
      const damage = landSwingDamage(obstacle.kind, ctx.axe ?? STARTING_AXE_LEVEL);
      const swing = swingAtLandObstacle(obstacle.kind, landObstacleStateOf(ctx.landObstacles, obstacle), now, damage, landTreeThickness(obstacle));
      if (!swing) return null;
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
      const swing = predictedStoneSwing(body.nodeId, ctx);
      if (!swing) return null;
      const energy = applyEnergyDelta(ctx.energy, -drainedEnergy(LAND_SWING_ENERGY, fitnessLevelOf(ctx)), new Date(ctx.nowMs));
      if (!energy) return null;
      return {
        energy,
        stoneNodes: ctx.stoneNodes.map((node) => (node.nodeId === body.nodeId ? swungNode(node, swing) : node)),
        ...processingPatch(ctx, { inventory: addToInventory(ctx.inventory, "stone", swing.quantity) }),
      };
    }
    case "gather-forage": {
      const bush = ctx.forageNodes.find((node) => node.nodeId === body.nodeId);
      if (!bush || !bush.ready) return null;
      const now = new Date(ctx.nowMs);
      const gain = forageEnergyGain(energyAt(ctx.energy, now));
      const energy = gain > 0 ? applyEnergyDelta(ctx.energy, gain, now) : null;
      if (!energy) return null;
      return {
        energy,
        forageNodes: ctx.forageNodes.map((node) =>
          node.nodeId === body.nodeId ? { ...node, ready: false, respawnProgress: 0 } : node,
        ),
      };
    }
    case "ship-livestock": {
      const going = new Set(
        ctx.units.filter((u) => isMarketLivestock(u.stock) && !u.away && isNow(u, "ready", ctx)).map((u) => u.id),
      );
      if (going.size === 0) return null;
      return { units: ctx.units.filter((u) => !going.has(u.id)) };
    }
    case "sell": {
      if (!buyerTakes(body.buyer, body.item)) return null;
      const inventory = removeFromInventory(ctx.inventory, body.item, body.quantity);
      if (!inventory) return null;
      return processingPatch(ctx, { inventory });
    }
    case "fulfill-contract": {
      const open = ctx.contract;
      if (!open || open.status !== "open") return null;
      if (body.contractId !== undefined && body.contractId !== open.id) return null;
      if (!ctx.profile) return null;
      // The server takes the goods and refuses without them. A guess that kept them showed the goods and the pay.
      const inventory = removeFromInventory(ctx.inventory, open.item, open.quantity);
      if (!inventory) return null;
      const profile = ctx.profile.unlimitedGold
        ? ctx.profile
        : { ...ctx.profile, goldBalance: ctx.profile.goldBalance + open.goldReward };
      return {
        profile,
        influence: ctx.influence + open.influenceReward,
        ...processingPatch(ctx, { inventory }),
        contract: null,
      };
    }
    default:
      return null;
  }
}

export function predictedTreeSwing(nodeId: string, ctx: FarmPredictContext): SwingPreview | null {
  const node = ctx.woodNodes.find((candidate) => candidate.nodeId === nodeId);
  return previewTreeSwing(node, nodeId, ctx.axe ?? STARTING_AXE_LEVEL, levelForXp(ctx.skills?.forestry ?? 0), new Date(ctx.nowMs));
}

export function predictedStoneSwing(nodeId: string, ctx: FarmPredictContext): SwingPreview | null {
  return previewStoneSwing(ctx.stoneNodes.find((candidate) => candidate.nodeId === nodeId));
}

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

function withEnriched(
  tiles: readonly SoilTile[],
  slots: ReadonlySet<number | null>,
  enriched: boolean,
): SoilTile[] {
  return tiles.map((tile) =>
    slots.has(tile.order) && isSoilTileEnriched(tile) !== enriched ? { ...tile, enriched } : tile,
  );
}
