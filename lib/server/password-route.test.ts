import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(), updateUser: vi.fn(), signOut: vi.fn(), find: vi.fn(), rotate: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: async () => ({
    auth: { getUser: mocks.getUser, updateUser: mocks.updateUser, signOut: mocks.signOut },
  }),
}));
vi.mock("@/lib/server/profile-store", () => ({
  findSessionByUserId: mocks.find, rotateSessionToken: mocks.rotate,
}));
vi.mock("@/lib/server/rate-limit", () => ({ enforceRateLimit: async () => null }));

import { POST } from "@/app/api/auth/password/route";

const OLD = "11111111-1111-4111-8111-111111111111";
const NEW = "22222222-2222-4222-8222-222222222222";
const GUEST = "33333333-3333-4333-8333-333333333333";

function save(password: unknown = "a new password", cookie = OLD) {
  return POST(new NextRequest("https://example.org/api/auth/password", {
    method: "POST", headers: { cookie: `river_session=${cookie}` }, body: JSON.stringify({ password }),
  }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.getUser.mockResolvedValue({ data: { user: { id: "caller" } }, error: null });
  mocks.updateUser.mockResolvedValue({ error: null });
  mocks.signOut.mockResolvedValue({ error: null });
  mocks.find.mockResolvedValue({ token: OLD });
  mocks.rotate.mockResolvedValue(NEW);
});

it("changes the password, then the session, and hands this browser the new one", async () => {
  const response = await save();
  expect(response.status).toBe(200);
  expect(mocks.signOut).toHaveBeenCalledWith({ scope: "others" });
  expect(mocks.updateUser.mock.invocationCallOrder[0]).toBeLessThan(mocks.rotate.mock.invocationCallOrder[0]);
  expect(response.cookies.get("river_session")?.value).toContain(NEW);
});

it("finishes signing others out when an earlier try had already saved the password", async () => {
  mocks.updateUser.mockResolvedValue({ error: { code: "same_password" } });
  expect(await (await save()).json()).toEqual({ saved: true, samePassword: true });
  expect(mocks.rotate).toHaveBeenCalledWith("caller");
});

it("never replaces a guest playing in this browser", async () => {
  expect((await save("a new password", GUEST)).cookies.get("river_session")).toBeUndefined();
  expect(mocks.rotate).toHaveBeenCalled();
});

it("does not claim success when other devices could not be signed out", async () => {
  mocks.rotate.mockRejectedValue(new Error("down"));
  expect((await save()).status).toBe(503);
});

it("needs a signed-in account and a usable password", async () => {
  expect((await save("short")).status).toBe(400);
  expect((await save("x".repeat(73))).status).toBe(400);
  expect((await save("я".repeat(40))).status).toBe(400);
  mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
  expect((await save()).status).toBe(401);
  expect(mocks.updateUser).not.toHaveBeenCalled();
  expect(mocks.rotate).not.toHaveBeenCalled();
});
