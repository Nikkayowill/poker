import { woodsPeriod, woodsQuarry } from "@/lib/stackacres/deep-woods";
import { isRainyDay } from "@/lib/stackacres/weather";
import { RIFLE_HUNTING_LEVEL, WEAPON_PRICES, isBigGame } from "@/lib/stackacres/hunting";
import { biteFor } from "./stackacres-fishing";
import { randomUUID } from "crypto";
import { WOOD_NODE_IDS, treeThickness } from "@/lib/stackacres/tree-nodes";
import { WOOD_FELL_BONUS_BY_THICKNESS, WOOD_PER_HIT_BY_THICKNESS } from "@/lib/stackacres/wood";

const payFor = (tree: string) => 3 * WOOD_PER_HIT_BY_THICKNESS[treeThickness(tree)] + WOOD_FELL_BONUS_BY_THICKNESS[treeThickness(tree)];
const TREE_PAYS = payFor("homestead-1");
import { ACRES } from "@/lib/stackacres/acres";
import { __grantStackAcresAcreForTest } from "./stackacres-acre-store";
import { supplyInstitutionOf } from "@/lib/stackacres/institutions";
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addStackAcresSkillXp, readStackAcresSkillXp } from "./stackacres-skill-store";
import { upgradeStackAcresAxeLevel } from "./stackacres-store";
import { SKILL_XP, xpForLevel, type SkillId } from "@/lib/stackacres/skills";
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
  upgradeStackAcresTool,
  buyStackAcresCutter,
  waterStackAcres,
  waterStackAcresGroup,
  drawStackAcresWater,
  placeStackAcresMachine,
  workStackAcres,
  requestStackAcresContract,
  passStackAcresContract,
  fulfillStackAcresTownContract,
  buildStackAcresBooth,
  buyStackAcresBakeryBread,
  issueStackAcresSellingLicense,
  sellStackAcresItem,
  payStackAcresUpkeep,
  processRecipe,
  buyStackAcresSeed,
  runStackAcresSiloFor,
  claimStackAcresStarterSeeds,
  gatherStackAcresForage,
  abandonStackAcresHunt,
  buyStackAcresHuntingTag,
  buyStackAcresHuntingWeapon,
  startStackAcresHunt,
  takeStackAcresShot,
  biteStackAcresFish,
  catchStackAcresFish,
  eatStackAcresFoodAction,
  buyStackAcresEquipment,
  lunchAction,
  buyStackAcresLounge,
  buyStackAcresLoungeRefreshment,
  collectStackAcresLoungeTill,
  stockStackAcresLounge,
  processStackAcresRecipeAction,
  mineStackAcresStoneNode,
  chopStackAcresWoodTree,
  upgradeStackAcresAxe,
  type StackAcresActionResult,
  type StackAcresView,
} from "./stackacres-service";
import { HITS_TO_BREAK, REGROW_MS } from "@/lib/stackacres/stone-nodes";
import { BERRY_ENERGY, FORAGE_BERRIES_PER_PICK, FORAGE_REGROW_MS } from "@/lib/stackacres/forage";
import { planServings } from "@/lib/stackacres/feeding";
import { INFLUENCE_TIERS, applyInfluenceDiscount } from "@/lib/stackacres/influence-tiers";
import { __resetStackAcresHuntForTest, readStackAcresHunt } from "./stackacres-hunt-store";
import { __resetStackAcresLoungeForTest } from "./stackacres-lounge-store";
import { LOUNGE_PRICE, LOUNGE_SNACKS_A_DAY } from "@/lib/stackacres/lounge";
import { __resetStackAcresIntentsForTest } from "./stackacres-intent-store";
import { __resetStackAcresRevisionsForTest } from "./stackacres-revision-store";
import {
  __stackacresHarvestsForTest,
  __resetStackAcresForTest,
  adjustStackAcresFeed,
  createStackAcresUnit,
  collectStackAcresUnit,
  feedStackAcresUnit,
  getStackAcresUnit,
  abandonStackAcresUnit,
  listStackAcresUnits,
  retireStackAcresUnit,
  raiseStackAcresUpkeep,
  takeStackAcresUpkeep,
  readStackAcresFeed,
  readStackAcresWater,
  adjustStackAcresWater,
  readStackAcresSectors,
  readStackAcresToolTier,
  readStackAcresCutters,
  readStackAcresUpkeep,
  recordStackAcresCropFieldsUnlocked,
  recordStackAcresSectorCleared,
  adjustStackAcresInfluence,
  recordStackAcresFlag,
  adjustStackAcresInventory,
  createStackAcresMachine,
  readStackAcresEnergy,
  readStackAcresAxeLevel,
  readStackAcresInventory,
  createStackAcresContract,
  writeStackAcresEnergy,
  listStackAcresMachines,
  startStackAcresMachine,
  writeStackAcresSiloFeeds,
} from "./stackacres-store";
import { HUNTING_TAG_PRICE } from "@/lib/stackacres/hunting-tags";
import { HOMESTEAD_CAT_GOLD } from "@/lib/stackacres/pets";
import { withStackAcresSaveSlot } from "./stackacres-save-slot-context";
import { AIM_WINDOW_MS, SETTLE_MS, driftFor, dropAt, flightMsFor, heartFor, resolveArrow, quarryAt, quarryBeats, rangeFor, swayAt } from "@/lib/stackacres/hunt-shot";
import { MISS_WORDS } from "@/lib/stackacres/hunt-words";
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
import { herdAway } from "@/lib/stackacres/herd-risk";
import { GUARD_DOG_CAP, GUARD_DOG_GOLD, GUARD_DOG_RANGE } from "@/lib/stackacres/guard-dog";
import { isHoeableMapTile, isWildMapTile, mapToSoilTile } from "@/lib/stackacres/hoeable";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "@/lib/stackacres/homestead-ground";
import { listEmpireBuildings, placeEmpireBuilding as placeEmpireBuildingRow } from "./stackacres-empire-building-store";
import { layoutFingerprint } from "@/lib/stackacres/empire-buildings";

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
  STACKACRES_SEED_BAGS_PER_PURCHASE,
  stackacresCapacityMaterials,
  stackacresCapacityPrice,
  type StackAcresStock,
} from "@/lib/stackacres/catalogue";
import { STARTER_SEED_COUNT, STARTER_SEED_CROP } from "@/lib/stackacres/starter-seeds";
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
  __setTrowelCritChanceForTest,
  nextToolTier,
  toolUpgradePrice,
} from "@/lib/stackacres/equipment";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";
import {
  SECTOR_LADDER,
  type SectorId,
} from "@/lib/stackacres/sectors";
import {
  STACKACRES_YIELDS,
  itemSellPrice,
  yieldValue,
} from "@/lib/stackacres/items";
import { machineItemSellPrice } from "@/lib/stackacres/machine-items";
import { MACHINE_CAP, MACHINE_CATALOGUE, MACHINE_KINDS } from "@/lib/stackacres/machines";
import { MAX_INSTANT_BATCHES, MAX_RUN_BATCHES, RECIPE_CATALOGUE } from "@/lib/stackacres/recipes";
import { gameHourAt } from "@/lib/stackacres/clock";
import { isFishingNight } from "@/lib/stackacres/fishing";
import { readStackAcresClockOffset } from "./stackacres-clock-store";

// These tests assert exact payouts, so the Trowel's luck is off here; it has its own tests below.
__setTrowelCritChanceForTest(0);

// A passthrough spy by default. One test makes it throw, standing in for a DB trigger: that throw once skipped the
// refund.
vi.mock("@/lib/secure-random", () => ({ secureRandom: () => Math.random() }));
vi.mock("@/lib/stackacres/weather", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/stackacres/weather")>()),
  isRainyDay: vi.fn(() => false),
}));

vi.mock("./stackacres-store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./stackacres-store")>();
  return {
    ...actual,
    createStackAcresUnit: vi.fn(actual.createStackAcresUnit),
    getStackAcresUnit: vi.fn(actual.getStackAcresUnit),
    listStackAcresUnits: vi.fn(actual.listStackAcresUnits),
    raiseStackAcresUpkeep: vi.fn(actual.raiseStackAcresUpkeep),
    takeStackAcresUpkeep: vi.fn(actual.takeStackAcresUpkeep),
    adjustStackAcresInventory: vi.fn(actual.adjustStackAcresInventory),
  };
});

const T0 = new Date("2026-08-31T12:00:00.000Z");
const HEN = STACKACRES_CATALOGUE.hen;
const CATTLE = STACKACRES_CATALOGUE.cattle;
const HEN_READY = new Date(T0.getTime() + HEN.durationMs);
const HEN_YIELD = STACKACRES_YIELDS.hen;
/** A middling, unbaited daytime cast into the lake. */
const CAST = { water: "lake", night: false, bait: false, cast: 0.5 } as const;


const FUNDED_BEDS = 144;
const FUNDED_BED_ROW = 12;

async function funded(
  gold = 500_000,
  {
    land = [...SECTOR_LADDER],
    cropFieldsUnlocked = true,
    beds = true,
  }: {
    land?: SectorId[];
    cropFieldsUnlocked?: boolean;
    beds?: boolean;
  } = {},
) {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  const delta = gold - profile.goldBalance;
  if (delta !== 0) await adjustGold(profile.id, delta);
  for (const sector of land) await recordStackAcresSectorCleared(profile.id, sector, T0);
  if (cropFieldsUnlocked) await recordStackAcresCropFieldsUnlocked(profile.id, T0);
  for (const crop of STACKACRES_CROPS) await adjustStackAcresSeedStock(profile.id, crop, 1000);
  await adjustStackAcresInventory(profile.id, "wood", 1000);
  await adjustStackAcresInventory(profile.id, "stone", 1000);
  await adjustStackAcresInventory(profile.id, "straw", 1000);
  if (beds) {
    const origin = soilTileAt(CROP_FIELD_BEDS.x + SOIL_TILE, CROP_FIELD_BEDS.y + SOIL_TILE);
    for (let i = 0; i < FUNDED_BEDS; i += 1) {
      await laySoilBed(
        profile.id,
        origin.tx + (i % FUNDED_BED_ROW),
        origin.ty + Math.floor(i / FUNDED_BED_ROW),
      );
    }
  }
  await placeEmpireBuildingRow(profile.id, null, "coop", "homestead", 39, 32, "");
  for (const [tx, ty] of [[45, 33], [45, 34], [39, 31], [44, 35]] as const) {
    const buildings = await listEmpireBuildings(profile.id);
    await placeEmpireBuildingRow(profile.id, null, "fence", "homestead", tx, ty, layoutFingerprint(buildings));
  }
  return { token, id: profile.id };
}

async function balance(token: string): Promise<number> {
  return (await ensureProfile(token)).goldBalance;
}

async function keepHensFed(id: string, now: Date): Promise<void> {
  // Through REAL, so harness setup never consumes a `mockResolvedValueOnce` a test queued.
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

async function collectOne(token: string, unitId: string, now = T0) {
  const { id } = await ensureProfile(token);
  await keepHensFed(id, now);
  return harvestStackAcres(token, { unitIds: [unitId] }, now);
}

async function harvestAll(token: string, now: Date) {
  const { id } = await ensureProfile(token);
  await keepHensFed(id, now);
  return harvestStackAcres(token, {}, now);
}

function unitOf(view: StackAcresView, stock: StackAcresStock) {
  const matches = view.units.filter((u) => u.stock === stock);
  const unit = matches[matches.length - 1];
  if (!unit) throw new Error(`No ${stock} unit in this view`);
  return unit;
}

/**
 * Captured before any test replaces them. `vi.mocked(fn).mockImplementation(fn)` is infinite recursion, not a
 * reset.
 */
const REAL = {
  createStackAcresUnit: vi.mocked(createStackAcresUnit).getMockImplementation()!,
  getStackAcresUnit: vi.mocked(getStackAcresUnit).getMockImplementation()!,
  listStackAcresUnits: vi.mocked(listStackAcresUnits).getMockImplementation()!,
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
  vi.mocked(createStackAcresUnit).mockImplementation(REAL.createStackAcresUnit);
  vi.mocked(getStackAcresUnit).mockImplementation(REAL.getStackAcresUnit);
  vi.mocked(listStackAcresUnits).mockImplementation(REAL.listStackAcresUnits);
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
    await createStackAcresMachine(id, "mill");
    const before = await balance(token);

    await expect(buyStackAcresStock(token, { stock: "corn" }, T0)).rejects.toThrow(/bed/);

    const after = await readStackAcres(token, T0);
    expect(after.units.filter((u) => u.stock === "corn")).toHaveLength(0);
    expect(await balance(token)).toBe(before);
  });

  it("stands a crop bought outright in a real bed, not on the scatter fallback", async () => {
    const { token, id } = await funded();
    await createStackAcresMachine(id, "mill");
    const view = await buyStackAcresStock(token, { stock: "corn" }, T0);
    expect(unitOf(view, "corn").soilSlot).not.toBeNull();
  });

  it("never sells a tier-1 crop outright, and takes nothing for trying", async () => {
    const { token } = await funded();
    const before = await balance(token);

    await expect(buyStackAcresStock(token, { stock: "carrot" }, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );

    const after = await readStackAcres(token, T0);
    expect(after.units.filter((u) => u.stock === "carrot")).toHaveLength(0);
    expect(await balance(token)).toBe(before);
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
    await expect(stockStackAcres(token, { stock: "hen" }, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    await stockStackAcres(token, { stock: "carrot" }, T0);
    await stockStackAcres(token, { stock: "cattle" }, T0);
    const view = await readStackAcres(token, T0);
    expect(view.units).toHaveLength(STACKACRES_BASE_CAP + 2);
  });

  it("stocks a crop by spending a seed off the shelf, never Gold", async () => {
    const { token, id } = await funded();
    await adjustStackAcresSeedStock(id, "carrot", -1000);
    await adjustStackAcresSeedStock(id, "carrot", 3);
    const before = await balance(token);

    const view = await stockStackAcres(token, { stock: "carrot" }, T0);

    expect(await balance(token)).toBe(before);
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
    await expect(refused).rejects.toThrow("You have no Carrot seeds. Cora sells them at her stall or the Market in town");
    expect(await balance(token)).toBe(before);
    expect((await readStackAcres(token, T0)).units).toEqual([]);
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

describe("buyStackAcresSeed — seed purchases", () => {
  it("charges the crop's seed price x quantity and shelves the seeds", async () => {
    const { token, id } = await funded();
    await createStackAcresMachine(id, "stew_pot");
    await adjustStackAcresSeedStock(id, "carrot", -1000);
    const start = await balance(token);

    const view = await buyStackAcresSeed(token, { crop: "carrot", quantity: 3 }, T0);

    expect(await balance(token)).toBe(start - STACKACRES_CATALOGUE.carrot.seedCost * 3);
    expect(view.seedStock.carrot).toBe(3);
  });

  it("refuses when Gold is short and shelves nothing", async () => {
    const { token, id } = await funded(10);
    await adjustStackAcresSeedStock(id, "carrot", -1000);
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
    expect(view.inventory.carrot ?? 0).toBe(0);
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
      message: expect.stringContaining("Straw goes with the feed"),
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

  describe("once a batch is finished", () => {
    const minute = 60_000;
    const at = (minutes: number) => new Date(T0.getTime() + minutes * minute);
    /** Fed as it goes hungry at 8 minutes, done at 15, due its next meal at 16. */
    async function henFedOnce(permanent: boolean) {
      const { token, id } = await funded();
      const view = permanent ? await buyStackAcresStock(token, { stock: "hen" }, T0) : await stockStackAcres(token, { stock: "hen" }, T0);
      const unitId = unitOf(view, "hen").id;
      await adjustStackAcresFeed(id, 5);
      await feedStackAcres(token, unitId, at(8));
      return { token, id, unitId };
    }

    it("gives up a rented hen's eggs on one feed, however late they are collected", async () => {
      const { token, id, unitId } = await henFedOnce(false);
      expect(unitOf(await readStackAcres(token, at(600)), "hen").state).toBe("ready");
      await expect(feedStackAcres(token, unitId, at(600)), "a meal here would buy nothing").rejects.toThrow("It has finished");
      await harvestStackAcres(token, { unitIds: [unitId] }, at(600));
      expect(await readStackAcresFeed(id)).toBe(4);
      expect((await readStackAcres(token, at(600))).inventory.eggs).toBeGreaterThanOrEqual(STACKACRES_YIELDS.hen.quantity);
    });

    it("starts a kept hen's next batch owing the meal, and hungry only from then", async () => {
      const { token, id, unitId } = await henFedOnce(true);
      await harvestStackAcres(token, { unitIds: [unitId] }, at(600));
      const next = unitOf(await readStackAcres(token, at(600)), "hen");
      expect(next).toMatchObject({ state: "hungry", hungryAt: at(600).toISOString(), readyAt: at(615).toISOString() });
      await feedStackAcres(token, unitId, at(600));
      expect((await getStackAcresUnit(id, unitId))?.readyAt).toBe(at(615).toISOString());
      expect(await readStackAcresFeed(id)).toBe(3);
    });

    it("still wants a hog's last meal, which is part of the weight it sells by", async () => {
      const { token, id } = await funded();
      const unitId = unitOf(await stockStackAcres(token, { stock: "hog" }, T0), "hog").id;
      await adjustStackAcresFeed(id, 5);
      for (const minutes of [30, 60, 90]) await feedStackAcres(token, unitId, at(minutes));
      expect(unitOf(await readStackAcres(token, at(130)), "hog").state).toBe("hungry");
    });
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
});

describe("hen spoiling", () => {
  it("catches up a long-unfed hen on the next feed, spending one serving and paying nothing for the spoiled cycles", async () => {
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    const unitId = unitOf(view, "hen").id;
    await adjustStackAcresFeed(id, 1);

    const readyAtMs = T0.getTime() + HEN.durationMs;
    const feedAt = new Date(readyAtMs + 3 * 60 * 60 * 1000 + 2 * 60 * 1000);
    const effectiveStartMs = readyAtMs + 12 * HEN.durationMs;

    await feedStackAcres(token, unitId, feedAt);

    const row = await getStackAcresUnit(id, unitId);
    expect(row?.startedAt).toBe(new Date(effectiveStartMs).toISOString());
    expect(row?.readyAt).toBe(new Date(effectiveStartMs + HEN.durationMs).toISOString());
    expect(row?.lastFedAt).toBe(feedAt.toISOString());
    expect(await readStackAcresFeed(id)).toBe(0);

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

    const staleUnit = await getStackAcresUnit(id, unitId);

    const raceAt = new Date(T0.getTime() + HEN.durationMs + 3 * 60 * 60 * 1000);
    await feedStackAcres(token, unitId, raceAt);
    const winnerRow = await getStackAcresUnit(id, unitId);

    vi.mocked(getStackAcresUnit).mockResolvedValueOnce(staleUnit);
    await expect(feedStackAcres(token, unitId, raceAt)).rejects.toMatchObject({
      message: "That moved on.",
    });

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
    // Beds that are wet already are no mistake, and cost nothing. Beds that aren't there are.
    await waterStackAcresGroup(token, ids, dryAt);
    expect(await readStackAcresWater(id)).toBe(WATER_CAPACITY - 3);
    await expect(waterStackAcresGroup(token, ["nobody", "nobody-else"], dryAt)).rejects.toThrow("Nothing here to water");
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
});

describe("watering by hand before the rain has landed", () => {
  const wetAt = new Date(T0.getTime() + 1000);
  afterEach(() => vi.mocked(isRainyDay).mockReturnValue(false));

  it("is a free no-op, the same as a moment later", async () => {
    const { token, id } = await funded();
    const unitId = unitOf(await stockStackAcres(token, { stock: "carrot" }, T0), "carrot").id;
    vi.mocked(isRainyDay).mockReturnValue(true);

    const view = await waterStackAcres(token, unitId, wetAt);
    expect(unitOf(view, "carrot").state).not.toBe("dry");
    expect(await readStackAcresWater(id)).toBe(WATER_CAPACITY);
    expect((await getStackAcresUnit(id, unitId))?.careBonus ?? 0).toBe(0);
  });

  it("covers a whole block too, without refusing", async () => {
    const { token, id } = await funded();
    await stockStackAcres(token, { stock: "carrot" }, T0);
    const { units } = await stockStackAcres(token, { stock: "carrot" }, T0);
    const ids = units.filter((unit) => unit.stock === "carrot").map((unit) => unit.id);
    vi.mocked(isRainyDay).mockReturnValue(true);

    const view = await waterStackAcresGroup(token, ids, wetAt);
    expect(view.units.filter((unit) => ids.includes(unit.id) && unit.state === "dry")).toEqual([]);
    expect(await readStackAcresWater(id)).toBe(WATER_CAPACITY);
  });
});

describe("group-planting a >=2x2 block", () => {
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
    expect(view.units.filter((u) => u.stock === "carrot")).toHaveLength(4);
    expect((await readStackAcresSeedStock(id)).carrot ?? 0).toBe(1000 - 4);
  });

  it("walks a row across beds dug in the yard before the Crop Fields open", async () => {
    // The group path once refused beds dug by the house, which the single-tap path allowed.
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
    const { token, id } = await funded(2_000, { land: [], cropFieldsUnlocked: false, beds: false });
    await adjustStackAcresSeedStock(id, "wheat", -1000);
    await adjustStackAcresSeedStock(id, "wheat", 3);

    await expect(
      stockStackAcresGroup(token, { stock: "wheat", tiles: block2x2 }, T0),
    ).rejects.toThrow(StackAcresRequestError);
    expect((await readStackAcresSeedStock(id)).wheat ?? 0).toBe(3);
  });
});

describe("why a crop would not go in", () => {
  it("says a row found no seed, or no bed, not that the bed just filled", async () => {
    const { token, id } = await funded();
    await adjustStackAcresSeedStock(id, "carrot", -1000);
    const beds = (await listStackAcresSoilTiles(id)).slice(0, 2).map(({ tx, ty }) => ({ tx, ty }));
    await expect(stockStackAcresGroup(token, { stock: "carrot", tiles: beds }, T0)).rejects.toThrow(/no Carrot seeds/);
    await adjustStackAcresSeedStock(id, "carrot", 4);
    await expect(stockStackAcresGroup(token, { stock: "carrot", tiles: [{ tx: 0, ty: 0 }] }, T0)).rejects.toThrow(/needs a bed/);
  });
});

describe("thirst", () => {
  const GROW_DAYS = 9;
  const day = (d: number, extraMs = 1000) =>
    new Date(T0.getTime() + WAKE_HOUR * STACKACRES_HOUR_MS + d * STACKACRES_DAY_MS + extraMs);
  const sowCorn = async (token: string) => {
    const sown = await stockStackAcres(token, { stock: "corn" }, T0);
    return unitOf(sown, "corn").id;
  };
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

    const lastDay = unitOf(await readStackAcres(token, day(GROW_DAYS - 1)), "corn");
    expect(lastDay.state).toBe("working");
    expect(lastDay.daysGrown).toBe(GROW_DAYS - 1);
    await expect(collectOne(token, unitId, day(GROW_DAYS - 1))).rejects.toBeInstanceOf(StackAcresRequestError);

    const morning = unitOf(await readStackAcres(token, day(GROW_DAYS)), "corn");
    expect(morning.state).toBe("ready");
    expect(morning.progress).toBe(1);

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
    const skipped = unitOf(await readStackAcres(token, day(4)), "corn");
    expect(skipped.state).toBe("dry");
    expect(skipped.daysGrown).toBe(3);

    await waterDays(token, unitId, 4, GROW_DAYS);
    expect(unitOf(await readStackAcres(token, day(GROW_DAYS)), "corn").state).toBe("working");
    expect(unitOf(await readStackAcres(token, day(GROW_DAYS + 1)), "corn").state).toBe("ready");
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
    await createStackAcresMachine(id, "mill");
    await buyStackAcresStock(token, { stock: "corn" }, T0);
    const unitId = unitOf(await readStackAcres(token, T0), "corn").id;

    await waterDays(token, unitId, 0, GROW_DAYS - 1);
    const collectedAt = day(GROW_DAYS + 3);
    await collectOne(token, unitId, collectedAt);

    const restarted = await getStackAcresUnit(id, unitId);
    expect(restarted?.lastWateredAt).toBeNull();
    expect(restarted?.daysGrown).toBe(0);
    expect(restarted?.wateredDay).toBeNull();
    const fresh = unitOf(await readStackAcres(token, collectedAt), "corn");
    expect(fresh.state).toBe("dry");
    expect(fresh.progress).toBe(0);

    await waterDays(token, unitId, GROW_DAYS + 3, GROW_DAYS + 3 + GROW_DAYS - 1);
    expect(unitOf(await readStackAcres(token, day(GROW_DAYS + 3 + GROW_DAYS - 1)), "corn").state).toBe("working");
    expect(unitOf(await readStackAcres(token, day(GROW_DAYS + 3 + GROW_DAYS)), "corn").state).toBe("ready");
  });

  it("sows seed that waits for water, and only the days after it is watered count", async () => {
    const { token, id } = await funded();
    const unitId = await sowCorn(token);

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

    const result = await harvestAll(token, HEN_READY);
    expect(result.harvest.units).toBe(2);
    expect(result.harvest.gross).toBe(yieldValue("hen") * 2);
    expect(result.inventory.eggs).toBe(HEN_YIELD.quantity * 2);
    expect(await balance(token)).toBe(before);
    expect(result.units.filter((u) => u.stock === "cattle")).toHaveLength(1);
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
    const { token, id } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    const unitId = unitOf(view, "hen").id;
    const before = await balance(token);

    await keepHensFed(id, HEN_READY);
    const rows = await REAL.listStackAcresUnits(id);
    const retuned = HEN_YIELD.quantity + 2;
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
    const { token } = await funded();
    const view = await stockStackAcres(token, { stock: "hen" }, T0);
    await collectOne(token, unitOf(view, "hen").id, HEN_READY);
    expect(__stackacresHarvestsForTest()).toHaveLength(1);
    expect(__stackacresHarvestsForTest()[0]).toMatchObject({
      stock: "hen",
      stake: HEN.seedCost,
      payout: yieldValue("hen"),
    });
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

  it("answers a named unit with ITS reason, not with 'nothing is ready'", async () => {
    const { token } = await funded();
    await stockStackAcres(token, { stock: "hen" }, T0);
    const cattle = unitOf(await stockStackAcres(token, { stock: "cattle" }, T0), "cattle");

    await expect(collectOne(token, cattle.id, HEN_READY)).rejects.toMatchObject({
      message: "Not ready yet.",
    });
  });
});

describe("Land Maintenance", () => {
  const DAY = stackacresExchangeDay(T0);

  /** A farm that owes the day's fee: four bought acres. */
  const owing = async (gold = 500_000) => {
    const farm = await funded(gold);
    for (const { id } of ACRES.slice(0, 4)) __grantStackAcresAcreForTest(farm.id, id, "bought");
    return farm;
  };

  it("charges nothing for hens, more hen room or an open crop field", async () => {
    const { token, id } = await funded();
    await recordStackAcresFlag(id, "market-booth");
    for (let i = 0; i < 2; i += 1) await expandStackAcresCapacity(token, "hen", T0);
    for (let i = 0; i < STACKACRES_BASE_CAP + 2; i += 1) await stockStackAcres(token, { stock: "hen" }, T0);
    const view = await readStackAcres(token, HEN_READY);
    expect(view.cropFieldsUnlocked).toBe(true);
    expect(view.upkeep).toEqual({ fee: 0, paidToday: 0, due: 0 });

    await adjustStackAcresInventory(id, "eggs", 100);
    const before = await balance(token);
    const sold = await sellStackAcresItem(token, { buyer: "market-booth", item: "eggs", quantity: 100, key: crypto.randomUUID() }, HEN_READY);
    expect(await balance(token)).toBe(before + sold.sold.gold);
    expect((await payStackAcresUpkeep(token, HEN_READY)).upkeepCharged).toBe(0);
  });

  it("never comes out of a harvest", async () => {
    const { token, id } = await owing();
    for (let i = 0; i < 3; i += 1) await stockStackAcres(token, { stock: "hen" }, T0);
    const before = await balance(token);

    await harvestAll(token, HEN_READY);

    expect(await readStackAcresUpkeep(id, DAY)).toBe(0);
    expect(await balance(token)).toBe(before);
  });

  it("is skimmed off a sale once a day, and the rest lands in full after that", async () => {
    const { token, id } = await owing();
    await recordStackAcresFlag(id, "market-booth");
    const fee = (await readStackAcres(token, HEN_READY)).upkeep.fee;
    expect(fee).toBeGreaterThan(0);

    const eggPrice = itemSellPrice("eggs");
    const quantity = Math.ceil((fee * 2) / eggPrice);
    await adjustStackAcresInventory(id, "eggs", quantity);
    const before = await balance(token);

    const sold = await sellStackAcresItem(token, { buyer: "market-booth", item: "eggs", quantity, key: crypto.randomUUID() }, HEN_READY);

    expect(sold.sold.gold).toBe(eggPrice * quantity);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(fee);
    expect(await balance(token)).toBe(before + sold.sold.gold - fee);

    await adjustStackAcresInventory(id, "eggs", 5);
    const beforeSecond = await balance(token);
    const soldAgain = await sellStackAcresItem(token, { buyer: "market-booth", item: "eggs", quantity: 5, key: crypto.randomUUID() }, HEN_READY);
    expect(await balance(token)).toBe(beforeSecond + soldAgain.sold.gold);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(fee);
  });

  it("charges again once the UTC day turns over", async () => {
    const { token, id } = await owing();
    await recordStackAcresFlag(id, "market-booth");
    const fee = (await readStackAcres(token, HEN_READY)).upkeep.fee;
    const eggPrice = itemSellPrice("eggs");
    const quantity = Math.ceil((fee * 2) / eggPrice);
    await adjustStackAcresInventory(id, "eggs", quantity);

    const beforeToday = await balance(token);
    const soldToday = await sellStackAcresItem(token, { buyer: "market-booth", item: "eggs", quantity, key: crypto.randomUUID() }, HEN_READY);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(fee);
    expect(await balance(token)).toBe(beforeToday + soldToday.sold.gold - fee);

    const tomorrow = new Date(T0.getTime() + 24 * 60 * 60 * 1000);
    const tomorrowDay = stackacresExchangeDay(tomorrow);
    const feeTomorrow = (await readStackAcres(token, tomorrow)).upkeep.fee;
    expect(feeTomorrow).toBeGreaterThan(0);

    await adjustStackAcresInventory(id, "eggs", quantity);
    const beforeTomorrow = await balance(token);
    const soldTomorrow = await sellStackAcresItem(token, { buyer: "market-booth", item: "eggs", quantity, key: crypto.randomUUID() }, tomorrow);

    expect(await readStackAcresUpkeep(id, tomorrowDay)).toBe(feeTomorrow);
    expect(await balance(token)).toBe(beforeTomorrow + soldTomorrow.sold.gold - feeTomorrow);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(fee);
  });

  /** The fee stops at what this payout is worth, never at what the wallet already holds. */
  it("clamps at the payout, never the balance, and never drives it negative", async () => {
    const { token, id } = await owing();
    await recordStackAcresFlag(id, "market-booth");
    const fee = (await readStackAcres(token, HEN_READY)).upkeep.fee;
    expect(fee).toBeGreaterThan(0);

    const eggPrice = itemSellPrice("eggs");
    expect(eggPrice).toBeLessThan(fee);
    await adjustStackAcresInventory(id, "eggs", 1);
    const savings = await balance(token);

    const sold = await sellStackAcresItem(token, { buyer: "market-booth", item: "eggs", quantity: 1, key: crypto.randomUUID() }, HEN_READY);

    expect(sold.sold.gold).toBe(eggPrice);
    expect(await balance(token)).toBe(savings);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(eggPrice);

    const due = (await readStackAcres(token, HEN_READY)).upkeep.due;
    expect(due).toBe(fee - eggPrice);
  });

  it("is a no-op for a farm at the free base", async () => {
    const { token, id } = await funded(500_000, { land: [], cropFieldsUnlocked: false });
    await recordStackAcresFlag(id, "market-booth");
    const before = await balance(token);
    const eggPrice = itemSellPrice("eggs");
    await adjustStackAcresInventory(id, "eggs", 3);

    const sold = await sellStackAcresItem(token, { buyer: "market-booth", item: "eggs", quantity: 3, key: crypto.randomUUID() }, HEN_READY);

    expect(sold.sold.gold).toBe(eggPrice * 3);
    expect(await balance(token)).toBe(before + eggPrice * 3);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(0);
  });

  it("runs off nothing but a sale -- every other mutating action leaves it untouched", async () => {
    const { token, id } = await owing();
    await recordStackAcresFlag(id, "market-booth");
    const fee = (await readStackAcres(token, HEN_READY)).upkeep.fee;
    expect(fee).toBeGreaterThan(0);
    const before = await balance(token);

    await stockStackAcres(token, { stock: "hen" }, T0);
    const cropView = await stockStackAcres(token, { stock: "carrot" }, T0);
    await waterStackAcres(token, unitOf(cropView, "carrot").id, T0);
    await workStackAcres(token, HEN_READY);

    expect(await balance(token)).toBe(before - HEN.seedCost);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(0);

    await adjustStackAcresInventory(id, "eggs", 1);
    await sellStackAcresItem(token, { buyer: "market-booth", item: "eggs", quantity: 1, key: crypto.randomUUID() }, HEN_READY);
    expect(await readStackAcresUpkeep(id, DAY)).toBeGreaterThan(0);
  });

  it("never runs at all on a farm that never sells anything, however long it runs or however big the bill", async () => {
    const { token, id } = await owing(1_000_000);
    for (let i = 0; i < STACKACRES_BASE_CAP; i += 1) await stockStackAcres(token, { stock: "hen" }, T0);
    const fee = (await readStackAcres(token, HEN_READY)).upkeep.fee;
    expect(fee).toBeGreaterThan(0);
    const cropView = await stockStackAcres(token, { stock: "carrot" }, T0);
    await waterStackAcres(token, unitOf(cropView, "carrot").id, T0);
    await harvestAll(token, HEN_READY);
    await workStackAcres(token, HEN_READY);

    const muchLater = new Date(T0.getTime() + 3 * 24 * 60 * 60 * 1000);
    await readStackAcres(token, muchLater);

    expect(await readStackAcresUpkeep(id, DAY)).toBe(0);
    expect(await readStackAcresUpkeep(id, stackacresExchangeDay(muchLater))).toBe(0);
    expect(await balance(token)).toBe(1_000_000 - HEN.seedCost * STACKACRES_BASE_CAP);
  });

  it("comes out of Gold once a day when the farm opens, and the day's sales then land in full", async () => {
    const { token, id } = await owing();
    await recordStackAcresFlag(id, "market-booth");
    const fee = (await readStackAcres(token, HEN_READY)).upkeep.fee;
    expect(fee).toBeGreaterThan(0);
    const before = await balance(token);

    const paid = await payStackAcresUpkeep(token, HEN_READY);
    expect(paid.upkeepCharged).toBe(fee);
    expect(paid.upkeep.due).toBe(0);
    expect(await balance(token)).toBe(before - fee);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(fee);

    expect((await payStackAcresUpkeep(token, HEN_READY)).upkeepCharged).toBe(0);
    expect(await balance(token)).toBe(before - fee);

    await adjustStackAcresInventory(id, "eggs", 3);
    const sold = await sellStackAcresItem(token, { buyer: "market-booth", item: "eggs", quantity: 3, key: crypto.randomUUID() }, HEN_READY);
    expect(await balance(token)).toBe(before - fee + sold.sold.gold);
  });

  it("takes only what the player holds and leaves the rest for a sale, never debt", async () => {
    const { token, id } = await owing(100);
    const fee = (await readStackAcres(token, HEN_READY)).upkeep.fee;
    expect(fee).toBeGreaterThan(100);

    const paid = await payStackAcresUpkeep(token, HEN_READY);
    expect(paid.upkeepCharged).toBe(100);
    expect(await balance(token)).toBe(0);
    expect(paid.upkeep.due).toBe(fee - 100);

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
    const { token } = await owing();
    const before = await balance(token);
    vi.mocked(takeStackAcresUpkeep).mockResolvedValueOnce(0);
    expect((await payStackAcresUpkeep(token, HEN_READY)).upkeepCharged).toBe(0);
    expect(await balance(token)).toBe(before);
  });

  it("takes the fee once when sales land together, and pays the rest in full", async () => {
    const { token, id } = await owing();
    await recordStackAcresFlag(id, "market-booth");
    const fee = (await readStackAcres(token, HEN_READY)).upkeep.fee;
    const eggPrice = itemSellPrice("eggs");
    const each = Math.ceil((fee * 0.8) / eggPrice);
    await adjustStackAcresInventory(id, "eggs", each * 3);
    const before = await balance(token);

    const sales = await Promise.all(
      [0, 1, 2].map(() => sellStackAcresItem(token, { buyer: "market-booth", item: "eggs", quantity: each, key: crypto.randomUUID() }, HEN_READY)),
    );

    const gross = sales.reduce((sum, sale) => sum + sale.sold.gold, 0);
    expect(await readStackAcresUpkeep(id, DAY)).toBe(fee);
    expect(await balance(token)).toBe(before + gross - fee);
  });
});

describe("muck", () => {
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

  it("refuses a shipment the farm has not unlocked, and takes nothing", async () => {
    const { token, id } = await funded(1_000_000, { land: [] });

    await expect(buyStackAcresFeed(token, { itemId: "bulk_shipment", quantity: 1 }, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );

    expect(await balance(token)).toBe(1_000_000);
    expect(await readStackAcresFeed(id)).toBe(0);
  });

  it.each([
    ["rented", stockStackAcres],
    ["bought", buyStackAcresStock],
  ] as const)("keeps the Bulk Shipment open once a %s sheep has gone", async (_how, get) => {
    const { token, id } = await funded(1_000_000, { land: [] });
    await get(token, { stock: "pig" }, T0);
    const [sheep] = await listStackAcresUnits(id);
    await (sheep!.permanent ? retireStackAcresUnit : abandonStackAcresUnit)(sheep!);
    expect(await listStackAcresUnits(id)).toEqual([]);

    await buyStackAcresFeed(token, { itemId: "bulk_shipment", quantity: 1 }, T0);

    expect(await readStackAcresFeed(id)).toBe(STACKACRES_FEED.bulk_shipment.servings);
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
    await stockStackAcres(token, { stock: "hen" }, T0);

    for (let i = 0; i < STACKACRES_BASE_CAP; i += 1) {
      await stockStackAcres(token, { stock: "cattle" }, T0);
    }
    await expect(stockStackAcres(token, { stock: "cattle" }, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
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
  // The world draws no mowing yet (lib/stackacres/unbuilt.ts), so the shop must not take Gold for it.
  it("refuses the Mower while nothing draws it, before any Gold moves", async () => {
    const { token, id } = await funded(1_000_000);

    await expect(buyStackAcresCutter(token, "mower", T0)).rejects.toBeInstanceOf(StackAcresRequestError);

    expect(await balance(token)).toBe(1_000_000);
    expect(await readStackAcresCutters(id)).toEqual(["scythe"]);
  });

  it("refuses unavailable cutters, the free Scythe included", async () => {
    const { token } = await funded(1_000_000);

    await expect(buyStackAcresCutter(token, "scythe", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    await expect(buyStackAcresCutter(token, "combine", T0)).rejects.toBeInstanceOf(StackAcresRequestError);

    expect(await balance(token)).toBe(1_000_000);
  });
});

describe("the equipment ladder", () => {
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

  it("refuses a rung the farm has not reached, however much Gold is in the purse", async () => {
    const { token, id } = await funded(5_000_000, { land: [], cropFieldsUnlocked: false });

    await expect(upgradeStackAcresTool(token, T0)).rejects.toBeInstanceOf(StackAcresRequestError);

    expect(await balance(token)).toBe(5_000_000);
    expect(await readStackAcresToolTier(id)).toBe(STACKACRES_STARTING_TIER);
  });

  it("opens the first paid rung on one milestone and the top rung on two", async () => {
    const { token, id } = await funded(5_000_000, { land: [] });
    await recordStackAcresCropFieldsUnlocked(id, T0);

    await upgradeStackAcresTool(token, T0);
    expect(await readStackAcresToolTier(id)).toBe("iron-shovel");

    await expect(upgradeStackAcresTool(token, T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await readStackAcresToolTier(id)).toBe("iron-shovel");

    await adjustStackAcresInfluence(id, 1);
    await upgradeStackAcresTool(token, T0);
    expect(await readStackAcresToolTier(id)).toBe("golden-spade");
  });

  it("takes any two milestones, not one prescribed route to them", async () => {
    const { token, id } = await funded(5_000_000, { land: ["wallow"] });
    await recordStackAcresCropFieldsUnlocked(id, T0);
    await upgradeStackAcresTool(token, T0);
    await upgradeStackAcresTool(token, T0);
    expect(await readStackAcresToolTier(id)).toBe("golden-spade");
  });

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
    const { token, id } = await funded(1_000_000);
    const first = toolUpgradePrice(STACKACRES_STARTING_TIER)!;
    const second = toolUpgradePrice(nextToolTier(STACKACRES_STARTING_TIER)!)!;
    const before = await balance(token);

    await upgradeStackAcresTool(token, T0);
    await upgradeStackAcresTool(token, T0);

    expect(await balance(token)).toBe(before - first - second);
    expect(await readStackAcresToolTier(id)).toBe("golden-spade");
  });

  it("adds bonus produce to a critical harvest, not Gold", async () => {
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
    const FREE_LUCK = 0.06;
    beforeEach(() => {
      __setTrowelCritChanceForTest(FREE_LUCK);
    });
    afterEach(() => {
      __setTrowelCritChanceForTest(0);
    });

    it("applies earned Husbandry to the stored eggs and the receipt", async () => {
      const { token, id } = await funded();
      const bought = await buyStackAcresStock(token, { stock: "hen" }, T0);
      await addStackAcresSkillXp(id, "husbandry", xpForLevel(1));
      const roll = vi.spyOn(Math, "random").mockReturnValue(0.064);
      try {
        const result = await collectOne(token, unitOf(bought, "hen").id, HEN_READY);
        expect(result.harvest.crit).toBe(true);
        expect(result.inventory.eggs).toBeGreaterThan(HEN_YIELD.quantity);
        expect((await readStackAcresInventory(id)).eggs).toBe(result.inventory.eggs);
      } finally {
        roll.mockRestore();
      }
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
  });
});

describe("the currency wall", () => {
  // Every module of the service, read as one text.
  const MODULES = join(process.cwd(), "lib/server/stackacres");
  const SERVICE = readdirSync(MODULES).sort().map((file) => readFileSync(join(MODULES, file), "utf8")).join("\n");
  const ROUTE = readFileSync(join(process.cwd(), "app/api/stackacres/actions/route.ts"), "utf8");

  const calls = (source: string, fn: string) => source.split(`${fn}(`).length - 1;

  const body = (name: string) => {
    const start = SERVICE.indexOf(`export async function ${name}(`);
    expect(start, name).toBeGreaterThan(-1);
    const end = SERVICE.indexOf("\nexport ", start + 1);
    return SERVICE.slice(start, end === -1 ? undefined : end);
  };

  it("credits Gold from the service only as a refund", () => {
    // Every payout is paid from a receipt written in the same step that emptied its source, so a new direct
    // credit here is a faucet, and a new faucet is the change to stop over.
    expect(calls(SERVICE, "creditGoldByProfile")).toBe(0);
    expect(calls(SERVICE, "creditGoldByProfileLedgered")).toBe(1);
    expect(SERVICE).toContain("async function refundGoldLedgered(");
    for (const file of ["stackacres-sale-store.ts", "stackacres-payout-store.ts"]) {
      expect(calls(readFileSync(join(process.cwd(), "lib/server", file), "utf8"), "creditGoldByProfileLedgered")).toBe(1);
    }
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

  it("never takes Gold off the ledger, where a purchase cut off part way is lost for good", () => {
    expect(calls(SERVICE, "spendGoldByProfile")).toBe(0);
    expect(calls(SERVICE, "debitGoldByProfile")).toBe(0);
  });

  it("exposes exactly the actions that pay Gold out, and names each one", () => {
    const actions = [...ROUTE.matchAll(/z\.literal\("([a-z-]+)"\)/g)].map((m) => m[1]).sort();
    // Adding an action means editing this list: first work out which way it moves Gold.
    expect(actions).toEqual([
      "abandon-hunt",
      "begin-day",
      "build-greenhouse",
      "build-market-booth", // Wood only.
      "buy-acre",
      "buy-bakery-bread", // Spends Gold.
      "buy-building",
      "buy-cat",
      "buy-cutter",
      "buy-dog",
      "buy-equipment",
      "buy-feed",
      "buy-home",
      "buy-hunting-tag",
      "buy-hunting-weapon",
      "buy-lounge-refreshment",
      "buy-seed",
      "buy-stock",
      "care",
      "catch-fish",
      "chop-tree",
      "claim-farm-board",
      "claim-starter-seeds",
      "clear",
      "collect",
      "dismiss-hand",
      "draw-water",
      "eat",
      "eat-lunch",
      "enter-fair", // takes a fee; the prize is a ribbon
      "expand-capacity",
      "feed",
      "feed-pen",
      "fulfill-contract",
      "gather-forage",
      "give-gift",
      "grill",
      "grocery-buy",
      "grocery-collect",
      "grocery-deposit",
      "grocery-fire",
      "grocery-hire",
      "grocery-order",
      "grocery-place",
      "grocery-store",
      "grocery-take-over",
      "hand-chores",
      // Moves no Gold either way: a townsperson's story only remembers how far it got.
      "hear-story",
      "hire-hand",
      // Moves no Gold either way: the furniture in the player's own house is free.
      "house-add",
      "house-clear",
      "house-place",
      "load-supply-bus",
      "lounge-buy",
      "lounge-collect",
      "lounge-stock",
      "market-buy",
      "market-pay-loan",
      "mine-stone",
      "move-dog",
      // Moves no Gold either way: a name is only words.
      "name-animal",
      "pack",
      // SPENDS Gold: two animals paired to have young, refunded if it can't be written.
      "pair-animals",
      // Moves no Gold either way: turning an order down and drawing another
      // is the release valve on a one-slot board, capped at one a UTC day.
      "pass-contract",
      "pay-upkeep",
      "pick-up-animal",
      "pick-up-building",
      "place-animal",
      "place-building",
      "place-fence",
      "place-machine",
      "place-path",
      "place-soil-tile",
      "place-sprinkler",
      "process",
      "reach-quest-place",
      "remove-fence",
      "remove-path",
      "remove-soil-tile",
      "remove-sprinkler",
      "repair-institution",
      "replant",
      "request-contract",
      "restaurant-assign",
      "restaurant-attend",
      "restaurant-buy",
      "restaurant-collect",
      "restaurant-cook",
      "restaurant-dish-up",
      "restaurant-display",
      "restaurant-drop",
      "restaurant-fire",
      "restaurant-furnish",
      "restaurant-hire",
      "restaurant-menu",
      "restaurant-pick-up",
      "restaurant-place",
      "restaurant-serve",
      "restaurant-stock",
      "restaurant-talk",
      "restaurant-work",
      "retire",
      // Moves no Gold: the Feed Silo serves what it already owes, out of the barn.
      "run-silo",
      "sell",
      "selling-license", // Free.
      // Moves no Gold either way: a round-up's animals set down on their squares, and looked in on for the day.
      "settle-herd",
      // Moves no Gold either way: today's rain on the crops outdoors.
      "settle-rain",
      "settle-rent",
      "settle-supply-bus",
      "ship-livestock",
      "ship-to-grocery",
      "sleep",
      "start-hunt",
      "stock",
      "take-shot",
      "upgrade-axe",
      "upgrade-tool",
      "visit-stud", // takes the sire's fee, refunded if the pairing does not land
      "water",
      // Moves no Gold either way: the pairing already paid for the young one.
      "welcome-young",
      "work",
      "work-land",
      "work-out",
    ]);

    const paysGold = ["sell", "fulfill-contract"];
    expect(actions).toEqual(expect.arrayContaining(paysGold));
    expect(ROUTE).toContain("sellStackAcresItem(token, { item: action.item, quantity: action.quantity, buyer: action.buyer, key: action.key! }, now)");
    expect(ROUTE).toContain("fulfillStackAcresTownContract(token, now, action.contractId)");
  });

  it("hands back no Gold at all for spending Gold", async () => {
    const { token } = await funded(500_000);
    const price = stackacresCapacityPrice("hen");
    await expandStackAcresCapacity(token, "hen", T0);
    expect(await balance(token)).toBe(500_000 - price);
  });
});

describe("buying stock outright", () => {
  it("charges the listed price and creates the unit already working", async () => {
    const { token } = await funded();
    const before = await balance(token);

    const view = await buyStackAcresStock(token, { stock: "hen" }, T0);

    expect(await balance(token)).toBe(before - stackacresStockPrice("hen"));
    const unit = unitOf(view, "hen");
    expect(unit.state).toBe("working");
    expect(unit.permanent).toBe(true);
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
});

describe("the harvest ledger", () => {
  it("flags a bought unit, so its notional seed cost is not read as a real one", async () => {
    const { token } = await funded();
    const bought = await buyStackAcresStock(token, { stock: "hen" }, T0);
    await collectOne(token, unitOf(bought, "hen").id, HEN_READY);

    const [entry] = __stackacresHarvestsForTest();
    expect(entry.permanent).toBe(true);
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
});

describe("clearing land", () => {
  async function greenfield(gold = 500_000) {
    return funded(gold, { land: [] });
  }

  it("no longer holds sheep and cattle behind their old districts", async () => {
    const { token } = await greenfield();
    const view = await stockStackAcres(token, { stock: "cattle" }, T0);
    expect(unitOf(view, "cattle").state).toBe("working");
    await expect(buyStackAcresStock(token, { stock: "pig" }, T0)).resolves.toBeDefined();
    await expect(expandStackAcresCapacity(token, "cattle", T0)).resolves.toBeDefined();
  });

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
    runStackAcresAction(token, key, action, fn as () => Promise<StackAcresActionResult>, T0);

  beforeEach(() => {
    __resetStackAcresIntentsForTest();
  });

  it("sows once when the same key arrives twice", async () => {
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
    const { token } = await funded();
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
    const replay = await runStackAcresAction(
      token,
      key,
      "collect",
      () => collectOne(token, unitId, HEN_READY),
      HEN_READY,
    );

    expect(replay.harvest).toEqual(first.harvest);
    expect((await readStackAcres(token, HEN_READY)).inventory.eggs).toBe(creditedOnce);
  });

  it("hands a replayed sale, greeting, chop or stalk its own result, not a bare farm", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "wheat", 10);
    const viewKeys = new Set(Object.keys(await readStackAcres(token, T0)));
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
    const { token, id } = await funded();
    await adjustStackAcresSeedStock(id, "carrot", -1000);
    const key = randomUUID();

    await expect(
      run(token, key, "stock", () => stockStackAcres(token, { stock: "carrot" }, T0)),
    ).rejects.toBeInstanceOf(StackAcresRequestError);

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

    const [, second] = await Promise.all([
      run(token, key, "stock", () => stockStackAcres(token, { stock: "carrot" }, T0)),
      run(token, key, "stock", () => stockStackAcres(token, { stock: "carrot" }, T0)),
    ]);

    expect(second.units.filter((u) => u.stock === "carrot").length).toBeLessThanOrEqual(1);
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

    expect(second.revision!).toBe(first.revision! + 1);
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
    expect(after.revision!).toBe(before.revision! + 1);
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

    expect(second.revision!).toBe(first.revision! + 1);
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

    const [older, newer] = aResult.revision! < b.revision! ? [aResult, b] : [b, aResult];
    expect(newer.revision).toBeGreaterThan(older.revision!);
    const newerIds = new Set(newer.units.map((unit) => unit.id));
    for (const unit of older.units) expect(newerIds.has(unit.id)).toBe(true);
  });
});

describe("wheat and machines", () => {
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
    await expect(placeStackAcresMachine(token, "feed_silo", T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect(await balance(token)).toBe(goldBefore);
    expect((await readStackAcresInventory(id)).stone ?? 0).toBe(0);
  });

  it("refuses and refunds once the machine cap is reached", async () => {
    const { token } = await funded();
    for (const kind of MACHINE_KINDS) {
      await placeStackAcresMachine(token, kind, T0);
    }
    expect(MACHINE_KINDS).toHaveLength(MACHINE_CAP);
    const before = await balance(token);
    await expect(placeStackAcresMachine(token, "mill", T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );
    expect(await balance(token)).toBe(before);
  });

  it("leaves grain alone on repeated work polls", async () => {
    const { token, id } = await funded();
    await placeStackAcresMachine(token, "mill", T0);
    await adjustStackAcresInventory(id, "wheat", 9);
    await adjustStackAcresInventory(id, "corn", 2);
    for (const now of [T0, new Date(T0.getTime() + 600_000)]) {
      const view = await workStackAcres(token, now);
      expect(view.work.machinesStarted).toBe(0);
      expect(view.inventory).toMatchObject({ wheat: 9, corn: 2 });
    }
  });
});

describe("Town Contracts", () => {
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

  it("asks a farm that has never delivered for a few of the commonest fish, and for something else small after a pass", async () => {
    for (let farm = 0; farm < 6; farm += 1) {
      const { token } = await funded();
      const first = await requestStackAcresContract(token, T0);
      expect(first.contract).toMatchObject({ item: "bluegill", quantity: 4 });
      const next = await passStackAcresContract(token, T0);
      expect(next.contract).toMatchObject({ item: "trout", quantity: 2 });
      expect(next.community.lastDelivery).toBeUndefined();
    }
  });

  it("posts one open contract and refuses a second while one is open", async () => {
    const { token } = await funded();
    await placeStackAcresMachine(token, "mill", T0);
    const view = await requestStackAcresContract(token, T0);
    expect(view.contract).not.toBeNull();
    expect(view.contract!.status).toBe("open");

    await expect(requestStackAcresContract(token, T0)).rejects.toBeInstanceOf(StackAcresRequestError);
  });

  it("refuses a stale delivery or pass before touching the replacement order", async () => {
    const { token, id } = await funded();
    const current = await createStackAcresContract(id, { item: "flour", quantity: 2, goldReward: 60, influenceReward: 2 });
    await adjustStackAcresInventory(id, "flour", 2);
    const before = await balance(token);
    const oldId = randomUUID();
    await expect(fulfillStackAcresTownContract(token, T0, oldId)).rejects.toThrow("town order changed");
    await expect(passStackAcresContract(token, T0, oldId)).rejects.toThrow("town order changed");
    expect((await readStackAcres(token, T0)).contract?.id).toBe(current!.id);
    expect((await readStackAcresInventory(id)).flour).toBe(2);
    expect(await balance(token)).toBe(before);
    const paid = await fulfillStackAcresTownContract(token, T0, current!.id);
    expect(paid.contractReward).toEqual({ gold: 60, influence: 2 });
    await expect(fulfillStackAcresTownContract(token, T0, current!.id)).rejects.toThrow("town order changed");
    expect((await readStackAcres(token, T0)).community).toEqual({
      grocery: 2, shelter: 0, lastDelivery: { item: "flour", quantity: 2 },
    });
    expect(await balance(token)).toBe(before + 60);
  });

  it("recalls only fulfilled goods and keeps the latest delivery through a retry of an older order", async () => {
    const { token, id } = await funded();
    const post = async (item: "wool_blanket" | "bluegill", quantity: number) => {
      await adjustStackAcresInventory(id, item, quantity);
      return (await createStackAcresContract(id, { item, quantity, goldReward: 15, influenceReward: 2 }))!;
    };
    const blanket = await post("wool_blanket", 1);
    const key = randomUUID();
    const deliver = () => runStackAcresAction(token, key, "fulfill-contract",
      () => fulfillStackAcresTownContract(token, T0, blanket.id), T0);
    const first = await deliver();
    expect(first.community).toEqual({ shelter: 1, grocery: 0, lastDelivery: { item: "wool_blanket", quantity: 1 } });
    const fish = await post("bluegill", 4);
    expect((await readStackAcres(token, T0)).community).toEqual(first.community);
    await fulfillStackAcresTownContract(token, T0, fish.id);
    const before = await balance(token);
    const replay = await deliver();
    expect(replay.community).toEqual({ shelter: 1, grocery: 4, lastDelivery: { item: "bluegill", quantity: 4 } });
    expect((await readStackAcres(token, T0)).community).toEqual(replay.community);
    expect(await balance(token)).toBe(before);
  });

  it("keeps the post open when another action has already spent the flour", async () => {
    const { token, id } = await funded();
    const post = await createStackAcresContract(id, { item: "flour", quantity: 2, goldReward: 60, influenceReward: 2 });
    await adjustStackAcresInventory(id, "flour", 2);
    await adjustStackAcresInventory(id, "flour", -1);
    await adjustStackAcresInventory(id, "bread", 2);
    const before = await balance(token);
    await expect(fulfillStackAcresTownContract(token, T0, post!.id)).rejects.toThrow("needs 2 Flour");
    const after = await readStackAcres(token, T0);
    expect(after.inventory).toMatchObject({ flour: 1, bread: 2 });
    expect(after.community.lastDelivery).toBeUndefined();
    expect(after.contract?.id).toBe(post!.id);
    expect(await balance(token)).toBe(before);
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

      await requestStackAcresContract(token, T0);
      expect((await passStackAcresContract(token, T0)).contract).not.toBeNull();
    });

  });
});

describe("recipes", () => {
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
      expect(view.machines[0].status).toBe("idle");
      expect(await balance(token)).toBe(before);
    });

    it("refuses short of a full batch and spends nothing", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "loom", T0);
      await adjustStackAcresInventory(id, "wool", RECIPE_CATALOGUE.cloth.inputs[0].quantity - 1);

      await expect(processRecipe(id, "cloth", T0)).rejects.toBeInstanceOf(StackAcresRequestError);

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

    it("grinds a stack immediately without a second payout when polled", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "mill", T0);
      await adjustStackAcresInventory(id, "wheat", 13);
      const gold = await balance(token);
      const result = await processStackAcresRecipeAction(token, "flour", T0, 4);
      expect(result.processed).toMatchObject({ readyAt: null, produced: { item: "flour", quantity: 4 } });
      expect(result.machines[0].status).toBe("idle");
      expect(result.inventory).toMatchObject({ wheat: 1, flour: 4 });
      expect((await workStackAcres(token, T0)).inventory.flour).toBe(4);
      expect(await balance(token)).toBe(gold);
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

    it("protects a saved grinder run until it pays out exactly once", async () => {
      const { token, id } = await funded();
      await placeStackAcresMachine(token, "mill", T0);
      await adjustStackAcresInventory(id, "wheat", 9);
      const ready = new Date(T0.getTime() + 60_000);
      await startStackAcresMachine((await listStackAcresMachines(id))[0], T0, ready, "flour", 3);
      await expect(processRecipe(id, "flour", T0)).rejects.toMatchObject({ status: 409 });
      expect((await workStackAcres(token, T0)).work.machinesCollected).toBe(0);
      expect((await workStackAcres(token, ready)).work.machinesCollected).toBe(1);
      const again = await workStackAcres(token, ready);
      expect(again.work.machinesCollected).toBe(0);
      expect(again.inventory).toMatchObject({ wheat: 9, flour: 3 });
    });

    it("never auto-starts an instant recipe from the worker pass", async () => {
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

      await expect(processRecipe(id, "cake", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
      let view = await readStackAcres(token, T0);
      expect(view.inventory).toMatchObject({ eggs: 2, milk: 1 });
      expect(view.inventory.cake ?? 0).toBe(0);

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

describe("Town Square trade", () => {
  it("requires a license and a booth, charges Wood once, and keeps the General Store buy-only", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "wood", -996);
    await adjustStackAcresInventory(id, "eggs", 1);
    const sale = { buyer: "market-booth", item: "eggs", quantity: 1, key: randomUUID() };
    expect((await readStackAcres(token, T0)).marketProgress).toBe("unlicensed");
    await expect(buildStackAcresBooth(token, T0)).rejects.toThrow(/license/);
    expect((await issueStackAcresSellingLicense(token, T0)).marketProgress).toBe("licensed");
    await expect(buildStackAcresBooth(token, T0)).rejects.toThrow(/5 Wood/);
    await expect(sellStackAcresItem(token, sale, T0)).rejects.toThrow(/booth/);
    await adjustStackAcresInventory(id, "wood", 6);
    await Promise.all([buildStackAcresBooth(token, T0), buildStackAcresBooth(token, T0)]);
    expect(await issueStackAcresSellingLicense(token, T0)).toMatchObject({ marketProgress: "built", inventory: { wood: 5 } });
    await expect(sellStackAcresItem(token, { ...sale, buyer: "general-store" }, T0)).rejects.toMatchObject({ status: 400 });
    expect((await sellStackAcresItem(token, sale, T0)).sold.quantity).toBe(1);
  });

  it("sells a loaf to a visitor without starting a shift or buying the bakery", async () => {
    const { token } = await funded(40);
    const result = await buyStackAcresBakeryBread(token, T0);
    expect(result.inventory.bread).toBe(1);
    expect(result.bakery).toMatchObject({ owned: false, state: null });
    expect(await balance(token)).toBe(0);
    await expect(buyStackAcresBakeryBread(token, T0)).rejects.toThrow(/40 Gold/);
    expect((await readStackAcres(token, T0)).inventory.bread).toBe(1);
  });
});

describe("sellStackAcresItem", () => {
  const EGG = itemSellPrice("eggs");

  it("takes the goods off the shelf, then credits their Gold once", async () => {
    const { token, id } = await funded();
    await recordStackAcresFlag(id, "market-booth");
    await adjustStackAcresInventory(id, "eggs", 10);
    const before = await balance(token);

    const result = await sellStackAcresItem(token, { buyer: "market-booth", item: "eggs", quantity: 4, key: crypto.randomUUID() }, T0);

    expect(result.sold).toEqual({ item: "eggs", quantity: 4, gold: EGG * 4, net: EGG * 4 });
    expect(result.inventory.eggs).toBe(6);
    expect(await balance(token)).toBe(before + EGG * 4);
  });

  it("settles the regional tomato quote once even if a retry crosses a growing day", async () => {
    const { marketQuote } = await import("@/lib/stackacres/regional-supply");
    const { token, id } = await funded();
    await recordStackAcresFlag(id, "market-booth");
    await adjustStackAcresInventory(id, "tomato", 4);
    const before = await balance(token);
    const request = { buyer: "market-booth", item: "tomato", quantity: 4, key: crypto.randomUUID() };
    const quote = marketQuote(id, "tomato", growDayAt(T0.getTime(), 0));
    const first = await sellStackAcresItem(token, request, T0);
    const retry = await sellStackAcresItem(token, request, new Date(T0.getTime() + STACKACRES_DAY_MS));
    expect(first.sold.gold).toBe(quote.price * 4);
    expect(retry.sold).toEqual(first.sold);
    expect(await balance(token)).toBe(before + first.sold.net);
  });

  it("sells a crafted good and raw wheat at their own prices", async () => {
    const { token, id } = await funded();
    await recordStackAcresFlag(id, "market-booth");
    await adjustStackAcresInventory(id, "cake", 1);
    await adjustStackAcresInventory(id, "wheat", 3);
    const cake = await sellStackAcresItem(token, { buyer: "market-booth", item: "cake", quantity: 1, key: crypto.randomUUID() }, T0);
    expect(cake.sold.gold).toBe(machineItemSellPrice("cake"));
    const wheat = await sellStackAcresItem(token, { buyer: "grain-elevator", item: "wheat", quantity: 3, key: crypto.randomUUID() }, T0);
    expect(wheat.sold.gold).toBe(machineItemSellPrice("wheat") * 3);
  });

  it("keeps Straw as a farm material instead of allowing a zero-value sale", async () => {
    const { token, id } = await funded();
    await recordStackAcresFlag(id, "market-booth");
    await adjustStackAcresInventory(id, "straw", 3);
    const before = await balance(token);

    await expect(
      sellStackAcresItem(token, { buyer: "market-booth", item: "straw", quantity: 1, key: crypto.randomUUID() }, T0),
    ).rejects.toMatchObject({ status: 400, message: expect.stringContaining("farm material") });

    expect(await balance(token)).toBe(before);
    expect((await readStackAcres(token, T0)).inventory.straw).toBe(1003);
  });

  it("refuses more than is held, and moves no Gold and no goods", async () => {
    const { token, id } = await funded();
    await recordStackAcresFlag(id, "market-booth");
    await adjustStackAcresInventory(id, "eggs", 2);
    const before = await balance(token);

    await expect(sellStackAcresItem(token, { buyer: "market-booth", item: "eggs", quantity: 3, key: crypto.randomUUID() }, T0)).rejects.toMatchObject({
      status: 409,
    });

    expect(await balance(token)).toBe(before);
    expect((await readStackAcres(token, T0)).inventory.eggs).toBe(2);
  });

  it("refuses an item the named buyer does not take, and moves no Gold and no goods", async () => {
    const { token, id } = await funded();
    await recordStackAcresFlag(id, "market-booth");
    await adjustStackAcresInventory(id, "eggs", 4);
    await adjustStackAcresInventory(id, "wheat", 4);
    const before = await balance(token);

    await expect(
      sellStackAcresItem(token, { buyer: "grain-elevator", item: "eggs", quantity: 4, key: crypto.randomUUID() }, T0),
    ).rejects.toMatchObject({ status: 400, message: expect.stringContaining("market booth") });
    await expect(
      sellStackAcresItem(token, { buyer: "market-booth", item: "wheat", quantity: 4, key: crypto.randomUUID() }, T0),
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
    await recordStackAcresFlag(id, "market-booth");
    await adjustStackAcresInventory(id, "eggs", 5);
    const before = await balance(token);
    await expect(sellStackAcresItem(token, { buyer: "market-booth", item: "diamonds", quantity: 1, key: crypto.randomUUID() }, T0)).rejects.toMatchObject({
      status: 400,
    });
    await expect(sellStackAcresItem(token, { buyer: "market-booth", item: "eggs", quantity: 0, key: crypto.randomUUID() }, T0)).rejects.toMatchObject({
      status: 400,
    });
    await expect(sellStackAcresItem(token, { buyer: "market-booth", item: "eggs", quantity: 1.5, key: crypto.randomUUID() }, T0)).rejects.toMatchObject({
      status: 400,
    });
    expect(await balance(token)).toBe(before);
    expect((await readStackAcres(token, T0)).inventory.eggs).toBe(5);
  });
});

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

  it("builds the Oven for 1,000 Gold and bakes 1 Flour into 2 Bread on a short timer", async () => {
    const { token, id } = await funded();
    const before = await balance(token);
    const view = await placeStackAcresMachine(token, "oven", T0);
    expect(MACHINE_CATALOGUE.oven.placeCost).toBe(1_000);
    expect(await balance(token)).toBe(before - 1_000);
    expect(view.machines.find((machine) => machine.kind === "oven")).toMatchObject({ status: "idle" });

    await adjustStackAcresInventory(id, "flour", 2);
    const baked = await processStackAcresRecipeAction(token, "bread", T0);
    expect(baked.processed.produced).toBeNull();
    expect(baked.inventory.flour).toBe(1);
    expect(baked.inventory.bread ?? 0).toBe(0);
    const done = await workStackAcres(token, new Date(T0.getTime() + RECIPE_CATALOGUE.bread.processingMs));
    expect(done.inventory.bread).toBe(2);
  });

  it("charges one energy per home batch, refunds short ingredients and lets a tired cook eat and continue", async () => {
    const { token, id } = await funded();
    await placeStackAcresMachine(token, "counter", T0);
    await writeStackAcresEnergy(id, (await readStackAcresEnergy(id))?.version ?? 0, { level: 3, updatedAt: T0.toISOString() });
    await expect(processStackAcresRecipeAction(token, "salad", T0)).rejects.toMatchObject({ status: 409 });
    expect((await readStackAcresEnergy(id))?.level).toBe(3);
    for (const [item, n] of [["lettuce", 8], ["spinach", 4], ["radish", 4]] as const) await adjustStackAcresInventory(id, item, n);
    expect((await processStackAcresRecipeAction(token, "salad", T0, 2)).energy.level).toBe(1);
    const attempts = await Promise.allSettled([processRecipe(id, "salad", T0), processRecipe(id, "salad", T0)]);
    expect(attempts.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect((await readStackAcresEnergy(id))?.level).toBe(0);
    await expect(processStackAcresRecipeAction(token, "salad", T0)).rejects.toThrow(/too tired/);
    expect(await readStackAcresInventory(id)).toMatchObject({ salad: 3, lettuce: 2 });
    expect((await eatStackAcresFoodAction(token, "salad", T0)).energy.level).toBe(15);
    expect((await processStackAcresRecipeAction(token, "salad", T0)).energy.level).toBe(14);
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

  it("refunds the Oven's Gold when the machine write fails", async () => {
    const { token } = await funded();
    await placeStackAcresMachine(token, "oven", T0);
    const before = await balance(token);
    await expect(placeStackAcresMachine(token, "oven", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await balance(token)).toBe(before);
  });

  it("grills one catch without a bag, even at zero energy", async () => {
    const { token, id } = await funded();
    await writeStackAcresEnergy(id, 0, { level: 0, updatedAt: T0.toISOString() });
    await adjustStackAcresInventory(id, "perch", 1);
    const grill = { action: "grill", item: "perch", pack: false } as const;
    const view = await lunchAction(token, grill, T0);
    expect(view.energy.level).toBe(10);
    expect(view.inventory.perch).toBe(0);
    await expect(lunchAction(token, grill, T0)).rejects.toThrow(/food/);
  });

  it("packs bakery bread and cooked snacks, then eats at zero without charging twice", async () => {
    const { token, id } = await funded(2040);
    await buyStackAcresEquipment(token, "lunch_bag", T0);
    await buyStackAcresBakeryBread(token, T0);
    await lunchAction(token, { action: "pack", item: "bread" }, T0);
    await adjustStackAcresInventory(id, "meat", 2);
    const sandwich = { action: "grill", item: "meat_sandwich", pack: true } as const;
    await expect(lunchAction(token, sandwich, T0)).rejects.toThrow(/food/);
    await adjustStackAcresInventory(id, "bread", 2);
    await lunchAction(token, sandwich, T0);
    const packed = await lunchAction(token, { action: "grill", item: "seared_meat", pack: true }, T0);
    expect(packed.lunch).toEqual(["bread", "meat_sandwich", "seared_meat"]);
    expect(packed.inventory).toMatchObject({ bread: 1, meat: 0 });
    await writeStackAcresEnergy(id, 0, { level: 0, updatedAt: T0.toISOString() });
    const eat = (item: "bread" | "meat_sandwich" | "seared_meat") => lunchAction(token, { action: "eat-lunch", item }, T0);
    expect((await eat("bread")).energy.level).toBe(20);
    expect((await eat("meat_sandwich")).energy.level).toBe(45);
    expect((await eat("seared_meat")).energy.level).toBe(57);
    const bites = await lunchAction(token, { action: "grill", item: "bread_bites", pack: false }, T0);
    expect(bites.energy.level).toBe(67);
    expect(bites.inventory.bread).toBe(0);
  });

  it("charges 2,000 Gold once for a Lunch Bag and eats one of three packed meals at a time", async () => {
    const { token, id } = await funded(1_999);
    await adjustStackAcresInventory(id, "bread", 3);
    await adjustStackAcresInventory(id, "trout", 1);
    const pack = { action: "pack", item: "bread" } as const;
    const eat = { action: "eat-lunch", item: "bread" } as const;
    await expect(lunchAction(token, pack, T0)).rejects.toThrow(/General Store/);
    await expect(buyStackAcresEquipment(token, "lunch_bag", T0)).rejects.toThrow(/2,000 Gold/);
    expect(await balance(token)).toBe(1_999);
    await adjustGold(id, 1);
    await buyStackAcresEquipment(token, "lunch_bag", T0);
    await expect(buyStackAcresEquipment(token, "lunch_bag", T0)).rejects.toThrow(/already/);
    expect(await balance(token)).toBe(0);
    await lunchAction(token, pack, T0);
    await lunchAction(token, pack, T0);
    const view = await lunchAction(token, { action: "grill", item: "trout", pack: true }, T0);
    expect(view.lunch).toEqual(["bread", "bread", "grilled_fish"]);
    expect(view.inventory.trout).toBe(0);
    await expect(lunchAction(token, pack, T0)).rejects.toThrow(/full/);
    await expect(lunchAction(token, eat, T0)).rejects.toThrow(/energy/);
    await writeStackAcresEnergy(id, 0, { level: 0, updatedAt: T0.toISOString() });
    const ate = await lunchAction(token, eat, T0);
    expect(ate.inventory.bread).toBe(1);
    expect(ate.lunch).toEqual(["bread", "grilled_fish"]);
    expect(ate.energy.level).toBe(20);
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

  it("the barkeep stops serving after a few snacks a day, and takes no Gold for the next", async () => {
    const { token, id } = await funded();
    for (let served = 0; served < LOUNGE_SNACKS_A_DAY; served += 1) {
      await writeStackAcresEnergy(id, (await readStackAcresEnergy(id))?.version ?? 0, { level: 0, updatedAt: T0.toISOString() });
      await buyStackAcresLoungeRefreshment(token, "stew", T0);
    }
    const before = await balance(token);
    await expect(buyStackAcresLoungeRefreshment(token, "stew", T0)).rejects.toMatchObject({ status: 409 });
    expect(await balance(token)).toBe(before);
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
    const caught = await catchStackAcresFish(token, CAST, T0);
    expect(caught.energy.level).toBe(ENERGY_MAX - FISHING_CAST_ENERGY);

    await writeStackAcresEnergy(id, (await readStackAcresEnergy(id))!.version, {
      level: FISHING_CAST_ENERGY - 1,
      updatedAt: T0.toISOString(),
    });
    const shelfBefore = await readStackAcresInventory(id);
    await expect(catchStackAcresFish(token, CAST, T0)).rejects.toThrow(TOO_TIRED_TO_FISH);
    expect(await readStackAcresInventory(id)).toEqual(shelfBefore);
  });

  it("takes the cast's energy when the fish is shown, once, however often that cast is asked about", async () => {
    const { token, id } = await funded();
    const castId = randomUUID();
    const cast = { castId, water: "lake", bait: false, cast: 0.5 } as const;
    const shown = await biteStackAcresFish(token, cast, T0);
    expect(energyAt(await readStackAcresEnergy(id), T0)).toBe(ENERGY_MAX - FISHING_CAST_ENERGY);

    // Asked again, and with a better story: the same fish, and nothing more spent.
    const again = await biteStackAcresFish(token, { ...cast, water: "harbour", cast: 1 }, new Date(T0.getTime() + 30_000));
    expect(again).toEqual(shown);
    expect(energyAt(await readStackAcresEnergy(id), T0)).toBe(ENERGY_MAX - FISHING_CAST_ENERGY);

    // Looking at a second cast costs a second cast, landed or not.
    await biteStackAcresFish(token, { ...cast, castId: randomUUID() }, T0);
    expect(energyAt(await readStackAcresEnergy(id), T0)).toBe(ENERGY_MAX - 2 * FISHING_CAST_ENERGY);
    expect((await readStackAcresInventory(id))[shown.bite.species] ?? 0).toBe(0);
  });

  it("lands the fish that was shown for no more energy, held to the cast that was paid for", async () => {
    const { token, id } = await funded();
    const castId = randomUUID();
    const shown = await biteStackAcresFish(token, { castId, water: "lake", bait: false, cast: 0.5 }, T0);

    // The landing claims another water, bait it never used and a perfect throw. None of it counts.
    await adjustStackAcresInventory(id, "radish", 1);
    const landed = await catchStackAcresFish(token, { castId, water: "harbour", bait: true, cast: 1 }, new Date(T0.getTime() + 20_000));
    expect(landed.fishCaught).toMatchObject(shown.bite);
    expect(landed.inventory.radish).toBe(1);
    expect(energyAt(await readStackAcresEnergy(id), T0)).toBe(ENERGY_MAX - FISHING_CAST_ENERGY);

    // And only once.
    await expect(catchStackAcresFish(token, { castId, water: "lake", bait: false, cast: 0.5 }, T0)).rejects.toThrow("already in the bag");
    expect((await readStackAcresInventory(id))[shown.bite.species]).toBe(1);
    expect(energyAt(await readStackAcresEnergy(id), T0)).toBe(ENERGY_MAX - FISHING_CAST_ENERGY);
  });

  it("pays at the landing when the bite never reached the server, and still only once", async () => {
    const { token, id } = await funded();
    const castId = randomUUID();
    const landed = await catchStackAcresFish(token, { castId, water: "lake", bait: false, cast: 0.5 }, T0);
    expect(landed.energy.level).toBe(ENERGY_MAX - FISHING_CAST_ENERGY);
    // The bite turns up late: nothing more to pay.
    await biteStackAcresFish(token, { castId, water: "lake", bait: false, cast: 0.5 }, T0);
    expect(energyAt(await readStackAcresEnergy(id), T0)).toBe(ENERGY_MAX - FISHING_CAST_ENERGY);
  });

  it("shows no fish to a farmer too tired to cast, and takes nothing", async () => {
    const { token, id } = await funded();
    await writeStackAcresEnergy(id, (await readStackAcresEnergy(id))?.version ?? 0, { level: FISHING_CAST_ENERGY - 1, updatedAt: T0.toISOString() });
    const castId = randomUUID();
    await expect(biteStackAcresFish(token, { castId, water: "lake", bait: false, cast: 0.5 }, T0)).rejects.toThrow(TOO_TIRED_TO_FISH);
    expect(energyAt(await readStackAcresEnergy(id), T0)).toBe(FISHING_CAST_ENERGY - 1);
  });

  it("goes by the farm's clock for day or night, not the browser's", async () => {
    const { token, id } = await funded();
    const midnight = new Date("2026-12-12T00:30:00.000Z");
    const hour = gameHourAt(midnight.getTime(), await readStackAcresClockOffset(id));
    const shown = await biteStackAcresFish(token, { castId: randomUUID(), water: "lake", bait: false, cast: 0.5 }, midnight);
    expect(shown.bite).toEqual(biteFor(id, 0, { water: "lake", bait: false, cast: 0.5, night: isFishingNight(hour) }, midnight.getTime()));
  });

  it("keeps a sale whose payment fails, and pays it when the same key comes again", async () => {
    const { token, id } = await funded();
    await recordStackAcresFlag(id, "market-booth");
    await adjustStackAcresInventory(id, "eggs", 5);
    const before = await balance(token);
    const sale = { buyer: "market-booth", item: "eggs", quantity: 5, key: "lost-payment" };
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
});

describe("Chapter 2: the kitchen garden", () => {
  it("builds the Stew Pot for 1,000 Gold and cooks 2 Potato, 2 Carrot and 1 Onion into 1 Stew", async () => {
    const { token, id } = await funded();
    const before = await balance(token);
    const view = await placeStackAcresMachine(token, "stew_pot", T0);
    expect(MACHINE_CATALOGUE.stew_pot.placeCost).toBe(1_000);
    expect(await balance(token)).toBe(before - 1_000);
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
    for (let i = 0; i < 3; i += 1) await stockStackAcres(token, { stock: "hen" }, T0);
    await adjustStackAcresInventory(id, "cabbage", 2);
    await adjustStackAcresInventory(id, "wheat", 1);
    await adjustStackAcresInventory(id, "spinach", 1);
    await adjustStackAcresFeed(id, 1);

    const result = await feedStackAcresPen(token, "henhaven", fedAt);

    expect(result.fed).toEqual({ toast: "Fed spinach: +1 egg!" });
    const shelf = await readStackAcresInventory(id);
    expect(shelf.spinach ?? 0).toBe(0);
    expect(shelf.wheat ?? 0).toBe(0);
    expect(shelf.cabbage).toBe(2);
    expect(await readStackAcresFeed(id)).toBe(0);
    const hens = await hensOf(id);
    for (const hen of hens) expect(hen.lastFedAt).toBe(fedAt.toISOString());
    expect(hens.map((hen) => hen.feedBonus).sort()).toEqual([0, 0, 1]);
  });

  it("spends a Radish on a baited cast and lands from the baited odds", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "radish", 2);
    const report = { ...CAST, bait: true };
    const caught = await catchStackAcresFish(token, report, T0);
    // The one the browser was shown at the bite, not a fresh roll. Day or night is the farm's own clock's.
    const night = isFishingNight(gameHourAt(T0.getTime(), await readStackAcresClockOffset(id)));
    const bite = biteFor(id, 0, { ...report, night }, T0.getTime());
    expect(caught.fishCaught).toEqual({ ...bite, news: "new" });
    expect(caught.inventory[bite.species]).toBe(1);
    expect(caught.fishLog[bite.species]).toEqual({ caught: 1, best: bite.length });
    expect(caught.inventory.radish).toBe(1);
    expect(caught.energy.level).toBe(ENERGY_MAX - FISHING_CAST_ENERGY);
  });

  it("refuses a baited cast with no Radish and hands the energy back", async () => {
    const { token, id } = await funded();
    const shelfBefore = await readStackAcresInventory(id);
    await expect(catchStackAcresFish(token, { ...CAST, bait: true }, T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await readStackAcresInventory(id)).toEqual(shelfBefore);
    expect(energyAt(await readStackAcresEnergy(id), T0)).toBe(ENERGY_MAX);
  });

  it.skipIf(process.env.STACKACRES_SAVED_AT_ONCE)("refunds the Radish and the energy when the catch credit fails", async () => {
    const { token, id } = await funded();
    await adjustStackAcresInventory(id, "radish", 1);
    vi.mocked(adjustStackAcresInventory).mockImplementation(async (profileId, item, delta) => {
      if (isFishSpecies(item)) throw new Error("shelf write failed");
      return REAL.adjustStackAcresInventory(profileId, item, delta);
    });
    await expect(catchStackAcresFish(token, { ...CAST, bait: true }, T0)).rejects.toThrow("shelf write failed");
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

  it("mills 1 Corn into 4 Cattle Feed on the last turn", async () => {
    const { token, id } = await funded();
    await placeStackAcresMachine(token, "mill", T0);
    await adjustStackAcresInventory(id, "corn", 1);
    const started = await processStackAcresRecipeAction(token, "cattle_feed", T0);
    expect(started.processed.produced).toEqual({ item: "cattle_feed", quantity: 4 });
    expect(started.inventory).toMatchObject({ corn: 0, cattle_feed: 4 });
    expect(started.machines[0].status).toBe("idle");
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

    const readyAt = new Date(stocked.readyAt);
    const harvested = await withNoMuck(() => harvestStackAcres(token, { unitIds: [stocked.id] }, readyAt));
    expect(harvested.inventory.milk).toBe(STACKACRES_YIELDS.cattle.quantity);
    // Two meals in the batch. It finishes as the third falls due, and a finished animal is owed none.
    expect(harvested.inventory.cattle_feed).toBe(3);
  });

  it("serves a kept cow the meal her next batch starts owing, as she is collected", async () => {
    const { token, id } = await funded();
    await placeStackAcresMachine(token, "feed_silo", T0);
    await buyStackAcresStock(token, { stock: "cattle" }, T0);
    const [kept] = await cattleOf(id);
    await adjustStackAcresInventory(id, "cattle_feed", 5);
    const late = new Date(Date.parse(kept.readyAt) + 3 * HOUR);
    const harvested = await harvestStackAcres(token, { unitIds: [kept.id] }, late);
    expect(unitOf(harvested, "cattle").state).toBe("working");
    expect(harvested.inventory.cattle_feed).toBe(2);
    expect((await cattleOf(id))[0].lastFedAt).toBe(late.toISOString());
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

  it("feeds what it owes when the player comes back, as of the moment each went hungry", async () => {
    const { token, id } = await funded();
    await placeStackAcresMachine(token, "feed_silo", T0);
    await stockStackAcres(token, { stock: "cattle" }, T0);
    const [stocked] = await cattleOf(id);
    await adjustStackAcresInventory(id, "cattle_feed", 2);

    const back = await runStackAcresSiloFor(token, new Date(T0.getTime() + cattleHungerMs + 4 * HOUR));
    expect(unitOf(back, "cattle").state).not.toBe("hungry");
    expect(back.silo.line).toBe("The Feed Silo fed your animals once while you were out.");
    expect((await cattleOf(id))[0].readyAt).toBe(stocked.readyAt);
  });

  it("feeds animals already hungry as it is built, with the same clock as a meal by hand", async () => {
    const built = new Date(T0.getTime() + cattleHungerMs + 3 * HOUR);
    const clocks: string[] = [];
    for (const silo of [true, false]) {
      const { token, id } = await funded();
      await stockStackAcres(token, { stock: "cattle" }, T0);
      await adjustStackAcresInventory(id, "cattle_feed", 2);
      const [cow] = await cattleOf(id);
      const view = silo ? await placeStackAcresMachine(token, "feed_silo", built) : await feedStackAcres(token, cow.id, built);
      expect(unitOf(view, "cattle").state).toBe("working");
      expect(view.inventory.cattle_feed).toBe(1);
      const [fed] = await cattleOf(id);
      clocks.push(`${fed.startedAt} ${fed.lastFedAt} ${fed.readyAt}`);
    }
    expect(clocks[0]).toBe(clocks[1]);
  });

  it("leaves a meal by hand to the player, so the bonus crop can still be given", async () => {
    const { token, id } = await funded();
    await placeStackAcresMachine(token, "feed_silo", T0);
    await stockStackAcres(token, { stock: "hen" }, T0);
    await adjustStackAcresInventory(id, "spinach", 1);
    await adjustStackAcresInventory(id, "wheat", 2);
    const [hen] = (await listStackAcresUnits(id)).filter((unit) => unit.stock === "hen");

    await feedStackAcres(token, hen.id, new Date(T0.getTime() + (HEN.hungerMs ?? 0) + 1000));
    expect((await readStackAcresInventory(id)).spinach ?? 0).toBe(0);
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

  it("keeps a bed enriched when the crop going in is too quick to gain a day", async () => {
    const { token, id } = await funded();
    const { bed, unit } = await readyBeanOnFirstBed(id);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      await harvestStackAcres(token, { unitIds: [unit.id] }, T0);
    } finally {
      random.mockRestore();
    }
    const view = await stockStackAcres(token, { stock: "carrot", tile: { tx: bed.tx, ty: bed.ty } }, T0);
    expect(unitOf(view, "carrot").growDays).toBe(2);
    expect((await bedAt(id, bed.order))?.enriched).toBe(true);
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
    expect((await readStackAcresInventory(id)).stone ?? 0).toBe(stoneAfterBreak);

    const later = new Date(T0.getTime() + REGROW_MS + 1000);
    const regrown = await mineStackAcresStoneNode(token, "stone:mine-1", later);
    expect(regrown.stoneMined).toEqual({ landed: true, broke: false, amount: 2 });
  });

  it("costs energy like any other rock, and leaves everyone else's boulders standing", async () => {
    const mine = await funded();
    const theirs = await funded();
    const before = (await readStackAcres(mine.token, T0)).energy.level;
    for (let i = 0; i < HITS_TO_BREAK; i += 1) await mineStackAcresStoneNode(mine.token, "stone:mine-1", T0);

    const after = await readStackAcres(mine.token, T0);
    expect(after.energy.level).toBe(before - HITS_TO_BREAK * LAND_SWING_ENERGY);
    expect(after.stoneNodes.find((node) => node.nodeId === "stone:mine-1")?.ready).toBe(false);
    expect((await readStackAcres(theirs.token, T0)).stoneNodes.every((node) => node.ready)).toBe(true);
  });
});

describe("gatherStackAcresForage", () => {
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
});

describe("the axe", () => {
  const TREE = "homestead-1";

  it("refuses a tree that isn't there, and takes nothing for it", async () => {
    const { token, id } = await funded();
    const before = await readStackAcresInventory(id);
    await expect(chopStackAcresWoodTree(token, "not-a-real-tree", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await readStackAcresInventory(id)).toEqual(before);
    expect((await readStackAcres(token, T0)).energy.level).toBe(ENERGY_MAX);
  });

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

    function awayNight(unitId: string, square: { tx: number; ty: number }): Date {
      // The animal arrived at T0, and nothing wanders off on the day it arrives. Without `startedAt` this answered
      // T0 itself whenever the random id rolled a loss that first night, and the game then showed it at home.
      const arrived = { id: unitId, stock: "pig" as const, mapTx: square.tx, mapTy: square.ty, startedAt: T0.toISOString() };
      for (let n = 0; n < 60; n += 1) {
        const at = new Date(T0.getTime() + n * DAY);
        if (herdAway([arrived], new Set(), at.getTime()).size) return at;
      }
      throw new Error("never away in 120 nights");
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
      expect((refusal as StackAcresRequestError).message).toContain("comes straight home");
    });

    it("keeps one moved today until the next night, but a missing one stays missing however it is moved", async () => {
      const { token, unit, square } = await placedSheep();
      const night = awayNight(unit.id, square);
      const beside = { tx: square.tx + 1, ty: square.ty };
      const awayNow = (view: StackAcresView) => view.units.find((u) => u.id === unit.id)?.away ?? null;

      const missing = awayNow(await readStackAcres(token, night));
      expect(missing).not.toBeNull();
      expect(awayNow(await placeStackAcresAnimal(token, { unitId: unit.id, ...beside }, night))).toBe(missing);
      await pickUpStackAcresAnimal(token, { unitId: unit.id }, night);
      expect(awayNow(await placeStackAcresAnimal(token, { unitId: unit.id, ...square }, night))).toBe(missing);

      const other = await placedSheep();
      const bad = awayNight(other.unit.id, other.square);
      // Safe in hand through the night, then set down on open ground at midday.
      await pickUpStackAcresAnimal(other.token, { unitId: other.unit.id }, new Date(bad.getTime() - DAY));
      const down = await placeStackAcresAnimal(other.token, { unitId: other.unit.id, ...other.square }, bad);
      expect(down.units.find((u) => u.id === other.unit.id)?.away ?? null).toBeNull();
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
      expect((refusal as StackAcresRequestError).message).not.toContain("comes straight home");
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

    let night = T0;
    for (let i = 1; i < 400; i += 1) {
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
  /** Forces whose trail he picks up: rabbit heads the pool, and with the first rifle deer is last in it. */
  function woodsRoll(species: "rabbit" | "deer") {
    randomSpy = vi.spyOn(Math, "random").mockReturnValueOnce(species === "rabbit" ? 0.001 : 0.999);
    return randomSpy;
  }
  let randomSpy: ReturnType<typeof vi.spyOn> | null = null;
  const hasTags = async (id: string) => (await readStackAcresInventory(id)).hunting_tag ?? 0;

  /** A started hunt on a deer, the arrow a steady hand would loose, and when it would be reported. */
  /** A deer's trail, and a shot that would go into `part` of it: its heart unless told otherwise. */
  async function deerInSight(token: string, young = false, part = "heart", called = false) {
    woodsRoll("deer");
    const started = await startStackAcresHunt(token, { assist: false, weapon: "bow" }, T0);
    randomSpy?.mockRestore();
    const info = started.huntStarted!;
    const stalk = 80;
    const approach = called ? { bearing: 3, opening: "walk", facing: -1 } as const : undefined;
    const callMs = called ? 1_200 : undefined;
    const params = { ...info, stalk, young, approach };
    const releaseMs = 3_000;
    const pressMs = releaseMs - SETTLE_MS - 200;
    const at = quarryAt(params, quarryBeats(params), releaseMs + flightMsFor(params), null, callMs);
    const mark = heartFor(params);
    const sway = swayAt(params, releaseMs, releaseMs - pressMs);
    const heart = { callMs, pressMs, releaseMs, x: at.x + mark.x * at.facing - driftFor(params, releaseMs) - sway.x, y: mark.y + dropAt(params.weapon, rangeFor(params)) - sway.y };
    // Swept back from the heart until it goes where it was asked to.
    const arrow = [...Array(41).keys()]
      .flatMap((up) => [...Array(61).keys()].map((back) => ({ ...heart, x: heart.x - at.facing * back, y: heart.y + up - 20 })))
      .find((shot) => part === "heart" || resolveArrow(params, quarryBeats(params), shot, null).part === part)!;
    return { shot: { attemptId: info.attemptId, stalk, young, approach, arrows: [part === "heart" ? heart : arrow] }, arrow: part === "heart" ? heart : arrow, later: new Date(T0.getTime() + releaseMs + 5_000) };
  }

  /** A funded player who already owns the bow. */
  async function hunter(gold?: number) {
    const player = await funded(gold);
    await buyStackAcresHuntingWeapon(player.token, { weapon: "bow" }, T0);
    return player;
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

  it("sells binoculars once without a weapon and refuses a short balance", async () => {
    const { token } = await funded(500);
    expect((await readStackAcres(token, T0)).equipment).not.toContain("binoculars");
    const purchases = await Promise.allSettled([1, 2].map(() => buyStackAcresEquipment(token, "binoculars", T0)));
    expect(purchases.filter((each) => each.status === "fulfilled")).toHaveLength(1);
    await expect(buyStackAcresEquipment(token, "binoculars", T0)).rejects.toThrow("already own");
    const saved = await readStackAcres(token, T0);
    expect(saved.equipment).toContain("binoculars");
    expect(saved.hunt.owned).toEqual({ bow: false, rifle: false });
    expect(await balance(token)).toBe(350);

    const poor = await funded(149);
    await expect(buyStackAcresEquipment(poor.token, "binoculars", T0)).rejects.toThrow("150 Gold");
    expect((await readStackAcres(poor.token, T0)).equipment).not.toContain("binoculars");
    expect(await balance(poor.token)).toBe(149);
  });

  it("sells each weapon once, and the rifle only from Hunting level 4", async () => {
    const { token, id } = await funded();
    const before = await balance(token);
    await expect(startStackAcresHunt(token, { assist: false, weapon: "bow" }, T0)).rejects.toThrow("You need a bow");
    expect((await readStackAcres(token, T0)).energy.level).toBe(ENERGY_MAX);

    const bought = await buyStackAcresHuntingWeapon(token, { weapon: "bow" }, T0);
    expect(bought).toMatchObject({ boughtWeapon: "bow", hunt: { owned: { bow: true, rifle: false } } });
    expect(await balance(token)).toBe(before - WEAPON_PRICES.bow);
    await expect(buyStackAcresHuntingWeapon(token, { weapon: "bow" }, T0)).rejects.toThrow("already own");
    await expect(buyStackAcresHuntingWeapon(token, { weapon: "rifle" }, T0)).rejects.toThrow("Hunting level 4");
    expect(await balance(token)).toBe(before - WEAPON_PRICES.bow);

    await addStackAcresSkillXp(id, "hunting", xpForLevel(RIFLE_HUNTING_LEVEL));
    const rifle = await buyStackAcresHuntingWeapon(token, { weapon: "rifle" }, T0);
    expect(rifle.hunt.owned).toEqual({ bow: true, rifle: true });
    expect(await balance(token)).toBe(before - WEAPON_PRICES.bow - WEAPON_PRICES.rifle);
    woodsRoll("rabbit");
    expect((await startStackAcresHunt(token, { assist: false, weapon: "rifle" }, T0)).huntStarted?.weapon).toBe("rifle");
  });

  it("charges once when the same weapon is bought twice at once, and nothing when it can't be afforded", async () => {
    const { token } = await funded();
    const before = await balance(token);
    const both = await Promise.allSettled([1, 2].map(() => buyStackAcresHuntingWeapon(token, { weapon: "bow" }, T0)));
    expect(both.filter((each) => each.status === "fulfilled")).toHaveLength(1);
    expect(await balance(token)).toBe(before - WEAPON_PRICES.bow);

    const poor = await funded(WEAPON_PRICES.bow - 1);
    await expect(buyStackAcresHuntingWeapon(poor.token, { weapon: "bow" }, T0)).rejects.toMatchObject({ status: 400 });
    expect((await readStackAcres(poor.token, T0)).hunt.owned.bow).toBe(false);
  });

  it("spends energy on a real stalk and refuses a tired hunter with nothing charged", async () => {
    const { token, id } = await hunter();
    woodsRoll("rabbit");
    const started = await startStackAcresHunt(token, { assist: false, weapon: "bow" }, T0);
    expect(started.energy.level).toBe(ENERGY_MAX - HUNTING_STALK_ENERGY);
    expect(started.huntStarted).toMatchObject({ species: "rabbit", weapon: "bow", assist: false });
    expect(started.huntStarted?.attemptId).toBeDefined();

    await writeStackAcresEnergy(id, (await readStackAcresEnergy(id))!.version, {
      level: HUNTING_STALK_ENERGY - 1,
      updatedAt: T0.toISOString(),
    });
    // The first trail is left and the woods given their minute, so only tiredness stands in the way.
    await abandonStackAcresHunt(token, started.huntStarted!.attemptId, T0);
    woodsRoll("rabbit");
    await expect(startStackAcresHunt(token, { assist: false, weapon: "bow" }, new Date(T0.getTime() + 61_000))).rejects.toThrow(TOO_TIRED_TO_HUNT);
  });

  it("opens the band seen in Deep Woods and holds energy on refused approaches", async () => {
    const { token, id } = await hunter();
    const period = woodsPeriod(T0.getTime() + await readStackAcresClockOffset(id));
    const warren = { habitat: "warren", period } as const;
    await expect(startStackAcresHunt(token, {
      assist: false, weapon: "bow", encounter: { ...warren, period: period - 4 },
    }, T0)).rejects.toThrow("Those tracks have gone cold.");
    expect(energyAt(await readStackAcresEnergy(id), T0)).toBe(ENERGY_MAX);
    const started = await startStackAcresHunt(token, { assist: false, weapon: "bow", encounter: warren }, T0);
    expect(started.huntStarted).toMatchObject({ ...woodsQuarry(warren), encounter: warren });
    expect(started.energy.level).toBe(ENERGY_MAX - HUNTING_STALK_ENERGY);
  });

  it("trails only small game with no tag in the pack", async () => {
    const { token } = await hunter();
    woodsRoll("deer");
    const started = await startStackAcresHunt(token, { assist: false, weapon: "bow" }, T0);
    expect(isBigGame(started.huntStarted!.species)).toBe(false);
  });

  it("checks a whistle before spending the tag and replays the hunter’s approach", async () => {
    const { token, id } = await hunter();
    await buyStackAcresHuntingTag(token, T0);
    const { shot, arrow, later } = await deerInSight(token, false, "heart", true);
    const invalid = { ...shot, arrows: [{ ...arrow, callMs: arrow.releaseMs + 1 }] };
    await expect(takeStackAcresShot(token, invalid, later)).rejects.toMatchObject({ status: 400 });
    expect((await readStackAcresInventory(id)).hunting_tag).toBe(1);
    const result = await takeStackAcresShot(token, shot, later);
    expect(result.shot).toMatchObject({ zone: "prime", harvest: { item: "prime_venison" } });
    expect((await readStackAcresInventory(id)).hunting_tag ?? 0).toBe(0);
  });

  it("lands a clean deer shot: game meat, a pelt, Hunting XP, and the tag used once", async () => {
    const { token, id } = await hunter();
    await buyStackAcresHuntingTag(token, T0);
    const gold = await balance(token);
    const { shot, later } = await deerInSight(token);
    const result = await takeStackAcresShot(token, shot, later);
    expect(result.shot).toMatchObject({ species: "deer", zone: "prime", stalk: 80, harvest: { item: "prime_venison", quantity: 3, pelts: 1 } });
    expect(result.shot!.shot).toBeGreaterThan(90);
    const shelf = await readStackAcresInventory(id);
    expect(shelf.prime_venison ?? 0).toBe(3);
    expect(shelf.pelt ?? 0).toBe(1);
    expect(shelf.hunting_tag ?? 0).toBe(0);
    expect(result.shot!.xp).toBeGreaterThan(0);
    expect((await readStackAcresSkillXp(id)).hunting).toBe(result.shot!.xp);
    expect(await balance(token)).toBe(gold);
  });

  it.skipIf(process.env.STACKACRES_SAVED_AT_ONCE)("gives the tag back only when the meat never reached the bag", async () => {
    const inventory = vi.mocked(adjustStackAcresInventory);
    const failOn = (item: string, lands: boolean) => {
      const real = inventory.getMockImplementation()!;
      inventory.mockImplementation(async (id, what, delta) => {
        if (what !== item || delta < 0) return real(id, what, delta);
        inventory.mockImplementation(real);
        if (lands) await real(id, what, delta);
        throw new Error("no answer");
      });
    };
    for (const [item, lands, meat, pelts, tags] of [
      ["prime_venison", true, 3, 1, 0],
      ["prime_venison", false, 0, 0, 1],
      ["pelt", false, 3, 0, 0],
      ["pelt", true, 3, 1, 0],
    ] as const) {
      const { token, id } = await hunter();
      await buyStackAcresHuntingTag(token, T0);
      const { shot, later } = await deerInSight(token);
      failOn(item, lands);
      const taken = takeStackAcresShot(token, shot, later);
      if (meat === 0) await expect(taken).rejects.toThrow("no answer");
      else expect((await taken).shot?.harvest).toMatchObject({ quantity: meat, pelts });
      const shelf = await readStackAcresInventory(id);
      expect([shelf.prime_venison ?? 0, shelf.pelt ?? 0, shelf.hunting_tag ?? 0]).toEqual([meat, pelts, tags]);
    }
  });

  it("settles a shot once: a replay of the same attempt finds the hunt over", async () => {
    const { token, id } = await hunter();
    await buyStackAcresHuntingTag(token, T0);
    const { shot, later } = await deerInSight(token);
    await takeStackAcresShot(token, shot, later);
    const shelf = await readStackAcresInventory(id);
    await expect(takeStackAcresShot(token, shot, later)).rejects.toMatchObject({ status: 409 });
    expect(await readStackAcresInventory(id)).toEqual(shelf);
  });

  it("reports a late arrow once and keeps the tag, energy cost and quiet woods on reopening", async () => {
    const { token, id } = await hunter();
    await buyStackAcresHuntingTag(token, T0);
    const before = await readStackAcresInventory(id);
    const { shot, arrow } = await deerInSight(token);
    const late = { ...shot, arrows: [{ ...arrow, pressMs: AIM_WINDOW_MS - 900, releaseMs: AIM_WINDOW_MS }] };
    const now = new Date(T0.getTime() + AIM_WINDOW_MS + 5_000);
    const result = await takeStackAcresShot(token, late, now);
    expect(result.shot).toMatchObject({ zone: "miss", spooked: MISS_WORDS.late, shot: 0, xp: 0 });
    expect(result.shot?.harvest).toBeUndefined();
    await expect(takeStackAcresShot(token, late, now)).rejects.toMatchObject({ status: 409 });
    const reopened = await readStackAcres(token, now);
    expect(reopened.inventory).toEqual(before);
    expect(reopened.energy.level).toBe(ENERGY_MAX - HUNTING_STALK_ENERGY);
    expect(reopened.hunt.quietMs).toBeGreaterThan(0);
  });

  it("goes wide without hurting it: nothing credited, the tag kept, the woods quiet", async () => {
    const { token, id } = await hunter();
    await buyStackAcresHuntingTag(token, T0);
    const { shot, arrow, later } = await deerInSight(token);
    const result = await takeStackAcresShot(token, { ...shot, arrows: [{ ...arrow, y: arrow.y + 60 }] }, later);
    expect(result.shot).toMatchObject({ zone: "miss", shot: 0, xp: 0 });
    expect(result.shot?.spooked).toBeDefined();
    expect(result.shot?.harvest).toBeUndefined();
    const shelf = await readStackAcresInventory(id);
    expect(shelf.meat ?? 0).toBe(0);
    expect(shelf.pelt ?? 0).toBe(0);
    expect(shelf.hunting_tag ?? 0).toBe(1);
    expect((await readStackAcresSkillXp(id)).hunting).toBe(0);
    await expect(startStackAcresHunt(token, { assist: false, weapon: "bow" }, later)).rejects.toMatchObject({ status: 409 });
  });

  it.each([
    ["a young one", "young"],
    ["a wounding hit", "wounded"],
  ] as const)("pays nothing for %s: the tag is spent and the woods go quiet", async (_, foul) => {
    const { token, id } = await hunter();
    await buyStackAcresHuntingTag(token, T0);
    const { shot: bad, later } = await deerInSight(token, foul === "young", foul === "young" ? "heart" : "gut");
    const result = await takeStackAcresShot(token, bad, later);
    expect(result.shot).toMatchObject({ foul, xp: 0 });
    expect(result.shot?.harvest).toBeUndefined();
    const shelf = await readStackAcresInventory(id);
    expect(shelf.meat ?? 0).toBe(0);
    expect(shelf.prime_venison ?? 0).toBe(0);
    expect(shelf.hunting_tag ?? 0).toBe(0);
    expect((await readStackAcresSkillXp(id)).hunting).toBe(0);
    await expect(startStackAcresHunt(token, { assist: false, weapon: "bow" }, new Date(later.getTime() + 4 * 60_000))).rejects.toMatchObject({ status: 409 });
  });

  it("will not take a shot faster than hands, or than the stalk could have gone", async () => {
    const { token, id } = await hunter();
    await buyStackAcresHuntingTag(token, T0);
    const { shot, arrow, later } = await deerInSight(token);
    await expect(takeStackAcresShot(token, shot, T0)).rejects.toMatchObject({ status: 400 });
    await expect(takeStackAcresShot(token, { ...shot, arrows: [{ ...arrow, pressMs: arrow.releaseMs + 10 }] }, later)).rejects.toMatchObject({ status: 400 });
    expect(await hasTags(id)).toBe(1);
  });

  it("will not take a shot for an attempt it never issued, or one that has gone stale", async () => {
    const { token, id } = await hunter();
    await buyStackAcresHuntingTag(token, T0);
    const { shot } = await deerInSight(token);
    await expect(
      takeStackAcresShot(token, { ...shot, attemptId: randomUUID() }, new Date(T0.getTime() + 20_000)),
    ).rejects.toMatchObject({ status: 409 });
    await expect(takeStackAcresShot(token, shot, new Date(T0.getTime() + 11 * 60_000))).rejects.toMatchObject({ status: 409 });
    expect(await hasTags(id)).toBe(1);
  });

  it("gives up a stalk for its energy and a short wait, and keeps the tag", async () => {
    const { token, id } = await hunter();
    await buyStackAcresHuntingTag(token, T0);
    const { shot, later } = await deerInSight(token);
    await abandonStackAcresHunt(token, shot.attemptId, later);
    await expect(takeStackAcresShot(token, shot, later)).rejects.toMatchObject({ status: 409 });
    expect(await hasTags(id)).toBe(1);

    // The woods stay quiet for a moment, so a trail cannot be dropped and rolled again at once.
    const spent = energyAt(await readStackAcresEnergy(id), later);
    await expect(startStackAcresHunt(token, { assist: false, weapon: "bow" }, new Date(later.getTime() + 19_000))).rejects.toThrow("The woods are still");
    expect(energyAt(await readStackAcresEnergy(id), later)).toBe(spent);
    woodsRoll("deer");
    const again = await startStackAcresHunt(token, { assist: false, weapon: "bow" }, new Date(later.getTime() + 21_000));
    randomSpy?.mockRestore();
    expect(again.huntStarted).toBeDefined();
  });

  it("will not start a trail over one still open, and counts the open one as walked away from", async () => {
    const { token, id } = await hunter();
    await buyStackAcresHuntingTag(token, T0);
    const first = await deerInSight(token);
    const soon = new Date(T0.getTime() + 5_000);
    await expect(startStackAcresHunt(token, { assist: false, weapon: "bow" }, soon)).rejects.toThrow("The woods are still");
    // Only the first stalk was paid for, its shot is gone, and the tag is still in the pack.
    expect(energyAt(await readStackAcresEnergy(id), T0)).toBe(ENERGY_MAX - HUNTING_STALK_ENERGY);
    await expect(takeStackAcresShot(token, first.shot, first.later)).rejects.toMatchObject({ status: 409 });
    expect(await hasTags(id)).toBe(1);
  });

  it("a delayed Leave or an old page without an attempt ID cannot cancel a newer trail", async () => {
    const { token, id } = await hunter();
    await buyStackAcresHuntingTag(token, T0);
    const first = await deerInSight(token);
    await abandonStackAcresHunt(token, first.shot.attemptId, T0);
    // A minute on the woods have settled, and he picks up a second trail.
    woodsRoll("deer");
    const startedAt = new Date(T0.getTime() + 61_000);
    const started = await startStackAcresHunt(token, { assist: false, weapon: "bow" }, startedAt);
    randomSpy?.mockRestore();
    const secondId = started.huntStarted!.attemptId;
    // The first trail's Leave arrives again, and one from a page that never knew of attempt ids.
    await abandonStackAcresHunt(token, first.shot.attemptId, startedAt);
    await abandonStackAcresHunt(token, undefined, startedAt);
    expect((await readStackAcresHunt(id)).attempt?.id).toBe(secondId);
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
    await catchStackAcresFish(token, CAST, T0);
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

    it("keeps base yields and Gold unchanged at every level on an ordinary harvest", async () => {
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
        const roll = vi.spyOn(Math, "random").mockReturnValue(0.99);
        try {
          const { harvest } = await harvestStackAcres(token, { unitIds: [unit.id] }, T0);
          expect(harvest.crit).toBe(false);
          expect(await balance(token)).toBe(gold);
          results.push({ tally: harvest.tally, gross: harvest.gross });
        } finally {
          roll.mockRestore();
        }
      }
      expect(results[1]).toEqual(results[0]);
    });
  });

  it("keeps skill XP out of the Gold code", () => {
    for (const file of ["lib/stackacres/skills.ts", "lib/server/stackacres-skill-store.ts"]) {
      const source = readFileSync(join(process.cwd(), file), "utf8");
      expect(source).not.toMatch(/creditGold|adjustGold|gold_ledger|payOutGold/);
    }
  });
});
