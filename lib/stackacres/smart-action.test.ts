import { describe, expect, it } from "vitest";
import { cropWaitReason, interactWordForTag, liveTools, nextSeed, resolveSmartAction, walksWithoutDigging, type SmartInput } from "./smart-action";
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
  it("keeps the chosen desktop tool on crops and soil while Smart adapts", () => {
    expect(plan({ manual: true }).kind).toBe("none");
    expect(plan({}).kind).toBe("dig");
    expect(plan({ manual: true, pinned: "hoe", soil: bareBed }).kind).toBe("none");
    expect(plan({ manual: true, pinned: "seeds", soil: bareBed }).word).toBe("Plant");
    const dry = onBed(unit({ state: "dry" }));
    expect(plan({ manual: true, pinned: "seeds", soil: dry }).kind).toBe("none");
    expect(plan({ manual: true, pinned: "can", soil: dry }).word).toBe("Water");
    expect(plan({ manual: true, pinned: "hoe", world: { kind: "interact", word: "Talk" } }).world).toBe(true);
  });

  it("interact beats harvest, even over a ripe crop", () => {
    const ripe = onBed(unit({ state: "ready" }));
    const result = plan({ world: { kind: "interact", word: "Talk" }, soil: ripe });
    expect(result).toMatchObject({ kind: "interact", tier: 1, world: true, word: "Talk", tool: null });
  });

  it("a ripe crop is harvested with the hand, ahead of any matching tool", () => {
    const result = plan({ soil: onBed(unit({ state: "ready" })), pinned: "can" });
    expect(result).toMatchObject({ kind: "harvest", tier: 2, tool: "hand", word: "Harvest" });
  });

  it("a hungry animal with no feed never has its ground dug up instead", () => {
    const sheep: BeltTarget = { unit: unit({ stock: "pig", state: "hungry" }), tile, bedded: false, fenced: false };
    for (const pinned of ["hand", "hoe", "fence"] as const) {
      expect(plan({ soil: sheep, ctx: ctx({ feed: 0 }), pinned })).toMatchObject({ kind: "none", tool: "hand" });
    }
  });

  it("a path tile that can't go down never digs a bed instead", () => {
    expect(plan({ pinned: "path", ctx: ctx({ stone: 0 }) })).toMatchObject({ kind: "none", tool: null });
    expect(plan({ pinned: "path", ctx: ctx({ stone: 0, pathKind: "sand" }) })).toMatchObject({ kind: "pinned", tool: "path" });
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

  it("a garden weed is pulled, as Ray's list says, and still goes before the hoe", () => {
    expect(plan({ world: { kind: "axe", weed: true }, soil: grass })).toMatchObject({ kind: "axe", word: "Pull", icon: "hand" });
  });

  it("a rock in front of grass is mined, not dug", () => {
    expect(plan({ world: { kind: "pickaxe" }, soil: grass }).kind).toBe("pickaxe");
  });

  it("a hoe picked by hand plants the bed it just dug, and never offers to lift it", () => {
    expect(plan({ soil: bareBed, pinned: "hoe" })).toMatchObject({ kind: "plant", tool: "seeds" });
    expect(plan({ soil: bareBed, ctx: ctx({ seedsHeld: 0 }), pinned: "hoe" }).kind).toBe("none");
  });

  it("a hoe switched to lifting lifts a bare bed even with seeds in the pouch", () => {
    expect(plan({ soil: bareBed, ctx: ctx({ hoeLifts: true }), pinned: "hoe" })).toMatchObject({ kind: "pinned", tool: "hoe", word: "Lift" });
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

  it("a pinned placeable with no ground to go on stays quiet", () => {
    const noGround: BeltTarget = { unit: null, tile: null, bedded: false, fenced: false };
    expect(plan({ soil: noGround, pinned: "fence" }).kind).toBe("none");
  });

  it("lets the farmer throw a net only by water", () => {
    expect(plan({ soil: offField, pinned: "net", nearWater: true })).toMatchObject({ tool: "net", word: "Throw", icon: "net" });
    expect(plan({ soil: offField, pinned: "net", nearWater: false }).kind).toBe("none");
    expect([...liveTools(offField, ctx(), true)]).toEqual(["rod", "net"]);
  });

  it("the pinned rod casts only by the water", () => {
    expect(plan({ soil: offField, pinned: "rod", nearWater: true })).toMatchObject({ kind: "pinned", tool: "rod", word: "Cast" });
    expect(plan({ soil: offField, pinned: "rod", nearWater: false }).kind).toBe("none");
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
});

describe("nextSeed", () => {
  const order = ["wheat", "carrot", "corn"] as const;
  it("cycles through the seeds he has", () => {
    expect(nextSeed(order, { wheat: 2, corn: 1 }, "wheat")).toBe("corn");
    expect(nextSeed(order, { wheat: 2, corn: 1 }, "corn")).toBe("wheat");
  });
  it("has nowhere to go with one kind or none", () => {
    expect(nextSeed(order, { wheat: 2 }, "wheat")).toBeNull();
    expect(nextSeed(order, {}, null)).toBeNull();
  });
});


describe("interactWordForTag", () => {
  it("fits on the action key, which has room for about seven letters", () => {
    for (const tag of ["restaurant-plate", "restaurant-seat", "restaurant-prep", "barn", "thicket", "signpost", "inn", "away:sheep-1"]) {
      expect(interactWordForTag(tag)?.length, tag).toBeLessThanOrEqual(7);
    }
  });
});

describe("walksWithoutDigging", () => {
  const till = { kind: "till", tx: 1, ty: 1 } as Parameters<typeof walksWithoutDigging>[0];

  it("only walks when bare ground was too far to reach", () => {
    expect(walksWithoutDigging(till, { walked: true }, "hand")).toBe(true);
    expect(walksWithoutDigging(till, { walked: false }, "hand")).toBe(false);
    expect(walksWithoutDigging(till, {}, "hand")).toBe(false);
  });

  it("still digs there with the hoe chosen, and still waters a bed he walked to", () => {
    expect(walksWithoutDigging(till, { walked: true }, "hoe")).toBe(false);
    expect(walksWithoutDigging({ kind: "water", unitId: "u1" } as typeof till, { walked: true }, "hand")).toBe(false);
  });
});

describe("cropWaitReason", () => {
  it("says how long a watered crop has left", () => {
    expect(cropWaitReason(onBed(unit({ growDays: 2, daysGrown: 1 })), ctx())).toBe("No water needed today. Ready in 1 day");
  });

  it("says the can is empty over a thirsty crop", () => {
    const dry = onBed(unit({ state: "dry", growDays: 2, daysGrown: 0 }));
    expect(cropWaitReason(dry, ctx({ water: 0 }))).toMatch(/can is empty/);
    expect(cropWaitReason(dry, ctx())).toBeNull();
  });

  it("stays quiet over open ground, an empty bed and a ripe crop", () => {
    expect(cropWaitReason(grass, ctx())).toBeNull();
    expect(cropWaitReason(bareBed, ctx())).toBeNull();
    expect(cropWaitReason(onBed(unit({ state: "ready", growDays: 2, daysGrown: 2 })), ctx())).toBeNull();
  });
});
