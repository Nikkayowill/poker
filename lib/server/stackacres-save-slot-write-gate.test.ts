import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mock = vi.hoisted(() => ({
  token: vi.fn<() => string | null>(() => "session"),
  gate: vi.fn(async () => ({ access: true, banned: false })),
  select: vi.fn(async () => true),
  remove: vi.fn(async () => true),
  farm: vi.fn(async () => ({ player: { id: "player" }, farmProfileId: "farm-1" })),
  settle: vi.fn(async () => undefined),
}));
vi.mock("server-only", () => ({}));
vi.mock("./supabase-admin", () => ({ adminClient: () => null }));
vi.mock("./session", () => ({ readSessionToken: mock.token }));
vi.mock("./rate-limit", () => ({ enforceRateLimit: async () => null }));
vi.mock("./stackacres-access", () => ({
  tokenHasStackAcresAccess: async () => (await mock.gate()).access,
  stackacresLocked: () => Response.json({ error: "locked" }, { status: 403 }),
}));
vi.mock("./profile-store", () => ({
  stackAcresActionGate: mock.gate,
  selectFarmSave: mock.select,
  deleteFarmSave: mock.remove,
  ensurePlayerAndFarmSave: mock.farm,
  farmSaveProfileId: async () => "farm-1",
  readFarmSaveSlots: async () => [],
}));
vi.mock("./stackacres-payout-store", () => ({ settlePendingStackAcresPayouts: mock.settle }));
vi.mock("./stackacres-sale-store", () => ({ settlePendingStackAcresSales: mock.settle }));

import { POST as select } from "@/app/api/stackacres/save-slots/select/route";
import { POST as remove } from "@/app/api/stackacres/save-slots/delete/route";

const GENERATION = "3f2c1a54-8b7d-4e6f-9a1b-2c3d4e5f6a7b";
const post = (path: string, body: unknown) => new NextRequest(`http://localhost/api/stackacres/save-slots/${path}`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});
const open = () => select(post("select", { slot: 1, generation: GENERATION }));
const erase = () => remove(post("delete", { slot: 1, generation: GENERATION, expectedRevision: 0 }));

afterEach(() => {
  vi.clearAllMocks();
  mock.token.mockReturnValue("session");
  mock.gate.mockResolvedValue({ access: true, banned: false });
});

describe("opening and deleting a farm save", () => {
  it("is refused to a suspended account before anything is paid, opened or deleted", async () => {
    mock.gate.mockResolvedValue({ access: true, banned: true });
    expect((await open()).status).toBe(403);
    expect((await erase()).status).toBe(403);
    expect(mock.select).not.toHaveBeenCalled();
    expect(mock.remove).not.toHaveBeenCalled();
    expect(mock.settle).not.toHaveBeenCalled();
  });

  it("is refused with no session or no access to the farm", async () => {
    mock.token.mockReturnValue(null);
    expect((await open()).status).toBe(403);
    expect((await erase()).status).toBe(403);
    mock.token.mockReturnValue("session");
    mock.gate.mockResolvedValue({ access: false, banned: false });
    expect((await open()).status).toBe(403);
    expect((await erase()).status).toBe(403);
    expect(mock.select).not.toHaveBeenCalled();
  });

  it("still opens a farm for an account in good standing", async () => {
    expect((await open()).status).toBe(200);
    expect(mock.select).toHaveBeenCalledOnce();
  });
});
