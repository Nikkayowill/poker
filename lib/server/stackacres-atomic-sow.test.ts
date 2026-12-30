import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./supabase-admin", () => ({ adminClient: () => null }));

import { GREENHOUSE_SLOT_CAP } from "@/lib/stackacres/greenhouse";
import { __resetStackAcresRevisionsForTest, readStackAcresRevision } from "./stackacres-revision-store";
import { __resetStackAcresSeedStockForTest, adjustStackAcresSeedStock, readStackAcresSeedStock } from "./stackacres-seed-store";
import {
  __resetStackAcresSoilTilesForTest,
  listStackAcresSoilTiles,
  placeStackAcresSoilTile,
  setStackAcresSoilTileEnriched,
} from "./stackacres-soil-store";
import { sowStackAcresCrop, type SowEntry } from "./stackacres-sow-store";
import { __resetStackAcresForTest, countOccupiedStackAcresUnits, listStackAcresUnits } from "./stackacres-store";

const PROFILE = "00000000-0000-0000-0000-0000000000b1";
const entry = (soilSlot: number | null): SowEntry => ({
  stock: "carrot",
  stake: 5,
  yieldQuantity: 2,
  startedAt: new Date("2026-12-21T00:00:00Z"),
  readyAt: new Date("2026-12-22T00:00:00Z"),
  lastFedAt: null,
  lastWateredAt: null,
  permanent: false,
  housedIn: soilSlot === null ? "greenhouse" : null,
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
    expect(await readStackAcresSeedStock(PROFILE)).toEqual({});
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

  it("leaves the last seed for a concurrent free bed when the first bed is taken", async () => {
    await adjustStackAcresSeedStock(PROFILE, "carrot", 2);
    await sowStackAcresCrop(PROFILE, entry(1), null);
    const results = await Promise.all([1, 2].map((slot) => sowStackAcresCrop(PROFILE, entry(slot), null)));
    expect(results).toMatchObject([{ kind: "slot-taken" }, { kind: "sown", revision: 2 }]);
    expect(await readStackAcresSeedStock(PROFILE)).toEqual({ carrot: 0 });
    expect(await listStackAcresUnits(PROFILE)).toMatchObject([{ soilSlot: 1 }, { soilSlot: 2 }]);
  });

  it("spends enrichment only on the bed that got the last seed", async () => {
    await adjustStackAcresSeedStock(PROFILE, "carrot", 1);
    for (const slot of [0, 1]) {
      await placeStackAcresSoilTile(PROFILE, slot, 0);
      await setStackAcresSoilTileEnriched(PROFILE, slot, true);
    }

    const results = await Promise.all([0, 1].map((slot) => sowStackAcresCrop(PROFILE, entry(slot), slot)));
    expect(results.map((result) => result.kind).sort()).toEqual(["no-seed", "sown"]);
    const units = await listStackAcresUnits(PROFILE);
    expect(units).toHaveLength(1);
    expect(results).toContainEqual({ kind: "sown", unitId: units[0].id, revision: 1 });
    expect(await readStackAcresSeedStock(PROFILE)).toEqual({ carrot: 0 });
    expect(await readStackAcresRevision(PROFILE)).toBe(1);
    const beds = await listStackAcresSoilTiles(PROFILE);
    expect(beds.filter((bed) => !bed.enriched).map((bed) => bed.order)).toEqual([units[0].soilSlot]);
  });

  it("keeps the unused seed when two crops race for the last greenhouse slot", async () => {
    const sow = () => sowStackAcresCrop(PROFILE, entry(null), null);
    await adjustStackAcresSeedStock(PROFILE, "carrot", GREENHOUSE_SLOT_CAP + 1);
    for (let i = 1; i < GREENHOUSE_SLOT_CAP; i++) await sow();

    const results = await Promise.allSettled([sow(), sow()]);
    expect(await listStackAcresUnits(PROFILE)).toHaveLength(GREENHOUSE_SLOT_CAP);
    expect(await readStackAcresSeedStock(PROFILE)).toEqual({ carrot: 1 });
    expect(await readStackAcresRevision(PROFILE)).toBe(GREENHOUSE_SLOT_CAP);
    expect(results.filter((result) => result.status === "rejected")).toMatchObject([
      { reason: { status: 409, message: expect.stringContaining("Greenhouse is full") } },
    ]);
  });

  it("concurrent sows on different beds all land with distinct revisions", async () => {
    await adjustStackAcresSeedStock(PROFILE, "carrot" as never, 4);
    const outs = await Promise.all([1, 2, 3, 4].map((slot) => sowStackAcresCrop(PROFILE, entry(slot), null)));
    const revisions = outs.map((o) => (o.kind === "sown" ? o.revision : -1)).sort((a, b) => a - b);
    expect(revisions).toEqual([1, 2, 3, 4]);
    expect(await readStackAcresSeedStock(PROFILE)).toEqual({ carrot: 0 });
  });
});
