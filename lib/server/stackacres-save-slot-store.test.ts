import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./supabase-admin", () => ({ adminClient: () => null }));

import { deleteStackAcresSaveSlot, listStackAcresSaveSlots } from "./stackacres-save-slot-store";

describe("deleteStackAcresSaveSlot", () => {
  it("rejects a slot outside 1 to 3", async () => {
    await expect(deleteStackAcresSaveSlot("owner", 0, 0, "old")).rejects.toThrow(RangeError);
    await expect(deleteStackAcresSaveSlot("owner", 4, 0, "old")).rejects.toThrow(RangeError);
  });

  it("refuses to pretend it deleted anything without the database", async () => {
    await expect(deleteStackAcresSaveSlot("owner", 2, 0, "old")).rejects.toThrow(/database/);
  });
});

describe("playing a save never writes to it per action", () => {
  it("reads slot 1 as the player's own profile, and an unopened slot as empty", async () => {
    const { readStackAcresSaveSlotFarm } = await import("./stackacres-save-slot-store");
    await expect(readStackAcresSaveSlotFarm("owner-read", 1, "")).resolves.toBe("owner-read");
    await expect(readStackAcresSaveSlotFarm("owner-read", 2, "")).resolves.toBeNull();
  });

  it("reads back the farm that picking the save made, without making another", async () => {
    const { activateStackAcresSaveSlot, readStackAcresSaveSlotFarm } = await import("./stackacres-save-slot-store");
    const { generation } = (await listStackAcresSaveSlots("owner-made"))[2];
    const made = await activateStackAcresSaveSlot("owner-made", 3, generation, "Maple Hollow");
    await expect(readStackAcresSaveSlotFarm("owner-made", 3, generation)).resolves.toBe(made);
    await expect(readStackAcresSaveSlotFarm("owner-made", 3, generation)).resolves.toBe(made);
  });

  it("rejects stale and foreign targets and keeps the generation through reopen", async () => {
    const { activateStackAcresSaveSlot: open, readStackAcresSaveSlotFarm: read } = await import("./stackacres-save-slot-store");
    const [one, two] = await listStackAcresSaveSlots("farmer");
    expect(await open("farmer", 2, one.generation, "Wrong")).toBeNull();
    const farm = await open("farmer", 2, two.generation, "New");
    expect(farm).toBeTruthy();
    expect(await open("farmer", 2, two.generation)).toBe(farm);
    expect(await read("farmer", 1, two.generation)).toBeNull();
    expect(await read("other", 2, two.generation)).toBeNull();
  });

  it("stamps last played at most once per window", async () => {
    const { SAVE_SLOT_TOUCH_MS, activateStackAcresSaveSlot, listStackAcresSaveSlots, touchStackAcresSaveSlot } = await import(
      "./stackacres-save-slot-store"
    );
    const { generation } = (await listStackAcresSaveSlots("owner-touch"))[1];
    await activateStackAcresSaveSlot("owner-touch", 2, generation, "Pine Row");
    const start = Date.parse("2026-12-20T12:00:00.000Z");
    await expect(touchStackAcresSaveSlot("owner-touch", 2, generation, start)).resolves.toBe(true);
    await expect(touchStackAcresSaveSlot("owner-touch", 2, generation, start + 60_000)).resolves.toBeNull();
    await expect(touchStackAcresSaveSlot("owner-touch", 2, generation, start + SAVE_SLOT_TOUCH_MS)).resolves.toBe(true);
    const slot = (await listStackAcresSaveSlots("owner-touch")).find((entry) => entry.slot === 2);
    expect(slot?.lastPlayedAt).toBe(new Date(start + SAVE_SLOT_TOUCH_MS).toISOString());
  });

  it("reports an empty or stale generation as gone on an actual touch", async () => {
    const { touchStackAcresSaveSlot } = await import("./stackacres-save-slot-store");
    const { generation } = (await listStackAcresSaveSlots("owner-touch-gone"))[1];
    await expect(touchStackAcresSaveSlot("owner-touch-gone", 2, generation, Date.now() + 10_000_000)).resolves.toBe(false);
  });
});

describe("farmProfileIdForRequest", () => {
  it("looks the save up once per request, and again in the next one", async () => {
    const { farmProfileIdForRequest, withStackAcresSaveSlot } = await import("./stackacres-save-slot-context");
    const resolve = vi.fn(async () => "farm-1");
    await withStackAcresSaveSlot({slot: 2, generation: "a"}, async () => {
      await farmProfileIdForRequest(resolve);
      await farmProfileIdForRequest(resolve);
      await Promise.all([farmProfileIdForRequest(resolve), farmProfileIdForRequest(resolve)]);
    });
    expect(resolve).toHaveBeenCalledTimes(1);
    await withStackAcresSaveSlot({slot: 2, generation: "a"}, () => farmProfileIdForRequest(resolve));
    expect(resolve).toHaveBeenCalledTimes(2);
  });

  it("does not keep a failed lookup", async () => {
    const { farmProfileIdForRequest, withStackAcresSaveSlot } = await import("./stackacres-save-slot-context");
    const resolve = vi.fn().mockRejectedValueOnce(new Error("blip")).mockResolvedValueOnce("farm-2");
    await withStackAcresSaveSlot({slot: 3, generation: "b"}, async () => {
      await expect(farmProfileIdForRequest(resolve)).rejects.toThrow("blip");
      await expect(farmProfileIdForRequest(resolve)).resolves.toBe("farm-2");
    });
  });
});
