import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./supabase-admin", () => ({ adminClient: () => null }));

import { WOOD_NODE_IDS, type WoodNodeId } from "@/lib/stackacres/tree-nodes";
import { __resetStackAcresRevisionsForTest, readStackAcresRevision } from "./stackacres-revision-store";
import { __resetStackAcresSkillsForTest, readStackAcresSkillXp } from "./stackacres-skill-store";
import {
  __resetStackAcresForTest,
  commitStackAcresWoodSwingSpendingEnergy,
  getOrCreateStackAcresWoodNode,
  readStackAcresEnergy,
  readStackAcresInventory,
} from "./stackacres-store";
import { mineStoneNodeForProfile, resetStoneNodeStoreForTests } from "./stone-node-store";

const P = "00000000-0000-0000-0000-0000000000d1";
const TREES = WOOD_NODE_IDS.slice(0, 4) as WoodNodeId[];
const NOW = "2026-12-21T00:00:00.000Z";
const swing = { hitsRemaining: 1, felledAt: null };

beforeEach(() => {
  __resetStackAcresForTest();
  __resetStackAcresRevisionsForTest();
  __resetStackAcresSkillsForTest();
  resetStoneNodeStoreForTests();
});

describe("a wood swing carries its energy and Forestry XP", () => {
  it("writes the tree, the Wood, the energy, the XP and one revision together", async () => {
    const node = await getOrCreateStackAcresWoodNode(P, TREES[0]);
    const out = await commitStackAcresWoodSwingSpendingEnergy(node, swing, 2, { expectedVersion: 0, next: { level: 98, updatedAt: NOW } }, 3);
    expect(out.kind).toBe("landed");
    expect(await readStackAcresEnergy(P)).toMatchObject({ level: 98, version: 1 });
    expect((await readStackAcresSkillXp(P)).forestry).toBe(3);
    expect((await readStackAcresInventory(P)).wood).toBe(2);
    expect(await readStackAcresRevision(P)).toBe(1);
  });

  it("a stale tree spends no energy and pays nothing", async () => {
    const node = await getOrCreateStackAcresWoodNode(P, TREES[0]);
    await commitStackAcresWoodSwingSpendingEnergy(node, swing, 2, { expectedVersion: 0, next: { level: 98, updatedAt: NOW } }, 3);
    const out = await commitStackAcresWoodSwingSpendingEnergy(node, swing, 2, { expectedVersion: 1, next: { level: 96, updatedAt: NOW } }, 3);
    expect(out.kind).toBe("node-stale");
    expect(await readStackAcresEnergy(P)).toMatchObject({ level: 98, version: 1 });
    expect((await readStackAcresSkillXp(P)).forestry).toBe(3);
    expect(await readStackAcresRevision(P)).toBe(1);
  });

  it("a stale energy version writes nothing, tree included", async () => {
    const [a, b] = await Promise.all(TREES.slice(0, 2).map((id) => getOrCreateStackAcresWoodNode(P, id)));
    await commitStackAcresWoodSwingSpendingEnergy(a, swing, 2, { expectedVersion: 0, next: { level: 98, updatedAt: NOW } }, 3);
    const out = await commitStackAcresWoodSwingSpendingEnergy(b, swing, 2, { expectedVersion: 0, next: { level: 98, updatedAt: NOW } }, 3);
    expect(out.kind).toBe("energy-stale");
    expect((await getOrCreateStackAcresWoodNode(P, TREES[1])).version).toBe(b.version);
    expect((await readStackAcresInventory(P)).wood).toBe(2);
    expect(await readStackAcresRevision(P)).toBe(1);
  });

  it("two swings from the same energy read: one lands, the other is told to re-read", async () => {
    const [a, b] = await Promise.all(TREES.slice(0, 2).map((id) => getOrCreateStackAcresWoodNode(P, id)));
    const outs = await Promise.all([a, b].map((node) =>
      commitStackAcresWoodSwingSpendingEnergy(node, swing, 2, { expectedVersion: 0, next: { level: 98, updatedAt: NOW } }, 3)));
    expect(outs.map((o) => o.kind).sort()).toEqual(["energy-stale", "landed"]);
    expect((await readStackAcresSkillXp(P)).forestry).toBe(3);
  });
});

describe("a boulder swing carries its Forestry XP", () => {
  it("pays XP only for a landed swing, with the extra on the one that breaks it", async () => {
    const t0 = new Date("2026-12-21T00:00:00Z");
    let swings = 0;
    for (let i = 0; i < 12; i += 1) {
      const out = await mineStoneNodeForProfile(P, "stone:mine-1", t0, { swing: 1, finishing: 2 });
      if (!out.landed) break;
      swings += 1;
      if (out.broke) break;
    }
    expect(swings).toBeGreaterThan(0);
    expect((await readStackAcresSkillXp(P)).forestry).toBe(swings + 2);
    expect(await readStackAcresRevision(P)).toBe(swings);
  });
});
