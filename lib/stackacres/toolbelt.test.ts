import { describe, expect, it } from "vitest";
import { ACRE_NOT_YOURS, ACRE_TREELINE, acreById } from "./acres";
import { BAG_TOOLS, BELT_TOOLS, QUICK_TOOLS, WATER_TOOLS, HOE_SET_TO_LIFT, beltAnimation, isBagTool, resolveBeltAction, type BeltContext, type BeltTarget } from "./toolbelt";
import type { StackAcresUnitSnapshot } from "./units";

const NOW = Date.parse("2026-09-17T12:00:00.000Z");

function unit(over: Partial<StackAcresUnitSnapshot> = {}): StackAcresUnitSnapshot {
  return {
    id: "u1",
    stock: "carrot",
    state: "working",
    progress: 0.5,
    readyAt: new Date(NOW + 60_000).toISOString(),
    permanent: false,
    soilSlot: 0,
    housedIn: null,
    muckFee: null,
    seed: false,
    ...over,
  } as StackAcresUnitSnapshot;
}

function ctx(over: Partial<BeltContext> = {}): BeltContext {
  return {
    water: 5,
    feed: 5,
    gold: 1000,
    nowMs: NOW,
    seed: "carrot",
    seedsHeld: 4,
    wood: 10,
    ...over,
  };
}

const bareBed: BeltTarget = { unit: null, tile: { tx: 4, ty: 7 }, bedded: true, fenced: false };
const bareGround: BeltTarget = { unit: null, tile: { tx: 4, ty: 7 }, bedded: false, fenced: false };
const offField: BeltTarget = { unit: null, tile: null, bedded: false, fenced: false };
const fencedGround: BeltTarget = { unit: null, tile: { tx: 4, ty: 7 }, bedded: false, fenced: true };

describe("the watering can", () => {
  it("waters a dry crop", () => {
    const target: BeltTarget = { ...bareBed, unit: unit({ state: "dry" }) };
    expect(resolveBeltAction("can", target, ctx())).toEqual({ kind: "water", unitId: "u1" });
  });

  it("stays quiet on a crop that is not thirsty, rather than knocking on wood", () => {
    const target: BeltTarget = { ...bareBed, unit: unit({ state: "working" }) };
    const action = resolveBeltAction("can", target, ctx());
    expect(action).toMatchObject({ kind: "nothing", why: "waiting" });
  });

  it("says to refill when the can is empty", () => {
    const target: BeltTarget = { ...bareBed, unit: unit({ state: "dry" }) };
    const action = resolveBeltAction("can", target, ctx({ water: 0 }));
    expect(action).toMatchObject({ kind: "nothing", why: "blocked" });
    expect(action).toHaveProperty("reason", expect.stringContaining("well"));
  });
});

describe("the hand", () => {
  it("picks a ready crop", () => {
    const target: BeltTarget = { ...bareBed, unit: unit({ state: "ready", progress: 1 }) };
    expect(resolveBeltAction("hand", target, ctx())).toEqual({ kind: "collect", unitId: "u1" });
  });

  it("sends a thirsty crop to the can instead of watering it", () => {
    const target: BeltTarget = { ...bareBed, unit: unit({ state: "dry" }) };
    const action = resolveBeltAction("hand", target, ctx());
    expect(action).toMatchObject({ kind: "nothing", why: "blocked" });
    expect(action).toHaveProperty("reason", expect.stringContaining("watering can"));
  });

  it("treats empty ground as a plain walk, with nothing floated", () => {
    expect(resolveBeltAction("hand", bareGround, ctx())).toEqual({ kind: "idle" });
    expect(resolveBeltAction("hand", offField, ctx())).toEqual({ kind: "idle" });
  });
});

describe("the hoe", () => {
  it("lays a bed on bare field ground", () => {
    expect(resolveBeltAction("hoe", bareGround, ctx())).toEqual({ kind: "till", tx: 4, ty: 7 });
  });

  it("only digs: pressing again on a bed it just dug never lifts it, armed or not", () => {
    expect(resolveBeltAction("hoe", bareBed, ctx())).toMatchObject({ kind: "nothing", why: "waiting" });
    expect(resolveBeltAction("hoe", { ...bareBed, armed: true }, ctx())).toMatchObject({ kind: "nothing", why: "waiting" });
  });

  it("switched to lifting, asks before lifting a bed that is already down, then lifts it", () => {
    const lifting = ctx({ hoeLifts: true });
    expect(resolveBeltAction("hoe", bareBed, lifting)).toEqual({
      kind: "arm-lift",
      tx: 4,
      ty: 7,
      reason: "Press again to lift this bed.",
    });
    expect(resolveBeltAction("hoe", { ...bareBed, armed: true }, lifting)).toEqual({ kind: "lift", tx: 4, ty: 7 });
  });

  it("switched to lifting, digs nothing and says how to dig again", () => {
    expect(resolveBeltAction("hoe", bareGround, ctx({ hoeLifts: true }))).toEqual({
      kind: "nothing",
      reason: HOE_SET_TO_LIFT,
      why: "blocked",
    });
  });

  it("never lifts a bed with something growing on it, armed or not", () => {
    const planted: BeltTarget = { ...bareBed, armed: true, unit: unit() };
    expect(resolveBeltAction("hoe", planted, ctx({ hoeLifts: true }))).toMatchObject({ kind: "nothing", why: "blocked" });
  });

  it("refuses off the paddocks and the Crop Fields, where there is no bed to lay", () => {
    expect(resolveBeltAction("hoe", offField, ctx())).toMatchObject({ kind: "nothing", why: "blocked" });
  });

  it("digs with nothing else in hand: the hoe is free", () => {
    expect(resolveBeltAction("hoe", bareGround, ctx({ gold: 0, seedsHeld: 0 }))).toEqual({
      kind: "till",
      tx: 4,
      ty: 7,
    });
  });
});

describe("the seed pouch", () => {
  it("sows the crop on the wheel onto the tapped bed", () => {
    expect(resolveBeltAction("seeds", bareBed, ctx())).toEqual({ kind: "plant", tx: 4, ty: 7, stock: "carrot" });
  });

  it("sends the player to the hoe when the ground is not broken", () => {
    const action = resolveBeltAction("seeds", bareGround, ctx());
    expect(action).toHaveProperty("reason", expect.stringContaining("hoe"));
  });

  it("refuses a bed that already has something growing on it", () => {
    const target: BeltTarget = { ...bareBed, unit: unit() };
    expect(resolveBeltAction("seeds", target, ctx())).toMatchObject({ kind: "nothing", why: "blocked" });
  });

  it("harvests and replants a ready crop when the same seed is held", () => {
    const target: BeltTarget = { ...bareBed, unit: unit({ state: "ready", progress: 1 }) };
    expect(resolveBeltAction("seeds", target, ctx())).toEqual({ kind: "replant", unitId: "u1" });
  });

  it("asks the player to pick a seed when the wheel is empty", () => {
    const action = resolveBeltAction("seeds", bareBed, ctx({ seed: null }));
    expect(action).toHaveProperty("reason", "The pouch is empty. Cora keeps seed at the market or the grocery in town.");
  });

  it("names the crop it has run out of", () => {
    const action = resolveBeltAction("seeds", bareBed, ctx({ seedsHeld: 0 }));
    expect(action).toHaveProperty("reason", expect.stringContaining("Carrot"));
  });
});

describe("beltAnimation", () => {
  it("acts out everything that is sent, and nothing that is not", () => {
    expect(beltAnimation({ kind: "water", unitId: "u1" })).toBe("water");
    expect(beltAnimation({ kind: "collect", unitId: "u1" })).toBe("harvest");
    expect(beltAnimation({ kind: "replant", unitId: "u1" })).toBe("harvest");
    expect(beltAnimation({ kind: "clear", unitId: "u1" })).toBe("harvest");
    expect(beltAnimation({ kind: "till", tx: 0, ty: 0 })).toBe("hoe");
    expect(beltAnimation({ kind: "lift", tx: 0, ty: 0 })).toBe("hoe");
    expect(beltAnimation({ kind: "plant", tx: 0, ty: 0, stock: "carrot" })).toBe("plant");
    expect(beltAnimation({ kind: "fence", tx: 0, ty: 0 })).toBe("fence");
    expect(beltAnimation({ kind: "unfence", tx: 0, ty: 0 })).toBe("fence");
    expect(beltAnimation({ kind: "nothing", reason: "no", why: "blocked" })).toBeNull();
    expect(beltAnimation({ kind: "idle" })).toBeNull();
  });
});

describe("the fence", () => {
  it("puts a piece up on open grass", () => {
    expect(resolveBeltAction("fence", bareGround, ctx())).toEqual({ kind: "fence", tx: 4, ty: 7 });
  });

  it("wants its Wood first", () => {
    expect(resolveBeltAction("fence", bareGround, ctx({ wood: 1 }))).toMatchObject({ kind: "nothing", why: "blocked" });
  });

  it("stays off beds and off the road", () => {
    expect(resolveBeltAction("fence", bareBed, ctx())).toMatchObject({ kind: "nothing" });
    expect(resolveBeltAction("fence", offField, ctx())).toMatchObject({ kind: "nothing" });
  });

  it("asks once before taking a piece down, then takes it", () => {
    expect(resolveBeltAction("fence", fencedGround, ctx())).toMatchObject({ kind: "arm-unfence" });
    expect(resolveBeltAction("fence", { ...fencedGround, armed: true }, ctx())).toEqual({ kind: "unfence", tx: 4, ty: 7 });
  });

  it("keeps the hoe off a fenced square", () => {
    expect(resolveBeltAction("hoe", fencedGround, ctx())).toMatchObject({ kind: "nothing" });
  });
});

describe("wild ground the farm has not bought", () => {
  const unowned: BeltTarget = { ...bareGround, gate: { ok: false, reason: "not_owned", acre: acreById("S01")! } };
  const treeline: BeltTarget = { ...bareGround, gate: { ok: false, reason: "treeline" } };
  const owned: BeltTarget = { ...bareGround, gate: { ok: true } };

  it("opens the deed for the acre instead of digging", () => {
    expect(resolveBeltAction("hoe", unowned, ctx())).toEqual({ kind: "deed", acreId: "S01" });
  });

  it("opens the deed instead of putting a fence up, even with no Wood in hand", () => {
    expect(resolveBeltAction("fence", unowned, ctx())).toEqual({ kind: "deed", acreId: "S01" });
    expect(resolveBeltAction("fence", unowned, ctx({ wood: 0 }))).toEqual({ kind: "deed", acreId: "S01" });
  });

  it("says the treeline is not for building", () => {
    expect(resolveBeltAction("hoe", treeline, ctx())).toEqual({ kind: "nothing", reason: ACRE_TREELINE, why: "blocked" });
    expect(resolveBeltAction("fence", treeline, ctx())).toEqual({ kind: "nothing", reason: ACRE_TREELINE, why: "blocked" });
  });

  it("digs and fences as usual on an acre that is theirs, or where no gate was worked out", () => {
    expect(resolveBeltAction("hoe", owned, ctx())).toEqual({ kind: "till", tx: 4, ty: 7 });
    expect(resolveBeltAction("hoe", bareGround, ctx())).toEqual({ kind: "till", tx: 4, ty: 7 });
    expect(resolveBeltAction("fence", owned, ctx())).toEqual({ kind: "fence", tx: 4, ty: 7 });
  });

  it("lets a bed they already have be lifted, whoever owns the ground now", () => {
    expect(resolveBeltAction("hoe", { ...bareBed, gate: { ok: false, reason: "treeline" } }, ctx({ hoeLifts: true }))).toMatchObject({ kind: "arm-lift" });
  });

  it("never swings the farmer for a deed", () => {
    expect(beltAnimation({ kind: "deed", acreId: "S01" })).toBeNull();
    expect(ACRE_NOT_YOURS).toContain("isn't yours");
  });
});

describe("the Cobblestone", () => {
  it("lays a piece on open ground for Stone, and asks twice before picking one up", () => {
    expect(resolveBeltAction("path", bareGround, ctx({ stone: 3 }))).toEqual({ kind: "path", tx: 4, ty: 7 });
    const laid: BeltTarget = { ...bareGround, pathed: true };
    expect(resolveBeltAction("path", laid, ctx({ stone: 0 }))).toMatchObject({ kind: "arm-unpath" });
    expect(resolveBeltAction("path", { ...laid, armed: true }, ctx())).toEqual({ kind: "unpath", tx: 4, ty: 7 });
  });

  it("says so when there is no Stone, and refuses beds, fences and off the ground", () => {
    expect(resolveBeltAction("path", bareGround, ctx({ stone: 0 }))).toMatchObject({ kind: "nothing", why: "blocked" });
    expect(resolveBeltAction("path", bareBed, ctx({ stone: 3 }))).toMatchObject({ kind: "nothing" });
    expect(resolveBeltAction("path", fencedGround, ctx({ stone: 3 }))).toMatchObject({ kind: "nothing" });
    expect(resolveBeltAction("path", offField, ctx({ stone: 3 }))).toMatchObject({ kind: "nothing" });
  });

  it("keeps the hoe, the fence and the sprinkler off a piece", () => {
    const laid: BeltTarget = { ...bareGround, pathed: true };
    expect(resolveBeltAction("hoe", laid, ctx())).toMatchObject({ kind: "nothing" });
    expect(resolveBeltAction("fence", laid, ctx())).toMatchObject({ kind: "nothing" });
    expect(resolveBeltAction("sprinkler", laid, ctx({ stone: 20 }))).toMatchObject({ kind: "nothing" });
  });
});

describe("belt and bag", () => {
  it("keeps four tools on the belt and the rest in the bag", () => {
    expect(QUICK_TOOLS).toEqual(["hand", "hoe", "can", "seeds"]);
    expect(isBagTool("fence")).toBe(true);
    expect(isBagTool("sprinkler")).toBe(true);
    expect(isBagTool("path")).toBe(true);
    expect(isBagTool("rod")).toBe(true);
    expect(isBagTool("hoe")).toBe(false);
  });

  it("places every tool in exactly one of the two", () => {
    const placed = [...QUICK_TOOLS, ...BAG_TOOLS].sort();
    expect(placed).toEqual([...BELT_TOOLS, ...WATER_TOOLS].sort());
  });
});

describe("looking in on an animal", () => {
  const TODAY = "2026-09-17";
  const sheep = (over: Partial<StackAcresUnitSnapshot> = {}): BeltTarget => ({
    unit: unit({ stock: "pig", state: "working", soilSlot: null, ...over }), tile: null, bedded: false, fenced: false,
  });

  it("tends a fed animal nobody has seen to today", () => {
    expect(resolveBeltAction("hand", sheep(), ctx({ careDay: TODAY }))).toEqual({ kind: "tend", unitId: "u1" });
    expect(resolveBeltAction("hand", sheep({ caredOn: "2026-09-16" }), ctx({ careDay: TODAY }))).toEqual({ kind: "tend", unitId: "u1" });
  });

  it("has nothing to do once it has had its visit", () => {
    expect(resolveBeltAction("hand", sheep({ caredOn: TODAY }), ctx({ careDay: TODAY })).kind).toBe("nothing");
  });

  it("feeds a hungry one and collects from a ready one first", () => {
    expect(resolveBeltAction("hand", sheep({ state: "hungry" }), ctx({ careDay: TODAY, shelfFeed: { straw: 2 } })).kind).toBe("feed");
    expect(resolveBeltAction("hand", sheep({ state: "ready" }), ctx({ careDay: TODAY })).kind).toBe("collect");
  });

  it("never offers to tend a crop", () => {
    const crop: BeltTarget = { ...bareBed, unit: unit() };
    expect(resolveBeltAction("hand", crop, ctx({ careDay: TODAY })).kind).toBe("nothing");
  });
});
