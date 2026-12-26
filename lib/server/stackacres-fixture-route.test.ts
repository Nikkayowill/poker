import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mock = vi.hoisted(() => ({
  admin: vi.fn(() => true), db: vi.fn<() => object | null>(() => null),
  create: vi.fn(), draw: vi.fn(),
}));
vi.mock("./admin-auth", () => ({ isAdminAuthorized: mock.admin }));
vi.mock("./supabase-admin", () => ({ adminClient: mock.db }));
vi.mock("./profile-store", () => ({ ensureProfile: async () => ({ id: "farm" }) }));
vi.mock("./session", () => ({ readSessionToken: () => "session" }));
vi.mock("./stackacres-store", () => ({ createStackAcresContract: mock.create }));
vi.mock("./stackacres-farm-board-store", () => ({
  drawStackAcresFarmBoard: mock.draw,
  readStackAcresFarmBoard: async () => null,
  writeStackAcresFarmBoard: vi.fn(),
}));
vi.mock("./stackacres-farm-board-service", () => ({
  farmBoardPeriods: () => [{ kind: "daily", start: "2026-12-26" }],
}));
vi.mock("./chrono-delorean", () => ({ resolveChronoNow: async () => new Date() }));

import { POST } from "@/app/api/dev/stackacres-fixture/route";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  mock.admin.mockReturnValue(true);
  mock.db.mockReturnValue(null);
});

const request = () => new NextRequest("http://localhost/api/dev/stackacres-fixture", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fixture: "flour-contract" }),
});

it.each([
  ["production", "1", true, false],
  ["development", "", true, false],
  ["development", "1", false, false],
  ["development", "1", true, true],
])("refuses the fixture under %s with flag %s, admin %s, database %s", async (env, flag, admin, db) => {
  vi.stubEnv("NODE_ENV", env);
  vi.stubEnv("STACKACRES_E2E", flag);
  mock.admin.mockReturnValue(admin);
  mock.db.mockReturnValue(db ? {} : null);
  expect((await POST(request())).status).toBe(404);
  expect(mock.create).not.toHaveBeenCalled();
  expect(mock.draw).not.toHaveBeenCalled();
});

it("seeds only the requested contract on an authorized memory-only development server", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("STACKACRES_E2E", "1");
  expect((await POST(request())).status).toBe(200);
  expect(mock.create).toHaveBeenCalledWith("farm", { item: "flour", quantity: 2, goldReward: 60, influenceReward: 2 });
});
