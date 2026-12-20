import { describe, expect, it } from "vitest";
import { WOOD_HITS_TO_FELL, WOOD_FELL_BONUS_BY_THICKNESS, WOOD_PER_HIT_BY_THICKNESS } from "./wood";
import { treeThickness } from "./tree-nodes";
import { HITS_TO_BREAK, STONE_PER_SWING } from "./stone-nodes";
import { previewStoneSwing, previewTreeSwing, swingFloatText } from "./swing-preview";

const NOW = new Date("2026-12-20T12:00:00Z");
const NODE = "wood:home-1";

describe("swing preview", () => {
  it("pays a tree by its trunk and counts the swings left", () => {
    const pay = WOOD_PER_HIT_BY_THICKNESS[treeThickness(NODE)];
    const first = previewTreeSwing({ ready: true, hitsRemaining: WOOD_HITS_TO_FELL }, NODE, 1, 0, NOW);
    expect(first).toMatchObject({ item: "wood", quantity: pay, left: WOOD_HITS_TO_FELL - 1, total: WOOD_HITS_TO_FELL, swingsLeft: WOOD_HITS_TO_FELL - 1, done: false });
    expect(swingFloatText(first!)).toBe(`+${pay} Wood · ${WOOD_HITS_TO_FELL - 1} swings left`);
  });

  it("adds the felling bonus on the last swing", () => {
    const thickness = treeThickness(NODE);
    const last = previewTreeSwing({ ready: true, hitsRemaining: 1 }, NODE, 1, 0, NOW);
    expect(last?.done).toBe(true);
    expect(last?.quantity).toBe(WOOD_PER_HIT_BY_THICKNESS[thickness] + WOOD_FELL_BONUS_BY_THICKNESS[thickness]);
    expect(swingFloatText(last!)).toContain("Timber!");
  });

  it("says nothing for a tree that is still growing back", () => {
    expect(previewTreeSwing({ ready: false, hitsRemaining: 0 }, NODE, 1, 0, NOW)).toBeNull();
    expect(previewTreeSwing(undefined, NODE, 1, 0, NOW)).toBeNull();
  });

  it("starts a regrown tree at full health", () => {
    expect(previewTreeSwing({ ready: true, hitsRemaining: 0 }, NODE, 1, 0, NOW)?.left).toBe(WOOD_HITS_TO_FELL - 1);
  });

  it("breaks a boulder in its own number of swings", () => {
    const first = previewStoneSwing({ ready: true, hitsRemaining: HITS_TO_BREAK });
    expect(first).toMatchObject({ item: "stone", quantity: STONE_PER_SWING, left: HITS_TO_BREAK - 1, done: false });
    expect(swingFloatText(previewStoneSwing({ ready: true, hitsRemaining: 1 })!)).toBe(`+${STONE_PER_SWING} Stone · Broke!`);
    expect(previewStoneSwing({ ready: false, hitsRemaining: 0 })).toBeNull();
  });
});
