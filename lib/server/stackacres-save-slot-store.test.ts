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
