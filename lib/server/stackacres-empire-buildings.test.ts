import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { groundTakenFor, offLimitsGround } from "@/lib/stackacres/building-ground";
import { EMPIRE_BUILDINGS, EMPIRE_MAP, fireAt, buildingTiles, isPlaced, mapForArea, placementProblem, placementProblemForArea, type EmpireBuildingKind, type PlacedEmpireBuilding } from "@/lib/stackacres/empire-buildings";
import { FAR_FIELD_MAP_X, isFarFieldHoeable } from "@/lib/stackacres/far-field-ground";
import { farFieldObstacleKeys } from "@/lib/stackacres/far-field-obstacles";
import { isFenceableMapTile } from "@/lib/stackacres/fences";
import { mapToSoilTile } from "@/lib/stackacres/hoeable";
import { SPRINKLER_KINDS } from "@/lib/stackacres/sprinklers";
import * as profileStore from "./profile-store";
import { adjustGold, ensureProfile, setUnlimitedGold } from "./profile-store";
import * as buildingStore from "./stackacres-empire-building-store";
import {
  __resetStackAcresEmpireBuildingsForTest,
  listEmpireBuildings,
  placeEmpireBuilding,
} from "./stackacres-empire-building-store";
import { layoutFingerprint } from "@/lib/stackacres/empire-buildings";
import {
  StackAcresRequestError,
  buyEmpireBuilding,
  lunchAction,
  buyStackAcresGuardDog,
  buyStackAcresStock,
  pickUpOwnedEmpireBuilding,
  placeOwnedEmpireBuilding,
  placeStackAcresAnimal,
  placeStackAcresFencePiece,
  placeStackAcresPathPiece,
  placeStackAcresSoilTile,
  placeStackAcresSprinklerPiece,
  readStackAcres,
} from "./stackacres-service";
import { __resetStackAcresFencesForTest } from "./stackacres-fence-store";
import { __resetStackAcresPathsForTest } from "./stackacres-path-store";
import { __resetStackAcresForTest, writeStackAcresEnergy, adjustStackAcresInventory, readStackAcresInventory } from "./stackacres-store";

const T0 = new Date("2026-09-30T12:00:00Z");

async function player({ gold = 100_000, wood = 500 } = {}) {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  await adjustGold(profile.id, gold - profile.goldBalance);
  if (wood) await adjustStackAcresInventory(profile.id, "wood", wood);
  return { token, id: profile.id };
}

async function purse(token: string, id: string) {
  const inventory = await readStackAcresInventory(id);
  return { gold: (await ensureProfile(token)).goldBalance, wood: inventory.wood ?? 0 };
}

function spot(kind: "pen" | "coop", placed: PlacedEmpireBuilding[] = []): { tx: number; ty: number } {
  for (let ty = 0; ty < EMPIRE_MAP.height; ty++) {
    for (let tx = 0; tx < EMPIRE_MAP.width; tx++) if (
      placementProblem(kind, tx, ty, placed, null, [], new Set(), farFieldObstacleKeys(new Set())) === null &&
      buildingTiles(kind, tx, ty).every((tile) => isFarFieldHoeable(tile.tx, tile.ty))
    ) return { tx, ty };
  }
  throw new Error("no room");
}

vi.mock("./profile-store", async (importOriginal) => {
  const real = await importOriginal<typeof import("./profile-store")>();
  return { ...real, spendGoldByProfileLedgered: vi.fn(real.spendGoldByProfileLedgered) };
});
vi.mock("./stackacres-empire-building-store", async (importOriginal) => {
  const real = await importOriginal<typeof import("./stackacres-empire-building-store")>();
  return { ...real, placeEmpireBuilding: vi.fn(real.placeEmpireBuilding) };
});
const REAL_PROFILES = await vi.importActual<typeof import("./profile-store")>("./profile-store");
const REAL_BUILDINGS = await vi.importActual<typeof import("./stackacres-empire-building-store")>("./stackacres-empire-building-store");

beforeEach(() => {
  vi.mocked(profileStore.spendGoldByProfileLedgered).mockImplementation(REAL_PROFILES.spendGoldByProfileLedgered);
  vi.mocked(buildingStore.placeEmpireBuilding).mockImplementation(REAL_BUILDINGS.placeEmpireBuilding);
  __resetStackAcresForTest();
  __resetStackAcresEmpireBuildingsForTest();
  __resetStackAcresFencesForTest();
  __resetStackAcresPathsForTest();
});

describe("trees and yard pieces", () => {
  const grass = (kind: EmpireBuildingKind, placed: PlacedEmpireBuilding[] = []) => {
    const cleared = groundTakenFor(kind, "homestead", { beds: [], sprinklers: [], fences: [], paths: [], dogs: [], units: [], greenhouse: null, cleared: new Set() });
    const offLimits = offLimitsGround("homestead", new Set());
    const { width, height } = mapForArea("homestead");
    for (let ty = 0; ty < height; ty++) {
      for (let tx = 0; tx < width; tx++) if (placementProblemForArea("homestead", kind, tx, ty, placed, null, [], cleared, offLimits) === null) return { tx, ty };
    }
    throw new Error("no grass");
  };
  const standing = async (id: string) => (await listEmpireBuildings(id)).filter(isPlaced);

  it.each(["campfire", "cooking-fire"] as const)("uses a placed %s without tools, Gold, wood or energy", async kind => {
    const { token, id } = await player({ gold: 0, wood: 0 });
    await writeStackAcresEnergy(id, 0, { level: 0, updatedAt: T0.toISOString() });
    await adjustStackAcresInventory(id, "trout", 2);
    const at = grass(kind);
    await buyEmpireBuilding(token, { kind, area: "homestead", ...at }, T0);
    const fire = fireAt(await standing(id), at.tx + EMPIRE_BUILDINGS[kind].w - 1, at.ty)!;
    const grill = { action: "grill", item: "trout", pack: false, fireId: fire.id } as const;
    const view = await lunchAction(token, grill, T0);
    expect(view.energy.level).toBe(10);
    expect(view.inventory.trout).toBe(1);
    await pickUpOwnedEmpireBuilding(token, { id: fire.id }, T0);
    await expect(lunchAction(token, grill, T0)).rejects.toThrow(/campfire/);
    expect((await readStackAcresInventory(id)).trout).toBe(1);
  });

  it("cost nothing, even for a player with nothing", async () => {
    const { token, id } = await player({ gold: 0, wood: 0 });
    const before = await purse(token, id);
    const at = grass("apple-tree");
    vi.mocked(profileStore.spendGoldByProfileLedgered).mockClear();
    const view = await buyEmpireBuilding(token, { kind: "apple-tree", area: "homestead", ...at }, T0);
    expect(view.empire.buildings).toEqual([expect.objectContaining({ kind: "apple-tree", area: "homestead", ...at })]);
    expect(await purse(token, id)).toEqual(before);
    expect(vi.mocked(profileStore.spendGoldByProfileLedgered)).not.toHaveBeenCalled();
  });

  it("move, go into storage, and come back out of it instead of piling up", async () => {
    const { token, id } = await player();
    await buyEmpireBuilding(token, { kind: "bucket", area: "homestead", ...grass("bucket") }, T0);
    const [bucket] = await standing(id);
    const beside = grass("bucket", [bucket]);
    await placeOwnedEmpireBuilding(token, { id: bucket.id, ...beside }, T0);
    expect(await standing(id)).toEqual([expect.objectContaining({ id: bucket.id, ...beside })]);
    await pickUpOwnedEmpireBuilding(token, { id: bucket.id }, T0);
    expect(await standing(id)).toEqual([]);
    await buyEmpireBuilding(token, { kind: "bucket", area: "homestead", ...beside }, T0);
    expect(await listEmpireBuildings(id)).toEqual([expect.objectContaining({ id: bucket.id, ...beside })]);
  });

  it("two asked for at once are two pieces, and only one takes a square", async () => {
    const { token, id } = await player();
    const first = grass("crate");
    const second = grass("crate", [{ id: "x", kind: "crate", area: "homestead", ...first }]);
    await Promise.all([first, second].map((at) => buyEmpireBuilding(token, { kind: "crate", area: "homestead", ...at }, T0)));
    expect(await standing(id)).toHaveLength(2);
    await expect(buyEmpireBuilding(token, { kind: "bucket", area: "homestead", ...first }, T0)).rejects.toThrow("Something else is standing there.");
    expect(await listEmpireBuildings(id)).toHaveLength(2);
  });

  it("aren't for the Far Field, and nothing made up can be placed", async () => {
    const { token } = await player();
    await expect(buyEmpireBuilding(token, { kind: "fountain", area: "empire", ...spot("pen") }, T0)).rejects.toThrow("isn't for sale here");
    await expect(buyEmpireBuilding(token, { kind: "toString", area: "homestead", tx: 1, ty: 1 }, T0)).rejects.toThrow("Not a real building.");
  });

  it("stand on a path already laid", async () => {
    const { token, id } = await player();
    const at = grass("park-bench");
    await placeStackAcresPathPiece(token, { ...at, kind: "flagstone" }, T0);
    await buyEmpireBuilding(token, { kind: "park-bench", area: "homestead", ...at }, T0);
    expect(await standing(id)).toHaveLength(1);
  });
});

describe("Far Field buildings", () => {
  it("won't sell a building that isn't for sale, and takes nothing", async () => {
    const { token, id } = await player();
    const before = await purse(token, id);
    await expect(buyEmpireBuilding(token, { kind: "greenhouse", ...spot("pen") }, T0)).rejects.toThrow("isn't for sale here");
    expect(await purse(token, id)).toEqual(before);
  });

  it("buying one takes its Gold and Wood and puts it down", async () => {
    const { token, id } = await player();
    const before = await purse(token, id);
    const at = spot("pen");
    const view = await buyEmpireBuilding(token, { kind: "pen", ...at }, T0);
    const after = await purse(token, id);
    const def = EMPIRE_BUILDINGS.pen;
    expect(after.gold).toBe(before.gold - def.gold);
    expect(after.wood).toBe(before.wood - def.materials.find((m) => m.item === "wood")!.quantity);
    expect(view.empire.buildings).toEqual([expect.objectContaining({ kind: "pen", ...at })]);
    expect(view.empire.wood).toBe(after.wood);
  });

  it("a coop takes its bedding Straw, and without it nothing is taken", async () => {
    const { token, id } = await player();
    const at = spot("coop");
    const before = await purse(token, id);
    await expect(buyEmpireBuilding(token, { kind: "coop", ...at }, T0)).rejects.toThrow(/Straw/);
    expect(await purse(token, id)).toEqual(before);

    await adjustStackAcresInventory(id, "straw", 12);
    const view = await buyEmpireBuilding(token, { kind: "coop", ...at }, T0);
    expect(view.empire.straw).toBe(0);
    expect(view.empire.buildings).toEqual([expect.objectContaining({ kind: "coop" })]);
  });

  it("short on Wood, nothing is taken", async () => {
    const { token, id } = await player({ wood: 1 });
    const before = await purse(token, id);
    await expect(buyEmpireBuilding(token, { kind: "pen", ...spot("pen") }, T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await purse(token, id)).toEqual(before);
    expect((await readStackAcres(token, T0)).empire.buildings).toHaveLength(0);
  });

  it("short on Gold, the Wood comes back", async () => {
    const { token, id } = await player({ gold: 10 });
    const before = await purse(token, id);
    await expect(buyEmpireBuilding(token, { kind: "pen", ...spot("pen") }, T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await purse(token, id)).toEqual(before);
  });

  it("a spot the rules refuse costs nothing", async () => {
    const { token, id } = await player();
    const before = await purse(token, id);
    await expect(buyEmpireBuilding(token, { kind: "pen", tx: 0, ty: 0 }, T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await purse(token, id)).toEqual(before);
  });

  it("won't let a second building stand on the first, and refunds it", async () => {
    const { token, id } = await player();
    const at = spot("pen");
    await buyEmpireBuilding(token, { kind: "pen", ...at }, T0);
    const before = await purse(token, id);
    await expect(buyEmpireBuilding(token, { kind: "pen", ...at }, T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await purse(token, id)).toEqual(before);
  });

  it("moving, picking up and putting back down are free", async () => {
    const { token, id } = await player();
    const first = spot("pen");
    let view = await buyEmpireBuilding(token, { kind: "pen", ...first }, T0);
    const barn = view.empire.buildings[0];
    const before = await purse(token, id);

    const next = spot("pen", [{ ...barn, tx: first.tx, ty: first.ty, id: "elsewhere" }]);
    view = await placeOwnedEmpireBuilding(token, { id: barn.id, ...next }, T0);
    expect(view.empire.buildings[0]).toMatchObject({ id: barn.id, ...next });

    view = await pickUpOwnedEmpireBuilding(token, { id: barn.id }, T0);
    expect(view.empire.buildings[0]).toMatchObject({ id: barn.id, tx: null, ty: null });
    expect(view.empire.buildings.filter(isPlaced)).toHaveLength(0);

    view = await placeOwnedEmpireBuilding(token, { id: barn.id, ...first }, T0);
    expect(view.empire.buildings[0]).toMatchObject({ id: barn.id, ...first });
    expect(await purse(token, id)).toEqual(before);
  });

  it("gives the Wood and Metal back when the Gold charge itself fails", async () => {
    const { token, id } = await player();
    const before = await purse(token, id);
    vi.mocked(profileStore.spendGoldByProfileLedgered).mockRejectedValueOnce(new Error("network down"));
    await expect(buyEmpireBuilding(token, { kind: "pen", ...spot("pen") }, T0)).rejects.toThrow("network down");
    expect(await purse(token, id)).toEqual(before);
  });

  it("keeps the building and the charge when the write landed but its answer was lost", async () => {
    const { token, id } = await player();
    const before = await purse(token, id);
    vi.mocked(buildingStore.placeEmpireBuilding).mockImplementationOnce(async (...args) => {
      await REAL_BUILDINGS.placeEmpireBuilding(...args);
      throw new Error("timed out");
    });
    await buyEmpireBuilding(token, { kind: "pen", ...spot("pen") }, T0);
    expect((await listEmpireBuildings(id)).filter(isPlaced)).toHaveLength(1);
    const barn = EMPIRE_BUILDINGS.pen;
    const wood = barn.materials.find((m) => m.item === "wood")?.quantity ?? 0;
    expect(await purse(token, id)).toEqual({ gold: before.gold - barn.gold, wood: before.wood - wood });
  });

  it("doesn't pay Gold back to an account that was never charged it", async () => {
    const { token, id } = await player();
    await setUnlimitedGold(id, true);
    const before = await purse(token, id);
    vi.mocked(buildingStore.placeEmpireBuilding).mockResolvedValueOnce("overlap");
    await expect(buyEmpireBuilding(token, { kind: "pen", ...spot("pen") }, T0)).rejects.toThrow();
    expect(await purse(token, id)).toEqual(before);
  });

  it("the store refuses a write checked against a layout that has since changed", async () => {
    const { token, id } = await player();
    const at = spot("pen");
    const stale = layoutFingerprint(await listEmpireBuildings(id));
    await buyEmpireBuilding(token, { kind: "pen", ...at }, T0);
    const elsewhere = spot("pen", (await listEmpireBuildings(id)).filter(isPlaced));
    expect(await placeEmpireBuilding(id, null, "pen", elsewhere.tx, elsewhere.ty, stale)).toBe("stale");
    const fresh = layoutFingerprint(await listEmpireBuildings(id));
    expect(await placeEmpireBuilding(id, null, "pen", elsewhere.tx, elsewhere.ty, fresh)).toMatchObject({ placed: expect.any(String) });
  });

  it("won't move someone else's building", async () => {
    const owner = await player();
    const view = await buyEmpireBuilding(owner.token, { kind: "pen", ...spot("pen") }, T0);
    const stranger = await player();
    await expect(
      placeOwnedEmpireBuilding(stranger.token, { id: view.empire.buildings[0].id, ...spot("pen") }, T0),
    ).rejects.toBeInstanceOf(StackAcresRequestError);
  });
});

describe("a coop's first hen", () => {
  const beside = (at: { tx: number; ty: number }) => {
    const own = new Set(buildingTiles("coop", at.tx, at.ty).map((t) => `${t.tx},${t.ty}`));
    return buildingTiles("coop", at.tx, at.ty)
      .flatMap((t) => [{ tx: t.tx - 1, ty: t.ty }, { tx: t.tx + 1, ty: t.ty }, { tx: t.tx, ty: t.ty - 1 }])
      .filter((t) => !own.has(`${t.tx},${t.ty}`) && isFenceableMapTile(t.tx, t.ty));
  };

  it("needs four pieces of the tool belt's fence, and says they count", async () => {
    const { token, id } = await player();
    await adjustStackAcresInventory(id, "straw", 12);
    const at = { tx: 39, ty: 32 };
    await expect(buyStackAcresStock(token, { stock: "hen" }, T0)).rejects.toThrow(/need a Chicken Coop/);
    await buyEmpireBuilding(token, { kind: "coop", area: "homestead", ...at }, T0);
    const squares = beside(at).slice(0, 4);
    for (const square of squares.slice(0, 3)) await placeStackAcresFencePiece(token, square, T0);
    const { gold } = await purse(token, id);
    await expect(buyStackAcresStock(token, { stock: "hen" }, T0)).rejects.toThrow(/Fence is in your Bag/);
    expect((await purse(token, id)).gold).toBe(gold);
    await placeStackAcresFencePiece(token, squares[3], T0);
    expect((await buyStackAcresStock(token, { stock: "hen" }, T0)).units).toHaveLength(1);
  });

  it("isn't sold to a Far Field coop on the strength of the Homestead's fence", async () => {
    const { token, id } = await player();
    await adjustStackAcresInventory(id, "straw", 12);
    const at = { tx: 14, ty: 8 };
    await placeEmpireBuilding(id, null, "coop", "empire", at.tx, at.ty, "");
    for (const square of beside(at).slice(0, 4)) await placeStackAcresFencePiece(token, square, T0);
    await expect(buyStackAcresStock(token, { stock: "hen" }, T0)).rejects.toThrow(/4 pieces of fence/);
  });
});

describe("buildings on the Homestead", () => {
  const at = { tx: 39, ty: 32 };
  const inside = { tx: 40, ty: 33 };
  const sheepOf = (view: { units: { id: string; stock: string }[] }) => view.units.find((unit) => unit.stock === "pig")!;

  it("lets nothing be dug, laid or set down inside one", async () => {
    const { token, id } = await player();
    await adjustStackAcresInventory(id, "stone", 50);
    await buyEmpireBuilding(token, { kind: "doghouse", area: "homestead", ...inside }, T0);
    const sheep = sheepOf(await buyStackAcresStock(token, { stock: "pig" }, T0));
    const { gold } = await purse(token, id);

    await expect(placeStackAcresSoilTile(token, mapToSoilTile(inside.tx, inside.ty), T0)).rejects.toThrow("Something you placed is in the way.");
    await expect(placeStackAcresFencePiece(token, inside, T0)).rejects.toThrow("Something you placed is in the way.");
    await expect(placeStackAcresAnimal(token, { unitId: sheep.id, ...inside }, T0)).rejects.toThrow("Something you placed is in the way.");
    await expect(placeStackAcresSprinklerPiece(token, { ...mapToSoilTile(inside.tx, inside.ty), kind: SPRINKLER_KINDS[0] }, T0)).rejects.toThrow("Something you placed is in the way.");
    await expect(buyStackAcresGuardDog(token, inside, T0)).rejects.toThrow(/already standing/);
    expect((await purse(token, id)).gold).toBe(gold);
  });

  it("won't go down on a fence or on an animal, and takes nothing for trying", async () => {
    const { token, id } = await player();
    await adjustStackAcresInventory(id, "straw", 12);
    const sheep = sheepOf(await buyStackAcresStock(token, { stock: "pig" }, T0));
    await placeStackAcresAnimal(token, { unitId: sheep.id, ...inside }, T0);
    const before = await purse(token, id);
    await expect(buyEmpireBuilding(token, { kind: "coop", area: "homestead", ...at }, T0)).rejects.toThrow(/standing there/);
    expect(await purse(token, id)).toEqual(before);
    await placeStackAcresAnimal(token, { unitId: sheep.id, tx: 45, ty: 33 }, T0);
    await placeStackAcresFencePiece(token, inside, T0);
    await expect(buyEmpireBuilding(token, { kind: "coop", area: "homestead", ...at }, T0)).rejects.toThrow(/standing there/);
  });

  it("doesn't get in the way on the Far Field at the same tile", async () => {
    const { token } = await player();
    let open: { fx: number; fy: number } | null = null;
    for (let fy = 20; fy < 40 && !open; fy++) for (let fx = 30; fx < 60 && !open; fx++) {
      if (isFarFieldHoeable(fx, fy) && placementProblemForArea("homestead", "doghouse", fx, fy, []) === null) open = { fx, fy };
    }
    await buyEmpireBuilding(token, { kind: "doghouse", area: "homestead", tx: open!.fx, ty: open!.fy }, T0);
    const view = await placeStackAcresSoilTile(token, mapToSoilTile(FAR_FIELD_MAP_X + open!.fx, open!.fy), T0);
    expect(view.soilTiles).toHaveLength(1);
  });
});

describe("the Far Field's counts", () => {
  it("shows the Wood and Wheat the barn really holds", async () => {
    const { token, id } = await player();
    await adjustStackAcresInventory(id, "wheat", 4);
    const view = await readStackAcres(token, T0);
    expect(view.empire).toMatchObject({ wood: 500, wheat: 4 });
  });
});

describe("beds on the Far Field", () => {
  const bedAt = (fx: number, fy: number) => mapToSoilTile(FAR_FIELD_MAP_X + fx, fy);

  function openTile(): { fx: number; fy: number } {
    for (let fy = 1; fy < EMPIRE_MAP.height - 1; fy++) {
      for (let fx = 1; fx < EMPIRE_MAP.width - 1; fx++) if (isFarFieldHoeable(fx, fy)) return { fx, fy };
    }
    throw new Error("no open tile");
  }

  it("lets the hoe break open Far Field grass, and keeps the bed", async () => {
    const { token } = await player();
    const { fx, fy } = openTile();
    const view = await placeStackAcresSoilTile(token, bedAt(fx, fy), T0);
    expect(view.soilTiles).toEqual([expect.objectContaining(bedAt(fx, fy))]);
    expect((await readStackAcres(token, T0)).soilTiles).toHaveLength(1);
  });

  it("refuses the treeline and the way in from the bridge", async () => {
    const { token } = await player();
    await expect(placeStackAcresSoilTile(token, bedAt(0, 10), T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    const keep = [...EMPIRE_MAP.keepClear][0].split(",").map(Number);
    await expect(placeStackAcresSoilTile(token, bedAt(keep[0], keep[1]), T0)).rejects.toBeInstanceOf(StackAcresRequestError);
  });

  it("refuses ground a building stands on", async () => {
    const { token } = await player();
    const at = spot("pen");
    await buyEmpireBuilding(token, { kind: "pen", ...at }, T0);
    const [under] = buildingTiles("pen", at.tx, at.ty);
    await expect(placeStackAcresSoilTile(token, bedAt(under.tx, under.ty), T0)).rejects.toThrow("Something you placed is in the way.");
  });

  it("won't put a building down on a bed", async () => {
    const { token, id } = await player();
    const at = spot("pen");
    const [under] = buildingTiles("pen", at.tx, at.ty);
    await placeStackAcresSoilTile(token, bedAt(under.tx, under.ty), T0);
    const before = await purse(token, id);
    await expect(buyEmpireBuilding(token, { kind: "pen", ...at }, T0)).rejects.toThrow("Something is standing there. Clear it first.");
    expect(await purse(token, id)).toEqual(before);
  });
});

describe("building out the starter clearing", () => {
  it("requires gathered Stone and Wood once for a Workshop, even after storage and relocation", async () => {
    const { token, id } = await player({ wood: 24, gold: 500 });
    const site = { area: "homestead", kind: "woodshed", tx: 40, ty: 12 } as const;
    await expect(buyEmpireBuilding(token, site, T0)).rejects.toThrow(/Stone/);
    expect(await purse(token, id)).toEqual({ wood: 24, gold: 500 });
    await adjustStackAcresInventory(id, "stone", 12);
    const built = await buyEmpireBuilding(token, site, T0);
    expect(await purse(token, id)).toEqual({ wood: 0, gold: 0 });
    expect((await readStackAcresInventory(id)).stone ?? 0).toBe(0);
    const building = built.empire.buildings[0];
    await pickUpOwnedEmpireBuilding(token, { id: building.id }, T0);
    await placeOwnedEmpireBuilding(token, { id: building.id, tx: 44, ty: 12 }, T0);
    expect(await listEmpireBuildings(id)).toEqual([{ ...building, tx: 44 }]);
    expect(await purse(token, id)).toEqual({ wood: 0, gold: 0 });
  });


  it("charges once, keeps the original on a failed move and stores and replaces it for free", async () => {
    const { token, id } = await player();
    const before = await purse(token, id);
    const first = { tx: 40, ty: 12 };
    const rubble = { tx: 40, ty: 18 };
    const piece = { kind: "scarecrow", area: "homestead" } as const;
    await expect(buyEmpireBuilding(token, { ...piece, ...rubble }, T0)).rejects.toThrow("Clear it first");
    expect(await purse(token, id)).toEqual(before);
    const bought = await buyEmpireBuilding(token, { ...piece, ...first }, T0);
    const building = bought.empire.buildings[0];
    expect(building).toMatchObject({ ...piece, ...first });
    const paid = { wood: before.wood - 10, gold: before.gold - 100 };
    expect(await purse(token, id)).toEqual(paid);
    await expect(placeOwnedEmpireBuilding(token, { id: building.id, ...rubble }, T0)).rejects.toThrow("Clear it first");
    expect(await listEmpireBuildings(id)).toEqual([building]);
    await pickUpOwnedEmpireBuilding(token, { id: building.id }, T0);
    expect((await listEmpireBuildings(id))[0].tx).toBeNull();
    await placeOwnedEmpireBuilding(token, { id: building.id, tx: 44, ty: 12 }, T0);
    expect(await listEmpireBuildings(id)).toEqual([{ ...building, tx: 44 }]);
    expect(await purse(token, id)).toEqual(paid);
  });
});
