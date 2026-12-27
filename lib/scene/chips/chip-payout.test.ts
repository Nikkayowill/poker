import { describe, expect, it, vi } from "vitest";
import { ChipScene } from "./chip-scene";

const SEATS = 6;

function makeScene() {
  return new ChipScene(vi.fn());
}

function settle(scene: ChipScene, budgetMs = 6000): number {
  let elapsed = 0;
  while (!scene.isIdle() && elapsed < budgetMs) {
    scene.update(1000 / 60, false);
    elapsed += 1000 / 60;
  }
  return elapsed;
}

function feltWithChips(): ChipScene {
  const scene = makeScene();
  scene.syncPile(99, 1, false);
  scene.syncBets([{ slot: 3, amount: 60 }], SEATS, 10);
  settle(scene);
  return scene;
}

describe("paying the pot out", () => {
  it("sends the chips that were on the table, from where they were sitting", () => {
    const scene = feltWithChips();
    const before = scene.drawList().map((chip) => ({ ...chip.position }));
    expect(before.length).toBeGreaterThan(6);

    scene.payOut([{ slot: 2, amount: 500 }], SEATS, 10);

    const launched = scene.debugChipPositions();
    expect(launched).toHaveLength(before.length);
    for (const start of launched) {
      const fromARestingChip = before.some(
        (spot) => Math.hypot(spot.x - start.x, spot.z - start.z) < 1e-9,
      );
      expect(fromARestingChip).toBe(true);
    }
  });

  it("takes the standing bets with it — they are part of the pot that was won", () => {
    const scene = feltWithChips();
    expect(scene.debugBetChips()).toBeGreaterThan(0);
    scene.payOut([{ slot: 2, amount: 500 }], SEATS, 10);
    expect(scene.debugBetChips()).toBe(0);
    expect(scene.debugPileSize()).toBe(0);
  });

  it("finishes before the next hand is dealt over the top of it", () => {
    const scene = makeScene();
    scene.syncPile(1_000_000, 10, false);
    scene.syncBets([{ slot: 1, amount: 900 }, { slot: 4, amount: 900 }], SEATS, 10);
    settle(scene);
    scene.payOut([{ slot: 2, amount: 9000 }], SEATS, 10);
    expect(settle(scene, 6000)).toBeLessThan(2800);
  });

  it("divides one pile between split-pot winners rather than paying each in full", () => {
    const scene = feltWithChips();
    const total = scene.drawList().length;
    scene.payOut([{ slot: 1, amount: 250 }, { slot: 4, amount: 250 }], SEATS, 10);
    expect(scene.debugFlightTargets()).toHaveLength(total);
    settle(scene);
    expect(scene.drawList()).toHaveLength(0);
  });

  it("does nothing when there are no winners", () => {
    const scene = feltWithChips();
    const total = scene.drawList().length;
    scene.payOut([], SEATS, 10);
    expect(scene.drawList()).toHaveLength(total);
  });

  it("leaves the felt alone while paying, so the payout has chips to send", () => {
    // `syncPile` used to empty the mound the instant `paying` went true, which
    // deleted the very chips `payOut` is about to fly.
    const scene = feltWithChips();
    const resting = scene.debugPileSize();
    scene.syncPile(99, 1, true);
    expect(scene.debugPileSize()).toBe(resting);
    expect(scene.debugBetChips()).toBeGreaterThan(0);
  });

  it("clears a paid pot at the hand boundary without stranding a faded chip", () => {
    const scene = feltWithChips();
    scene.payOut([{ slot: 2, amount: 500 }], SEATS, 10);
    scene.update(900, false);
    scene.clearFlights();
    expect(scene.isIdle()).toBe(true);
    expect(scene.drawList()).toHaveLength(0);
  });
});
