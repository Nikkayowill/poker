import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./supabase-admin", () => ({ adminClient: () => null }));

import type { FarmerWardrobeState } from "@/lib/stackacres/wardrobe/types";
import { WOOD_NODE_IDS, type WoodNodeId } from "@/lib/stackacres/tree-nodes";
import { __resetStackAcresRevisionsForTest, readStackAcresRevision } from "./stackacres-revision-store";
import { __resetStackAcresForTest, commitStackAcresWoodSwing, getOrCreateStackAcresWoodNode, readStackAcresInventory } from "./stackacres-store";
import { mineStoneNodeForProfile, resetStoneNodeStoreForTests } from "./stone-node-store";
import { readFarmerWardrobe, writeFarmerWardrobe } from "./wardrobe-store";

const TREE = WOOD_NODE_IDS[0] as WoodNodeId;
const look = (body: string) => ({ look: { body, picks: {} } }) as unknown as FarmerWardrobeState;

const NO_XP = { swing: 0, finishing: 0 };

beforeEach(() => {
  __resetStackAcresForTest();
  __resetStackAcresRevisionsForTest();
  resetStoneNodeStoreForTests();
  globalThis.__riverRoomFarmerWardrobe?.clear();
});

describe("tester: memory mode", () => {
  it("wardrobe: revision 0, negative and huge conflict and never write", async () => {
    for (const rev of [0, -1, Number.MAX_SAFE_INTEGER]) {
      expect(await writeFarmerWardrobe("p1", look("x"), rev)).toEqual({ ok: false, revision: 1, state: undefined });
    }
    expect((await readFarmerWardrobe("p1")).raw).toBeUndefined();
  });

  it("wardrobe: 12 concurrent saves at one revision, exactly one wins", async () => {
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => writeFarmerWardrobe("p1", look(`t${i}`), 1)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect((await readFarmerWardrobe("p1")).revision).toBe(2);
  });

  it("wood: wood 0 bumps without paying; a stale version pays nothing and does not bump", async () => {
    const node = await getOrCreateStackAcresWoodNode("p1", TREE);
    const done = await commitStackAcresWoodSwing(node, { hitsRemaining: 1, felledAt: null }, 0);
    expect(done?.revision).toBe(1);
    expect((await readStackAcresInventory("p1")).wood ?? 0).toBe(0);
    expect(await commitStackAcresWoodSwing(node, { hitsRemaining: 0, felledAt: "2030-01-01T00:00:00.000Z" }, 3)).toBeNull();
    expect(await readStackAcresRevision("p1")).toBe(1);
  });

  it("stone: broken node does not land before 18 minutes, lands again at 18", async () => {
    const t0 = new Date("2030-01-01T00:00:00Z");
    let landed = 0;
    for (let i = 0; i < 8; i++) if ((await mineStoneNodeForProfile("p1", "stone:mine-1", t0, NO_XP)).landed) landed++;
    expect(landed).toBeGreaterThan(0);
    const before = await readStackAcresRevision("p1");
    expect((await mineStoneNodeForProfile("p1", "stone:mine-1", new Date("2030-01-01T00:17:59Z"), NO_XP)).landed).toBe(false);
    expect(await readStackAcresRevision("p1")).toBe(before);
    expect((await mineStoneNodeForProfile("p1", "stone:mine-1", new Date("2030-01-01T00:18:00Z"), NO_XP)).landed).toBe(true);
    expect(await readStackAcresRevision("p1")).toBe(before + 1);
  });

  it("20 concurrent stone swings give unique gapless revisions", async () => {
    const outs = await Promise.all(Array.from({ length: 20 }, () => mineStoneNodeForProfile("p1", "stone:mine-2", new Date("2030-01-01T00:00:00Z"), NO_XP)));
    const revs = outs.filter((o) => o.landed).map((o) => o.revision!).sort((a, b) => a - b);
    expect(revs).toEqual(revs.map((_, i) => i + 1));
  });
});
