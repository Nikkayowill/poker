import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./supabase-admin", () => ({ adminClient: () => null }));

import type { FarmerWardrobeState } from "@/lib/stackacres/wardrobe/types";
import { __resetStackAcresRevisionsForTest } from "./stackacres-revision-store";
import { __resetStackAcresForTest } from "./stackacres-store";
import { readFarmerWardrobe, writeFarmerWardrobe } from "./wardrobe-store";

const look = (body: string) => ({ look: { body, picks: {} } }) as unknown as FarmerWardrobeState;

beforeEach(() => {
  __resetStackAcresForTest();
  __resetStackAcresRevisionsForTest();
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
