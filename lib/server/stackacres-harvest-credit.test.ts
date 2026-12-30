import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./supabase-admin", () => ({ adminClient: () => null }));

import { __resetStackAcresRevisionsForTest, readStackAcresRevision } from "./stackacres-revision-store";
import {
  __resetStackAcresForTest,
  creditStackAcresHarvest,
  readStackAcresInventory,
} from "./stackacres-store";

const profile = "harvester";
const harvest = [
  { item: "wheat", quantity: 2 },
  { item: "carrot", quantity: 3 },
] as const;

beforeEach(() => {
  __resetStackAcresForTest();
  __resetStackAcresRevisionsForTest();
});

describe("creditStackAcresHarvest in memory", () => {
  it("pays every line and advances once per harvest", async () => {
    for (const revision of [1, 2]) {
      expect(await creditStackAcresHarvest(profile, harvest)).toBe(revision);
      expect(await readStackAcresInventory(profile)).toEqual({ wheat: 2 * revision, carrot: 3 * revision });
      expect(await readStackAcresRevision(profile)).toBe(revision);
    }
  });

  it.each([
    { item: "wheat", quantity: 0 },
    { item: "wheat", quantity: -1 },
    { item: "wheat", quantity: 10001 },
    { quantity: 1 },
    { item: "unknown_crop", quantity: 1 },
  ])("rejects %j without paying any line or advancing", async (invalid) => {
    await creditStackAcresHarvest(profile, harvest);
    const lines = [harvest[0], invalid, harvest[1]] as Parameters<typeof creditStackAcresHarvest>[1];
    await expect.soft(creditStackAcresHarvest(profile, lines)).rejects.toThrow();
    expect.soft(await readStackAcresInventory(profile)).toEqual({ wheat: 2, carrot: 3 });
    expect(await readStackAcresRevision(profile)).toBe(1);
  });

  it("sums 12 concurrent harvests and returns each revision exactly once", async () => {
    const revisions = await Promise.all(Array.from({ length: 12 }, () => creditStackAcresHarvest(profile, harvest)));
    expect(revisions.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(await readStackAcresInventory(profile)).toEqual({ wheat: 24, carrot: 36 });
    expect(await readStackAcresRevision(profile)).toBe(12);
  });

  it("shelves a keyed credit once, however often it is tried", async () => {
    const first = await creditStackAcresHarvest(profile, harvest, "retry-key-1");
    expect(await creditStackAcresHarvest(profile, harvest, "retry-key-1")).toBe(first);
    expect(await readStackAcresInventory(profile)).toMatchObject({ wheat: 2, carrot: 3 });
    expect(await readStackAcresRevision(profile)).toBe(first);

    await creditStackAcresHarvest(profile, harvest, "retry-key-2");
    expect(await readStackAcresInventory(profile)).toMatchObject({ wheat: 4, carrot: 6 });
  });
});
