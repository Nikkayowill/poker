import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./supabase-admin", () => ({ adminClient: () => null }));

import type { FarmerWardrobeState } from "@/lib/stackacres/wardrobe/types";
import { WOOD_NODE_IDS, type WoodNodeId } from "@/lib/stackacres/tree-nodes";
import { WOOD_HITS_TO_FELL } from "@/lib/stackacres/wood";
import { __resetStackAcresRevisionsForTest, readStackAcresRevision } from "./stackacres-revision-store";
import {
  __resetStackAcresForTest,
  commitStackAcresWoodSwing,
  getOrCreateStackAcresWoodNode,
  readStackAcresInventory,
} from "./stackacres-store";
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

describe("whole-state save: the look", () => {
  it("accepts a save at the current revision and moves it up by one", async () => {
    const start = await readFarmerWardrobe("p1");
    expect(start.revision).toBe(1);
    const saved = await writeFarmerWardrobe("p1", look("a"), start.revision);
    expect(saved).toEqual({ ok: true, revision: 2 });
    expect((await readFarmerWardrobe("p1")).revision).toBe(2);
  });

  it("refuses a stale revision, keeps what is stored, and returns it", async () => {
    await writeFarmerWardrobe("p1", look("first"), 1);
    const stale = await writeFarmerWardrobe("p1", look("from the old tab"), 1);
    expect(stale).toEqual({ ok: false, revision: 2, state: look("first") });
    const held = await readFarmerWardrobe("p1");
    expect(held.raw).toEqual(look("first"));
    expect(held.revision).toBe(2);
  });

  it("lets exactly one of two saves holding the same revision win", async () => {
    const [a, b] = await Promise.all([
      writeFarmerWardrobe("p1", look("tab a"), 1),
      writeFarmerWardrobe("p1", look("tab b"), 1),
    ]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    expect((await readFarmerWardrobe("p1")).revision).toBe(2);
  });
});

describe("rapid swings: tree", () => {
  it("lands one of two taps on the same version, pays Wood once and bumps the revision once", async () => {
    const node = await getOrCreateStackAcresWoodNode("p1", TREE);
    const next = { hitsRemaining: WOOD_HITS_TO_FELL - 1, felledAt: null };
    const [a, b] = await Promise.all([
      commitStackAcresWoodSwing(node, next, 2),
      commitStackAcresWoodSwing(node, next, 2),
    ]);
    expect([a, b].filter(Boolean)).toHaveLength(1);
    expect((await readStackAcresInventory("p1")).wood).toBe(2);
    expect(await readStackAcresRevision("p1")).toBe(1);
  });

  it("keeps counting up across sequential swings and never pays a lost race", async () => {
    let node = await getOrCreateStackAcresWoodNode("p1", TREE);
    const revisions: number[] = [];
    for (let hits = WOOD_HITS_TO_FELL - 1; hits >= 0; hits -= 1) {
      const done = await commitStackAcresWoodSwing(node, { hitsRemaining: hits, felledAt: hits === 0 ? "2026-12-21T00:00:00.000Z" : null }, 1);
      expect(done).not.toBeNull();
      node = done!.node;
      revisions.push(done!.revision);
    }
    expect(revisions).toEqual(revisions.map((_, index) => index + 1));
    const replay = await commitStackAcresWoodSwing(
      { ...node, version: node.version - 1 },
      { hitsRemaining: 0, felledAt: "2026-12-21T00:00:00.000Z" },
      1,
    );
    expect(replay).toBeNull();
    expect((await readStackAcresInventory("p1")).wood).toBe(WOOD_HITS_TO_FELL);
  });
});

describe("rapid swings: boulder", () => {
  it("pays Stone and bumps the revision only for swings that land, and never past the node's hits", async () => {
    const landed: number[] = [];
    for (let swing = 0; swing < 6; swing += 1) {
      const outcome = await mineStoneNodeForProfile("p1", "stone:mine-1", new Date("2026-12-21T00:00:00Z"), NO_XP);
      if (outcome.landed) landed.push(outcome.revision!);
      else expect(outcome.revision).toBeNull();
    }
    expect(landed.length).toBeGreaterThan(0);
    expect(landed.length).toBeLessThan(6);
    expect(landed).toEqual(landed.map((_, index) => index + 1));
    expect(await readStackAcresRevision("p1")).toBe(landed.length);
    expect((await readStackAcresInventory("p1")).stone).toBeGreaterThan(0);
  });
});
