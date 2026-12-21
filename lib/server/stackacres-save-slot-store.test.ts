import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./supabase-admin", () => ({ adminClient: () => null }));

import { deleteStackAcresSaveSlot } from "./stackacres-save-slot-store";

describe("deleteStackAcresSaveSlot", () => {
  it("rejects a slot outside 1 to 3", async () => {
    await expect(deleteStackAcresSaveSlot("owner", 0, 0)).rejects.toThrow(RangeError);
    await expect(deleteStackAcresSaveSlot("owner", 4, 0)).rejects.toThrow(RangeError);
  });

  it("refuses to pretend it deleted anything without the database", async () => {
    await expect(deleteStackAcresSaveSlot("owner", 2, 0)).rejects.toThrow(/database/);
  });
});

describe("playing a save never writes to it per action", () => {
  it("reads slot 1 as the player's own profile, and an unopened slot as empty", async () => {
    const { readStackAcresSaveSlotFarm } = await import("./stackacres-save-slot-store");
    await expect(readStackAcresSaveSlotFarm("owner-read", 1)).resolves.toBe("owner-read");
    await expect(readStackAcresSaveSlotFarm("owner-read", 2)).resolves.toBeNull();
  });

  it("reads back the farm that picking the save made, without making another", async () => {
    const { activateStackAcresSaveSlot, readStackAcresSaveSlotFarm } = await import("./stackacres-save-slot-store");
    const made = await activateStackAcresSaveSlot("owner-made", 3, "Maple Hollow");
    await expect(readStackAcresSaveSlotFarm("owner-made", 3)).resolves.toBe(made);
    await expect(readStackAcresSaveSlotFarm("owner-made", 3)).resolves.toBe(made);
  });

  it("stamps last played at most once per window", async () => {
    const { SAVE_SLOT_TOUCH_MS, activateStackAcresSaveSlot, listStackAcresSaveSlots, touchStackAcresSaveSlot } = await import(
      "./stackacres-save-slot-store"
    );
    await activateStackAcresSaveSlot("owner-touch", 2, "Pine Row");
    const start = Date.parse("2026-12-20T12:00:00.000Z");
    await expect(touchStackAcresSaveSlot("owner-touch", 2, start)).resolves.toBe(true);
    await expect(touchStackAcresSaveSlot("owner-touch", 2, start + 60_000)).resolves.toBe(false);
    await expect(touchStackAcresSaveSlot("owner-touch", 2, start + SAVE_SLOT_TOUCH_MS)).resolves.toBe(true);
    const slot = (await listStackAcresSaveSlots("owner-touch")).find((entry) => entry.slot === 2);
    expect(slot?.lastPlayedAt).toBe(new Date(start + SAVE_SLOT_TOUCH_MS).toISOString());
  });
});

describe("farmProfileIdForRequest", () => {
  it("looks the save up once per request, and again in the next one", async () => {
    const { farmProfileIdForRequest, withStackAcresSaveSlot } = await import("./stackacres-save-slot-context");
    const resolve = vi.fn(async () => "farm-1");
    await withStackAcresSaveSlot(2, async () => {
      await farmProfileIdForRequest(resolve);
      await farmProfileIdForRequest(resolve);
      await Promise.all([farmProfileIdForRequest(resolve), farmProfileIdForRequest(resolve)]);
    });
    expect(resolve).toHaveBeenCalledTimes(1);
    await withStackAcresSaveSlot(2, () => farmProfileIdForRequest(resolve));
    expect(resolve).toHaveBeenCalledTimes(2);
  });

  it("does not keep a failed lookup", async () => {
    const { farmProfileIdForRequest, withStackAcresSaveSlot } = await import("./stackacres-save-slot-context");
    const resolve = vi.fn().mockRejectedValueOnce(new Error("blip")).mockResolvedValueOnce("farm-2");
    await withStackAcresSaveSlot(3, async () => {
      await expect(farmProfileIdForRequest(resolve)).rejects.toThrow("blip");
      await expect(farmProfileIdForRequest(resolve)).resolves.toBe("farm-2");
    });
  });
});
