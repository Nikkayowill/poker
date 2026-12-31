import "server-only";

/**
 * Digging and removing beds, sprinklers, paths, and buying seed.
 */

import {
  abandonStackAcresUnit,
  listStackAcresLandObstacleStates,
  listStackAcresUnits,
  readStackAcresGreenhouse,
  recordStackAcresCropFieldsUnlocked,
} from "../stackacres-store";
import {
  listStackAcresSprinklers,
  placeStackAcresSprinkler as placeSprinklerRow,
  removeStackAcresSprinkler as removeSprinklerRow,
} from "../stackacres-sprinkler-store";
import {
  listStackAcresSoilTiles,
  placeStackAcresSoilTile as placeSoilTileRow,
  removeStackAcresSoilTile as removeSoilTileRow,
} from "../stackacres-soil-store";
import { isSprinklerKind, isSprinklerSoilTile, SPRINKLER_FULL, SPRINKLER_NOT_HERE, sprinklerNeeds } from "@/lib/stackacres/sprinklers";
import { ensureProfile } from "../profile-store";
import { isHoeableSoilTile, isWildSoilTile, mapToSoilTile, soilToMapTile } from "@/lib/stackacres/hoeable";
import { listStackAcresFences } from "../stackacres-fence-store";
import {
  listStackAcresPaths,
  placeStackAcresPath as placePathRow,
  removeStackAcresPath as removePathRow,
} from "../stackacres-path-store";
import { listEmpireBuildings } from "../stackacres-empire-building-store";
import { BUILDING_IN_THE_WAY, builtSquares } from "@/lib/stackacres/building-ground";
import { isPathableMapTile, PATH_FULL, PATH_IN_THE_WAY, PATH_NEEDS_STONE, PATH_NOT_HERE, type PathKind } from "@/lib/stackacres/cobblestone";
import { greenhouseCovers, type GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import { HOE_NEEDED, HOE_ROW_NOT_STRAIGHT, HOE_ROW_TOO_LONG, hoeRowLength, isStraightRow } from "@/lib/stackacres/hoes";
import { readStackAcresEquipment } from "../stackacres-equipment-store";
import { listStackAcresAcres } from "../stackacres-acre-store";
import { acreGate, acreGateMessage } from "@/lib/stackacres/acres";
import { OVERGROWN_SQUARE, overgrownSoilTile } from "@/lib/stackacres/crop-field-obstacles";
import { SOIL_DEFAULT_TIER } from "@/lib/stackacres/soil-tiers";
import {
  isStackAcresCrop,
  STACKACRES_CATALOGUE,
  STACKACRES_SEED_BAGS_PER_PURCHASE,
  type StackAcresCrop,
} from "@/lib/stackacres/catalogue";
import { isActiveStock } from "@/lib/stackacres/scope";
import { SEED_SELLER_NAME } from "@/lib/stackacres/seed-seller";
import { isSeedUnlocked, seedLockedMessage } from "@/lib/stackacres/seed-unlocks";
import { adjustStackAcresSeedStock, readStackAcresSeedStock } from "../stackacres-seed-store";
import { soilSlotOnTile } from "@/lib/stackacres/soil";
import {
  adoptCommittedRevision,
  builtMachineKinds,
  farmGrowDay,
  irrigatedUnitIdsFor,
  irrigatedUnitIdsOf,
  refusal,
  soilMapFor,
  StackAcresRequestError,
  type StackAcresView,
  stampIrrigatedCrops,
  view,
  viewAfresh,
} from "./core";
import { clearedObstacleIds } from "./gathering";
import { payForChange } from "./payments";
import { animalSquares, animalStandsOn, FENCE_IN_THE_WAY, GREENHOUSE_IN_THE_WAY, requireOwnedGround } from "./placement";
import { ANIMAL_IN_THE_WAY } from "@/lib/stackacres/herd";

/** Stamps the crops a changed sprinkler layout waters, or used to (`before`). */
async function recomputeIrrigation(
  profileId: string,
  now: Date,
  before: ReadonlySet<string>,
): Promise<void> {
  const [rows, sprinklers, purchasedSoil] = await Promise.all([
    listStackAcresUnits(profileId),
    listStackAcresSprinklers(profileId),
    listStackAcresSoilTiles(profileId),
  ]);
  const covered = irrigatedUnitIdsOf(rows, sprinklers, soilMapFor(purchasedSoil));
  await stampIrrigatedCrops(rows, new Set<string>([...covered, ...before]), before, now, await farmGrowDay(profileId, now));
}

export async function placeStackAcresSprinklerPiece(
  token: string,
  input: { tx: number; ty: number; kind: string },
  now = new Date(),
): Promise<StackAcresView> {
  if (!isSprinklerKind(input.kind)) throw new StackAcresRequestError("That isn't a sprinkler.", 400);
  const kind = input.kind;
  const profile = await ensureProfile(token);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);
  if (!isSprinklerSoilTile(tx, ty)) throw new StackAcresRequestError(SPRINKLER_NOT_HERE, 400);
  const { mx, my } = soilToMapTile(tx, ty);
  await requireOwnedGround(profile.id, [{ mx, my }], now);
  const [greenhouse, beds, fences, paths, buildings] = await Promise.all([
    readStackAcresGreenhouse(profile.id),
    listStackAcresSoilTiles(profile.id),
    listStackAcresFences(profile.id),
    listStackAcresPaths(profile.id),
    listEmpireBuildings(profile.id),
  ]);
  if (greenhouseCovers(greenhouse, mx, my)) {
    throw await refusal(profile.id, now, GREENHOUSE_IN_THE_WAY);
  }
  if (builtSquares(buildings).has(`${mx},${my}`)) {
    throw await refusal(profile.id, now, BUILDING_IN_THE_WAY);
  }
  if (paths.some((piece) => piece.tx === mx && piece.ty === my)) {
    throw await refusal(profile.id, now, PATH_IN_THE_WAY);
  }
  if (await animalStandsOn(profile.id, mx, my)) throw await refusal(profile.id, now, ANIMAL_IN_THE_WAY);
  const memoryTaken =
    beds.some((bed) => bed.tx === tx && bed.ty === ty) || fences.some((piece) => piece.tx === mx && piece.ty === my);
  // What is being sprinkled before this one goes up, so crops are settled the way they were watered.
  const wasWatering = await irrigatedUnitIdsFor(profile.id, await listStackAcresUnits(profile.id));
  const outcome = await placeSprinklerRow(profile.id, tx, ty, kind, memoryTaken);
  if (outcome === "short") throw await refusal(profile.id, now, sprinklerNeeds(kind), 400);
  if (outcome === "full") throw await refusal(profile.id, now, SPRINKLER_FULL);
  if (outcome === "taken") throw await refusal(profile.id, now, "Something is already there.");
  await recomputeIrrigation(profile.id, now, wasWatering);
  return view(profile, now);
}

export async function removeStackAcresSprinklerPiece(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);
  // What it was watering, read before it goes, so those crops get a fresh start.
  const [rows, before, purchasedSoil] = await Promise.all([
    listStackAcresUnits(profile.id),
    listStackAcresSprinklers(profile.id),
    listStackAcresSoilTiles(profile.id),
  ]);
  const wasWatering = irrigatedUnitIdsOf(rows, before, soilMapFor(purchasedSoil));
  if (await removeSprinklerRow(profile.id, tx, ty)) await recomputeIrrigation(profile.id, now, wasWatering);
  return view(profile, now);
}

export async function placeStackAcresPathPiece(
  token: string,
  input: { tx: number; ty: number; kind?: PathKind },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);
  if (!isPathableMapTile(tx, ty)) throw new StackAcresRequestError(PATH_NOT_HERE, 400);
  await requireOwnedGround(profile.id, [{ mx: tx, my: ty }], now);
  const [greenhouse, beds, fences, sprinklers, buildings, obstacles] = await Promise.all([
    readStackAcresGreenhouse(profile.id),
    listStackAcresSoilTiles(profile.id),
    listStackAcresFences(profile.id),
    listStackAcresSprinklers(profile.id),
    listEmpireBuildings(profile.id),
    listStackAcresLandObstacleStates(profile.id),
  ]);
  if (greenhouseCovers(greenhouse, tx, ty)) {
    throw await refusal(profile.id, now, GREENHOUSE_IN_THE_WAY);
  }
  const { tx: sx, ty: sy } = mapToSoilTile(tx, ty);
  if (builtSquares(buildings).has(`${tx},${ty}`)) {
    throw await refusal(profile.id, now, BUILDING_IN_THE_WAY);
  }
  if (overgrownSoilTile(sx, sy, clearedObstacleIds(obstacles))) {
    throw await refusal(profile.id, now, OVERGROWN_SQUARE);
  }
  const memoryTaken =
    beds.some((bed) => bed.tx === sx && bed.ty === sy) ||
    sprinklers.some((sprinkler) => sprinkler.tx === sx && sprinkler.ty === sy) ||
    fences.some((piece) => piece.tx === tx && piece.ty === ty);
  const outcome = await placePathRow(profile.id, tx, ty, input.kind ?? "cobble", memoryTaken);
  if (outcome === "short") throw await refusal(profile.id, now, PATH_NEEDS_STONE, 400);
  if (outcome === "full") throw await refusal(profile.id, now, PATH_FULL);
  if (outcome === "taken") throw await refusal(profile.id, now, "Something is already there.");
  return view(profile, now);
}

export async function removeStackAcresPathPiece(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await removePathRow(profile.id, Math.trunc(input.tx), Math.trunc(input.ty));
  return view(profile, now);
}

export async function placeStackAcresSoilTile(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const inMeadow = await breakGround(profile.id, Math.trunc(input.tx), Math.trunc(input.ty), now);
  // The first bed in the wild land records the Crop Fields milestone. Idempotent upsert, so no read first.
  if (inMeadow) await recordStackAcresCropFieldsUnlocked(profile.id, now);
  return view(profile, now);
}

/** A bed refused on its own is skipped; the row is refused only when none could be dug. */
export async function placeStackAcresSoilRow(
  token: string,
  input: { tiles: readonly { tx: number; ty: number }[] },
  now = new Date(),
): Promise<StackAcresView> {
  const tiles = input.tiles.map((tile) => ({ tx: Math.trunc(tile.tx), ty: Math.trunc(tile.ty) }));
  if (!isStraightRow(tiles)) throw new StackAcresRequestError(HOE_ROW_NOT_STRAIGHT, 400);
  const profile = await ensureProfile(token);
  const [equipment, facts] = await Promise.all([readStackAcresEquipment(profile.id), readGroundFacts(profile.id)]);
  const reach = hoeRowLength(equipment);
  if (reach < 2) throw new StackAcresRequestError(HOE_NEEDED, 403);
  if (tiles.length > reach) throw new StackAcresRequestError(HOE_ROW_TOO_LONG, 403);

  let dug = 0;
  let inMeadow = false;
  let firstRefusal: StackAcresRequestError | null = null;
  for (const { tx, ty } of tiles) {
    try {
      if (await breakGround(profile.id, tx, ty, now, facts)) inMeadow = true;
      dug += 1;
    } catch (error) {
      if (error instanceof StackAcresRequestError) {
        firstRefusal ??= error;
        continue;
      }
      // Something went wrong underneath, not a refusal: keep what already landed.
      if (dug === 0) throw error;
      break;
    }
  }
  if (dug === 0) throw firstRefusal ?? new StackAcresRequestError("There is already a bed there.", 409);

  if (inMeadow) await recordStackAcresCropFieldsUnlocked(profile.id, now);
  return view(profile, now);
}

interface GroundFacts {
  fences: ReadonlySet<string>;
  sprinklers: ReadonlySet<string>;
  ownedAcres: ReadonlySet<string>;
  greenhouse: GreenhouseSite | null;
  cleared: ReturnType<typeof clearedObstacleIds>;
  /** Map-tile keys, like the fences' and paths'. */
  built: ReadonlySet<string>;
  paths: ReadonlySet<string>;
  /** Where the herd and the dogs live. */
  animals: ReadonlySet<string>;
}

async function readGroundFacts(profileId: string): Promise<GroundFacts> {
  const [fences, sprinklers, acres, greenhouse, obstacleStates, buildings, paths, animals] = await Promise.all([
    listStackAcresFences(profileId),
    listStackAcresSprinklers(profileId),
    listStackAcresAcres(profileId),
    readStackAcresGreenhouse(profileId),
    listStackAcresLandObstacleStates(profileId),
    listEmpireBuildings(profileId),
    listStackAcresPaths(profileId),
    animalSquares(profileId),
  ]);
  return {
    animals,
    paths: new Set(paths.map((piece) => `${piece.tx},${piece.ty}`)),
    fences: new Set(fences.map((piece) => `${piece.tx},${piece.ty}`)),
    sprinklers: new Set(sprinklers.map((sprinkler) => `${sprinkler.tx},${sprinkler.ty}`)),
    ownedAcres: new Set(acres.map((entry) => entry.id)),
    greenhouse,
    cleared: clearedObstacleIds(obstacleStates),
    built: builtSquares(buildings),
  };
}

/** Why a bed can't go on this soil square, or null. The first problem wins, in the order a player would meet them. */
function groundProblem(facts: GroundFacts, tx: number, ty: number): { message: string; status: number } | null {
  const { mx, my } = soilToMapTile(tx, ty);
  if (facts.fences.has(`${mx},${my}`)) return { message: FENCE_IN_THE_WAY, status: 409 };
  if (facts.sprinklers.has(`${tx},${ty}`)) return { message: "A sprinkler is in the way.", status: 409 };
  if (facts.paths.has(`${mx},${my}`)) return { message: PATH_IN_THE_WAY, status: 409 };
  if (facts.built.has(`${mx},${my}`)) return { message: BUILDING_IN_THE_WAY, status: 409 };
  if (facts.animals.has(`${mx},${my}`)) return { message: ANIMAL_IN_THE_WAY, status: 409 };
  const gate = acreGate(mx, my, facts.ownedAcres);
  if (!gate.ok) return { message: acreGateMessage(gate), status: gate.reason === "treeline" ? 400 : 409 };
  if (greenhouseCovers(facts.greenhouse, mx, my)) return { message: GREENHOUSE_IN_THE_WAY, status: 409 };
  if (overgrownSoilTile(tx, ty, facts.cleared)) return { message: OVERGROWN_SQUARE, status: 409 };
  return null;
}

async function breakGround(
  profileId: string,
  tx: number,
  ty: number,
  now: Date,
  known?: GroundFacts,
): Promise<boolean> {
  if (!isHoeableSoilTile(tx, ty)) {
    throw new StackAcresRequestError("The hoe only breaks grass.", 400);
  }
  const problem = groundProblem(known ?? (await readGroundFacts(profileId)), tx, ty);
  if (problem) {
    throw await refusal(profileId, now, problem.message, problem.status);
  }

  // Unevaluated: only the memory store needs the read, the RPC does the same in SQL.
  const inMeadow = isWildSoilTile(tx, ty);
  const outcome = await placeSoilTileRow(
    profileId,
    tx,
    ty,
    SOIL_DEFAULT_TIER,
    async () =>
      (await listStackAcresUnits(profileId))
        .map((unit) => unit.soilSlot)
        .filter((slot): slot is number => slot !== null),
    { inMeadow, now },
  );
  if (outcome.kind === "created") {
    // The database recorded the milestone and the revision with the bed. Only memory mode (no revision)
    // still has the milestone left for the caller to write.
    adoptCommittedRevision(outcome.revision);
    return inMeadow && outcome.revision === null;
  }

  throw await refusal(profileId, now, "There is already a bed there.");
}

export async function buyStackAcresSeed(
  token: string,
  input: { crop?: unknown; quantity?: unknown },
  now = new Date(),
): Promise<StackAcresView> {
  const cropInput = input.crop;
  if (typeof cropInput !== "string" || !isStackAcresCrop(cropInput)) {
    throw new StackAcresRequestError("Not a real crop.", 400);
  }
  const crop: StackAcresCrop = cropInput;
  if (!isActiveStock(crop)) {
    throw new StackAcresRequestError(`${SEED_SELLER_NAME} doesn't sell ${STACKACRES_CATALOGUE[crop].label} seed any more.`, 400);
  }
  const profile = await ensureProfile(token);
  const built = await builtMachineKinds(profile.id);
  if (!isSeedUnlocked(crop, built)) {
    throw new StackAcresRequestError(seedLockedMessage(crop, built), 409);
  }
  const quantity = Math.trunc(typeof input.quantity === "number" ? input.quantity : 1);
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > STACKACRES_SEED_BAGS_PER_PURCHASE) {
    throw new StackAcresRequestError(
      `Buy between 1 and ${STACKACRES_SEED_BAGS_PER_PURCHASE} seeds at a time.`,
      400,
    );
  }
  const def = STACKACRES_CATALOGUE[crop];
  const cost = def.seedCost * quantity;
  const held = (await readStackAcresSeedStock(profile.id))[crop] ?? 0;

  await payForChange(profile.id, now, {
    gold: cost,
    reason: "stackacres_seeds",
    short: `${quantity} x ${def.label} seed costs ${cost.toLocaleString()} Gold.`,
    change: async () => {
      // Null means no seeds landed, so the Gold goes back.
      if ((await adjustStackAcresSeedStock(profile.id, crop, quantity)) === null) throw new Error("Could not shelve that seed.");
    },
    landed: async () => ((await readStackAcresSeedStock(profile.id))[crop] ?? 0) > held,
  });

  return viewAfresh(token, now);
}

/**
 * No refund. A crop on the bed goes with it; occupancy is read before the removal, while its tile still exists. A
 * lost race on the abandon means it was already harvested.
 */
export async function removeStackAcresSoilTile(
  token: string,
  input: { tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const tx = Math.trunc(input.tx);
  const ty = Math.trunc(input.ty);

  const [purchased, units] = await Promise.all([
    listStackAcresSoilTiles(profile.id),
    listStackAcresUnits(profile.id),
  ]);
  const soil = soilMapFor(purchased);
  const occupant = units.find(
    (unit) => unit.soilSlot !== null && soilSlotOnTile(soil, unit.soilSlot, tx, ty),
  );

  const removed = await removeSoilTileRow(profile.id, tx, ty);
  if (!removed) {
    throw new StackAcresRequestError("That bed cannot be removed.", 400);
  }

  if (occupant) {
    await abandonStackAcresUnit(occupant);
  }

  return view(profile, now);
}
