import { describe, expect, it } from "vitest";
import { iconForWord, interactWordForTag, liveTools, nextSeed, resolveSmartAction, type SmartInput } from "./smart-action";
import type { BeltContext, BeltTarget } from "./toolbelt";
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

const ctx = (over: Partial<BeltContext> = {}): BeltContext => ({
  water: 5,
  feed: 5,
  gold: 1000,
  nowMs: NOW,
  seed: "carrot",
  seedsHeld: 4,
  wood: 10,
  ...over,
});

const tile = { tx: 4, ty: 7 };
const grass: BeltTarget = { unit: null, tile, bedded: false, fenced: false };
const bareBed: BeltTarget = { unit: null, tile, bedded: true, fenced: false };
const offField: BeltTarget = { unit: null, tile: null, bedded: false, fenced: false };
const onBed = (u: StackAcresUnitSnapshot): BeltTarget => ({ unit: u, tile, bedded: true, fenced: false });

const plan = (over: Partial<SmartInput>) =>
  resolveSmartAction({ world: null, soil: grass, ctx: ctx(), pinned: "hand", nearWater: false, ...over });

describe("resolveSmartAction priority", () => {
  it("interact beats harvest, even over a ripe crop", () => {
    const ripe = onBed(unit({ state: "ready" }));
    const result = plan({ world: { kind: "interact", word: "Talk" }, soil: ripe });
    expect(result).toMatchObject({ kind: "interact", tier: 1, world: true, word: "Talk", tool: null });
  });

  it("a ripe crop is harvested with the hand, ahead of any matching tool", () => {
    const result = plan({ soil: onBed(unit({ state: "ready" })), pinned: "can" });
    expect(result).toMatchObject({ kind: "harvest", tier: 2, tool: "hand", word: "Harvest" });
  });

  it("forage beats a tool that fits", () => {
    const result = plan({ world: { kind: "forage" }, soil: grass });
    expect(result).toMatchObject({ kind: "forage", tier: 2, world: true, word: "Pick" });
  });

  it("a harvest on the square wins over forage beside it", () => {
    const result = plan({ world: { kind: "forage" }, soil: onBed(unit({ state: "ready" })) });
    expect(result.kind).toBe("harvest");
  });

  it("dry soil with a crop on it gets the can", () => {
    const result = plan({ soil: onBed(unit({ state: "dry" })) });
    expect(result).toMatchObject({ kind: "water", tier: 3, tool: "can", word: "Water" });
  });

  it("a watered crop offers nothing, so the button goes quiet", () => {
    expect(plan({ soil: onBed(unit({ state: "working" })) }).kind).toBe("none");
  });

  it("an empty can on a dry crop offers nothing", () => {
    expect(plan({ soil: onBed(unit({ state: "dry" })), ctx: ctx({ water: 0 }) }).kind).toBe("none");
  });

  it("a bare bed gets the active seed", () => {
    const result = plan({ soil: bareBed });
    expect(result).toMatchObject({ kind: "plant", tier: 3, tool: "seeds", word: "Plant" });
  });

  it("a bare bed with no seed left does not fall to the hoe or lift the bed", () => {
    expect(plan({ soil: bareBed, ctx: ctx({ seedsHeld: 0 }) }).kind).toBe("none");
  });

  it("open grass gets the hoe", () => {
    expect(plan({ soil: grass })).toMatchObject({ kind: "dig", tier: 3, tool: "hoe", word: "Dig" });
  });

  it("a tree gets the axe and a rock the pickaxe, through the world path", () => {
    expect(plan({ world: { kind: "axe" }, soil: offField })).toMatchObject({ kind: "axe", tier: 3, world: true, word: "Chop" });
    expect(plan({ world: { kind: "pickaxe" }, soil: offField })).toMatchObject({ kind: "pickaxe", tier: 3, world: true, word: "Mine" });
  });

  it("a rock in front of grass is mined, not dug", () => {
    expect(plan({ world: { kind: "pickaxe" }, soil: grass }).kind).toBe("pickaxe");
  });

  it("the pinned item is the last resort", () => {
    expect(plan({ soil: bareBed, ctx: ctx({ seedsHeld: 0, wood: 10, hoeLifts: true }), pinned: "hoe" })).toMatchObject({ kind: "pinned", tier: 4, tool: "hoe", word: "Lift" });
  });

  it("a hoe picked by hand plants the bed it just dug, and never offers to lift it", () => {
    expect(plan({ soil: bareBed, pinned: "hoe" })).toMatchObject({ kind: "plant", tool: "seeds" });
    expect(plan({ soil: bareBed, ctx: ctx({ seedsHeld: 0 }), pinned: "hoe" }).kind).toBe("none");
  });

  it("a hoe switched to lifting lifts a bare bed even with seeds in the pouch", () => {
    expect(plan({ soil: bareBed, ctx: ctx({ hoeLifts: true }), pinned: "hoe" })).toMatchObject({ kind: "pinned", tool: "hoe", word: "Lift" });
  });

  it("keeps the hoe in the drawer over a bed it could lift, so it can be switched to lifting", () => {
    expect(liveTools(bareBed, ctx({ seedsHeld: 0 }), false).has("hoe")).toBe(true);
  });

  it("the hand pinned still plants on that bed, so lifting only follows a deliberate pick", () => {
    expect(plan({ soil: bareBed, pinned: "hand" }).kind).toBe("plant");
  });

  it("a pinned hoe does not lift a bed with a crop on it", () => {
    expect(plan({ soil: onBed(unit({ state: "dry" })), pinned: "hoe" }).kind).toBe("water");
  });

  it("a fence picked from the bag goes up on open grass instead of the hoe digging it", () => {
    const grass: BeltTarget = { unit: null, tile: { tx: 3, ty: 3 }, bedded: false, fenced: false, gate: { ok: true } };
    expect(plan({ soil: grass, pinned: "hoe" }).tool).toBe("hoe");
    expect(plan({ soil: grass, pinned: "fence" })).toMatchObject({ kind: "pinned", tool: "fence", word: "Build" });
  });

  it("a pinned fence works where nothing else fits", () => {
    const fencedOverBed = { ...bareBed, bedded: false };
    expect(plan({ soil: { ...fencedOverBed, fenced: true }, pinned: "fence" })).toMatchObject({ kind: "pinned", tool: "fence", word: "Lift" });
  });

  it("a pinned placeable with no ground to go on stays quiet", () => {
    const noGround: BeltTarget = { unit: null, tile: null, bedded: false, fenced: false };
    expect(plan({ soil: noGround, pinned: "fence" }).kind).toBe("none");
  });

  it("the pinned rod casts only by the water", () => {
    expect(plan({ soil: offField, pinned: "rod", nearWater: true })).toMatchObject({ kind: "pinned", tool: "rod", word: "Cast" });
    expect(plan({ soil: offField, pinned: "rod", nearWater: false }).kind).toBe("none");
  });

  it("nothing in front is no plan", () => {
    expect(plan({ soil: offField })).toMatchObject({ kind: "none", tier: null, tool: null });
  });
});

describe("liveTools", () => {
  it("lists only what has something to do here", () => {
    const live = liveTools(onBed(unit({ state: "dry" })), ctx(), false);
    expect([...live]).toEqual(["can"]);
    expect(live.has("can")).toBe(true);
    expect(live.has("seeds")).toBe(false);
    expect(live.has("hoe")).toBe(false);
  });

  it("offers the hoe and the placeables on open grass, and the rod by the dock", () => {
    const live = liveTools(grass, ctx(), true);
    expect(live.has("hoe")).toBe(true);
    expect(live.has("fence")).toBe(true);
    expect(live.has("rod")).toBe(true);
    expect(live.has("can")).toBe(false);
  });
});

describe("nextSeed", () => {
  const order = ["wheat", "carrot", "corn"] as const;
  it("cycles through the seeds he has", () => {
    expect(nextSeed(order, { wheat: 2, corn: 1 }, "wheat")).toBe("corn");
    expect(nextSeed(order, { wheat: 2, corn: 1 }, "corn")).toBe("wheat");
  });
  it("starts from the first when none is picked", () => {
    expect(nextSeed(order, { wheat: 2, corn: 1 }, null)).toBe("wheat");
  });
  it("has nowhere to go with one kind or none", () => {
    expect(nextSeed(order, { wheat: 2 }, "wheat")).toBeNull();
    expect(nextSeed(order, {}, null)).toBeNull();
  });
});

describe("interactWordForTag", () => {
  it("names the doors and counters Use can open, and ignores the rest", () => {
    expect(interactWordForTag("barn")).toBe("Open");
    expect(interactWordForTag("stall:bakery")).toBe("Shop");
    expect(interactWordForTag("tree:oak-1")).toBeNull();
    expect(interactWordForTag("dock")).toBeNull();
  });
});

describe("button pictures", () => {
  it("gives a prop's word its own picture and everything else the hand", () => {
    expect(iconForWord("Shop")).toBe("shop");
    expect(iconForWord("Sleep")).toBe("sleep");
    expect(iconForWord("Fill")).toBe("can");
    expect(iconForWord("Chop")).toBe("hand");
  });

  it("draws the tool for what it does", () => {
    expect(plan({ soil: onBed(unit({ state: "dry" })) }).icon).toBe("can");
    expect(plan({ soil: bareBed }).icon).toBe("pouch");
    expect(plan({ soil: grass }).icon).toBe("hoe");
    expect(plan({ world: { kind: "axe" }, soil: offField }).icon).toBe("axe");
    expect(plan({ world: { kind: "pickaxe" }, soil: offField }).icon).toBe("pick");
    expect(plan({ world: { kind: "interact", word: "Shop" }, soil: offField }).icon).toBe("shop");
  });
});
