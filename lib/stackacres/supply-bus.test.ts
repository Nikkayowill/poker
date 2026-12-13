import { describe, expect, it } from "vitest";
import {
  BUS_BONUS_SHARE,
  BUS_LEAVES_HOUR,
  busFull,
  busHasLeft,
  busPhaseAt,
  busTier,
  departure,
  drawManifest,
  freshBus,
  manifestValue,
  roomFor,
  shelvesBare,
  type BusLine,
} from "./supply-bus";

const bare = { stocks: [], machines: [] } as const;

describe("the bus calendar", () => {
  it("comes every third day, in the morning, and leaves in the evening", () => {
    expect(busPhaseAt(3, 5)).toEqual({ kind: "due", cycle: 1 });
    expect(busPhaseAt(3, 9)).toEqual({ kind: "here", cycle: 1 });
    expect(busPhaseAt(3, BUS_LEAVES_HOUR - 0.1)).toEqual({ kind: "here", cycle: 1 });
    // Once it has gone the next one is the one to work towards.
    expect(busPhaseAt(3, BUS_LEAVES_HOUR)).toEqual({ kind: "coming", cycle: 2, daysAway: 3 });
    expect(busPhaseAt(4, 12)).toEqual({ kind: "coming", cycle: 2, daysAway: 2 });
    expect(busPhaseAt(5, 12)).toEqual({ kind: "coming", cycle: 2, daysAway: 1 });
  });

  it("says when a bus has left", () => {
    expect(busHasLeft(1, 3, 17)).toBe(false);
    expect(busHasLeft(1, 3, 18)).toBe(true);
    expect(busHasLeft(1, 4, 6)).toBe(true);
    expect(busHasLeft(2, 4, 6)).toBe(false);
  });
});

describe("the manifest", () => {
  it("starts with the actual opening crop, and never empty", () => {
    expect(drawManifest("p", 1, bare, 1)).toEqual([{ item: "radish", quantity: 3 }]);
  });

  it("only asks for what the farm can make", () => {
    const farm = { stocks: ["hen", "wheat"], machines: ["mill"] } as const;
    for (let cycle = 0; cycle < 30; cycle += 1) {
      const items = drawManifest("p", cycle, farm, 4).map((line) => line.item);
      expect(items.every((item) => ["eggs", "wood", "stone", "flour", "cattle_feed", "wheat"].includes(item))).toBe(true);
      expect(items).toContain("eggs");
      expect(new Set(items).size).toBe(items.length);
    }
    expect(Array.from({ length: 30 }, (_, cycle) => drawManifest("p", cycle, farm, 4)).some((manifest) => manifest.some((line) => ["flour", "cattle_feed"].includes(line.item)))).toBe(true);
  });

  it("can rotate a processed good into the third slot, and uses the legacy Sheep Pen id for wool", () => {
    const farm = { stocks: ["hen", "pig", "wheat"], machines: ["mill"] } as const;
    const manifests = Array.from({ length: 30 }, (_, cycle) => drawManifest("p", cycle, farm, 4));
    expect(manifests.some((manifest) => manifest.some((line) => line.item === "flour"))).toBe(true);
    expect(manifests.some((manifest) => manifest.some((line) => line.item === "wool"))).toBe(true);
  });

  it("does not request a processed good when its ingredients are not available", () => {
    const farm = { stocks: ["hen"], machines: ["mill", "oven"] } as const;
    const items = drawManifest("p", 1, farm, 4).map((line) => line.item);
    expect(items.some((item) => ["flour", "bread", "cake", "biscuits"].includes(item))).toBe(false);
  });

  it("rotates the requested crop instead of making Wheat the permanent order", () => {
    const farm = { stocks: ["carrot", "potato", "hen"], machines: [] } as const;
    const manifests = Array.from({ length: 20 }, (_, cycle) => drawManifest("p", cycle, farm, 4));
    const crops = new Set(manifests.map((manifest) => manifest.find((line) => ["carrot", "potato"].includes(line.item))?.item));
    expect(crops).toEqual(new Set(["carrot", "potato"]));
    expect(manifests.every((manifest) => manifest.some((line) => line.item === "eggs"))).toBe(true);
  });

  it("is the same for the same player and cycle, and not the same for everyone", () => {
    const farm = { stocks: ["hen", "cattle"], machines: ["mill"] } as const;
    expect(drawManifest("p", 7, farm, 4)).toEqual(drawManifest("p", 7, farm, 4));
    const seen = new Set(Array.from({ length: 30 }, (_, cycle) => JSON.stringify(drawManifest("p", cycle, farm, 4))));
    expect(seen.size).toBeGreaterThan(1);
  });

  it("asks for more of a bigger farm, up to a limit", () => {
    expect([1, 8, 9, 17, 400].map(busTier)).toEqual([1, 1, 2, 3, 6]);
    expect(drawManifest("p", 1, bare, 400)[0].quantity).toBe(3);
  });
});

describe("loading and leaving", () => {
  const manifest: BusLine[] = [
    { item: "wheat", quantity: 10 },
    { item: "flour", quantity: 4 },
  ];

  it("takes only what the manifest still asks for", () => {
    const bus = { ...freshBus(manifest), loaded: { wheat: 7 } };
    expect(roomFor(bus, "wheat")).toBe(3);
    expect(roomFor(bus, "flour")).toBe(4);
    expect(roomFor(bus, "eggs")).toBe(0);
  });

  it("pays a full bus its sell price plus a quarter, and Influence", () => {
    const bus = { ...freshBus(manifest), loaded: { wheat: 10, flour: 4 } };
    expect(busFull(bus)).toBe(true);
    const value = manifestValue(manifest);
    expect(departure(bus)).toEqual({ status: "full", gold: value + Math.floor(value * BUS_BONUS_SHARE), influence: 30 });
  });

  it("pays a short bus exactly what was loaded, with no bonus, and never less than selling it", () => {
    const bus = { ...freshBus(manifest), loaded: { wheat: 10, flour: 3 } };
    const out = departure(bus);
    expect(out.status).toBe("short");
    expect(out.influence).toBe(0);
    expect(out.gold).toBe(10 * 7 + 3 * 24);
  });

  it("pays nothing for an empty bus, and takes nothing", () => {
    expect(departure(freshBus(manifest))).toEqual({ status: "short", gold: 0, influence: 0 });
  });

  it("leaves the shelves bare only after a short bus", () => {
    expect(shelvesBare(null)).toBe(false);
    expect(shelvesBare({ status: "full" })).toBe(false);
    expect(shelvesBare({ status: "short" })).toBe(true);
  });
});
