import { describe, expect, it, vi } from "vitest";
import { ChipScene, type RenderChip } from "./chip-scene";
import { MOTION, sprayDurationMs } from "./chip-motion";

const BIG_BLIND = 10;
const SEATS = 6;

function makeScene() {
  const onChanged = vi.fn();
  return { scene: new ChipScene(onChanged), onChanged };
}

function settle(scene: ChipScene, budgetMs = 6000): number {
  let elapsed = 0;
  while (!scene.isIdle() && elapsed < budgetMs) {
    scene.update(1000 / 60, false);
    elapsed += 1000 / 60;
  }
  return elapsed;
}

const keyOf = (chip: RenderChip) => `${chip.denomination}:${chip.seed}`;

describe("the two populations", () => {
  it("never draws a permanent chip while the chip carrying it is still in the air", () => {
    const { scene } = makeScene();
    scene.syncPile(9, 1, false);
    expect(scene.debugPileSize()).toBe(5);
    expect(scene.drawList().filter((chip) => !chip.airborne)).toHaveLength(0);

    settle(scene);
    expect(scene.drawList()).toHaveLength(5);
    for (const chip of scene.drawList()) expect(chip.airborne).toBe(false);
  });

  it("never lists one chip twice", () => {
    const { scene } = makeScene();
    scene.syncPile(370, BIG_BLIND, false);
    scene.syncBets([{ slot: 1, amount: 80 }, { slot: 3, amount: 250 }], SEATS, BIG_BLIND);
    scene.spawnBet(2, SEATS, 120, BIG_BLIND, "raise");
    for (let frame = 0; frame < 40; frame += 1) {
      const list = scene.drawList();
      expect(new Set(list.map(keyOf)).size).toBe(list.length);
      scene.update(1000 / 60, false);
    }
  });
});

describe("the sweep", () => {
  it("builds the new mound after the swept chips land, not alongside them", () => {
    const { scene } = makeScene();
    scene.syncBets([{ slot: 1, amount: 100 }], SEATS, BIG_BLIND);
    settle(scene);
    const sweptChips = scene.debugBetChips();
    scene.sweepBets();
    scene.syncPile(100, BIG_BLIND, false);

    scene.update(sprayDurationMs(sweptChips, MOTION.sweep) / 2, false);
    expect(scene.drawList().filter((chip) => !chip.airborne)).toHaveLength(0);

    settle(scene);
    expect(scene.drawList()).toHaveLength(scene.debugPileSize());
  });
});

describe("the frame", () => {
  it("goes idle after every flight, rather than creeping toward its target", () => {
    const { scene } = makeScene();
    scene.payOut([{ slot: 2, amount: 500 }], SEATS, BIG_BLIND);
    const elapsed = settle(scene);
    expect(scene.isIdle()).toBe(true);
    expect(elapsed).toBeLessThan(sprayDurationMs(12, MOTION.payout) + 1400);
  });

  it("survives a backgrounded tab handing back a nonsense delta", () => {
    const { scene } = makeScene();
    scene.syncPile(100, BIG_BLIND, false);
    scene.update(Number.NaN, false);
    scene.update(-50, false);
    for (const chip of scene.drawList()) {
      expect(Number.isFinite(chip.position.x)).toBe(true);
      expect(Number.isFinite(chip.position.y)).toBe(true);
    }
  });
});

describe("clearing", () => {
  it("reveals every reservation rather than stranding an invisible chip", () => {
    const { scene } = makeScene();
    scene.syncPile(80, BIG_BLIND, false);
    expect(scene.drawList().filter((chip) => !chip.airborne)).toHaveLength(0);
    scene.clearFlights();
    expect(scene.isIdle()).toBe(true);
    expect(scene.drawList()).toHaveLength(scene.debugPileSize());
  });

  it("drops standing bets at a hand boundary without sweeping them", () => {
    const { scene } = makeScene();
    scene.syncBets([{ slot: 2, amount: 100 }], SEATS, BIG_BLIND);
    scene.clearBets();
    expect(scene.debugBetChips()).toBe(0);
  });
});

describe("the table underneath", () => {
  it("lays the mound out at the fit's own chip size", () => {
    // The bug this prevents: a phone's chips are clamped larger than the
    // projection would draw them, and a mound spaced for the unclamped size
    // has overlapping columns.
    const spread = (radius: number) => {
      const { scene } = makeScene();
      scene.setChipRadius(radius);
      scene.syncPile(99, 1, false);
      settle(scene);
      const xs = scene.drawList().map((chip) => chip.position.x);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(spread(0.3)).toBeGreaterThan(spread(0.15));
  });
});
