import { randomUUID } from "crypto";
import { WOOD_NODE_IDS, treeThickness } from "@/lib/stackacres/tree-nodes";
import { WOOD_FELL_BONUS_BY_THICKNESS, WOOD_PER_HIT_BY_THICKNESS } from "@/lib/stackacres/wood";

// What felling a tree pays in all: three swings, and the bonus on the last, both set by how thick the tree is.
const payFor = (tree: string) => 3 * WOOD_PER_HIT_BY_THICKNESS[treeThickness(tree)] + WOOD_FELL_BONUS_BY_THICKNESS[treeThickness(tree)];
const TREE_PAYS = payFor("homestead-1");
import { supplyInstitutionOf } from "@/lib/stackacres/institutions";
import { readFileSync } from "fs";
import { join } from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addStackAcresSkillXp, readStackAcresSkillXp } from "./stackacres-skill-store";
import { upgradeStackAcresAxeLevel } from "./stackacres-store";
import { SKILL_XP, levelForXp, xpForLevel, type SkillId } from "@/lib/stackacres/skills";
import {
  StackAcresRequestError,
  buyStackAcresFeed,
  buyStackAcresStock,
  placeStackAcresAnimal,
  settleStackAcresHerd,
  buyStackAcresCat,
  buyStackAcresGuardDog,
  moveStackAcresGuardDog,
  placeStackAcresFencePiece,
  pickUpStackAcresAnimal,
  workStackAcresLand,
  clearStackAcresUnit,
  consumeStackAcresSecretItem,
  donateStackAcresSecretItem,
  expandStackAcresCapacity,
  feedStackAcres,
  feedStackAcresPen,
  harvestStackAcres,
  replantStackAcres,
  readStackAcres,
  retireStackAcresStock,
  runStackAcresAction,
  stockStackAcres,
  placeStackAcresSoilTile,
  stockStackAcresGroup,
  tapStackAcresSecretZone,
  tradeStackAcresSecretItemToRay,
  upgradeStackAcresTool,
  buyStackAcresCutter,
  waterStackAcres,
  waterStackAcresGroup,
  drawStackAcresWater,
  sowStackAcresWheat,
  placeStackAcresMachine,
  workStackAcres,
  requestStackAcresContract,
  passStackAcresContract,
  fulfillStackAcresTownContract,
  sellStackAcresItem,
  payStackAcresUpkeep,
  processRecipe,
  buyStackAcresSeed,
  claimStackAcresStarterSeeds,
  gatherStackAcresForage,
  abandonStackAcresHunt,
  buyStackAcresHuntingTag,
  startStackAcresHunt,
  takeStackAcresShot,
  catchStackAcresFish,
  eatStackAcresFoodAction,
  buyStackAcresLounge,
  buyStackAcresLoungeRefreshment,
  collectStackAcresLoungeTill,
  stockStackAcresLounge,
  processStackAcresRecipeAction,
  collectStackAcresCellar,
  mineStackAcresStoneNode,
  chopStackAcresWoodTree,
  upgradeStackAcresAxe,
  type StackAcresActionResult,
  type StackAcresView,
} from "./stackacres-service";
import { resetStoneNodeStoreForTests } from "./stone-node-store";
import { HITS_TO_BREAK, REGROW_MS } from "@/lib/stackacres/stone-nodes";
import { BERRY_ENERGY, FORAGE_BERRIES_PER_PICK, FORAGE_REGROW_MS } from "@/lib/stackacres/forage";
import { planServings } from "@/lib/stackacres/feeding";
import type { StackAcresShopProgress } from "@/lib/stackacres/shop-locks";
import { INFLUENCE_TIERS, applyInfluenceDiscount } from "@/lib/stackacres/influence-tiers";
import { __resetStackAcresHuntForTest } from "./stackacres-hunt-store";
import { __resetStackAcresLoungeForTest } from "./stackacres-lounge-store";
import { LOUNGE_PRICE } from "@/lib/stackacres/lounge";
import { __resetStackAcresIntentsForTest } from "./stackacres-intent-store";
import { __resetStackAcresRevisionsForTest } from "./stackacres-revision-store";
import {
  __stackacresHarvestsForTest,
  __resetStackAcresForTest,
  adjustStackAcresSecretLedger,
  adjustStackAcresFeed,
  createStackAcresUnit,
  createStackAcresVatManifest,
  collectStackAcresUnit,
  feedStackAcresUnit,
  getStackAcresUnit,
  listStackAcresUnits,
  markStackAcresDonated,
  raiseStackAcresUpkeep,
  takeStackAcresUpkeep,
  readStackAcresSecretLedgerQty,
  readStackAcresFeed,
  readStackAcresWater,
  adjustStackAcresWater,
  readStackAcresMuseum,
  readStackAcresSectors,
  readStackAcresToolTier,
  readStackAcresCutters,
  readStackAcresUpkeep,
  recordStackAcresCropFieldsUnlocked,
  recordStackAcresSectorCleared,
  adjustStackAcresInfluence,
  adjustStackAcresInventory,
  createStackAcresMachine,
  buildStackAcresGreenhouseRow,
  readStackAcresEnergy,
  readStackAcresAxeLevel,
  readStackAcresInventory,
  writeStackAcresEnergy,
  listStackAcresMachines,
  writeStackAcresSiloFeeds,
} from "./stackacres-store";
import { HUNTING_TAG_PRICE } from "@/lib/stackacres/hunting-tags";
import { HOMESTEAD_CAT_GOLD } from "@/lib/stackacres/pets";
import { withStackAcresSaveSlot } from "./stackacres-save-slot-context";
import { sweetSpotMs } from "@/lib/stackacres/hunt-aim";
import { STACKACRES_DAY_MS, STACKACRES_HOUR_MS, WAKE_HOUR, growDayAt } from "@/lib/stackacres/clock";
import { sownCrop } from "@/lib/stackacres/crop-days";
import { ENERGY_MAX, ENERGY_REGEN_CAP, FISHING_CAST_ENERGY, HUNTING_STALK_ENERGY, TOO_TIRED_TO_FISH, TOO_TIRED_TO_HUNT, energyAt } from "@/lib/stackacres/energy";
import { AXE_SWING_ENERGY } from "@/lib/stackacres/axe";
import {
  LAND_OBSTACLES,
  LAND_OBSTACLE_DEFS,
  LAND_SWING_ENERGY,
} from "@/lib/stackacres/land-clearing";
import { isFishSpecies } from "@/lib/stackacres/fishing";
import * as profileStore from "./profile-store";
import { adjustGold, ensureProfile, listFarmSaves, selectFarmSave } from "./profile-store";
import {
  __resetStackAcresSoilTilesForTest,
  listStackAcresSoilTiles,
  placeStackAcresSoilTile as laySoilBed,
} from "./stackacres-soil-store";
import { CROP_FIELD_BEDS } from "@/lib/stackacres/world";
import { SOIL_TILE, soilTileAt } from "@/lib/stackacres/soil";
import { herdKey, isHerdMapTile } from "@/lib/stackacres/herd";
import { HERD_AWAY_MESSAGES, herdAway } from "@/lib/stackacres/herd-risk";
import { GUARD_DOG_CAP, GUARD_DOG_GOLD, GUARD_DOG_RANGE } from "@/lib/stackacres/guard-dog";
import { isHoeableMapTile, isWildMapTile, mapToSoilTile, soilToMapTile } from "@/lib/stackacres/hoeable";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "@/lib/stackacres/homestead-ground";
import { listEmpireBuildings, placeEmpireBuilding as placeEmpireBuildingRow } from "./stackacres-empire-building-store";
import { layoutFingerprint } from "@/lib/stackacres/empire-buildings";

/** `n` bed squares side by side on open yard grass, read off the real map. */
function yardRow(n: number): { tx: number; ty: number }[] {
  const yard = (mx: number, my: number) => isHoeableMapTile(mx, my) && !isWildMapTile(mx, my);
  for (let my = 0; my < HOMESTEAD_MAP_HEIGHT; my++) {
    for (let mx = 0; mx + n <= HOMESTEAD_MAP_WIDTH; mx++) {
      if (Array.from({ length: n }, (_, i) => yard(mx + i, my)).every(Boolean)) {
        return Array.from({ length: n }, (_, i) => mapToSoilTile(mx + i, my));
      }
    }
  }
  throw new Error("no open yard grass on the Homestead");
}
import {
  STACKACRES_BASE_CAP,
  STACKACRES_CATALOGUE,
  STACKACRES_CROPS,
  STACKACRES_FEED,
  STACKACRES_MAX_EXTRA_CAP,
  STACKACRES_MUCK_CHANCE,
  STACKACRES_SEED_BAGS_PER_PURCHASE,
  stackacresCapacityMaterials,
  stackacresCapacityPrice,
  type StackAcresCrop,
  type StackAcresStock,
} from "@/lib/stackacres/catalogue";
import { STARTER_CARROT_COUNT, STARTER_SEED_COUNT, STARTER_SEED_CROP } from "@/lib/stackacres/starter-seeds";
import { hungryAtFor } from "@/lib/stackacres/units";
import {
  __resetStackAcresSeedStockForTest,
  adjustStackAcresSeedStock,
  readStackAcresSeedStock,
} from "./stackacres-seed-store";
import { stackacresStockPrice } from "@/lib/stackacres/market";
import { WATER_CAPACITY } from "@/lib/stackacres/water-can";
import {
  STACKACRES_STARTING_TIER,
  STACKACRES_TOOL_TIER_DEFS,
  __setTrowelCritChanceForTest,
  nextToolTier,
  toolUpgradePrice,
} from "@/lib/stackacres/equipment";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";
import {
  HOME_SECTORS,
  SECTOR_LADDER,
  STACKACRES_SECTORS,
  unlockedPlotCount,
  type SectorId,
} from "@/lib/stackacres/sectors";
import {
  STACKACRES_STOCK,
  STACKACRES_YIELDS,
  itemSellPrice,
  yieldValue,
} from "@/lib/stackacres/items";
import { STACKACRES_UPKEEP_FREE_PLOTS, stackacresUpkeepFee } from "@/lib/stackacres/upkeep";
import { machineItemSellPrice } from "@/lib/stackacres/machine-items";
import {
  WHEAT_DURATION_MS,
  WHEAT_PLOT_CAP,
  WHEAT_SEED_COST,
  WHEAT_YIELD_QUANTITY,
} from "@/lib/stackacres/wheat-plot";
import { MACHINE_CAP, MACHINE_CATALOGUE, MACHINE_KINDS, isRetiredMachine } from "@/lib/stackacres/machines";
import { MAX_INSTANT_BATCHES, MAX_RUN_BATCHES, RECIPE_CATALOGUE } from "@/lib/stackacres/recipes";
import {
  HIDDEN_ZONES,
  STACKACRES_DICE_BOOST_ARMED_KEY,
  STACKACRES_DICE_CRIT_BONUS,
  secretZoneAttemptKey,
} from "@/lib/stackacres/secrets";

// These tests assert exact harvest payouts, so the Trowel's luck is switched off here.
// The luck has its own tests below ("a lucky pick on the free rung").
__setTrowelCritChanceForTest(0);


// Passthrough by default; one test swaps createStackAcresUnit's next call for
// a thrown error, standing in for the DB trigger raising (which the memory
// branch cannot do). Found in security review on the Mint: that throw once
// skipped the refund entirely.
// The service rolls with secureRandom; these tests pin outcomes by spying on Math.random.
vi.mock("@/lib/secure-random", () => ({ secureRandom: () => Math.random() }));
// Weather rolls per farm and these farms are random, so every day here is dry. Rain has its own tests in
// stackacres-sleep-service.test.ts.
vi.mock("@/lib/stackacres/weather", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/stackacres/weather")>()),
  isRainyDay: () => false,
}));

vi.mock("./stackacres-store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./stackacres-store")>();
  return {
    ...actual,
    createStackAcresUnit: vi.fn(actual.createStackAcresUnit),
    getStackAcresUnit: vi.fn(actual.getStackAcresUnit),
    // Also a passthrough spy, so one test can hand back a row whose snapshot
    // disagrees with the live catalogue. Nothing else can make those two
    // differ, because the guarded write refuses to re-settle a working unit.
    // It is THIS one the harvest reads -- a sweep lists rows rather than
    // fetching them one at a time.
    listStackAcresUnits: vi.fn(actual.listStackAcresUnits),
    // Passthrough spy, so one test can stand in for a donation write failing --
    // the memory branch has no DB to fail for real.
    markStackAcresDonated: vi.fn(actual.markStackAcresDonated),
    // Passthrough spy, so one test can stand in for a lost race on the
    // hidden-secrets Land Maintenance trade -- the memory branch's own
    // raise-to-target check cannot be raced from a single synchronous test.
    raiseStackAcresUpkeep: vi.fn(actual.raiseStackAcresUpkeep),
    takeStackAcresUpkeep: vi.fn(actual.takeStackAcresUpkeep),
    // Passthrough spy, so one test can stand in for a catch credit failing
    // after the bait was spent.
    adjustStackAcresInventory: vi.fn(actual.adjustStackAcresInventory),
  };
});

/**
 * The StackAcres money contract, in memory mode.
 *
 * A harvest fills the barn and pays no Gold. Gold leaves the farm only
 * through Sell, a Town Contract, the Vat or the Preserves Cellar -- see the
 * "currency wall" block near the bottom. StackAcres had a flat daily
 * Gold-earning ceiling that gated the first three (plus the forage drone); it was removed
 * 2026-09-12 (Kayo's call), so none of them are capped any more.
 *
 * Nothing here can lose a sowing, so there is no losing branch to check --
 * what has to hold is exact and it all sits on the guards: the seed leaves
 * exactly once at stocking, the snapshotted yield is credited exactly once at
 * harvest and never before readiness, feed is spent exactly once per
 * feeding, and every failure path either never debits or refunds.
 */

const T0 = new Date("2026-08-31T12:00:00.000Z");
const HEN = STACKACRES_CATALOGUE.hen;
const CATTLE = STACKACRES_CATALOGUE.cattle;
const SPROUT = STACKACRES_CATALOGUE.carrot;
const HEN_READY = new Date(T0.getTime() + HEN.durationMs);
const HEN_YIELD = STACKACRES_YIELDS.hen;

/**
/**
 * The most plots the game can ever bill for: every stock kind, every capacity
 * slot bought. `settled` below pre-pays against this rather than against the
 * farm's plots as they stand, so nothing a test buys mid-way can push the
 * day's bill above what was already paid and land a charge in the middle of
 * an assertion about seed costs.
 */
const MAX_PLOTS = STACKACRES_STOCK.length * (STACKACRES_BASE_CAP + STACKACRES_MAX_EXTRA_CAP);

/**
 * A profile with Gold, which is now the only thing a farm needs -- there is no
 * starting grant to trigger any more.
 *
 * EVERY SECTOR IS CLEARED AND THE DAY'S LAND FEE IS PRE-PAID by default, and
 * that is a deliberate seam rather than a shortcut. Almost every test in this
 * file is about stock, money ordering or the settlement guards, and none of
 * them are about land -- so it is pre-cleared and those tests keep asserting
 * exactly the arithmetic they were written for. Land Maintenance passes
 * `settled: false`; both start where a real farm starts.
 */
/**
 * How many beds `funded` tills: a 12 x 12 block, one per crop per slot with
 * room to spare. Sized against the widest sow in this file -- "a farm full
 * of stock" puts every one of the 22 crops in to its cap -- so no
 * crop-sowing test ever runs the farm out of ground by accident. The Crop
 * Fields' lattice is 24 x 24 (CROP_FIELD_BEDS at SOIL_TILE), so this fits
 * with a margin on every side.
 */
const FUNDED_BEDS = 144;
const FUNDED_BED_ROW = 12;

async function funded(
  gold = 500_000,
  {
    land = [...SECTOR_LADDER],
    settled = true,
    cropFieldsUnlocked = true,
    beds = true,
  }: {
    land?: SectorId[];
    settled?: boolean;
    /** The Crop Fields' bed-tiling and crop-stocking routes are gated on the
     *  standalone unlock now (lib/stackacres/crop-fields.ts) -- this file's
     *  own tests all predate that gate and assume a farm ready to sow, so it
     *  defaults open. Pass `false` only for a test asking about milestone
     *  progress itself, where a truly bare farm is the point. */
    cropFieldsUnlocked?: boolean;
    /** A crop needs a bed under it now (2026-09-09, `stockStackAcres`'s own
     *  gate) -- every crop-sowing test here predates that too, so a funded
     *  farm starts with `FUNDED_BEDS` plain beds already tilled. Pass `false`
     *  only for the test about the gate itself. */
    beds?: boolean;
  } = {},
) {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  const delta = gold - profile.goldBalance;
  if (delta !== 0) await adjustGold(profile.id, delta);
  for (const sector of land) await recordStackAcresSectorCleared(profile.id, sector, T0);
  if (cropFieldsUnlocked) await recordStackAcresCropFieldsUnlocked(profile.id, T0);
  if (settled) {
    await raiseStackAcresUpkeep(
      profile.id,
      stackacresExchangeDay(T0),
      stackacresUpkeepFee(MAX_PLOTS),
    );
  }
  // Ray's seed shelf gates planting a crop now (see the 2026-09-07 seed
  // inventory pass) -- "funded" has always meant "ready to do anything this
  // suite might ask of it", and every crop-stocking test in this file
  // predates that gate, so a funded farm starts carrying a deep shelf of
  // every crop rather than making each of those call sites buy seed first.
  for (const crop of STACKACRES_CROPS) await adjustStackAcresSeedStock(profile.id, crop, 1000);
  // Same "ready to do anything this suite might ask of it" posture as the
  // seed shelf above -- a funded farm never has to chop a tree or mine a
  // boulder first just to place the Mill, Loom, Feed Silo or Preserves
  // Cellar this file's own tests place freely.
  await adjustStackAcresInventory(profile.id, "wood", 1000);
  await adjustStackAcresInventory(profile.id, "stone", 1000);
  await adjustStackAcresInventory(profile.id, "straw", 1000);
  if (beds) {
    // Straight into the store, not through `placeStackAcresSoilTile`: that
    // route spends a bag off Ray's shelf, and nothing here is about bags.
    // A block of plain beds one tile in from the Crop Fields' own corner.
    const origin = soilTileAt(CROP_FIELD_BEDS.x + SOIL_TILE, CROP_FIELD_BEDS.y + SOIL_TILE);
    for (let i = 0; i < FUNDED_BEDS; i += 1) {
      await laySoilBed(
        profile.id,
        origin.tx + (i % FUNDED_BED_ROW),
        origin.ty + Math.floor(i / FUNDED_BED_ROW),
      );
    }
  }
  // Legacy service tests exercise animal economics, not the new construction
  // prerequisite. Give their funded farm the same starter coop and yard a
  // player would build through the UI; dedicated prerequisite tests use a
  // fresh profile instead.
  await placeEmpireBuildingRow(profile.id, null, "coop", "homestead", 36, 27, "");
  for (const [tx, ty] of [[35, 27], [40, 27], [36, 26], [36, 30]] as const) {
    const buildings = await listEmpireBuildings(profile.id);
    await placeEmpireBuildingRow(profile.id, null, "fence", "homestead", tx, ty, layoutFingerprint(buildings));
  }
  return { token, id: profile.id };
}

async function balance(token: string): Promise<number> {
  return (await ensureProfile(token)).goldBalance;
}

/**
 * Feeds every still-working hen in this profile that would otherwise be
 * hungry by `now`, right at the moment it first went hungry -- starvedMs is
 * therefore 0, so `readyAt` never moves. Bypasses the feed-serving cost by
 * calling the store directly rather than the service's `feedStackAcres`.
 *
 * Hen hunger (8m) sits inside the Hen Coop's own 15m cycle since 2026-09-11
 * (catalogue.ts's `spoils` flag). The vast majority of this file's hen tests
 * predate that and are about collect/harvest/muck/museum/crit mechanics, not
 * feeding -- this keeps an otherwise-untouched hen reaching its own `readyAt`
 * exactly as it always did, instead of voiding a cycle none of them are
 * testing. Bounded, not unbounded: a hen only needs re-feeding here if a
 * test's `now` is far enough out that one feed's fresh hunger window is
 * itself exceeded, which never happens for the timestamps this file uses.
 */
async function keepHensFed(id: string, now: Date): Promise<void> {
  // Reads through REAL, not the mocked import: this is harness setup, not
  // the thing under test, and it must not consume a `mockResolvedValueOnce`
  // a test queued for its own single call into the real code path.
  const rows = await REAL.listStackAcresUnits(id);
  for (const row of rows) {
    if (row.stock !== "hen" || row.status !== "working") continue;
    let current = row;
    for (let guard = 0; guard < 1000; guard += 1) {
      const hungryAt = hungryAtFor(current);
      if (!hungryAt || Date.parse(hungryAt) > now.getTime()) break;
      const fed = await feedStackAcresUnit(current, new Date(hungryAt), new Date(current.readyAt), null, 0);
      if (!fed) break;
      current = fed;
    }
  }
}

/** Brings in one named unit -- what tapping it on the map does. */
async function collectOne(token: string, unitId: string, now = T0) {
  const { id } = await ensureProfile(token);
  await keepHensFed(id, now);
  return harvestStackAcres(token, { unitIds: [unitId] }, now);
}

/** Brings in every ready unit at once -- what the sweep button does. Also
 *  keeps hens fed first, for the same reason `collectOne` does. */
async function harvestAll(token: string, now: Date) {
  const { id } = await ensureProfile(token);
  await keepHensFed(id, now);
  return harvestStackAcres(token, {}, now);
}

/** The most recently created unit of `stock` in a view -- reliable because
 *  listStackAcresUnits orders by createdAt ascending and every test here
 *  stocks one kind at a time. */
function unitOf(view: StackAcresView, stock: StackAcresStock) {
  const matches = view.units.filter((u) => u.stock === stock);
  const unit = matches[matches.length - 1];
  if (!unit) throw new Error(`No ${stock} unit in this view`);
  return unit;
}

/**
 * The real implementations, captured before any test can replace them.
 *
 * `vi.mocked(fn).mockImplementation(fn)` looks like a reset and is actually
 * infinite recursion -- the imported binding IS the spy, so the spy ends up
 * calling itself. That shipped here for one run and turned every later test in
 * the file into a stack overflow, which is a good reminder that a leaked mock
 * fails somewhere other than where it was set.
 */
const REAL = {
  createStackAcresUnit: vi.mocked(createStackAcresUnit).getMockImplementation()!,
  getStackAcresUnit: vi.mocked(getStackAcresUnit).getMockImplementation()!,
  listStackAcresUnits: vi.mocked(listStackAcresUnits).getMockImplementation()!,
  markStackAcresDonated: vi.mocked(markStackAcresDonated).getMockImplementation()!,
  raiseStackAcresUpkeep: vi.mocked(raiseStackAcresUpkeep).getMockImplementation()!,
  adjustStackAcresInventory: vi.mocked(adjustStackAcresInventory).getMockImplementation()!,
};

beforeEach(() => {
  __resetStackAcresForTest();
  __resetStackAcresSeedStockForTest();
  __resetStackAcresSoilTilesForTest();
  __resetStackAcresRevisionsForTest();
  __resetStackAcresHuntForTest();
  __resetStackAcresLoungeForTest();
  resetStoneNodeStoreForTests();
  vi.mocked(createStackAcresUnit).mockImplementation(REAL.createStackAcresUnit);
  vi.mocked(getStackAcresUnit).mockImplementation(REAL.getStackAcresUnit);
  vi.mocked(listStackAcresUnits).mockImplementation(REAL.listStackAcresUnits);
  vi.mocked(markStackAcresDonated).mockImplementation(REAL.markStackAcresDonated);
  vi.mocked(raiseStackAcresUpkeep).mockImplementation(REAL.raiseStackAcresUpkeep);
  vi.mocked(adjustStackAcresInventory).mockImplementation(REAL.adjustStackAcresInventory);
});

describe("stocking", () => {
  it("debits Gold and snapshots the yield and readiness onto the unit", async () => {
    const { token } = await funded();
    const before = await balance(token);

    const view = await stockStackAcres(token, { stock: "hen" }, T0);

    expect(await balance(token)).toBe(before - HEN.seedCost);
    const unit = unitOf(view, "hen");
    expect(unit.state).toBe("working");
    expect(unit.stake).toBe(HEN.seedCost);
    expect(unit.yieldQuantity).toBe(HEN_YIELD.quantity);
    expect(unit.readyAt).toBe(HEN_READY.toISOString());
  });

  it("is a sink: seeding one cycle costs a fiftieth of owning the tier", async () => {
    // The two prices are the same purchase at different terms, and the gap
    // between them is what makes both worth offering. If seeding ever costs
    // near the outright price, the shelf has one real option on it.
    for (const stock of STACKACRES_STOCK) {
      expect(STACKACRES_CATALOGUE[stock].seedCost * 50).toBe(stackacresStockPrice(stock));
    }
  });

  it("marks an animal fed on arrival and leaves a crop with no feed clock", async () => {
    const { token } = await funded();

    const henView = await stockStackAcres(token, { stock: "hen" }, T0);
    const fieldView = await stockStackAcres(token, { stock: "carrot" }, T0);

    expect(unitOf(henView, "hen").hungryAt).not.toBeNull();
    const carrot = unitOf(fieldView, "carrot");
    expect(carrot.hungryAt).toBeNull();
  });

  it("refuses when the purse cannot cover the seed, and takes nothing", async () => {
    const { token } = await funded(HEN.seedCost - 1);
    await expect(stockStackAcres(token, { stock: "hen" }, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect(await balance(token)).toBe(HEN.seedCost - 1);
  });

  it("refunds when the guarded write throws, standing in for the DB trigger", async () => {
    const { token } = await funded();
    const before = await balance(token);
    vi.mocked(createStackAcresUnit).mockRejectedValueOnce(new Error("trigger said no"));

    await expect(stockStackAcres(token, { stock: "hen" }, T0)).rejects.toThrow("trigger said no");
    expect(await balance(token)).toBe(before);
  });

  // A farm with no beds dug has nowhere to put a crop at all.
  it("refuses a crop with no bed left anywhere, and the seed comes back", async () => {
    const { token } = await funded(500_000, { beds: false });
    const seedsBefore = (await readStackAcres(token, T0)).seedStock.carrot;

    await expect(stockStackAcres(token, { stock: "carrot" }, T0)).rejects.toThrow(/bed/);

    const after = await readStackAcres(token, T0);
    expect(after.units.filter((u) => u.stock === "carrot")).toHaveLength(0);
    expect(after.seedStock.carrot).toBe(seedsBefore);
  });

  it("refuses a crop bought outright with no bed left anywhere, and the Gold comes back", async () => {
    const { token, id } = await funded(500_000, { beds: false });
    await createStackAcresMachine(id, "mill"); // Opens corn (seed-unlocks.ts).
    const before = await balance(token);

    await expect(buyStackAcresStock(token, { stock: "corn" }, T0)).rejects.toThrow(/bed/);

    const after = await readStackAcres(token, T0);
    expect(after.units.filter((u) => u.stock === "corn")).toHaveLength(0);
    expect(await balance(token)).toBe(before);
  });

  it("stands a crop bought outright in a real bed, not on the scatter fallback", async () => {
    const { token, id } = await funded();
    await createStackAcresMachine(id, "mill"); // Opens corn (seed-unlocks.ts).
    const view = await buyStackAcresStock(token, { stock: "corn" }, T0);
    expect(unitOf(view, "corn").soilSlot).not.toBeNull();
  });

  it("never sells a tier-1 crop outright, and takes nothing for trying", async () => {
    // Tier 1 is the hand-worked tier -- seed only, at any purse size.
    const { token } = await funded();
    const before = await balance(token);

    await expect(buyStackAcresStock(token, { stock: "carrot" }, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );

    const after = await readStackAcres(token, T0);
    expect(after.units.filter((u) => u.stock === "carrot")).toHaveLength(0);
    expect(await balance(token)).toBe(before);
  });

  it("still buys livestock outright with nothing tilled -- an animal has no bed to need", async () => {
    const { token } = await funded(500_000, { beds: false });
    const view = await buyStackAcresStock(token, { stock: "hen" }, T0);
    expect(unitOf(view, "hen").state).toBe("working");
  });

  it("still sows livestock and Greenhouse crops with nothing tilled -- neither stands on a bed", async () => {
    const { token } = await funded(500_000, { beds: false });
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    expect(unitOf(view, "hen").state).toBe("working");
  });

  it("counts each kind against its own cap, independent of the others", async () => {
    const { token } = await funded();
    for (let i = 0; i < STACKACRES_BASE_CAP; i += 1) {
      await stockStackAcres(token, { stock: "hen" }, T0);
    }
    // The hen cap is full...
    await expect(stockStackAcres(token, { stock: "hen" }, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    // ...but a crop and an unrelated animal both still go in -- kinds do not
    // share a budget any more.
    await stockStackAcres(token, { stock: "carrot" }, T0);
    await stockStackAcres(token, { stock: "cattle" }, T0);
    const view = await readStackAcres(token, T0);
    expect(view.units).toHaveLength(STACKACRES_BASE_CAP + 2);
  });

  it("a crop has no cap at all -- past the old 6-unit ceiling keeps sowing", async () => {
    // funded() already shelves 1000 of every crop's seed (this file's own
    // header), so there is nothing extra to buy here.
    const { token } = await funded();
    const ceiling = STACKACRES_BASE_CAP + STACKACRES_MAX_EXTRA_CAP; // the old cap, 6
    for (let i = 0; i < ceiling + 3; i += 1) {
      await stockStackAcres(token, { stock: "carrot" }, T0);
    }
    const view = await readStackAcres(token, T0);
    expect(view.units.filter((u) => u.stock === "carrot")).toHaveLength(ceiling + 3);
  });

  it("stocks a crop by spending a seed off the shelf, never Gold", async () => {
    const { token, id } = await funded();
    await adjustStackAcresSeedStock(id, "carrot", -1000);
    await adjustStackAcresSeedStock(id, "carrot", 3);
    const before = await balance(token);

    const view = await stockStackAcres(token, { stock: "carrot" }, T0);

    expect(await balance(token)).toBe(before);
    // It goes in as seed waiting for its first water.
    expect(unitOf(view, "carrot").state).toBe("dry");
    expect(unitOf(view, "carrot").progress).toBe(0);
    expect(view.seedStock.carrot).toBe(2);
  });

  it("refuses to stock a crop with no seed on the shelf, and moves no Gold", async () => {
    const { token, id } = await funded();
    await adjustStackAcresSeedStock(id, "carrot", -1000);
    const before = await balance(token);

    const refused = stockStackAcres(token, { stock: "carrot" }, T0);
    await expect(refused).rejects.toBeInstanceOf(StackAcresRequestError);
    // Seed comes from Cora in town now, not Ray's barn.
    await expect(refused).rejects.toThrow("You have no Carrot seeds. Cora sells them at the market or the grocery in town");
    expect(await balance(token)).toBe(before);
    expect((await readStackAcres(token, T0)).units).toEqual([]);
  });

  it("still stocks livestock straight for Gold, unchanged -- there is no seed shelf for it", async () => {
    const { token, id } = await funded();
    await adjustStackAcresSeedStock(id, "carrot", -1000);
    const before = await balance(token);

    const view = await stockStackAcres(token, { stock: "hen" }, T0);

    expect(await balance(token)).toBe(before - HEN.seedCost);
    expect(unitOf(view, "hen").state).toBe("working");
  });

  it("refunds the seed when the guarded write throws, standing in for the DB trigger", async () => {
    const { token, id } = await funded();
    await adjustStackAcresSeedStock(id, "carrot", -1000);
    await adjustStackAcresSeedStock(id, "carrot", 1);
    vi.mocked(createStackAcresUnit).mockRejectedValueOnce(new Error("trigger said no"));

    await expect(stockStackAcres(token, { stock: "carrot" }, T0)).rejects.toThrow("trigger said no");

    expect((await readStackAcres(token, T0)).seedStock.carrot).toBe(1);
  });
});

describe("buyStackAcresSeed — Ray's shelf", () => {
  it("sells carrot seed before any processing building exists", async () => {
    const { token, id } = await funded();
    await adjustStackAcresSeedStock(id, "carrot", -1000);

    const view = await buyStackAcresSeed(token, { crop: "carrot", quantity: 1 }, T0);

    expect(view.seedStock.carrot).toBe(1);
  });

  it("charges the crop's seed price x quantity and shelves the seeds", async () => {
    const { token, id } = await funded();
    await createStackAcresMachine(id, "stew_pot"); // Opens carrots (seed-unlocks.ts).
    await adjustStackAcresSeedStock(id, "carrot", -1000);
    const start = await balance(token);

    const view = await buyStackAcresSeed(token, { crop: "carrot", quantity: 3 }, T0);

    expect(await balance(token)).toBe(start - STACKACRES_CATALOGUE.carrot.seedCost * 3);
    expect(view.seedStock.carrot).toBe(3);
  });

  it("refuses when Gold is short and shelves nothing", async () => {
    const { token, id } = await funded(10);
    await adjustStackAcresSeedStock(id, "carrot", -1000);
    // One bag stopped being enough to overdraw 10 Gold once tier 1's seed
    // dropped to 1 Gold, so order the most one purchase allows.
    const quantity = STACKACRES_SEED_BAGS_PER_PURCHASE;
    expect(STACKACRES_CATALOGUE.carrot.seedCost * quantity).toBeGreaterThan(10);

    await expect(
      buyStackAcresSeed(token, { crop: "carrot", quantity }, T0),
    ).rejects.toBeInstanceOf(StackAcresRequestError);

    expect(await balance(token)).toBe(10);
    expect((await readStackAcres(token, T0)).seedStock.carrot ?? 0).toBe(0);
  });

  it("bounds the quantity a single purchase may name", async () => {
    const { token, id } = await funded();
    await adjustStackAcresSeedStock(id, "carrot", -1000);
    for (const quantity of [0, -5, STACKACRES_SEED_BAGS_PER_PURCHASE + 1]) {
      await expect(
        buyStackAcresSeed(token, { crop: "carrot", quantity }, T0),
      ).rejects.toBeInstanceOf(StackAcresRequestError);
    }
    expect((await readStackAcres(token, T0)).seedStock.carrot ?? 0).toBe(0);
  });

  it("refuses an unknown or livestock id outright rather than degrading", async () => {
    const { token } = await funded();
    await expect(
      buyStackAcresSeed(token, { crop: "hen", quantity: 1 }, T0),
    ).rejects.toBeInstanceOf(StackAcresRequestError);
    await expect(
      buyStackAcresSeed(token, { crop: "not-a-real-crop", quantity: 1 }, T0),
    ).rejects.toBeInstanceOf(StackAcresRequestError);
  });
});

describe("claimStackAcresStarterSeeds, Ray's first pouch", () => {
  it("shelves the starter radish seed and takes no Gold", async () => {
    const { token, id } = await funded();
    await adjustStackAcresSeedStock(id, STARTER_SEED_CROP, -1000);
    const start = await balance(token);

    const view = await claimStackAcresStarterSeeds(token, T0);

    expect(view.seedStock[STARTER_SEED_CROP]).toBe(STARTER_SEED_COUNT);
    // And a few carrots from his cellar, for the sale that ends his walk-through.
    expect(view.inventory.carrot).toBe(STARTER_CARROT_COUNT);
    expect(await balance(token)).toBe(start);
  });

  it("gives one pouch for the life of the farm, even from two taps at once", async () => {
    const { token, id } = await funded();
    await adjustStackAcresSeedStock(id, STARTER_SEED_CROP, -1000);

    await Promise.all([claimStackAcresStarterSeeds(token, T0), claimStackAcresStarterSeeds(token, T0)]);
    await claimStackAcresStarterSeeds(token, T0);

    expect((await readStackAcres(token, T0)).seedStock[STARTER_SEED_CROP]).toBe(STARTER_SEED_COUNT);
  });

  it("is what says a farm has seen the opening, on the read and nowhere else", async () => {
    const { token } = await funded();
    expect((await readStackAcres(token, T0)).openingSeen).toBe(false);

    const claimed = await claimStackAcresStarterSeeds(token, T0);
    expect(claimed.openingSeen).toBeUndefined();
    expect((await readStackAcres(token, T0)).openingSeen).toBe(true);
  });
});

describe("hunger", () => {
  const hungryAt = new Date(T0.getTime() + (CATTLE.hungerMs ?? 0) + 1000);

  it("freezes a pen past its feed window instead of letting it finish", async () => {
    const { token } = await funded();
    const view = await stockStackAcres(token, { stock: "cattle" }, T0);
    const unitId = unitOf(view, "cattle").id;

    // Well past readiness, but it went hungry long before that.
    const wayLater = new Date(T0.getTime() + CATTLE.durationMs + 60_000);
    const later = await readStackAcres(token, wayLater);
    expect(unitOf(later, "cattle").state).toBe("hungry");

    await expect(collectOne(token, unitId, wayLater)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
  });

  it("spends one serving and pushes readiness out by the time spent hungry", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "cattle" }, T0);
    const unitId = unitOf(view, "cattle").id;
    await adjustStackAcresFeed(id, 2);

    const before = await getStackAcresUnit(id, unitId);
    const fedAt = new Date(hungryAt.getTime() + 60_000);
    await feedStackAcres(token, unitId, fedAt);

    const after = await getStackAcresUnit(id, unitId);
    const starved = fedAt.getTime() - (T0.getTime() + (CATTLE.hungerMs ?? 0));
    expect(Date.parse(after?.readyAt ?? "")).toBe(Date.parse(before?.readyAt ?? "") + starved);
    expect(after?.lastFedAt).toBe(fedAt.toISOString());
    expect(await readStackAcresFeed(id)).toBe(1);
  });

  it("does not spend feed when cattle have no Straw bedding", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "cattle" }, T0);
    const unitId = unitOf(view, "cattle").id;
    await adjustStackAcresInventory(id, "straw", -1000);
    await adjustStackAcresFeed(id, 1);

    await expect(feedStackAcres(token, unitId, hungryAt)).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("Straw bedding"),
    });
    expect(await readStackAcresFeed(id)).toBe(1);
    expect((await readStackAcres(token, hungryAt)).inventory.straw ?? 0).toBe(0);
  });

  it("refuses to feed with an empty barn, and spends nothing", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "cattle" }, T0);
    const unitId = unitOf(view, "cattle").id;

    await expect(feedStackAcres(token, unitId, hungryAt)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect(await readStackAcresFeed(id)).toBe(0);
  });

  it("never lets neglect cost produce: the snapshotted yield is untouched by feeding", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "cattle" }, T0);
    const unitId = unitOf(view, "cattle").id;
    await adjustStackAcresFeed(id, 1);
    await feedStackAcres(token, unitId, new Date(hungryAt.getTime() + 5 * 60 * 60 * 1000));
    expect((await getStackAcresUnit(id, unitId))?.yieldQuantity).toBe(STACKACRES_YIELDS.cattle.quantity);
  });
});

describe("feeding a whole pen", () => {
  const hungryAt = new Date(T0.getTime() + (CATTLE.hungerMs ?? 0) + 1000);
  const fedAt = new Date(hungryAt.getTime() + 60_000);
  const cattleOf = async (id: string) =>
    (await listStackAcresUnits(id)).filter((unit) => unit.stock === "cattle");

  it("feeds every hungry animal in the pen, one serving each", async () => {
    const { token, id } = await funded();
    await stockStackAcres(token, { stock: "cattle" }, T0);
    await stockStackAcres(token, { stock: "cattle" }, T0);
    await adjustStackAcresFeed(id, 5);

    await feedStackAcresPen(token, "oxfields", fedAt);

    const cattle = await cattleOf(id);
    expect(cattle).toHaveLength(2);
    for (const unit of cattle) expect(unit.lastFedAt).toBe(fedAt.toISOString());
    expect(await readStackAcresFeed(id)).toBe(3);
  });

  it("feeds as many as the feed covers, then stops without refusing", async () => {
    const { token, id } = await funded();
    await stockStackAcres(token, { stock: "cattle" }, T0);
    await stockStackAcres(token, { stock: "cattle" }, T0);
    await adjustStackAcresFeed(id, 1);

    await feedStackAcresPen(token, "oxfields", fedAt);

    const fed = (await cattleOf(id)).filter((unit) => unit.lastFedAt === fedAt.toISOString());
    expect(fed).toHaveLength(1);
    expect(await readStackAcresFeed(id)).toBe(0);
  });

  it("refuses when nobody in the pen is hungry, and spends nothing", async () => {
    const { token, id } = await funded();
    await stockStackAcres(token, { stock: "cattle" }, T0);
    await adjustStackAcresFeed(id, 2);

    await expect(feedStackAcresPen(token, "oxfields", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await readStackAcresFeed(id)).toBe(2);
  });

  it("only feeds the pen it was dropped on", async () => {
    const { token, id } = await funded();
    await stockStackAcres(token, { stock: "cattle" }, T0);
    await adjustStackAcresFeed(id, 2);

    await expect(feedStackAcresPen(token, "henhaven", fedAt)).rejects.toBeInstanceOf(StackAcresRequestError);
    const [cow] = await cattleOf(id);
    expect(cow?.lastFedAt).not.toBe(fedAt.toISOString());
    expect(await readStackAcresFeed(id)).toBe(2);
  });

  it("refuses with an empty barn", async () => {
    const { token, id } = await funded();
    await stockStackAcres(token, { stock: "cattle" }, T0);

    await expect(feedStackAcresPen(token, "oxfields", fedAt)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await readStackAcresFeed(id)).toBe(0);
  });

  it("says it is the Straw that is missing when there is feed but no bedding", async () => {
    const { token, id } = await funded();
    await stockStackAcres(token, { stock: "cattle" }, T0);
    await adjustStackAcresFeed(id, 2);
    await adjustStackAcresInventory(id, "straw", -((await readStackAcresInventory(id)).straw ?? 0));

    await expect(feedStackAcresPen(token, "oxfields", fedAt)).rejects.toThrow(/Straw/);
    expect(await readStackAcresFeed(id)).toBe(2);
  });

  it("refuses ground that is not a pen", async () => {
    const { token } = await funded();
    await expect(feedStackAcresPen(token, "farmstead", fedAt)).rejects.toBeInstanceOf(StackAcresRequestError);
  });
});

/**
 * The Hen Coop's own exception to "neglect costs you time, never Gold" (see
 * `spoils` in lib/stackacres/catalogue.ts and `effectiveStackAcresCycle` in
 * lib/stackacres/units.ts). Hen hungerMs (8m) sits inside its own durationMs
 * (15m), so a hen left completely unfed through its own readyAt voids that
 * cycle -- no payout -- and a fresh one starts right at the spoil moment.
 */
describe("hen spoiling", () => {
  it("catches up a long-unfed hen on the next feed, spending one serving and paying nothing for the spoiled cycles", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    const unitId = unitOf(view, "hen").id;
    await adjustStackAcresFeed(id, 1);

    const readyAtMs = T0.getTime() + HEN.durationMs; // the first cycle's own readyAt
    // Offline 3 hours and 2 minutes past that -- 12 more full cycles have
    // silently spoiled on top of the first, landing 2 minutes into the 14th.
    const feedAt = new Date(readyAtMs + 3 * 60 * 60 * 1000 + 2 * 60 * 1000);
    const effectiveStartMs = readyAtMs + 12 * HEN.durationMs;

    await feedStackAcres(token, unitId, feedAt);

    const row = await getStackAcresUnit(id, unitId);
    // The stored row itself caught up -- not just the display -- to the
    // fresh cycle's own clock, fed at the moment this request actually fed it.
    expect(row?.startedAt).toBe(new Date(effectiveStartMs).toISOString());
    expect(row?.readyAt).toBe(new Date(effectiveStartMs + HEN.durationMs).toISOString());
    expect(row?.lastFedAt).toBe(feedAt.toISOString());
    // One feed caught up every spoiled cycle at once -- not one serving per
    // cycle skipped.
    expect(await readStackAcresFeed(id)).toBe(0);

    // Nothing has been paid for any of the spoiled cycles: the barn is still
    // empty, and the only egg this hen will ever pay for THIS cycle is the
    // one for the fresh, unspoiled cycle it is now working.
    expect((await readStackAcres(token, feedAt)).inventory.eggs ?? 0).toBe(0);
    const collected = await collectOne(
      token,
      unitId,
      new Date(effectiveStartMs + HEN.durationMs + 1000),
    );
    expect(collected.inventory.eggs).toBe(HEN_YIELD.quantity);
  });

  it("refuses a spoil catch-up that lost the race, and touches neither the feed nor the winner's row", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    const unitId = unitOf(view, "hen").id;
    await adjustStackAcresFeed(id, 2);

    // What a second tab read before the first one's feed landed.
    const staleUnit = await getStackAcresUnit(id, unitId);

    const raceAt = new Date(T0.getTime() + HEN.durationMs + 3 * 60 * 60 * 1000);
    // The winner: a real feed that catches the row up and bumps its version.
    await feedStackAcres(token, unitId, raceAt);
    const winnerRow = await getStackAcresUnit(id, unitId);

    // The loser: still holding the pre-feed snapshot, so its own version
    // guard cannot match the row any more.
    vi.mocked(getStackAcresUnit).mockResolvedValueOnce(staleUnit);
    await expect(feedStackAcres(token, unitId, raceAt)).rejects.toMatchObject({
      message: "That moved on.",
    });

    // The lost race refunded its serving and left the winner's write alone.
    expect(await readStackAcresFeed(id)).toBe(1);
    expect(await getStackAcresUnit(id, unitId)).toEqual(winnerRow);
  });
});

describe("the watering can", () => {
  const dryAt = new Date(T0.getTime() + 1000);

  it("starts full and spends one unit per watering", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "carrot" }, T0);
    expect(view.water).toBe(WATER_CAPACITY);

    await waterStackAcres(token, unitOf(view, "carrot").id, dryAt);
    expect(await readStackAcresWater(id)).toBe(WATER_CAPACITY - 1);
  });

  it("refuses from an empty can and leaves the crop dry", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "carrot" }, T0);
    await adjustStackAcresWater(id, -WATER_CAPACITY);

    await expect(waterStackAcres(token, unitOf(view, "carrot").id, dryAt)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect(unitOf(await readStackAcres(token, dryAt), "carrot").state).toBe("dry");
    expect(await readStackAcresWater(id)).toBe(0);
  });

  it("spends nothing on ground that is still wet", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "carrot" }, T0);
    const unitId = unitOf(view, "carrot").id;
    await waterStackAcres(token, unitId, T0);

    await waterStackAcres(token, unitId, new Date(T0.getTime() + 1000));
    expect(await readStackAcresWater(id)).toBe(WATER_CAPACITY - 1);
  });

  it("fills back to the brim at the well", async () => {
    const { token, id } = await funded();
    await adjustStackAcresWater(id, -5);

    const view = await drawStackAcresWater(token, T0);
    expect(view.water).toBe(WATER_CAPACITY);
    expect(await readStackAcresWater(id)).toBe(WATER_CAPACITY);
  });
});

describe("group-watering a >=2x2 block", () => {
  const dryAt = new Date(T0.getTime() + 1000);

  const sowThree = async (token: string) => {
    let view = await stockStackAcres(token, { stock: "carrot" }, T0);
    view = await stockStackAcres(token, { stock: "carrot" }, T0);
    view = await stockStackAcres(token, { stock: "carrot" }, T0);
    return view.units.filter((u) => u.stock === "carrot").map((u) => u.id);
  };

  it("waters every named unit and spends one unit of water each", async () => {
    const { token, id } = await funded();
    const ids = await sowThree(token);

    const view = await waterStackAcresGroup(token, ids, dryAt);
    for (const unitId of ids) {
      expect(view.units.find((u) => u.id === unitId)?.state).not.toBe("dry");
    }
    expect(await readStackAcresWater(id)).toBe(WATER_CAPACITY - 3);
  });

  it("waters as far as the can goes, and does not error on running out", async () => {
    const { token, id } = await funded();
    const ids = await sowThree(token);
    await adjustStackAcresWater(id, -(WATER_CAPACITY - 2));

    const view = await waterStackAcresGroup(token, ids, dryAt);
    const stillDry = ids.filter((unitId) => view.units.find((u) => u.id === unitId)?.state === "dry");
    expect(stillDry).toHaveLength(1);
    expect(await readStackAcresWater(id)).toBe(0);
  });

  it("skips names that are not actually dry rather than erroring", async () => {
    const { token } = await funded();
    const ids = await sowThree(token);
    // Watered at the same instant the group request lands: its thirstyAt is
    // now in the future, so it is not dry when the group call checks it.
    await waterStackAcres(token, ids[0], dryAt);

    const view = await waterStackAcresGroup(token, ids, dryAt);
    expect(view.units.find((u) => u.id === ids[0])?.state).not.toBe("dry");
    expect(view.units.find((u) => u.id === ids[1])?.state).not.toBe("dry");
    expect(view.units.find((u) => u.id === ids[2])?.state).not.toBe("dry");
  });

  it("refuses when nothing named is actually waterable", async () => {
    const { token, id } = await funded();
    const ids = await sowThree(token);
    for (const unitId of ids) await waterStackAcres(token, unitId, T0);

    // Still T0, before any of the three would dry out again.
    await expect(waterStackAcresGroup(token, ids, T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await readStackAcresWater(id)).toBe(WATER_CAPACITY - 3);
  });
});

describe("group-planting a >=2x2 block", () => {
  // `funded()`'s own bed block: a 12-wide row-major grid starting here, so
  // these four are always a real, bare 2x2 corner of it.
  const bedOrigin = soilTileAt(CROP_FIELD_BEDS.x + SOIL_TILE, CROP_FIELD_BEDS.y + SOIL_TILE);
  const block2x2 = [
    { tx: bedOrigin.tx, ty: bedOrigin.ty },
    { tx: bedOrigin.tx + 1, ty: bedOrigin.ty },
    { tx: bedOrigin.tx, ty: bedOrigin.ty + 1 },
    { tx: bedOrigin.tx + 1, ty: bedOrigin.ty + 1 },
  ];

  it("plants every named tile and spends one seed each", async () => {
    const { token, id } = await funded();
    await adjustStackAcresSeedStock(id, "carrot", -1000);
    await adjustStackAcresSeedStock(id, "carrot", 4);

    const view = await stockStackAcresGroup(token, { stock: "carrot", tiles: block2x2 }, T0);
    expect(view.units.filter((u) => u.stock === "carrot")).toHaveLength(4);
    expect((await readStackAcresSeedStock(id)).carrot ?? 0).toBe(0);
  });

  it("plants as far as the seed shelf goes, and does not error on running out", async () => {
    const { token, id } = await funded();
    await adjustStackAcresSeedStock(id, "carrot", -1000);
    await adjustStackAcresSeedStock(id, "carrot", 2);

    const view = await stockStackAcresGroup(token, { stock: "carrot", tiles: block2x2 }, T0);
    expect(view.units.filter((u) => u.stock === "carrot")).toHaveLength(2);
    expect((await readStackAcresSeedStock(id)).carrot ?? 0).toBe(0);
  });

  it("skips a tile that already filled rather than erroring", async () => {
    const { token, id } = await funded();
    await stockStackAcres(token, { stock: "carrot", tile: block2x2[0] }, T0);

    const view = await stockStackAcresGroup(token, { stock: "carrot", tiles: block2x2 }, T0);
    // The already-occupied corner stays a single carrot, not two stacked on
    // the same bed -- the other three tiles still went in.
    expect(view.units.filter((u) => u.stock === "carrot")).toHaveLength(4);
    // One seed for the pre-existing plant plus three for the group -- never
    // four, which would mean a seed was spent on the skipped tile too.
    expect((await readStackAcresSeedStock(id)).carrot ?? 0).toBe(1000 - 4);
  });

  it("refuses when every named tile is already occupied", async () => {
    const { token, id } = await funded();
    for (const tile of block2x2) await stockStackAcres(token, { stock: "carrot", tile }, T0);

    await expect(
      stockStackAcresGroup(token, { stock: "carrot", tiles: block2x2 }, T0),
    ).rejects.toBeInstanceOf(StackAcresRequestError);
    expect((await readStackAcresSeedStock(id)).carrot ?? 0).toBe(1000 - 4);
  });

  it("walks a row across beds dug in the yard before the Crop Fields open", async () => {
    // What a brand-new player actually does: dig a few beds by the house, then
    // hold Use and step along them. The single-tap path always allowed this;
    // the group path once refused it outright, which was the bug.
    const { token, id } = await funded(2_000, { land: [], cropFieldsUnlocked: false, beds: false });
    await adjustStackAcresSeedStock(id, "wheat", -1000);
    await adjustStackAcresSeedStock(id, "wheat", 3);
    const row = yardRow(3);
    for (const tile of row) await placeStackAcresSoilTile(token, tile, T0);

    const view = await stockStackAcresGroup(token, { stock: "wheat", tiles: row }, T0);
    expect(view.units.filter((u) => u.stock === "wheat")).toHaveLength(3);
    expect((await readStackAcresSeedStock(id)).wheat ?? 0).toBe(0);
  });

  it("refuses bare ground with no bed on it, and spends no seed doing so", async () => {
    // Nothing about the Crop Fields gates this any more -- they are cleared by
    // being worked, not bought. What is still refused is sowing onto ground
    // nobody has broken: a tile with no bed has no slot to hold a crop.
    const { token, id } = await funded(2_000, { land: [], cropFieldsUnlocked: false, beds: false });
    await adjustStackAcresSeedStock(id, "wheat", -1000);
    await adjustStackAcresSeedStock(id, "wheat", 3);

    await expect(
      stockStackAcresGroup(token, { stock: "wheat", tiles: block2x2 }, T0),
    ).rejects.toThrow(StackAcresRequestError);
    expect((await readStackAcresSeedStock(id)).wheat ?? 0).toBe(3);
  });

  it("refuses livestock -- there is no bed lattice to group over", async () => {
    const { token } = await funded();
    await expect(
      stockStackAcresGroup(token, { stock: "hen", tiles: block2x2 }, T0),
    ).rejects.toBeInstanceOf(StackAcresRequestError);
  });
});

describe("thirst", () => {
  // Corn: seven base days, thirsty. A crop gains a day at each 6 AM turnover only if it was watered
  // during the day that ended. Growing day d starts at 6 AM, one second in.
  const GROW_DAYS = 9; // Three autumn days and four winter days at T0.
  const day = (d: number, extraMs = 1000) =>
    new Date(T0.getTime() + WAKE_HOUR * STACKACRES_HOUR_MS + d * STACKACRES_DAY_MS + extraMs);
  const sowCorn = async (token: string) => {
    const sown = await stockStackAcres(token, { stock: "corn" }, T0);
    return unitOf(sown, "corn").id;
  };
  /** Waters on each growing day from `from` to `to`, inclusive. */
  const waterDays = async (token: string, unitId: string, from: number, to: number) => {
    for (let d = from; d <= to; d += 1) await waterStackAcres(token, unitId, day(d));
  };

  it("never ripens a crop nobody waters, however long it waits", async () => {
    const { token } = await funded();
    const unitId = await sowCorn(token);

    const later = unitOf(await readStackAcres(token, day(60)), "corn");
    expect(later.state).toBe("dry");
    expect(later.isWatered).toBe(false);
    expect(later.progress).toBe(0);
    await expect(collectOne(token, unitId, day(60))).rejects.toBeInstanceOf(StackAcresRequestError);
  });

  it("grows one day for each day it is watered, and is ripe the morning after the last", async () => {
    const { token, id } = await funded();
    const unitId = await sowCorn(token);
    await waterDays(token, unitId, 0, GROW_DAYS - 1);

    // The last watering is still waiting on its night.
    const lastDay = unitOf(await readStackAcres(token, day(GROW_DAYS - 1)), "corn");
    expect(lastDay.state).toBe("working");
    expect(lastDay.daysGrown).toBe(GROW_DAYS - 1);
    await expect(collectOne(token, unitId, day(GROW_DAYS - 1))).rejects.toBeInstanceOf(StackAcresRequestError);

    const morning = unitOf(await readStackAcres(token, day(GROW_DAYS)), "corn");
    expect(morning.state).toBe("ready");
    expect(morning.progress).toBe(1);

    // And it yields. The nine manual waterings earned the capped +2 care bonus.
    const before = await balance(token);
    const paid = await collectOne(token, unitId, day(GROW_DAYS));
    expect(paid.harvest.tally).toEqual([
      { item: STACKACRES_YIELDS.corn.item, quantity: morning.yieldQuantity + 2 },
    ]);
    expect(await balance(token)).toBe(before);
    expect(await getStackAcresUnit(id, unitId)).toBeNull();
  });

  it("costs a missed day a day of growth, and nothing more", async () => {
    const { token } = await funded();
    const unitId = await sowCorn(token);
    await waterDays(token, unitId, 0, 2);
    // Day 3 is skipped. The next morning it is dry and has three days.
    const skipped = unitOf(await readStackAcres(token, day(4)), "corn");
    expect(skipped.state).toBe("dry");
    expect(skipped.daysGrown).toBe(3);

    await waterDays(token, unitId, 4, GROW_DAYS);
    expect(unitOf(await readStackAcres(token, day(GROW_DAYS)), "corn").state).toBe("working");
    expect(unitOf(await readStackAcres(token, day(GROW_DAYS + 1)), "corn").state).toBe("ready");
  });

  it("dries the soil again every morning", async () => {
    const { token } = await funded();
    const unitId = await sowCorn(token);
    const wet = unitOf(await waterStackAcres(token, unitId, day(0)), "corn");
    expect(wet.isWatered).toBe(true);
    expect(unitOf(await readStackAcres(token, day(0, 14 * 60_000)), "corn").isWatered).toBe(true);
    expect(unitOf(await readStackAcres(token, day(1)), "corn").state).toBe("dry");
  });

  it("writes nothing when the ground is still wet, so the day cannot be watered twice for free", async () => {
    const { token, id } = await funded();
    const unitId = await sowCorn(token);
    await waterStackAcres(token, unitId, day(0));
    const before = await getStackAcresUnit(id, unitId);

    // A no-op rather than a refusal: a phone whose clock runs fast paints the Water button itself, and
    // erroring on it is unactionable. Nothing moves: same watering date, same days, no version bump.
    await expect(waterStackAcres(token, unitId, day(0, 60_000))).resolves.toBeDefined();
    const after = await getStackAcresUnit(id, unitId);
    expect(after?.wateredDay).toBe(before?.wateredDay);
    expect(after?.lastWateredAt).toBe(before?.lastWateredAt);
    expect(after?.version).toBe(before?.version);
  });

  it("spends nothing at the till to water", async () => {
    const { token, id } = await funded();
    const startingGold = await balance(token);
    const unitId = await sowCorn(token);
    const spentOnSeed = startingGold - (await balance(token));
    await waterStackAcres(token, unitId, day(0));
    // A crop's seed cost is paid at Ray's shop, not at stocking, and watering is free either way.
    expect(spentOnSeed).toBe(0);
    expect(await balance(token)).toBe(startingGold);
    expect(await readStackAcresFeed(id)).toBe(0);
  });

  it("still harvests a crop that ripened, however long it stands dry afterwards", async () => {
    const { token } = await funded();
    const unitId = await sowCorn(token);
    await waterDays(token, unitId, 0, GROW_DAYS - 1);

    const muchLater = day(GROW_DAYS + 40);
    expect(unitOf(await readStackAcres(token, muchLater), "corn").state).toBe("ready");
    const paid = await collectOne(token, unitId, muchLater);
    expect(paid.harvest.tally[0]?.item).toBe(STACKACRES_YIELDS.corn.item);
  });

  it("restarts a bought crop as seed, and it needs its full days again", async () => {
    const { token, id } = await funded();
    await createStackAcresMachine(id, "mill"); // Opens corn (seed-unlocks.ts).
    await buyStackAcresStock(token, { stock: "corn" }, T0);
    const unitId = unitOf(await readStackAcres(token, T0), "corn").id;

    await waterDays(token, unitId, 0, GROW_DAYS - 1);
    // Collected well after it ripened, the realistic case for a permanent unit.
    const collectedAt = day(GROW_DAYS + 3);
    await collectOne(token, unitId, collectedAt);

    // Back in as seed waiting for water.
    const restarted = await getStackAcresUnit(id, unitId);
    expect(restarted?.lastWateredAt).toBeNull();
    expect(restarted?.daysGrown).toBe(0);
    expect(restarted?.wateredDay).toBeNull();
    const fresh = unitOf(await readStackAcres(token, collectedAt), "corn");
    expect(fresh.state).toBe("dry");
    expect(fresh.progress).toBe(0);

    // A full set of days again, counted from when it is watered.
    await waterDays(token, unitId, GROW_DAYS + 3, GROW_DAYS + 3 + GROW_DAYS - 1);
    expect(unitOf(await readStackAcres(token, day(GROW_DAYS + 3 + GROW_DAYS - 1)), "corn").state).toBe("working");
    expect(unitOf(await readStackAcres(token, day(GROW_DAYS + 3 + GROW_DAYS)), "corn").state).toBe("ready");
  });

  it("sows seed that waits for water, and only the days after it is watered count", async () => {
    const { token, id } = await funded();
    const unitId = await sowCorn(token);

    // A week on, still seed: nothing grew while it sat unwatered.
    const waiting = unitOf(await readStackAcres(token, day(7)), "corn");
    expect(waiting.state).toBe("dry");
    expect(waiting.seed).toBe(true);
    expect(waiting.progress).toBe(0);

    const watered = unitOf(await waterStackAcres(token, unitId, day(7)), "corn");
    expect(watered.state).toBe("working");
    expect(watered.progress).toBe(0);
    const row = await getStackAcresUnit(id, unitId);
    expect(row?.daysGrown).toBe(0);
    expect(row?.wateredDay).toBe(row?.settledDay);
  });

  it("refuses to water livestock, which has no soil", async () => {
    const { token } = await funded();
    const view = await stockStackAcres(token, { stock: "cattle" }, T0);
    const unitId = unitOf(view, "cattle").id;
    await expect(
      waterStackAcres(token, unitId, new Date(T0.getTime() + 10 * 60 * 60 * 1000)),
    ).rejects.toBeInstanceOf(StackAcresRequestError);
  });

  it("rewards manual watering without changing the snapshotted base yield", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "corn" }, T0);
    const unitId = unitOf(view, "corn").id;
    await waterStackAcres(token, unitId, new Date(T0.getTime() + 6 * 60 * 60 * 1000));
    const after = await getStackAcresUnit(id, unitId);
    expect(after?.yieldQuantity).toBe(unitOf(view, "corn").yieldQuantity);
    expect(after?.careBonus).toBe(1);
  });

  it("harvests once and replants the same crop into the same bed", async () => {
    const { token, id } = await funded();
    const seedsBefore = (await readStackAcresSeedStock(id)).corn ?? 0;
    const sown = await stockStackAcres(token, { stock: "corn" }, T0);
    const unitId = unitOf(sown, "corn").id;
    const growDays = unitOf(sown, "corn").growDays ?? 0;
    for (let d = 0; d < growDays; d += 1) {
      await waterStackAcres(token, unitId, new Date(T0.getTime() + d * STACKACRES_DAY_MS + 1000));
    }
    const readyAt = new Date(T0.getTime() + growDays * STACKACRES_DAY_MS);

    const replanted = await replantStackAcres(token, unitId, new Date(readyAt.getTime() + 1000));
    expect(replanted.replanted).toBe(true);
    expect(replanted.harvest.units).toBe(1);
    expect(replanted.units.filter((unit) => unit.stock === "corn")).toHaveLength(1);
    expect(replanted.units.find((unit) => unit.stock === "corn")?.soilSlot).toBe(
      unitOf(sown, "corn").soilSlot,
    );
    expect((await readStackAcresSeedStock(id)).corn ?? 0).toBe(seedsBefore - 2);
  });

  it("waters a crop stocked with Gold the same way, and still moves no Gold", async () => {
    const { token, id } = await funded();
    await createStackAcresMachine(id, "mill"); // Opens corn (seed-unlocks.ts).
    await buyStackAcresStock(token, { stock: "corn" }, T0);
    const goldAfterBuying = await balance(token);
    const view = await readStackAcres(token, T0);
    const unitId = unitOf(view, "corn").id;

    await waterStackAcres(token, unitId, new Date(T0.getTime() + 60_000));
    expect(await balance(token)).toBe(goldAfterBuying);
    expect((await getStackAcresUnit(id, unitId))?.permanent).toBe(true);
  });
});

describe("harvesting", () => {
  it("credits the snapshotted yield to inventory, exactly once, and moves no Gold", async () => {
    const { token } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    const unitId = unitOf(view, "hen").id;
    const before = await balance(token);

    const result = await collectOne(token, unitId, HEN_READY);
    expect(result.harvest.units).toBe(1);
    expect(result.harvest.tally).toEqual([
      { item: HEN_YIELD.item, quantity: HEN_YIELD.quantity },
    ]);
    expect(result.inventory.eggs).toBe(HEN_YIELD.quantity);
    expect(await balance(token)).toBe(before);

    // A replay finds nothing to settle (the row is gone -- a clean collect
    // removes it) and credits nothing more.
    await expect(collectOne(token, unitId, HEN_READY)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect((await readStackAcres(token, HEN_READY)).inventory.eggs).toBe(HEN_YIELD.quantity);
    expect(await balance(token)).toBe(before);
  });

  it("brings in every ready unit at once when no unit is named", async () => {
    const { token } = await funded();
    await stockStackAcres(token, { stock: "hen" }, T0);
    await stockStackAcres(token, { stock: "hen" }, T0);
    await stockStackAcres(token, { stock: "cattle" }, T0);
    const before = await balance(token);

    // Only the hens are ready at HEN_READY; the cattle pen runs for a day.
    const result = await harvestAll(token, HEN_READY);
    expect(result.harvest.units).toBe(2);
    expect(result.harvest.gross).toBe(yieldValue("hen") * 2);
    expect(result.inventory.eggs).toBe(HEN_YIELD.quantity * 2);
    expect(await balance(token)).toBe(before);
    expect(result.units.filter((u) => u.stock === "cattle")).toHaveLength(1);
  });

  it("gives no sweep bonus any more: three hens together credit exactly three yields", async () => {
    const { token } = await funded();
    for (let i = 0; i < 3; i += 1) await stockStackAcres(token, { stock: "hen" }, T0);
    const result = await harvestAll(token, HEN_READY);
    expect(result.harvest.tally).toEqual([{ item: "eggs", quantity: HEN_YIELD.quantity * 3 }]);
    expect(result.harvest.gross).toBe(yieldValue("hen") * 3);
  });

  it("credits a cow's milk to inventory, and moves no Gold", async () => {
    const { token, id } = await funded();
    const cow = await createStackAcresUnit(id, {
      stock: "cattle",
      stake: CATTLE.seedCost,
      yieldQuantity: STACKACRES_YIELDS.cattle.quantity,
      startedAt: new Date(T0.getTime() - CATTLE.durationMs),
      readyAt: T0,
      lastFedAt: T0,
      lastWateredAt: null,
      permanent: false,
    });
    const before = await balance(token);
    const result = await collectOne(token, cow.id, T0);
    expect(result.inventory.milk).toBe(STACKACRES_YIELDS.cattle.quantity);
    expect(await balance(token)).toBe(before);
  });

  it("refuses when nothing at all is ready, and pays nothing", async () => {
    const { token } = await funded();
    await stockStackAcres(token, { stock: "cattle" }, T0);
    const before = await balance(token);
    await expect(harvestAll(token, HEN_READY)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect(await balance(token)).toBe(before);
  });

  it("yields what the ROW says, not what the catalogue says today", async () => {
    // The wagerLadder rule. A retune landing between stocking and harvest
    // must not change what the player agreed to, so the harvest reads the
    // snapshot. Standing in for that retune by editing the stored row
    // directly, which is the only way to make the two disagree.
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    const unitId = unitOf(view, "hen").id;
    const before = await balance(token);

    // Fed ahead of the row snapshot below, so the one-shot mock captures the
    // hen's already-fed state -- otherwise `collectOne`'s own feeding step
    // would run AFTER this snapshot was taken and the mocked list would hand
    // the sweep a stale, still-hungry row.
    await keepHensFed(id, HEN_READY);
    const rows = await REAL.listStackAcresUnits(id);
    const retuned = HEN_YIELD.quantity + 2;
    // A sweep LISTS rows, so this is the seam -- once, so nothing leaks into
    // the view that is read after the settlement.
    vi.mocked(listStackAcresUnits).mockResolvedValueOnce(
      rows.map((row) => ({ ...row, yieldQuantity: retuned })),
    );

    const result = await collectOne(token, unitId, HEN_READY);

    expect(result.harvest.tally).toEqual([{ item: HEN_YIELD.item, quantity: retuned }]);
    expect(result.harvest.gross).toBe(itemSellPrice(HEN_YIELD.item) * retuned);
    expect(result.inventory.eggs).toBe(retuned);
    expect(await balance(token)).toBe(before);
  });

  it("refuses before readiness", async () => {
    const { token } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    const unitId = unitOf(view, "hen").id;
    const before = await balance(token);

    await expect(
      collectOne(token, unitId, new Date(HEN_READY.getTime() - 1000)),
    ).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await balance(token)).toBe(before);
  });

  it("records each unit in the ledger at its own nominal gross", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    await collectOne(token, unitOf(view, "hen").id, HEN_READY);
    expect(__stackacresHarvestsForTest()).toHaveLength(1);
    expect(__stackacresHarvestsForTest()[0]).toMatchObject({
      stock: "hen",
      stake: HEN.seedCost,
      payout: yieldValue("hen"),
    });
  });

  it("writes one ledger row per unit in a sweep, not one per sweep", async () => {
    const { token } = await funded();
    await stockStackAcres(token, { stock: "hen" }, T0);
    await stockStackAcres(token, { stock: "hen" }, T0);
    await harvestAll(token, HEN_READY);
    expect(__stackacresHarvestsForTest()).toHaveLength(2);
  });

  it("never mucks a unit now that the muck chance is zero, even on the lowest roll", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    const unitId = unitOf(view, "hen").id;
    const before = await balance(token);

    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    let result;
    try {
      result = await collectOne(token, unitId, HEN_READY);
    } finally {
      random.mockRestore();
    }
    expect(result.harvest.mucked).toBe(0);
    expect(result.inventory.eggs).toBe(HEN_YIELD.quantity);
    expect(await balance(token)).toBe(before);
    expect(await getStackAcresUnit(id, unitId)).toBeNull();
  });

  it("removes the unit outright when the roll comes up clean", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    const unitId = unitOf(view, "hen").id;
    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      await collectOne(token, unitId, HEN_READY);
    } finally {
      random.mockRestore();
    }
    expect(await getStackAcresUnit(id, unitId)).toBeNull();
  });

  it("answers a named unit with ITS reason, not with 'nothing is ready'", async () => {
    // A tap was aimed at that animal. "Nothing is ready" would be a lie about
    // it while a hen next door is standing gold.
    const { token } = await funded();
    await stockStackAcres(token, { stock: "hen" }, T0);
    const cattle = unitOf(await stockStackAcres(token, { stock: "cattle" }, T0), "cattle");

    await expect(collectOne(token, cattle.id, HEN_READY)).rejects.toMatchObject({
      message: "Not ready yet.",
    });
  });
});

/**
 * Land Maintenance, end to end. The curve is pinned in
 * lib/stackacres/upkeep.test.ts. Opening the farm pays it from Gold
 * (`payStackAcresUpkeep`, the tests at the end); otherwise it is skimmed off
 * a Gold payout (2026-09-12, Kayo's call), charged at most once a day, and
 * clamped at the payout itself rather than the wallet. It runs off nothing
 * but the actions that pay Gold -- Sell, Fulfill Contract, and opening the
 * Vat or the Preserves Cellar -- so watering, planting, buying, harvesting and clearing land never
 * touch it at all, however big the bill or however long it stands unpaid.
 */
describe("Land Maintenance", () => {
  const DAY = stackacresExchangeDay(T0);

  /**
   * Every other block in this file gets its day pre-paid by `funded` so that
   * the fee is not a term in an assertion about seed costs. These want the
   * opposite: the bill unpaid, and every sector cleared so there is a real
   * estate to bill for.
   */
  const unpaid = (gold = 500_000) => funded(gold, { settled: false });

  it("never comes out of a harvest", async () => {
    const { token, id } = await unpaid();
    for (let i = 0; i < 3; i += 1) await stockStackAcres(token, { stock: "hen" }, T0);
    const before = await balance(token);

    await harvestAll(token, HEN_READY);

    // A harvest fills the barn and pays no Gold either way (see
    // "harvesting" above) -- this proves it also never triggers Land
    // Maintenance as a side effect, even on a farm whose bill has stood
    // unpaid the whole time.
    expect(await readStackAcresUpkeep(id, DAY)).toBe(0);
    expect(await balance(token)).toBe(before);
  });

  it("is skimmed off a sale once a day, and the rest lands in full after that", async () => {
    const { token, id } = await unpaid();
    // The view's own bill, derived from the same land the skim reads.
    const fee = (await readStackAcres(token, HEN_READY)).upkeep.fee;
    expect(fee).toBeGreaterThan(0);

    // Enough eggs that this one sale's gross clears the whole day's bill.
    const eggPrice = itemSellPrice("eggs");
    const quantity = Math.ceil((fee * 2) / eggPrice);
    await adjustStackAcresInventory(id, "eggs", quantity);
    const before = await balance(token);

    const sold = await sellStackAcresItem(token, { buyer: "general-store", item: "eggs", quantity, key: crypto.randomUUID() }, HEN_READY);

    // `sold.gold` stays the sale's full sticker price; only the wallet's
    // actual increase is docked for the day's fee.
    expect(sold.sold.gold).toBe(eggPrice * quantity);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(fee);
    expect(await balance(token)).toBe(before + sold.sold.gold - fee);

    // Same day again: today's due is already zero, so a second sale lands in
    // full and moves upkeep no further.
    await adjustStackAcresInventory(id, "eggs", 5);
    const beforeSecond = await balance(token);
    const soldAgain = await sellStackAcresItem(token, { buyer: "general-store", item: "eggs", quantity: 5, key: crypto.randomUUID() }, HEN_READY);
    expect(await balance(token)).toBe(beforeSecond + soldAgain.sold.gold);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(fee);
  });

  it("charges again once the UTC day turns over", async () => {
    const { token, id } = await unpaid();
    const fee = (await readStackAcres(token, HEN_READY)).upkeep.fee;
    const eggPrice = itemSellPrice("eggs");
    const quantity = Math.ceil((fee * 2) / eggPrice);
    await adjustStackAcresInventory(id, "eggs", quantity);

    const beforeToday = await balance(token);
    const soldToday = await sellStackAcresItem(token, { buyer: "general-store", item: "eggs", quantity, key: crypto.randomUUID() }, HEN_READY);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(fee);
    expect(await balance(token)).toBe(beforeToday + soldToday.sold.gold - fee);

    const tomorrow = new Date(T0.getTime() + 24 * 60 * 60 * 1000);
    const tomorrowDay = stackacresExchangeDay(tomorrow);
    const feeTomorrow = (await readStackAcres(token, tomorrow)).upkeep.fee;
    expect(feeTomorrow).toBeGreaterThan(0);

    await adjustStackAcresInventory(id, "eggs", quantity);
    const beforeTomorrow = await balance(token);
    const soldTomorrow = await sellStackAcresItem(token, { buyer: "general-store", item: "eggs", quantity, key: crypto.randomUUID() }, tomorrow);

    // A fresh bill, assessed independently of what today already paid.
    expect(await readStackAcresUpkeep(id, tomorrowDay)).toBe(feeTomorrow);
    expect(await balance(token)).toBe(beforeTomorrow + soldTomorrow.sold.gold - feeTomorrow);
    // Today's own ledger is untouched by tomorrow's charge.
    expect(await readStackAcresUpkeep(id, DAY)).toBe(fee);
  });

  /**
   * THE SAFETY PROPERTY. A big estate's fee can exceed any one payout, and
   * when it does the skim stops at what is actually being paid -- never at
   * whatever happens to already be sitting in the wallet. Savings are never a
   * source of funds; only income is, and only ever up to its own amount.
   */
  it("clamps at the payout, never the balance, and never drives it negative", async () => {
    const { token, id } = await unpaid();
    const fee = (await readStackAcres(token, HEN_READY)).upkeep.fee;
    expect(fee).toBeGreaterThan(0);

    const eggPrice = itemSellPrice("eggs");
    expect(eggPrice).toBeLessThan(fee); // this sale must be smaller than the bill
    await adjustStackAcresInventory(id, "eggs", 1);
    const savings = await balance(token);

    const sold = await sellStackAcresItem(token, { buyer: "general-store", item: "eggs", quantity: 1, key: crypto.randomUUID() }, HEN_READY);

    // The entire gross of that one small sale is skimmed -- nothing reaches
    // the wallet -- but the savings that were sitting there before it are
    // untouched: the clamp is against the payout, not the balance.
    expect(sold.sold.gold).toBe(eggPrice);
    expect(await balance(token)).toBe(savings);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(eggPrice);

    // The rest of the day's bill is still due -- not written off, and never
    // chased out of the untouched balance above.
    const due = (await readStackAcres(token, HEN_READY)).upkeep.due;
    expect(due).toBe(fee - eggPrice);
  });

  it("is a no-op for a farm at the free base", async () => {
    const { token, id } = await funded(500_000, { land: [], cropFieldsUnlocked: false, settled: false });
    const before = await balance(token);
    const eggPrice = itemSellPrice("eggs");
    await adjustStackAcresInventory(id, "eggs", 3);

    const sold = await sellStackAcresItem(token, { buyer: "general-store", item: "eggs", quantity: 3, key: crypto.randomUUID() }, HEN_READY);

    // Nothing is due, so the whole sale reaches the wallet.
    expect(sold.sold.gold).toBe(eggPrice * 3);
    expect(await balance(token)).toBe(before + eggPrice * 3);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(0);
  });

  it("runs off nothing but a sale -- every other mutating action leaves it untouched", async () => {
    const { token, id } = await unpaid();
    const fee = (await readStackAcres(token, HEN_READY)).upkeep.fee;
    expect(fee).toBeGreaterThan(0);
    const before = await balance(token);

    // A pile of ordinary mutating actions -- buying, planting, watering,
    // running the idle-worker sweep -- none of which pay the player Gold.
    await stockStackAcres(token, { stock: "hen" }, T0);
    const cropView = await stockStackAcres(token, { stock: "carrot" }, T0);
    await waterStackAcres(token, unitOf(cropView, "carrot").id, T0);
    await workStackAcres(token, HEN_READY);

    // Not one cent of the (very real) bill above came out of any of that --
    // only the hen's own seed cost left the wallet.
    expect(await balance(token)).toBe(before - HEN.seedCost);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(0);

    // The instant something actually pays Gold, the bill starts coming due.
    await adjustStackAcresInventory(id, "eggs", 1);
    await sellStackAcresItem(token, { buyer: "general-store", item: "eggs", quantity: 1, key: crypto.randomUUID() }, HEN_READY);
    expect(await readStackAcresUpkeep(id, DAY)).toBeGreaterThan(0);
  });

  it("never runs at all on a farm that never sells anything, however long it runs or however big the bill", async () => {
    const { token, id } = await unpaid(1_000_000);
    const fee = (await readStackAcres(token, HEN_READY)).upkeep.fee;
    expect(fee).toBeGreaterThan(0);

    for (let i = 0; i < STACKACRES_BASE_CAP; i += 1) await stockStackAcres(token, { stock: "hen" }, T0);
    const cropView = await stockStackAcres(token, { stock: "carrot" }, T0);
    await waterStackAcres(token, unitOf(cropView, "carrot").id, T0);
    await harvestAll(token, HEN_READY); // fills the barn, pays no Gold
    await workStackAcres(token, HEN_READY);

    // Days later, still nothing sold, still nothing owed on either day.
    const muchLater = new Date(T0.getTime() + 3 * 24 * 60 * 60 * 1000);
    await readStackAcres(token, muchLater); // a bare read, free either way

    expect(await readStackAcresUpkeep(id, DAY)).toBe(0);
    expect(await readStackAcresUpkeep(id, stackacresExchangeDay(muchLater))).toBe(0);
    expect(await balance(token)).toBe(1_000_000 - HEN.seedCost * STACKACRES_BASE_CAP);
  });

  it("is assessed on every unit standing, mucked ones included", async () => {
    // A unit waiting to be cleared is still land being held. If this ever
    // stops counting them, muck becomes a way to hold land rent-free.
    const { token } = await funded();
    await stockStackAcres(token, { stock: "hen" }, T0);
    await stockStackAcres(token, { stock: "hen" }, T0);
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      await harvestAll(token, HEN_READY);
    } finally {
      random.mockRestore();
    }
    const view = await readStackAcres(token, HEN_READY);
    expect(view.units.every((u) => u.state === "mucked")).toBe(true);
    expect(view.upkeep.plots).toBe(
      unlockedPlotCount(view.sectors, view.capacity, view.cropFieldsUnlocked),
    );
  });

  it("comes out of Gold once a day when the farm opens, and the day's sales then land in full", async () => {
    const { token, id } = await unpaid();
    const fee = (await readStackAcres(token, HEN_READY)).upkeep.fee;
    expect(fee).toBeGreaterThan(0);
    const before = await balance(token);

    const paid = await payStackAcresUpkeep(token, HEN_READY);
    expect(paid.upkeepCharged).toBe(fee);
    expect(paid.upkeep.due).toBe(0);
    expect(await balance(token)).toBe(before - fee);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(fee);

    // A second open the same day takes nothing.
    expect((await payStackAcresUpkeep(token, HEN_READY)).upkeepCharged).toBe(0);
    expect(await balance(token)).toBe(before - fee);

    await adjustStackAcresInventory(id, "eggs", 3);
    const sold = await sellStackAcresItem(token, { buyer: "general-store", item: "eggs", quantity: 3, key: crypto.randomUUID() }, HEN_READY);
    expect(await balance(token)).toBe(before - fee + sold.sold.gold);
  });

  it("takes only what the player holds and leaves the rest for a sale, never debt", async () => {
    const { token, id } = await unpaid(100);
    const fee = (await readStackAcres(token, HEN_READY)).upkeep.fee;
    expect(fee).toBeGreaterThan(100);

    const paid = await payStackAcresUpkeep(token, HEN_READY);
    expect(paid.upkeepCharged).toBe(100);
    expect(await balance(token)).toBe(0);
    expect(paid.upkeep.due).toBe(fee - 100);

    // Broke: nothing more to take.
    expect((await payStackAcresUpkeep(token, HEN_READY)).upkeepCharged).toBe(0);
    expect(await balance(token)).toBe(0);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(100);
  });

  it("moves no Gold when nothing is owed", async () => {
    const { token } = await funded();
    const before = await balance(token);
    expect((await payStackAcresUpkeep(token, HEN_READY)).upkeepCharged).toBe(0);
    expect(await balance(token)).toBe(before);
  });

  it("gives the Gold back when another tab settled the day first", async () => {
    const { token } = await unpaid();
    const before = await balance(token);
    // Another tab or a sale paid the whole day between the read and the take.
    vi.mocked(takeStackAcresUpkeep).mockResolvedValueOnce(0);
    expect((await payStackAcresUpkeep(token, HEN_READY)).upkeepCharged).toBe(0);
    expect(await balance(token)).toBe(before);
  });

  it("takes the fee once when sales land together, and pays the rest in full", async () => {
    const { token, id } = await unpaid();
    const fee = (await readStackAcres(token, HEN_READY)).upkeep.fee;
    const eggPrice = itemSellPrice("eggs");
    const each = Math.ceil((fee * 0.8) / eggPrice);
    await adjustStackAcresInventory(id, "eggs", each * 3);
    const before = await balance(token);

    const sales = await Promise.all(
      [0, 1, 2].map(() => sellStackAcresItem(token, { buyer: "general-store", item: "eggs", quantity: each, key: crypto.randomUUID() }, HEN_READY)),
    );

    const gross = sales.reduce((sum, sale) => sum + sale.sold.gold, 0);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(fee);
    expect(await balance(token)).toBe(before + gross - fee);
  });
});

describe("muck", () => {
  // Nothing rolls muck any more (STACKACRES_MUCK_CHANCE is 0), but a unit
  // mucked before that still has to be clearable, so the row is written
  // straight through the store's guarded settlement.
  async function mucked() {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    const unitId = unitOf(view, "hen").id;
    const unit = await getStackAcresUnit(id, unitId);
    if (!unit) throw new Error("no hen");
    await collectStackAcresUnit(unit, HEN_READY, HEN.muckFee, null);
    return { token, id, unitId };
  }

  it("still occupies its kind's cap until cleared -- muck cannot be skipped by buying fresh", async () => {
    const { token } = await mucked();
    for (let i = 0; i < STACKACRES_BASE_CAP - 1; i += 1) {
      await stockStackAcres(token, { stock: "hen" }, T0);
    }
    // One mucked hen plus two fresh ones already fills the cap of 3.
    await expect(stockStackAcres(token, { stock: "hen" }, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
  });

  it("charges the fee in Gold and removes the unit", async () => {
    const { token, id, unitId } = await mucked();
    const before = await balance(token);

    await clearStackAcresUnit(token, unitId, HEN_READY);

    expect(await balance(token)).toBe(before - HEN.muckFee);
    expect(await getStackAcresUnit(id, unitId)).toBeNull();
  });

  it("stays mucked when the fee cannot be paid, and takes nothing", async () => {
    const { token, id, unitId } = await mucked();
    await adjustGold(id, -(await balance(token)));

    await expect(clearStackAcresUnit(token, unitId, HEN_READY)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect(await balance(token)).toBe(0);
    expect((await getStackAcresUnit(id, unitId))?.status).toBe("mucked");
  });

  it("never rolls muck on a new harvest", () => {
    expect(STACKACRES_MUCK_CHANCE).toBe(0);
  });
});

describe("feed shipments", () => {
  it("debits Gold and adds servings", async () => {
    const { token, id } = await funded();
    const before = await balance(token);
    const sack = STACKACRES_FEED.feed_sack;

    await buyStackAcresFeed(token, { itemId: "feed_sack", quantity: 1 }, T0);

    expect(await balance(token)).toBe(before - sack.cost);
    expect(await readStackAcresFeed(id)).toBe(sack.servings);
  });

  it("refuses an unaffordable shipment and takes nothing", async () => {
    const { token, id } = await funded(1);
    await expect(buyStackAcresFeed(token, { itemId: "feed_sack", quantity: 1 }, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect(await balance(token)).toBe(1);
    expect(await readStackAcresFeed(id)).toBe(0);
  });

  /**
   * The shelf greys the Bulk Shipment out on a farm that has never seen the
   * Fold, but the shelf is a browser. These are the requests that skip it.
   */
  it("refuses a shipment the farm has not unlocked, and takes nothing", async () => {
    // Rich, and holding no land but home -- exactly the account this gate was
    // added for: a poker balance arriving at a farm that has never run a
    // cycle. See lib/stackacres/shop-locks.ts.
    const { token, id } = await funded(1_000_000, { land: [] });

    await expect(buyStackAcresFeed(token, { itemId: "bulk_shipment", quantity: 1 }, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );

    // Refused BEFORE the debit, which is the point: no Gold left, so there is
    // no refund to have got wrong.
    expect(await balance(token)).toBe(1_000_000);
    expect(await readStackAcresFeed(id)).toBe(0);
  });

  it("sells the same shipment once the Fold is open", async () => {
    const { token, id } = await funded(1_000_000, { land: ["wallow"] });
    const bulk = STACKACRES_FEED.bulk_shipment;
    const before = await balance(token);

    await buyStackAcresFeed(token, { itemId: "bulk_shipment", quantity: 1 }, T0);

    expect(await balance(token)).toBe(before - bulk.cost);
    expect(await readStackAcresFeed(id)).toBe(bulk.servings);
  });

  it("charges the Town Favor discount on a feed shipment too", async () => {
    const { token, id } = await funded();
    const sack = STACKACRES_FEED.feed_sack;
    const tier = INFLUENCE_TIERS[1];
    await adjustStackAcresInfluence(id, tier.threshold);
    const discounted = applyInfluenceDiscount(sack.cost, tier.threshold);
    expect(discounted).toBeLessThan(sack.cost);
    const before = await balance(token);

    await buyStackAcresFeed(token, { itemId: "feed_sack", quantity: 1 }, T0);

    expect(await balance(token)).toBe(before - discounted);
    expect(await readStackAcresFeed(id)).toBe(sack.servings);
  });
});

describe("expanding capacity", () => {
  it("buys one extra slot at the flat per-kind price, and is a pure sink", async () => {
    const { token } = await funded();
    const price = stackacresCapacityPrice("hen");
    const before = await balance(token);

    await expandStackAcresCapacity(token, "hen", T0);

    expect(await balance(token)).toBe(before - price);
  });

  it("raises that kind's cap by exactly one, and no other kind's", async () => {
    const { token } = await funded();
    for (let i = 0; i < STACKACRES_BASE_CAP; i += 1) {
      await stockStackAcres(token, { stock: "hen" }, T0);
    }
    await expect(stockStackAcres(token, { stock: "hen" }, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );

    await expandStackAcresCapacity(token, "hen", T0);
    await stockStackAcres(token, { stock: "hen" }, T0); // now fits

    // Cattle never had anything to do with the hen cap.
    for (let i = 0; i < STACKACRES_BASE_CAP; i += 1) {
      await stockStackAcres(token, { stock: "cattle" }, T0);
    }
    await expect(stockStackAcres(token, { stock: "cattle" }, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
  });

  it("charges the same price for the first extra slot as any other, up to the ceiling", async () => {
    const { token } = await funded();
    const before = await balance(token);
    for (let i = 0; i < STACKACRES_MAX_EXTRA_CAP; i += 1) {
      await expandStackAcresCapacity(token, "hen", T0);
    }
    const spent = before - (await balance(token));
    expect(spent).toBe(stackacresCapacityPrice("hen") * STACKACRES_MAX_EXTRA_CAP);
  });

  it("refuses past the extra-slot ceiling, and charges nothing", async () => {
    const { token } = await funded();
    for (let i = 0; i < STACKACRES_MAX_EXTRA_CAP; i += 1) {
      await expandStackAcresCapacity(token, "hen", T0);
    }
    const before = await balance(token);

    await expect(expandStackAcresCapacity(token, "hen", T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect(await balance(token)).toBe(before);
  });

  it("refuses when the purse cannot cover it, and takes nothing", async () => {
    const price = stackacresCapacityPrice("cattle");
    const { token } = await funded(price - 1);
    const before = await balance(token);

    await expect(expandStackAcresCapacity(token, "cattle", T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect(await balance(token)).toBe(before);
  });

  it("refuses for a crop -- there is no cap left to raise", async () => {
    const { token } = await funded();
    const before = await balance(token);

    await expect(expandStackAcresCapacity(token, "carrot", T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect(await balance(token)).toBe(before);
  });

  // A pen slot is the one repeatable material cost in the game: it is what
  // keeps the four trees worth chopping after the Mill and the Loom are up.
  it("spends the slot's timber as well as its Gold", async () => {
    const { token, id } = await funded();
    const timber = stackacresCapacityMaterials("hen")[0];
    const woodBefore = (await readStackAcresInventory(id)).wood ?? 0;
    const goldBefore = await balance(token);

    await expandStackAcresCapacity(token, "hen", T0);

    expect((await readStackAcresInventory(id)).wood).toBe(woodBefore - timber.quantity);
    expect(await balance(token)).toBe(goldBefore - stackacresCapacityPrice("hen"));
  });

  it("refuses a slot with no timber for it, and takes no Gold", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "wood", -((await readStackAcresInventory(id)).wood ?? 0));
    const before = await balance(token);

    await expect(expandStackAcresCapacity(token, "hen", T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect(await balance(token)).toBe(before);
    expect((await readStackAcresInventory(id)).wood ?? 0).toBe(0);
  });

  // Rule 1's other half: a stake that leaves for something that then fails
  // has to come back. The purse is one Gold short, so the timber is already
  // gone by the time the Gold spend refuses.
  it("puts the timber back when the Gold spend comes up short", async () => {
    const price = stackacresCapacityPrice("cattle");
    const { token, id } = await funded(price - 1);
    const woodBefore = (await readStackAcresInventory(id)).wood ?? 0;

    await expect(expandStackAcresCapacity(token, "cattle", T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect((await readStackAcresInventory(id)).wood ?? 0).toBe(woodBefore);
  });
});

describe("grass cutters", () => {
  it("starts every farm with only the Scythe", async () => {
    const { token } = await funded();
    expect((await readStackAcres(token, T0)).cutters).toEqual(["scythe"]);
  });

  // The world draws no mowing yet (lib/stackacres/unbuilt.ts), so the shop
  // must not take Gold for it. Delete this and restore the buy tests from git
  // history the day the Mower's swathe is drawn.
  it("refuses the Mower while nothing draws it, before any Gold moves", async () => {
    const { token, id } = await funded(1_000_000);

    await expect(buyStackAcresCutter(token, "mower", T0)).rejects.toBeInstanceOf(StackAcresRequestError);

    expect(await balance(token)).toBe(1_000_000);
    expect(await readStackAcresCutters(id)).toEqual(["scythe"]);
  });

  it("refuses anything Ray doesn't sell, the free Scythe included", async () => {
    const { token } = await funded(1_000_000);

    await expect(buyStackAcresCutter(token, "scythe", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    await expect(buyStackAcresCutter(token, "combine", T0)).rejects.toBeInstanceOf(StackAcresRequestError);

    expect(await balance(token)).toBe(1_000_000);
  });
});

describe("the equipment ladder", () => {
  it("starts every farm on the free rung", async () => {
    const { token } = await funded();
    expect((await readStackAcres(token, T0)).tool).toBe(STACKACRES_STARTING_TIER);
  });

  it("walks one rung at a time and charges that rung's own price", async () => {
    const { token, id } = await funded(1_000_000);
    const price = toolUpgradePrice(STACKACRES_STARTING_TIER)!;
    const before = await balance(token);

    const view = await upgradeStackAcresTool(token, T0);

    expect(view.upgraded).toEqual({
      from: STACKACRES_STARTING_TIER,
      to: nextToolTier(STACKACRES_STARTING_TIER),
    });
    expect(await balance(token)).toBe(before - price);
    expect(await readStackAcresToolTier(id)).toBe(nextToolTier(STACKACRES_STARTING_TIER));
  });

  it("is a pure sink -- buying a rung hands nothing back", async () => {
    const { token } = await funded(1_000_000);
    const price = toolUpgradePrice(STACKACRES_STARTING_TIER)!;
    const before = await balance(token);
    await upgradeStackAcresTool(token, T0);
    expect(await balance(token)).toBe(before - price);
  });

  /**
   * The ladder's second gate. Price was the only one, and a price is a gate
   * on the PURSE -- which in this app is shared with poker, so it never asked
   * anything of the farm at all. See lib/stackacres/shop-locks.ts.
   */
  it("refuses a rung the farm has not reached, however much Gold is in the purse", async () => {
    const { token, id } = await funded(5_000_000, { land: [], cropFieldsUnlocked: false });

    await expect(upgradeStackAcresTool(token, T0)).rejects.toBeInstanceOf(StackAcresRequestError);

    // Refused on the near side of `spendGoldByProfile`: nothing to refund,
    // because nothing moved.
    expect(await balance(token)).toBe(5_000_000);
    expect(await readStackAcresToolTier(id)).toBe(STACKACRES_STARTING_TIER);
  });

  it("opens the first paid rung on one milestone and the top rung on two", async () => {
    const { token, id } = await funded(5_000_000, { land: [] });
    // One milestone: unlocking the Crop Fields, same as the equipment ladder's
    // own comment describes -- see lib/stackacres/equipment.ts.
    await recordStackAcresCropFieldsUnlocked(id, T0);

    // One milestone earned: the Iron Shovel is reachable.
    await upgradeStackAcresTool(token, T0);
    expect(await readStackAcresToolTier(id)).toBe("iron-shovel");

    // ...and the Golden Spade is not, at milestone 1 against its 2.
    await expect(upgradeStackAcresTool(token, T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await readStackAcresToolTier(id)).toBe("iron-shovel");

    // A first town order is the second milestone. No land needed.
    await adjustStackAcresInfluence(id, 1);
    await upgradeStackAcresTool(token, T0);
    expect(await readStackAcresToolTier(id)).toBe("golden-spade");
  });

  it("takes any two milestones, not one prescribed route to them", async () => {
    // The Crop Fields plus a cleared district is the same two as the Crop
    // Fields plus a town order.
    const { token, id } = await funded(5_000_000, { land: ["wallow"] });
    await recordStackAcresCropFieldsUnlocked(id, T0);
    await upgradeStackAcresTool(token, T0);
    await upgradeStackAcresTool(token, T0);
    expect(await readStackAcresToolTier(id)).toBe("golden-spade");
  });

  /**
   * Town Favor: a permanent discount off every Ray's-shop price, keyed to
   * cumulative Influence -- see lib/stackacres/influence-tiers.ts. Charges
   * the discounted price, not the list price, and refunds the same amount
   * on a lost race.
   */
  it("charges the Town Favor discount once enough Influence is banked", async () => {
    const { token, id } = await funded(1_000_000);
    const tier = INFLUENCE_TIERS[1];
    await adjustStackAcresInfluence(id, tier.threshold);
    const listPrice = toolUpgradePrice(STACKACRES_STARTING_TIER)!;
    const discounted = applyInfluenceDiscount(listPrice, tier.threshold);
    expect(discounted).toBeLessThan(listPrice);
    const before = await balance(token);

    await upgradeStackAcresTool(token, T0);

    expect(await balance(token)).toBe(before - discounted);
  });

  it("refuses a rung the player cannot afford, and takes nothing", async () => {
    const price = toolUpgradePrice(STACKACRES_STARTING_TIER)!;
    const { token, id } = await funded(price - 1);

    await expect(upgradeStackAcresTool(token, T0)).rejects.toBeInstanceOf(StackAcresRequestError);

    expect(await balance(token)).toBe(price - 1);
    expect(await readStackAcresToolTier(id)).toBe(STACKACRES_STARTING_TIER);
  });

  it("charges each rung once, and cannot be made to re-buy one", async () => {
    // The double-tap case, and the reason the store's write is guarded on the
    // rung last seen held. Sequential rather than raced -- the memory branch
    // is single-threaded, so this asserts the guard, not the scheduler.
    const { token, id } = await funded(1_000_000);
    const first = toolUpgradePrice(STACKACRES_STARTING_TIER)!;
    const second = toolUpgradePrice(nextToolTier(STACKACRES_STARTING_TIER)!)!;
    const before = await balance(token);

    await upgradeStackAcresTool(token, T0);
    await upgradeStackAcresTool(token, T0);

    expect(await balance(token)).toBe(before - first - second);
    expect(await readStackAcresToolTier(id)).toBe("golden-spade");
  });

  it("has nothing left to sell at the top of the ladder", async () => {
    const { token } = await funded(5_000_000);
    await upgradeStackAcresTool(token, T0);
    await upgradeStackAcresTool(token, T0);
    const before = await balance(token);

    await expect(upgradeStackAcresTool(token, T0)).rejects.toBeInstanceOf(StackAcresRequestError);

    expect(await balance(token)).toBe(before);
  });

  it("adds bonus produce to a critical harvest, not Gold", async () => {
    // Forced to crit by pinning the roll, so this asserts the arithmetic
    // rather than waiting on 25% odds. 0 also makes the muck roll fire, which
    // is fine -- bought stock never mucks.
    const { token } = await funded(5_000_000);
    await upgradeStackAcresTool(token, T0);
    await upgradeStackAcresTool(token, T0);
    const bought = await buyStackAcresStock(token, { stock: "hen" }, T0);
    const unitId = unitOf(bought, "hen").id;

    const before = await balance(token);
    const roll = vi.spyOn(Math, "random").mockReturnValue(0);
    let result;
    try {
      result = await collectOne(token, unitId, HEN_READY);
    } finally {
      roll.mockRestore();
    }

    expect(result.harvest.crit).toBe(true);
    // Golden Spade: a bonus of 1 doubles the line, in kind.
    expect(result.harvest.critBonus).toEqual([{ item: "eggs", quantity: HEN_YIELD.quantity }]);
    expect(result.inventory.eggs).toBe(HEN_YIELD.quantity * 2);
    expect(await balance(token)).toBe(before);
  });

  it("pays no crit when the roll misses", async () => {
    const { token } = await funded(5_000_000);
    const bought = await buyStackAcresStock(token, { stock: "hen" }, T0);
    const unitId = unitOf(bought, "hen").id;

    const roll = vi.spyOn(Math, "random").mockReturnValue(0.99);
    let result;
    try {
      result = await collectOne(token, unitId, HEN_READY);
    } finally {
      roll.mockRestore();
    }

    expect(result.harvest.crit).toBe(false);
  });

  describe("a lucky pick on the free rung", () => {
    // The file switches the Trowel's luck off so exact payouts stay exact. These put it back.
    const FREE_LUCK = 0.06;
    beforeEach(() => {
      __setTrowelCritChanceForTest(FREE_LUCK);
    });
    afterEach(() => {
      __setTrowelCritChanceForTest(0);
    });

    it("pays at least one extra unit when the roll lands, and no Gold", async () => {
      const { token } = await funded(5_000_000);
      const bought = await buyStackAcresStock(token, { stock: "hen" }, T0);
      const unitId = unitOf(bought, "hen").id;
      const before = await balance(token);
      const roll = vi.spyOn(Math, "random").mockReturnValue(0);
      try {
        const result = await collectOne(token, unitId, HEN_READY);
        expect(result.harvest.crit).toBe(true);
        expect(result.harvest.critBonus).toEqual([
          { item: "eggs", quantity: Math.max(1, Math.floor(HEN_YIELD.quantity * 0.5)) },
        ]);
      } finally {
        roll.mockRestore();
      }
      expect(await balance(token)).toBe(before);
    });

    it("pays nothing extra when the roll misses", async () => {
      const { token } = await funded(5_000_000);
      const bought = await buyStackAcresStock(token, { stock: "hen" }, T0);
      const unitId = unitOf(bought, "hen").id;
      const roll = vi.spyOn(Math, "random").mockReturnValue(FREE_LUCK);
      try {
        expect((await collectOne(token, unitId, HEN_READY)).harvest.crit).toBe(false);
      } finally {
        roll.mockRestore();
      }
    });
  });

  it("pays no Gold on a crit, since a crit is produce and not Gold", async () => {
    const { token } = await funded(5_000_000);
    await upgradeStackAcresTool(token, T0);
    await upgradeStackAcresTool(token, T0);
    const bought = await buyStackAcresStock(token, { stock: "hen" }, T0);
    const unitId = unitOf(bought, "hen").id;
    const before = await balance(token);

    const roll = vi.spyOn(Math, "random").mockReturnValue(0);
    let result;
    try {
      result = await collectOne(token, unitId, HEN_READY);
    } finally {
      roll.mockRestore();
    }
    expect(result.harvest.crit).toBe(true);
    expect(result.inventory.eggs).toBe(HEN_YIELD.quantity * 2);
    expect(await balance(token)).toBe(before);
  });
});

describe("the currency wall", () => {
  const SERVICE = readFileSync(join(process.cwd(), "lib/server/stackacres-service.ts"), "utf8");
  const ROUTE = readFileSync(join(process.cwd(), "app/api/stackacres/actions/route.ts"), "utf8");

  const calls = (source: string, fn: string) => source.split(`${fn}(`).length - 1;

  const body = (name: string) => {
    const start = SERVICE.indexOf(`export async function ${name}(`);
    expect(start, name).toBeGreaterThan(-1);
    const end = SERVICE.indexOf("\nexport ", start + 1);
    return SERVICE.slice(start, end === -1 ? undefined : end);
  };

  it("credits Gold from this file only as a refund", () => {
    // Every payout is paid from a receipt written in the same step that emptied its source, so a new direct
    // credit here is a faucet, and a new faucet is the change to stop over.
    expect(calls(SERVICE, "creditGoldByProfile")).toBe(1);
    expect(SERVICE).toContain("async function refundGold(");
    expect(SERVICE).toContain("await creditGoldByProfile(profileId, gold).catch(() => null);");
    expect(calls(SERVICE, "creditGoldByProfileLedgered")).toBe(1);
    expect(SERVICE).toContain("async function refundGoldLedgered(");
    for (const file of ["stackacres-sale-store.ts", "stackacres-payout-store.ts"]) {
      expect(calls(readFileSync(join(process.cwd(), "lib/server", file), "utf8"), "creditGoldByProfileLedgered")).toBe(1);
    }
    // And a harvest never pays Gold at all.
    const harvest = body("harvestStackAcres");
    expect(harvest).not.toContain("payReceipt(");
    expect(harvest).not.toContain("creditGoldByProfile(");
  });

  it("writes the receipt before every payment", () => {
    const sell = body("sellStackAcresItem");
    expect(sell.indexOf("recordStackAcresSale(")).toBeGreaterThan(-1);
    expect(sell.indexOf("recordStackAcresSale(")).toBeLessThan(sell.indexOf("payStackAcresSale("));
    for (const name of ["shipStackAcresLivestock", "fulfillStackAcresTownContract"]) {
      const payer = body(name);
      expect(payer.indexOf("await recordPayout("), name).toBeGreaterThan(-1);
      expect(payer.indexOf("await recordPayout("), name).toBeLessThan(payer.indexOf("await payReceipt("));
    }
    for (const name of ["collectStackAcresLoungeTill", "collectStackAcresGroceryTill", "collectStackAcresRestaurantTill"]) {
      const till = body(name);
      expect(till.indexOf("till.write);"), name).toBeGreaterThan(-1);
      expect(till.indexOf("till.write);"), name).toBeLessThan(till.indexOf("await payReceipt("));
    }
  });

  it("spends Gold freely, which is the direction that is allowed", async () => {
    // Deliberately NOT pinned to a count. A new sink is a sink; the direction
    // is the invariant, not the arity. Clearing a sector arrived as one more
    // and needed no edit here.
    expect(calls(SERVICE, "spendGoldByProfile")).toBeGreaterThan(1);
  });

  it("exposes exactly the actions that pay Gold out, and names each one", () => {
    const actions = [...ROUTE.matchAll(/z\.literal\("([a-z-]+)"\)/g)].map((m) => m[1]).sort();
    // Adding an action means editing this list, which is the point: the
    // question to answer while doing it is "does this move Gold, and which
    // way".
    expect(actions).toEqual([
      // Moves no Gold either way: walking away from a stalk.
      "abandon-hunt",
      "begin-day",
      "build-greenhouse",
      // Spends Gold, Wood and Stone on an acre of the wild land, refunded if the deed can't be written.
      "buy-acre",
      // Spends Gold (plus Wood and Metal) on a Far Field building, refunded if it can't go down.
      "buy-building",
      // Spends Gold once on the Homestead cat.
      "buy-cat",
      "buy-cutter",
      // Spends Gold on a guard dog, refunded if it can't be set down.
      "buy-dog",
      // Spends Gold on a better hoe, refunded if the row can't be written.
      "buy-equipment",
      "buy-feed",
      "buy-home",
      // SPENDS Gold: a Hunting Tag, refunded if the week's count or the shelf can't be written.
      "buy-hunting-tag",
      // Spends Gold on one barkeep refreshment, then credits the shared food shelf.
      "buy-lounge-refreshment",
      "buy-seed",
      "buy-stock",
      // Moves no money at all, in either direction: the daily barn tend
      // spends no Gold, no feed and no energy, and what it pays is capped
      // extra PRODUCE on the animal's current batch (lib/stackacres/barn.ts).
      // Ray's care gift is feed servings, never Gold.
      "care",
      "catch-fish",
      "chop-tree",
      // PAYS Gold and Town Influence: one finished Daily Farm Board line,
      // once per line per period, through its own keyed ledger. A claim
      // rather than an auto-credit precisely so that no OTHER action in
      // this list has to move Gold -- see lib/stackacres/farm-board.ts.
      "claim-farm-board",
      // Moves no Gold: Ray's one pouch of carrot seed, claimed once per farm through the secret ledger.
      "claim-starter-seeds",
      "clear",
      "collect",
      "collect-cellar",
      "collect-vat",
      "consume-secret-item",
      // Moves no Gold either way: Earl let go, today's wage already spent.
      "dismiss-hand",
      "donate-secret-item",
      "draw-water",
      "eat",
      "expand-capacity",
      "feed",
      "feed-pen",
      "fulfill-contract",
      // Moves no Gold in either direction: a pick fills the seed shelf.
      "gather-forage",
      // Moves no Gold either way: a gift spends a processing-track item, not a purse.
      "give-gift",
      // The city grocery. Buying a fixture or decor SPENDS Gold, refunded if it can't go down.
      "grocery-buy",
      // PAYS Gold: the till's takings less wages, never below nothing, at most once for what it held.
      "grocery-collect",
      // Moves farm goods into the store's backroom; the same mutation powers the farm truck route.
      "grocery-deposit",
      // Moves no Gold either way: someone let go.
      "grocery-fire",
      // SPENDS Gold: the hiring fee, refunded if the hire can't be written.
      "grocery-hire",
      // Wholesale and freight are paid from the till.
      "grocery-order",
      // Moves no Gold either way: an owned fixture moved or put down.
      "grocery-place",
      // Moves no Gold either way: an owned fixture put into storage.
      "grocery-store",
      // Moves no Gold either way: the store taken over, development only until it can be bought.
      "grocery-take-over",
      // SPENDS Gold: Earl's wage, once a game day while the farm is open, keyed by the day. Unpaid, he quits.
      "hand-chores",
      // SPENDS Gold: Earl's first day's wage, refunded if the hire can't be written.
      "hire-hand",
      // Moves no Gold either way: goods go from the barn onto the supply bus, refunded to the barn if the write loses a race.
      "load-supply-bus",
      // SPENDS Gold: the price of the Lantern Lounge, refunded if the Lounge can't be written.
      "lounge-buy",
      // PAYS Gold: the Lounge till's takings, at most once for what it held.
      "lounge-collect",
      // Moves no Gold either way: cooked meals go from the pack into the Lounge kitchen, returned if the write loses a race.
      "lounge-stock",
      // SPENDS Gold: the whole price for cash, or the down payment on a loan, refunded if the store can't be written.
      "market-buy",
      // SPENDS Gold: a payment toward the Market's loan, refunded if the balance can't be written down.
      "market-pay-loan",
      "mine-stone",
      // Moves no Gold either way: a dog the player owns, moved to another square.
      "move-dog",
      "move-soil-tile-group",
      // Moves no Gold either way: turning an order down and drawing another
      // is the release valve on a one-slot board, capped at one a UTC day.
      "pass-contract",
      // SPENDS Gold: today's land upkeep, at most what is held, refunded if the day was already settled.
      "pay-upkeep",
      // Moves no Gold either way, and refunds nothing: a sheep or cow lifted so it can be set down elsewhere.
      "pick-up-animal",
      // Moves no Gold either way: an owned building going back into storage.
      "pick-up-building",
      // Moves no Gold either way: a bought sheep or cow set down on the Homestead.
      "place-animal",
      // Moves no Gold either way: an owned building moved or put back down.
      "place-building",
      // Moves no Gold either way: a fence piece takes Wood and gives it back.
      "place-fence",
      "place-machine",
      // Moves no Gold either way: a cobblestone piece takes Stone and gives it back.
      "place-path",
      "place-soil-tile",
      // Moves no Gold either way: a sprinkler takes Wood and Stone and gives them back.
      "place-sprinkler",
      "process",
      // Moves no Gold either way: records that a quest's own named spot was
      // reached, nothing more. See lib/stackacres/story/places.ts's header.
      "reach-quest-place",
      "remove-fence",
      "remove-path",
      "remove-soil-tile",
      // Moves no Gold either way: a sprinkler picked up gives its Wood and Stone back.
      "remove-sprinkler",
      // Moves Gold one way only, out: a Town Revival repair costs Gold and materials (lib/stackacres/revival.ts).
      "repair-institution",
      "replant",
      "request-contract",
      // Move no Gold: a role, a lease on the room, a ticket.
      "restaurant-assign",
      "restaurant-attend",
      // SPENDS Gold: the restaurant itself, refunded if it can't be written.
      "restaurant-buy",
      // PAYS Gold: the restaurant till's takings less wages, at most once for what it held.
      "restaurant-collect",
      // Move no Gold: cooking a shift. A better plate only changes what the till holds.
      "restaurant-cook",
      "restaurant-dish-up",
      "restaurant-drop",
      "restaurant-fire",
      // SPEND Gold: furniture and hiring fees, refunded if the write doesn't land.
      "restaurant-furnish",
      "restaurant-hire",
      // Move no Gold: menus, and furniture already owned.
      "restaurant-menu",
      "restaurant-pick-up",
      "restaurant-place",
      // Moves no Gold: hands a plate to the guest. The till has its own settlement.
      "restaurant-serve",
      // SPENDS Gold when the Market delivers, refunded if the fridge can't take it; from the pack it moves none.
      "restaurant-stock",
      // Opens an employer-supplied order. Wages are collected through the till.
      "restaurant-work",
      "retire",
      "sell",
      // Moves no Gold either way: a round-up's animals set down on their squares, and looked in on for the day.
      "settle-herd",
      // Moves no Gold either way: today's rain on the crops outdoors.
      "settle-rain",
      // Pays each full hour of rent once per owned home.
      "settle-rent",
      // PAYS Gold: what a bus that has left carried, once, from a payout receipt (lib/server/stackacres-payout-store.ts).
      "settle-supply-bus",
      // PAYS Gold: every ready hog and steer at the sale barn, by weight, one
      // keyed credit for the rows that settled (lib/stackacres/sale-barn.ts).
      "ship-livestock",
      "ship-to-grocery",
      // Moves no Gold either way: only the farm clock's offset.
      "sleep",
      // Moves no Gold either way: the woods roll an animal; a stalk costs energy only.
      "start-hunt",
      "stock",
      "story-meet",
      "story-turn-in",
      // Moves no Gold: a clean shot puts game on the shelf and uses the tag, nothing is paid.
      "take-shot",
      "tap-secret-zone",
      "trade-secret-item",
      "upgrade-axe",
      "upgrade-tool",
      "water",
      "work",
      // Moves no Gold: a swing at what stands on wild land pays the barn.
      "work-land",
      // Moves no Gold: a session at the Community Gym spends only energy and pays only Fitness XP.
      "work-out",
    ]);

    // The claim that actually matters, held separately from the list so it
    // cannot be lost in a rename: `sell`, `fulfill-contract` and
    // `collect-vat` are the only three actions in this route file that pay a
    // player Gold.
    // `seal-vat` is not a fourth -- it spends Cheese, never Gold, the same
    // "seal spends, collect pays" split `place-machine` and its own run take.
    // Everything else on that list either spends it or moves no money at all
    // -- `aim-pipe` included, a cosmetic turn of one pipe stub that touches
    // nothing but its own row; `feed-pen` and `draw-water` included, which
    // spend feed servings and refill the watering can and never touch Gold;
    // `catch-fish` included too, same category as `collect`: it credits
    // inventory (one of the three catchable fish) and never Gold directly --
    // selling a catch is `sell`'s job, not a new payer of its own;
    // `chop-tree` included, same category again: it credits Wood off a
    // landed swing and never Gold directly -- `place-machine`'s own Wood
    // spend and `sell` are the only two doors from it back to Gold;
    // `mine-stone` included, same category again: it credits Stone off a
    // landed swing and never Gold directly -- `place-machine`'s own Stone
    // spend and `sell` are the only two doors from it back to Gold;
    // `upgrade-tool` included, which is a pure sink, and the critical harvest
    // it buys is bonus produce inside `collect`, never Gold;
    // `work`, `process` and `request-contract` included, which move inventory
    // only. `build-greenhouse` is a pure sink, same category as `place-machine`:
    // it takes Gold, refunded if the Greenhouse cannot be written, and its
    // processing-track Flour/Cloth. `collect` moves no Gold either: it credits
    // inventory, and only `sell` turns that into Gold. The
    // four hidden-secrets actions are included too, which move an item count
    // or reshape a probability/target an existing payer already reserves
    // against -- never a Gold credit of their own.
    // `place-pipe` is a pure sink, same category as `place-machine` -- it
    // buys an irrigation tile, refunded only when the tile cannot land;
    // `remove-pipe` moves no Gold at all and is not a refund (a placed tile
    // is spent). Irrigation's own hydration -- a wet pipe watering a crop --
    // moves nothing, the same as tapping `water`. SOIL IS FREE:
    // `place-soil-tile` and `remove-soil-tile` move no Gold and no stock, since
    // the hoe costs nothing. `move-soil-tile-group` moves no Gold either -- a
    // hold-tap relocation only rewrites tx/ty on rows that already exist
    // (see moveStackAcresSoilTileGroup's own header), nothing is spent and
    // nothing is refunded. `give-gift` moves no Gold
    // either way: it spends a processing-track item (never a purse) and its
    // ladder pays a keepsake, never Gold -- see
    // lib/stackacres/friendship.ts's own header for why that reward is not
    // a third payer.
    //
    // `collect-cellar` is a fourth: the Preserves Cellar (Chapter 5) opens
    // through the same settle-then-credit path as the Vat. `seal-cellar`
    // spends jars, never Gold, the same as `seal-vat`.
    const paysGold = ["sell", "fulfill-contract", "collect-vat", "collect-cellar"];
    expect(actions).toEqual(expect.arrayContaining(paysGold));
    // `, now` on all four: Chrono-DeLorean Mode threads a resolved `now`
    // through every action (lib/server/chrono-delorean.ts), the payers
    // included.
    expect(ROUTE).toContain("sellStackAcresItem(token, { item: action.item, quantity: action.quantity, buyer: action.buyer, key: action.key! }, now)");
    expect(ROUTE).toContain("fulfillStackAcresTownContract(token, now)");
    expect(ROUTE).toContain("collectStackAcresVat(token, now)");
    expect(ROUTE).toContain("collectStackAcresCellar(token, now)");
  });

  it("hands back no Gold at all for spending Gold", async () => {
    // The behavioural half of the same claim, on one action that spends Gold:
    // capacity is a pure sink and must not credit a single piece back.
    const { token } = await funded(500_000);
    const price = stackacresCapacityPrice("hen");
    await expandStackAcresCapacity(token, "hen", T0);
    expect(await balance(token)).toBe(500_000 - price);
  });
});

describe("a pristine farm", () => {
  it("reads with no units at all, until something is bought", async () => {
    const token = randomUUID();
    const view = await readStackAcres(token, T0);
    expect(view.units).toEqual([]);
    expect(view.feed).toBe(0);
    expect(view.capacity).toEqual({});
    // No land, so nothing to maintain. The Farmstead's own three slots are
    // exactly the free base, so a farm that has cleared nothing and bought
    // nothing never sees a bill.
    expect(view.upkeep).toMatchObject({ plots: STACKACRES_UPKEEP_FREE_PLOTS, fee: 0, due: 0 });
  });
});

/**
 * BOUGHT STOCK. The Gold market added a second way for Gold to enter the farm,
 * and these hold the two things that make it safe: the Gold genuinely leaves
 * the purse (and comes back on every failure path), and buying an animal
 * never pays anybody anything.
 *
 * A bought unit still has to go through Sell to turn its produce into Gold,
 * same as a sown one -- it is a second way to STOCK the farm, never a second
 * way to pay it.
 */
describe("buying stock outright", () => {
  it("sells a hen without asking for Straw, which the coop already took", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "straw", -1000);

    const view = await buyStackAcresStock(token, { stock: "hen" }, T0);

    expect(unitOf(view, "hen").state).toBe("working");
    expect(view.inventory.straw ?? 0).toBe(0);
  });

  it("charges the listed price and creates the unit already working", async () => {
    const { token } = await funded();
    const before = await balance(token);

    const view = await buyStackAcresStock(token, { stock: "hen" }, T0);

    expect(await balance(token)).toBe(before - stackacresStockPrice("hen"));
    const unit = unitOf(view, "hen");
    expect(unit.state).toBe("working");
    expect(unit.permanent).toBe(true);
  });

  it("charges the outright price, not the one-cycle seed price", async () => {
    // The two prices are the same animal on different terms, and with one
    // currency they finally sit on the same shelf -- so the thing worth
    // asserting is that buying charges the BIG one.
    const { token } = await funded();
    const before = await balance(token);
    await buyStackAcresStock(token, { stock: "cattle" }, T0);
    expect(await balance(token)).toBe(before - stackacresStockPrice("cattle"));
    expect(stackacresStockPrice("cattle")).toBeGreaterThan(CATTLE.seedCost);
  });

  it("refuses when the purse is short, and charges nothing", async () => {
    const { token } = await funded(stackacresStockPrice("cattle") - 1);
    const before = await balance(token);

    await expect(buyStackAcresStock(token, { stock: "cattle" }, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );

    expect(await balance(token)).toBe(before);
    expect((await readStackAcres(token, T0)).units).toEqual([]);
  });

  it("refunds the Gold when the database refuses outright", async () => {
    // Stands in for the cap trigger raising, which the memory branch cannot
    // do. The same gap once skipped a refund entirely on the seeding path.
    const { token } = await funded();
    const before = await balance(token);
    vi.mocked(createStackAcresUnit).mockRejectedValueOnce(new Error("trigger said no"));

    await expect(buyStackAcresStock(token, { stock: "cattle" }, T0)).rejects.toThrow(
      "trigger said no",
    );

    expect(await balance(token)).toBe(before);
  });

  it("counts against the same cap a sowing does, without charging", async () => {
    const { token } = await funded();
    for (let i = 0; i < STACKACRES_BASE_CAP; i += 1) {
      await buyStackAcresStock(token, { stock: "hen" }, T0);
    }
    const before = await balance(token);

    await expect(buyStackAcresStock(token, { stock: "hen" }, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );

    expect(await balance(token)).toBe(before);
  });
});

describe("collecting from bought stock", () => {
  it("re-sows itself instead of being removed", async () => {
    const { token } = await funded();
    const bought = await buyStackAcresStock(token, { stock: "hen" }, T0);
    const unitId = unitOf(bought, "hen").id;

    const view = await collectOne(token, unitId, HEN_READY);

    const unit = unitOf(view, "hen");
    expect(unit.id).toBe(unitId);
    expect(unit.state).toBe("working");
    expect(unit.permanent).toBe(true);
    expect(unit.startedAt).toBe(HEN_READY.toISOString());
    expect(unit.readyAt).toBe(new Date(HEN_READY.getTime() + HEN.durationMs).toISOString());
  });

  it("pays the same as a sown unit would", async () => {
    const { token } = await funded();
    const bought = await buyStackAcresStock(token, { stock: "hen" }, T0);
    const unitId = unitOf(bought, "hen").id;

    const result = await collectOne(token, unitId, HEN_READY);

    expect(result.harvest.tally).toEqual([
      { item: HEN_YIELD.item, quantity: HEN_YIELD.quantity },
    ]);
    expect(result.harvest.gross).toBe(yieldValue("hen"));
  });

  it("never mucks, however the dice fall", async () => {
    // Muck is the cost of turning ground over between sowings and a bought
    // animal is never between sowings. Forced to the worst roll so this is
    // not passing by luck.
    const roll = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      const { token } = await funded();
      const bought = await buyStackAcresStock(token, { stock: "hen" }, T0);
      const unitId = unitOf(bought, "hen").id;
      const view = await collectOne(token, unitId, HEN_READY);
      expect(view.harvest.mucked).toBe(0);
      expect(unitOf(view, "hen").state).not.toBe("mucked");
    } finally {
      roll.mockRestore();
    }
  });

  it("fills the same inventory a sown unit does, and pays no Gold", async () => {
    // Bought stock fills the barn; its produce still has to go through Sell
    // to become Gold.
    const { token } = await funded();
    const bought = await buyStackAcresStock(token, { stock: "hen" }, T0);
    const unitId = unitOf(bought, "hen").id;
    const before = await balance(token);

    const result = await collectOne(token, unitId, HEN_READY);

    expect(result.inventory.eggs).toBe(HEN_YIELD.quantity);
    expect(await balance(token)).toBe(before);
  });

  it("keeps a sown unit disappearing exactly as it always did", async () => {
    const roll = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      const { token, id } = await funded();
      const sown = await stockStackAcres(token, { stock: "hen" }, T0);
      const unitId = unitOf(sown, "hen").id;
      await collectOne(token, unitId, HEN_READY);
      expect(await getStackAcresUnit(id, unitId)).toBeNull();
    } finally {
      roll.mockRestore();
    }
  });
});

describe("the harvest ledger", () => {
  it("flags a bought unit, so its notional seed cost is not read as a real one", async () => {
    // `stake` on a bought unit is the catalogue's one-cycle seed price and
    // NOBODY PAID IT -- the unit was bought outright, at fifty times that.
    // The column cannot be 0 (it
    // carries check (stake > 0)), so the flag is the only thing standing
    // between an economy dashboard and a systematic understatement of what
    // the farm nets.
    const { token } = await funded();
    const bought = await buyStackAcresStock(token, { stock: "hen" }, T0);
    await collectOne(token, unitOf(bought, "hen").id, HEN_READY);

    const [entry] = __stackacresHarvestsForTest();
    expect(entry.permanent).toBe(true);
    expect(entry.stake).toBe(HEN.seedCost);
  });

  it("leaves a sown unit unflagged, because its seed cost was real", async () => {
    const { token } = await funded();
    const sown = await stockStackAcres(token, { stock: "hen" }, T0);
    await collectOne(token, unitOf(sown, "hen").id, HEN_READY);

    const [entry] = __stackacresHarvestsForTest();
    expect(entry.permanent).toBe(false);
    expect(entry.stake).toBe(HEN.seedCost);
  });
});

describe("retiring bought stock", () => {
  it("removes the unit and refunds nothing", async () => {
    const { token } = await funded();
    const bought = await buyStackAcresStock(token, { stock: "cattle" }, T0);
    const unitId = unitOf(bought, "cattle").id;
    const spent = await balance(token);

    const view = await retireStackAcresStock(token, unitId, T0);

    expect(view.units.some((u) => u.id === unitId)).toBe(false);
    expect(await balance(token)).toBe(spent);
  });

  it("frees a slot for a fresh unit of the SAME kind", async () => {
    const { token } = await funded();
    let last;
    for (let i = 0; i < STACKACRES_BASE_CAP; i += 1) {
      last = await buyStackAcresStock(token, { stock: "hen" }, T0);
    }
    await expect(buyStackAcresStock(token, { stock: "hen" }, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );

    await retireStackAcresStock(token, unitOf(last as StackAcresView, "hen").id, T0);

    const view = await buyStackAcresStock(token, { stock: "hen" }, T0);
    expect(unitOf(view, "hen").state).toBe("working");
  });

  it("will not touch a unit that was sown for one cycle", async () => {
    // A sowing has its seed already sunk into it and a harvest coming;
    // retiring is for bought stock only.
    const { token } = await funded();
    const sown = await stockStackAcres(token, { stock: "hen" }, T0);
    const unitId = unitOf(sown, "hen").id;

    await expect(retireStackAcresStock(token, unitId, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect((await readStackAcres(token, T0)).units.find((u) => u.id === unitId)?.state).toBe(
      "working",
    );
  });

  it("will not touch a unit id that does not exist", async () => {
    const { token } = await funded();
    await expect(retireStackAcresStock(token, randomUUID(), T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
  });
});

/**
 * Land: three of the four districts start under wild growth.
 *
 * Everything above this point hands the land over in `funded` so it can get
 * on with testing stock. These start where a real new farm starts -- home
 * only -- and are the ones that hold the land rules themselves.
 */
describe("clearing land", () => {
  /** A new farm: nothing cleared, nothing pre-paid, plenty of Gold. */
  async function greenfield(gold = 500_000, bushelBalance = 100_000) {
    return funded(gold, { land: [], settled: false });
  }

  const FIRST = SECTOR_LADDER[0];
  const SECOND = SECTOR_LADDER[1];

  /**
   * Stocks `count` units split across hen and carrot (`STACKACRES_BASE_CAP`
   * free slots each), so neither kind's own capacity ceiling blocks reaching
   * a `requiresUnits` past 3 -- Wallow needs 4, Ox Fields needs 6, both above
   * a single kind's own cap since the two-rung ladder replaced the old
   * three-rung one (2026-09-08 district merge). Hen first, then carrot, in a
   * fixed order so its exact Gold cost (`stockTowardCost`) stays predictable.
   */
  async function stockToward(token: string, count: number) {
    const hens = Math.min(count, STACKACRES_BASE_CAP);
    for (let i = 0; i < hens; i += 1) await stockStackAcres(token, { stock: "hen" }, T0);
    const carrots = Math.max(0, count - hens);
    for (let i = 0; i < carrots; i += 1) await stockStackAcres(token, { stock: "carrot" }, T0);
  }

  /** The exact Gold `stockToward` spends stocking `count` units. Livestock
   *  (hen) spends Gold straight out of the purse; a crop (carrot) spends a
   *  seed off Ray's shelf instead -- and `funded` grants that shelf directly,
   *  so no Gold moves for the carrot half at all (see `stockStackAcres`'s own
   *  comment on the two currencies). */
  function stockTowardCost(count: number): number {
    const hens = Math.min(count, STACKACRES_BASE_CAP);
    return hens * HEN.seedCost;
  }

  it("opens a new farm with home only", async () => {
    // Home is two sectors since the 2026-09-07 map re-lay: the hens moved out
    // of the Farmstead into Hen Haven, and gating the only animal a new farm
    // can afford would leave it with no first move.
    const { token } = await greenfield();
    const view = await readStackAcres(token, T0);
    expect(view.sectors).toEqual([...HOME_SECTORS]);
  });

  it("no longer holds sheep and cattle behind their old districts", async () => {
    // The Fold and Cattle Pasture cannot be cleared any more (their maps are
    // gone), and sheep and cattle stand wherever the player sets them
    // (lib/stackacres/herd.ts). Their price and their capacity slots are the
    // gate now, so a farm that has cleared nothing can still keep them.
    const { token } = await greenfield();
    const view = await stockStackAcres(token, { stock: "cattle" }, T0);
    expect(unitOf(view, "cattle").state).toBe("working");
    await expect(buyStackAcresStock(token, { stock: "pig" }, T0)).resolves.toBeDefined();
    await expect(expandStackAcresCapacity(token, "cattle", T0)).resolves.toBeDefined();
  });

  it("still lets a new farm work the Farmstead it starts with", async () => {
    const { token } = await greenfield();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    expect(unitOf(view, "hen").state).toBe("working");
  });

  /** Every blow it takes to clear a whole sector by hand, with the clock
   *  moved on between swings so energy regrows the way it would over days. */
  async function clearByHand(token: string, sector: "wallow" | "oxfields") {
    let at = T0.getTime();
    for (const obstacle of LAND_OBSTACLES[sector]) {
      for (let swing = 0; swing < LAND_OBSTACLE_DEFS[obstacle.kind].hits; swing += 1) {
        at += 12 * 60 * 1000;
        await workStackAcresLand(token, obstacle.id, new Date(at));
      }
    }
    return new Date(at);
  }

  it("pays the barn for every blow, and spends energy for it", async () => {
    const { token, id } = await greenfield();
    const before = await readStackAcresInventory(id);

    const result = await workStackAcresLand(token, LAND_OBSTACLES.wallow[0].id, T0);

    const gained = result.landCleared;
    expect(gained?.quantity).toBeGreaterThan(0);
    const after = await readStackAcresInventory(id);
    expect((after[gained!.item!] ?? 0) - (before[gained!.item!] ?? 0)).toBe(gained!.quantity);
    expect(result.energy.level).toBe(ENERGY_MAX - LAND_SWING_ENERGY);
  });

  it("will not let a worn-out farm swing, and takes nothing for the refusal", async () => {
    const { token, id } = await greenfield();
    const stored = await readStackAcresEnergy(id);
    await writeStackAcresEnergy(id, stored?.version ?? 0, { level: 1, updatedAt: T0.toISOString() });
    const before = await readStackAcresInventory(id);

    await expect(workStackAcresLand(token, LAND_OBSTACLES.wallow[0].id, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect(await readStackAcresInventory(id)).toEqual(before);
  });

  it("opens the land when the last thing on it comes down, and charges no Gold at all", async () => {
    const { token, id } = await greenfield();
    const before = await balance(token);

    const finishedAt = await clearByHand(token, "wallow");

    expect(await readStackAcresSectors(id)).toContain("wallow");
    expect(await balance(token)).toBe(before);
    // And the land is genuinely usable, not just listed.
    const view = await stockStackAcres(token, { stock: "pig" }, finishedAt);
    expect(unitOf(view, "pig").state).toBe("working");
  });

  it("holds the Pasture shut while the Fold is still wild", async () => {
    const { token } = await greenfield();
    await expect(
      workStackAcresLand(token, LAND_OBSTACLES.oxfields[0].id, T0),
    ).rejects.toBeInstanceOf(StackAcresRequestError);
  });

  it("refuses something that is not on the map", async () => {
    const { token } = await greenfield();
    await expect(workStackAcresLand(token, "the-moon-01", T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
  });
});

describe("idempotency keys", () => {
  const run = <T,>(token: string, key: string | null, action: string, fn: () => Promise<T>) =>
    // T0, not the real clock: every action now assesses the day's Land
    // Maintenance first, and funded() only pre-pays T0's day.
    runStackAcresAction(token, key, action, fn as () => Promise<StackAcresActionResult>, T0);

  beforeEach(() => {
    __resetStackAcresIntentsForTest();
  });

  it("sows once when the same key arrives twice", async () => {
    // A crop spends a seed off the shelf now, not Gold directly -- see the
    // 2026-09-07 seed inventory pass. `funded()` stocks 1000 of every crop.
    const { token } = await funded();
    const key = randomUUID();
    const before = await balance(token);

    await run(token, key, "stock", () => stockStackAcres(token, { stock: "carrot" }, T0));
    const replay = await run(token, key, "stock", () =>
      stockStackAcres(token, { stock: "carrot" }, T0),
    );

    expect(replay.units.filter((u) => u.stock === "carrot")).toHaveLength(1);
    expect(replay.seedStock.carrot).toBe(999);
    expect(await balance(token)).toBe(before);
  });

  it("sows twice when two different keys arrive -- two intents, not a duplicate", async () => {
    const { token } = await funded();
    const before = await balance(token);

    await run(token, randomUUID(), "stock", () => stockStackAcres(token, { stock: "carrot" }, T0));
    const second = await run(token, randomUUID(), "stock", () =>
      stockStackAcres(token, { stock: "carrot" }, T0),
    );

    expect(second.units.filter((u) => u.stock === "carrot")).toHaveLength(2);
    expect(second.seedStock.carrot).toBe(998);
    expect(await balance(token)).toBe(before);
  });

  it("debits Gold once when a bought animal's key arrives twice", async () => {
    const { token } = await funded();
    const key = randomUUID();
    const before = await balance(token);

    await run(token, key, "buy-stock", () => buyStackAcresStock(token, { stock: "hen" }, T0));
    const replay = await run(token, key, "buy-stock", () =>
      buyStackAcresStock(token, { stock: "hen" }, T0),
    );

    expect(replay.units.filter((u) => u.stock === "hen")).toHaveLength(1);
    expect(await balance(token)).toBe(before - stackacresStockPrice("hen"));
  });

  it("buys one shipment of feed when its key arrives twice", async () => {
    const { token } = await funded();
    const key = randomUUID();
    const before = await balance(token);

    await run(token, key, "buy-feed", () => buyStackAcresFeed(token, { itemId: "feed_sack", quantity: 1 }, T0));
    const replay = await run(token, key, "buy-feed", () =>
      buyStackAcresFeed(token, { itemId: "feed_sack", quantity: 1 }, T0),
    );

    expect(replay.feed).toBe(STACKACRES_FEED.feed_sack.servings);
    expect(await balance(token)).toBe(before - STACKACRES_FEED.feed_sack.cost);
  });

  it("buys one capacity slot when its key arrives twice", async () => {
    const { token } = await funded();
    const key = randomUUID();
    const before = await balance(token);

    await run(token, key, "expand-capacity", () => expandStackAcresCapacity(token, "hen", T0));
    const replay = await run(token, key, "expand-capacity", () =>
      expandStackAcresCapacity(token, "hen", T0),
    );

    expect(replay.capacity.hen).toBe(1);
    expect(await balance(token)).toBe(before - stackacresCapacityPrice("hen"));
  });

  it("hands a replayed harvest the same produce line, not a refusal", async () => {
    // A hen, not a crop: livestock has no thirst clock, so `HEN_READY` is
    // genuinely ready without a watering step in the middle of a test that is
    // about something else.
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    const unitId = unitOf(view, "hen").id;
    const key = randomUUID();

    const first = await runStackAcresAction(
      token,
      key,
      "collect",
      () => collectOne(token, unitId, HEN_READY),
      HEN_READY,
    );
    const creditedOnce = (await readStackAcres(token, HEN_READY)).inventory.eggs;
    expect(creditedOnce).toBe(HEN_YIELD.quantity);
    // Without the key this second call is the 409 the version guard raises,
    // which the farm answers with a refusal knock -- a denial sound for an
    // action that actually succeeded.
    const replay = await runStackAcresAction(
      token,
      key,
      "collect",
      () => collectOne(token, unitId, HEN_READY),
      HEN_READY,
    );

    expect(replay.harvest).toEqual(first.harvest);
    // And it credited exactly once, which is what the version guard was always
    // good for -- the key only fixes what the duplicate SOUNDS like.
    expect((await readStackAcres(token, HEN_READY)).inventory.eggs).toBe(creditedOnce);
  });

  it("hands a replayed sale, greeting, chop or stalk its own result, not a bare farm", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "wheat", 10);
    const viewKeys = new Set(Object.keys(await readStackAcres(token, T0)));
    /** What a result says on top of the farm itself. */
    const own = (result: StackAcresActionResult) =>
      Object.fromEntries(Object.entries(result).filter(([key]) => !viewKeys.has(key)));
    const twice = async (action: string, fn: () => Promise<StackAcresActionResult>) => {
      const key = randomUUID();
      const first = await run(token, key, action, fn);
      const replay = await run(token, key, action, fn);
      expect(Object.keys(own(first)), action).not.toHaveLength(0);
      expect(own(replay), action).toEqual(own(first));
    };

    const goldBefore = await balance(token);
    await twice("sell", () => sellStackAcresItem(token, { item: "wheat", quantity: 2, buyer: "grain-elevator", key: crypto.randomUUID() }, T0));
    expect((await readStackAcresInventory(id)).wheat).toBe(8);
    expect(await balance(token)).toBe(goldBefore + 2 * machineItemSellPrice("wheat"));
    await twice("chop-tree", () => chopStackAcresWoodTree(token, "homestead-1", T0));
    await twice("buy-hunting-tag", () => buyStackAcresHuntingTag(token, T0));
  });

  it("frees the key when the action refused, so the retry is a real attempt", async () => {
    // Gold is not what refuses a crop any more -- an empty seed shelf is.
    // `funded()` stocks 1000 carrot seeds, so this drains them back to 0
    // first to reach the same refusal by the new route.
    const { token, id } = await funded();
    await adjustStackAcresSeedStock(id, "carrot", -1000);
    const key = randomUUID();

    await expect(
      run(token, key, "stock", () => stockStackAcres(token, { stock: "carrot" }, T0)),
    ).rejects.toBeInstanceOf(StackAcresRequestError);

    // The player buys a seed and presses again. A held key would answer this
    // with "already done" and sow nothing.
    await adjustStackAcresSeedStock(id, "carrot", 1);
    const retried = await run(token, key, "stock", () =>
      stockStackAcres(token, { stock: "carrot" }, T0),
    );
    expect(retried.units.filter((u) => u.stock === "carrot")).toHaveLength(1);
  });

  it("runs unguarded when no key is sent, so an older client still works", async () => {
    const { token } = await funded();
    const before = await balance(token);

    await run(token, null, "stock", () => stockStackAcres(token, { stock: "carrot" }, T0));
    const second = await run(token, null, "stock", () =>
      stockStackAcres(token, { stock: "carrot" }, T0),
    );

    expect(second.units.filter((u) => u.stock === "carrot")).toHaveLength(2);
    expect(second.seedStock.carrot).toBe(998);
    expect(await balance(token)).toBe(before);
  });

  it("sows once when both copies land at the same time", async () => {
    const { token } = await funded();
    const key = randomUUID();
    const before = await balance(token);

    // Both in flight together, which is the shape a retry fired before the
    // first request came back actually has. One claims, the other is told the
    // farm as it stands rather than being refused.
    const [, second] = await Promise.all([
      run(token, key, "stock", () => stockStackAcres(token, { stock: "carrot" }, T0)),
      run(token, key, "stock", () => stockStackAcres(token, { stock: "carrot" }, T0)),
    ]);

    expect(second.units.filter((u) => u.stock === "carrot").length).toBeLessThanOrEqual(1);
    // Not `second.seedStock` -- the "in-flight" loser's own view can be read
    // before the winner's write lands, same as `before`/`balance` above never
    // trusted a losing call's own embedded profile. A fresh read once both
    // promises have actually settled is the only trustworthy number.
    expect((await readStackAcres(token, T0)).seedStock.carrot).toBe(999);
    expect(await balance(token)).toBe(before);
  });

  it("keeps one player's key clear of another's", async () => {
    const a = await funded();
    const b = await funded();
    const key = randomUUID();

    await run(a.token, key, "stock", () => stockStackAcres(a.token, { stock: "carrot" }, T0));
    const other = await run(b.token, key, "stock", () =>
      stockStackAcres(b.token, { stock: "carrot" }, T0),
    );

    expect(other.units.filter((u) => u.stock === "carrot")).toHaveLength(1);
  });
});

/**
 * How fresh a response is (lib/server/stackacres-revision-store.ts). Every
 * action that actually writes something bumps a per-profile counter and
 * hands the new value back; a refusal, a replay, and a plain read report
 * whatever the counter already stands at, without moving it. This is the
 * other half of the client's `applyResponse` guard -- see that function's
 * own header in stackacres-farm.tsx.
 */
describe("revision guard", () => {
  const run = <T,>(token: string, key: string | null, action: string, fn: () => Promise<T>) =>
    runStackAcresAction(token, key, action, fn as () => Promise<StackAcresActionResult>, T0);

  it("bumps by one per completed action, in the order they finish", async () => {
    const { token } = await funded();

    const first = await run(token, randomUUID(), "stock", () =>
      stockStackAcres(token, { stock: "carrot" }, T0),
    );
    const second = await run(token, randomUUID(), "stock", () =>
      stockStackAcres(token, { stock: "carrot" }, T0),
    );

    expect(second.revision).toBe(first.revision + 1);
  });

  it("does not move on a refusal, and the next real action still counts up from there", async () => {
    const { token, id } = await funded();
    await adjustStackAcresSeedStock(id, "carrot", -1000);

    const before = await readStackAcres(token, T0);
    let refusalRevision: number | undefined;
    try {
      await run(token, randomUUID(), "stock", () => stockStackAcres(token, { stock: "carrot" }, T0));
    } catch (error) {
      expect(error).toBeInstanceOf(StackAcresRequestError);
      refusalRevision = (error as InstanceType<typeof StackAcresRequestError>).round?.revision;
    }
    expect(refusalRevision).toBe(before.revision);

    await adjustStackAcresSeedStock(id, "carrot", 1);
    const after = await run(token, randomUUID(), "stock", () =>
      stockStackAcres(token, { stock: "carrot" }, T0),
    );
    expect(after.revision).toBe(before.revision + 1);
  });

  it("hands a replay the same revision as the original, not a fresh bump", async () => {
    const { token } = await funded();
    const key = randomUUID();

    const original = await run(token, key, "stock", () => stockStackAcres(token, { stock: "carrot" }, T0));
    const replay = await run(token, key, "stock", () => stockStackAcres(token, { stock: "carrot" }, T0));

    expect(replay.revision).toBe(original.revision);
  });

  it("runs unguarded actions (no key) through the same bump", async () => {
    const { token } = await funded();

    const first = await run(token, null, "stock", () => stockStackAcres(token, { stock: "carrot" }, T0));
    const second = await run(token, null, "stock", () => stockStackAcres(token, { stock: "carrot" }, T0));

    expect(second.revision).toBe(first.revision + 1);
  });

  it("a plain read reports the current revision without bumping it", async () => {
    const { token } = await funded();
    await run(token, randomUUID(), "stock", () => stockStackAcres(token, { stock: "carrot" }, T0));

    const readA = await readStackAcres(token, T0);
    const readB = await readStackAcres(token, T0);
    expect(readB.revision).toBe(readA.revision);
  });

  it("never stamps a stale view with the higher revision when two actions overlap", async () => {
    const { token } = await funded();
    // A writes and reads the farm back, then stalls before finishing. B runs
    // start to finish inside that stall, so A's view never saw B's crop.
    let releaseA = () => {};
    const stalled = new Promise<void>((resolve) => {
      releaseA = resolve;
    });
    let aStalled = () => {};
    const aRead = new Promise<void>((resolve) => {
      aStalled = resolve;
    });
    const a = run(token, randomUUID(), "stock", async () => {
      const result = await stockStackAcres(token, { stock: "carrot" }, T0);
      aStalled();
      await stalled;
      return result;
    });
    await aRead;
    const b = await run(token, randomUUID(), "stock", () => stockStackAcres(token, { stock: "carrot" }, T0));
    releaseA();
    const aResult = await a;

    const [older, newer] = aResult.revision < b.revision ? [aResult, b] : [b, aResult];
    expect(newer.revision).toBeGreaterThan(older.revision);
    const newerIds = new Set(newer.units.map((unit) => unit.id));
    for (const unit of older.units) expect(newerIds.has(unit.id)).toBe(true);
  });
});

/**
 * PROCESSING: wheat, machines, Town Contracts. Wheat never appears in
 * `view.units` and never pays Gold at harvest -- see
 * lib/stackacres/machine-items.ts's header for why it is not a sixth
 * StackAcresStock. Everything here is inventory until a fulfilled contract
 * turns it back into Gold, same as a harvest's produce does through Sell.
 */
describe("wheat and machines", () => {
  it("sows a wheat plot for the listed Gold price", async () => {
    const { token } = await funded();
    const before = await balance(token);
    const view = await sowStackAcresWheat(token, T0);
    expect(await balance(token)).toBe(before - WHEAT_SEED_COST);
    expect(view.wheatPlots).toHaveLength(1);
    expect(view.wheatPlots[0].ready).toBe(false);
  });

  it("refuses and refunds once the wheat cap is reached", async () => {
    const { token } = await funded();
    for (let i = 0; i < WHEAT_PLOT_CAP; i += 1) await sowStackAcresWheat(token, T0);
    const before = await balance(token);
    await expect(sowStackAcresWheat(token, T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await balance(token)).toBe(before);
  });

  it("places a machine for its listed Gold price, idle", async () => {
    const { token } = await funded();
    const before = await balance(token);
    const view = await placeStackAcresMachine(token, "mill", T0);
    expect(await balance(token)).toBe(before - MACHINE_CATALOGUE.mill.placeCost);
    expect(view.machines).toHaveLength(1);
    expect(view.machines[0]).toMatchObject({ kind: "mill", status: "idle" });
  });

  it("also debits the Mill's Wood requirement, alongside its Gold price", async () => {
    const { token, id } = await funded();
    const woodBefore = (await readStackAcresInventory(id)).wood ?? 0;
    const goldBefore = await balance(token);
    await placeStackAcresMachine(token, "mill", T0);
    expect((await readStackAcresInventory(id)).wood).toBe(
      woodBefore - MACHINE_CATALOGUE.mill.materials![0].quantity,
    );
    expect(await balance(token)).toBe(goldBefore - MACHINE_CATALOGUE.mill.placeCost);
  });

  it("refuses to place a Wood-gated machine, and refunds nothing spent, when Wood is short", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "wood", -((await readStackAcresInventory(id)).wood ?? 0));
    const goldBefore = await balance(token);
    await expect(placeStackAcresMachine(token, "loom", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await balance(token)).toBe(goldBefore);
    expect((await readStackAcresInventory(id)).wood ?? 0).toBe(0);
  });

  it("also debits the Feed Silo's Stone requirement, alongside its Gold price", async () => {
    const { token, id } = await funded();
    const stoneBefore = (await readStackAcresInventory(id)).stone ?? 0;
    const goldBefore = await balance(token);
    await placeStackAcresMachine(token, "feed_silo", T0);
    expect((await readStackAcresInventory(id)).stone).toBe(
      stoneBefore - MACHINE_CATALOGUE.feed_silo.materials![0].quantity,
    );
    expect(await balance(token)).toBe(goldBefore - MACHINE_CATALOGUE.feed_silo.placeCost);
  });

  it("refuses to place a Stone-gated machine, and refunds nothing spent, when Stone is short", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "stone", -((await readStackAcresInventory(id)).stone ?? 0));
    const goldBefore = await balance(token);
    await expect(placeStackAcresMachine(token, "smelter", T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect(await balance(token)).toBe(goldBefore);
    expect((await readStackAcresInventory(id)).stone ?? 0).toBe(0);
  });

  it("does not ask for materials on a machine with none, like the Dairy", async () => {
    const { token, id } = await funded();
    const woodBefore = (await readStackAcresInventory(id)).wood ?? 0;
    const stoneBefore = (await readStackAcresInventory(id)).stone ?? 0;
    await placeStackAcresMachine(token, "dairy", T0);
    expect((await readStackAcresInventory(id)).wood ?? 0).toBe(woodBefore);
    expect((await readStackAcresInventory(id)).stone ?? 0).toBe(stoneBefore);
  });

  it("refuses and refunds once the machine cap is reached", async () => {
    const { token, id } = await funded();
    // One of each kind, which is exactly MACHINE_CAP of them -- a second Mill
    // is refused before the total cap is ever the reason. Retired kinds can
    // no longer be placed, so those rows are written the way an old farm has them.
    for (const kind of MACHINE_KINDS) {
      if (isRetiredMachine(kind)) await createStackAcresMachine(id, kind, T0);
      else await placeStackAcresMachine(token, kind, T0);
    }
    expect(MACHINE_KINDS).toHaveLength(MACHINE_CAP);
    const before = await balance(token);
    await expect(placeStackAcresMachine(token, "mill", T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect(await balance(token)).toBe(before);
  });

  it("moves no Gold at all, in either direction", async () => {
    const { token } = await funded();
    await sowStackAcresWheat(token, T0);
    await placeStackAcresMachine(token, "mill", T0);
    const before = await balance(token);
    await workStackAcres(token, new Date(T0.getTime() + WHEAT_DURATION_MS));
    expect(await balance(token)).toBe(before);
  });

  it("runs the whole loop: ripe wheat into inventory, an idle mill starting, then finishing into flour", async () => {
    const { token } = await funded();
    await sowStackAcresWheat(token, T0);
    await placeStackAcresMachine(token, "mill", T0);

    // Wheat ripens (yield 4) but is not yet ready: nothing moves.
    const early = await workStackAcres(token, new Date(T0.getTime() + 1));
    expect(early.work).toEqual({ wheatCollected: 0, machinesStarted: 0, machinesCollected: 0, siloServings: 0 });
    expect(early.inventory.wheat ?? 0).toBe(0);

    // Ripe: collected into inventory, and the same pass starts the mill
    // (input 3, so 4 - 3 = 1 Wheat left over).
    const ripenedAt = new Date(T0.getTime() + WHEAT_DURATION_MS);
    const ripe = await workStackAcres(token, ripenedAt);
    expect(ripe.work).toEqual({ wheatCollected: 1, machinesStarted: 1, machinesCollected: 0, siloServings: 0 });
    expect(ripe.inventory.wheat).toBe(WHEAT_YIELD_QUANTITY - RECIPE_CATALOGUE.flour.inputs[0].quantity);
    expect(ripe.inventory.straw).toBe(1003);
    expect(ripe.machines[0].status).toBe("working");
    expect(ripe.wheatPlots).toHaveLength(0);

    // Not done yet: another pass mid-run changes nothing.
    const midRun = await workStackAcres(
      token,
      new Date(ripenedAt.getTime() + RECIPE_CATALOGUE.flour.processingMs - 1),
    );
    expect(midRun.work.machinesCollected).toBe(0);
    expect(midRun.inventory.flour ?? 0).toBe(0);

    // Done: the run settles into Flour, and the mill goes back to idle.
    const finishedAt = new Date(ripenedAt.getTime() + RECIPE_CATALOGUE.flour.processingMs);
    const done = await workStackAcres(token, finishedAt);
    expect(done.work).toEqual({ wheatCollected: 0, machinesStarted: 0, machinesCollected: 1, siloServings: 0 });
    expect(done.inventory.flour).toBe(RECIPE_CATALOGUE.flour.output.quantity);
    expect(done.machines[0].status).toBe("idle");
  });

  it("does not start a mill short of its full input batch", async () => {
    const { token } = await funded();
    await placeStackAcresMachine(token, "mill", T0);
    // One wheat plot yields fewer than the mill's own input requirement, so
    // it must sit in inventory rather than starting a run.
    expect(WHEAT_YIELD_QUANTITY).toBeLessThan(RECIPE_CATALOGUE.flour.inputs[0].quantity * 2);
    const view = await workStackAcres(token, new Date(T0.getTime() + WHEAT_DURATION_MS));
    expect(view.machines[0].status).toBe("idle");
  });
});

describe("Town Contracts", () => {
  it("will not post a Cheese order to a Dairy with no cattle behind it", async () => {
    const { token } = await funded();
    await placeStackAcresMachine(token, "dairy", T0);
    const view = await requestStackAcresContract(token, T0);
    expect(view.contract?.item).not.toBe("cheese");
  });

  it("never posts a Cheese order, even once the farm keeps cattle", async () => {
    const { token } = await funded();
    await placeStackAcresMachine(token, "dairy", T0);
    await stockStackAcres(token, { stock: "cattle" }, T0);
    const view = await requestStackAcresContract(token, T0);
    expect(view.contract?.item).not.toBe("cheese");
  });

  it("posts a pond fish order to a farm with no machine at all", async () => {
    const { token } = await funded();
    const view = await requestStackAcresContract(token, T0);
    expect(["bluegill", "trout", "catfish"]).toContain(view.contract?.item);
  });

  it("posts one open contract and refuses a second while one is open", async () => {
    const { token } = await funded();
    await placeStackAcresMachine(token, "mill", T0);
    const view = await requestStackAcresContract(token, T0);
    expect(view.contract).not.toBeNull();
    expect(view.contract!.status).toBe("open");

    await expect(requestStackAcresContract(token, T0)).rejects.toBeInstanceOf(StackAcresRequestError);
  });

  it("fulfilling pays Gold and Influence, deducts the goods, and closes the contract", async () => {
    const { token, id } = await funded();
    await placeStackAcresMachine(token, "mill", T0);
    const opened = await requestStackAcresContract(token, T0);
    const contract = opened.contract!;
    await adjustStackAcresInventory(id, contract.item, contract.quantity);
    const now = T0;

    const before = await balance(token);
    const result = await fulfillStackAcresTownContract(token, now);

    expect(result.contractReward).toEqual({
      gold: contract.goldReward,
      influence: contract.influenceReward,
    });
    expect(await balance(token)).toBe(before + contract.goldReward);
    expect(result.influence).toBe(contract.influenceReward);
    expect(result.inventory[contract.item] ?? 0).toBe(0);
    expect(result.contract).toBeNull();
    expect(result.community[supplyInstitutionOf(contract.item)]).toBe(contract.quantity);
  });

  it("refuses fulfilment without enough of the goods on hand, spending nothing", async () => {
    const { token } = await funded();
    await placeStackAcresMachine(token, "mill", T0);
    await requestStackAcresContract(token, T0);
    const before = await balance(token);
    await expect(fulfillStackAcresTownContract(token, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect(await balance(token)).toBe(before);
  });

  describe("passing on one", () => {
    const TOMORROW = new Date(T0.getTime() + 24 * 60 * 60 * 1000);

    it("closes the order, draws another, and moves no Gold", async () => {
      const { token } = await funded();
      await placeStackAcresMachine(token, "mill", T0);
      const first = (await requestStackAcresContract(token, T0)).contract!;
      const before = await balance(token);

      const after = await passStackAcresContract(token, T0);

      expect(after.contract).not.toBeNull();
      expect(after.contract!.id).not.toBe(first.id);
      expect(after.contract!.status).toBe("open");
      expect(await balance(token)).toBe(before);
    });

    it("allows one a UTC day and no more", async () => {
      const { token } = await funded();
      await placeStackAcresMachine(token, "mill", T0);
      await requestStackAcresContract(token, T0);

      await passStackAcresContract(token, T0);
      await expect(passStackAcresContract(token, T0)).rejects.toBeInstanceOf(StackAcresRequestError);
      // Later the same UTC day is still the same day.
      await expect(
        passStackAcresContract(token, new Date(T0.getTime() + 6 * 60 * 60 * 1000)),
      ).rejects.toBeInstanceOf(StackAcresRequestError);
    });

    it("gives the pass back the next UTC day", async () => {
      const { token } = await funded();
      await placeStackAcresMachine(token, "mill", T0);
      await requestStackAcresContract(token, T0);
      await passStackAcresContract(token, T0);

      const tomorrow = await passStackAcresContract(token, TOMORROW);
      expect(tomorrow.contract).not.toBeNull();
    });

    it("refuses when the board is empty, and does not spend the day", async () => {
      const { token } = await funded();
      await placeStackAcresMachine(token, "mill", T0);

      await expect(passStackAcresContract(token, T0)).rejects.toBeInstanceOf(StackAcresRequestError);

      // The day is intact: a real order can still be passed.
      await requestStackAcresContract(token, T0);
      expect((await passStackAcresContract(token, T0)).contract).not.toBeNull();
    });

  });
});

describe("recipes", () => {
  /** A ready animal, seeded straight into the store.
   *
   *  Going through `stockStackAcres` and waiting would mean feeding a cow
   *  three times across its 24-hour cycle, which is a test about hunger, not
   *  about recipes. `lastFedAt` is set to `readyAt` so the unit is ready and
   *  not hungry at exactly the moment these tests act on it. */
  async function readyAnimal(id: string, stock: "cattle" | "pig", at = T0) {
    return createStackAcresUnit(id, {
      stock,
      stake: STACKACRES_CATALOGUE[stock].seedCost,
      yieldQuantity: STACKACRES_YIELDS[stock].quantity,
      startedAt: new Date(at.getTime() - STACKACRES_CATALOGUE[stock].durationMs),
      readyAt: at,
      lastFedAt: at,
      lastWateredAt: null,
      permanent: false,
    });
  }

  describe("harvesting into the shared inventory", () => {
    it("credits three straw for each wheat bed in a bulk harvest", async () => {
      const { token } = await funded();
      await stockStackAcres(token, { stock: "wheat" }, T0);
      const planted = await stockStackAcres(token, { stock: "wheat" }, T0);
      const beds = planted.units.filter((unit) => unit.stock === "wheat");
      expect(beds).toHaveLength(2);
      const ripe = new Date(T0.getTime() + STACKACRES_CATALOGUE.wheat.durationMs);

      const result = await harvestStackAcres(token, { unitIds: beds.map((bed) => bed.id) }, ripe);

      expect(result.harvest.tally).toContainEqual({ item: "straw", quantity: 6 });
    });

    it("takes a cow's milk straight to the shelf and pays no Gold for it", async () => {
      const { token, id } = await funded();
      const unit = await readyAnimal(id, "cattle");
      const before = await balance(token);

      const result = await harvestStackAcres(token, { unitIds: [unit.id] }, T0);

      expect(result.harvest.tally).toEqual([{ item: "milk", quantity: STACKACRES_YIELDS.cattle.quantity }]);
      expect(result.inventory.milk).toBe(STACKACRES_YIELDS.cattle.quantity);
      expect(await balance(token)).toBe(before);
    });

    it("takes a sheep's wool the same way", async () => {
      const { token, id } = await funded();
      const unit = await readyAnimal(id, "pig");
      const result = await harvestStackAcres(token, { unitIds: [unit.id] }, T0);
      expect(result.inventory.wool).toBe(STACKACRES_YIELDS.pig.quantity);
    });
  });

  describe("processRecipe", () => {
    it("converts in one step for an instant recipe, and moves no Gold", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "dairy", T0);
      await adjustStackAcresInventory(id, "milk", 7);
      const before = await balance(token);

      const result = await processRecipe(id, "cheese", T0);

      expect(result.produced).toEqual(RECIPE_CATALOGUE.cheese.output);
      expect(result.readyAt).toBeNull();
      const view = await readStackAcres(token, T0);
      expect(view.inventory.milk).toBe(7 - RECIPE_CATALOGUE.cheese.inputs[0].quantity);
      expect(view.inventory.cheese).toBe(RECIPE_CATALOGUE.cheese.output.quantity);
      // No queue row: an instant recipe leaves the machine idle.
      expect(view.machines[0].status).toBe("idle");
      expect(await balance(token)).toBe(before);
    });

    it("refuses short of a full batch and spends nothing", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "loom", T0);
      await adjustStackAcresInventory(id, "wool", RECIPE_CATALOGUE.cloth.inputs[0].quantity - 1);

      await expect(processRecipe(id, "cloth", T0)).rejects.toBeInstanceOf(StackAcresRequestError);

      // The refusal is the whole point: the input is still there, untouched.
      const view = await readStackAcres(token, T0);
      expect(view.inventory.wool).toBe(RECIPE_CATALOGUE.cloth.inputs[0].quantity - 1);
      expect(view.inventory.cloth ?? 0).toBe(0);
    });

    it("refuses without the machine the recipe needs, even with the input on hand", async () => {
      const { token, id } = await funded();
      await adjustStackAcresInventory(id, "milk", 99);
      await expect(processRecipe(id, "cheese", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
      const view = await readStackAcres(token, T0);
      expect(view.inventory.milk).toBe(99);
    });

    it("enqueues a queued recipe onto the machine, snapshotting what it will pay", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "mill", T0);
      await adjustStackAcresInventory(id, "wheat", 5);

      const result = await processRecipe(id, "flour", T0);
      expect(result.produced).toBeNull();
      expect(result.readyAt).toBe(
        new Date(T0.getTime() + RECIPE_CATALOGUE.flour.processingMs).toISOString(),
      );

      const running = await readStackAcres(token, T0);
      expect(running.machines[0].status).toBe("working");
      expect(running.machines[0].recipeId).toBe("flour");
      expect(running.machines[0].unitsProcessing).toBe(RECIPE_CATALOGUE.flour.output.quantity);
      // Rule 1: the input left before the run that consumes it existed.
      expect(running.inventory.wheat).toBe(5 - RECIPE_CATALOGUE.flour.inputs[0].quantity);
      expect(running.inventory.flour ?? 0).toBe(0);

      // And `work` collects it, off the row's own snapshot.
      const done = await workStackAcres(
        token,
        new Date(T0.getTime() + RECIPE_CATALOGUE.flour.processingMs),
      );
      expect(done.inventory.flour).toBe(RECIPE_CATALOGUE.flour.output.quantity);
      expect(done.machines[0].status).toBe("idle");
      expect(done.machines[0].recipeId).toBeNull();
    });

    it("runs a stack of batches from one tap: the whole input leaves once, the wait is N batches, and it pays N batches", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "mill", T0);
      const perBatch = RECIPE_CATALOGUE.flour.inputs[0].quantity;
      await adjustStackAcresInventory(id, "wheat", perBatch * 4 + 1);
      const gold = await balance(token);

      const result = await processRecipe(id, "flour", T0, 4);
      expect(result.readyAt).toBe(new Date(T0.getTime() + RECIPE_CATALOGUE.flour.processingMs * 4).toISOString());

      const running = await readStackAcres(token, T0);
      expect(running.machines[0].unitsProcessing).toBe(RECIPE_CATALOGUE.flour.output.quantity * 4);
      expect(running.inventory.wheat).toBe(1);
      expect(await balance(token)).toBe(gold);

      // Not done a moment early, done on the dot, and then it pays the whole stack.
      const early = await workStackAcres(token, new Date(T0.getTime() + RECIPE_CATALOGUE.flour.processingMs * 4 - 1));
      expect(early.inventory.flour ?? 0).toBe(0);
      const done = await workStackAcres(token, new Date(T0.getTime() + RECIPE_CATALOGUE.flour.processingMs * 4));
      expect(done.inventory.flour).toBe(RECIPE_CATALOGUE.flour.output.quantity * 4);
    });

    it("refuses a stack the pantry cannot feed and keeps every input", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "mill", T0);
      const perBatch = RECIPE_CATALOGUE.flour.inputs[0].quantity;
      await adjustStackAcresInventory(id, "wheat", perBatch * 3);

      await expect(processRecipe(id, "flour", T0, 4)).rejects.toBeInstanceOf(StackAcresRequestError);

      const view = await readStackAcres(token, T0);
      expect(view.inventory.wheat).toBe(perBatch * 3);
      expect(view.machines[0].status).toBe("idle");
    });

    it("bounds a run, and holds an instant recipe and a queued one to their own caps", async () => {
      const { id } = await funded();
      await expect(processRecipe(id, "flour", T0, 0)).rejects.toBeInstanceOf(StackAcresRequestError);
      await expect(processRecipe(id, "flour", T0, MAX_RUN_BATCHES + 1)).rejects.toBeInstanceOf(StackAcresRequestError);
      await expect(processRecipe(id, "cheese", T0, MAX_INSTANT_BATCHES + 1)).rejects.toBeInstanceOf(StackAcresRequestError);
    });

    it("makes a stack of an instant recipe in one step: every input leaves once and the whole stack arrives", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "dairy", T0);
      await adjustStackAcresInventory(id, "milk", 13);
      const gold = await balance(token);

      const result = await processRecipe(id, "cheese", T0, 4);

      expect(result.produced).toEqual({ item: "cheese", quantity: 4 });
      expect(result.readyAt).toBeNull();
      const view = await readStackAcres(token, T0);
      expect(view.inventory.milk).toBe(1);
      expect(view.inventory.cheese).toBe(4);
      expect(view.machines[0].status).toBe("idle");
      expect(await balance(token)).toBe(gold);
    });

    it("makes a stack of a multi-input instant recipe, and a short stack changes nothing", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "counter", T0);
      await adjustStackAcresInventory(id, "cabbage", 6);
      await adjustStackAcresInventory(id, "carrot", 3);

      await expect(processRecipe(id, "coleslaw", T0, 4)).rejects.toBeInstanceOf(StackAcresRequestError);
      let view = await readStackAcres(token, T0);
      expect(view.inventory).toMatchObject({ cabbage: 6, carrot: 3 });
      expect(view.inventory.coleslaw ?? 0).toBe(0);

      const made = await processRecipe(id, "coleslaw", T0, 3);
      expect(made.produced).toEqual({ item: "coleslaw", quantity: 3 });
      view = await readStackAcres(token, T0);
      expect(view.inventory).toMatchObject({ cabbage: 0, carrot: 0, coleslaw: 3 });
    });

    it("weaves a Wool Blanket from 2 Cloth at the Loom", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "loom", T0);
      await adjustStackAcresInventory(id, "cloth", 5);

      await processRecipe(id, "wool_blanket", T0, 2);

      const view = await readStackAcres(token, T0);
      expect(view.inventory).toMatchObject({ cloth: 1, wool_blanket: 2 });
    });

    it("refuses a second batch while the machine is still running the first", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "mill", T0);
      await adjustStackAcresInventory(id, "wheat", 99);
      await processRecipe(id, "flour", T0);

      await expect(processRecipe(id, "flour", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
      const view = await readStackAcres(token, T0);
      // Only the first batch's input was taken.
      expect(view.inventory.wheat).toBe(99 - RECIPE_CATALOGUE.flour.inputs[0].quantity);
    });

    it("never auto-starts an instant recipe from the worker pass", async () => {
      // A Dairy is a choice, not a queue. If `work` started one on a poll, a
      // player's milk would vanish into cheese they never asked for.
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "dairy", T0);
      await adjustStackAcresInventory(id, "milk", 99);

      const result = await workStackAcres(token, T0);
      expect(result.work.machinesStarted).toBe(0);
      expect(result.inventory.milk).toBe(99);
      expect(result.inventory.cheese ?? 0).toBe(0);
    });

    it("bakes a Cake in the Oven from 2 Eggs, 1 Milk and 1 Flour: the inputs go in now and the Cake waits to be collected", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "oven", T0);
      await adjustStackAcresInventory(id, "eggs", 2);
      await adjustStackAcresInventory(id, "milk", 1);
      await adjustStackAcresInventory(id, "flour", 1);
      const before = await balance(token);

      const result = await processRecipe(id, "cake", T0);

      expect(result.produced).toBeNull();
      const ms = RECIPE_CATALOGUE.cake.processingMs;
      expect(result.readyAt).toBe(new Date(T0.getTime() + ms).toISOString());
      const running = await readStackAcres(token, T0);
      expect(running.inventory).toMatchObject({ eggs: 0, milk: 0, flour: 0 });
      expect(running.inventory.cake ?? 0).toBe(0);
      expect(running.machines[0]).toMatchObject({ status: "working", recipeId: "cake", unitsProcessing: 1 });

      const early = await workStackAcres(token, new Date(T0.getTime() + ms - 1));
      expect(early.inventory.cake ?? 0).toBe(0);
      const done = await workStackAcres(token, new Date(T0.getTime() + ms));
      expect(done.inventory.cake).toBe(1);
      expect(done.machines[0].status).toBe("idle");
      expect(await balance(token)).toBe(before);
    });

    it("refuses a Cake at the Dairy now that it is baked in the Oven", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "dairy", T0);
      await adjustStackAcresInventory(id, "eggs", 2);
      await adjustStackAcresInventory(id, "milk", 1);
      await adjustStackAcresInventory(id, "flour", 1);
      await expect(processRecipe(id, "cake", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    });

    it("never starts the Oven from the worker pass, so flour is only spent when asked", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "oven", T0);
      await adjustStackAcresInventory(id, "flour", 9);
      const result = await workStackAcres(token, T0);
      expect(result.work.machinesStarted).toBe(0);
      expect(result.inventory.flour).toBe(9);
    });

    it("bakes a stack of Biscuits in one run: the wait is N batches and it pays N trays", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "oven", T0);
      await adjustStackAcresInventory(id, "flour", 7);
      await adjustStackAcresInventory(id, "eggs", 3);

      await processRecipe(id, "biscuits", T0, 3);

      const ms = RECIPE_CATALOGUE.biscuits.processingMs * 3;
      const running = await readStackAcres(token, T0);
      expect(running.inventory).toMatchObject({ flour: 1, eggs: 0 });
      expect(running.machines[0].unitsProcessing).toBe(12);
      const done = await workStackAcres(token, new Date(T0.getTime() + ms));
      expect(done.inventory.biscuits).toBe(12);
    });

    it("refuses an Oven run on a running Oven and keeps the second batch's inputs", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "oven", T0);
      await adjustStackAcresInventory(id, "flour", 5);
      await processRecipe(id, "bread", T0);
      await expect(processRecipe(id, "bread", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
      const view = await readStackAcres(token, T0);
      expect(view.inventory.flour).toBe(4);
    });

    it("refuses a Cake short of any one input and changes nothing", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "oven", T0);
      await adjustStackAcresInventory(id, "eggs", 2);
      await adjustStackAcresInventory(id, "milk", 1);

      // No flour at all.
      await expect(processRecipe(id, "cake", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
      let view = await readStackAcres(token, T0);
      expect(view.inventory).toMatchObject({ eggs: 2, milk: 1 });
      expect(view.inventory.cake ?? 0).toBe(0);

      // Flour on hand, one egg short.
      await adjustStackAcresInventory(id, "flour", 1);
      await adjustStackAcresInventory(id, "eggs", -1);
      await expect(processRecipe(id, "cake", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
      view = await readStackAcres(token, T0);
      expect(view.inventory).toMatchObject({ eggs: 1, milk: 1, flour: 1 });
      expect(view.inventory.cake ?? 0).toBe(0);
    });
  });

  describe("the whole loop", () => {
    it("fills a supply order from a farm with a Mill and is paid once", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "mill", T0);

      const opened = await requestStackAcresContract(token, T0);
      const contract = opened.contract!;
      await adjustStackAcresInventory(id, contract.item, contract.quantity);

      const before = await balance(token);
      const result = await fulfillStackAcresTownContract(token, T0);
      expect(await balance(token)).toBe(before + contract.goldReward);
      expect(result.contract).toBeNull();
    });
  });
});

/**
 * Hidden secrets: three small discovery spots, and the one collectible they
 * can turn up. NONE OF THIS MOVES GOLD -- the currency-wall block above
 * already holds the call-site count that proves it; these tests hold the
 * behavioural half.
 */
describe("hidden secrets", () => {
  const ZONE = HIDDEN_ZONES[0];
  const DICE = "lucky_poker_dice";

  it("moves no Gold at all, whatever it rolls", async () => {
    const { token, id } = await funded();
    const before = await balance(token);
    const roll = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      await tapStackAcresSecretZone(token, ZONE.id, T0);
    } finally {
      roll.mockRestore();
    }
    expect(await balance(token)).toBe(before);
    await adjustStackAcresSecretLedger(id, DICE, 1);
    await donateStackAcresSecretItem(token, DICE, T0);
    expect(await balance(token)).toBe(before);
  });

  describe("tapStackAcresSecretZone", () => {
    it("refuses a name that is not a real zone", async () => {
      const { token } = await funded();
      await expect(tapStackAcresSecretZone(token, "not-a-zone", T0)).rejects.toBeInstanceOf(
        StackAcresRequestError,
      );
    });

    it("finds the item on a hit and credits it once", async () => {
      const { token, id } = await funded();
      const roll = vi.spyOn(Math, "random").mockReturnValue(0);
      let result;
      try {
        result = await tapStackAcresSecretZone(token, ZONE.id, T0);
      } finally {
        roll.mockRestore();
      }
      expect(result.discovery).toBe(DICE);
      expect(await readStackAcresSecretLedgerQty(id, DICE)).toBe(1);
    });

    it("rolls once a day however many taps arrive at the same moment", async () => {
      const { token, id } = await funded();
      const roll = vi.spyOn(Math, "random").mockReturnValue(0);
      try {
        await Promise.all(Array.from({ length: 10 }, () => tapStackAcresSecretZone(token, ZONE.id, T0)));
      } finally {
        roll.mockRestore();
      }
      expect(await readStackAcresSecretLedgerQty(id, DICE)).toBe(1);
    });

    it("finds nothing on a miss", async () => {
      const { token, id } = await funded();
      const roll = vi.spyOn(Math, "random").mockReturnValue(0.999);
      let result;
      try {
        result = await tapStackAcresSecretZone(token, ZONE.id, T0);
      } finally {
        roll.mockRestore();
      }
      expect(result.discovery).toBeNull();
      expect(await readStackAcresSecretLedgerQty(id, DICE)).toBe(0);
    });

    it("marks the attempt before rolling, refusing a second roll the same UTC day even at guaranteed odds", async () => {
      const { token, id } = await funded();
      const miss = vi.spyOn(Math, "random").mockReturnValue(0.999);
      try {
        await tapStackAcresSecretZone(token, ZONE.id, T0);
      } finally {
        miss.mockRestore();
      }
      const day = stackacresExchangeDay(T0);
      expect(await readStackAcresSecretLedgerQty(id, secretZoneAttemptKey(ZONE.id, day))).toBe(1);

      const guaranteed = vi.spyOn(Math, "random").mockReturnValue(0);
      let second;
      try {
        second = await tapStackAcresSecretZone(token, ZONE.id, T0);
      } finally {
        guaranteed.mockRestore();
      }
      expect(second.discovery).toBeNull();
      expect(await readStackAcresSecretLedgerQty(id, DICE)).toBe(0);
    });

    it("rolls again on the next UTC day", async () => {
      const { token, id } = await funded();
      const miss = vi.spyOn(Math, "random").mockReturnValue(0.999);
      try {
        await tapStackAcresSecretZone(token, ZONE.id, T0);
      } finally {
        miss.mockRestore();
      }
      const tomorrow = new Date(T0.getTime() + 24 * 60 * 60 * 1000);
      const hit = vi.spyOn(Math, "random").mockReturnValue(0);
      let result;
      try {
        result = await tapStackAcresSecretZone(token, ZONE.id, tomorrow);
      } finally {
        hit.mockRestore();
      }
      expect(result.discovery).toBe(DICE);
      expect(await readStackAcresSecretLedgerQty(id, DICE)).toBe(1);
    });
  });

  describe("donateStackAcresSecretItem", () => {
    it("refuses with nothing held", async () => {
      const { token } = await funded();
      await expect(donateStackAcresSecretItem(token, DICE, T0)).rejects.toBeInstanceOf(
        StackAcresRequestError,
      );
    });

    it("spends the item and marks it donated", async () => {
      const { token, id } = await funded();
      await adjustStackAcresSecretLedger(id, DICE, 1);
      await donateStackAcresSecretItem(token, DICE, T0);
      expect(await readStackAcresSecretLedgerQty(id, DICE)).toBe(0);
      expect(await readStackAcresMuseum(id)).toContain(DICE);
    });

    it("refunds the item if recording the donation throws", async () => {
      const { token, id } = await funded();
      await adjustStackAcresSecretLedger(id, DICE, 1);
      vi.mocked(markStackAcresDonated).mockRejectedValueOnce(new Error("db down"));
      await expect(donateStackAcresSecretItem(token, DICE, T0)).rejects.toThrow("db down");
      expect(await readStackAcresSecretLedgerQty(id, DICE)).toBe(1);
    });
  });

  describe("consumeStackAcresSecretItem", () => {
    it("refuses with nothing held", async () => {
      const { token } = await funded();
      await expect(consumeStackAcresSecretItem(token, DICE, T0)).rejects.toBeInstanceOf(
        StackAcresRequestError,
      );
    });

    it("arms a boost and spends the item", async () => {
      const { token, id } = await funded();
      await adjustStackAcresSecretLedger(id, DICE, 1);
      const result = await consumeStackAcresSecretItem(token, DICE, T0);
      expect(result.secrets.boostArmed).toBe(true);
      expect(await readStackAcresSecretLedgerQty(id, DICE)).toBe(0);
    });

    it("refuses a second dice while one is already armed, spending nothing", async () => {
      const { token, id } = await funded();
      await adjustStackAcresSecretLedger(id, DICE, 2);
      await consumeStackAcresSecretItem(token, DICE, T0);
      await expect(consumeStackAcresSecretItem(token, DICE, T0)).rejects.toBeInstanceOf(
        StackAcresRequestError,
      );
      expect(await readStackAcresSecretLedgerQty(id, DICE)).toBe(1);
      expect(await readStackAcresSecretLedgerQty(id, STACKACRES_DICE_BOOST_ARMED_KEY)).toBe(1);
    });
  });

  describe("tradeStackAcresSecretItemToRay", () => {
    it("refuses with nothing held", async () => {
      const { token } = await funded();
      await expect(tradeStackAcresSecretItemToRay(token, DICE, T0)).rejects.toBeInstanceOf(
        StackAcresRequestError,
      );
    });

    it("refuses when there is nothing owed today (the default fixture pre-pays it), spending nothing", async () => {
      const { token, id } = await funded();
      await adjustStackAcresSecretLedger(id, DICE, 1);
      await expect(tradeStackAcresSecretItemToRay(token, DICE, T0)).rejects.toBeInstanceOf(
        StackAcresRequestError,
      );
      expect(await readStackAcresSecretLedgerQty(id, DICE)).toBe(1);
    });

    it("wipes today's owed Land Maintenance and spends the item", async () => {
      // Sheep and cattle land is not charged, so the Crop Fields are what
      // put a modest bill on this farm for one dice to wipe.
      const { token, id } = await funded(500_000, {
        settled: false,
        cropFieldsUnlocked: true,
      });
      await adjustStackAcresSecretLedger(id, DICE, 1);
      const day = stackacresExchangeDay(T0);
      const before = await readStackAcres(token, T0);
      expect(before.upkeep.due).toBeGreaterThan(0);

      await tradeStackAcresSecretItemToRay(token, DICE, T0);

      expect(await readStackAcresSecretLedgerQty(id, DICE)).toBe(0);
      const after = await readStackAcres(token, T0);
      expect(after.upkeep.due).toBe(0);
      expect(await readStackAcresUpkeep(id, day)).toBe(before.upkeep.fee);
    });

    it("refunds the item on a lost race against another tab settling the same bill", async () => {
      const { token, id } = await funded(500_000, { settled: false });
      await adjustStackAcresSecretLedger(id, DICE, 1);
      vi.mocked(raiseStackAcresUpkeep).mockResolvedValueOnce(false);

      await expect(tradeStackAcresSecretItemToRay(token, DICE, T0)).rejects.toBeInstanceOf(
        StackAcresRequestError,
      );
      expect(await readStackAcresSecretLedgerQty(id, DICE)).toBe(1);
    });
  });

  describe("the equipment ladder reads the armed dice boost", () => {
    it("crits at the Trowel's own base chance (0) plus the dice bonus, once armed", async () => {
      const { token, id } = await funded(5_000_000);
      const bought = await buyStackAcresStock(token, { stock: "hen" }, T0);
      const unitId = unitOf(bought, "hen").id;
      await adjustStackAcresSecretLedger(id, DICE, 1);
      await consumeStackAcresSecretItem(token, DICE, T0);

      const roll = vi.spyOn(Math, "random").mockReturnValue(STACKACRES_DICE_CRIT_BONUS - 0.001);
      let result;
      try {
        result = await collectOne(token, unitId, HEN_READY);
      } finally {
        roll.mockRestore();
      }

      expect(result.harvest.crit).toBe(true);
    });

    it("never crits at that same roll without an armed boost -- the Trowel alone is unaffected", async () => {
      const { token } = await funded(5_000_000);
      const bought = await buyStackAcresStock(token, { stock: "hen" }, T0);
      const unitId = unitOf(bought, "hen").id;

      const roll = vi.spyOn(Math, "random").mockReturnValue(STACKACRES_DICE_CRIT_BONUS - 0.001);
      let result;
      try {
        result = await collectOne(token, unitId, HEN_READY);
      } finally {
        roll.mockRestore();
      }

      expect(result.harvest.crit).toBe(false);
    });

    it("disarms after the harvest whether or not it actually crit", async () => {
      const { token, id } = await funded(5_000_000);
      const bought = await buyStackAcresStock(token, { stock: "hen" }, T0);
      const unitId = unitOf(bought, "hen").id;
      await adjustStackAcresSecretLedger(id, DICE, 1);
      await consumeStackAcresSecretItem(token, DICE, T0);

      const roll = vi.spyOn(Math, "random").mockReturnValue(0.999);
      let result;
      try {
        result = await collectOne(token, unitId, HEN_READY);
      } finally {
        roll.mockRestore();
      }

      expect(result.harvest.crit).toBe(false);
      expect(await readStackAcresSecretLedgerQty(id, STACKACRES_DICE_BOOST_ARMED_KEY)).toBe(0);
    });
  });
});

describe("sellStackAcresItem", () => {
  const EGG = itemSellPrice("eggs");

  it("takes the goods off the shelf, then credits their Gold once", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "eggs", 10);
    const before = await balance(token);

    const result = await sellStackAcresItem(token, { buyer: "general-store", item: "eggs", quantity: 4, key: crypto.randomUUID() }, T0);

    expect(result.sold).toEqual({ item: "eggs", quantity: 4, gold: EGG * 4, net: EGG * 4 });
    expect(result.inventory.eggs).toBe(6);
    expect(await balance(token)).toBe(before + EGG * 4);
  });

  it("settles the regional tomato quote once even if a retry crosses a growing day", async () => {
    const { marketQuote } = await import("@/lib/stackacres/regional-supply");
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "tomato", 4);
    const before = await balance(token);
    const request = { buyer: "general-store", item: "tomato", quantity: 4, key: crypto.randomUUID() };
    const quote = marketQuote(id, "tomato", growDayAt(T0.getTime(), 0));
    const first = await sellStackAcresItem(token, request, T0);
    const retry = await sellStackAcresItem(token, request, new Date(T0.getTime() + STACKACRES_DAY_MS));
    expect(first.sold.gold).toBe(quote.price * 4);
    expect(retry.sold).toEqual(first.sold);
    expect(await balance(token)).toBe(before + first.sold.net);
  });

  it("sells a crafted good and raw wheat at their own prices", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "cake", 1);
    await adjustStackAcresInventory(id, "wheat", 3);
    const cake = await sellStackAcresItem(token, { buyer: "general-store", item: "cake", quantity: 1, key: crypto.randomUUID() }, T0);
    expect(cake.sold.gold).toBe(machineItemSellPrice("cake"));
    const wheat = await sellStackAcresItem(token, { buyer: "grain-elevator", item: "wheat", quantity: 3, key: crypto.randomUUID() }, T0);
    expect(wheat.sold.gold).toBe(machineItemSellPrice("wheat") * 3);
  });

  it("keeps Straw as a farm material instead of allowing a zero-value sale", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "straw", 3);
    const before = await balance(token);

    await expect(
      sellStackAcresItem(token, { buyer: "general-store", item: "straw", quantity: 1, key: crypto.randomUUID() }, T0),
    ).rejects.toMatchObject({ status: 400, message: expect.stringContaining("farm material") });

    expect(await balance(token)).toBe(before);
    expect((await readStackAcres(token, T0)).inventory.straw).toBe(1003);
  });

  it("refuses more than is held, and moves no Gold and no goods", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "eggs", 2);
    const before = await balance(token);

    await expect(sellStackAcresItem(token, { buyer: "general-store", item: "eggs", quantity: 3, key: crypto.randomUUID() }, T0)).rejects.toMatchObject({
      status: 409,
    });

    expect(await balance(token)).toBe(before);
    expect((await readStackAcres(token, T0)).inventory.eggs).toBe(2);
  });

  it("refuses an item the named buyer does not take, and moves no Gold and no goods", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "eggs", 4);
    await adjustStackAcresInventory(id, "wheat", 4);
    const before = await balance(token);

    await expect(
      sellStackAcresItem(token, { buyer: "grain-elevator", item: "eggs", quantity: 4, key: crypto.randomUUID() }, T0),
    ).rejects.toMatchObject({ status: 400, message: expect.stringContaining("Iris") });
    await expect(
      sellStackAcresItem(token, { buyer: "general-store", item: "wheat", quantity: 4, key: crypto.randomUUID() }, T0),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      sellStackAcresItem(token, { buyer: "sale-barn", item: "eggs", quantity: 1, key: crypto.randomUUID() }, T0),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      sellStackAcresItem(token, { buyer: "ray", item: "eggs", quantity: 1, key: crypto.randomUUID() }, T0),
    ).rejects.toMatchObject({ status: 400 });

    expect(await balance(token)).toBe(before);
    const after = (await readStackAcres(token, T0)).inventory;
    expect(after.eggs).toBe(4);
    expect(after.wheat).toBe(4);
  });

  it("pays the right buyer exactly once, even when the same sale is sent twice at once", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "wheat", 5);
    const before = await balance(token);
    const price = machineItemSellPrice("wheat") * 5;

    const results = await Promise.allSettled([
      sellStackAcresItem(token, { buyer: "grain-elevator", item: "wheat", quantity: 5, key: crypto.randomUUID() }, T0),
      sellStackAcresItem(token, { buyer: "grain-elevator", item: "wheat", quantity: 5, key: crypto.randomUUID() }, T0),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await balance(token)).toBe(before + price);
    expect((await readStackAcres(token, T0)).inventory.wheat ?? 0).toBe(0);
  });

  it("pays once and answers both when a retry overlaps the first attempt", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "wheat", 10);
    const before = await balance(token);
    const sale = { buyer: "grain-elevator", item: "wheat", quantity: 5, key: "one-press" };

    const [first, second] = await Promise.all([sellStackAcresItem(token, sale, T0), sellStackAcresItem(token, sale, T0)]);

    expect(second.sold).toEqual(first.sold);
    expect(await balance(token)).toBe(before + machineItemSellPrice("wheat") * 5);
    expect((await readStackAcres(token, T0)).inventory.wheat).toBe(5);
  });

  it("refuses an unknown item or a quantity that is not a positive whole number", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "eggs", 5);
    const before = await balance(token);
    await expect(sellStackAcresItem(token, { buyer: "general-store", item: "diamonds", quantity: 1, key: crypto.randomUUID() }, T0)).rejects.toMatchObject({
      status: 400,
    });
    await expect(sellStackAcresItem(token, { buyer: "general-store", item: "eggs", quantity: 0, key: crypto.randomUUID() }, T0)).rejects.toMatchObject({
      status: 400,
    });
    await expect(sellStackAcresItem(token, { buyer: "general-store", item: "eggs", quantity: 1.5, key: crypto.randomUUID() }, T0)).rejects.toMatchObject({
      status: 400,
    });
    expect(await balance(token)).toBe(before);
    expect((await readStackAcres(token, T0)).inventory.eggs).toBe(5);
  });
});

/**
 * The hangar's unlock gate: every one of the farm's permanent milestone
 * flags earned (lib/stackacres/shop-locks.ts), the drop-in replacement for
 * the old museum-donation gate this feature used to use. `funded()`'s
 * defaults (every sector cleared, Crop Fields unlocked) already earn three
 * of the five flags on their own; this tops a funded farm up to every one
 * of them so a test can ask for the fully-unlocked case without hand-rolling
 * the whole ladder itself.
 */
async function earnEveryMilestone(id: string): Promise<void> {
  await adjustStackAcresInfluence(id, 1);
  // buildStackAcresGreenhouseRow debits the build cost itself (20 Flour, 12
  // Cloth) rather than taking it on faith, so it needs stock on hand first.
  await adjustStackAcresInventory(id, "flour", 20);
  await adjustStackAcresInventory(id, "cloth", 12);
  await buildStackAcresGreenhouseRow(id, { tx: 40, ty: 20 });
}

describe("Chapter 1: the bread basket", () => {
  const henHungryAt = new Date(T0.getTime() + (HEN.hungerMs ?? 0) + 1000);
  const fedAt = new Date(henHungryAt.getTime() + 60_000);
  const hensOf = async (id: string) => (await listStackAcresUnits(id)).filter((unit) => unit.stock === "hen");

  it("feeds hens from the Feed Sack first, and from the wheat only once it is empty", async () => {
    const { token, id } = await funded();
    await stockStackAcres(token, { stock: "hen" }, T0);
    await stockStackAcres(token, { stock: "hen" }, T0);
    await adjustStackAcresInventory(id, "wheat", 2);
    await adjustStackAcresFeed(id, 1);

    await feedStackAcresPen(token, "henhaven", fedAt);

    for (const hen of await hensOf(id)) expect(hen.lastFedAt).toBe(fedAt.toISOString());
    // One hen ate from the sack, the other ate the wheat.
    expect(await readStackAcresFeed(id)).toBe(0);
    expect((await readStackAcresInventory(id)).wheat).toBe(1);
  });

  it("spends the same serving the browser predicted when a hen has both a sack and wheat", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    await adjustStackAcresInventory(id, "wheat", 4);
    await adjustStackAcresFeed(id, 6);
    const guess = planServings(["hen"], { wheat: 4 }, 6);

    await feedStackAcres(token, unitOf(view, "hen").id, fedAt);

    expect(await readStackAcresFeed(id)).toBe(6 - guess.feedUsed);
    expect((await readStackAcresInventory(id)).wheat).toBe(4 - (guess.shelfUsed.wheat ?? 0));
    expect(guess.feedUsed).toBe(1);
  });

  it("feeds a single hen with wheat when there is no sack", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    await adjustStackAcresInventory(id, "wheat", 2);
    const feedBefore = await readStackAcresFeed(id);

    await feedStackAcres(token, unitOf(view, "hen").id, fedAt);

    expect((await readStackAcresInventory(id)).wheat).toBe(1);
    expect(await readStackAcresFeed(id)).toBe(feedBefore);
  });

  it("builds the Oven for 500 Gold and bakes 1 Flour into 1 Bread on a short timer", async () => {
    const { token, id } = await funded();
    const before = await balance(token);
    const view = await placeStackAcresMachine(token, "oven", T0);
    expect(MACHINE_CATALOGUE.oven.placeCost).toBe(500);
    expect(await balance(token)).toBe(before - 500);
    expect(view.machines.find((machine) => machine.kind === "oven")).toMatchObject({ status: "idle" });

    await adjustStackAcresInventory(id, "flour", 2);
    const baked = await processStackAcresRecipeAction(token, "bread", T0);
    expect(baked.processed.produced).toBeNull();
    expect(baked.inventory.flour).toBe(1);
    expect(baked.inventory.bread ?? 0).toBe(0);
    const done = await workStackAcres(token, new Date(T0.getTime() + RECIPE_CATALOGUE.bread.processingMs));
    expect(done.inventory.bread).toBe(2);
  });

  it("marks bread as made on the first loaf collected, not on building or baking", async () => {
    const { token, id } = await funded();
    await placeStackAcresMachine(token, "mill", T0);
    const built = await placeStackAcresMachine(token, "oven", T0);
    expect(built.made).toEqual([]);
    await adjustStackAcresInventory(id, "flour", 2);
    expect((await processStackAcresRecipeAction(token, "bread", T0)).made).toEqual([]);

    const baked = new Date(T0.getTime() + RECIPE_CATALOGUE.bread.processingMs);
    const first = await workStackAcres(token, baked);
    expect(first.work.goal).toBe("bread");
    expect(first.made).toEqual(["bread"]);

    await processStackAcresRecipeAction(token, "bread", baked);
    const second = await workStackAcres(token, new Date(baked.getTime() + RECIPE_CATALOGUE.bread.processingMs));
    expect(second.work.goal).toBeUndefined();
    expect(second.made).toEqual(["bread"]);
  });

  it("marks stew as made when the first one is cooked", async () => {
    const { token, id } = await funded();
    expect((await placeStackAcresMachine(token, "stew_pot", T0)).made).toEqual([]);
    for (const input of RECIPE_CATALOGUE.stew.inputs) await adjustStackAcresInventory(id, input.item, input.quantity * 2);
    const first = await processStackAcresRecipeAction(token, "stew", T0);
    expect(first.processed.goal).toBe("stew");
    expect(first.made).toEqual(["stew"]);
    expect((await processStackAcresRecipeAction(token, "stew", T0)).processed.goal).toBeUndefined();
  });

  it("refunds the Oven's Gold when the machine write fails", async () => {
    const { token } = await funded();
    await placeStackAcresMachine(token, "oven", T0);
    const before = await balance(token);
    await expect(placeStackAcresMachine(token, "oven", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await balance(token)).toBe(before);
  });

  it("starts a new farm at full energy and never charges energy for farm work", async () => {
    const { token } = await funded();
    const view = await sowStackAcresWheat(token, T0);
    expect(view.energy.level).toBe(ENERGY_MAX);
  });

  it("eats Bread for 20 energy, debiting one from the shelf", async () => {
    const { token, id } = await funded();
    await writeStackAcresEnergy(id, 0, { level: 30, updatedAt: T0.toISOString() });
    await adjustStackAcresInventory(id, "bread", 2);

    const view = await eatStackAcresFoodAction(token, "bread", T0);

    expect(view.energy.level).toBe(50);
    expect(view.inventory.bread).toBe(1);
  });

  it("refuses to eat what is not food, what is not held, or at full energy", async () => {
    const { token, id } = await funded();
    await expect(eatStackAcresFoodAction(token, "flour", T0)).rejects.toMatchObject({ status: 400 });
    await expect(eatStackAcresFoodAction(token, "bread", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    await adjustStackAcresInventory(id, "cake", 1);
    // Full at 100: the cake stays on the shelf.
    await expect(eatStackAcresFoodAction(token, "cake", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect((await readStackAcresInventory(id)).cake).toBe(1);
  });

  it("a Lounge snack lifts energy on the spot and never lands in the pack", async () => {
    const { token, id } = await funded();
    await writeStackAcresEnergy(id, 0, { level: 30, updatedAt: T0.toISOString() });
    const before = await balance(token);

    const view = await buyStackAcresLoungeRefreshment(token, "cake", T0);

    expect(view.energy.level).toBe(55);
    expect(await balance(token)).toBe(before - 24);
    expect((await readStackAcresInventory(id)).cake ?? 0).toBe(0);
  });

  it("refuses a Lounge snack at full energy before taking any Gold", async () => {
    const { token } = await funded();
    const before = await balance(token);
    await expect(buyStackAcresLoungeRefreshment(token, "cake", T0)).rejects.toMatchObject({ status: 409 });
    expect(await balance(token)).toBe(before);
    await expect(buyStackAcresLoungeRefreshment(token, "salad", T0)).rejects.toMatchObject({ status: 400 });
  });

  it("sells the Lounge once, for its price, and refuses a second sale", async () => {
    const { token } = await funded();
    const before = await balance(token);

    const view = await buyStackAcresLounge(token, T0);

    expect(view.lounge.owned).toBe(true);
    expect(await balance(token)).toBe(before - LOUNGE_PRICE);
    await expect(buyStackAcresLounge(token, T0)).rejects.toMatchObject({ status: 409 });
    expect(await balance(token)).toBe(before - LOUNGE_PRICE);
  });

  it("refuses to sell the Lounge to someone who can't pay", async () => {
    const { token } = await funded(100);
    await expect(buyStackAcresLounge(token, T0)).rejects.toMatchObject({ status: 400 });
    expect(await balance(token)).toBe(100);
    expect((await readStackAcres(token, T0)).lounge.owned).toBe(false);
  });

  it("takes no meals for a Lounge that isn't owned", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "bread", 3);
    await expect(stockStackAcresLounge(token, { item: "bread", quantity: 3 }, T0)).rejects.toMatchObject({ status: 404 });
    expect((await readStackAcresInventory(id)).bread).toBe(3);
  });

  it("stocks the kitchen from the pack, and only with meals the kitchen serves", async () => {
    const { token, id } = await funded();
    await buyStackAcresLounge(token, T0);
    await adjustStackAcresInventory(id, "bread", 3);
    await adjustStackAcresInventory(id, "flour", 3);

    const view = await stockStackAcresLounge(token, { item: "bread", quantity: 2 }, T0);

    expect(view.lounge.stock.bread).toBe(2);
    expect(view.inventory.bread).toBe(1);
    await expect(stockStackAcresLounge(token, { item: "flour", quantity: 1 }, T0)).rejects.toMatchObject({ status: 400 });
    await expect(stockStackAcresLounge(token, { item: "bread", quantity: 5 }, T0)).rejects.toMatchObject({ status: 400 });
    expect((await readStackAcresInventory(id)).bread).toBe(1);
  });

  it("serves from the kitchen over time and pays the till once", async () => {
    const { token, id } = await funded();
    await buyStackAcresLounge(token, T0);
    await adjustStackAcresInventory(id, "bread", 4);
    await stockStackAcresLounge(token, { item: "bread", quantity: 4 }, T0);
    const later = new Date(T0.getTime() + 3 * 3_600_000);
    const before = await balance(token);

    await expect(collectStackAcresLoungeTill(token, T0)).rejects.toMatchObject({ status: 409 });
    const paid = await collectStackAcresLoungeTill(token, later);

    expect(paid.loungePaid).toBe(4 * 16);
    expect(await balance(token)).toBe(before + 4 * 16);
    expect(paid.lounge.stock.bread ?? 0).toBe(0);
    await expect(collectStackAcresLoungeTill(token, later)).rejects.toMatchObject({ status: 409 });
    expect(await balance(token)).toBe(before + 4 * 16);
  });

  it("serves and pays when a Lounge goes unstocked for more than a day after purchase", async () => {
    const { token, id } = await funded();
    await buyStackAcresLounge(token, T0);
    await adjustStackAcresInventory(id, "bread", 2);
    const delivery = new Date(T0.getTime() + 25 * 3_600_000);
    const stocked = await stockStackAcresLounge(token, { item: "bread", quantity: 2 }, delivery);
    expect(stocked.lounge.till).toMatchObject({ full: false, pay: 0 });

    const paid = await collectStackAcresLoungeTill(token, new Date(delivery.getTime() + 3_600_000));
    expect(paid.loungePaid).toBe(32);
    expect(paid.lounge.stock).toEqual({});
  });

  it("spends 5 energy per landed cast and refuses a tired one with nothing credited", async () => {
    const { token, id } = await funded();
    const caught = await catchStackAcresFish(token, false, 0.5, T0);
    expect(caught.energy.level).toBe(ENERGY_MAX - FISHING_CAST_ENERGY);

    await writeStackAcresEnergy(id, (await readStackAcresEnergy(id))!.version, {
      level: FISHING_CAST_ENERGY - 1,
      updatedAt: T0.toISOString(),
    });
    const shelfBefore = await readStackAcresInventory(id);
    await expect(catchStackAcresFish(token, false, 0.5, T0)).rejects.toThrow(TOO_TIRED_TO_FISH);
    expect(await readStackAcresInventory(id)).toEqual(shelfBefore);
  });

  it("keeps a sale whose payment fails, and pays it when the same key comes again", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "eggs", 5);
    const before = await balance(token);
    const sale = { buyer: "general-store", item: "eggs", quantity: 5, key: "lost-payment" };
    const credit = vi.spyOn(profileStore, "creditGoldByProfileLedgered").mockRejectedValueOnce(new Error("db down"));
    try {
      await expect(sellStackAcresItem(token, sale, T0)).rejects.toMatchObject({ status: 503 });
      expect(await balance(token)).toBe(before);
      const { sold } = await sellStackAcresItem(token, sale, T0);
      expect(await balance(token)).toBe(before + sold.net);
      expect(new Set(credit.mock.calls.map((call) => call[2])).size).toBe(1);
      expect((await readStackAcres(token, T0)).inventory.eggs ?? 0).toBe(0);
    } finally {
      credit.mockRestore();
    }
  });

  it("sells wheat seed from the start, with no building needed", async () => {
    const { token, id } = await funded();
    const before = await balance(token);
    const seedsBefore = (await readStackAcresSeedStock(id)).wheat ?? 0;
    await buyStackAcresSeed(token, { crop: "wheat", quantity: 2 }, T0);
    expect(await balance(token)).toBe(before - 6);
    expect((await readStackAcresSeedStock(id)).wheat).toBe(seedsBefore + 2);
  });
});

describe("Chapter 2: the kitchen garden", () => {
  it("builds the Stew Pot for 1,500 Gold and cooks 2 Potato, 2 Carrot and 1 Onion into 1 Stew", async () => {
    const { token, id } = await funded();
    const before = await balance(token);
    const view = await placeStackAcresMachine(token, "stew_pot", T0);
    expect(MACHINE_CATALOGUE.stew_pot.placeCost).toBe(1_500);
    expect(await balance(token)).toBe(before - 1_500);
    expect(view.machines.find((machine) => machine.kind === "stew_pot")).toMatchObject({ status: "idle" });

    await adjustStackAcresInventory(id, "potato", 3);
    await adjustStackAcresInventory(id, "carrot", 2);
    await adjustStackAcresInventory(id, "onion", 1);
    const cooked = await processStackAcresRecipeAction(token, "stew", T0);
    expect(cooked.processed.produced).toEqual({ item: "stew", quantity: 1 });
    expect(cooked.inventory.potato).toBe(1);
    expect(cooked.inventory.carrot ?? 0).toBe(0);
    expect(cooked.inventory.onion ?? 0).toBe(0);
    expect(cooked.inventory.stew).toBe(1);
  });

  it("refuses Stew with an ingredient short and takes nothing", async () => {
    const { token, id } = await funded();
    await placeStackAcresMachine(token, "stew_pot", T0);
    await adjustStackAcresInventory(id, "potato", 2);
    await adjustStackAcresInventory(id, "carrot", 2);
    const shelfBefore = await readStackAcresInventory(id);
    await expect(processStackAcresRecipeAction(token, "stew", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await readStackAcresInventory(id)).toEqual(shelfBefore);
  });

  it("refunds the Stew Pot's Gold when the machine write fails", async () => {
    const { token } = await funded();
    await placeStackAcresMachine(token, "stew_pot", T0);
    const before = await balance(token);
    await expect(placeStackAcresMachine(token, "stew_pot", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await balance(token)).toBe(before);
  });

  it("eats Stew for 50 energy, capped at 100", async () => {
    const { token, id } = await funded();
    await writeStackAcresEnergy(id, 0, { level: 30, updatedAt: T0.toISOString() });
    await adjustStackAcresInventory(id, "stew", 2);

    const first = await eatStackAcresFoodAction(token, "stew", T0);
    expect(first.energy.level).toBe(80);
    expect(first.inventory.stew).toBe(1);

    const second = await eatStackAcresFoodAction(token, "stew", T0);
    expect(second.energy.level).toBe(ENERGY_MAX);
    expect(second.inventory.stew ?? 0).toBe(0);
  });
});

describe("Chapter 3: greens for the table and the coop", () => {
  const henHungryAt = new Date(T0.getTime() + (HEN.hungerMs ?? 0) + 1000);
  const fedAt = new Date(henHungryAt.getTime() + 60_000);
  const hensOf = async (id: string) => (await listStackAcresUnits(id)).filter((unit) => unit.stock === "hen");

  it("builds the Kitchen Counter for 800 Gold and tosses 2 Lettuce, 1 Spinach and 1 Radish into 1 Salad", async () => {
    const { token, id } = await funded();
    const before = await balance(token);
    const view = await placeStackAcresMachine(token, "counter", T0);
    expect(await balance(token)).toBe(before - 800);
    expect(view.machines.find((machine) => machine.kind === "counter")).toMatchObject({ status: "idle" });

    await adjustStackAcresInventory(id, "lettuce", 2);
    await adjustStackAcresInventory(id, "spinach", 1);
    await adjustStackAcresInventory(id, "radish", 2);
    const tossed = await processStackAcresRecipeAction(token, "salad", T0);
    expect(tossed.processed.produced).toEqual({ item: "salad", quantity: 1 });
    expect(tossed.inventory.lettuce ?? 0).toBe(0);
    expect(tossed.inventory.spinach ?? 0).toBe(0);
    expect(tossed.inventory.radish).toBe(1);
    expect(tossed.inventory.salad).toBe(1);
  });

  it("refunds the Kitchen Counter's Gold when the machine write fails", async () => {
    const { token } = await funded();
    await placeStackAcresMachine(token, "counter", T0);
    const before = await balance(token);
    await expect(placeStackAcresMachine(token, "counter", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await balance(token)).toBe(before);
  });

  it("eats Salad for 15 energy", async () => {
    const { token, id } = await funded();
    await writeStackAcresEnergy(id, 0, { level: 30, updatedAt: T0.toISOString() });
    await adjustStackAcresInventory(id, "salad", 1);
    const view = await eatStackAcresFoodAction(token, "salad", T0);
    expect(view.energy.level).toBe(45);
    expect(view.inventory.salad ?? 0).toBe(0);
  });

  it("feeds a hen Spinach first and lays one more egg in that batch", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    const henId = unitOf(view, "hen").id;
    await adjustStackAcresInventory(id, "spinach", 2);
    await adjustStackAcresInventory(id, "wheat", 1);

    const fed = await feedStackAcres(token, henId, fedAt);
    expect(fed.fed).toEqual({ toast: "Fed spinach: +1 egg!" });
    const shelf = await readStackAcresInventory(id);
    expect(shelf.spinach).toBe(1);
    expect(shelf.wheat).toBe(1);

    const [hen] = await hensOf(id);
    expect(hen.feedBonus).toBe(1);
    expect(hen.yieldQuantity).toBe(STACKACRES_YIELDS.hen.quantity);

    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      await collectOne(token, henId, new Date(hen.readyAt));
    } finally {
      random.mockRestore();
    }
    expect((await readStackAcresInventory(id)).eggs).toBe(STACKACRES_YIELDS.hen.quantity + 1);
  });

  it("feeds a pen off the shelf in order, Spinach's hen laying one more egg", async () => {
    const { token, id } = await funded();
    // Three hens is the coop's starting cap.
    for (let i = 0; i < 3; i += 1) await stockStackAcres(token, { stock: "hen" }, T0);
    await adjustStackAcresInventory(id, "cabbage", 2);
    await adjustStackAcresInventory(id, "wheat", 1);
    await adjustStackAcresInventory(id, "spinach", 1);
    await adjustStackAcresFeed(id, 1);

    const result = await feedStackAcresPen(token, "henhaven", fedAt);

    expect(result.fed).toEqual({ toast: "Fed spinach: +1 egg!" });
    // Spinach, then the sack, then the Wheat. The Cabbage is not touched.
    const shelf = await readStackAcresInventory(id);
    expect(shelf.spinach ?? 0).toBe(0);
    expect(shelf.wheat ?? 0).toBe(0);
    expect(shelf.cabbage).toBe(2);
    expect(await readStackAcresFeed(id)).toBe(0);
    const hens = await hensOf(id);
    for (const hen of hens) expect(hen.lastFedAt).toBe(fedAt.toISOString());
    expect(hens.map((hen) => hen.feedBonus).sort()).toEqual([0, 0, 1]);
  });

  it("eats Lettuce before Cabbage and says nothing extra for it", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    await adjustStackAcresInventory(id, "cabbage", 1);
    await adjustStackAcresInventory(id, "lettuce", 1);
    const fed = await feedStackAcres(token, unitOf(view, "hen").id, fedAt);
    expect(fed.fed).toBeUndefined();
    const shelf = await readStackAcresInventory(id);
    expect(shelf.lettuce ?? 0).toBe(0);
    expect(shelf.cabbage).toBe(1);
  });

  it("spends a Radish on a baited cast and lands from the baited odds", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "radish", 2);
    // 0.5 is a bluegill unbaited and a trout baited.
    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
    let caught: Awaited<ReturnType<typeof catchStackAcresFish>>;
    try {
      caught = await catchStackAcresFish(token, true, 0.5, T0);
    } finally {
      random.mockRestore();
    }
    expect(caught.fishCaught).toEqual({ species: "trout" });
    expect(caught.inventory.radish).toBe(1);
    expect(caught.energy.level).toBe(ENERGY_MAX - FISHING_CAST_ENERGY);
  });

  it("refuses a baited cast with no Radish and hands the energy back", async () => {
    const { token, id } = await funded();
    const shelfBefore = await readStackAcresInventory(id);
    await expect(catchStackAcresFish(token, true, 0.5, T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await readStackAcresInventory(id)).toEqual(shelfBefore);
    expect(energyAt(await readStackAcresEnergy(id), T0)).toBe(ENERGY_MAX);
  });

  it("refunds the Radish and the energy when the catch credit fails", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "radish", 1);
    vi.mocked(adjustStackAcresInventory).mockImplementation(async (profileId, item, delta) => {
      if (isFishSpecies(item)) throw new Error("shelf write failed");
      return REAL.adjustStackAcresInventory(profileId, item, delta);
    });
    await expect(catchStackAcresFish(token, true, 0.5, T0)).rejects.toThrow("shelf write failed");
    vi.mocked(adjustStackAcresInventory).mockImplementation(REAL.adjustStackAcresInventory);
    expect((await readStackAcresInventory(id)).radish).toBe(1);
    expect(energyAt(await readStackAcresEnergy(id), T0)).toBe(ENERGY_MAX);
  });
});

describe("Chapter 4a: feed crops and the first automation", () => {
  const HOUR = 60 * 60 * 1000;
  const cattleHungerMs = CATTLE.hungerMs ?? 0;
  const cattleOf = async (id: string) => (await listStackAcresUnits(id)).filter((unit) => unit.stock === "cattle");
  const withNoMuck = async <T>(run: () => Promise<T>): Promise<T> => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      return await run();
    } finally {
      random.mockRestore();
    }
  };

  it("mills 1 Corn into 4 Cattle Feed as a queued Mill run", async () => {
    const { token, id } = await funded();
    await placeStackAcresMachine(token, "mill", T0);
    await adjustStackAcresInventory(id, "corn", 1);
    const started = await processStackAcresRecipeAction(token, "cattle_feed", T0);
    expect(started.processed.produced).toBeNull();
    expect(started.inventory.corn ?? 0).toBe(0);

    const done = await workStackAcres(token, new Date(T0.getTime() + 20_000));
    expect(done.work.machinesCollected).toBe(1);
    expect(done.inventory.cattle_feed).toBe(4);
  });

  it("feeds cattle Cattle Feed before the Feed Sack", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "cattle" }, T0);
    await adjustStackAcresInventory(id, "cattle_feed", 1);
    await adjustStackAcresFeed(id, 1);
    const fedAt = new Date(T0.getTime() + cattleHungerMs + 1000);

    await feedStackAcres(token, unitOf(view, "cattle").id, fedAt);
    expect((await readStackAcresInventory(id)).cattle_feed ?? 0).toBe(0);
    expect(await readStackAcresFeed(id)).toBe(1);
  });

  it("feeds a cattle pen Cattle Feed first, then the Feed Sack", async () => {
    const { token, id } = await funded();
    await stockStackAcres(token, { stock: "cattle" }, T0);
    await stockStackAcres(token, { stock: "cattle" }, T0);
    await adjustStackAcresInventory(id, "cattle_feed", 1);
    await adjustStackAcresFeed(id, 3);
    const fedAt = new Date(T0.getTime() + cattleHungerMs + 1000);

    await feedStackAcresPen(token, "oxfields", fedAt);
    expect((await readStackAcresInventory(id)).cattle_feed ?? 0).toBe(0);
    expect(await readStackAcresFeed(id)).toBe(2);
    for (const unit of await cattleOf(id)) expect(unit.lastFedAt).toBe(fedAt.toISOString());
  });

  it("builds the Feed Silo for 12,000 Gold and refunds a second one", async () => {
    const { token } = await funded();
    const before = await balance(token);
    const view = await placeStackAcresMachine(token, "feed_silo", T0);
    expect(await balance(token)).toBe(before - 12_000);
    expect(view.machines.find((machine) => machine.kind === "feed_silo")).toMatchObject({
      status: "idle",
      autoFeedsLeft: 48,
    });
    await expect(placeStackAcresMachine(token, "feed_silo", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await balance(token)).toBe(before - 12_000);
  });

  it("feeds hungry cattle as of the moment they went hungry, losing no time", async () => {
    const { token, id } = await funded();
    await placeStackAcresMachine(token, "feed_silo", T0);
    await stockStackAcres(token, { stock: "cattle" }, T0);
    const [stocked] = await cattleOf(id);
    await adjustStackAcresInventory(id, "cattle_feed", 5);

    const worked = await workStackAcres(token, new Date(T0.getTime() + cattleHungerMs + 2 * HOUR));
    expect(worked.work.siloServings).toBe(1);
    const [fed] = await cattleOf(id);
    expect(fed.lastFedAt).toBe(new Date(T0.getTime() + cattleHungerMs).toISOString());
    expect(fed.readyAt).toBe(stocked.readyAt);
    expect(worked.inventory.cattle_feed).toBe(4);
    expect(worked.machines.find((machine) => machine.kind === "feed_silo")?.autoFeedsLeft).toBe(47);

    // Collected the moment the batch is due: the Silo covers the hunger at
    // 16h, then one serving once the batch is done, and nothing was lost.
    const readyAt = new Date(stocked.readyAt);
    const harvested = await withNoMuck(() => harvestStackAcres(token, { unitIds: [stocked.id] }, readyAt));
    expect(harvested.inventory.milk).toBe(STACKACRES_YIELDS.cattle.quantity);
    expect(harvested.inventory.cattle_feed).toBe(2);
  });

  it("stops at the daily cap and leaves the rest hungry", async () => {
    const { token, id } = await funded();
    await placeStackAcresMachine(token, "feed_silo", T0);
    await stockStackAcres(token, { stock: "cattle" }, T0);
    await stockStackAcres(token, { stock: "cattle" }, T0);
    await adjustStackAcresFeed(id, 10);
    const [silo] = (await listStackAcresMachines(id)).filter((machine) => machine.kind === "feed_silo");
    await writeStackAcresSiloFeeds(silo, "2026-08-31", 47);

    const at = new Date(T0.getTime() + cattleHungerMs + HOUR);
    const worked = await workStackAcres(token, at);
    expect(worked.work.siloServings).toBe(1);
    expect(await readStackAcresFeed(id)).toBe(9);
    expect(worked.units.filter((unit) => unit.stock === "cattle" && unit.state === "hungry")).toHaveLength(1);
    expect(worked.machines.find((machine) => machine.kind === "feed_silo")?.autoFeedsLeft).toBe(0);

    const again = await workStackAcres(token, new Date(at.getTime() + 1000));
    expect(again.work.siloServings).toBe(0);
  });

  it("never spends Spinach, so the extra egg stays a hand-feeding reward", async () => {
    const { token, id } = await funded();
    await placeStackAcresMachine(token, "feed_silo", T0);
    await stockStackAcres(token, { stock: "hen" }, T0);
    await adjustStackAcresInventory(id, "spinach", 3);
    await adjustStackAcresInventory(id, "wheat", 1);

    const worked = await workStackAcres(token, new Date(T0.getTime() + (HEN.hungerMs ?? 0) + 1000));
    expect(worked.work.siloServings).toBe(1);
    const shelf = await readStackAcresInventory(id);
    expect(shelf.spinach).toBe(3);
    expect(shelf.wheat ?? 0).toBe(0);
    const [hen] = (await listStackAcresUnits(id)).filter((unit) => unit.stock === "hen");
    expect(hen.feedBonus).toBe(0);
  });

  it("writes nothing on a read", async () => {
    const { token, id } = await funded();
    await placeStackAcresMachine(token, "feed_silo", T0);
    await stockStackAcres(token, { stock: "cattle" }, T0);
    await adjustStackAcresInventory(id, "cattle_feed", 2);
    const before = await cattleOf(id);

    const read = await readStackAcres(token, new Date(T0.getTime() + cattleHungerMs + HOUR));
    expect(unitOf(read, "cattle").state).toBe("hungry");
    expect(read.inventory.cattle_feed).toBe(2);
    expect(read.machines.find((machine) => machine.kind === "feed_silo")?.autoFeedsLeft).toBe(48);
    expect(await cattleOf(id)).toEqual(before);
  });
});

describe("beans feed the soil", () => {
  const BEAN_DAYS = STACKACRES_CATALOGUE.green_bean.growDays ?? 1;

  async function readyBeanOnFirstBed(id: string) {
    const [bed] = await listStackAcresSoilTiles(id);
    const unit = await createStackAcresUnit(id, {
      stock: "green_bean",
      stake: STACKACRES_CATALOGUE.green_bean.seedCost,
      yieldQuantity: STACKACRES_YIELDS.green_bean.quantity,
      startedAt: new Date(T0.getTime() - STACKACRES_CATALOGUE.green_bean.durationMs),
      readyAt: T0,
      lastFedAt: null,
      lastWateredAt: T0,
      permanent: false,
      soilSlot: bed.order,
      crop: { ...sownCrop(BEAN_DAYS, growDayAt(T0.getTime(), 0)), daysGrown: BEAN_DAYS },
    });
    return { bed, unit };
  }

  async function bedAt(id: string, order: number) {
    return (await listStackAcresSoilTiles(id)).find((tile) => tile.order === order);
  }

  it("enriches the bean's bed, and the next crop there grows in 75% of the time", async () => {
    const { token, id } = await funded();
    const { bed, unit } = await readyBeanOnFirstBed(id);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      await harvestStackAcres(token, { unitIds: [unit.id] }, T0);
    } finally {
      random.mockRestore();
    }
    expect((await bedAt(id, bed.order))?.enriched).toBe(true);

    const view = await stockStackAcres(token, { stock: "corn", tile: { tx: bed.tx, ty: bed.ty } }, T0);
    const corn = unitOf(view, "corn");
    expect(corn.soilSlot).toBe(bed.order);
    expect(corn.growDays).toBe(6);
    expect((await bedAt(id, bed.order))?.enriched).toBe(false);
  });

  it("never stacks: a second bean harvest leaves the bed enriched once", async () => {
    const { token, id } = await funded();
    const first = await readyBeanOnFirstBed(id);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      await harvestStackAcres(token, { unitIds: [first.unit.id] }, T0);
      const second = await readyBeanOnFirstBed(id);
      await harvestStackAcres(token, { unitIds: [second.unit.id] }, T0);
    } finally {
      random.mockRestore();
    }
    const tile = first.bed;
    await stockStackAcres(token, { stock: "corn", tile: { tx: tile.tx, ty: tile.ty } }, T0);
    expect((await bedAt(id, tile.order))?.enriched).toBe(false);
    const view = await stockStackAcres(token, { stock: "carrot" }, T0);
    expect(unitOf(view, "carrot").growDays).toBe(STACKACRES_CATALOGUE.carrot.growDays);
  });
});

describe("Chapter 5: the town kitchen", () => {
  const hours = (n: number) => new Date(T0.getTime() + n * 60 * 60 * 1000);

  it("no longer builds a Vat, a Preserves Cellar or a Farm Kitchen, and spends nothing trying", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "stone", 60);
    const before = await balance(token);
    const stone = (await readStackAcresInventory(id)).stone;
    for (const kind of ["vat", "cellar", "farm_kitchen"] as const) {
      await expect(placeStackAcresMachine(token, kind, T0)).rejects.toMatchObject({ status: 409 });
    }
    expect(await balance(token)).toBe(before);
    expect((await readStackAcresInventory(id)).stone).toBe(stone);
    expect((await readStackAcres(token, T0)).machines).toEqual([]);
  });

  it("still opens jars sealed in the cellar before it was retired, and pays once", async () => {
    const { token, id } = await funded();
    const cellar = await createStackAcresMachine(id, "cellar", T0);
    await adjustStackAcresInventory(id, "cheese", 12);
    const sealed = await createStackAcresVatManifest(id, cellar.id, "cheese", 12, 12 * 60, T0, hours(1));
    expect(sealed.ok).toBe(true);

    await expect(collectStackAcresCellar(token, hours(0.5))).rejects.toBeInstanceOf(StackAcresRequestError);

    const before = await balance(token);
    const opened = await collectStackAcresCellar(token, hours(4));
    expect(opened.vatCollected).toMatchObject({ quantity: 12, tier: 2, gold: 12 * 60 * 2 });
    expect(await balance(token)).toBe(before + 12 * 60 * 2);
    expect(opened.cellar).toMatchObject({ status: "empty", manifest: null });
    await expect(collectStackAcresCellar(token, hours(4))).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await balance(token)).toBe(before + 12 * 60 * 2);
  });

  it("keeps an old Vat batch and old Cellar jars apart", async () => {
    const { token, id } = await funded();
    const vat = await createStackAcresMachine(id, "vat", T0);
    const cellar = await createStackAcresMachine(id, "cellar", T0);
    await adjustStackAcresInventory(id, "cheese", 2);
    await adjustStackAcresInventory(id, "flour", 3);
    await createStackAcresVatManifest(id, vat.id, "cheese", 2, 2 * 360, T0, hours(1));
    await createStackAcresVatManifest(id, cellar.id, "flour", 3, 3 * 15, T0, hours(1));

    const opened = await collectStackAcresCellar(token, hours(12));
    expect(opened.vatCollected?.gold).toBe(3 * 15 * 3);
    expect(opened.cellar?.status).toBe("empty");
    expect(opened.vat?.manifest?.item).toBe("cheese");
  });
});

describe("Chapter 6: feasts", () => {
  const halfHours = (n: number) => new Date(T0.getTime() + n * 30 * 60 * 1000);

  it("cooks nothing in the work pass, even for a Farm Kitchen built before it was retired", async () => {
    const { token, id } = await funded();
    await createStackAcresMachine(id, "farm_kitchen", T0);
    await adjustStackAcresInventory(id, "celery", 20);
    const worked = await workStackAcres(token, halfHours(6));
    expect(worked.inventory.celery).toBe(20);
  });
});

describe("fixes from the chapter review", () => {
  const HEN_DEF = STACKACRES_CATALOGUE.hen;
  const hungryAt = new Date(T0.getTime() + (HEN_DEF.hungerMs ?? 0) + 1000);

  it("won't feed a hen whose last meal hasn't worn off, and spends nothing trying", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    const henId = unitOf(view, "hen").id;
    await adjustStackAcresInventory(id, "spinach", 5);

    await feedStackAcres(token, henId, hungryAt);
    await expect(feedStackAcres(token, henId, hungryAt)).rejects.toThrow("Not hungry yet.");
    await expect(feedStackAcres(token, henId, new Date(hungryAt.getTime() + 60_000))).rejects.toThrow(
      "Not hungry yet.",
    );

    expect((await readStackAcresInventory(id)).spinach).toBe(4);
    const [hen] = (await listStackAcresUnits(id)).filter((unit) => unit.stock === "hen");
    expect(hen.feedBonus).toBe(1);
  });

  it("refuses to sell wheat outright and takes no Gold", async () => {
    const { token } = await funded();
    const before = await balance(token);
    await expect(buyStackAcresStock(token, { stock: "wheat" }, T0)).rejects.toThrow("sown from seed");
    expect(await balance(token)).toBe(before);
  });
});

describe("seed locks", () => {
  it("won't sell a crop's seed until its building is built, and takes no Gold for trying", async () => {
    const { token, id } = await funded();
    const before = await balance(token);
    await expect(buyStackAcresSeed(token, { crop: "potato", quantity: 1 }, T0)).rejects.toThrow(
      "Potato seed is locked. Build the Stew Pot to unlock.",
    );
    await expect(buyStackAcresStock(token, { stock: "eggplant" }, T0)).rejects.toThrow("Build the Oven to unlock");
    expect(await balance(token)).toBe(before);

    await createStackAcresMachine(id, "stew_pot");
    await expect(buyStackAcresSeed(token, { crop: "tomato", quantity: 1 }, T0)).rejects.toThrow(
      "Build the Kitchen Counter to unlock",
    );
    const bought = await buyStackAcresSeed(token, { crop: "potato", quantity: 2 }, T0);
    expect(bought.seedStock.potato).toBe(1002);
  });

  it("still plants seed already in the barn while its building isn't built", async () => {
    const { token } = await funded();
    const view = await stockStackAcres(token, { stock: "potato" }, T0);
    expect(unitOf(view, "potato")).toBeDefined();
  });
});

describe("mineStackAcresStoneNode", () => {
  it("rejects an unknown node id without touching inventory", async () => {
    const { token, id } = await funded();
    const before = (await readStackAcresInventory(id)).stone ?? 0;
    await expect(mineStackAcresStoneNode(token, "stone:mine-99", T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect((await readStackAcresInventory(id)).stone ?? 0).toBe(before);
  });

  it("credits 2 Stone for every landed swing", async () => {
    const { token, id } = await funded();
    const before = (await readStackAcresInventory(id)).stone ?? 0;
    const first = await mineStackAcresStoneNode(token, "stone:mine-1", T0);
    expect(first.stoneMined).toEqual({ landed: true, broke: false, amount: 2 });
    const second = await mineStackAcresStoneNode(token, "stone:mine-2", T0);
    expect(second.stoneMined).toEqual({ landed: true, broke: false, amount: 2 });
    expect((await readStackAcresInventory(id)).stone ?? 0).toBe(before + 4);
  });

  it("breaks a node after exactly HITS_TO_BREAK swings, and refuses further mining until it regrows", async () => {
    const { token, id } = await funded();
    for (let i = 0; i < HITS_TO_BREAK - 1; i += 1) {
      const result = await mineStackAcresStoneNode(token, "stone:mine-1", T0);
      expect(result.stoneMined?.broke).toBe(false);
    }
    const felling = await mineStackAcresStoneNode(token, "stone:mine-1", T0);
    expect(felling.stoneMined).toEqual({ landed: true, broke: true, amount: 2 });

    const stoneAfterBreak = (await readStackAcresInventory(id)).stone ?? 0;
    const refused = await mineStackAcresStoneNode(token, "stone:mine-1", T0);
    expect(refused.stoneMined).toEqual({ landed: false, broke: false, amount: 0 });
    // A refused swing pays nothing -- inventory does not move.
    expect((await readStackAcresInventory(id)).stone ?? 0).toBe(stoneAfterBreak);

    // Once REGROW_MS has fully elapsed the same node accepts a swing again.
    const later = new Date(T0.getTime() + REGROW_MS + 1000);
    const regrown = await mineStackAcresStoneNode(token, "stone:mine-1", later);
    expect(regrown.stoneMined).toEqual({ landed: true, broke: false, amount: 2 });
  });

  it("keeps each of the Mine's three nodes independent", async () => {
    const { token, id } = await funded();
    for (let i = 0; i < HITS_TO_BREAK; i += 1) {
      await mineStackAcresStoneNode(token, "stone:mine-1", T0);
    }
    const stoneAfterFirstBroken = (await readStackAcresInventory(id)).stone ?? 0;
    const otherNode = await mineStackAcresStoneNode(token, "stone:mine-2", T0);
    expect(otherNode.stoneMined).toEqual({ landed: true, broke: false, amount: 2 });
    expect((await readStackAcresInventory(id)).stone ?? 0).toBe(stoneAfterFirstBroken + 2);
  });
});

describe("gatherStackAcresForage", () => {
  /** A farmer who has worked down to `level` energy: berries only help someone under the regen cap. */
  const tiredAt = async (id: string, level: number) => {
    const stored = await readStackAcresEnergy(id);
    await writeStackAcresEnergy(id, stored?.version ?? 0, { level, updatedAt: T0.toISOString() });
  };

  it("rejects an unknown bush", async () => {
    const { token } = await funded();
    await expect(gatherStackAcresForage(token, "homestead-9", T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
  });

  it("gives energy for the berries, takes no seed, and moves no Gold", async () => {
    const { token, id } = await funded();
    await tiredAt(id, 20);
    const before = await balance(token);
    const seedsBefore = (await readStackAcres(token, T0)).seedStock;
    const bush = (await readStackAcres(token, T0)).forageNodes[0];
    expect(bush.ready).toBe(true);

    const picked = await gatherStackAcresForage(token, bush.nodeId, T0);
    const gain = FORAGE_BERRIES_PER_PICK * BERRY_ENERGY;
    expect(picked.foraged).toEqual({ nodeId: bush.nodeId, berries: FORAGE_BERRIES_PER_PICK, energy: gain });
    expect(picked.energy.level).toBe(20 + gain);
    expect(picked.seedStock).toEqual(seedsBefore);
    expect(await balance(token)).toBe(before);
  });

  it("leaves the bush alone when the farmer is already half full", async () => {
    const { token } = await funded();
    const bush = (await readStackAcres(token, T0)).forageNodes[0];
    const refused = await gatherStackAcresForage(token, bush.nodeId, T0);
    expect(refused.foraged).toBeNull();
    expect(refused.forageNodes.find((node) => node.nodeId === bush.nodeId)?.ready).toBe(true);
    expect(refused.energy.level).toBe(ENERGY_MAX);
  });

  it("stops at the regen cap instead of filling the bar", async () => {
    const { token, id } = await funded();
    await tiredAt(id, ENERGY_REGEN_CAP - 3);
    const bush = (await readStackAcres(token, T0)).forageNodes[0];
    const picked = await gatherStackAcresForage(token, bush.nodeId, T0);
    expect(picked.energy.level).toBe(ENERGY_REGEN_CAP);
    expect(picked.foraged?.energy).toBe(3);
  });

  it("goes bare after a pick and refuses another until it has come back", async () => {
    const { token, id } = await funded();
    await tiredAt(id, 5);
    const bush = (await readStackAcres(token, T0)).forageNodes[0];
    const picked = await gatherStackAcresForage(token, bush.nodeId, T0);
    expect(picked.forageNodes.find((node) => node.nodeId === bush.nodeId)?.ready).toBe(false);

    const refused = await gatherStackAcresForage(token, bush.nodeId, T0);
    expect(refused.foraged).toBeNull();
    expect(refused.energy.level).toBe(picked.energy.level);

    const later = new Date(T0.getTime() + FORAGE_REGROW_MS + 1000);
    const again = await gatherStackAcresForage(token, bush.nodeId, later);
    expect(again.foraged?.berries).toBe(FORAGE_BERRIES_PER_PICK);
  });

  it("keeps the four bushes independent", async () => {
    const { token, id } = await funded();
    await tiredAt(id, 5);
    const bushes = (await readStackAcres(token, T0)).forageNodes;
    await gatherStackAcresForage(token, bushes[0].nodeId, T0);
    const other = await gatherStackAcresForage(token, bushes[1].nodeId, T0);
    expect(other.foraged?.nodeId).toBe(bushes[1].nodeId);
  });
});

describe("the axe", () => {
  const TREE = "homestead-1";

  it("pays more from a thick tree than from a thin one", async () => {
    const thin = WOOD_NODE_IDS.find((node) => treeThickness(node) === "thin");
    const thick = WOOD_NODE_IDS.find((node) => treeThickness(node) === "thick");
    expect(thin && thick).toBeTruthy();
    const { token, id } = await funded();
    const wood = async () => (await readStackAcresInventory(id)).wood ?? 0;
    const start = await wood();
    for (let i = 0; i < 3; i += 1) await chopStackAcresWoodTree(token, thin!, T0);
    const fromThin = (await wood()) - start;
    for (let i = 0; i < 3; i += 1) await chopStackAcresWoodTree(token, thick!, T0);
    const fromThick = (await wood()) - start - fromThin;
    expect(fromThin).toBe(payFor(thin!));
    expect(fromThick).toBe(payFor(thick!));
    expect(fromThick).toBeGreaterThan(fromThin);
  });

  it("fells a tree in three swings with the starting axe, for 2 energy a swing", async () => {
    const { token, id } = await funded();
    const before = (await readStackAcresInventory(id)).wood ?? 0;
    const swings = [];
    for (let i = 0; i < 3; i += 1) swings.push(await chopStackAcresWoodTree(token, TREE, T0));
    expect(swings.map((swing) => swing.woodChopped?.felled)).toEqual([false, false, true]);
    expect(swings[2].energy.level).toBe(ENERGY_MAX - 3 * AXE_SWING_ENERGY);
    expect(((await readStackAcresInventory(id)).wood ?? 0) - before).toBe(TREE_PAYS);
  });

  it("will not swing when worn out, and takes nothing for the refusal", async () => {
    const { token, id } = await funded();
    const stored = await readStackAcresEnergy(id);
    await writeStackAcresEnergy(id, stored?.version ?? 0, { level: 1, updatedAt: T0.toISOString() });
    const before = await readStackAcresInventory(id);

    await expect(chopStackAcresWoodTree(token, TREE, T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await readStackAcresInventory(id)).toEqual(before);
    expect((await readStackAcresEnergy(id))?.level).toBe(1);
  });

  it("gives the energy back for a swing at a stump", async () => {
    const { token } = await funded();
    for (let i = 0; i < 3; i += 1) await chopStackAcresWoodTree(token, TREE, T0);
    const miss = await chopStackAcresWoodTree(token, TREE, T0);
    expect(miss.woodChopped).toBeNull();
    expect(miss.energy.level).toBe(ENERGY_MAX - 3 * AXE_SWING_ENERGY);
  });

  it("is made at the Workshop from Wood, and then fells a tree in two swings for the same Wood", async () => {
    const { token, id } = await funded();
    const woodBefore = (await readStackAcresInventory(id)).wood ?? 0;

    const made = await upgradeStackAcresAxe(token, "materials", T0);
    expect(made.axeUpgraded).toEqual({ from: 1, to: 2, pay: "materials" });
    expect(made.axe).toBe(2);
    const woodAfterAxe = (await readStackAcresInventory(id)).wood ?? 0;
    expect(woodBefore - woodAfterAxe).toBe(30);

    const first = await chopStackAcresWoodTree(token, TREE, T0);
    const second = await chopStackAcresWoodTree(token, TREE, T0);
    expect([first.woodChopped?.felled, second.woodChopped?.felled]).toEqual([false, true]);
    expect(((await readStackAcresInventory(id)).wood ?? 0) - woodAfterAxe).toBe(TREE_PAYS);
  });

  it("can be bought for Gold instead, one level at a time", async () => {
    const { token, id } = await funded(1_000_000);
    const before = await balance(token);

    await upgradeStackAcresAxe(token, "gold", T0);
    const top = await upgradeStackAcresAxe(token, "gold", T0);

    expect(top.axeUpgraded).toEqual({ from: 2, to: 3, pay: "gold" });
    expect(await balance(token)).toBe(before - 1_500 - 8_000);
    expect(await readStackAcresAxeLevel(id)).toBe(3);
    await expect(upgradeStackAcresAxe(token, "gold", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await balance(token)).toBe(before - 1_500 - 8_000);
    // The best axe fells a tree in one.
    expect((await chopStackAcresWoodTree(token, TREE, T0)).woodChopped).toMatchObject({ felled: true, quantity: TREE_PAYS });
  });

  it("takes nothing when the farm is short", async () => {
    const { token, id } = await funded(0);
    await adjustStackAcresInventory(id, "wood", -((await readStackAcresInventory(id)).wood ?? 0) + 5);

    await expect(upgradeStackAcresAxe(token, "materials", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    await expect(upgradeStackAcresAxe(token, "gold", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect((await readStackAcresInventory(id)).wood).toBe(5);
    expect(await readStackAcresAxeLevel(id)).toBe(1);
  });
});

describe("the herd stands where the player puts it", () => {
  const FUNDED_ORIGIN = soilTileAt(CROP_FIELD_BEDS.x + SOIL_TILE, CROP_FIELD_BEDS.y + SOIL_TILE);

  /** Open yard squares (grass, not overgrown) that hold no funded bed. */
  function yardSquares(count: number): { tx: number; ty: number }[] {
    const found: { tx: number; ty: number }[] = [];
    for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT && found.length < count; ty += 1) {
      for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH && found.length < count; tx += 1) {
        if (!isHerdMapTile(tx, ty)) continue;
        const bed = mapToSoilTile(tx, ty);
        const inFundedBeds =
          bed.tx >= FUNDED_ORIGIN.tx &&
          bed.tx < FUNDED_ORIGIN.tx + FUNDED_BED_ROW &&
          bed.ty >= FUNDED_ORIGIN.ty &&
          bed.ty < FUNDED_ORIGIN.ty + FUNDED_BEDS / FUNDED_BED_ROW;
        if (!inFundedBeds) found.push({ tx, ty });
      }
    }
    return found;
  }

  it("sells a sheep with no sector cleared, still charging its price", async () => {
    const { token } = await funded(500_000, { land: [] });
    const before = await balance(token);
    const view = await buyStackAcresStock(token, { stock: "pig" }, T0);
    expect(unitOf(view, "pig").mapTx ?? null).toBeNull();
    expect(await balance(token)).toBe(before - stackacresStockPrice("pig"));
  });

  it("still sells cattle and lets their capacity be bought with no sector cleared", async () => {
    const { token } = await funded(2_000_000, { land: [] });
    await buyStackAcresStock(token, { stock: "cattle" }, T0);
    await expect(expandStackAcresCapacity(token, "cattle", T0)).resolves.toBeDefined();
  });

  it("sets an animal down, moves it, and picks it up without moving any Gold", async () => {
    const { token } = await funded(500_000, { land: [] });
    const bought = await buyStackAcresStock(token, { stock: "pig" }, T0);
    const unit = unitOf(bought, "pig");
    const [a, b] = yardSquares(2);
    const gold = await balance(token);

    const placed = await placeStackAcresAnimal(token, { unitId: unit.id, tx: a.tx, ty: a.ty }, T0);
    expect(unitOf(placed, "pig")).toMatchObject({ mapTx: a.tx, mapTy: a.ty });
    const moved = await placeStackAcresAnimal(token, { unitId: unit.id, tx: b.tx, ty: b.ty }, T0);
    expect(unitOf(moved, "pig")).toMatchObject({ mapTx: b.tx, mapTy: b.ty });
    const lifted = await pickUpStackAcresAnimal(token, { unitId: unit.id }, T0);
    expect(unitOf(lifted, "pig").mapTx ?? null).toBeNull();
    expect(await balance(token)).toBe(gold);
  });

  it("refuses a second animal on an occupied square, a bed, and ground off the yard", async () => {
    const { token, id } = await funded(500_000, { land: [] });
    await buyStackAcresStock(token, { stock: "pig" }, T0);
    const view = await buyStackAcresStock(token, { stock: "pig" }, T0);
    const [first, second] = view.units.filter((u) => u.stock === "pig");
    const [square, bedSquare] = yardSquares(2);
    await placeStackAcresAnimal(token, { unitId: first.id, tx: square.tx, ty: square.ty }, T0);

    await expect(placeStackAcresAnimal(token, { unitId: second.id, tx: square.tx, ty: square.ty }, T0)).rejects.toMatchObject({
      status: 409,
    });
    const bed = mapToSoilTile(bedSquare.tx, bedSquare.ty);
    await laySoilBed(id, bed.tx, bed.ty);
    await expect(placeStackAcresAnimal(token, { unitId: second.id, tx: bedSquare.tx, ty: bedSquare.ty }, T0)).rejects.toMatchObject({
      status: 409,
    });
    await expect(placeStackAcresAnimal(token, { unitId: second.id, tx: -1, ty: 0 }, T0)).rejects.toMatchObject({ status: 400 });
  });

  it("only places sheep and cattle that are the caller's own", async () => {
    const mine = await funded(500_000, { land: [] });
    const theirs = await funded(500_000, { land: [] });
    const hen = unitOf(await buyStackAcresStock(mine.token, { stock: "hen" }, T0), "hen");
    const sheep = unitOf(await buyStackAcresStock(theirs.token, { stock: "pig" }, T0), "pig");
    const [square] = yardSquares(1);

    await expect(placeStackAcresAnimal(mine.token, { unitId: hen.id, tx: square.tx, ty: square.ty }, T0)).rejects.toMatchObject({
      status: 404,
    });
    await expect(placeStackAcresAnimal(mine.token, { unitId: sheep.id, tx: square.tx, ty: square.ty }, T0)).rejects.toMatchObject({
      status: 404,
    });
    await expect(pickUpStackAcresAnimal(mine.token, { unitId: sheep.id }, T0)).rejects.toMatchObject({ status: 404 });
  });

  describe("settling a round-up", () => {
    async function flock(count: number) {
      const { token, id } = await funded(500_000, { land: [], beds: false });
      const squares = yardSquares(count + 3);
      for (let i = 0; i < count; i += 1) await buyStackAcresStock(token, { stock: "pig" }, T0);
      const units = (await readStackAcres(token, T0)).units.filter((u) => u.stock === "pig");
      for (const [i, unit] of units.entries()) await placeStackAcresAnimal(token, { unitId: unit.id, ...squares[i] }, T0);
      return { token, id, units, squares };
    }
    const at = (view: { units: { id: string; mapTx?: number | null; mapTy?: number | null }[] }, id: string) => {
      const unit = view.units.find((u) => u.id === id);
      return { tx: unit?.mapTx, ty: unit?.mapTy };
    };

    it("moves everyone, tends each once a day, and moves no Gold", async () => {
      const { token, units, squares } = await flock(2);
      const gold = await balance(token);
      const moves = units.map((unit, i) => ({ unitId: unit.id, ...squares[i + 2] }));
      const settled = await settleStackAcresHerd(token, { moves }, T0);
      expect(settled.herdSettled).toMatchObject({ tended: 2, gift: null });
      expect(settled.herdSettled?.unitIds).toHaveLength(2);
      units.forEach((unit, i) => expect(at(settled, unit.id)).toEqual(squares[i + 2]));
      expect(settled.units.filter((u) => u.stock === "pig").every((u) => u.careStreak === 1)).toBe(true);

      const again = await settleStackAcresHerd(token, { moves: units.map((unit, i) => ({ unitId: unit.id, ...squares[i] })) }, T0);
      expect(again.herdSettled?.tended).toBe(0);
      units.forEach((unit, i) => expect(at(again, unit.id)).toEqual(squares[i]));
      expect(again.units.filter((u) => u.stock === "pig").every((u) => u.careStreak === 1)).toBe(true);
      expect(await balance(token)).toBe(gold);
    });

    it("lets two animals trade squares", async () => {
      const { token, units, squares } = await flock(2);
      const swapped = await settleStackAcresHerd(
        token,
        { moves: [{ unitId: units[0].id, ...squares[1] }, { unitId: units[1].id, ...squares[0] }] },
        T0,
      );
      expect(at(swapped, units[0].id)).toEqual(squares[1]);
      expect(at(swapped, units[1].id)).toEqual(squares[0]);
    });

    it("skips a square that will not do and leaves that animal where it was", async () => {
      const { token, id, units, squares } = await flock(3);
      const bed = mapToSoilTile(squares[4].tx, squares[4].ty);
      await laySoilBed(id, bed.tx, bed.ty);
      const settled = await settleStackAcresHerd(
        token,
        {
          moves: [
            { unitId: units[0].id, ...squares[3] },
            // A bed, and then the square of the one that could not go to it.
            { unitId: units[1].id, ...squares[4] },
            { unitId: units[2].id, ...squares[1] },
          ],
        },
        T0,
      );
      expect(settled.herdSettled?.unitIds).toEqual([units[0].id]);
      expect(at(settled, units[0].id)).toEqual(squares[3]);
      expect(at(settled, units[1].id)).toEqual(squares[1]);
      expect(at(settled, units[2].id)).toEqual(squares[2]);
    });

    it("gives one square to one animal", async () => {
      const { token, units, squares } = await flock(2);
      const settled = await settleStackAcresHerd(token, { moves: units.map((unit) => ({ unitId: unit.id, ...squares[3] })) }, T0);
      expect(settled.herdSettled?.unitIds).toEqual([units[0].id]);
      expect(at(settled, units[1].id)).toEqual(squares[1]);
    });

    it("leaves other players' animals and hens alone", async () => {
      const mine = await flock(1);
      const theirs = await flock(1);
      const hen = unitOf(await buyStackAcresStock(mine.token, { stock: "hen" }, T0), "hen");
      await expect(
        settleStackAcresHerd(
          mine.token,
          { moves: [{ unitId: theirs.units[0].id, ...mine.squares[2] }, { unitId: hen.id, ...mine.squares[3] }] },
          T0,
        ),
      ).rejects.toMatchObject({ status: 409 });
      expect(at(await readStackAcres(theirs.token, T0), theirs.units[0].id)).toEqual(theirs.squares[0]);
    });
  });

  describe("a night in the open", () => {
    const DAY = 86_400_000;
    const yard = (mx: number, my: number) => isHoeableMapTile(mx, my) && !isWildMapTile(mx, my);

    /** A yard square whose four neighbours are all fenceable yard grass, found on a farm with no beds. */
    function pennableSquare(): { tx: number; ty: number } {
      for (let ty = 1; ty < HOMESTEAD_MAP_HEIGHT - 1; ty += 1) {
        for (let tx = 1; tx < HOMESTEAD_MAP_WIDTH - 1; tx += 1) {
          if (
            isHerdMapTile(tx, ty) &&
            yard(tx + 1, ty) &&
            yard(tx - 1, ty) &&
            yard(tx, ty + 1) &&
            yard(tx, ty - 1)
          ) {
            return { tx, ty };
          }
        }
      }
      throw new Error("no square to pen");
    }

    async function placedSheep() {
      const { token, id } = await funded(500_000, { land: [], beds: false });
      const unit = unitOf(await buyStackAcresStock(token, { stock: "pig" }, T0), "pig");
      const square = pennableSquare();
      await placeStackAcresAnimal(token, { unitId: unit.id, tx: square.tx, ty: square.ty }, T0);
      return { token, id, unit, square };
    }

    /** The first moment, a whole number of days after T0, that this animal is away if left in the open. */
    function awayNight(unitId: string, square: { tx: number; ty: number }): Date {
      for (let n = 0; n < 60; n += 1) {
        const at = new Date(T0.getTime() + n * DAY);
        if (herdAway([{ id: unitId, stock: "pig", mapTx: square.tx, mapTy: square.ty }], new Set(), at.getTime()).size) return at;
      }
      throw new Error("never away in 60 nights");
    }

    it("never shows an animal that is away as ready, and refuses to collect from it", async () => {
      const { token, unit, square } = await placedSheep();
      const night = awayNight(unit.id, square);

      const view = await readStackAcres(token, night);
      const away = view.units.find((u) => u.id === unit.id);
      expect(away?.away === "wandered" || away?.away === "predator").toBe(true);
      expect(away?.state).not.toBe("ready");

      const refusal = await harvestStackAcres(token, { unitIds: [unit.id] }, night).catch((error: unknown) => error);
      expect(refusal).toBeInstanceOf(StackAcresRequestError);
      expect((refusal as StackAcresRequestError).status).toBe(409);
      expect(Object.values(HERD_AWAY_MESSAGES)).toContain((refusal as StackAcresRequestError).message);
    });

    it("takes nothing from the player: the animal and Gold are as they were", async () => {
      const { token, unit, square } = await placedSheep();
      const night = awayNight(unit.id, square);
      const before = await readStackAcres(token, night);
      await harvestStackAcres(token, { unitIds: [unit.id] }, night).catch(() => undefined);
      const after = await readStackAcres(token, night);
      expect(after.units.find((u) => u.id === unit.id)).toMatchObject({ mapTx: square.tx, mapTy: square.ty });
      expect(after.profile.goldBalance).toBe(before.profile.goldBalance);
    });

    it("answers the same way every time it is asked that night", async () => {
      const { token, unit, square } = await placedSheep();
      const night = awayNight(unit.id, square);
      const first = (await readStackAcres(token, night)).units.find((u) => u.id === unit.id)?.away;
      const later = new Date(night.getTime() + 5 * 3_600_000);
      const second = (await readStackAcres(token, later)).units.find((u) => u.id === unit.id)?.away;
      expect(second).toBe(first);
    });

    it("keeps a fenced animal home on the same night", async () => {
      const { token, unit, square } = await placedSheep();
      const night = awayNight(unit.id, square);
      let view = await readStackAcres(token, night);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        view = await placeStackAcresFencePiece(token, { tx: square.tx + dx, ty: square.ty + dy }, night);
      }
      expect(view.fences.map((piece) => herdKey(piece.tx, piece.ty)).sort()).toHaveLength(4);
      expect(view.units.find((u) => u.id === unit.id)?.away ?? null).toBeNull();
      const refusal = await harvestStackAcres(token, { unitIds: [unit.id] }, night).catch((error: unknown) => error);
      expect(Object.values(HERD_AWAY_MESSAGES)).not.toContain((refusal as StackAcresRequestError).message);
    });

    it("never puts an animal that is not set down away", async () => {
      const { token } = await funded(500_000, { land: [], beds: false });
      const unit = unitOf(await buyStackAcresStock(token, { stock: "pig" }, T0), "pig");
      for (let n = 0; n < 30; n += 1) {
        const view = await readStackAcres(token, new Date(T0.getTime() + n * DAY));
        expect(view.units.find((u) => u.id === unit.id)?.away ?? null).toBeNull();
      }
    });
  });
});

describe("the guard dog", () => {
  const FUNDED_ORIGIN = soilTileAt(CROP_FIELD_BEDS.x + SOIL_TILE, CROP_FIELD_BEDS.y + SOIL_TILE);

  /** Open yard squares holding no funded bed, in map order. */
  function yardSquares(count: number): { tx: number; ty: number }[] {
    const found: { tx: number; ty: number }[] = [];
    for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT && found.length < count; ty += 1) {
      for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH && found.length < count; tx += 1) {
        if (!isHerdMapTile(tx, ty)) continue;
        const bed = mapToSoilTile(tx, ty);
        const inFundedBeds =
          bed.tx >= FUNDED_ORIGIN.tx &&
          bed.tx < FUNDED_ORIGIN.tx + FUNDED_BED_ROW &&
          bed.ty >= FUNDED_ORIGIN.ty &&
          bed.ty < FUNDED_ORIGIN.ty + FUNDED_BEDS / FUNDED_BED_ROW;
        if (!inFundedBeds) found.push({ tx, ty });
      }
    }
    return found;
  }

  it("costs its price once, stands where it was bought, and moves for free", async () => {
    const { token } = await funded(500_000, { land: [] });
    const [a, b] = yardSquares(2);
    const before = await balance(token);

    const bought = await buyStackAcresGuardDog(token, { tx: a.tx, ty: a.ty }, T0);
    expect(bought.guardDogs).toHaveLength(1);
    expect(bought.guardDogs[0]).toMatchObject({ tx: a.tx, ty: a.ty });
    expect(await balance(token)).toBe(before - GUARD_DOG_GOLD);

    const moved = await moveStackAcresGuardDog(token, { id: bought.guardDogs[0].id, tx: b.tx, ty: b.ty }, T0);
    expect(moved.guardDogs[0]).toMatchObject({ id: bought.guardDogs[0].id, tx: b.tx, ty: b.ty });
    expect(await balance(token)).toBe(before - GUARD_DOG_GOLD);
  });

  it("spends nothing on a refused square, a full kennel, or an empty purse", async () => {
    const { token } = await funded(GUARD_DOG_GOLD * GUARD_DOG_CAP + 1_000, { land: [] });
    const squares = yardSquares(GUARD_DOG_CAP + 2);
    await expect(buyStackAcresGuardDog(token, { tx: -1, ty: 0 }, T0)).rejects.toMatchObject({ status: 400 });
    for (let i = 0; i < GUARD_DOG_CAP; i += 1) await buyStackAcresGuardDog(token, { tx: squares[i].tx, ty: squares[i].ty }, T0);
    const spent = await balance(token);
    expect(spent).toBe(1_000);

    const extra = squares[GUARD_DOG_CAP];
    await expect(buyStackAcresGuardDog(token, { tx: extra.tx, ty: extra.ty }, T0)).rejects.toMatchObject({ status: 409 });
    await expect(buyStackAcresGuardDog(token, { tx: squares[0].tx, ty: squares[0].ty }, T0)).rejects.toMatchObject({ status: 409 });
    expect(await balance(token)).toBe(spent);

    const poor = await funded(GUARD_DOG_GOLD - 1, { land: [] });
    await expect(buyStackAcresGuardDog(poor.token, { tx: squares[0].tx, ty: squares[0].ty }, T0)).rejects.toMatchObject({
      status: 400,
    });
    expect(await balance(poor.token)).toBe(GUARD_DOG_GOLD - 1);
  });

  it("never charges for a second cat, even when the two requests name the save differently", async () => {
    const { token } = await funded(500_000, { land: [] });
    await buyStackAcresCat(token, T0);
    const before = await balance(token);
    await selectFarmSave(token, 1, "");
    const generation = (await listFarmSaves(token)).find((save) => save.slot === 1)!.generation;
    expect(generation).not.toBe("");
    const again = await withStackAcresSaveSlot({ slot: 1, generation }, () => buyStackAcresCat(token, T0));
    expect(again.ownsCat).toBe(true);
    expect(await balance(token)).toBe(before);
    expect(before).toBe(500_000 - HOMESTEAD_CAT_GOLD);
  });

  it("keeps a dog and an animal off each other's square, and only moves the caller's own dog", async () => {
    const mine = await funded(500_000, { land: [] });
    const theirs = await funded(500_000, { land: [] });
    const [a, b, c] = yardSquares(3);
    const sheep = unitOf(await buyStackAcresStock(mine.token, { stock: "pig" }, T0), "pig");
    await placeStackAcresAnimal(mine.token, { unitId: sheep.id, tx: a.tx, ty: a.ty }, T0);

    await expect(buyStackAcresGuardDog(mine.token, { tx: a.tx, ty: a.ty }, T0)).rejects.toMatchObject({ status: 409 });
    const dog = (await buyStackAcresGuardDog(mine.token, { tx: b.tx, ty: b.ty }, T0)).guardDogs[0];
    await expect(placeStackAcresAnimal(mine.token, { unitId: sheep.id, tx: b.tx, ty: b.ty }, T0)).rejects.toMatchObject({
      status: 409,
    });
    await expect(moveStackAcresGuardDog(mine.token, { id: dog.id, tx: a.tx, ty: a.ty }, T0)).rejects.toMatchObject({ status: 409 });
    await expect(moveStackAcresGuardDog(theirs.token, { id: dog.id, tx: c.tx, ty: c.ty }, T0)).rejects.toMatchObject({ status: 404 });
    // A dog may be set back down on its own square.
    await expect(moveStackAcresGuardDog(mine.token, { id: dog.id, tx: b.tx, ty: b.ty }, T0)).resolves.toBeDefined();
  });

  it("keeps a sheep in the open home on a night it would have been lost", async () => {
    const DAY = 86_400_000;
    const { token } = await funded(500_000, { land: [] });
    const [square, ...rest] = yardSquares(80);
    const kennel = rest.find(
      (candidate) => Math.abs(candidate.tx - square.tx) <= GUARD_DOG_RANGE && Math.abs(candidate.ty - square.ty) <= GUARD_DOG_RANGE,
    );
    if (!kennel) throw new Error("no yard square within a dog's reach of the first");
    const sheep = unitOf(await buyStackAcresStock(token, { stock: "pig" }, T0), "pig");
    await placeStackAcresAnimal(token, { unitId: sheep.id, tx: square.tx, ty: square.ty }, T0);

    // A night this sheep, loose, would be away.
    let night = T0;
    for (let i = 0; i < 400; i += 1) {
      const at = new Date(T0.getTime() + i * DAY);
      if (herdAway([{ id: sheep.id, stock: "pig", mapTx: square.tx, mapTy: square.ty }], new Set(), at.getTime()).size) {
        night = at;
        break;
      }
    }
    expect(night).not.toBe(T0);
    expect(unitOf(await readStackAcres(token, night), "pig").away ?? null).not.toBeNull();

    await buyStackAcresGuardDog(token, { tx: kennel.tx, ty: kennel.ty }, night);
    expect(unitOf(await readStackAcres(token, night), "pig").away ?? null).toBeNull();
  });
});

describe("hunting", () => {
  /** Forces what the woods roll: the species roll first, then grown or young. */
  function woodsRoll(species: "rabbit" | "deer", mature: boolean) {
    const speciesRoll = species === "rabbit" ? 0.1 : 0.8;
    randomSpy = vi.spyOn(Math, "random").mockReturnValueOnce(speciesRoll).mockReturnValueOnce(mature ? 0.1 : 0.95);
    return randomSpy;
  }
  let randomSpy: ReturnType<typeof vi.spyOn> | null = null;
  const hasTags = async (id: string) => (await readStackAcresInventory(id)).hunting_tag ?? 0;

  /** A started stalk, its own hand steady on the sweet spot, a day on the clock. */
  async function cleanShotFor(token: string, id: string, hold: boolean) {
    woodsRoll("deer", true);
    const started = await startStackAcresHunt(token, { assist: false }, T0);
    randomSpy?.mockRestore();
    const info = started.huntStarted!;
    const releaseMs = sweetSpotMs();
    const holdStartMs = hold ? releaseMs - 1_400 : null;
    const later = new Date(T0.getTime() + releaseMs + 5_000);
    return { info, releaseMs, holdStartMs, later, id };
  }

  afterEach(() => {
    randomSpy?.mockRestore();
    randomSpy = null;
  });

  it("sells a Hunting Tag for its price, three to a game week, and puts it on the shelf", async () => {
    const { token, id } = await funded();
    const before = await balance(token);
    const bought = await buyStackAcresHuntingTag(token, T0);
    expect(bought.boughtTag).toBe(true);
    expect(await balance(token)).toBe(before - HUNTING_TAG_PRICE);
    expect(await hasTags(id)).toBe(1);
    await buyStackAcresHuntingTag(token, T0);
    await buyStackAcresHuntingTag(token, T0);
    expect(await hasTags(id)).toBe(3);
    const gold = await balance(token);
    await expect(buyStackAcresHuntingTag(token, T0)).rejects.toMatchObject({ status: 409 });
    expect(await balance(token)).toBe(gold);
    expect(await hasTags(id)).toBe(3);
  });

  it("opens the tags again the next game week", async () => {
    const { token, id } = await funded();
    for (let i = 0; i < 3; i += 1) await buyStackAcresHuntingTag(token, T0);
    const nextWeek = new Date(T0.getTime() + 7 * STACKACRES_DAY_MS);
    await buyStackAcresHuntingTag(token, nextWeek);
    expect(await hasTags(id)).toBe(4);
  });

  it("refuses a tag the player cannot afford and moves nothing", async () => {
    const { token, id } = await funded(HUNTING_TAG_PRICE - 1);
    await expect(buyStackAcresHuntingTag(token, T0)).rejects.toMatchObject({ status: 400 });
    expect(await hasTags(id)).toBe(0);
    expect((await readStackAcres(token, T0)).hunt.tagsLeft).toBe(3);
  });

  it("hands the Gold back when the shelf will not take the tag", async () => {
    const { token, id } = await funded();
    const before = await balance(token);
    vi.mocked(adjustStackAcresInventory).mockRejectedValueOnce(new Error("shelf down"));
    await expect(buyStackAcresHuntingTag(token, T0)).rejects.toThrow("shelf down");
    expect(await balance(token)).toBe(before);
    expect((await readStackAcres(token, T0)).hunt.tagsLeft).toBe(3);
    expect(await hasTags(id)).toBe(0);
  });

  it("spends energy on a real stalk and refuses a tired hunter with nothing charged", async () => {
    const { token, id } = await funded();
    woodsRoll("rabbit", true);
    const started = await startStackAcresHunt(token, { assist: false }, T0);
    expect(started.energy.level).toBe(ENERGY_MAX - HUNTING_STALK_ENERGY);
    expect(started.huntStarted).toMatchObject({ species: "rabbit", mature: true, weapon: "bow", assist: false });
    expect(started.huntStarted?.attemptId).toBeDefined();

    await writeStackAcresEnergy(id, (await readStackAcresEnergy(id))!.version, {
      level: HUNTING_STALK_ENERGY - 1,
      updatedAt: T0.toISOString(),
    });
    woodsRoll("rabbit", true);
    await expect(startStackAcresHunt(token, { assist: false }, T0)).rejects.toThrow(TOO_TIRED_TO_HUNT);
  });

  it("shows a young animal and charges nothing, then keeps the woods quiet for a moment", async () => {
    const { token } = await funded();
    woodsRoll("rabbit", false);
    const started = await startStackAcresHunt(token, { assist: false }, T0);
    expect(started.huntStarted?.blocked).toMatch(/too young/i);
    expect(started.huntStarted?.attemptId).toBeUndefined();
    expect(started.energy.level).toBe(ENERGY_MAX);
    await expect(startStackAcresHunt(token, { assist: false }, T0)).rejects.toMatchObject({ status: 409 });
    const later = new Date(T0.getTime() + 30_000);
    woodsRoll("rabbit", true);
    await expect(startStackAcresHunt(token, { assist: false }, later)).resolves.toBeDefined();
  });

  it("refuses grown big game with no tag, and charges nothing for the sighting", async () => {
    const { token } = await funded();
    woodsRoll("deer", true);
    const deer = await startStackAcresHunt(token, { assist: false }, T0);
    expect(deer.huntStarted?.blocked).toMatch(/Hunting Tag/);
    expect(deer.energy.level).toBe(ENERGY_MAX);
  });

  it("lands a clean deer shot: game meat, a pelt, Hunting XP, and the tag used once", async () => {
    const { token, id } = await funded();
    await buyStackAcresHuntingTag(token, T0);
    const { info, releaseMs, holdStartMs, later } = await cleanShotFor(token, id, true);
    const shot = await takeStackAcresShot(token, { attemptId: info.attemptId!, releaseMs, holdStartMs }, later);
    expect(shot.shot?.species).toBe("deer");
    expect(shot.shot?.harvest?.pelts).toBe(1);
    const shelf = await readStackAcresInventory(id);
    expect((shelf.meat ?? 0) + (shelf.prime_venison ?? 0)).toBe(3);
    expect(shelf.pelt ?? 0).toBe(1);
    expect(shelf.hunting_tag ?? 0).toBe(0);
    expect(shot.shot!.xp).toBeGreaterThan(0);
    expect((await readStackAcresSkillXp(id)).hunting).toBe(shot.shot!.xp);
  });

  it("settles a shot once: a replay of the same attempt finds the hunt over", async () => {
    const { token, id } = await funded();
    await buyStackAcresHuntingTag(token, T0);
    const { info, releaseMs, holdStartMs, later } = await cleanShotFor(token, id, true);
    await takeStackAcresShot(token, { attemptId: info.attemptId!, releaseMs, holdStartMs }, later);
    const shelf = await readStackAcresInventory(id);
    await expect(
      takeStackAcresShot(token, { attemptId: info.attemptId!, releaseMs, holdStartMs }, later),
    ).rejects.toMatchObject({ status: 409 });
    expect(await readStackAcresInventory(id)).toEqual(shelf);
  });

  it("spooks on a release in the red: nothing credited, the tag kept, the woods quiet", async () => {
    const { token, id } = await funded();
    await buyStackAcresHuntingTag(token, T0);
    const { info, later } = await cleanShotFor(token, id, false);
    const result = await takeStackAcresShot(token, { attemptId: info.attemptId!, releaseMs: 800, holdStartMs: null }, later);
    expect(result.shot?.spooked).toBeDefined();
    expect(result.shot?.harvest).toBeUndefined();
    const shelf = await readStackAcresInventory(id);
    expect(shelf.meat ?? 0).toBe(0);
    expect(shelf.pelt ?? 0).toBe(0);
    expect(shelf.hunting_tag ?? 0).toBe(1);
    expect((await readStackAcresSkillXp(id)).hunting).toBe(0);
    await expect(startStackAcresHunt(token, { assist: false }, later)).rejects.toMatchObject({ status: 409 });
  });

  it("will not take a shot reported faster than the stalk could have gone", async () => {
    const { token, id } = await funded();
    await buyStackAcresHuntingTag(token, T0);
    const { info, releaseMs, holdStartMs } = await cleanShotFor(token, id, true);
    await expect(
      takeStackAcresShot(token, { attemptId: info.attemptId!, releaseMs, holdStartMs }, T0),
    ).rejects.toMatchObject({ status: 400 });
    expect(await hasTags(id)).toBe(1);
  });

  it("will not take a shot for an attempt it never issued, or one that has gone stale", async () => {
    const { token, id } = await funded();
    await buyStackAcresHuntingTag(token, T0);
    const { info, releaseMs, holdStartMs } = await cleanShotFor(token, id, true);
    await expect(
      takeStackAcresShot(token, { attemptId: randomUUID(), releaseMs, holdStartMs }, new Date(T0.getTime() + 20_000)),
    ).rejects.toMatchObject({ status: 409 });
    const stale = new Date(T0.getTime() + 11 * 60_000);
    await expect(
      takeStackAcresShot(token, { attemptId: info.attemptId!, releaseMs, holdStartMs }, stale),
    ).rejects.toMatchObject({ status: 409 });
    expect(await hasTags(id)).toBe(1);
  });

  it("lets a stalk be given up for free", async () => {
    const { token, id } = await funded();
    await buyStackAcresHuntingTag(token, T0);
    const { info, releaseMs, holdStartMs, later } = await cleanShotFor(token, id, true);
    await abandonStackAcresHunt(token, later);
    await expect(
      takeStackAcresShot(token, { attemptId: info.attemptId!, releaseMs, holdStartMs }, later),
    ).rejects.toMatchObject({ status: 409 });
    expect(await hasTags(id)).toBe(1);
  });
});

describe("skills", () => {
  const TREE = "homestead-1";

  async function xpOf(id: string, skill: SkillId): Promise<number> {
    return (await readStackAcresSkillXp(id))[skill];
  }

  async function swingsToFellTree(token: string, tree: string): Promise<number> {
    let swings = 0;
    for (let i = 0; i < 5; i += 1) {
      const result = await chopStackAcresWoodTree(token, tree, T0);
      swings += 1;
      if (result.woodChopped?.felled) break;
    }
    return swings;
  }

  it("starts every skill at nothing, and a read moves nothing", async () => {
    const { token, id } = await funded();
    const view = await readStackAcres(token, T0);
    expect(view.skills).toEqual({ farming: 0, forestry: 0, fishing: 0, husbandry: 0, hunting: 0, fitness: 0 });
    expect(await xpOf(id, "forestry")).toBe(0);
  });

  it("earns Forestry from each swing and a bonus for felling the tree", async () => {
    const { token, id } = await funded();
    await swingsToFellTree(token, TREE);
    expect(await xpOf(id, "forestry")).toBe(3 * SKILL_XP.swing + SKILL_XP.finishingSwing);
    expect((await readStackAcres(token, T0)).skills.forestry).toBe(5);
  });

  it("earns Forestry from mining and from a swing at land being cleared", async () => {
    const { token, id } = await funded();
    await workStackAcresLand(token, LAND_OBSTACLES.cropfields[0].id, T0);
    const cleared = await xpOf(id, "forestry");
    expect(cleared).toBeGreaterThanOrEqual(SKILL_XP.swing);

    let landed = 0;
    for (let i = 0; i < HITS_TO_BREAK; i += 1) {
      const mined = await mineStackAcresStoneNode(token, "stone:mine-1", T0);
      if (mined.stoneMined?.landed) landed += 1;
    }
    expect(landed).toBe(HITS_TO_BREAK);
    expect(await xpOf(id, "forestry")).toBe(cleared + HITS_TO_BREAK * SKILL_XP.swing + SKILL_XP.finishingSwing);
  });

  it("earns nothing for a swing that did not land", async () => {
    const { token, id } = await funded();
    await swingsToFellTree(token, TREE);
    const before = await xpOf(id, "forestry");
    await chopStackAcresWoodTree(token, TREE, T0);
    expect(await xpOf(id, "forestry")).toBe(before);
  });

  it("earns Fishing for a landed fish", async () => {
    const { token, id } = await funded();
    await catchStackAcresFish(token, false, 0.5, T0);
    expect(await xpOf(id, "fishing")).toBe(SKILL_XP.fish);
  });

  it("earns Farming for watering and for bringing in a crop", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "carrot" }, T0);
    const unitId = unitOf(view, "carrot").id;
    const dryAt = new Date(T0.getTime() + 1000);
    await waterStackAcres(token, unitId, dryAt);
    expect(await xpOf(id, "farming")).toBe(SKILL_XP.water);
    expect(await xpOf(id, "husbandry")).toBe(0);
  });

  it("earns Husbandry for feeding and for collecting from an animal", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "cattle" }, T0);
    const unitId = unitOf(view, "cattle").id;
    await adjustStackAcresFeed(id, 2);
    await feedStackAcres(token, unitId, new Date(T0.getTime() + (CATTLE.hungerMs ?? 0) + 60_000));
    expect(await xpOf(id, "husbandry")).toBe(SKILL_XP.feed);

    const ready = await createStackAcresUnit(id, {
      stock: "cattle",
      stake: 0,
      yieldQuantity: STACKACRES_YIELDS.cattle.quantity,
      startedAt: new Date(T0.getTime() - CATTLE.durationMs),
      readyAt: T0,
      lastFedAt: T0,
      lastWateredAt: null,
      permanent: false,
    });
    await harvestStackAcres(token, { unitIds: [ready.id] }, T0);
    expect(await xpOf(id, "husbandry")).toBe(SKILL_XP.feed + SKILL_XP.collect);
    expect(await xpOf(id, "farming")).toBe(0);
  });

  describe("what a level changes", () => {
    it("saves one swing on a tree at Forestry 3, and never more", async () => {
      const plain = await funded();
      expect(await swingsToFellTree(plain.token, TREE)).toBe(3);

      const skilled = await funded();
      await addStackAcresSkillXp(skilled.id, "forestry", xpForLevel(3));
      expect(await swingsToFellTree(skilled.token, TREE)).toBe(2);

      const master = await funded();
      await addStackAcresSkillXp(master.id, "forestry", xpForLevel(10));
      expect(await swingsToFellTree(master.token, TREE)).toBe(2);
    });

    it("saves a swing with a better axe too, and never goes below one", async () => {
      const honed = await funded();
      await upgradeStackAcresAxeLevel(honed.id, 1, 2);
      await addStackAcresSkillXp(honed.id, "forestry", xpForLevel(10));
      expect(await swingsToFellTree(honed.token, TREE)).toBe(1);

      const steel = await funded();
      await upgradeStackAcresAxeLevel(steel.id, 1, 2);
      await upgradeStackAcresAxeLevel(steel.id, 2, 3);
      await addStackAcresSkillXp(steel.id, "forestry", xpForLevel(10));
      expect(await swingsToFellTree(steel.token, TREE)).toBe(1);
    });

    it("never changes what a tree pays, or touches Gold", async () => {
      const plain = await funded();
      const skilled = await funded();
      await addStackAcresSkillXp(skilled.id, "forestry", xpForLevel(10));
      const woodBefore = [(await readStackAcresInventory(plain.id)).wood ?? 0, (await readStackAcresInventory(skilled.id)).wood ?? 0];
      const goldBefore = [await balance(plain.token), await balance(skilled.token)];

      await swingsToFellTree(plain.token, TREE);
      await swingsToFellTree(skilled.token, TREE);

      const gained = [
        ((await readStackAcresInventory(plain.id)).wood ?? 0) - woodBefore[0],
        ((await readStackAcresInventory(skilled.id)).wood ?? 0) - woodBefore[1],
      ];
      expect(gained[1]).toBe(gained[0]);
      expect(gained[0]).toBe(TREE_PAYS);
      expect([await balance(plain.token), await balance(skilled.token)]).toEqual(goldBefore);
    });

    it("never changes what a harvest pays, whatever the Farming and Husbandry level", async () => {
      const results: unknown[] = [];
      for (const level of [0, 10]) {
        const { token, id } = await funded();
        if (level > 0) {
          await addStackAcresSkillXp(id, "farming", xpForLevel(level));
          await addStackAcresSkillXp(id, "husbandry", xpForLevel(level));
        }
        const unit = await createStackAcresUnit(id, {
          stock: "cattle",
          stake: 0,
          yieldQuantity: STACKACRES_YIELDS.cattle.quantity,
          startedAt: new Date(T0.getTime() - CATTLE.durationMs),
          readyAt: T0,
          lastFedAt: T0,
          lastWateredAt: null,
          permanent: false,
        });
        const gold = await balance(token);
        const harvest = (await harvestStackAcres(token, { unitIds: [unit.id] }, T0)).harvest;
        expect(await balance(token)).toBe(gold);
        results.push({ tally: harvest.tally, gross: harvest.gross });
      }
      expect(results[1]).toEqual(results[0]);
    });

    it("leaves a landed fish and its energy the same at any Fishing level", async () => {
      const { token, id } = await funded();
      await addStackAcresSkillXp(id, "fishing", xpForLevel(10));
      const gold = await balance(token);
      const caught = await catchStackAcresFish(token, false, 0.5, T0);
      expect(caught.energy.level).toBe(ENERGY_MAX - FISHING_CAST_ENERGY);
      expect(await balance(token)).toBe(gold);
      expect(levelForXp(await xpOf(id, "fishing"))).toBe(10);
    });
  });

  it("keeps skill XP out of the Gold code", () => {
    for (const file of ["lib/stackacres/skills.ts", "lib/server/stackacres-skill-store.ts"]) {
      const source = readFileSync(join(process.cwd(), file), "utf8");
      expect(source).not.toMatch(/creditGold|adjustGold|gold_ledger|payOutGold/);
    }
  });
});
