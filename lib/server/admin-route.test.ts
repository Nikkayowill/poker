import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { ADMIN_SESSION_COOKIE, adminIdentity, createAdminSessionToken, sessionGeneration } from "./admin-auth";
import { actionBinding } from "./admin-second-step";
import { putAdminRecord } from "./admin-store";
import { digest } from "./admin-accounts";
import { adminPost, adminRoute } from "./admin-route";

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

beforeEach(() => {
  vi.stubEnv("ADMIN_SECRET", "test-secret");
  vi.stubEnv("ADMIN_LOCAL_PASSWORD_ONLY", "1");
});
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
  const session = await createAdminSessionToken();
  expect((await post({}, session)).status).toBe(400);
  expect(handle).not.toHaveBeenCalled();
  expect((await post({ id: "a" }, session)).status).toBe(200);
  vi.spyOn(console, "error").mockImplementation(() => {});
  handle.mockRejectedValueOnce(new Error('relation "x" does not exist'));
  const failed = await post({ id: "a" }, session);
  expect([failed.status, await failed.json()]).toEqual([400, { error: "Failed." }]);
});

const origin = "https://stackchips.test";
function asAdmin(session: string, body = "{}", proof = "") {
  return new NextRequest(origin + "/api/admin/test", {
    method: "POST", body,
    headers: { origin, cookie: ADMIN_SESSION_COOKIE + "=" + session, "x-admin-confirmation": proof },
  });
}

it.each([
  ["moderator", 403, 403],
  ["admin", 403, 200],
  ["owner", 200, 200],
])("restricts %s to their configured permissions", async (name, ownerStatus, adminStatus) => {
  if (name !== "owner") vi.stubEnv("ADMIN_STAFF", JSON.stringify([{
    name, role: name, secret: "a".repeat(32), enrollmentKey: "b".repeat(32),
  }]));
  const token = await createAdminSessionToken({ name, generation: await sessionGeneration() });
  const options = { bucket: "test", failure: "Failed", perMinute: 100 };
  expect((await adminRoute(options, handle)(asAdmin(token))).status).toBe(ownerStatus);
  expect((await adminRoute({ ...options, access: "admin" }, handle)(asAdmin(token))).status).toBe(adminStatus);
  expect((await adminRoute({ ...options, access: "moderator" }, handle)(asAdmin(token))).status).toBe(200);
});

it("binds a one-use confirmation to one session, action and payload", async () => {
  vi.stubEnv("ADMIN_LOCAL_PASSWORD_ONLY", "");
  const verified = { name: "owner", generation: await sessionGeneration() };
  const token = await createAdminSessionToken(verified);
  const other = await createAdminSessionToken(verified);
  const options = { bucket: "test", failure: "Failed", perMinute: 100 };
  const regular = adminRoute(options, handle);
  const sensitive = adminRoute({ ...options, confirm: true }, handle);
  const request = asAdmin(token);
  await regular(request);
  const sessionId = adminIdentity(request)!.sessionId;
  const key = "admin:v2:confirmed:" + digest("test-proof");
  const grant = (path = "/api/admin/test") => putAdminRecord(key, actionBinding(sessionId, path, "{}"), 60);
  const check = async (session: string, body = "{}") => (await sensitive(asAdmin(session, body, "test-proof"))).status;
  expect(await check(token)).toBe(403);
  await grant();
  expect(await check(other)).toBe(403);
  await grant();
  expect(await check(token, '{"id":1}')).toBe(403);
  await grant("/api/admin/another");
  expect(await check(token)).toBe(403);
  await grant();
  expect(await check(token)).toBe(200);
  expect(await check(token)).toBe(403);
});
