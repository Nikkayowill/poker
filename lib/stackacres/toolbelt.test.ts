import { describe, expect, it } from "vitest";
import { ANIMAL_IN_THE_WAY } from "./herd";
import { ACRE_TREELINE, acreById } from "./acres";
import { BELT_TOOLS, isHomesteadTool, resolveBeltAction, type BeltContext, type BeltTarget } from "./toolbelt";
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
});

describe("the hoe", () => {
  it("lays a bed on bare field ground", () => {
    expect(resolveBeltAction("hoe", bareGround, ctx())).toEqual({ kind: "till", tx: 4, ty: 7 });
  });

  it("never digs up an animal's square", () => {
    expect(resolveBeltAction("hoe", { ...bareGround, occupied: true }, ctx())).toMatchObject({ kind: "nothing", why: "blocked", reason: ANIMAL_IN_THE_WAY });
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

  it("never lifts a bed with something growing on it, armed or not", () => {
    const planted: BeltTarget = { ...bareBed, armed: true, unit: unit() };
    expect(resolveBeltAction("hoe", planted, ctx({ hoeLifts: true }))).toMatchObject({ kind: "nothing", why: "blocked" });
  });

  it("refuses off the paddocks and the Crop Fields, where there is no bed to lay", () => {
    expect(resolveBeltAction("hoe", offField, ctx())).toMatchObject({ kind: "nothing", why: "blocked" });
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

  it("names the crop it has run out of", () => {
    const action = resolveBeltAction("seeds", bareBed, ctx({ seedsHeld: 0 }));
    expect(action).toHaveProperty("reason", expect.stringContaining("Carrot"));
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
});

describe("wild ground the farm has not bought", () => {
  const unowned: BeltTarget = { ...bareGround, gate: { ok: false, reason: "not_owned", acre: acreById("S01")! } };
  const treeline: BeltTarget = { ...bareGround, gate: { ok: false, reason: "treeline" } };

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

  it("lets a bed they already have be lifted, whoever owns the ground now", () => {
    expect(resolveBeltAction("hoe", { ...bareBed, gate: { ok: false, reason: "treeline" } }, ctx({ hoeLifts: true }))).toMatchObject({ kind: "arm-lift" });
  });
});

describe("the Cobblestone", () => {
  it("lays a piece on open ground for Stone, and asks twice before picking one up", () => {
    expect(resolveBeltAction("path", bareGround, ctx({ stone: 3 }))).toEqual({ kind: "path", tx: 4, ty: 7, pathKind: "cobble" });
    const laid: BeltTarget = { ...bareGround, pathed: true };
    expect(resolveBeltAction("path", laid, ctx({ stone: 0 }))).toMatchObject({ kind: "arm-unpath" });
    expect(resolveBeltAction("path", { ...laid, armed: true }, ctx())).toEqual({ kind: "unpath", tx: 4, ty: 7 });
  });

  it("lays the other tiles without any Stone", () => {
    expect(resolveBeltAction("path", bareGround, ctx({ stone: 0, pathKind: "sand" }))).toMatchObject({ kind: "path", pathKind: "sand" });
  });

  it("keeps clear of buildings and of anything still standing", () => {
    for (const target of [{ ...bareGround, built: true }, { ...bareGround, overgrown: true }]) {
      expect(resolveBeltAction("path", target, ctx({ stone: 3 }))).toMatchObject({ kind: "nothing", why: "blocked" });
    }
  });

  it("says so when there is no Stone, and refuses beds, fences and off the ground", () => {
    expect(resolveBeltAction("path", bareGround, ctx({ stone: 0 }))).toMatchObject({ kind: "nothing", why: "blocked" });
    expect(resolveBeltAction("path", bareBed, ctx({ stone: 3 }))).toMatchObject({ kind: "nothing" });
    expect(resolveBeltAction("path", fencedGround, ctx({ stone: 3 }))).toMatchObject({ kind: "nothing" });
    expect(resolveBeltAction("path", offField, ctx({ stone: 3 }))).toMatchObject({ kind: "nothing" });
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

describe("isHomesteadTool", () => {
  it("is the three things that only go down on the Homestead", () => {
    expect(BELT_TOOLS.filter(isHomesteadTool)).toEqual(["fence", "sprinkler", "path"]);
  });
});
