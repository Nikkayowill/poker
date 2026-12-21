import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const rows = vi.hoisted(() => ({ value: [] as Array<Record<string, unknown>> }));
vi.mock("./supabase-admin", () => ({
  adminClient: () => ({ rpc: async () => ({ data: rows.value, error: null }) }),
}));

import { listStackAcresSaveSlots } from "./stackacres-save-slot-store";

const OWNER = "owner-1";
const slotOne = (extra: Record<string, unknown>) => ({
  slot_number: 1,
  farm_profile_id: OWNER,
  farm_name: null,
  last_played_at: null,
  farm_revision: 0,
  farm_cleared: false,
  ...extra,
});

describe("listStackAcresSaveSlots slot 1", () => {
  it("shows a never-deleted slot 1 as a farm, even with no name or play time", async () => {
    rows.value = [slotOne({})];
    expect((await listStackAcresSaveSlots(OWNER))[0].exists).toBe(true);
  });

  it("shows a deleted slot 1 as empty so a new farm can be started", async () => {
    rows.value = [slotOne({ farm_cleared: true })];
    expect((await listStackAcresSaveSlots(OWNER))[0].exists).toBe(false);
  });

  it("shows slot 1 as a farm again once it has been played after the delete", async () => {
    rows.value = [slotOne({ farm_cleared: true, farm_name: "Maple", last_played_at: "2026-12-21T12:00:00.000Z" })];
    expect((await listStackAcresSaveSlots(OWNER))[0].exists).toBe(true);
  });

  it("still treats a slot with no farm id as empty", async () => {
    rows.value = [{ slot_number: 2, farm_profile_id: null, farm_name: null, last_played_at: null, farm_revision: 0, farm_cleared: false }];
    expect((await listStackAcresSaveSlots(OWNER))[1].exists).toBe(false);
  });
});
