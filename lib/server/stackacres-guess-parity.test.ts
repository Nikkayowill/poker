import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

// Rain, temperament and a harvest's luck all follow the ids, so they are counted out rather than drawn.
const seededId = vi.hoisted(() => {
  let count = 0;
  return () => {
    count += 1;
    const hex = [1, 2, 3, 4].map((salt) => (Math.imul(count ^ (salt * 0x9e3779b9), 2654435761) >>> 0).toString(16).padStart(8, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}` as const;
  };
});
const seeded = vi.hoisted(() => async (original: () => Promise<typeof import("node:crypto")>) => ({ ...(await original()), randomUUID: seededId }));
vi.mock("node:crypto", seeded);
vi.mock("crypto", seeded);

/**
 * The browser paints what it thinks an action did before the server answers (lib/stackacres/optimistic-actions.ts).
 * This plays seeded random farm work through both and compares every field the browser guessed.
 *
 * `STACKACRES_PARITY_FARMS=100` plays more farms than the usual few, and `STACKACRES_PARITY_FROM=101` other ones.
 */

import { mulberry32 } from "@/lib/seeded-random";
import { barnComfort } from "@/lib/stackacres/barn";
import { STACKACRES_DAY_MS, growDayAt } from "@/lib/stackacres/clock";
import { STACKACRES_CATALOGUE, isLivestock, type StackAcresCrop, type StackAcresStock } from "@/lib/stackacres/catalogue";
import type { Action } from "@/lib/stackacres/farm-actions";
import { isHoeableMapTile, mapToSoilTile } from "@/lib/stackacres/hoeable";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "@/lib/stackacres/homestead-ground";
import { predictStackAcresAction, type FarmPredictContext, type FarmStatePatch } from "@/lib/stackacres/optimistic-actions";
import { builtSquares } from "@/lib/stackacres/building-ground";
import { isHerdMapTile, isHerdStock } from "@/lib/stackacres/herd";
import { RECIPE_IDS } from "@/lib/stackacres/recipes";
import { SECTOR_LADDER } from "@/lib/stackacres/sectors";
import { stockZone } from "@/lib/stackacres/world";
import { withLocalClockUnit, type StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import { adjustGold, ensureProfile } from "./profile-store";
import {
  beginStackAcresDay, buyStackAcresFeed, buyStackAcresSeed, buyStackAcresStock, careForStackAcresAnimal, drawStackAcresWater, expandStackAcresCapacity,
  placeStackAcresSprinklerPiece, feedStackAcres, feedStackAcresPen, harvestStackAcres, placeStackAcresMachine, placeStackAcresSoilTile, readStackAcres, removeStackAcresSoilTile,
  buildStackAcresGreenhouse, buyStackAcresGuardDog, pickUpStackAcresAnimal, placeStackAcresAnimal, placeStackAcresFencePiece, placeStackAcresPathPiece, processStackAcresRecipeAction,
  removeStackAcresFencePiece, removeStackAcresPathPiece, settleStackAcresHerd, stockStackAcresGreenhouse, stockStackAcresGroup,
  replantStackAcres, retireStackAcresStock, runStackAcresAction, stockStackAcres, waterStackAcres, waterStackAcresGroup, type StackAcresView,
} from "./stackacres-service";
import {
  adjustStackAcresInventory, createStackAcresUnit, recordStackAcresCropFieldsUnlocked, recordStackAcresSectorCleared,
} from "./stackacres-store";

const START = Date.UTC(2026, 5, 1, 9);
const CROPS: readonly StackAcresCrop[] = ["carrot", "wheat", "green_bean", "potato", "corn"];

const comfortOf = (view: StackAcresView) => barnComfort(view.machines.some((machine) => machine.kind === "barn"));

function contextOf(view: StackAcresView, now: Date): FarmPredictContext {
  return {
    ...view, goldBalance: view.profile.goldBalance, unlimitedGold: false, toolTier: view.tool, waterCapacity: undefined, built: builtSquares(view.empire.buildings), rainy: view.rainyDays.includes(growDayAt(now.getTime(), view.clock.offsetMs)),
    ownedAcres: view.acres.owned, nowMs: now.getTime(), day: growDayAt(now.getTime(), view.clock.offsetMs),
  };
}

function serve(token: string, action: Action, now: Date): Promise<unknown> {
  switch (action.action) {
    case "feed": return feedStackAcres(token, action.unitId, now);
    case "feed-pen": return feedStackAcresPen(token, action.zone, now);
    case "care": return careForStackAcresAnimal(token, action.unitId, now);
    case "water": return action.unitIds && action.unitIds.length > 1 ? waterStackAcresGroup(token, action.unitIds, now) : waterStackAcres(token, action.unitId, now);
    case "draw-water": return drawStackAcresWater(token, now);
    case "collect": return harvestStackAcres(token, { unitIds: action.unitIds }, now);
    case "replant": return replantStackAcres(token, action.unitId, now);
    case "stock":
      if (action.inGreenhouse) return action.beds && action.beds > 1 ? stockStackAcresGreenhouse(token, { stock: action.stock, beds: action.beds }, now) : stockStackAcres(token, { stock: action.stock, inGreenhouse: true }, now);
      if (action.tiles && action.tiles.length > 1) return stockStackAcresGroup(token, { stock: action.stock, tiles: action.tiles }, now);
      return stockStackAcres(token, { stock: action.stock, tile: action.tx === undefined ? null : { tx: action.tx, ty: action.ty! } }, now);
    case "buy-stock": return buyStackAcresStock(token, { stock: action.stock }, now);
    case "expand-capacity": return expandStackAcresCapacity(token, action.stock, now);
    case "retire": return retireStackAcresStock(token, action.unitId, now);
    case "buy-feed": return buyStackAcresFeed(token, { itemId: action.itemId, quantity: action.quantity }, now);
    case "process": return processStackAcresRecipeAction(token, action.recipe, now, action.batches);
    case "place-soil-tile": return placeStackAcresSoilTile(token, action, now);
    case "place-fence": return placeStackAcresFencePiece(token, action, now);
    case "remove-fence": return removeStackAcresFencePiece(token, action, now);
    case "place-path": return placeStackAcresPathPiece(token, action, now);
    case "remove-path": return removeStackAcresPathPiece(token, action, now);
    case "place-animal": return placeStackAcresAnimal(token, action, now);
    case "pick-up-animal": return pickUpStackAcresAnimal(token, action, now);
    case "settle-herd": return settleStackAcresHerd(token, action, now);
    case "remove-soil-tile": return removeStackAcresSoilTile(token, { tx: action.tx, ty: action.ty }, now);
    default: throw new Error(`No server call for ${action.action}`);
  }
}

/** What a player can see of one unit. Ids of new ones differ, so a unit is known by its stock and bed. */
function looksLike(unit: StackAcresUnitSnapshot, now: Date, day: number, comfort: number) {
  const shown = withLocalClockUnit(unit, now.getTime(), day, comfort);
  const crop = !isLivestock(unit.stock);
  return {
    state: shown.state, away: shown.away ?? null, permanent: unit.permanent, housedIn: unit.housedIn,
    soilSlot: unit.soilSlot, square: [unit.mapTx ?? null, unit.mapTy ?? null], moved: [unit.movedOn ?? null, unit.movedLost ?? false], careBonus: unit.careBonus ?? 0, careStreak: unit.careStreak ?? 0, caredOn: unit.caredOn ?? null, feedBonus: unit.feedBonus ?? 0,
    ...(crop
      ? { growDays: shown.growDays, daysGrown: shown.daysGrown, progress: shown.progress?.toFixed(3), wet: shown.isWatered }
      : { hungryAt: shown.hungryAt, readyAt: shown.readyAt, startedAt: shown.startedAt }),
  };
}

function differences(guess: FarmStatePatch, held: readonly StackAcresUnitSnapshot[], view: StackAcresView, now: Date): string[] {
  const out: string[] = [];
  const say = (what: string, guessed: unknown, real: unknown) => {
    if (JSON.stringify(guessed) !== JSON.stringify(real)) out.push(`${what}: guessed ${JSON.stringify(guessed)}, was ${JSON.stringify(real)}`);
  };
  const day = growDayAt(now.getTime(), view.clock.offsetMs);
  if (guess.units) {
    const real = new Map(view.units.map((unit) => [unit.id, unit]));
    const fresh = view.units.filter((unit) => !guess.units!.some((mine) => mine.id === unit.id));
    for (const mine of guess.units) {
      // Left as it was, so nothing was guessed of it.
      if (held.includes(mine)) continue;
      const at = fresh.findIndex((unit) => unit.stock === mine.stock);
      const theirs = real.get(mine.id) ?? (at === -1 ? undefined : fresh.splice(at, 1)[0]);
      if (!theirs) { out.push(`${mine.stock}: guessed, not there`); continue; }
      const [a, b] = [mine, theirs].map((unit) => looksLike(unit, now, day, comfortOf(view))) as Record<string, unknown>[];
      for (const key of Object.keys(b)) say(`${mine.stock} ${key}`, a[key], b[key]);
    }
    for (const unit of fresh) out.push(`${unit.stock}: there, not guessed`);
  }
  if (guess.profile) say("gold", guess.profile.goldBalance, view.profile.goldBalance);
  for (const key of ["feed", "water"] as const) if (guess[key] !== undefined) say(key, guess[key], view[key]);
  for (const key of ["inventory", "seedStock", "capacity"] as const) {
    const [mine, theirs] = [guess[key], view[key]] as (Record<string, number> | undefined)[];
    if (mine) for (const item of new Set([...Object.keys(mine), ...Object.keys(theirs!)])) say(`${key} ${item}`, mine[item] ?? 0, theirs![item] ?? 0);
  }
  if (guess.soilTiles) {
    const beds = (tiles: StackAcresView["soilTiles"]) => tiles.map((tile) => `${tile.order}:${tile.tx},${tile.ty}:${tile.enriched === true}`).sort();
    say("beds", beds(guess.soilTiles), beds(view.soilTiles));
  }
  for (const key of ["fences", "paths"] as const) {
    const sorted = (pieces: readonly object[]) => pieces.map((piece) => JSON.stringify(Object.entries(piece).sort())).sort();
    if (guess[key]) say(key, sorted(guess[key]), sorted(view[key]));
  }
  if (guess.machines) {
    const shown = (machines: FarmPredictContext["machines"]) => machines.map(({ kind, status, readyAt, recipeId, unitsProcessing, canStart }) => ({ kind, status, readyAt, recipeId, unitsProcessing, canStart }));
    say("machines", shown(guess.machines), shown(view.machines));
  }
  return out;
}

async function playFarm(seed: number, steps: number, found: Map<string, string>, tried: Map<string, number>): Promise<void> {
  const random = mulberry32(seed);
  const pick = <T,>(from: readonly T[]): T | undefined => from[Math.floor(random() * from.length)];
  let now = new Date(START + seed * 7_919_000);
  const token = seededId();
  const { id, goldBalance } = await ensureProfile(token);
  await adjustGold(id, 2_000_000 - goldBalance);
  for (const sector of SECTOR_LADDER) await recordStackAcresSectorCleared(id, sector, now);
  await recordStackAcresCropFieldsUnlocked(id, now);
  for (const [item, many] of [["wood", 200], ["stone", 200], ["straw", 25], ["spinach", 4], ["wheat", 5], ["corn", 6], ["cattle_feed", 5], ["flour", 40], ["cloth", 40]] as const) await adjustStackAcresInventory(id, item, many);
  if (seed % 2 === 0) await placeStackAcresMachine(token, "barn", now);
  await placeStackAcresMachine(token, "mill", now).catch(() => null);
  let beds = 0;
  for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT && beds < 10; ty += 1) {
    for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH && beds < 10; tx += 1) {
      if (!isHoeableMapTile(tx, ty)) continue;
      const tile = mapToSoilTile(tx, ty);
      const put = beds === 4 && seed % 3 === 0 ? placeStackAcresSprinklerPiece(token, { ...tile, kind: "wooden" }, now) : placeStackAcresSoilTile(token, tile, now);
      if (await put.catch(() => null)) beds += 1;
    }
  }
  for (const crop of CROPS) await buyStackAcresSeed(token, { crop, quantity: 9 }, now).catch(() => null);
  const def = STACKACRES_CATALOGUE.hen;
  for (let i = 0; i < 2; i += 1) {
    await createStackAcresUnit(id, { stock: "hen", stake: def.seedCost, yieldQuantity: 1, startedAt: now, readyAt: new Date(now.getTime() + def.durationMs), lastFedAt: now, lastWateredAt: null, permanent: true });
  }
  for (const stock of ["pig", "cattle"] as const) await buyStackAcresStock(token, { stock }, now);
  await buyStackAcresFeed(token, { itemId: "feed_sack", quantity: 3 }, now);
  // Things to bump into, close together so that they often are.
  const yard: { tx: number; ty: number }[] = [];
  for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT; ty += 1) for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH; tx += 1) if (isHerdMapTile(tx, ty)) yard.push({ tx, ty });
  const corner = yard[Math.floor(random() * yard.length)];
  const near = yard.filter((at) => Math.hypot(at.tx - corner.tx, at.ty - corner.ty) < 4);
  await buyStackAcresGuardDog(token, pick(near)!, now).catch(() => null);
  await placeStackAcresSprinklerPiece(token, { ...mapToSoilTile(corner.tx, corner.ty), kind: "wooden" }, now).catch(() => null);
  if (seed % 2 === 1) {
    for (const at of yard) if (await buildStackAcresGreenhouse(token, at, now).catch(() => null)) break;
  }
  let view = await readStackAcres(token, now);

  for (let step = 0; step < steps; step += 1) {
    const before = growDayAt(now.getTime(), view.clock.offsetMs);
    now = new Date(now.getTime() + Math.floor(random() ** 3 * (random() < 0.15 ? 20 * 3_600_000 : STACKACRES_DAY_MS)) + 1000);
    // The browser asks the farm to begin its day as one turns.
    if (growDayAt(now.getTime(), view.clock.offsetMs) !== before) view = await beginStackAcresDay(token, now);
    const context = contextOf(view, now);
    const today = view.units.map((unit) => withLocalClockUnit(unit, now.getTime(), context.day, comfortOf(view)));
    const crops = today.filter((unit) => !isLivestock(unit.stock));
    const animals = today.filter((unit) => isLivestock(unit.stock));
    const dry = crops.filter((unit) => unit.state === "dry");
    const bare = view.soilTiles.filter((tile) => !crops.some((unit) => unit.soilSlot === tile.order));
    const hungry = pick(animals.filter((unit) => unit.state === "hungry"));
    const ready = today.filter((unit) => unit.state === "ready");
    const spot = pick(bare);
    const herd = animals.filter((unit) => isHerdStock(unit.stock));
    const square = pick(near)!;
    const ground = mapToSoilTile(square.tx, square.ty);
    const options: (Action | null | undefined | false)[] = [
      hungry && { action: "feed", unitId: hungry.id },
      hungry && { action: "feed-pen", zone: stockZone(hungry.stock) },
      animals.length > 0 && { action: "care", unitId: pick(animals)!.id },
      dry.length > 0 && { action: "water", unitId: dry[0].id },
      dry.length > 1 && { action: "water", unitId: dry[0].id, unitIds: dry.map((unit) => unit.id) },
      view.water < 10 && { action: "draw-water" },
      ready.length > 0 && { action: "collect" },
      ready.length > 0 && { action: "collect", unitIds: [ready[0].id] },
      ready.some((unit) => !isLivestock(unit.stock)) && { action: "replant", unitId: ready.find((unit) => !isLivestock(unit.stock))!.id },
      spot && { action: "stock", stock: pick(CROPS)!, tx: spot.tx, ty: spot.ty },
      random() < 0.3 && { action: "stock", stock: pick<StackAcresStock>(["hog", "steer", "pig"])! },
      random() < 0.1 && { action: "buy-stock", stock: pick<StackAcresStock>(["pig", "cattle"])! },
      random() < 0.1 && { action: "expand-capacity", stock: "hog" },
      random() < 0.05 && { action: "retire", unitId: pick(animals)?.id ?? "" },
      view.feed < 5 && { action: "buy-feed", itemId: "feed_sack", quantity: 1 },
      random() < 0.3 && herd.length > 0 && { action: "place-animal", unitId: pick(herd)!.id, ...square },
      random() < 0.3 && herd.length > 0 && { action: "settle-herd", moves: herd.map((unit) => ({ unitId: unit.id, ...pick(near)! })) },
      random() < 0.1 && herd.length > 0 && { action: "pick-up-animal", unitId: pick(herd)!.id },
      random() < 0.2 && { action: "place-fence", ...square },
      random() < 0.2 && { action: "remove-fence", ...(pick(view.fences) ?? square) },
      random() < 0.2 && { action: "place-path", ...square },
      random() < 0.2 && { action: "remove-path", ...(pick(view.paths) ?? square) },
      random() < 0.1 && { action: "place-soil-tile", ...ground },
      view.greenhouse !== null && random() < 0.4 && { action: "stock", stock: pick(CROPS)!, inGreenhouse: true, ...(random() < 0.5 ? { beds: 2 + Math.floor(random() * 6) } : {}) },
      bare.length > 1 && random() < 0.4 && { action: "stock", stock: pick(CROPS)!, tiles: bare.slice(0, 4).map(({ tx, ty }) => ({ tx, ty })) },
      random() < 0.2 && { action: "process", recipe: pick(RECIPE_IDS)!, ...(random() < 0.5 ? { batches: 2 } : {}) },
      random() < 0.05 && spot && { action: "remove-soil-tile", tx: spot.tx, ty: spot.ty },
    ];
    const action = pick(options.filter((option): option is Action => Boolean(option)));
    if (!action) continue;
    const guess = predictStackAcresAction(action, context);
    const kind = action.action;
    tried.set(kind, (tried.get(kind) ?? 0) + 1);
    let refused: string | null = null;
    await runStackAcresAction(token, null, kind, async () => (await serve(token, action, now)) as never, now).catch((error: Error) => { refused = error.message; });
    view = await readStackAcres(token, now);
    if (!guess) continue;
    const wrong = refused === null ? differences(guess, context.units, view, now) : [`refused: ${refused}`];
    for (const line of wrong) {
      const key = `${kind} | ${line.split(":")[0]}`;
      if (!found.has(key)) found.set(key, `farm ${seed} step ${step} ${line} from ${JSON.stringify(action)}`);
    }
  }
}

describe("what the browser shows before the server answers", () => {
  it("is what the server then says, for seeded random farm work", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const found = new Map<string, string>();
    const tried = new Map<string, number>();
    const farms = Number(process.env.STACKACRES_PARITY_FARMS ?? 6);
    const from = Number(process.env.STACKACRES_PARITY_FROM ?? 1);
    for (let seed = from; seed < from + farms; seed += 1) await playFarm(seed, 120, found, tried);
    vi.useRealTimers();
    if (process.env.STACKACRES_PARITY_FARMS) console.log(JSON.stringify([...tried]));
    expect([...found.values()]).toEqual([]);
  }, 60_000);
});
