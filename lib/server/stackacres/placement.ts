import "server-only";

/**
 * Things that stand on the map: fences, animals and their round-up, guard dogs and the cat, buildings, and
 * buying acres.
 */

import { ensureProfile, spendConfirmedGoldByProfile } from "../profile-store";
import { FENCE_FULL, FENCE_NEEDS_WOOD, FENCE_NOT_HERE, henHomeMissing, isFenceableMapTile } from "@/lib/stackacres/fences";
import {
  careStackAcresUnit,
  listStackAcresLandObstacleStates,
  listStackAcresUnits,
  readStackAcresGreenhouse,
  readStackAcresSecretLedgerQty,
  recordStackAcresCat,
  setStackAcresUnitPosition,
  type StoredStackAcresUnit,
} from "../stackacres-store";
import { listStackAcresSoilTiles } from "../stackacres-soil-store";
import { listStackAcresSprinklers } from "../stackacres-sprinkler-store";
import { listStackAcresPaths } from "../stackacres-path-store";
import {
  listEmpireBuildings,
  pickUpEmpireBuilding as pickUpEmpireBuildingRow,
  placeEmpireBuilding as placeEmpireBuildingRow,
} from "../stackacres-empire-building-store";
import { BUILDING_IN_THE_WAY, builtSquares, groundTakenFor, offLimitsGround } from "@/lib/stackacres/building-ground";
import { greenhouseCovers, greenhouseSquares } from "@/lib/stackacres/greenhouse-site";
import { mapToSoilTile, soilToMapTile } from "@/lib/stackacres/hoeable";
import { PATH_IN_THE_WAY } from "@/lib/stackacres/cobblestone";
import {
  listStackAcresFences,
  placeStackAcresFence as placeFenceRow,
  removeStackAcresFence as removeFenceRow,
} from "../stackacres-fence-store";
import { FAR_FIELD_MAP_X } from "@/lib/stackacres/far-field-ground";
import {
  addStackAcresGuardDog as addGuardDogRow,
  listStackAcresGuardDogs,
  moveStackAcresGuardDog as moveGuardDogRow,
} from "../stackacres-guard-dog-store";
import { ANIMAL_IN_THE_WAY, HERD_PLACEMENT_MESSAGES, herdKey, herdPlacementProblem, herdSquares, isHerdStock } from "@/lib/stackacres/herd";
import { farFieldObstacleOnMapTile } from "@/lib/stackacres/far-field-obstacles";
import { cropFieldObstacleOnMapTile, OVERGROWN_SQUARE } from "@/lib/stackacres/crop-field-obstacles";
import {
  DOG_PLACEMENT_MESSAGES,
  dogPlacementProblem,
  dogSquares,
  GUARD_DOG_CAP,
  GUARD_DOG_COSTS,
  GUARD_DOG_GOLD,
  type GuardDog,
} from "@/lib/stackacres/guard-dog";
import { type HerdMove, SETTLE_MAX } from "@/lib/stackacres/herd-settle";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";
import { type AnimalCare, applyCare, hasCaredToday, isTendable } from "@/lib/stackacres/barn";
import { HOMESTEAD_CAT_FLAG, HOMESTEAD_CAT_GOLD } from "@/lib/stackacres/pets";
import {
  type BuildingArea,
  EMPIRE_BUILDINGS,
  type EmpireBuildingKind,
  isEmpireBuildingKind,
  isFree,
  isPlaced,
  isSoldIn,
  layoutFingerprint,
  PLACEMENT_MESSAGES,
  placementProblemForArea,
} from "@/lib/stackacres/empire-buildings";
import { insertStackAcresAcre, listStackAcresAcres } from "../stackacres-acre-store";
import type { StackAcresStock } from "@/lib/stackacres/catalogue";
import { machineItemNoun } from "@/lib/stackacres/machine-items";
import { acreById, acreGate, acreGateMessage, acrePrice, isAcreId } from "@/lib/stackacres/acres";
import { handOverCareGift } from "./animals";
import {
  refusal,
  snapshots,
  StackAcresRequestError,
  type StackAcresView,
  view,
  viewAfresh,
} from "./core";
import { clearedObstacleIds } from "./gathering";
import { ledgerScope, payForChange, spendStackAcresMaterials } from "./payments";
import type { StackAcresActionResult } from "./runner";

export const FENCE_IN_THE_WAY = "There's a fence there.";

export const GREENHOUSE_IN_THE_WAY = "The Greenhouse is in the way.";

export async function placeStackAcresFencePiece(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);
  if (!isFenceableMapTile(tx, ty)) throw new StackAcresRequestError(FENCE_NOT_HERE, 400);
  const [ownership, greenhouse, beds, sprinklers, paths, buildings] = await Promise.all([
    requireOwnedGround(profile.id, [{ mx: tx, my: ty }], now).then(() => null, (error: unknown) => error),
    readStackAcresGreenhouse(profile.id),
    listStackAcresSoilTiles(profile.id),
    listStackAcresSprinklers(profile.id),
    listStackAcresPaths(profile.id),
    listEmpireBuildings(profile.id),
  ]);
  if (ownership) throw ownership;
  if (builtSquares(buildings).has(`${tx},${ty}`)) {
    throw await refusal(profile.id, now, BUILDING_IN_THE_WAY);
  }
  if (greenhouseCovers(greenhouse, tx, ty)) {
    throw await refusal(profile.id, now, GREENHOUSE_IN_THE_WAY);
  }
  const { tx: sx, ty: sy } = mapToSoilTile(tx, ty);
  if (beds.some((bed) => bed.tx === sx && bed.ty === sy)) {
    throw await refusal(profile.id, now, "There's a bed there.");
  }
  if (sprinklers.some((sprinkler) => sprinkler.tx === sx && sprinkler.ty === sy)) {
    throw await refusal(profile.id, now, "There's a sprinkler there.");
  }
  if (paths.some((piece) => piece.tx === tx && piece.ty === ty)) {
    throw await refusal(profile.id, now, PATH_IN_THE_WAY);
  }
  if (await animalStandsOn(profile.id, tx, ty)) throw await refusal(profile.id, now, ANIMAL_IN_THE_WAY);
  const outcome = await placeFenceRow(profile.id, tx, ty);
  if (outcome === "short") throw await refusal(profile.id, now, FENCE_NEEDS_WOOD, 400);
  if (outcome === "full") throw await refusal(profile.id, now, FENCE_FULL);
  // "taken" is a second tap on a piece that already went up: nothing to say.
  return view(profile, now);
}

export async function removeStackAcresFencePiece(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await removeFenceRow(profile.id, Math.trunc(input.tx), Math.trunc(input.ty));
  return view(profile, now);
}

export async function placeStackAcresAnimal(
  token: string,
  input: { unitId: string; tx: number; ty: number; area?: "homestead" | "empire" },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const area = input.area ?? "homestead";
  const mapTx = area === "empire" ? FAR_FIELD_MAP_X + input.tx : input.tx;
  const [units, beds, fences, dogs, greenhouse, buildings, obstacleStates] = await Promise.all([
    listStackAcresUnits(profile.id),
    listStackAcresSoilTiles(profile.id),
    listStackAcresFences(profile.id),
    listStackAcresGuardDogs(profile.id),
    readStackAcresGreenhouse(profile.id),
    listEmpireBuildings(profile.id),
    listStackAcresLandObstacleStates(profile.id),
  ]);
  const unit = units.find((candidate) => candidate.id === input.unitId);
  if (!unit || !isHerdStock(unit.stock)) throw new StackAcresRequestError("That isn't one of your animals.", 404);
  await requireLivestockBuilding(profile.id, unit.stock);
  const obstacle = area === "empire" ? farFieldObstacleOnMapTile(input.tx, input.ty) : cropFieldObstacleOnMapTile(input.tx, input.ty);
  if (obstacle && !obstacleStates[obstacle.id]?.clearedAt) throw await refusal(profile.id, now, OVERGROWN_SQUARE);

  if (builtSquares(buildings).has(`${mapTx},${input.ty}`)) {
    throw await refusal(profile.id, now, BUILDING_IN_THE_WAY);
  }

  // A dog's square counts as an animal's: nothing stands on the dog.
  const problem = herdPlacementProblem(mapTx, input.ty, {
    beds: new Set(
      beds.map((bed) => {
        const { mx, my } = soilToMapTile(bed.tx, bed.ty);
        return herdKey(mx, my);
      }),
    ),
    fences: new Set(fences.map((piece) => herdKey(piece.tx, piece.ty))),
    animals: new Set([...herdSquares(units, unit.id), ...dogSquares(dogs)]),
  }, area);
  if (problem) {
    throw await refusal(profile.id, now, HERD_PLACEMENT_MESSAGES[problem], problem === "off_yard" ? 400 : 409);
  }

  if (area === "homestead" && greenhouseCovers(greenhouse, mapTx, input.ty)) {
    throw await refusal(profile.id, now, GREENHOUSE_IN_THE_WAY);
  }

  const outcome = await setStackAcresUnitPosition(profile.id, unit.id, { tx: mapTx, ty: input.ty });
  if (outcome === "missing") throw new StackAcresRequestError("That isn't one of your animals.", 404);
  if (outcome === "taken") {
    throw await refusal(profile.id, now, HERD_PLACEMENT_MESSAGES.occupied);
  }
  return view(profile, now);
}

/** The ground of one map as the herd is set down on it, and whether a square will take an animal with `held` already taken. */
async function herdGroundFor(profileId: string, area: "homestead" | "empire") {
  const [units, beds, fences, dogs, greenhouse, buildings, obstacleStates] = await Promise.all([
    listStackAcresUnits(profileId),
    listStackAcresSoilTiles(profileId),
    listStackAcresFences(profileId),
    listStackAcresGuardDogs(profileId),
    readStackAcresGreenhouse(profileId),
    listEmpireBuildings(profileId),
    listStackAcresLandObstacleStates(profileId),
  ]);
  const built = builtSquares(buildings);
  const bedKeys = new Set(
    beds.map((bed) => {
      const { mx, my } = soilToMapTile(bed.tx, bed.ty);
      return herdKey(mx, my);
    }),
  );
  const fenceKeys = new Set(fences.map((piece) => herdKey(piece.tx, piece.ty)));
  const fits = (tx: number, ty: number, held: ReadonlySet<string>): boolean => {
    if (built.has(`${tx},${ty}`)) return false;
    if (area === "homestead" && greenhouseCovers(greenhouse, tx, ty)) return false;
    const obstacle = area === "empire" ? farFieldObstacleOnMapTile(tx - FAR_FIELD_MAP_X, ty) : cropFieldObstacleOnMapTile(tx, ty);
    if (obstacle && !obstacleStates[obstacle.id]?.clearedAt) return false;
    return herdPlacementProblem(tx, ty, { beds: bedKeys, fences: fenceKeys, animals: held }, area) === null;
  };
  return { units, dogs, fits };
}

/** How far from its parent a young one may be set down, in squares. */
const BESIDE_REACH = 4;

/**
 * Stands a new young one on the nearest open square to its parent. Best effort:
 * it is already born, so a crowded yard only means the player sets it down
 * themselves, like an animal just bought.
 */
export async function standBeside(profileId: string, unitId: string, parent: StoredStackAcresUnit): Promise<void> {
  const { mapTx, mapTy } = parent;
  if (!isHerdStock(parent.stock) || mapTx == null || mapTy == null) return;
  try {
    const { units, dogs, fits } = await herdGroundFor(profileId, mapTx >= FAR_FIELD_MAP_X ? "empire" : "homestead");
    const held = new Set([...herdSquares(units), ...dogSquares(dogs)]);
    const near: { tx: number; ty: number; far: number }[] = [];
    for (let dy = -BESIDE_REACH; dy <= BESIDE_REACH; dy += 1) {
      for (let dx = -BESIDE_REACH; dx <= BESIDE_REACH; dx += 1) near.push({ tx: mapTx + dx, ty: mapTy + dy, far: Math.hypot(dx, dy) });
    }
    for (const { tx, ty } of near.sort((a, b) => a.far - b.far)) {
      if (fits(tx, ty, held) && (await setStackAcresUnitPosition(profileId, unitId, { tx, ty })) === "ok") return;
    }
  } catch (error) {
    console.error("stackacres.young_not_placed", { profileId, unitId, error });
  }
}

/**
 * The end of a round-up (lib/stackacres/herd-mind.ts): each animal is set down on the square the player drove
 * it to, and counts as looked after today.
 *
 * NO GOLD MOVES, the same as `placeStackAcresAnimal` and `careForStackAcresAnimal`, whose rules these are. The
 * browser names squares and nothing else: every one is checked here against the map, the beds, the fences, the
 * buildings and everyone else's square, and one that will not do is skipped while the rest settle. Tending is
 * still once per animal per UTC day, guarded in the write itself, so a second round-up the same day moves
 * animals and earns nothing.
 *
 * An animal whose square another one is taking is lifted first, because no two may hold one square even for a
 * moment (the database's unique index). If the answer is lost half way, it waits to be set down again. It is
 * never lost.
 */
export async function settleStackAcresHerd(
  token: string,
  input: { moves: readonly HerdMove[]; area?: "homestead" | "empire" },
  now = new Date(),
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  const area = input.area ?? "homestead";
  const offset = area === "empire" ? FAR_FIELD_MAP_X : 0;
  const { units, dogs, fits: fitsGround } = await herdGroundFor(profile.id, area);

  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const moving = new Map<string, { unit: StoredStackAcresUnit; tx: number; ty: number }>();
  for (const move of input.moves.slice(0, SETTLE_MAX)) {
    const unit = byId.get(move.unitId);
    if (unit && isHerdStock(unit.stock) && !moving.has(unit.id)) moving.set(unit.id, { unit, tx: offset + move.tx, ty: move.ty });
  }
  for (const stock of new Set([...moving.values()].map(({ unit }) => unit.stock))) await requireLivestockBuilding(profile.id, stock);

  // Everyone who is staying put holds their square; everyone being settled has let go of theirs.
  const held = new Set([
    ...herdSquares(units.filter((unit) => !moving.has(unit.id))),
    ...dogSquares(dogs),
  ]);
  const landing: { unit: StoredStackAcresUnit; tx: number; ty: number }[] = [];
  const leaveBe = (move: { unit: StoredStackAcresUnit }) => {
    if (move.unit.mapTx != null && move.unit.mapTy != null) held.add(herdKey(move.unit.mapTx, move.unit.mapTy));
  };
  const fits = ({ tx, ty }: { tx: number; ty: number }) => fitsGround(tx, ty, held);
  // Whoever cannot land keeps the square they had, so nobody else may take it. That can turn down one more, so go round until it stops.
  let waiting = [...moving.values()];
  for (let turned = true; turned; ) {
    turned = false;
    waiting = waiting.filter((move) => {
      if (fits(move)) return true;
      leaveBe(move);
      turned = true;
      return false;
    });
  }
  for (const move of waiting) {
    const key = herdKey(move.tx, move.ty);
    if (held.has(key)) continue;
    held.add(key);
    landing.push(move);
  }
  if (landing.length === 0) {
    throw new StackAcresRequestError("There's no clear ground here for them.", 409, { round: await snapshots(profile.id, now) });
  }

  const wanted = new Set(landing.map((move) => herdKey(move.tx, move.ty)));
  const inTheWay = landing.filter(({ unit, tx, ty }) => {
    if (unit.mapTx == null || unit.mapTy == null || (unit.mapTx === tx && unit.mapTy === ty)) return false;
    return wanted.has(herdKey(unit.mapTx, unit.mapTy));
  });
  await Promise.all(inTheWay.map(({ unit }) => setStackAcresUnitPosition(profile.id, unit.id, null)));
  const outcomes = await Promise.all(
    landing.map(async (move) => ({
      move,
      outcome:
        move.unit.mapTx === move.tx && move.unit.mapTy === move.ty
          ? ("ok" as const)
          : await setStackAcresUnitPosition(profile.id, move.unit.id, { tx: move.tx, ty: move.ty }),
    })),
  );
  const settled = outcomes.filter(({ outcome }) => outcome === "ok").map(({ move }) => move.unit);

  const today = stackacresExchangeDay(now);
  const cares = await Promise.all(
    settled.map(async (unit) => {
      const stored: AnimalCare = { caredOn: unit.caredOn ?? null, careStreak: unit.careStreak ?? 0, careBonus: unit.careBonus ?? 0 };
      if (!isTendable(unit) || hasCaredToday(stored, today)) return 0;
      const next = applyCare(stored, today);
      return (await careStackAcresUnit(unit, next)) ? next.careStreak : 0;
    }),
  );
  const tended = cares.filter((streak) => streak > 0).length;
  let gift: { servings: number; line: string } | null = null;
  if (tended > 0) {
    gift = await handOverCareGift(profile.id, Math.max(...cares));
  }
  return { ...(await view(profile, now)), herdSettled: { unitIds: settled.map((unit) => unit.id), tended, gift } };
}

/** Lifts a placed sheep or cow so it can be set down somewhere else. It gives nothing back: it was never sold. */
export async function pickUpStackAcresAnimal(
  token: string,
  input: { unitId: string },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const units = await listStackAcresUnits(profile.id);
  const unit = units.find((candidate) => candidate.id === input.unitId);
  if (!unit || !isHerdStock(unit.stock)) throw new StackAcresRequestError("That isn't one of your animals.", 404);
  const outcome = await setStackAcresUnitPosition(profile.id, unit.id, null);
  if (outcome === "missing") throw new StackAcresRequestError("That isn't one of your animals.", 404);
  return view(profile, now);
}

const ACRE_ALREADY_OWNED = "You already own that acre.";

const ACRE_PRICE_MOVED = "Another acre was just bought, so this one's price went up. Try again.";

/** A herd animal or a dog on this square. A fence or a sprinkler put down on one would trap it there. */
export async function animalStandsOn(profileId: string, tx: number, ty: number): Promise<boolean> {
  const [units, dogs] = await Promise.all([listStackAcresUnits(profileId), listStackAcresGuardDogs(profileId)]);
  return herdSquares(units).has(herdKey(tx, ty)) || dogSquares(dogs).has(herdKey(tx, ty));
}

async function dogSquareProblem(
  profileId: string,
  tx: number,
  ty: number,
  exceptDogId: string | null,
): Promise<{ problem: ReturnType<typeof dogPlacementProblem>; dogs: GuardDog[] }> {
  const [units, beds, fences, dogs, greenhouse, buildings] = await Promise.all([
    listStackAcresUnits(profileId),
    listStackAcresSoilTiles(profileId),
    listStackAcresFences(profileId),
    listStackAcresGuardDogs(profileId),
    readStackAcresGreenhouse(profileId),
    listEmpireBuildings(profileId),
  ]);
  const debris = cropFieldObstacleOnMapTile(tx, ty);
  if (debris && !(await listStackAcresLandObstacleStates(profileId))[debris.id]?.clearedAt) return { problem: "off_yard", dogs };
  const glass = greenhouse ? greenhouseSquares(greenhouse).map((square) => herdKey(square.tx, square.ty)) : [];
  const problem = dogPlacementProblem(tx, ty, {
    beds: new Set(
      beds.map((bed) => {
        const { mx, my } = soilToMapTile(bed.tx, bed.ty);
        return herdKey(mx, my);
      }),
    ),
    fences: new Set(fences.map((piece) => herdKey(piece.tx, piece.ty))),
    animals: new Set([...herdSquares(units), ...dogSquares(dogs, exceptDogId), ...glass, ...builtSquares(buildings)]),
  });
  return { problem, dogs };
}

function dogRefusal(problem: NonNullable<ReturnType<typeof dogPlacementProblem>>): { status: 400 | 409; message: string } {
  return { status: problem === "off_yard" ? 400 : 409, message: DOG_PLACEMENT_MESSAGES[problem] };
}

export async function buyStackAcresGuardDog(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);
  const { problem, dogs: before } = await dogSquareProblem(profile.id, tx, ty, null);
  if (before.length >= GUARD_DOG_CAP) {
    throw await refusal(profile.id, now, DOG_PLACEMENT_MESSAGES.full);
  }
  if (problem) {
    const { message, status } = dogRefusal(problem);
    throw await refusal(profile.id, now, message, status);
  }

  await payForChange(profile.id, now, {
    gold: GUARD_DOG_GOLD,
    reason: "stackacres_guard_dog",
    short: GUARD_DOG_COSTS,
    change: async () => {
      const outcome = await addGuardDogRow(profile.id, tx, ty);
      if (outcome === "full" || outcome === "taken") {
        throw new StackAcresRequestError(DOG_PLACEMENT_MESSAGES[outcome === "full" ? "full" : "occupied"], 409);
      }
    },
    landed: async () =>
      (await listStackAcresGuardDogs(profile.id))
        .some((dog) => dog.tx === tx && dog.ty === ty && !before.some((old) => old.id === dog.id)),
  });
  return viewAfresh(token, now);
}

export async function buyStackAcresCat(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  // A second request can carry a different payment key, so the key alone doesn't stop a second charge.
  if ((await readStackAcresSecretLedgerQty(profile.id, HOMESTEAD_CAT_FLAG)) > 0) {
    return view(profile, now);
  }
  const correlation = `stackacres-cat:${ledgerScope(profile.id)}`;
  const bought = await spendConfirmedGoldByProfile(profile.id, HOMESTEAD_CAT_GOLD, correlation, "stackacres_buy_cat");
  if (!bought) {
    throw new StackAcresRequestError(`A cat costs ${HOMESTEAD_CAT_GOLD.toLocaleString()} Gold.`, 400);
  }
  try {
    await recordStackAcresCat(profile.id);
  } catch (error) {
    // The Gold is taken and the purchase is keyed, so the next try records the cat without charging again.
    console.error("stackacres.cat_not_recorded", { profileId: profile.id, error });
    throw new StackAcresRequestError("Your cat is paid for. Try again to bring it home.", 503);
  }
  return viewAfresh(token, now);
}

export async function moveStackAcresGuardDog(
  token: string,
  input: { id: string; tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);
  const { problem, dogs } = await dogSquareProblem(profile.id, tx, ty, input.id);
  if (!dogs.some((dog) => dog.id === input.id)) throw new StackAcresRequestError("That isn't your dog.", 404);
  if (problem) {
    const { message, status } = dogRefusal(problem);
    throw await refusal(profile.id, now, message, status);
  }
  const outcome = await moveGuardDogRow(profile.id, input.id, tx, ty);
  if (outcome === "missing") throw new StackAcresRequestError("That isn't your dog.", 404);
  if (outcome === "taken") {
    throw await refusal(profile.id, now, DOG_PLACEMENT_MESSAGES.occupied);
  }
  return view(profile, now);
}

async function occupiedBuildingKeys(profileId: string, kind: EmpireBuildingKind, area: BuildingArea): Promise<Set<string>> {
  const [beds, sprinklers, fences, paths, dogs, units, greenhouse, obstacles] = await Promise.all([
    listStackAcresSoilTiles(profileId),
    listStackAcresSprinklers(profileId),
    listStackAcresFences(profileId),
    listStackAcresPaths(profileId),
    listStackAcresGuardDogs(profileId),
    listStackAcresUnits(profileId),
    readStackAcresGreenhouse(profileId),
    listStackAcresLandObstacleStates(profileId),
  ]);
  return groundTakenFor(kind, area, { beds, sprinklers, fences, paths, dogs, units, greenhouse, cleared: clearedObstacleIds(obstacles) });
}

async function offLimitsForFarm(profileId: string, area: BuildingArea): Promise<Set<string>> {
  const acres = area === "homestead" ? await listStackAcresAcres(profileId) : [];
  return offLimitsGround(area, new Set(acres.map((entry) => entry.id)));
}

export async function requireLivestockBuilding(profileId: string, stock: StackAcresStock): Promise<void> {
  if (stock !== "hen") return;
  const missing = henHomeMissing(await listEmpireBuildings(profileId), await listStackAcresFences(profileId));
  if (missing) throw new StackAcresRequestError(missing, 409);
}

type EmpireRefusal = { status: 404 | 409; message: string };

/** Checks the layout, then writes against its fingerprint, retrying if it changed in between. */
async function placeEmpireBuildingChecked(
  profileId: string,
  id: string | null,
  kind: EmpireBuildingKind,
  area: BuildingArea,
  tx: number,
  ty: number,
): Promise<{ placed: string } | EmpireRefusal> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const owned = await listEmpireBuildings(profileId);
    if (id !== null && !owned.some((b) => b.id === id)) return { status: 404, message: "That building isn't yours." };
    // A free piece in storage goes out before a new one is made, so storage never piles up.
    const use = id ?? (isFree(kind) ? owned.find((b) => b.kind === kind && b.area === area && !isPlaced(b))?.id : undefined) ?? null;
    const beds = await occupiedBuildingKeys(profileId, kind, area);
    const offLimits = await offLimitsForFarm(profileId, area);
    const problem = placementProblemForArea(area, kind, tx, ty, owned.filter(isPlaced), use, [], beds, offLimits);
    if (problem) return { status: 409, message: PLACEMENT_MESSAGES[problem] };
    const outcome = await placeEmpireBuildingRow(profileId, use, kind, area, tx, ty, layoutFingerprint(owned));
    if (typeof outcome === "object") return outcome;
    if (outcome === "overlap") return { status: 409, message: PLACEMENT_MESSAGES.overlap };
    if (outcome === "missing") return { status: 404, message: "That building isn't yours." };
  }
  return { status: 409, message: "Something else moved. Try again." };
}

/** Materials leave first, then Gold, then the building is written. A free piece only has the last of those. */
export async function buyEmpireBuilding(
  token: string,
  input: { kind: string; area?: BuildingArea; tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  if (!isEmpireBuildingKind(input.kind)) throw new StackAcresRequestError("Not a real building.", 400);
  const kind = input.kind;
  const area = input.area ?? "empire";
  const def = EMPIRE_BUILDINGS[kind];
  const profile = await ensureProfile(token);
  if (!isSoldIn(kind, area)) throw await refusal(profile.id, now, `The ${def.label} isn't for sale here.`);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);
  if (isFree(kind)) {
    const outcome = await placeEmpireBuildingChecked(profile.id, null, kind, area, tx, ty);
    if (!("placed" in outcome)) throw await refusal(profile.id, now, outcome.message, outcome.status);
    return view(profile, now);
  }
  const before = await listEmpireBuildings(profile.id);
  const beds = await occupiedBuildingKeys(profile.id, kind, area);
  const offLimits = await offLimitsForFarm(profile.id, area);
  const problem = placementProblemForArea(area, kind, tx, ty, before.filter(isPlaced), null, [], beds, offLimits);
  if (problem) throw await refusal(profile.id, now, PLACEMENT_MESSAGES[problem]);

  const { refund: refundMaterials } = await spendStackAcresMaterials(
    profile.id,
    def.materials,
    now,
    (material) =>
      `A ${def.label} needs ${material.quantity.toLocaleString()} ${machineItemNoun(material.item, material.quantity)}.`,
  );
  await payForChange(profile.id, now, {
    gold: def.gold,
    reason: "stackacres_building",
    short: `A ${def.label} costs ${def.gold.toLocaleString()} Gold.`,
    change: async () => {
      const outcome = await placeEmpireBuildingChecked(profile.id, null, kind, area, tx, ty);
      if (!("placed" in outcome)) throw new StackAcresRequestError(outcome.message, outcome.status);
    },
    landed: async () =>
      (await listEmpireBuildings(profile.id))
        .some((b) => b.kind === kind && b.area === area && b.tx === tx && b.ty === ty && !before.some((old) => old.id === b.id)),
    giveBack: refundMaterials,
  });
  return viewAfresh(token, now);
}

export async function requireOwnedGround(
  profileId: string,
  tiles: readonly { mx: number; my: number }[],
  now: Date,
): Promise<void> {
  const owned = new Set((await listStackAcresAcres(profileId)).map((entry) => entry.id));
  for (const { mx, my } of tiles) {
    const gate = acreGate(mx, my, owned);
    if (!gate.ok) throw await refusal(profileId, now, acreGateMessage(gate), gate.reason === "treeline" ? 400 : 409);
    const obstacle = cropFieldObstacleOnMapTile(mx, my);
    if (obstacle && !(await listStackAcresLandObstacleStates(profileId))[obstacle.id]?.clearedAt) {
      throw await refusal(profileId, now, OVERGROWN_SQUARE);
    }
  }
}

/**
 * Materials leave first, then Gold, then the row. The price comes from how many acres are owned, never the
 * request.
 */
export async function buyStackAcresAcre(
  token: string,
  input: { acreId: string },
  now = new Date(),
): Promise<StackAcresView> {
  if (!isAcreId(input.acreId) || !acreById(input.acreId)) throw new StackAcresRequestError("Not a real acre.", 400);
  const acreId = input.acreId;
  const profile = await ensureProfile(token);
  const owned = await listStackAcresAcres(profile.id);
  if (owned.some((entry) => entry.id === acreId)) {
    throw await refusal(profile.id, now, ACRE_ALREADY_OWNED);
  }
  const price = acrePrice(owned.length);

  const { refund: refundMaterials } = await spendStackAcresMaterials(
    profile.id,
    [
      { item: "wood", quantity: price.wood },
      { item: "stone", quantity: price.stone },
    ],
    now,
    (material) => `This acre needs ${material.quantity.toLocaleString()} ${machineItemNoun(material.item, material.quantity)}.`,
  );
  await payForChange(profile.id, now, {
    gold: price.gold,
    reason: "stackacres_acre",
    short: `This acre costs ${price.gold.toLocaleString()} Gold.`,
    change: async () => {
      const wrote = await insertStackAcresAcre(profile.id, acreId, owned.length);
      if (wrote !== "added") {
        throw new StackAcresRequestError(wrote === "owned" ? ACRE_ALREADY_OWNED : ACRE_PRICE_MOVED, 409);
      }
    },
    landed: async () => (await listStackAcresAcres(profile.id)).some((entry) => entry.id === acreId),
    giveBack: refundMaterials,
  });
  return viewAfresh(token, now);
}

export async function placeOwnedEmpireBuilding(
  token: string,
  input: { id: string; tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const building = (await listEmpireBuildings(profile.id)).find((b) => b.id === input.id);
  if (!building) throw await refusal(profile.id, now, "That building isn't yours.", 404);
  const outcome = await placeEmpireBuildingChecked(profile.id, building.id, building.kind, building.area ?? "empire", Math.trunc(input.tx), Math.trunc(input.ty));
  if (!("placed" in outcome)) {
    throw await refusal(profile.id, now, outcome.message, outcome.status);
  }
  return view(profile, now);
}

export async function pickUpOwnedEmpireBuilding(token: string, input: { id: string }, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await pickUpEmpireBuildingRow(profile.id, input.id);
  return view(profile, now);
}
