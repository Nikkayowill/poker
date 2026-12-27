import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SOIL_TILE, soilTileAt } from "@/lib/stackacres/soil";
import { CROP_FIELD_BEDS } from "@/lib/stackacres/world";
import { adjustGold, ensureProfile } from "./profile-store";
import { buyStackAcresStock } from "./stackacres-service";
import * as soilStore from "./stackacres-soil-store";
import { __resetStackAcresForTest, createStackAcresMachine, recordStackAcresCropFieldsUnlocked } from "./stackacres-store";

vi.mock("./stackacres-soil-store", async (importOriginal) => {
  const real = await importOriginal<typeof import("./stackacres-soil-store")>();
  return { ...real, listStackAcresSoilTiles: vi.fn(real.listStackAcresSoilTiles) };
});

const T0 = new Date("2026-10-05T12:00:00.000Z");

beforeEach(() => {
  __resetStackAcresForTest();
  soilStore.__resetStackAcresSoilTilesForTest();
});

describe("buying a crop outright", () => {
  it("takes no Gold when the farm's beds can't be read", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    await adjustGold(profile.id, 500_000);
    await recordStackAcresCropFieldsUnlocked(profile.id, T0);
    await createStackAcresMachine(profile.id, "mill"); // Opens corn (seed-unlocks.ts).
    const bed = soilTileAt(CROP_FIELD_BEDS.x + SOIL_TILE, CROP_FIELD_BEDS.y + SOIL_TILE);
    await soilStore.placeStackAcresSoilTile(profile.id, bed.tx, bed.ty);
    const before = (await ensureProfile(token)).goldBalance;

    vi.mocked(soilStore.listStackAcresSoilTiles).mockRejectedValueOnce(new Error("db down"));
    await expect(buyStackAcresStock(token, { stock: "corn" }, T0)).rejects.toThrow("db down");

    expect((await ensureProfile(token)).goldBalance).toBe(before);
  });
});
