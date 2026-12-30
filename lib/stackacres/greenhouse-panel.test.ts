import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PlayerProfile } from "@/lib/profile/types";
import {
  GREENHOUSE_CAN_EMPTY,
  greenhouseJobs,
  StackAcresGreenhousePanel,
  greenhouseSeedChoices,
  slotsFor,
  type GreenhousePanelProps,
} from "@/components/arcade/stackacres/stackacres-greenhouse-panel";
import { predictStackAcresAction, type FarmPredictContext } from "./optimistic-actions";
import { withLocalClockUnit } from "./units";
import { WATER_CAPACITY } from "./water-can";

const NOW = new Date("2026-10-05T12:00:00.000Z").getTime();
const DAY = 100;

function ctx(overrides: Partial<FarmPredictContext> = {}): FarmPredictContext {
  const profile = { id: "p1", goldBalance: 1_000, unlimitedGold: false } as PlayerProfile;
  return {
    profile,
    goldBalance: profile.goldBalance,
    unlimitedGold: false,
    units: [],
    feed: 0,
    water: WATER_CAPACITY,
    energy: { level: 100, updatedAt: new Date(NOW).toISOString() },
    capacity: {},
    seedStock: { lettuce: 2 },
    toolTier: "trowel",
    cutters: ["scythe"],
    sectors: [],
    upkeep: { plots: 0, fee: 0, paidToday: 0, due: 0 },
    influence: 0,
    contract: null,
    greenhouse: { tx: 40, ty: 20 },
    cropFieldsUnlocked: false,
    soilTiles: [],
    forageNodes: [],
    landObstacles: [],
    woodNodes: [],
    stoneNodes: [],
    fences: [],
    paths: [],
    sprinklers: [],
    guardDogs: [],
    inventory: {},
    machines: [],
    nowMs: NOW,
    day: DAY,
    ...overrides,
  };
}

describe("greenhouseSeedChoices", () => {
  it("offers only the crops seed is held for, in the catalogue's order", () => {
    expect(greenhouseSeedChoices({ tomato: 1, lettuce: 3, corn: 0 })).toEqual([
      { stock: "lettuce", held: 3 },
      { stock: "tomato", held: 1 },
    ]);
  });
});

describe("a Greenhouse crop from sowing to picking, as the panel shows it", () => {
  const sown = predictStackAcresAction({ action: "stock", stock: "lettuce", inGreenhouse: true }, ctx());
  const seed = sown?.units?.[0];

  it("does not grow on its own, however long it waits", () => {
    if (!seed) throw new Error("No seed was sown.");
    const weekLater = withLocalClockUnit(seed, NOW + 7 * 24 * 60 * 60 * 1000, DAY + 7);
    expect(slotsFor([weekLater])[0]).toMatchObject({ kind: "growing", thirsty: true });
  });

  it("starts growing the moment it is watered, from the can", () => {
    if (!seed) throw new Error("No seed was sown.");
    const watered = predictStackAcresAction({ action: "water", unitId: seed.id }, ctx({ units: [seed] }));
    expect(watered?.water).toBe(WATER_CAPACITY - 1);
    expect(slotsFor(watered?.units ?? [])[0]).toMatchObject({ kind: "growing", thirsty: false, daysLeft: 1 });
  });

  it("is ready to collect after the shortened cycle, which is a day for lettuce under glass", () => {
    if (!seed) throw new Error("No seed was sown.");
    const sown = predictStackAcresAction({ action: "water", unitId: seed.id }, ctx({ units: [seed] }))?.units?.[0];
    if (!sown) throw new Error("The seed was not watered.");
    expect(sown.growDays).toBe(1);
    expect(slotsFor([withLocalClockUnit(sown, NOW, DAY)])[0]).toMatchObject({ kind: "growing" });
    expect(slotsFor([withLocalClockUnit(sown, NOW, DAY + 1)])[0]).toEqual({
      kind: "ready",
      unitId: sown.id,
      stock: "lettuce",
    });
  });
});

function noop(): void {}

function panel(overrides: Partial<GreenhousePanelProps> = {}): string {
  const props: GreenhousePanelProps = {
    units: [],
    seedStock: {},
    water: WATER_CAPACITY,
    busy: false,
    onSow: noop,
    onWater: noop,
    onCollect: noop,
    onClose: noop,
    ...overrides,
  };
  return renderToStaticMarkup(createElement(StackAcresGreenhousePanel, props));
}

function buttons(html: string): string[] {
  return [...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((match) => match[1]);
}

describe("the Greenhouse panel", () => {
  const seed = predictStackAcresAction({ action: "stock", stock: "lettuce", inGreenhouse: true }, ctx())?.units?.[0];
  if (!seed) throw new Error("No seed was sown.");

  it("gives a thirsty crop a Water button", () => {
    const html = panel({ units: [seed] });
    expect(html).toContain("Needs water");
    expect(buttons(html)).toContain("Water");
    expect(html).not.toContain(GREENHOUSE_CAN_EMPTY);
  });

  it("holds the Water button back, and says why, while the can is empty", () => {
    const html = panel({ units: [seed], water: 0 });
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Water<\/button>/);
    expect(html).toContain(GREENHOUSE_CAN_EMPTY);
  });

  it("fills as many beds as there is seed and room for, and no more", () => {
    const fill = (beds: number, over: Partial<FarmPredictContext>) => predictStackAcresAction({ action: "stock", stock: "lettuce", inGreenhouse: true, beds }, ctx(over));
    const full = fill(6, { units: [seed], seedStock: { lettuce: 9 } });
    expect(full?.units).toHaveLength(6);
    expect(full?.seedStock?.lettuce).toBe(4);
    expect(new Set(full?.units?.map((unit) => unit.id)).size).toBe(6);
    expect(fill(6, {})?.units).toHaveLength(2);
    expect(fill(2, { units: full?.units ?? [], seedStock: { lettuce: 4 } })).toBeNull();
    expect(panel({ units: [seed], seedStock: { lettuce: 9 } })).toContain('aria-label="Sow 5 Lettuce"');
    expect(panel({ units: full?.units ?? [], seedStock: { lettuce: 9 } })).not.toContain("Sow 1");
  });

  it("offers one tap for all of them, as far as the can goes", () => {
    const beds = Array.from({ length: 4 }, (_, i) => ({ ...seed, id: `bed-${i}`, state: i === 3 ? ("ready" as const) : seed.state }));
    expect(greenhouseJobs(slotsFor(beds), 2)).toEqual({ ripe: ["bed-3"], thirsty: ["bed-0", "bed-1"], empty: 2 });
    expect(buttons(panel({ units: beds })).join()).toContain("Water");
    expect(panel({ units: beds })).toMatch(/Water (<!-- -->)?3/);
    expect(panel({ units: beds })).not.toContain("Collect all");
  });
});
