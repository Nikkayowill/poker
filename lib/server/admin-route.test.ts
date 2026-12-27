import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { ADMIN_SESSION_COOKIE, createAdminSessionToken } from "./admin-auth";
import { adminPost } from "./admin-route";

const handle = vi.fn(async () => NextResponse.json({ ok: true }));
const route = adminPost({
  bucket: "admin:test", perMinute: 100, schema: z.object({ id: z.string() }), invalid: "Bad id.", failure: "Failed.",
}, handle);

function post(body: unknown, cookie?: string) {
  return route(new NextRequest("http://localhost/api/admin/test", {
    method: "POST",
    body: JSON.stringify(body),
    headers: cookie ? { cookie: `${ADMIN_SESSION_COOKIE}=${cookie}` } : {},
  }));
}

beforeEach(() => vi.stubEnv("ADMIN_SECRET", "test-secret"));
afterEach(() => {
  vi.unstubAllEnvs();
  handle.mockClear();
});

it("never runs the handler without a valid admin session", async () => {
  expect((await post({ id: "a" })).status).toBe(404);
  expect((await post({ id: "a" }, "1.forged.signature")).status).toBe(404);
  expect(handle).not.toHaveBeenCalled();
});

it("refuses a bad body and hides an unexpected error from an admin", async () => {
  const session = createAdminSessionToken();
  expect((await post({}, session)).status).toBe(400);
  expect(handle).not.toHaveBeenCalled();
  expect((await post({ id: "a" }, session)).status).toBe(200);
  vi.spyOn(console, "error").mockImplementation(() => {});
  handle.mockRejectedValueOnce(new Error('relation "x" does not exist'));
  const failed = await post({ id: "a" }, session);
  expect([failed.status, await failed.json()]).toEqual([400, { error: "Failed." }]);
});
