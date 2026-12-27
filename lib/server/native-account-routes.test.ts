import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  insert: vi.fn(), rpc: vi.fn(), getUser: vi.fn(), token: vi.fn(),
}));
vi.mock("./supabase-admin", () => ({
  adminClient: () => ({ from: () => ({ insert: db.insert }), rpc: db.rpc }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: () => ({ auth: { getUser: db.getUser } }),
}));
vi.mock("./session", () => ({ readSessionToken: db.token }));
vi.mock("./rate-limit", () => ({ enforceRateLimit: () => null }));

import { POST as queueDeletion } from "@/app/api/account/deletion/route";
import { POST as restore } from "@/app/api/account/restore-farm/route";

function request(origin = "https://example.org", confirm = "confirm") {
  return new NextRequest("https://example.org/api/account/", {
    method: "POST", headers: { origin, "x-request-account-deletion": confirm },
    body: JSON.stringify({ user_id: "someone-else", token: "untrusted" }),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  db.getUser.mockResolvedValue({ data: { user: { id: "caller" } }, error: null });
  db.token.mockReturnValue("session");
});

it("requires same-origin requests and explicit deletion confirmation", async () => {
  expect((await queueDeletion(request("https://other.example"))).status).toBe(403);
  expect((await queueDeletion(request(undefined, ""))).status).toBe(403);
  expect((await restore(request("https://other.example"))).status).toBe(403);
  expect(db.insert).not.toHaveBeenCalled();
  expect(db.rpc).not.toHaveBeenCalled();
});

it("rejects anonymous accounts before changing any records", async () => {
  db.getUser.mockResolvedValue({ data: { user: { id: "guest", is_anonymous: true } } });
  expect((await queueDeletion(request())).status).toBe(401);
  expect((await restore(request())).status).toBe(401);
  expect(db.insert).not.toHaveBeenCalled();
  expect(db.rpc).not.toHaveBeenCalled();
});

it("queues only the signed-in account and accepts duplicate requests", async () => {
  db.insert.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { code: "23505" } });
  expect((await queueDeletion(request())).status).toBe(202);
  expect((await queueDeletion(request())).status).toBe(202);
  expect(db.insert).toHaveBeenCalledWith({ user_id: "caller" });
});

it("requires a session and only restores a purchase confirmed by the database", async () => {
  db.token.mockReturnValueOnce(null);
  expect((await restore(request())).status).toBe(401);
  expect(db.rpc).not.toHaveBeenCalled();
  db.rpc.mockResolvedValue({ data: false, error: null });
  expect(await (await restore(request())).json()).toEqual({ restored: false });
  expect(db.rpc).toHaveBeenCalledWith("restore_live_farm", { p_user_id: "caller", p_token: "session" });
});
