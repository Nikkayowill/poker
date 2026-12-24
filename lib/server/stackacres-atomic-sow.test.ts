import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./supabase-admin", () => ({ adminClient: () => null }));

import { __resetStackAcresRevisionsForTest, readStackAcresRevision } from "./stackacres-revision-store";
import { __resetStackAcresSeedStockForTest, adjustStackAcresSeedStock, readStackAcresSeedStock } from "./stackacres-seed-store";
import { __resetStackAcresSoilTilesForTest, placeStackAcresSoilTile } from "./stackacres-soil-store";
import { sowStackAcresCrop, type SowEntry } from "./stackacres-sow-store";
import { __resetStackAcresForTest, countOccupiedStackAcresUnits } from "./stackacres-store";

const PROFILE = "00000000-0000-0000-0000-0000000000b1";
const entry = (soilSlot: number): SowEntry => ({
  stock: "carrot" as SowEntry["stock"],
  stake: 5,
  yieldQuantity: 2,
  startedAt: new Date("2026-12-21T00:00:00Z"),
  readyAt: new Date("2026-12-22T00:00:00Z"),
  lastFedAt: null,
  lastWateredAt: null,
  permanent: false,
  housedIn: null,
  soilSlot,
});

beforeEach(() => {
  __resetStackAcresForTest();
  __resetStackAcresRevisionsForTest();
  __resetStackAcresSeedStockForTest();
  __resetStackAcresSoilTilesForTest();
});

describe("sowing in memory mode follows the database contract", () => {
  it("takes one seed, makes the unit and bumps the revision", async () => {
    await adjustStackAcresSeedStock(PROFILE, "carrot" as never, 3);
    const out = await sowStackAcresCrop(PROFILE, entry(1), null);
    expect(out.kind).toBe("sown");
    expect((await readStackAcresSeedStock(PROFILE))["carrot" as never]).toBe(2);
    expect(await countOccupiedStackAcresUnits(PROFILE, "carrot" as never)).toBe(1);
    expect(await readStackAcresRevision(PROFILE)).toBe(1);
  });

  it("with no seed, writes nothing and does not bump", async () => {
    expect((await sowStackAcresCrop(PROFILE, entry(1), null)).kind).toBe("no-seed");
    expect(await countOccupiedStackAcresUnits(PROFILE, "carrot" as never)).toBe(0);
    expect(await readStackAcresRevision(PROFILE)).toBe(0);
  });

  it("a taken bed keeps the seed and does not bump", async () => {
    await adjustStackAcresSeedStock(PROFILE, "carrot" as never, 2);
    await sowStackAcresCrop(PROFILE, entry(4), null);
    expect((await sowStackAcresCrop(PROFILE, entry(4), null)).kind).toBe("slot-taken");
    expect((await readStackAcresSeedStock(PROFILE))["carrot" as never]).toBe(1);
    expect(await readStackAcresRevision(PROFILE)).toBe(1);
  });

  it("concurrent sows on different beds all land with distinct revisions", async () => {
    await adjustStackAcresSeedStock(PROFILE, "carrot" as never, 4);
    const outs = await Promise.all([1, 2, 3, 4].map((slot) => sowStackAcresCrop(PROFILE, entry(slot), null)));
    const revisions = outs.map((o) => (o.kind === "sown" ? o.revision : -1)).sort((a, b) => a - b);
    expect(revisions).toEqual([1, 2, 3, 4]);
  });
});

describe("hoeing in memory mode", () => {
  it("a placed bed reports no committed revision (nothing in memory commits one)", async () => {
    const out = await placeStackAcresSoilTile(PROFILE, 3, 3, "dirt" as never);
    expect(out.kind).toBe("created");
    if (out.kind === "created") expect(out.revision).toBeNull();
  });
});
