import { describe, expect, it } from "vitest";
import { buyOptionsForZone, occupiedCountFor, unitRowAction } from "./district-panel";
import type { StackAcresUnitSnapshot } from "./units";

function unit(overrides: Partial<StackAcresUnitSnapshot> = {}): StackAcresUnitSnapshot {
  return {
    id: "u1",
    state: "working",
    stock: "hen",
    stake: 25,
    yieldQuantity: 4,
    startedAt: "2026-09-04T00:00:00.000Z",
    readyAt: "2026-09-04T00:15:00.000Z",
    progress: 0.2,
    hungryAt: null,
    thirstyAt: null,
    isWatered: true,
    seed: false,
    muckFee: null,
    permanent: false,
    housedIn: null,
    soilSlot: null,
    ...overrides,
  };
}

describe("unitRowAction", () => {
  it("a dry crop offers water, and can never be refused for want of a resource", () => {
    expect(unitRowAction(unit({ state: "dry", stock: "carrot" }), { feed: 0, gold: 0 })).toEqual({
      kind: "water",
    });
    expect(unitRowAction(unit({ state: "dry", stock: "carrot" }), { feed: 99, gold: 99_999 })).toEqual({
      kind: "water",
    });
  });

  it("a hungry unit offers feed, blocked without feed on hand", () => {
    expect(unitRowAction(unit({ state: "hungry" }), { feed: 0, gold: 0 })).toEqual({
      kind: "feed",
      disabled: true,
      reason: "Hungry, and you have no feed. The General Store sells it.",
    });
    expect(unitRowAction(unit({ state: "hungry" }), { feed: 2, gold: 0 })).toEqual({
      kind: "feed",
      disabled: false,
      reason: null,
    });
  });

  it("a mucked unit offers clear, blocked without enough Gold", () => {
    const mucked = unit({ state: "mucked", muckFee: 22 });
    expect(unitRowAction(mucked, { feed: 0, gold: 10 })).toEqual({
      kind: "clear",
      fee: 22,
      disabled: true,
      reason: "Clearing costs 22 Gold.",
    });
    expect(unitRowAction(mucked, { feed: 0, gold: 22 })).toEqual({
      kind: "clear",
      fee: 22,
      disabled: false,
      reason: null,
    });
  });

  it("a permanent working unit offers retire; a growing seeded one offers nothing", () => {
    expect(unitRowAction(unit({ state: "working", permanent: true }), { feed: 0, gold: 0 })).toEqual({
      kind: "retire",
    });
    expect(unitRowAction(unit({ state: "working", permanent: false }), { feed: 0, gold: 0 })).toEqual({
      kind: "none",
    });
  });
});

describe("occupiedCountFor", () => {
  it("counts working, hungry AND mucked -- a mucked unit still holds its slot", () => {
    const units = [
      unit({ id: "a", state: "working" }),
      unit({ id: "b", state: "hungry" }),
      unit({ id: "c", state: "mucked", muckFee: 22 }),
      unit({ id: "d", stock: "cattle", state: "ready" }),
    ];
    expect(occupiedCountFor(units, "hen")).toBe(3);
    expect(occupiedCountFor(units, "cattle")).toBe(1);
  });
});

describe("buyOptionsForZone", () => {
  it("says what one bought to keep is good for, and nothing for one that is only rented", () => {
    const keeps = (zone: "henhaven" | "oxfields", stock: string) =>
      buyOptionsForZone(zone, { units: [], gold: 0, capacity: {} }).find((option) => option.stock === stock)?.keeps;
    expect(keeps("henhaven", "hen")).toBe("One you keep pays for itself in about 55 batches. It gives at least 140, then retires.");
    expect(keeps("oxfields", "steer") ?? null).toBeNull();
  });

  it("never offers to expand a kind that isn't full yet", () => {
    // Regression: this used to check only whether extra slots were maxed, so a brand-new farm offered "Expand
    // capacity".
    const [emptyHen] = buyOptionsForZone("henhaven", { units: [], gold: 1000, capacity: {} });
    expect(emptyHen.atCap).toBe(false);
    expect(emptyHen.expand).toBeNull();

    const twoOwned = [unit({ id: "a" }), unit({ id: "b" })];
    const [almostFull] = buyOptionsForZone("henhaven", { units: twoOwned, gold: 1000, capacity: {} });
    expect(almostFull.atCap).toBe(false);
    expect(almostFull.expand).toBeNull();
  });

  it("says what is short before the tap, not after it", () => {
    const [hen] = buyOptionsForZone("henhaven", { units: [], gold: 20, capacity: {}, henHome: "Hens need a Chicken Coop." });
    expect(hen.label).toBe("Hen");
    expect(hen.seedReason).toBe("Need 15 more Gold");
    expect(hen.outrightReason).toBe("Need 1,730 more Gold");
    expect(hen.home).toBe("Hens need a Chicken Coop.");
    expect(hen.gives).toMatch(/^Gives .*Eggs?, ready 15 real minutes after it moves in\.$/);
    const [sheep] = buyOptionsForZone("wallow", { units: [], gold: 1_000_000, capacity: {}, henHome: "Hens need a Chicken Coop." });
    expect([sheep.home, sheep.seedReason, sheep.outrightReason]).toEqual([null, null, null]);
    expect(hen.eats).toBe("Eats 1 feed every 8 real minutes, and stops while it's hungry.");
    expect(sheep.eats).toBe("Eats 1 feed and 1 Straw every 2 real hours, and stops while it's hungry. Harvest Wheat to get Straw.");
    const [stocked] = buyOptionsForZone("wallow", { units: [], gold: 0, capacity: {}, inventory: { straw: 3 } });
    expect(stocked.eats).toBe("Eats 1 feed and 1 Straw every 2 real hours, and stops while it's hungry.");
  });

  it("counts the Bigger Barn's room, and says how long animals go between meals with it", () => {
    const units = Array.from({ length: 3 }, (_, i) => unit({ id: `h${i}`, stock: "hen" }));
    const [without] = buyOptionsForZone("henhaven", { units, gold: 100_000, capacity: {} });
    const [withBarn] = buyOptionsForZone("henhaven", { units, gold: 100_000, capacity: {}, hasBarn: true });
    expect([without.cap, without.seedReason]).toEqual([3, "No room for another"]);
    expect([withBarn.cap, withBarn.seedReason]).toEqual([5, null]);
    expect(without.eats).toContain("every 8 real minutes");
    expect(withBarn.eats).toContain("every 12 real minutes");
  });

  it("a purchased extra slot raises the cap and clears atCap", () => {
    const units = [unit({ id: "a" }), unit({ id: "b" }), unit({ id: "c" })];
    const [hen] = buyOptionsForZone("henhaven", { units, gold: 1000, capacity: { hen: 1 } });
    expect(hen.cap).toBe(4);
    expect(hen.atCap).toBe(false);
    expect(hen.expand).toBeNull();
  });

  it("expand disappears once the extra-slot ceiling is reached, even while genuinely full", () => {
    const units = [unit({ id: "a" }), unit({ id: "b" }), unit({ id: "c" }), unit({ id: "d" }), unit({ id: "e" }), unit({ id: "f" })];
    const [hen] = buyOptionsForZone("henhaven", { units, gold: 0, capacity: { hen: 3 } });
    expect(hen.cap).toBe(6);
    expect(hen.atCap).toBe(true);
    expect(hen.expand).toBeNull();
  });

  it("a crop has no cap at all, no matter how many are already planted", () => {
    const units = Array.from({ length: 40 }, (_, i) => unit({ id: `c${i}`, stock: "carrot" }));
    const [carrot] = buyOptionsForZone("farmstead", { units, gold: 1000, capacity: {} })
      .filter((o) => o.stock === "carrot");
    expect(carrot.owned).toBe(40);
    expect(carrot.cap).toBeNull();
    expect(carrot.atCap).toBe(false);
    expect(carrot.expand).toBeNull();
    expect(carrot.seedAfford).toBe(true);
    expect(carrot.seedReason).toBeNull();
  });
});

describe("one more place in a full pen", () => {
  const room = (gold: number, wood: number) => {
    const units = Array.from({ length: 8 }, (_, i) => unit({ id: `s${i}`, stock: "pig" }));
    const inventory = { wood };
    return buyOptionsForZone("wallow", { units, gold, capacity: {}, inventory }).find((option) => option.stock === "pig")!.expand!;
  };

  it("says what is short before it is pressed", () => {
    const { cost, timber } = room(1_000_000, 1_000);
    expect(room(cost, timber.need).reason).toBeNull();
    expect(room(cost - 1, timber.need).reason).toBe("Need 1 more Gold");
    expect(room(cost, timber.need - 2).reason).toBe("Need 2 more Wood");
  });
});
